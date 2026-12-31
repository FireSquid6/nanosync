// Opt-in installer seed: the real enrollment/publish/download flow from cli-vault-delete.ts.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import { localOwner, runServer, withLocalOwner } from '../../packages/cli/src/server.ts';
import { enrollServer, key, server as savedServer, unlockVault } from '../../packages/cli/src/vault-client.ts';
import { HttpRemote, encryptChunk } from '../../packages/sync-core/src/index.ts';
import { CliOutput, withOutput } from '../../packages/cli/src/output.ts';

async function populate(root: string, client: string, passwordFile: string, recovery: string, vaultId: string) {
  assert.equal(Bun.version, '1.4.2');
  assert(!existsSync(client));
  const password = readFileSync(passwordFile, 'utf8').trim();
  const running = await runServer({ directory: root, host: '127.0.0.1', port: 17337 });
  const url = running.url;
  assert.equal(new URL(url).hostname, '127.0.0.1');
  try {
    const presentation = new CliOutput(true);
    presentation.info = () => {};
    const pending = await withOutput(presentation, () =>
      enrollServer(client, url, password, 'Disposable installed handoff device', 0, { alias: 'fixture' }));
    assert.equal(pending.status, 'pending');
    await withLocalOwner(root, owner => owner.decideEnrollment(localOwner, {
      protocolVersion: 1, deviceId: pending.deviceId, decision: 'approve',
    }));
    const resumed = await withOutput(presentation, () =>
      enrollServer(client, url, undefined, 'Disposable installed handoff device', 0, { alias: 'fixture' }));
    assert.equal(resumed.status, 'approved');
    const connection = savedServer(client, 'fixture');
    await unlockVault(client, connection, vaultId, readFileSync(recovery, 'utf8').trim());
    const master = key(client, connection.serverId, vaultId);
    assert(master);
    const remote = new HttpRemote({ baseUrl: url, vaultId, token: connection.token, fetch });
    const genesisHead = await remote.head();
    assert.equal(genesisHead.sequence, 1);
    assert(genesisHead.revisionId);
    const genesis = await remote.manifest(genesisHead.revisionId, master);
    const bytes = new TextEncoder().encode('ordinary committed non-genesis disposable content\n');
    const object = await encryptChunk(bytes, master, vaultId);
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
    assert.deepEqual(await remote.download(object.reference, master, vaultId), bytes);
  } finally {
    await running.stop();
  }
  await new Promise<void>((accept, reject) => {
    const socket = connect({ host: '127.0.0.1', port: Number(new URL(url).port) });
    socket.once('connect', () => { socket.destroy(); reject(Error('fixture listener still live')); });
    socket.once('error', error => {
      if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') accept();
      else reject(error);
    });
  });
  assert(!existsSync(join(root, '.sync-owner')));
}

const args = process.argv.slice(2);
try {
  assert.equal(args.length, 5);
  await populate(args[0]!, args[1]!, args[2]!, args[3]!, args[4]!);
  console.log('POPULATED_SEQUENCE_2_READBACK_STOPPED');
} catch {
  // No unverified server/enrollment output or error object may expose credentials.
  console.error('POPULATED_SEED_FAILED_OUTPUT_WITHHELD');
  process.exitCode = 1;
}
