import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { createConnection, createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Database } from 'bun:sqlite';
import { daemonRequest, daemonSocketPath } from '../../packages/cli/src/daemon-rpc.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { acquireSyncLock } from '../../packages/cli/src/sync-lock.ts';
import { privateDirectory } from '../../packages/cli/src/security.ts';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { HttpRemote, encryptChunk } from '../../packages/sync-core/src/index.ts';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2] && process.argv[3], 'usage: daemon-scheduler.ts INTEROP_BINARY DAEMON_BINARY');
const interop = resolve(process.argv[2]);
const preview = resolve(process.argv[3]);
const scratch = mkdtempSync('/tmp/ns-scheduler-');
const client = privateDirectory(join(scratch, 'client'));
const root = join(scratch, 'root');
const note = join(root, 'nested', 'note.txt');
let server: Awaited<ReturnType<typeof runServer>> | undefined;
let proxy: ReturnType<typeof Bun.serve> | undefined;
let child: ReturnType<typeof launch> | undefined;
let failHeads = 0;
let failedHeads = 0;
let advanced: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let held: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let lastAdvance = '';
let replayedAdvance = '';
let diagnosticPhase = 'initial';
let diagnosticMethod = 'state';

async function port() {
  const listener = createServer();
  await new Promise<void>(ready => listener.listen(0, '127.0.0.1', ready));
  const address = listener.address();
  await new Promise<void>((done, reject) => listener.close(error => error ? reject(error) : done()));
  assert(address && typeof address !== 'string');
  return address.port;
}

function launch(controlled: boolean | 'legacy', drainGate?: string) {
  const legacy = controlled === 'legacy';
  const listening = `Client daemon listening at ${daemonSocketPath(client)}\n`;
  const args = legacy ? [globalThis.process.execPath, 'packages/cli/src/main.ts', 'client', 'daemon',
    '--client-dir', client, '--json', '--non-interactive']
    : drainGate ? [interop, 'scheduler-drain-host', drainGate]
    : controlled ? [interop, 'scheduler-host'] : [preview, '--client-dir', client];
  const process = Bun.spawn(args, {
    stdin: controlled === true ? new Blob([JSON.stringify(client)]) : 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<void>();
  const mutation = Promise.withResolvers<void>();
  const output = (async () => {
    let text = '';
    for await (const bytes of process.stdout) {
      text += new TextDecoder().decode(bytes);
      if (text === 'ready\n') ready.resolve();
      if (text.includes('mutation-ready\n')) mutation.resolve();
    }
    return text;
  })();
  const errors = (async () => {
    let text = '';
    for await (const bytes of process.stderr) {
      text += new TextDecoder().decode(bytes);
      if (legacy && text === listening) ready.resolve();
    }
    return text;
  })();
  return {
    process,
    mutation: Promise.race([mutation.promise, process.exited.then(() => {
      if (drainGate) throw new Error('daemon exited before apply checkpoint');
    })]),
    ready: Promise.race([ready.promise, process.exited.then(async status => {
      if (legacy) throw new Error('legacy daemon exited before readiness; streams discarded');
      throw new Error(`daemon exited before ready (${status}): ${await errors}`);
    })]),
    async stop(sendSignal = true) {
      if (sendSignal) process.kill('SIGTERM');
      if (legacy) {
        assert.equal(await process.exited, 0, 'legacy daemon exit');
        assert(await errors === listening, 'legacy daemon diagnostics differ; discarded');
        assert(await output === '{"ok":true,"code":"OK","data":{"stopped":true}}\n',
          'legacy daemon final output differs; discarded');
      } else {
        assert.equal(await process.exited, 0, await errors);
        assert.equal(await errors, '');
        const expected = drainGate ? 'ready\nmutation-ready\nmutation-drained\n' : 'ready\n';
        assert.equal(await output, expected);
      }
      assert(!existsSync(join(client, 'daemon', '.sync-owner')));
      assert(!existsSync(daemonSocketPath(client)));
    },
  };
}

function step(now: number): Promise<{ fullPasses: number; headChecks: number }> {
  const body = JSON.stringify({ version: 1, method: 'test.scheduler.step', params: { now } });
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
          assert(reply.ok, text);
          resolve(reply.result);
        } catch (error) { reject(error); }
      });
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}

async function counts(now: number, fullPasses: number, headChecks: number) {
  assert.deepEqual(await step(now), { fullPasses, headChecks }, `step ${now}`);
}

try {
  const deployment = privateDirectory(join(scratch, 'server'));
  writeFileSync(join(deployment, 'pepper.hex'), 'a'.repeat(64), { mode: 0o600 });
  server = await runServer({ directory: deployment, port: await port() });
  await bootstrapWorkflow(
    client, server.url, join(deployment, 'bootstrap.hex'), 'scheduler fixture password', async () => {},
  );
  const saved = credentials(client);
  const remote = new HttpRemote({ ...saved, fetch });
  const master = Buffer.from(saved.masterKey, 'hex');
  const upstream = server.url;
  proxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(incoming) {
    const path = new URL(incoming.url).pathname;
    if (path === '/v1/head' && failHeads > 0) {
      failHeads--;
      failedHeads++;
      return Response.json({ secret: 'never publish this diagnostic' }, { status: 503 });
    }
    const payload = incoming.method === 'GET' ? undefined : await incoming.arrayBuffer();
    const response = await fetch(`${upstream}${path}`, {
      method: incoming.method, headers: incoming.headers, body: payload,
    });
    const bytes = await response.arrayBuffer();
    if (path === '/v1/head/advance') {
      const wire = new TextDecoder().decode(payload);
      if (lastAdvance && wire === lastAdvance) replayedAdvance = wire;
      lastAdvance = wire;
      advanced?.resolve();
      if (held) await held.promise;
    }
    return new Response(bytes, { status: response.status, headers: response.headers });
  } });
  const serverId = randomUUID();
  writeFileSync(join(privateDirectory(join(client, 'servers')), `${serverId}.json`), JSON.stringify({
    version: 1, serverId, deviceId: saved.deviceId, name: 'scheduler',
    baseUrl: proxy.url.origin, token: saved.token,
  }), { mode: 0o600 });
  const keyPath = join(privateDirectory(join(client, 'keys')), `${serverId}-${saved.vaultId}.json`);
  writeFileSync(keyPath, JSON.stringify({
    version: 1, serverId, vaultId: saved.vaultId, masterKey: saved.masterKey,
  }), { mode: 0o600 });
  mkdirSync(join(root, 'nested'), { recursive: true });
  writeFileSync(note, 'initial\n');
  child = launch(true);
  await child.ready;
  const binding = await daemonRequest(client, 'points.connect', {
    server: serverId, vault: saved.vaultId, path: root, confirmNonempty: true,
  });
  const id = binding.connectionId;
  const state = join(client, 'replicas', id);
  const databasePath = join(state, 'local.sqlite');
  const rows = (sql: string) => {
    const database = new Database(databasePath, { readonly: true });
    try { return database.query(sql).all(); } finally { database.close(); }
  };
  const status = async () => {
    const { points } = await daemonRequest(client, 'status', {});
    return points.find(point => point.connectionId === id)!;
  };

  await counts(0, 1, 0);
  assert.equal((await status()).status, 'idle', JSON.stringify(await status()));
  const schedule = readFileSync(join(client, 'sync-schedule.json'), 'utf8');
  const release = acquireSyncLock(state);
  try {
    await counts(5000, 1, 1);
    await counts(10000, 1, 2);
  } finally { release(); }
  assert.equal(readFileSync(join(client, 'sync-schedule.json'), 'utf8'), schedule);

  await daemonRequest(client, 'points.pause', { connectionId: id });
  writeFileSync(note, 'paused explicit\n');
  await counts(10000, 1, 2);
  await daemonRequest(client, 'sync', { path: root });
  await counts(10000, 2, 2);
  assert.equal((await status()).paused, true);

  await daemonRequest(client, 'points.resume', { connectionId: id });
  await counts(10000, 3, 2);

  writeFileSync(note, 'local observer\n');
  await counts(10001, 4, 2);

  writeFileSync(note, 'retry observer\n');
  failHeads = 1;
  await counts(10002, 5, 2);
  assert.equal((await status()).error, 'Synchronization failed; check the connection and retry.');
  await counts(15001, 5, 2);
  await counts(15002, 6, 2);
  await counts(75002, 7, 2);

  async function publishNote(value: string) {
    const head = await remote.head();
    assert(head.revisionId);
    const base = await remote.manifest(head.revisionId, master);
    const text = Buffer.from(value);
    const chunk = await encryptChunk(text, master, saved.vaultId);
    const manifest = structuredClone(base.manifest);
    manifest.revisionId = randomUUID();
    manifest.parents = [head.revisionId];
    const entry = manifest.entries.find(entry => entry.name === 'note.txt');
    assert(entry?.kind === 'file');
    Object.assign(entry, { size: text.length, sha256: createHash('sha256').update(text).digest('hex'),
      chunks: [{ objectId: chunk.reference.objectId, length: text.length }] });
    const published = await remote.publish(
      manifest, [], [chunk], master, head.revisionId, '2026-01-02T00:00:00.000Z',
    );
    assert.equal(published.status, 'accepted');
    return remote.head();
  }

  await publishNote('remote observer\n');
  await counts(80002, 8, 3);
  assert.equal(readFileSync(note, 'utf8'), 'remote observer\n');
  // The daemon's own apply notifications get one harmless full follow-up, not an idle polling scan.
  await counts(80002, 9, 3);
  await counts(85002, 9, 4);

  failHeads = 1;
  await counts(90002, 9, 5);
  assert.equal((await status()).status, 'error');
  await counts(95002, 9, 6);
  assert.equal((await status()).status, 'idle');

  await child.stop();
  child = launch(true);
  await child.ready;
  await counts(0, 1, 0);
  await child.stop();

  // Exercise the real preview's clock and observer, using an advance exchange as the barrier.
  child = launch(false);
  await child.ready;
  await assert.rejects(step(0));
  await daemonRequest(client, 'sync', { path: root });
  advanced = Promise.withResolvers<void>();
  writeFileSync(note, 'automatic preview observer\n');
  await Promise.race([
    advanced.promise,
    child.process.exited.then(() => { throw new Error('preview exited'); }),
  ]);
  // Status is now live, not an implicit drain fence. Await an actual coalesced sync result.
  await daemonRequest(client, 'sync', { path: root });
  assert.equal(rows('SELECT count(*) AS count FROM proposals')[0]?.count, 0);

  const expectedListings = {
    'points.list': { bindings: [{ version: 1, connectionId: id, root, serverId,
      vaultId: saved.vaultId, deviceId: saved.deviceId, serverAlias: 'scheduler' }] },
    'connections.list': { connections: [{ serverId, alias: 'scheduler', url: proxy.url.origin,
      deviceId: saved.deviceId, status: 'approved' }], pending: [] },
  };
  async function listings(phase: string, legacy = false) {
    diagnosticPhase = phase;
    const replies = [];
    for (const method of ['points.list', 'connections.list'] as const) {
      diagnosticMethod = method;
      let expected = expectedListings[method];
      if (method === 'connections.list') {
        const summaries = expectedListings[method].connections;
        const names = readdirSync(join(client, 'servers'));
        assert.deepEqual([...names].sort(), summaries.map(item => `${item.serverId}.json`).sort());
        // Blood sorts filenames; legacy maps readdirSync order, not aliases or insertion order.
        const order = legacy ? names : [...names].sort();
        expected = { connections: order.map(name => summaries.find(item => `${item.serverId}.json` === name)!),
          pending: [] };
      }
      const body = JSON.stringify({ version: 1, method, params: {} });
      const text = await new Promise<string>((resolve, reject) => {
        const outgoing = request({
          socketPath: daemonSocketPath(client), method: 'POST', path: '/rpc', agent: false,
          headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
        }, response => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', chunk => { text += chunk; });
          response.on('error', reject);
          response.on('end', () => {
            if (response.statusCode !== 200) reject(new Error('listing HTTP status'));
            else resolve(text);
          });
        });
        outgoing.on('error', reject);
        outgoing.end(body);
      });
      assert(text.endsWith('\n') && text.split('\n').length === 2, 'one complete listing envelope');
      for (const secret of [saved.token, saved.masterKey, master.toString('base64'),
        master.toString('base64url')]) {
        assert(!text.includes(secret), 'listing must not emit credential bytes');
      }
      const bytes = Buffer.from(text);
      assert(!bytes.includes(master), 'listing must not emit raw vault key');
      assert(!bytes.includes(Buffer.from(saved.token, 'base64url')), 'listing must not emit raw token');
      let reply: unknown;
      try {
        reply = JSON.parse(text);
      } catch {
        throw new Error("invalid listing JSON; response discarded");
      }
      assert(isDeepStrictEqual(reply, { ok: true, result: expected }),
        "listing envelope differs; response discarded");
      replies.push(reply);
    }
    diagnosticMethod = 'state';
    return replies;
  }
  const drainedListings = await listings('blood-drained');
  const beforeAccepted = await remote.head();

  // Cancel after the real server accepted a publication but before its reply reached the daemon.
  advanced = Promise.withResolvers<void>();
  held = Promise.withResolvers<void>();
  writeFileSync(note, 'accepted cancellation\n');
  let bloodSettled = false;
  const pending = daemonRequest(client, 'sync', { path: root }).catch(() => undefined)
    .finally(() => { bloodSettled = true; });
  let bloodReleased = false;
  void held.promise.then(() => { bloodReleased = true; });
  await Promise.race([
    advanced.promise,
    child.process.exited.then(() => { throw new Error('preview exited'); }),
  ]);
  const accepted = await remote.head();
  assert(accepted.sequence > beforeAccepted.sequence);
  const ownerPaths = [join(state, '.sync-owner'), join(client, 'registry-lock', '.sync-owner')];
  const owners = ownerPaths.map(path => readFileSync(path, 'utf8'));
  for (const owner of owners) assert.match(owner, new RegExp(`^${child.process.pid}:[1-9][0-9]*\\n$`));
  let bloodHeldListings: unknown;
  for (const phase of ['before', 'after']) {
    assert(!bloodSettled && !bloodReleased, 'Blood sync and publication reply remain held');
    const busy = await status();
    assert.equal(busy.running, true, phase);
    assert.equal((busy as typeof busy & { openConflicts: number | null }).openConflicts, null);
    if (phase === 'before') {
      bloodHeldListings = await listings('blood-cancellation-held');
      assert.deepEqual(bloodHeldListings, drainedListings);
    }
    assert(!bloodSettled && !bloodReleased, 'Blood sync and publication reply remain held');
  }
  assert.deepEqual(ownerPaths.map(path => readFileSync(path, 'utf8')), owners);
  const frozen = rows('SELECT request_json FROM proposals');
  assert.equal(frozen.length, 1);
  assert.equal(frozen[0]?.request_json, lastAdvance);
  const retained = lastAdvance;

  await child.stop();
  await pending;
  assert.deepEqual(rows('SELECT request_json FROM proposals'), frozen);
  assert.equal(readFileSync(note, 'utf8'), 'accepted cancellation\n');
  assert(!existsSync(join(state, '.sync-owner')));

  held.resolve();
  held = undefined;
  child = launch(true);
  await child.ready;
  await counts(0, 1, 0);
  assert.equal(replayedAdvance, retained, 'resume must replay exactly the journaled request');
  assert.deepEqual(await remote.head(), accepted, 'replay must not advance twice');
  assert.deepEqual(rows('SELECT request_json FROM proposals'), []);
  assert.deepEqual(rows("SELECT revision,sequence FROM heads WHERE kind='applied'"), [
    { revision: accepted.revisionId, sequence: accepted.sequence },
  ]);
  assert.equal(statSync(daemonSocketPath(client)).mode & 0o777, 0o600);
  await child.stop();

  const target = await publishNote('mutation signal drain\n');
  const gate = join(scratch, 'apply-gate');
  child = launch(true, gate);
  await child.ready;
  const applying = daemonRequest(client, 'sync', { path: root }).catch(() => undefined);
  await Promise.race([
    child.mutation,
    applying.then(() => { throw new Error('apply completed before the mutation checkpoint'); }),
  ]);
  assert.equal(readFileSync(note, 'utf8'), 'mutation signal drain\n');
  const liveMutation = await status();
  assert.equal(liveMutation.running, true);
  assert.equal((liveMutation as typeof liveMutation & { openConflicts: number | null }).openConflicts, null);
  assert.deepEqual(rows("SELECT revision,sequence FROM heads WHERE kind='applied'"), [
    { revision: accepted.revisionId, sequence: accepted.sequence },
  ], 'installed file is still inside an uncommitted apply');
  const queuedAdmission = Promise.withResolvers<void>();
  const queuedDrain = daemonRequest(client, 'sync', { path: root }, undefined, event => {
    if (event.event === 'progress' && event.message === 'Sync queued.') queuedAdmission.resolve();
  }).then(() => { throw new Error('queued sync succeeded before local drain'); }, () => undefined);
  await queuedAdmission.promise;
  child.process.kill('SIGTERM');
  await queuedDrain; // Public rejection acknowledges shutdown before releasing the local-apply FIFO.
  assert(existsSync(join(state, '.sync-owner')));
  assert(existsSync(join(client, 'registry-lock', '.sync-owner')));
  writeFileSync(gate, 'continue');
  await child.stop(false);
  await applying;
  assert.deepEqual(rows("SELECT revision,sequence FROM heads WHERE kind='applied'"), [
    { revision: target.revisionId, sequence: target.sequence },
  ], 'shutdown must drain the verified apply commit');
  assert.deepEqual(rows("SELECT id FROM operations WHERE kind='apply' AND state<>'done'"), []);
  assert(!existsSync(join(state, '.sync-owner')));
  // Pause plus a completed manual pass excludes automatic heads before arming the failure.
  child = launch(false);
  await child.ready;
  assert.deepEqual(await daemonRequest(client, 'points.pause', { connectionId: id }), { paused: true });
  await daemonRequest(client, 'sync', { path: root });
  assert.deepEqual(await listings('blood-before-failure'), drainedListings);
  const beforeFailure = await status();
  assert.equal(beforeFailure.paused, true);
  assert.equal(beforeFailure.running, false);
  assert.equal(beforeFailure.queued, false);
  assert.equal(beforeFailure.error, null);
  assert.notEqual(beforeFailure.lastSuccess, null);
  const schedulePath = join(client, 'sync-schedule.json');
  const pausedSchedule = readFileSync(schedulePath);
  assert.deepEqual(JSON.parse(pausedSchedule.toString())[id], {
    paused: true, lastSuccess: beforeFailure.lastSuccess,
  });
  assert.equal(failHeads, 0);
  const failuresBefore = failedHeads;
  const admission: string[] = [];
  failHeads = 1;
  await assert.rejects(daemonRequest(client, 'sync', { path: root }, undefined, event => {
    if (event.event === 'progress') admission.push(event.message);
  }), {
    code: 'OPERATION_FAILED',
    message: 'Synchronization failed; check the connection and retry.',
    exitCode: 2,
  });
  assert.deepEqual(admission, ['Sync admitted.']);
  assert.equal(failHeads, 0);
  assert.equal(failedHeads - failuresBefore, 1);
  const afterFailure = await status();
  assert.equal(afterFailure.paused, true);
  assert.equal(afterFailure.running, false);
  assert.equal(afterFailure.queued, false);
  assert.equal(afterFailure.error, 'Synchronization failed; check the connection and retry.');
  assert.equal(afterFailure.lastSuccess, beforeFailure.lastSuccess);
  assert.deepEqual(readFileSync(schedulePath), pausedSchedule);
  assert(!existsSync(join(state, '.sync-owner')));
  assert(!existsSync(join(client, 'registry-lock', '.sync-owner')));
  await child.stop();
  await assert.rejects(new Promise<void>((resolve, reject) => {
    const socket = createConnection(daemonSocketPath(client));
    socket.once('error', reject);
    socket.once('connect', () => { socket.destroy(); resolve(); });
  }), { code: 'ENOENT' });
  assert.equal(failedHeads - failuresBefore, 1);
  assert.deepEqual(readFileSync(schedulePath), pausedSchedule);
  const stoppedPid = child.process.pid;
  child = launch(false);
  await child.ready;
  assert.notEqual(child.process.pid, stoppedPid);
  assert.match(readFileSync(join(client, 'daemon', '.sync-owner'), 'utf8'),
    new RegExp(`^${child.process.pid}:[1-9][0-9]*\\n$`));
  assert(statSync(daemonSocketPath(client)).isSocket());
  assert.equal(statSync(daemonSocketPath(client)).mode & 0o777, 0o600);
  const reopened = await status();
  assert.equal(reopened.paused, true);
  assert.equal(reopened.running, false);
  assert.equal(reopened.queued, false);
  assert.equal(reopened.status, 'paused');
  assert.equal(reopened.error, null);
  assert.equal(reopened.lastSuccess, beforeFailure.lastSuccess);
  assert.deepEqual(readFileSync(schedulePath), pausedSchedule);
  assert.equal(failHeads, 0);
  assert.equal(failedHeads - failuresBefore, 1);
  assert(!existsSync(join(state, '.sync-owner')));
  assert(!existsSync(join(client, 'registry-lock', '.sync-owner')));

  await child.stop();
  await assert.rejects(new Promise<void>((resolve, reject) => {
    const socket = createConnection(daemonSocketPath(client));
    socket.once('error', reject);
    socket.once('connect', () => { socket.destroy(); resolve(); });
  }), { code: 'ENOENT' });
  assert(!existsSync(join(state, '.sync-owner')));
  assert(!existsSync(join(client, 'registry-lock', '.sync-owner')));
  assert.equal(failHeads, 0);
  assert.equal(failedHeads - failuresBefore, 1);
  assert.deepEqual(readFileSync(schedulePath), pausedSchedule);
  child = undefined;

  const disposable = {
    version: 1, serverId: 'ffffffff-ffff-4fff-afff-ffffffffffff' as const,
    deviceId: '123e4567-e89b-42d3-a456-426614174014', name: 'z-disposable-unattached',
    baseUrl: 'http://127.0.0.1:1', token: 'A'.repeat(43),
  };
  const disposablePath = join(client, 'servers', `${disposable.serverId}.json`);
  const disposableSummary = { serverId: disposable.serverId, alias: disposable.name,
    url: disposable.baseUrl, deviceId: disposable.deviceId, status: 'approved' };
  const nonbinding = join(scratch, 'nonbinding');
  mkdirSync(nonbinding);
  const noBinding = { code: 'OPERATION_FAILED', message: 'No matching .nanosync connection found' };
  function seedDisposable() {
    assert(!child, 'seed only while both daemons are stopped');
    assert.notEqual(disposable.serverId, serverId);
    assert.notEqual(disposable.deviceId, saved.deviceId);
    assert(!existsSync(disposablePath));
    writeFileSync(disposablePath, JSON.stringify(disposable), { mode: 0o600, flag: 'wx' });
    expectedListings['connections.list'].connections.push(disposableSummary);
  }
  function protectedFiles() {
    const files: Record<string, string> = {};
    for (const directory of ['servers', 'keys', 'connections', 'pending']) {
      const path = join(client, directory);
      if (!existsSync(path)) continue;
      for (const name of readdirSync(path).sort()) {
        files[`${directory}/${name}`] = readFileSync(join(path, name)).toString('base64');
      }
    }
    files.marker = readFileSync(join(root, '.nanosync')).toString('base64');
    files.note = readFileSync(note).toString('base64');
    return files;
  }
  function submittedRemoval() {
    const written = Promise.withResolvers<void>();
    const connected = Promise.withResolvers<void>();
    const body = JSON.stringify({ version: 1, method: 'connections.remove',
      params: { server: disposable.serverId } });
    const result = new Promise<unknown>((resolve, reject) => {
      const outgoing = request({ socketPath: daemonSocketPath(client), method: 'POST', path: '/rpc',
        agent: false, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
      }, response => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', chunk => { text += chunk; });
        response.on('error', reject);
        response.on('end', () => {
          try {
            assert.equal(response.statusCode, 200);
            assert.equal(text.split('\n').length, 2);
            assert(text.endsWith('\n'));
            const reply: unknown = JSON.parse(text);
            assert(isDeepStrictEqual(reply, { ok: true, result: {
              serverId: disposable.serverId, removed: true, remotelyRevoked: false,
            } }), 'removal envelope differs; discarded');
            resolve(reply);
          } catch { reject(new Error('invalid removal response; discarded')); }
        });
      });
      outgoing.on('socket', socket => socket.once('connect', () => connected.resolve()));
      outgoing.on('error', error => { connected.reject(error); written.reject(error); reject(error); });
      // The connected Unix peer and complete write precede creation of the probe peer (FIFO backlog).
      outgoing.end(body, () => written.resolve());
    });
    return { written: Promise.all([connected.promise, written.promise]), result };
  }
  async function assertUnattached() {
    const points = await daemonRequest(client, 'points.list', {});
    assert.equal(points.bindings.length, 1);
    assert.equal(points.bindings[0]?.connectionId, id);
    assert(points.bindings.every(point => point.serverId !== disposable.serverId));
    assert.equal(readdirSync(join(client, 'servers')).length, 2);
    assert(!existsSync(join(nonbinding, '.nanosync')));
    assert(!existsSync(join(scratch, '.nanosync')));
    assert(!existsSync('/tmp/.nanosync') && !existsSync('/.nanosync'));
  }
  function removedExpectation() {
    assert.equal(expectedListings['connections.list'].connections.pop(), disposableSummary);
  }

  diagnosticPhase = 'blood-removal-start';
  seedDisposable();
  child = launch(false);
  await child.ready;
  await assert.rejects(daemonRequest(client, 'sync', { path: nonbinding }), noBinding);
  await assertUnattached();
  await listings('blood-removal-idle');
  diagnosticPhase = 'blood-removal-publication';
  diagnosticMethod = 'sync';
  const bloodBeforeRemove = await remote.head();
  advanced = Promise.withResolvers<void>();
  held = Promise.withResolvers<void>();
  writeFileSync(note, 'blood held removal\n');
  const removingSync = daemonRequest(client, 'sync', { path: root });
  await Promise.race([advanced.promise, removingSync.then(() => {
    throw new Error('Blood completed before held publication');
  })]);
  const bloodRemoveAccepted = await remote.head();
  assert(bloodRemoveAccepted.sequence > bloodBeforeRemove.sequence);
  const bloodFiles = protectedFiles();
  const bloodSchedule = readFileSync(schedulePath);
  const bloodProposal = rows('SELECT request_json FROM proposals');
  assert.deepEqual(bloodProposal, [{ request_json: lastAdvance }]);
  const bloodOwners = ownerPaths.map(path => readFileSync(path, 'utf8'));
  diagnosticPhase = 'blood-removal-submitted';
  diagnosticMethod = 'connections.remove';
  const bloodRemoval = submittedRemoval();
  await bloodRemoval.written;
  diagnosticPhase = 'blood-removal-busy-probe';
  diagnosticMethod = 'sync';
  await assert.rejects(daemonRequest(client, 'sync', { path: nonbinding }), {
    code: 'DAEMON_BUSY', message: 'A control operation is waiting for synchronization to drain',
  });
  assert.equal((await status()).running, true);
  assert.equal((await status()).paused, true);
  await listings('blood-removal-held');
  assert.deepEqual(protectedFiles(), bloodFiles);
  assert.deepEqual(readFileSync(schedulePath), bloodSchedule);
  assert.deepEqual(rows('SELECT request_json FROM proposals'), bloodProposal);
  assert.deepEqual(ownerPaths.map(path => readFileSync(path, 'utf8')), bloodOwners);
  assert.deepEqual(await remote.head(), bloodRemoveAccepted);
  diagnosticPhase = 'blood-removal-release';
  diagnosticMethod = 'sync';
  held.resolve();
  held = undefined;
  const bloodRemoveResult = await removingSync;
  assert.equal(bloodRemoveResult.revisionId, bloodRemoveAccepted.revisionId);
  assert.equal(bloodRemoveResult.sequence, bloodRemoveAccepted.sequence);
  await bloodRemoval.result;
  removedExpectation();
  delete bloodFiles[`servers/${disposable.serverId}.json`];
  assert.deepEqual(protectedFiles(), bloodFiles);
  assert.deepEqual(await listings('blood-removal-drained'), drainedListings);
  assert.deepEqual(await remote.head(), bloodRemoveAccepted);
  assert.deepEqual(rows('SELECT request_json FROM proposals'), []);
  assert.deepEqual(rows("SELECT revision,sequence FROM heads WHERE kind='applied'"), [
    { revision: bloodRemoveAccepted.revisionId, sequence: bloodRemoveAccepted.sequence },
  ]);
  await assert.rejects(daemonRequest(client, 'sync', { path: nonbinding }), noBinding);
  assert.equal((await status()).running, false);
  for (const path of ownerPaths) assert(!existsSync(path));
  const bloodRemovalSchedule = readFileSync(schedulePath);
  const bloodRemovalStatus = await status();
  assert.deepEqual(JSON.parse(bloodRemovalSchedule.toString())[id], {
    paused: true, lastSuccess: bloodRemovalStatus.lastSuccess,
  });
  await child.stop();
  child = undefined;

  // Handoff only after ordinary Blood exit, with the same compatible replica and saved pause.
  diagnosticPhase = 'legacy-removal-start';
  seedDisposable();
  child = launch('legacy');
  await child.ready;
  const legacyPaused = await status();
  assert.equal(legacyPaused.paused, true);
  assert.equal(legacyPaused.running, false);
  assert.equal(legacyPaused.lastSuccess, bloodRemovalStatus.lastSuccess);
  assert.deepEqual(readFileSync(schedulePath), bloodRemovalSchedule);
  await assertUnattached();
  await listings('legacy-removal-idle', true);
  diagnosticPhase = 'legacy-removal-publication';
  diagnosticMethod = 'sync';
  const legacyBefore = await remote.head();
  advanced = Promise.withResolvers<void>();
  held = Promise.withResolvers<void>();
  let legacyReleased = false;
  void held.promise.then(() => { legacyReleased = true; });
  let legacySettled = false;
  const legacyAdmission = Promise.withResolvers<void>();
  const legacyProgress: string[] = [];
  writeFileSync(note, 'legacy held publication\n');
  const legacySync = daemonRequest(client, 'sync', { path: root }, undefined, event => {
    if (event.event === 'progress') {
      legacyProgress.push(event.message);
      if (event.message === 'Connecting to server and checking sync state...') legacyAdmission.resolve();
    }
  }).finally(() => { legacySettled = true; });
  await Promise.race([
    Promise.all([legacyAdmission.promise, advanced.promise]),
    legacySync.then(() => { throw new Error('legacy sync completed before held publication'); }),
    child.process.exited.then(() => { throw new Error('legacy exited before held publication'); }),
  ]);
  const legacyAccepted = await remote.head();
  assert(legacyAccepted.sequence > legacyBefore.sequence, 'legacy publication accepted upstream');
  assert(isDeepStrictEqual(legacyProgress.slice(0, 2), [
    'Connecting to server and checking sync state...', 'Scanning local files for changes...',
  ]), 'legacy runner admission differs; events discarded');
  for (const phase of ['before', 'after']) {
    assert(!legacySettled && !legacyReleased, 'legacy sync and publication reply remain held');
    const busy = await status();
    assert.equal(busy.paused, true, phase);
    assert.equal(busy.running, true, phase);
    if (phase === 'before') {
      const withDisposable = await listings('legacy-removal-held', true);
      const withoutDisposable = structuredClone(withDisposable) as typeof drainedListings;
      const connections = withoutDisposable[1] as { result: { connections: { serverId: string }[] } };
      connections.result.connections = connections.result.connections.filter(item => item.serverId !== disposable.serverId);
      assert(isDeepStrictEqual(withoutDisposable, bloodHeldListings), 'paired held listings differ; discarded');
    }
    assert(!legacySettled && !legacyReleased, 'legacy sync and publication reply remain held');
  }
  const legacyFiles = protectedFiles();
  const legacyProposal = rows('SELECT request_json FROM proposals');
  assert.deepEqual(legacyProposal, [{ request_json: lastAdvance }]);
  const legacyOwner = readFileSync(join(state, '.sync-owner'), 'utf8');
  diagnosticPhase = 'legacy-removal-submitted';
  diagnosticMethod = 'connections.remove';
  const legacyRemoval = submittedRemoval();
  await legacyRemoval.written;
  await legacyRemoval.result;
  assert(!legacySettled && !legacyReleased, 'legacy removed while publication remains held');
  assert.equal((await status()).running, true);
  removedExpectation();
  delete legacyFiles[`servers/${disposable.serverId}.json`];
  assert.deepEqual(protectedFiles(), legacyFiles);
  assert.deepEqual(await listings('legacy-removal-removed-held', true), drainedListings);
  assert.deepEqual(rows('SELECT request_json FROM proposals'), legacyProposal);
  assert.equal(readFileSync(join(state, '.sync-owner'), 'utf8'), legacyOwner);
  assert.deepEqual(await remote.head(), legacyAccepted);
  assert(!legacySettled && !legacyReleased, 'legacy changed listings before publication release');
  diagnosticPhase = 'legacy-removal-release';
  diagnosticMethod = 'sync';
  held.resolve();
  held = undefined;
  const legacyResult = await legacySync;
  assert.equal(legacyResult.revisionId, legacyAccepted.revisionId);
  assert.equal(legacyResult.sequence, legacyAccepted.sequence);
  assert.equal(legacyProgress.at(-1), 'Sync complete.');
  assert.deepEqual(protectedFiles(), legacyFiles);
  assert.deepEqual(await listings('legacy-removal-drained', true), drainedListings);
  assert.deepEqual(await remote.head(), legacyAccepted);
  assert.deepEqual(rows("SELECT revision,sequence FROM heads WHERE kind='applied'"), [
    { revision: legacyAccepted.revisionId, sequence: legacyAccepted.sequence },
  ]);
  assert.equal((await status()).running, false);
  assert.equal(readFileSync(note, 'utf8'), 'legacy held publication\n');
  assert.deepEqual(rows('SELECT count(*) AS count FROM proposals'), [{ count: 0 }]);
  assert(!existsSync(join(state, '.sync-owner')));
  assert(!existsSync(join(client, 'registry-lock', '.sync-owner')));
  await child.stop();
  await assert.rejects(new Promise<void>((resolve, reject) => {
    const socket = createConnection(daemonSocketPath(client));
    socket.once('error', reject);
    socket.once('connect', () => { socket.destroy(); resolve(); });
  }), { code: 'ENOENT' });
  assert.equal(JSON.parse(readFileSync(schedulePath, 'utf8'))[id].paused, true);
  child = undefined;
  console.log('daemon-scheduler: one unattached registration removal deferred by Blood busy barrier, completed by legacy while held; both released syncs succeeded');
  console.log('daemon-scheduler: paired ordinary legacy/Blood held accepted-publication listings exact and credential-free; legacy released sync succeeded');
  console.log('daemon-scheduler: normal held accepted-publication listings exact and credential-free; drained replies unchanged');
  console.log('daemon-scheduler: normal paused full-sync failure retained success and schedule');
  console.log('daemon-scheduler: normal paused reopen retained success and schedule; transient error cleared');
  console.log('daemon-scheduler: exact full-pass counts 1/1/2/3/4/5/6/7/8/9 passed;'
    + ' idle/local/remote/retry/recovery/pause/manual/restart, real preview observer,'
    + ' accepted-reply cancellation, byte-identical replay and unsafe-mutation drain verified');
} catch {
  console.error(`DAEMON_DISJOINT_PHASE ${diagnosticPhase}:${diagnosticMethod}`);
  process.exitCode = 1;
} finally {
  held?.resolve();
  if (child && child.process.exitCode === null) {
    child.process.kill('SIGKILL');
    await child.process.exited;
  }
  proxy?.stop(true);
  await server?.stop();
  rmSync(scratch, { recursive: true, force: true });
}
