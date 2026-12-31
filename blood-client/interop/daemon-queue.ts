import assert from 'node:assert/strict';
import { request } from 'node:http';
import {
  chmodSync, closeSync, existsSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync,
  rmSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

assert.equal(Bun.version, '1.4.2', 'use the pinned Bun shell');
assert(process.argv[2] && process.argv[3], 'usage: daemon-queue.ts BLOOD_CLI BLOOD_SERVER');
const cli = resolve(process.argv[2]);
const server = resolve(process.argv[3]);
const scratch = mkdtempSync('/tmp/ns-queue-');
const client = join(scratch, 'client');
const deployment = join(scratch, 'server');
const root = join(scratch, 'notes');
const passwordFile = join(scratch, 'password');
const recoveryFile = join(scratch, 'recovery');

const password = 'disposable queue fixture password';
writeFileSync(passwordFile, password + '\n', { mode: 0o600 });

const env: NodeJS.ProcessEnv = { ...process.env, HOME: scratch, XDG_CONFIG_HOME: join(scratch, 'config') };
delete env.NANOSYNC_PASSWORD;
delete env.NANOSYNC_RECOVERY_SECRET;
delete env.NANOSYNC_LEGACY_CLI;

const children = new Set<ReturnType<typeof Bun.spawn>>();
const leases = new Map<string, number>();
let upstream = '';
let replica = '';
type HeadBarrier = {
  entered: ReturnType<typeof Promise.withResolvers<void>>;
  release: ReturnType<typeof Promise.withResolvers<void>>;
};
const barriers = new Set<HeadBarrier>();
let barrier: HeadBarrier | undefined;
let counting = false;
let failNextHead = false;
const proxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(incoming) {
  const address = new URL(incoming.url);
  const response = await fetch(`${upstream}${address.pathname}${address.search}`, {
    method: incoming.method, headers: incoming.headers,
    body: incoming.method === 'GET' ? undefined : await incoming.arrayBuffer(),
  });
  const bytes = await response.arrayBuffer();
  if (address.pathname === '/v1/head' && counting) {
    // Retain descriptors so inode reuse cannot disguise separate full-pass leases.
    for (const directory of [join(client, 'registry-lock'), replica]) {
      const descriptor = openSync(join(directory, '.sync-owner'), 'r');
      const stamp = fstatSync(descriptor);
      const key = `${directory}:${stamp.dev}:${stamp.ino}`;
      if (leases.has(key)) closeSync(descriptor);
      else leases.set(key, descriptor);
    }
    const held = barrier;
    if (held) {
      barrier = undefined;
      held.entered.resolve();
      await held.release.promise;
    }
  }
  if (address.pathname === '/v1/head' && failNextHead) {
    failNextHead = false;
    return Response.json({
      protocolVersion: 1, code: 'UNAVAILABLE', message: 'private fixture diagnostic',
    }, { status: 503 });
  }
  return new Response(bytes, { status: response.status, headers: response.headers });
} });

function holdHead() {
  assert.equal(barrier, undefined);
  const next = { entered: Promise.withResolvers<void>(), release: Promise.withResolvers<void>() };
  barriers.add(next);
  barrier = next;
  return next;
}

async function command(args: string[], expected = 0) {
  const child = Bun.spawn([cli, ...args, '--json', '--non-interactive'], {
    env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const [exit, out, err] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  assert.equal(exit, expected, err);
  const result = (out || err).trim().split('\n').at(-1)!;
  return JSON.parse(result).data;
}
const owner = (args: string[]) => command(['server', ...args, '--server-dir', deployment, '--yes']);
const invoke = (args: string[], expected = 0) =>
  command(['client', ...args, '--client-dir', client], expected);

async function launch(binary: string, args: string[], marker: RegExp) {
  const child = Bun.spawn([binary, ...args], { env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
  children.add(child);
  const ready = Promise.withResolvers<string>();
  const output = (async () => {
    let text = '';
    for await (const chunk of child.stdout) {
      text += new TextDecoder().decode(chunk);
      if (text.includes('\n')) ready.resolve(text.split('\n')[0]!);
    }
    return text;
  })();
  const errors = new Response(child.stderr).text();
  const address = await Promise.race([ready.promise, child.exited.then(async exit => {
    throw new Error(`exited before readiness (${exit}): ${await errors}`);
  })]);
  assert.match(address, marker);
  return { child, address, async stop() {
    if (child.exitCode === null) child.kill('SIGTERM');
    assert.equal(await child.exited, 0, await errors);
    assert.equal(await errors, '');
    await output;
    children.delete(child);
  } };
}

function rpc(method: string, params: object) {
  const admitted = Promise.withResolvers<string>();
  const result = Promise.withResolvers<any>();
  const written = Promise.withResolvers<void>();
  const body = JSON.stringify({ version: 1, method, params });
  const outgoing = request({ socketPath: join(client, 'daemon', 'control.sock'),
    method: 'POST', path: '/rpc', headers: {
      'content-type': 'application/json', 'content-length': Buffer.byteLength(body),
    } }, response => {
    let pending = '';
    response.setEncoding('utf8');
    response.on('data', chunk => {
      pending += chunk;
      while (pending.includes('\n')) {
        const end = pending.indexOf('\n');
        const line = JSON.parse(pending.slice(0, end));
        pending = pending.slice(end + 1);
        if (line.event === 'progress') admitted.resolve(line.message);
        else result.resolve(line);
      }
    });
    response.on('error', result.reject);
    response.on('end', () => result.reject(new Error('RPC ended without a final result')));
  });
  outgoing.on('finish', written.resolve);
  outgoing.on('error', error => { written.reject(error); admitted.reject(error); result.reject(error); });
  outgoing.end(body);
  // Keep the original rejected promises observable when their later barrier/result is awaited.
  void admitted.promise.catch(() => {});
  void result.promise.catch(() => {});
  void written.promise.catch(() => {});
  return {
    written: written.promise, admitted: admitted.promise, result: result.promise,
    disconnect: () => new Promise<void>(closed => {
      outgoing.once('close', closed);
      outgoing.destroy();
    }),
  };
}

async function successful(method: string, params: object = {}) {
  const reply = await rpc(method, params).result;
  assert.equal(reply.ok, true, JSON.stringify(reply));
  return reply.result;
}

try {
  await owner(['init', '--password-file', passwordFile]);
  const vault = await owner(['vaults', 'create', '--name', 'notes', '--recovery-output', recoveryFile]);
  const serving = await launch(server,
    ['--disposable-existing', deployment, '--port', '0'], /^http:\/\/127\.0\.0\.1:\d+$/);
  upstream = serving.address;
  const daemon = await launch(cli,
    ['client', 'daemon', '--client-dir', client], /^Client daemon listening at /);
  const add = ['connections', 'add', '--url', proxy.url.origin, '--alias', 'home',
    '--device-name', 'queue fixture', '--wait-ms', '0'];
  const pending = await invoke([...add, '--password-file', passwordFile], 3);
  await owner(['devices', 'approve', '--device-id', pending.deviceId]);
  await invoke(add);

  mkdirSync(root);
  writeFileSync(join(root, 'note.txt'), 'queue fixture plaintext\n');
  const binding = await invoke(['vaults', 'connect', '--server', 'home', '--vault', vault.vaultId,
    '--path', root, '--confirm-nonempty', '--recovery-file', recoveryFile]);
  await invoke(['vaults', 'pause', '--path', root]);
  await invoke(['sync', '--path', root]);
  replica = join(client, 'replicas', binding.connectionId);

  counting = true;
  const held = holdHead();
  const active = rpc('sync', { path: root });
  await held.entered.promise;
  console.log('barrier: actual full pass holds registry and replica leases');
  const queued = [rpc('sync', { path: root }), rpc('sync', { path: root })];
  assert.deepEqual(await Promise.all(queued.map(peer => peer.admitted)), ['Sync queued.', 'Sync queued.']);
  console.log('barrier: both queued requests admitted');

  const disconnected = rpc('sync', { path: root });
  assert.equal(await disconnected.admitted, 'Sync queued.');
  await disconnected.disconnect();

  const status = await successful('status');
  const point = status.points.find((item: any) => item.connectionId === binding.connectionId);
  assert.equal(point.running, true);
  assert.equal(point.queued, true);
  assert.equal(point.paused, true);
  assert.equal(point.openConflicts, null);
  assert.equal((await successful('points.list')).bindings.length, 1);
  assert.equal((await successful('connections.list')).connections.length, 1);
  assert.equal(leases.size, 2, 'one registry and replica lease while held');
  const additional: ReturnType<typeof rpc>[] = [];
  for (let index = 0; index < 61; index++) {
    const peer = rpc('sync', { path: root });
    assert.equal(await peer.admitted, 'Sync queued.');
    additional.push(peer);
  }
  const overflow = await rpc('sync', { path: root }).result;
  assert.equal(overflow.ok, false);
  assert.equal(overflow.code, 'DAEMON_BUSY', 'pending subscriptions have an explicit hard bound');
  console.log('barrier: live status and listings verified');
  held.release.resolve();
  const results = await Promise.all([
    active.result, ...queued.map(peer => peer.result), ...additional.map(peer => peer.result),
  ]);
  assert(results.every(reply => reply.ok), JSON.stringify(results));
  for (const reply of results.slice(1)) {
    assert.deepEqual(reply, results[1], 'coalesced peers share one final result');
  }
  const settled = (await successful('status')).points[0];
  assert.equal(settled.running, false);
  assert.equal(settled.queued, false);
  assert.equal(settled.paused, true);
  assert.equal(settled.openConflicts, 0);
  assert.equal(leases.size, 4, 'active plus exactly one follow-up under distinct full leases');
  assert.equal(readFileSync(join(root, 'note.txt'), 'utf8'), 'queue fixture plaintext\n');

  console.log('barrier: exactly one coalesced follow-up verified');

  const failed = holdHead();
  failNextHead = true;
  const failing = rpc('sync', { path: root });
  await failed.entered.promise;
  const retry = rpc('sync', { path: root });
  assert.equal(await retry.admitted, 'Sync queued.');
  failed.release.resolve();
  const rejected = await failing.result;
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, 'UNAVAILABLE');
  assert(!JSON.stringify(rejected).includes('private fixture diagnostic'));
  assert.equal((await retry.result).ok, true, 'remote failures belong only to their operation token');

  const refused = holdHead();
  const beforeRefusal = (await successful('status')).points[0].lastSuccess;
  const schedulePath = join(client, 'sync-schedule.json');
  const scheduleBytes = readFileSync(schedulePath);
  const unsaved = rpc('sync', { path: root });
  await refused.entered.promise;
  const unsavedQueued = rpc('sync', { path: root });
  assert.equal(await unsavedQueued.admitted, 'Sync queued.');
  chmodSync(schedulePath, 0o644);
  refused.release.resolve();
  assert.equal((await unsaved.result).ok, false, 'no active success before durable schedule save');
  assert.equal((await unsavedQueued.result).ok, false, 'no queued success before durable schedule save');
  assert.deepEqual(readFileSync(schedulePath), scheduleBytes);

  chmodSync(schedulePath, 0o600);
  const afterRefusal = (await successful('status')).points[0];
  assert.equal(afterRefusal.lastSuccess, beforeRefusal);
  assert.equal(afterRefusal.running, false);
  assert.equal(afterRefusal.status, 'paused');
  assert(afterRefusal.error);

  await successful('sync', { path: root });
  console.log('barrier: per-token remote failure and save-before-ack refusal verified');

  const stopping = holdHead();
  const interrupted = rpc('sync', { path: root });
  await stopping.entered.promise;
  const waiting = rpc('sync', { path: root });
  assert.equal(await waiting.admitted, 'Sync queued.');
  const stopped = daemon.stop();
  assert.equal((await waiting.result).ok, false, 'shutdown rejects queued peers');
  assert.equal((await interrupted.result).ok, false, 'HTTP cancellation drains active peer');
  await stopped;
  stopping.release.resolve();
  assert(!existsSync(join(client, 'daemon', 'control.sock')));
  assert(!existsSync(join(client, 'registry-lock', '.sync-owner')));
  assert(!existsSync(join(replica, '.sync-owner')));

  const restarted = await launch(cli,
    ['client', 'daemon', '--client-dir', client], /^Client daemon listening at /);
  counting = false;
  await successful('sync', { path: root });
  assert.equal((await successful('status')).points[0].paused, true);

  counting = true;
  const draining = holdHead();
  const last = rpc('sync', { path: root });
  await draining.entered.promise;
  const removal = rpc('points.disconnect', { path: root });
  await removal.written;
  assert.equal((await successful('status')).points[0].running, true);
  assert.equal((await successful('points.list')).bindings.length, 1);
  const racingSync = await rpc('sync', { path: root }).result;
  assert.equal(racingSync.code, 'DAEMON_BUSY', 'deferred controls close admission until drain');

  assert(existsSync(join(root, '.nanosync')), 'deferred disconnect cannot remove a live marker');
  assert(existsSync(join(replica, '.sync-owner')), 'worker retains its replica lease while removal waits');
  draining.release.resolve();
  assert.equal((await last.result).ok, true);
  const removed = await removal.result;
  assert.equal(removed.ok, true, JSON.stringify(removed));
  assert.equal(removed.result.filesPreserved, true);
  assert.equal((await successful('status')).points.length, 0);
  assert.equal(readFileSync(join(root, 'note.txt'), 'utf8'), 'queue fixture plaintext\n');
  await restarted.stop();
  await serving.stop();
  console.log('real daemon Queue Sync: live status/null conflicts, coalesced follow-up, '
    + 'cancellation, drain/restart passed');
} finally {
  for (const held of barriers) held.release.resolve();
  await proxy.stop(true);
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGTERM');
    await child.exited;
  }
  for (const descriptor of leases.values()) closeSync(descriptor);
  rmSync(scratch, { recursive: true, force: true });
}
