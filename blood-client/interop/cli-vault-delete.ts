import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, rmSync,
} from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { initializeServerOwner, localOwner, runServer, withLocalOwner } from '../../packages/cli/src/server.ts';
import { enrollServer, key, server as savedServer, unlockVault } from '../../packages/cli/src/vault-client.ts';
import { HttpRemote, encryptChunk } from '../../packages/sync-core/src/index.ts';
import { objectKey } from '../../packages/server-core/src/object-service.ts';
import { formatHumanResult } from '../../packages/cli/src/human-results.ts';

function inspect(root: string) {
  const database = new Database(join(root, 'metadata.sqlite'), { readonly: true });
  try {
    const heads = database.query<{
      vault_id: string; name: string; current_head_revision_id: string; current_sequence: number;
    }, []>(`SELECT vault_id,name,current_head_revision_id,current_sequence
      FROM server_state ORDER BY vault_id`).all();
    const catalog = database.query<{ vault_id: string; object_id: string; object_type: 'chunk' | 'manifest'; ciphertext_length: number }, []>(
      'SELECT vault_id,object_id,object_type,ciphertext_length FROM object_catalog ORDER BY vault_id,object_id',
    ).all();
    const files = catalog.map(row => {
      const path = objectKey(row.object_type, row.object_id, row.vault_id);
      const info = lstatSync(join(root, 'objects', path));
      assert(info.isFile());
      assert.equal(info.nlink, 1);
      assert.equal(info.mode & 0o777, 0o600);
      assert.equal(info.size, row.ciphertext_length);
      return { path, size: info.size };
    });
    return {
      heads, catalog, files,
      migrations: database.query('SELECT * FROM metadata_migrations ORDER BY version').all(),
      revisions: database.query('SELECT vault_id,revision_id,accepted_sequence,manifest_object_id FROM revisions ORDER BY vault_id,revision_id').all(),
      parents: database.query('SELECT * FROM revision_parents ORDER BY vault_id,revision_id,position').all(),
      references: database.query('SELECT vault_id,revision_id,object_id,object_type FROM revision_objects ORDER BY vault_id,revision_id,object_id').all(),
      wraps: database.query('SELECT vault_id FROM recovery_wraps ORDER BY vault_id').all(),
      deletions: database.query('SELECT vault_id,cleanup_state FROM vault_deletions ORDER BY vault_id').all(),
      audit: database.query("SELECT event_type,origin,actor_id,target_id FROM audit_events WHERE event_type='vault.deleted' ORDER BY target_id").all(),
    };
  } finally { database.close(); }
}

async function released(url: string) {
  await new Promise<void>((accept, reject) => {
    const socket = connect({ host: '127.0.0.1', port: Number(new URL(url).port) });
    socket.once('connect', () => { socket.destroy(); reject(Error('fixture listener still live')); });
    socket.once('error', error => {
      if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') accept();
      else reject(error);
    });
  });
}

export async function cliVaultDelete(binary: string, port: number) {
  assert.equal(Bun.version, '1.4.2');
  const scratch = mkdtempSync(join(tmpdir(), 'nanosync-cli-vault-delete-'));
  let running: Awaited<ReturnType<typeof runServer>> | undefined;
  try {
    const root = join(scratch, 'template');
    const client = join(scratch, 'client');
    const cwd = join(scratch, 'outside checkout');
    const prefix = join(scratch, 'installed prefix with spaces', 'bin');
    mkdirSync(cwd, { mode: 0o700 });
    mkdirSync(prefix, { recursive: true, mode: 0o700 });
    const copied = join(prefix, 'nanosync');
    copyFileSync(resolve(binary), copied);
    chmodSync(copied, 0o700);
    const env = { HOME: scratch, PATH: prefix, TERM: 'dumb', NO_COLOR: '1',
      NANOSYNC_LEGACY_CLI: '/absent/legacy', LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH ?? '' };
    const bun = [process.execPath, resolve(import.meta.dir, '../../packages/cli/src/main.ts')];
    async function invoke(executable: string[], directory: string, args: string[]) {
      const child = Bun.spawn([...executable, 'server', '--server-dir', directory, ...args, '--non-interactive'], {
        cwd, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
      });
      try {
        const [status, out, errors] = await Promise.all([
          child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
        ]);
        return { status, out, errors };
      } finally {
        if (child.exitCode === null) child.kill('SIGKILL');
        await child.exited;
      }
    }
    const password = 'disposable populated deletion fixture password';
    await initializeServerOwner(root, password);
    const vaults = [];
    for (const name of ['populated-selected', 'survivor']) {
      const recovery = join(scratch, `${name}.recovery`);
      const created = await invoke(bun, root, [
        'vaults', 'create', '--name', name, '--recovery-output', recovery, '--json',
      ]);
      assert.equal(created.status, 0, 'normal provisioning failed (output withheld)');
      assert.equal(created.errors, '');
      const result = JSON.parse(created.out);
      assert.equal(result.ok, true);
      vaults.push({ vaultId: result.data.vaultId as string, name, recovery });
    }
    const [selected, survivor] = vaults;
    assert(selected && survivor);
    running = await runServer({ directory: root, port });
    const url = running.url;
    const pending = await enrollServer(client, url, password, 'Disposable deletion device', 0, { alias: 'fixture' });
    assert.equal(pending.status, 'pending');
    await withLocalOwner(root, owner => owner.decideEnrollment(localOwner, {
      protocolVersion: 1, deviceId: pending.deviceId, decision: 'approve',
    }));
    const resumed = await enrollServer(client, url, undefined, 'Disposable deletion device', 0, { alias: 'fixture' });
    assert.equal(resumed.status, 'approved');
    const connection = savedServer(client, 'fixture');
    await unlockVault(client, connection, selected.vaultId, readFileSync(selected.recovery, 'utf8').trim());
    const master = key(client, connection.serverId, selected.vaultId);
    assert(master);
    const remote = new HttpRemote({ baseUrl: url, vaultId: selected.vaultId, token: connection.token, fetch });
    const genesisHead = await remote.head();
    assert.equal(genesisHead.sequence, 1);
    assert(genesisHead.revisionId);
    const genesis = await remote.manifest(genesisHead.revisionId, master);
    const bytes = new TextEncoder().encode('ordinary committed non-genesis disposable content\n');
    const object = await encryptChunk(bytes, master, selected.vaultId);
    const revisionId = randomUUID();
    const manifest = { ...genesis.manifest, revisionId, creatingDeviceId: connection.deviceId,
      parents: [genesisHead.revisionId], entries: [...genesis.manifest.entries, {
        id: randomUUID(), parentId: genesis.manifest.entries[0]!.id, name: 'fixture.txt', kind: 'file' as const,
        size: bytes.length, executable: false, sha256: createHash('sha256').update(bytes).digest('hex'),
        chunks: [{ objectId: object.reference.objectId, length: bytes.length }],
      }].sort((left, right) => left.id.localeCompare(right.id)) };
    assert.equal((await remote.publish(manifest, [], [object], master, genesisHead.revisionId,
      '2026-01-01T00:00:00.000Z')).status, 'accepted');
    assert.deepEqual(await remote.head(), { revisionId, sequence: 2 });
    assert.deepEqual(await remote.download(object.reference, master, selected.vaultId), bytes);
    await running.stop();
    running = undefined;
    await released(url);
    assert(!existsSync(join(root, '.sync-owner')));
    const baseline = inspect(root);
    assert.equal(baseline.heads.length, 2);
    assert.deepEqual(baseline.heads.find(head => head.vault_id === selected.vaultId), {
      vault_id: selected.vaultId, name: selected.name,
      current_head_revision_id: revisionId, current_sequence: 2,
    });
    const survivorHead = baseline.heads.find(head => head.vault_id === survivor.vaultId);
    assert(survivorHead?.current_head_revision_id);
    assert.equal(survivorHead.name, survivor.name);
    assert.equal(survivorHead.current_sequence, 1);
    assert.equal(baseline.catalog.filter(row => row.vault_id === selected.vaultId).length, 3);
    assert.equal(baseline.catalog.filter(row => row.vault_id === survivor.vaultId).length, 1);
    assert.equal(baseline.parents.length, 1);
    assert.deepEqual(baseline.deletions, []);
    assert.deepEqual(baseline.audit, []);
    const summary = [];
    for (const [implementation, executable] of [['blood', [copied]], ['bun', bun]] as const) {
      const directory = join(scratch, implementation);
      cpSync(root, directory, { recursive: true });
      assert.deepEqual(inspect(directory), baseline);
      const warning = `PERMANENT deletion: ${directory} / ${selected.name} / ${selected.vaultId}. History, encrypted objects and recovery wraps are destroyed. Recovery keys cannot restore data without a server backup. Offline clients may have unsynced work. Client files are preserved.\n`;
      const deletion = ['vaults', 'delete', '--vault', selected.vaultId, '--json'];
      for (const [flags, code, message] of [
        [['--yes'], 'INPUT_REQUIRED', '--confirm-delete <same vault UUID> is required in scripts; --yes/--force cannot authorize deletion'],
        [['--confirm-delete', survivor.vaultId], 'INVALID_INPUT', '--confirm-delete must equal --vault UUID'],
      ] as const) {
        const refused = await invoke([...executable], directory, [...deletion, ...flags]);
        assert.equal(refused.status, 2);
        assert.equal(refused.out, '');
        assert.equal(refused.errors, warning + JSON.stringify({ ok: false, code, message, exitCode: 2 }) + '\n');
        assert.deepEqual(inspect(directory), baseline);
      }
      const unsupported = await invoke([...executable], directory, [...deletion, '--force']);
      assert.deepEqual(unsupported, { status: 2, out: '',
        errors: JSON.stringify({ ok: false, code: 'INVALID_INPUT',
          message: "error: unknown option '--force'", exitCode: 2 }) + '\n' });
      assert.deepEqual(inspect(directory), baseline);
      const deleted = await invoke([...executable], directory, [
        ...deletion, '--confirm-delete', selected.vaultId,
      ]);
      assert.deepEqual(deleted, { status: 0,
        out: JSON.stringify({ ok: true, code: 'OK', data: {
          vaultId: selected.vaultId, status: 'deleted', cleanup: 'pending',
        } }) + '\n',
        errors: warning });
      const after = inspect(directory);
      assert.deepEqual(after, { ...baseline,
        deletions: [{ vault_id: selected.vaultId, cleanup_state: 'pending' }],
        audit: [{ event_type: 'vault.deleted', origin: 'server-local', actor_id: null, target_id: selected.vaultId }],
      });
      const data = { vaults: [{ vaultId: survivor.vaultId, name: survivor.name, sequence: 1 }] };
      assert.deepEqual(await invoke([...executable], directory, ['vaults', 'view', '--json']), {
        status: 0, out: JSON.stringify({ ok: true, code: 'OK', data }) + '\n', errors: '',
      });
      assert.deepEqual(await invoke([...executable], directory, ['vaults', 'view']), {
        status: 0, out: formatHumanResult('server vaults view', data) + '\n', errors: '',
      });
      assert.deepEqual(inspect(directory), after);
      assert(!existsSync(join(directory, '.sync-owner')));
      summary.push({ implementation, confirmation: 'same UUID required; yes and wrong UUID refused unchanged; force unsupported',
        machine: 'exact stdout success + stderr warning; exit 0', view: 'JSON and human survivor only',
        selected: { sequence: 2, catalog: 3, files: 'all retained', head: 'retained', cleanup: 'pending' },
        survivor: { sequence: 1, catalog: 1, files: 'retained', head: 'unchanged' } });
    }
    console.log(JSON.stringify({ mode: 'cli-vault-delete-only', summary }));
  } finally {
    try { await running?.stop(); } finally { rmSync(scratch, { recursive: true, force: true }); }
    assert(!existsSync(scratch));
  }
  console.log('CLI_VAULT_DELETE_SCRATCH_REMOVED');
}
