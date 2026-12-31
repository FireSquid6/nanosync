import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  readFileSync, rmSync, symlinkSync, watch, writeFileSync,
} from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { initializeServerOwner, localOwner, runServer, withLocalOwner } from '../../packages/cli/src/server.ts';
import { enrollServer, key, server as savedServer, unlockVault } from '../../packages/cli/src/vault-client.ts';
import { HttpRemote, encryptChunk } from '../../packages/sync-core/src/index.ts';
import { objectKey } from '../../packages/server-core/src/object-service.ts';
import { formatHumanResult } from '../../packages/cli/src/human-results.ts';
import { CliOutput, withOutput } from '../../packages/cli/src/output.ts';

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
      return { path, size: info.size, digest: createHash('sha256').update(readFileSync(join(root, 'objects', path))).digest('hex') };
    });
    return {
      heads, catalog, files,
      migrations: database.query('SELECT * FROM metadata_migrations ORDER BY version').all(),
      revisions: database.query<{ vault_id: string }, []>('SELECT vault_id,revision_id,accepted_sequence,manifest_object_id FROM revisions ORDER BY vault_id,revision_id').all(),
      parents: database.query<{ vault_id: string }, []>('SELECT * FROM revision_parents ORDER BY vault_id,revision_id,position').all(),
      references: database.query<{ vault_id: string }, []>('SELECT vault_id,revision_id,object_id,object_type FROM revision_objects ORDER BY vault_id,revision_id,object_id').all(),
      wraps: database.query<{ vault_id: string }, []>('SELECT vault_id FROM recovery_wraps ORDER BY vault_id').all(),
      deletions: database.query('SELECT vault_id,cleanup_state FROM vault_deletions ORDER BY vault_id').all(),
      audit: database.query("SELECT event_type,origin,actor_id,target_id FROM audit_events WHERE event_type='vault.deleted' ORDER BY target_id").all(),
    };
  } finally { database.close(); }
}

// Periodic integrity scans may refresh checked-at; preserve every other catalog field, including status.
function metadataDigest(root: string, vaultId: string) {
  const database = new Database(join(root, 'metadata.sqlite'), { readonly: true });
  try {
    return ['server_state', 'revisions', 'revision_parents', 'revision_objects', 'recovery_wraps',
      'object_catalog', 'upload_sessions', 'vault_creations'].map(table => ({ table,
      digest: createHash('sha256').update(JSON.stringify(database.query(
        `SELECT ${table === 'object_catalog'
          ? 'vault_id,object_id,object_type,ciphertext_checksum,ciphertext_length,object_format_version,durable_created_at_ms,integrity_status'
          : '*'} FROM ${table} WHERE vault_id=? ORDER BY rowid`,
      ).all(vaultId))).digest('hex'),
    }));
  } finally { database.close(); }
}

function durableDeletion(root: string) {
  const database = new Database(join(root, 'metadata.sqlite'), { readonly: true });
  try {
    return createHash('sha256').update(JSON.stringify([
      database.query('SELECT vault_id,deleted_at_ms FROM vault_deletions ORDER BY vault_id').all(),
      database.query("SELECT * FROM audit_events WHERE event_type='vault.deleted' ORDER BY rowid").all(),
    ])).digest('hex');
  } finally { database.close(); }
}

let pass = 'seed';
let phase = 'prepare';

function scopedMissing(directory: string, scope: string, file: string) {
  assert(file.startsWith(scope + sep));
  let path = directory;
  for (const part of relative(directory, file).split(sep)) {
    path = join(path, part);
    let info;
    try { info = lstatSync(path); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT' &&
        (path === scope || path.startsWith(scope + sep))) return true;
      throw error;
    }
    assert(path === file ? info.isFile() && info.nlink === 1 : info.isDirectory());
  }
  return false;
}

async function cleanupOnServer(executable: readonly string[], directory: string, cwd: string,
  env: Record<string, string>, port: number, selected: string, survivor: string, token: string,
  files: string[], survivorHead: { revisionId: string; sequence: number }) {
  const url = `http://127.0.0.1:${port}/`;
  const listening = `Server listening at ${url}\n`;
  const ready = Promise.withResolvers<void>();
  const removed = Promise.withResolvers<void>();
  const failed = Promise.withResolvers<never>();
  const scope = join(directory, 'objects', 'objects', 'v1', selected);
  assert(files.length > 0);
  function check() {
    const missing = files.map(file => scopedMissing(directory, scope, file));
    if (missing.every(Boolean)) removed.resolve();
  }
  phase = 'prearm';
  for (const file of files) assert(!scopedMissing(directory, scope, file));
  const observers: ReturnType<typeof watch>[] = [];
  let child: ReturnType<typeof Bun.spawn> | undefined;
  // Start the guard after preflight so an unsafe path cannot leave an unhandled timer.
  const guard = setTimeout(() => failed.reject(Error('HANG_GUARD')), 60_000);
  try {
    for (const path of new Set([dirname(scope), ...files.map(dirname)])) {
      const observer = watch(path, () => {
        try { check(); } catch (error) { failed.reject(error); }
      });
      observers.push(observer);
      observer.on('error', error => failed.reject(error));
    }
    phase = 'readiness';
    child = Bun.spawn([...executable, 'server', '--server-dir', directory, 'run',
      '--host', '127.0.0.1', '--port', String(port), '--json', '--non-interactive'], {
      cwd, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    });
    async function capture(stream: ReadableStream<Uint8Array>, readiness: boolean) {
      let text = '';
      const decoder = new TextDecoder();
      for await (const bytes of stream) {
        text += decoder.decode(bytes, { stream: true });
        if (readiness && text === listening) ready.resolve();
      }
      return text + decoder.decode();
    }
    assert(child.stdout && typeof child.stdout !== 'number');
    assert(child.stderr && typeof child.stderr !== 'number');
    const output = capture(child.stdout, false);
    const errors = capture(child.stderr, true);
    const exitedEarly = child.exited.then(() => { throw Error('cleanup server exited early'); });
    try {
      await Promise.race([ready.promise, exitedEarly, failed.promise]);
      phase = 'health';
      const health = await fetch(new URL('v1/health', url));
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { protocolVersion: 1, status: 'ok' });
      phase = 'removal';
      check();
      await Promise.race([removed.promise, exitedEarly, failed.promise]);
      phase = 'authorized-reads';
      for (const [vault, status] of [[selected, 410], [survivor, 200]] as const) {
        const response = await fetch(new URL('v1/head', url), {
          headers: { authorization: `Bearer ${token}`, 'x-nanosync-vault-id': vault },
        });
        assert.equal(response.status, status, 'authorized head status');
        assert.deepEqual(await response.json(), vault === selected
          ? { protocolVersion: 1, code: 'VAULT_DELETED',
            message: executable[0] === process.execPath ? 'Vault is permanently deleted' : 'Request failed' }
          : { protocolVersion: 1, status: 'head', ...survivorHead });
      }
      phase = 'sigterm-join';
      child.kill('SIGTERM');
      assert.equal(await Promise.race([child.exited, failed.promise]), 0);
      assert.equal(await output, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
      assert.equal(await errors, listening);
      await released(url);
      assert(!existsSync(join(directory, '.sync-owner')));
    } finally {
      if (child.exitCode === null) child.kill('SIGKILL');
      await child.exited;
      await Promise.all([output, errors]);
    }
  } finally {
    clearTimeout(guard);
    for (const observer of observers) observer.close();
    if (child && child.exitCode === null) { child.kill('SIGKILL'); await child.exited; }
  }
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
  try { await exercise(binary, port); } catch (error) {
    const original = (error as NodeJS.ErrnoException).code;
    const code = ['ENOENT', 'EACCES', 'EPERM', 'ENOTDIR', 'ELOOP', 'ERR_ASSERTION'].includes(original ?? '')
      ? original : error instanceof Error && error.message === 'HANG_GUARD' ? 'HANG_GUARD' : 'FAILED';
    console.log(JSON.stringify({ pass, phase, code }));
    process.exitCode = 1;
  }
}

async function exercise(binary: string, port: number) {
  assert.equal(Bun.version, '1.4.2');
  const scratch = mkdtempSync(join(tmpdir(), 'nanosync-cli-vault-delete-'));
  let running: Awaited<ReturnType<typeof runServer>> | undefined;
  try {
    phase = 'barrier-self-check';
    const scope = join(scratch, 'barrier-check');
    const file = join(scope, 'file');
    mkdirSync(scope);
    writeFileSync(file, 'fixture');
    assert(!scopedMissing(scratch, scope, file));
    rmSync(file);
    assert(scopedMissing(scratch, scope, file));
    symlinkSync(join(scratch, 'absent'), file);
    assert.throws(() => scopedMissing(scratch, scope, file), { code: 'ERR_ASSERTION' });
    rmSync(scope, { recursive: true });
    assert(scopedMissing(scratch, scope, file));
    assert.throws(() => scopedMissing(scratch, scope, join(scratch, 'outside')), { code: 'ERR_ASSERTION' });
    phase = 'seed';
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
    const enrollmentMessages: string[] = [];
    const presentation = new CliOutput(true);
    presentation.info = message => { enrollmentMessages.push(message); };
    const pending = await withOutput(presentation, () =>
      enrollServer(client, url, password, 'Disposable deletion device', 0, { alias: 'fixture' }));
    assert.equal(pending.status, 'pending');
    await withLocalOwner(root, owner => owner.decideEnrollment(localOwner, {
      protocolVersion: 1, deviceId: pending.deviceId, decision: 'approve',
    }));
    const resumed = await withOutput(presentation, () =>
      enrollServer(client, url, undefined, 'Disposable deletion device', 0, { alias: 'fixture' }));
    assert.equal(enrollmentMessages.length, 6);
    enrollmentMessages.length = 0;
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
      pass = implementation === 'blood' ? 'blood-delete-legacy-server' : 'legacy-delete-blood-server';
      phase = 'confirmation-pending';
      const directory = join(scratch, implementation);
      cpSync(root, directory, { recursive: true });
      assert.deepEqual(inspect(directory), baseline);
      const survivorMetadata = metadataDigest(directory, survivor.vaultId);
      const survivorFiles = baseline.catalog.filter(row => row.vault_id === survivor.vaultId).map(row => {
        const path = join(directory, 'objects', objectKey(row.object_type, row.object_id, row.vault_id));
        const info = lstatSync(path);
        return { path, dev: info.dev, ino: info.ino, mode: info.mode, uid: info.uid, gid: info.gid,
          size: info.size, nlink: info.nlink, mtimeMs: info.mtimeMs, birthtimeMs: info.birthtimeMs };
      });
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
      const durable = durableDeletion(directory);
      const serverImplementation = implementation === 'blood' ? 'bun' : 'blood';
      await cleanupOnServer(implementation === 'blood' ? bun : [copied], directory, cwd, env, port,
        selected.vaultId, survivor.vaultId, connection.token,
        baseline.catalog.filter(row => row.vault_id === selected.vaultId).map(row =>
          join(directory, 'objects', objectKey(row.object_type, row.object_id, row.vault_id))),
        { revisionId: survivorHead.current_head_revision_id, sequence: 1 });
      phase = 'offline-outcomes';
      const cleaned = inspect(directory);
      assert.deepEqual(cleaned, { ...after,
        heads: after.heads.map(head => head.vault_id === selected.vaultId ? {
          vault_id: selected.vaultId, name: null, current_head_revision_id: null, current_sequence: 0,
        } : head),
        catalog: after.catalog.filter(row => row.vault_id !== selected.vaultId),
        files: after.files.filter(file => !file.path.includes(selected.vaultId)),
        revisions: after.revisions.filter(row => row.vault_id !== selected.vaultId),
        parents: after.parents.filter(row => row.vault_id !== selected.vaultId),
        references: after.references.filter(row => row.vault_id !== selected.vaultId),
        wraps: after.wraps.filter(row => row.vault_id !== selected.vaultId),
        deletions: [{ vault_id: selected.vaultId, cleanup_state: 'complete' }],
      });
      for (const row of baseline.catalog.filter(row => row.vault_id === selected.vaultId)) {
        assert(scopedMissing(directory, join(directory, 'objects', 'objects', 'v1', selected.vaultId),
          join(directory, 'objects', objectKey(row.object_type, row.object_id, row.vault_id))));
      }
      const database = new Database(join(directory, 'metadata.sqlite'), { readonly: true });
      try {
        for (const table of ['upload_sessions', 'vault_creations']) {
          assert.deepEqual(database.query(`SELECT vault_id FROM ${table} WHERE vault_id=?`).all(selected.vaultId), []);
        }
        assert.deepEqual(database.query('SELECT operation FROM idempotency_records WHERE operation IN (?,?)')
          .all(`put-object-v1.${selected.vaultId}`, `advance-head-v1.${selected.vaultId}`), []);
      } finally { database.close(); }
      assert.equal(durableDeletion(directory), durable);
      assert.deepEqual(metadataDigest(directory, survivor.vaultId), survivorMetadata);
      for (const before of survivorFiles) {
        const info = lstatSync(before.path);
        assert.deepEqual({ path: before.path, dev: info.dev, ino: info.ino, mode: info.mode,
          uid: info.uid, gid: info.gid, size: info.size, nlink: info.nlink,
          mtimeMs: info.mtimeMs, birthtimeMs: info.birthtimeMs }, before);
      }
      summary.push({ implementation, serverImplementation, physicalCleanup: 'complete; selected files and metadata removed; cleared identity retained; durable tombstone/audit unchanged',
        authorizedHttp: 'deleted head 410; survivor head 200', confirmation: 'same UUID required; yes and wrong UUID refused unchanged; force unsupported',
        machine: 'exact stdout success + stderr warning; exit 0', view: 'JSON and human survivor only',
        selected: { sequence: 2, catalog: 3, files: 'retained pending, then removed', head: 'cleared after cleanup', cleanup: 'pending then complete' },
        survivor: { sequence: 1, catalog: 1, files: 'retained', head: 'unchanged' } });
    }
    console.log(JSON.stringify({ mode: 'cli-vault-delete-only', summary }));
  } finally {
    try { await running?.stop(); } finally { rmSync(scratch, { recursive: true, force: true }); }
    assert(!existsSync(scratch));
  }
  console.log('CLI_VAULT_DELETE_SCRATCH_REMOVED');
}
