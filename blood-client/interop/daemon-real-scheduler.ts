import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runServer } from '../../packages/cli/src/server.ts';
import { daemonRequest } from '../../packages/cli/src/daemon-rpc.ts';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { HttpRemote, encryptChunk } from '../../packages/sync-core/src/index.ts';
import { parseProtocolErrorEnvelope } from '../../packages/protocol/src/index.ts';

const syncError = 'Synchronization failed; check the connection and retry.';
const controlledRefusal = { protocolVersion: 1, code: 'UNAVAILABLE', message: 'Controlled fixture refusal' };
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

const hopHeaders = ['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade'];

function endToEnd(headers: Headers) {
  const result = new Headers(headers);
  for (const name of (headers.get('connection') ?? '').split(',')) {
    if (name.trim()) result.delete(name.trim());
  }
  for (const name of [...hopHeaders, 'host', 'content-length']) result.delete(name);
  return result;
}

function framedResponse(method: string, status: number, headers: Headers, bytes: ArrayBuffer) {
  const forwarded = endToEnd(headers);
  const noBody = method === 'HEAD' || [204, 205, 304].includes(status);
  if (!noBody) forwarded.set('content-length', String(bytes.byteLength));
  if (status === 205) forwarded.set('content-length', '0');
  return new Response(noBody ? null : bytes, { status, headers: forwarded });
}

function requestClass(method: string, path: string) {
  if (method === 'GET' && path === '/v1/health') return 'health';
  if (method === 'GET' && path === '/v1/capabilities') return 'capabilities';
  if (path === '/v1/head') return 'head';
  if (path === '/v1/head/advance') return 'advance';
  if (path === '/v1/objects/presence') return 'presence';
  if (path.startsWith('/v1/objects/')) return 'object';
  if (path.startsWith('/v1/revisions')) return 'revision';
  if (path.startsWith('/v1/jobs')) return 'job';
  return 'other';
}

function authorized(kind: string, authorization: string | null, token: string) {
  return kind === 'health' || kind === 'capabilities' || authorization === `Bearer ${token}`;
}

async function relaySelfCheck() {
  assert.deepEqual(parseProtocolErrorEnvelope(controlledRefusal), controlledRefusal);
  assert.throws(() => parseProtocolErrorEnvelope({ error: { code: 'UNAVAILABLE', message: 'Controlled fixture refusal' } }));
  assert(authorized('health', null, 'fixture'));
  assert(authorized('capabilities', null, 'fixture'));
  assert.equal(requestClass('POST', '/v1/health'), 'other');
  assert.equal(requestClass('HEAD', '/v1/capabilities'), 'other');
  for (const kind of ['head', 'advance', 'presence', 'object', 'revision', 'job', 'other']) {
    assert(!authorized(kind, null, 'fixture'));
    assert(!authorized(kind, 'Bearer wrong', 'fixture'));
    assert(authorized(kind, 'Bearer fixture', 'fixture'));
  }
  const headers = new Headers({ connection: 'keep-alive, x-fixture-hop',
    'x-fixture-hop': 'discard', 'transfer-encoding': 'chunked', 'content-length': '99',
    'content-type': 'application/octet-stream', 'content-encoding': 'gzip',
    authorization: 'Bearer fixture', 'x-nanosync-vault-id': 'fixture', 'idempotency-key': 'fixture' });
  const forwarded = endToEnd(headers);
  for (const name of [...hopHeaders, 'content-length', 'x-fixture-hop']) assert(!forwarded.has(name));
  assert.equal(forwarded.get('content-type'), 'application/octet-stream');
  assert.equal(forwarded.get('content-encoding'), 'gzip');
  for (const name of ['authorization', 'x-nanosync-vault-id', 'idempotency-key']) {
    assert.equal(forwarded.get(name), headers.get(name));
  }
  for (const status of [200, 204, 205, 304]) {
    const response = framedResponse('GET', status, headers, new ArrayBuffer(0));
    assert.equal((await response.arrayBuffer()).byteLength, 0);
    assert.equal(response.headers.get('content-length'), [200, 205].includes(status) ? '0' : null);
    if (status !== 200) assert.equal(response.body, null);
  }
  const head = framedResponse('HEAD', 200, headers, new ArrayBuffer(7));
  assert.equal(head.body, null);
  const body = framedResponse('GET', 200, headers, new ArrayBuffer(7));
  assert.equal(body.headers.get('content-length'), '7');
  assert.equal((await body.arrayBuffer()).byteLength, 7);
}

async function socketGone(path: string) {
  await new Promise<void>((accept, reject) => {
    const socket = connect(path);
    socket.once('connect', () => { socket.destroy(); reject(Error('daemon socket still live')); });
    socket.once('error', error => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') accept();
      else reject(error);
    });
  });
}

export async function daemonRealScheduler(binary: string, port: () => Promise<number>) {
  assert.equal(Bun.version, '1.4.2');
  await relaySelfCheck();
  console.log('RELAY_SELF_CHECK_PASS');
  for (const engine of ['blood', 'legacy'] as const) {
    await scenario(engine, binary, await port());
    console.log(engine === 'blood' ? 'BLOOD_REAL_SCHEDULER_PASS' : 'LEGACY_REAL_SCHEDULER_PASS');
  }
  console.log('daemon-real-scheduler: paired ordinary Blood/legacy nonempty success, one failed full pass, retained success/state, automatic queued retry publication and journal cleanup passed');
}

async function scenario(engine: 'blood' | 'legacy', binary: string, port: number) {
  const scratch = mkdtempSync(join(tmpdir(), 'nanosync-real-scheduler-'));
  const failedHead = Promise.withResolvers<void>();
  const failRelease = Promise.withResolvers<void>();
  const retryHead = Promise.withResolvers<void>();
  const retryRelease = Promise.withResolvers<void>();
  const published = Promise.withResolvers<void>();
  const publishRelease = Promise.withResolvers<void>();
  const resumedHead = Promise.withResolvers<void>();
  const resumeRelease = Promise.withResolvers<void>();
  const nextPoll = Promise.withResolvers<void>();
  const changedRelease = Promise.withResolvers<void>();
  const applying = Promise.withResolvers<void>();
  const applyRelease = Promise.withResolvers<void>();
  const violation = Promise.withResolvers<never>();
  let phase: 'initial' | 'fail' | 'retry' | 'publish' | 'done' | 'resume' | 'idle' | 'changed' | 'apply' = 'initial';
  let idleHeads = 0;
  let idleReplies = 0;
  let expectedHead: { revisionId: string | null; sequence: number } | undefined;
  let closing = false;
  let stage = 'setup';
  // Barriers observe this rejection; also handle violations before the first barrier is installed.
  void violation.promise.catch(() => {});
  let failures = 0;
  let retryHeads = 0;
  let advances = 0;
  let server: Awaited<ReturnType<typeof runServer>> | undefined;
  let relay: ReturnType<typeof Bun.serve> | undefined;
  let daemon: ReturnType<typeof Bun.spawn< 'ignore', 'pipe', 'pipe'>> | undefined;
  let watcher: ReturnType<typeof watch> | undefined;
  try {
    const serverDir = join(scratch, 'server');
    const client = join(scratch, 'client');
    const root = join(scratch, 'worktree');
    const prefix = join(scratch, 'standalone prefix', 'bin');
    for (const directory of [serverDir, client, root, prefix]) mkdirSync(directory, { recursive: true, mode: 0o700 });
    writeFileSync(join(serverDir, 'pepper.hex'), 'a'.repeat(64), { mode: 0o600 });
    server = await runServer({ directory: serverDir, host: '127.0.0.1', port });
    const ownedUpstream = new URL(server.url);
    assert.equal(ownedUpstream.protocol, 'http:');
    assert.equal(ownedUpstream.hostname, '127.0.0.1');
    assert.equal(ownedUpstream.port, String(port));
    assert.equal(ownedUpstream.pathname, '/');
    assert(!ownedUpstream.username && !ownedUpstream.password && !ownedUpstream.search && !ownedUpstream.hash);
    await bootstrapWorkflow(client, server.url, join(serverDir, 'bootstrap.hex'),
      'disposable scheduler password', async () => {});
    const saved = credentials(client);
    const upstream = server.url;
    const remote = new HttpRemote({ ...saved, fetch });
    const master = Buffer.from(saved.masterKey, 'hex');
    relay = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(incoming) {
      let operation = 'classify';
      let kind = 'other';
      const method = ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'].includes(incoming.method)
        ? incoming.method : 'OTHER';
      const requestPhase = phase;
      try {
        assert(!closing);
        const url = new URL(incoming.url);
        assert.equal(url.origin, relay!.url.origin);
        assert(!url.username && !url.password && !url.hash);
        kind = requestClass(incoming.method, url.pathname);
        operation = 'authorize';
        if (!authorized(kind, incoming.headers.get('authorization'), saved.token)) {
          return new Response(null, { status: 401 });
        }
        operation = 'hold';
        if (phase === 'resume' && kind === 'head') {
          resumedHead.resolve();
          await resumeRelease.promise;
          assert(!closing);
          phase = 'done';
        }
        if (phase === 'idle') {
          assert.equal(incoming.method, 'GET');
          assert.equal(kind, 'head', 'idle interval must contain only head traffic');
          assert(++idleHeads <= 2);
          if (idleHeads === 2) {
            assert.equal(idleReplies, 1);
            nextPoll.resolve();
            await changedRelease.promise;
            assert(!closing);
            assert.equal(phase, 'changed');
          }
        }
        if (url.pathname === '/v1/head' && phase === 'fail') {
          assert.equal(incoming.method, 'GET');
          phase = 'retry';
          failures++;
          failedHead.resolve();
          await failRelease.promise;
          assert(!closing);
          return Response.json(controlledRefusal, { status: 503 });
        }
        if (url.pathname === '/v1/head' && phase === 'retry') {
          assert.equal(incoming.method, 'GET');
          assert.equal(++retryHeads, 1);
          retryHead.resolve();
          await retryRelease.promise;
          assert(!closing);
          phase = 'publish';
        }
        operation = 'request-body';
        const payload = ['GET', 'HEAD'].includes(incoming.method) ? undefined : await incoming.arrayBuffer();
        const headers = endToEnd(incoming.headers);
        if (payload !== undefined) headers.set('content-length', String(payload.byteLength));
        const target = new URL(url.pathname + url.search, upstream);
        assert.equal(target.origin, ownedUpstream.origin);
        assert(!closing);
        operation = 'upstream';
        const response = await fetch(target, {
          method: incoming.method, headers, body: payload, redirect: 'error', decompress: false,
        });
        operation = 'response-body';
        const bytes = await response.arrayBuffer();
        operation = 'publication-hold';
        if (requestPhase === 'idle') {
          assert.equal(response.status, 200);
          const head = JSON.parse(Buffer.from(bytes).toString());
          assert.deepEqual({ revisionId: head.revisionId, sequence: head.sequence }, expectedHead);
          if (phase === 'idle') assert.equal(++idleReplies, 1);
        }
        if (phase === 'changed' && kind === 'revision' && incoming.method === 'GET') {
          assert.equal(response.status, 200);
          phase = 'apply';
          applying.resolve();
          await applyRelease.promise;
          assert(!closing);
        }
        if (url.pathname === '/v1/head/advance' && phase !== 'initial') {
          assert.equal(phase, 'publish');
          assert.equal(response.status, 200);
          assert.equal(++advances, 1);
          published.resolve();
          await publishRelease.promise;
          assert(!closing);
          phase = 'done';
        }
        operation = 'response-frame';
        return framedResponse(incoming.method, response.status, response.headers, bytes);
      } catch {
        console.log(`RELAY_BLOCKED ${engine} ${requestPhase} ${method} ${kind} ${operation} owned-loopback`);
        violation.reject(Error('relay invariant failed (details withheld)'));
        return new Response(null, { status: 500 });
      }
    } });
    stage = 'public-auth-preflight';
    for (const path of ['/v1/health', '/v1/capabilities']) {
      const actual: Response = await fetch(new URL(path, relay.url), { redirect: 'error' });
      const direct: Response = await fetch(new URL(path, upstream), { redirect: 'error' });
      assert.equal(actual.status, 200);
      assert.equal(actual.headers.get('content-type'), direct.headers.get('content-type'));
      assert.deepEqual(await actual.json(), await direct.json());
    }
    for (const authorization of [null, 'Bearer wrong']) {
      const headers = authorization ? { authorization } : undefined;
      const direct = await fetch(new URL('/v1/head', upstream), { headers, redirect: 'error' });
      assert.equal(direct.status, 401);
      await direct.arrayBuffer();
      const denied: Response = await fetch(new URL('/v1/head', relay.url), { headers, redirect: 'error' });
      assert.equal(denied.status, 401);
      assert.equal((await denied.arrayBuffer()).byteLength, 0);
    }
    console.log(`PUBLIC_AUTH_PREFLIGHT_PASS ${engine}`);
    stage = 'startup';
    const serverId = randomUUID();
    const id = saved.deviceId;
    const records = {
      [`servers/${serverId}.json`]: { version: 1, serverId, deviceId: id, name: 'fixture',
        baseUrl: relay.url.origin, token: saved.token },
      [`keys/${serverId}-${saved.vaultId}.json`]: { version: 1, serverId, vaultId: saved.vaultId, masterKey: saved.masterKey },
      [`connections/${id}.json`]: { version: 1, connectionId: id, root, serverId, deviceId: id, vaultId: saved.vaultId },
    };
    for (const [path, record] of Object.entries(records)) {
      mkdirSync(join(client, path.split('/')[0]!), { mode: 0o700 });
      writeFileSync(join(client, path), JSON.stringify(record), { mode: 0o600 });
    }
    writeFileSync(join(root, '.nanosync'), JSON.stringify({ version: 1, connectionId: id }), { mode: 0o600 });
    const schedulePath = join(client, 'sync-schedule.json');
    writeFileSync(schedulePath, JSON.stringify({ [id]: { paused: true, lastSuccess: null } }), { mode: 0o600 });
    const protectedFiles = Object.keys(records).map(path => [path, readFileSync(join(client, path))] as const);
    const copied = join(prefix, 'nanosync');
    copyFileSync(resolve(binary), copied);
    chmodSync(copied, 0o700);
    const executable = engine === 'blood' ? [copied]
      : [process.execPath, resolve(import.meta.dir, '../../packages/cli/src/main.ts')];
    daemon = Bun.spawn([...executable, 'client', 'daemon', '--json', '--non-interactive', '--client-dir', client], {
      cwd: scratch, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
      env: { HOME: scratch, PATH: prefix, TERM: 'dumb', NO_COLOR: '1',
        NANOSYNC_LEGACY_CLI: '/absent/legacy', LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH ?? '' },
    });
    const child = daemon;
    const output = new Response(child.stdout).text();
    const ready = Promise.withResolvers<void>();
    const announcement = `Client daemon listening at ${join(client, 'daemon', 'control.sock')}\n`;
    const errors = (async () => {
      let text = '';
      for await (const bytes of child.stderr) {
        text += new TextDecoder().decode(bytes);
        assert(announcement.startsWith(text), 'unexpected daemon stderr (withheld)');
        if (text === announcement) ready.resolve();
      }
      assert.equal(text, announcement);
    })();
    const live = <T>(event: Promise<T>) => Promise.race([event, violation.promise,
      errors.then(() => { throw Error('daemon stderr ended before barrier'); }),
      child.exited.then(() => { throw Error('daemon exited before barrier'); })]);
    await live(ready.promise);
    const status = async () => {
      const reply = await daemonRequest(client, 'status', {});
      assert.equal(reply.points.length, 1);
      assert.equal(reply.points[0]!.connectionId, id);
      return reply.points[0]!;
    };
    const rows = (sql: string) => {
      const database = new Database(join(client, 'replicas', id, 'local.sqlite'), { readonly: true });
      try { return database.query(sql).all(); } finally { database.close(); }
    };
    const note = join(root, 'note.txt');
    const initial = 'first nonempty explicit publication\n';
    writeFileSync(note, initial);
    stage = 'initial-sync';
    const first = await live(daemonRequest(client, 'sync', { path: root }));
    assert.deepEqual(await remote.head(), { revisionId: first.revisionId, sequence: first.sequence });
    const completed = await status();
    assert.equal(completed.running, false);
    assert.equal(completed.error, null);
    assert.equal(completed.paused, true);
    assert.equal(typeof completed.lastSuccess, 'number');
    assert(Number.isSafeInteger(completed.lastSuccess) && completed.lastSuccess! >= 0);
    const schedule = readFileSync(schedulePath);
    const oldHeads = rows('SELECT * FROM heads ORDER BY kind');
    const oldProposals = rows('SELECT * FROM proposals');
    assert.deepEqual(oldProposals, []);
    const oldRemote = await remote.head();
    const oldManifest = await remote.manifest(first.revisionId, master);
    assert.equal(oldManifest.manifest.entries.find(entry => entry.kind === 'file' && entry.name === 'note.txt')?.sha256,
      digest(initial));
    stage = 'failure-hold';
    phase = 'fail';
    const failed = daemonRequest(client, 'sync', { path: root }).then(
      () => { throw Error('controlled full pass unexpectedly succeeded'); },
      error => { assert(error instanceof Error); assert.match(error.message, /Synchronization failed|Server request failed \(503\)/); },
    );
    await live(Promise.race([failedHead.promise, failed.then(() => { throw Error('failure preceded relay barrier'); })]));
    const dirty = 'dirty work must survive failed full sync and publish automatically\n';
    writeFileSync(note, dirty);
    assert.deepEqual(await daemonRequest(client, 'points.resume', { connectionId: id }), { paused: false });
    const resumedSchedule = readFileSync(schedulePath);
    assert.deepEqual(JSON.parse(resumedSchedule.toString()), { [id]: { paused: false, lastSuccess: completed.lastSuccess } });
    assert.equal((await status()).running, true);
    failRelease.resolve();
    await live(failed);
    await live(retryHead.promise);
    stage = 'failure-status';
    const afterFailure = await status();
    assert.equal(afterFailure.running, true);
    stage = 'failure-error';
    assert.equal(afterFailure.error, syncError);
    assert.equal(afterFailure.lastSuccess, completed.lastSuccess);
    assert.deepEqual(readFileSync(schedulePath), resumedSchedule);
    assert.equal(readFileSync(note, 'utf8'), dirty);
    assert.deepEqual(await remote.head(), oldRemote);
    assert.deepEqual(await remote.manifest(first.revisionId, master), oldManifest);
    assert.deepEqual(rows('SELECT * FROM heads ORDER BY kind'), oldHeads);
    assert.deepEqual(rows('SELECT * FROM proposals'), oldProposals);
    for (const [path, bytes] of protectedFiles) assert.deepEqual(readFileSync(join(client, path)), bytes);
    assert.equal(failures, 1);
    assert.equal(retryHeads, 1);
    stage = 'retry-publication';
    retryRelease.resolve();
    await live(published.promise);
    const newHead = await remote.head();
    assert.equal(newHead.sequence, oldRemote.sequence + 1);
    assert.notEqual(newHead.revisionId, oldRemote.revisionId);
    assert(newHead.revisionId);
    const newManifest = await remote.manifest(newHead.revisionId, master);
    assert.equal(newManifest.manifest.entries.find(entry => entry.kind === 'file' && entry.name === 'note.txt')?.sha256,
      digest(dirty));
    // Pausing an already active retry prevents unrelated observer/poll follow-ups, not that retry.
    await daemonRequest(client, 'points.pause', { connectionId: id });
    const persisted = Promise.withResolvers<void>();
    watcher = watch(client, (_event, filename) => {
      if (filename === 'sync-schedule.json') persisted.resolve();
    });
    publishRelease.resolve();
    await live(persisted.promise);
    stage = 'recovered-status';
    const recovered = await status();
    assert.equal(recovered.running, false);
    assert.equal(recovered.error, null);
    assert.equal(recovered.paused, true);
    assert.equal(typeof recovered.lastSuccess, 'number');
    assert(recovered.lastSuccess! >= completed.lastSuccess!);
    assert.deepEqual(JSON.parse(readFileSync(schedulePath, 'utf8')), { [id]: { paused: true, lastSuccess: recovered.lastSuccess } });
    assert.deepEqual(rows('SELECT * FROM proposals'), []);
    assert.deepEqual(rows("SELECT revision,sequence FROM heads WHERE kind='applied'"), [
      { revision: newHead.revisionId, sequence: newHead.sequence },
    ]);
    assert.deepEqual(rows("SELECT id FROM operations WHERE kind IN ('apply','publish') AND state<>'done'"), []);
    assert.equal(readFileSync(note, 'utf8'), dirty);
    assert.equal(failures, 1);
    assert.equal(advances, 1);
    for (const [path, bytes] of protectedFiles) assert.deepEqual(readFileSync(join(client, path)), bytes);
    watcher.close();
    watcher = undefined;
    stage = 'resume-full-pass';
    phase = 'resume';
    await live(daemonRequest(client, 'points.resume', { connectionId: id }));
    await live(resumedHead.promise);
    const resumed = Promise.withResolvers<void>();
    watcher = watch(client, (_event, filename) => {
      if (filename === 'sync-schedule.json') resumed.resolve();
    });
    resumeRelease.resolve();
    await live(resumed.promise);
    const settled = await status();
    assert.equal(settled.running, false);
    assert.equal(settled.paused, false);
    assert.equal(settled.error, null);
    assert.equal(typeof settled.lastSuccess, 'number');
    assert(Number.isSafeInteger(settled.lastSuccess));
    const idleSchedule = readFileSync(schedulePath);
    assert.deepEqual(JSON.parse(idleSchedule.toString()), { [id]: { paused: false, lastSuccess: settled.lastSuccess } });
    const idleJournal = ['SELECT * FROM heads ORDER BY kind', 'SELECT * FROM proposals',
      'SELECT * FROM operations ORDER BY id'].map(sql => [sql, rows(sql)] as const);
    expectedHead = newHead;
    stage = 'equal-head-next-poll';
    phase = 'idle';
    await live(nextPoll.promise);
    // The next genuine poll cannot start until the preceding equal-head action completes.
    assert.equal(idleHeads, 2);
    assert.equal(idleReplies, 1);
    const idleStatus = await status();
    assert.equal(idleStatus.lastSuccess, settled.lastSuccess);
    assert.equal(idleStatus.error, null);
    assert.equal(idleStatus.paused, false);
    assert.deepEqual(readFileSync(schedulePath), idleSchedule);
    for (const [sql, snapshot] of idleJournal) assert.deepEqual(rows(sql), snapshot);
    assert.equal(readFileSync(note, 'utf8'), dirty);
    assert.deepEqual(await remote.head(), newHead);
    assert.equal(advances, 1);
    console.log(`EQUAL_HEAD_IDLE_PASS ${engine}`);

    stage = 'independent-upstream-publish';
    const remoteText = 'independent upstream change after recovered idle poll\n';
    const chunk = await encryptChunk(Buffer.from(remoteText), master, saved.vaultId);
    const manifest = structuredClone(newManifest.manifest);
    manifest.revisionId = randomUUID();
    manifest.parents = [newHead.revisionId];
    const entry = manifest.entries.find(item => item.name === 'note.txt');
    assert(entry?.kind === 'file');
    Object.assign(entry, { size: Buffer.byteLength(remoteText), sha256: digest(remoteText),
      chunks: [{ objectId: chunk.reference.objectId, length: Buffer.byteLength(remoteText) }] });
    const independent = await remote.publish(manifest, [], [chunk], master, newHead.revisionId,
      '2026-01-02T00:00:00.000Z');
    assert.equal(independent.status, 'accepted');
    const changedHead = await remote.head();
    assert.equal(changedHead.revisionId, manifest.revisionId);
    assert.equal(changedHead.sequence, newHead.sequence + 1);
    expectedHead = changedHead;
    // This held automatic poll now sees a real changed head, not a fabricated catalog.
    phase = 'changed';
    stage = 'changed-head-auto-apply';
    changedRelease.resolve();
    await live(applying.promise);
    await live(daemonRequest(client, 'points.pause', { connectionId: id }));
    watcher.close();
    const applied = Promise.withResolvers<void>();
    watcher = watch(client, (_event, filename) => {
      if (filename === 'sync-schedule.json') applied.resolve();
    });
    applyRelease.resolve();
    await live(applied.promise);
    const final = await status();
    assert.equal(final.running, false);
    assert.equal(final.error, null);
    assert.equal(final.paused, true);
    assert.equal(typeof final.lastSuccess, 'number');
    assert(Number.isSafeInteger(final.lastSuccess));
    assert.deepEqual(JSON.parse(readFileSync(schedulePath, 'utf8')), { [id]: { paused: true, lastSuccess: final.lastSuccess } });
    assert.equal(readFileSync(note, 'utf8'), remoteText);
    assert.deepEqual(rows("SELECT revision,sequence FROM heads WHERE kind='applied'"), [
      { revision: changedHead.revisionId, sequence: changedHead.sequence },
    ]);
    assert.deepEqual(rows('SELECT * FROM proposals'), []);
    assert.deepEqual(rows("SELECT id FROM operations WHERE kind IN ('apply','publish') AND state<>'done'"), []);
    assert.deepEqual(await remote.head(), changedHead);
    assert.equal(advances, 1);
    for (const [path, bytes] of protectedFiles) assert.deepEqual(readFileSync(join(client, path)), bytes);
    console.log(`CHANGED_HEAD_AUTO_APPLY_PASS ${engine}`);
    stage = 'graceful-stop';
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0);
    assert.equal(await output, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
    await errors;
    await socketGone(join(client, 'daemon', 'control.sock'));
    for (const path of ['daemon', 'registry-lock', `replicas/${id}`]) {
      assert(!existsSync(join(client, path, '.sync-owner')));
    }
    assert.equal(JSON.parse(schedule.toString())[id].lastSuccess, completed.lastSuccess);
  } catch (error) {
    console.log(`SCENARIO_BLOCKED ${engine} ${stage}`);
    throw error;
  } finally {
    closing = true;
    watcher?.close();
    failRelease.resolve(); retryRelease.resolve(); publishRelease.resolve();
    resumeRelease.resolve(); changedRelease.resolve(); applyRelease.resolve();
    if (daemon?.exitCode === null) daemon.kill('SIGKILL');
    if (daemon) await daemon.exited;
    await relay?.stop(true);
    try { await server?.stop(); } finally {
      rmSync(scratch, { recursive: true, force: true });
      assert(!existsSync(scratch));
    }
  }
}
