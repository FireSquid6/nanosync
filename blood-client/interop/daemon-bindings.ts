import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { Database } from 'bun:sqlite';
import { request } from 'node:http';
import { createServer } from 'node:net';
import {
  daemonRequest, daemonSocketPath, type DaemonMethod, type DaemonParams, type PointStatus,
} from '../../packages/cli/src/daemon-rpc.ts';
import type { Connection } from '../../packages/cli/src/connections.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { acquireSyncLock } from '../../packages/cli/src/sync-lock.ts';
import { privateDirectory } from '../../packages/cli/src/security.ts';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { HttpRemote, encryptChunk } from '../../packages/sync-core/src/index.ts';
import { manifestPaths } from '../../packages/sync-core/src/history.ts';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2], 'usage: bun daemon-bindings.ts BLOOD_DAEMON [BLOOD_CLI]');
const binary = resolve(process.argv[2]);
const cli = process.argv[3] && resolve(process.argv[3]);
const scratch = mkdtempSync('/tmp/ns-bindings-');
const client = privateDirectory(join(scratch, '.nanosync'));
let daemon: { stop(): Promise<void> } | undefined;
let server: Awaited<ReturnType<typeof runServer>> | undefined;

async function loopbackPort(): Promise<number> {
  const listener = createServer();
  await new Promise<void>((ready, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', ready);
  });
  const address = listener.address();
  await new Promise<void>((done, reject) => listener.close(error => error ? reject(error) : done()));
  assert(address && typeof address !== 'string');
  return address.port;
}

async function start() {
  const child = Bun.spawn([binary, '--client-dir', client], {
    stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<void>();
  const output = (async () => {
    let text = '';
    for await (const bytes of child.stdout) {
      text += new TextDecoder().decode(bytes);
      if (text === 'ready\n') ready.resolve();
    }
    return text;
  })();
  const errors = new Response(child.stderr).text();
  await Promise.race([
    ready.promise,
    child.exited.then(async () => { throw new Error(`daemon exited before ready: ${await errors}`); }),
  ]);
  daemon = { async stop() {
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0, await errors);
    assert.equal(await output, 'ready\n');
    assert.equal(await errors, '');
    assert(!existsSync(join(client, 'daemon', '.sync-owner')));
    assert(!existsSync(join(client, 'daemon', 'control.sock')));
  } };
}
async function stop() { await daemon?.stop(); daemon = undefined; }
const rpc = <Method extends DaemonMethod>(method: Method, params: DaemonParams<Method>) =>
  daemonRequest(client, method, params);
const sync = (path: string) => rpc('sync', { path });
const pause = (connectionId: string) => rpc('points.pause', { connectionId });
const disconnect = (path: string, force = false) => rpc('points.disconnect', { path, force });
// Repair is an opt-in Blood extension, deliberately absent from the production TypeScript RPC schema.
function repair(path: string, mode: string, confirmNonempty = false): Promise<Connection> {
  const body = JSON.stringify({
    version: 1, method: 'points.repair', params: { path, mode, confirmNonempty },
  });
  return new Promise((resolve, reject) => {
    const outgoing = request({
      socketPath: daemonSocketPath(client), method: 'POST', path: '/rpc',
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
    }, response => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { text += chunk; });
      response.on('error', reject);
      response.on('end', () => {
        try {
          const reply = JSON.parse(text);
          if (reply.ok) resolve(reply.result);
          else reject(Object.assign(new Error(reply.message), { code: reply.code }));
        } catch (error) { reject(error); }
      });
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}
const replica = (id: string) => join(client, 'replicas', id);
const journal = (id: string) => join(replica(id), 'local.sqlite');
function query(id: string, sql: string) {
  const database = new Database(journal(id), { readonly: true });
  try { return database.query(sql).all(); } finally { database.close(); }
}
async function count(id: string, expected: number) {
  const status = await rpc('status', {}) as { points: (PointStatus & { openConflicts: number })[] };
  assert.equal(status.points.find(point => point.connectionId === id)?.openConflicts, expected);
  const rows = query(id, "SELECT count(*) AS count FROM conflicts WHERE state='open'");
  assert.deepEqual(rows, [{ count: expected }]);
  assert(!JSON.stringify(status).match(/token|masterKey|fingerprint|password/));
}
async function withLock(path: string, action: () => Promise<unknown>) {
  const release = acquireSyncLock(path);
  try { await action(); } finally { release(); }
}

try {
  const deployment = privateDirectory(join(scratch, 'server'));
  writeFileSync(join(deployment, 'pepper.hex'), 'a'.repeat(64), { mode: 0o600 });
  server = await runServer({ directory: deployment, port: await loopbackPort() });
  await bootstrapWorkflow(client, server.url, join(deployment, 'bootstrap.hex'),
    'disposable binding password', async () => {});
  const saved = credentials(client);
  const remote = new HttpRemote({ ...saved, fetch });
  const master = Buffer.from(saved.masterKey, 'hex');
  async function publishText(revisionId: string, value: string) {
    const base = await remote.manifest(revisionId, master);
    const text = Buffer.from(value);

    const chunk = await encryptChunk(text, master, saved.vaultId);
    const incoming = structuredClone(base.manifest);
    incoming.revisionId = randomUUID();
    incoming.parents = [revisionId];
    const note = incoming.entries.find(entry => entry.name === 'note.txt');
    assert(note?.kind === 'file');
    Object.assign(note, { size: text.length, sha256: createHash('sha256').update(text).digest('hex'),
      chunks: [{ objectId: chunk.reference.objectId, length: text.length }] });
    const required = new Set<string>();
    for (const entry of incoming.entries) {
      for (const part of entry.chunks ?? []) required.add(part.objectId);
    }
    const references = base.revision.references.filter(reference =>
      reference.objectType === 'chunk' && required.has(reference.objectId)
      && reference.objectId !== chunk.reference.objectId);
    const result = await remote.publish(
      incoming, references, [chunk], master, revisionId, '2026-01-02T00:00:00.000Z',
    );
    assert.equal(result.status, 'accepted');
  }
  const serverId = randomUUID();
  const registration = join(privateDirectory(join(client, 'servers')), `${serverId}.json`);
  const keyPath = join(privateDirectory(join(client, 'keys')), `${serverId}-${saved.vaultId}.json`);
  writeFileSync(registration, JSON.stringify({
    version: 1, serverId, deviceId: saved.deviceId, name: 'fixture',
    baseUrl: saved.baseUrl, token: saved.token,
  }), { mode: 0o600 });
  writeFileSync(keyPath, JSON.stringify({
    version: 1, serverId, vaultId: saved.vaultId, masterKey: saved.masterKey,
  }), { mode: 0o600 });
  const root = join(scratch, 'root');
  mkdirSync(root, { mode: 0o755 });
  const file = join(root, 'note.txt');
  writeFileSync(file, 'base\n');
  const connect = { server: serverId, vault: saved.vaultId, path: root };
  await start();
  await assert.rejects(rpc('points.connect', connect), { code: 'INVALID_INPUT' });
  assert.equal(readFileSync(file, 'utf8'), 'base\n');

  await withLock(join(client, 'registry-lock'), () =>
    assert.rejects(rpc('points.connect', { ...connect, confirmNonempty: true })));

  const binding = await rpc('points.connect', { ...connect, confirmNonempty: true });
  await pause(binding.connectionId);
  const first = await sync(root);
  assert(first.sequence > 1, 'nonempty first sync publishes existing files');
  assert.equal(readFileSync(file, 'utf8'), 'base\n');
  assert.equal(lstatSync(join(root, '.nanosync')).mode & 0o777, 0o600);
  await count(binding.connectionId, 0);
  await assert.rejects(rpc('points.connect', { ...connect, confirmNonempty: true }));
  mkdirSync(join(root, 'nested'));
  await assert.rejects(rpc('points.connect', { ...connect, path: join(root, 'nested') }));
  rmSync(join(root, 'nested'), { recursive: true });

  // Publish a concurrent real remote edit while the paused local replica has its own edit.
  await publishText(first.revisionId, 'remote choice\n');
  writeFileSync(file, 'local choice\n');
  const merged = await sync(root);
  assert.equal(merged.conflictCopies, 1);
  assert.equal(merged.autoMergedFiles, undefined);
  await count(binding.connectionId, 1);
  const accepted = await remote.manifest(merged.revisionId, master);
  const conflicts = [...manifestPaths(accepted.manifest)].filter(([, entry]) => entry.conflict);
  assert.equal(conflicts.length, 1);
  const conflictPath = conflicts[0]![0];
  assert.equal(readFileSync(join(root, conflictPath), 'utf8'), 'local choice\n');
  assert.equal(readFileSync(file, 'utf8'), 'remote choice\n');
  assert.equal((await sync(root)).conflictCopies, undefined,
    'idle full pass does not repeat merge counters');
  await stop();
  await start();
  await count(binding.connectionId, 1);

  const copied = join(scratch, 'copied');
  cpSync(root, copied, { recursive: true, preserveTimestamps: true });
  await assert.rejects(sync(copied));
  await assert.rejects(disconnect(copied, true));
  await assert.rejects(repair(copied, 'move'));
  await assert.rejects(repair(copied, 'copy'));
  await assert.rejects(repair(copied, 'unknown', true), { code: 'INVALID_INPUT' });
  await withLock(replica(binding.connectionId), () => assert.rejects(repair(copied, 'copy', true)));
  await withLock(join(client, 'registry-lock'), () => assert.rejects(repair(copied, 'copy', true)));

  const marker = join(copied, '.nanosync');
  const markerText = readFileSync(marker, 'utf8');
  chmodSync(marker, 0o644);
  await assert.rejects(repair(copied, 'copy', true));
  chmodSync(marker, 0o600);

  linkSync(marker, `${marker}.hardlink`);
  await assert.rejects(repair(copied, 'copy', true));
  unlinkSync(`${marker}.hardlink`);

  unlinkSync(marker);
  symlinkSync(join(root, '.nanosync'), marker);
  await assert.rejects(repair(copied, 'copy', true));
  unlinkSync(marker);
  writeFileSync(marker, markerText, { mode: 0o600 });

  const copy = await repair(copied, 'copy', true);
  assert.notEqual(copy.connectionId, binding.connectionId);
  await pause(copy.connectionId);
  await sync(copied);
  assert.notEqual(lstatSync(journal(copy.connectionId)).ino,
    lstatSync(journal(binding.connectionId)).ino);
  const sourceMarker = JSON.parse(readFileSync(join(root, '.nanosync'), 'utf8'));
  assert.equal(sourceMarker.connectionId, binding.connectionId);
  await count(binding.connectionId, 1);

  const moved = join(scratch, 'moved');
  const inode = lstatSync(journal(binding.connectionId)).ino;
  const heads = query(binding.connectionId, 'SELECT * FROM heads ORDER BY kind');
  renameSync(root, moved);
  const port = Number(new URL(server.url).port);
  await server.stop();
  server = undefined;
  await count(binding.connectionId, 1); // Neither the saved worktree nor the real server is available.
  server = await runServer({ directory: deployment, port });
  await assert.rejects(sync(moved));
  await assert.rejects(disconnect(root));
  await assert.rejects(disconnect(moved, true));
  if (cli) {
    const command = Bun.spawn([
      cli, 'client', 'vaults', 'repair', '--client-dir', client,
      '--path', moved, '--mode', 'move', '--json',
    ], { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
      env: { ...process.env, NANOSYNC_LEGACY_CLI: '' } });
    const output = new Response(command.stdout).json();
    assert.equal(await command.exited, 0, await new Response(command.stderr).text());
    assert.equal((await output).data.connectionId, binding.connectionId);
  } else { assert.equal((await repair(moved, 'move')).connectionId, binding.connectionId); }
  assert.equal(lstatSync(journal(binding.connectionId)).ino, inode);
  assert.deepEqual(query(binding.connectionId, 'SELECT * FROM heads ORDER BY kind'), heads);
  const status = await rpc('status', {});
  const point = status.points.find(point => point.connectionId === binding.connectionId);
  assert.equal(point?.paused, true);
  const schedule = JSON.parse(readFileSync(join(client, 'sync-schedule.json'), 'utf8'));
  assert.equal(schedule[binding.connectionId].paused, true);
  await sync(moved);
  unlinkSync(join(moved, conflictPath));
  await sync(moved);
  await count(binding.connectionId, 0);
  await stop();
  await start();
  await count(binding.connectionId, 0);
  // A separate copied replica learns resolution from the accepted manifest as well.
  await sync(copied);
  await count(copy.connectionId, 0);
  await withLock(replica(copy.connectionId), () => assert.rejects(disconnect(copied)));
  assert.deepEqual(await disconnect(copied), {
    connectionId: copy.connectionId, disconnected: true, filesPreserved: true,
  });
  assert.equal(readFileSync(join(copied, 'note.txt'), 'utf8'), 'remote choice\n');
  assert(!existsSync(join(copied, '.nanosync')) && !existsSync(journal(copy.connectionId)));

  writeFileSync(join(moved, 'note.txt'), 'first\nmiddle\nlast\n');
  const textBase = await sync(moved);
  await publishText(textBase.revisionId, 'remote\nmiddle\nlast\n');
  writeFileSync(join(moved, 'note.txt'), 'first\nmiddle\nlocal\n');
  const textMerge = await sync(moved);
  assert.equal(textMerge.autoMergedFiles, 1);
  assert.equal(textMerge.conflictCopies, undefined);
  assert.equal(readFileSync(join(moved, 'note.txt'), 'utf8'), 'remote\nmiddle\nlocal\n');
  assert.equal((await sync(moved)).autoMergedFiles, undefined);
  await count(binding.connectionId, 0);

  // Dirty content and every durable work table block an unforced disconnect.
  writeFileSync(join(moved, 'note.txt'), 'unsynced final contents\n');
  await assert.rejects(disconnect(moved), /unsynced work/i);
  assert.equal(readFileSync(join(moved, 'note.txt'), 'utf8'), 'unsynced final contents\n');
  writeFileSync(join(moved, 'note.txt'), 'remote\nmiddle\nlocal\n');
  const database = new Database(journal(binding.connectionId));
  database.exec("INSERT INTO transfers VALUES('unfinished','object','upload','blocked',0)");
  database.close();
  await assert.rejects(disconnect(moved), /unsynced work/i);

  const goodMarker = readFileSync(join(moved, '.nanosync'), 'utf8');
  writeFileSync(join(moved, '.nanosync'), JSON.stringify({ version: 1, connectionId: randomUUID() }));
  await assert.rejects(disconnect(moved, true));
  writeFileSync(join(moved, '.nanosync'), goodMarker);

  await withLock(replica(binding.connectionId), () => assert.rejects(disconnect(moved, true)));
  await withLock(join(client, 'registry-lock'), () => assert.rejects(disconnect(moved, true)));

  const relocated = join(scratch, 'relocated');
  renameSync(moved, relocated);
  symlinkSync(relocated, moved);
  await assert.rejects(disconnect(moved, true));
  unlinkSync(moved);
  renameSync(relocated, moved);

  writeFileSync(join(moved, 'note.txt'), 'unsynced final contents\n');
  assert.deepEqual(await disconnect(moved, true), {
    connectionId: binding.connectionId, disconnected: true, filesPreserved: true,
  });
  assert.equal(readFileSync(join(moved, 'note.txt'), 'utf8'), 'unsynced final contents\n');
  assert(!existsSync(join(moved, '.nanosync')) && !existsSync(journal(binding.connectionId)));
  assert.deepEqual(await rpc('status', {}), { points: [] });
  assert.deepEqual(JSON.parse(readFileSync(join(client, 'sync-schedule.json'), 'utf8')), {});
  assert(existsSync(join(client, 'servers', `${serverId}.json`)), 'disconnect preserves registration');

  const missingRoot = privateDirectory(join(scratch, 'missing'));
  const missing = await rpc('points.connect', { ...connect, path: missingRoot });
  await pause(missing.connectionId);
  rmSync(missingRoot, { recursive: true });
  await assert.rejects(disconnect(missingRoot));
  await disconnect(missingRoot, true);
  await stop();
  await start();
  assert.deepEqual(await rpc('status', {}), { points: [] });
  await stop();
  console.log('PASS Blood daemon bindings: populated first sync, '
    + 'guarded/forced disconnect and preservation, copy/move repair guards, '
    + 'local conflict creation/resolution/counts across restart, and durable schedule cleanup.');
} finally {
  try { await stop(); } finally {
    try { await server?.stop(); } finally { rmSync(scratch, { recursive: true, force: true }); }
  }
}
