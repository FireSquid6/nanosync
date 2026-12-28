import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, existsSync, linkSync, lstatSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { startDaemon } from '../../packages/cli/src/daemon.ts';
import { daemonRequest } from '../../packages/cli/src/daemon-rpc.ts';
import { enrollServer, pendingEnrollments, servers } from '../../packages/cli/src/vault-client.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { acquireSyncLock } from '../../packages/cli/src/sync-lock.ts';
import { privateDirectory } from '../../packages/cli/src/security.ts';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2] && process.argv[3], 'usage: bun daemon-enrollment.ts BLOOD_DAEMON BLOOD_SERVER');
const daemonBinary = resolve(process.argv[2]);
const serverBinary = resolve(process.argv[3]);
const scratch = mkdtempSync('/tmp/ns-enroll-');
const deployment = join(scratch, 'server');
const password = 'disposable enrollment fixture password';
let upstream = '';
let loseReply = false;
let redirectLogin = '';
let unsupportedCapabilities = false;
let decideOnSubmission: 'approve' | 'deny' | undefined;
const submissions: string[] = [];
let notifySubmission: (() => void) | undefined;
const proxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
  const path = new URL(request.url).pathname;
  if (path === '/v1/auth/password' && redirectLogin) return Response.redirect(redirectLogin, 302);
  const body = request.method === 'GET' ? undefined : await request.text();
  const headers = new Headers(request.headers);
  headers.delete('transfer-encoding');
  if (body !== undefined) headers.set('content-length', String(Buffer.byteLength(body)));
  const response = await fetch(`${upstream}${path}`, { method: request.method, headers, body });
  if (path === '/v1/capabilities' && unsupportedCapabilities) {
    return Response.json({ ...await response.json(), protocolVersions: [2] });
  }
  if (path === '/v1/auth/enrollments' && body) {
    const submission = JSON.parse(body);
    submissions.push(body);
    notifySubmission?.();
    notifySubmission = undefined;
    if (decideOnSubmission) {
      const decision = decideOnSubmission;
      decideOnSubmission = undefined;
      await owner('decide', { protocolVersion: 1, deviceId: submission.deviceId, decision });
    }
    if (loseReply) {
      loseReply = false;
      await response.arrayBuffer();
      return new Response('lost response', { status: 503 });
    }
  }
  return response;
} });
const url = proxy.url.href.replace(/\/$/, '');
const pendingName = `${createHash('sha256').update(url).digest('hex')}.json`;
const pendingPath = (root: string) => join(root, 'pending', pendingName);
const loadPending = (root: string) => JSON.parse(readFileSync(pendingPath(root), 'utf8'));
const params = (alias: string) => ({ url, alias, deviceName: `${alias} device`, waitMs: 0 });
let daemon: Awaited<ReturnType<typeof startDaemon>> | undefined;
let server: Awaited<ReturnType<typeof runServer>> | undefined;

async function command(args: string[], input?: unknown) {
  const child = Bun.spawn([serverBinary, ...args], {
    stdin: input === undefined ? 'ignore' : new Blob([JSON.stringify(input)]), stdout: 'pipe', stderr: 'pipe',
  });
  const [code, out, error] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  assert.equal(code, 0, 'server owner command failed');
  assert(!error.includes(password));
  return out.trim() ? JSON.parse(out) : undefined;
}
async function owner(operation: string, input: unknown = {}) {
  return command(['--disposable-owner', deployment], { operation, input });
}
async function foreground(binary: string, args: string[], expected: RegExp) {
  const child = Bun.spawn([binary, ...args], { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
  const ready = Promise.withResolvers<string>();
  const output = (async () => {
    let text = '';
    for await (const bytes of child.stdout) {
      text += new TextDecoder().decode(bytes);
      if (text.endsWith('\n')) ready.resolve(text.trim());
    }
    return text;
  })();
  const errors = new Response(child.stderr).text();
  const address = await Promise.race([
    ready.promise,
    child.exited.then(async () => { throw new Error(`preview exited before ready: ${await errors}`); }),
  ]);
  assert.match(address, expected);
  return { address, async stop() {
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0, 'preview failed to stop cleanly');
    assert.equal((await output).trim(), address);
    assert(!(await errors).includes(password));
  } };
}
async function bloodDaemon(root: string) {
  privateDirectory(root);
  const process = await foreground(daemonBinary, ['--client-dir', root], /^ready$/);
  return { socketPath: join(root, 'daemon', 'control.sock'), stop: process.stop };
}
function privateState(root: string) {
  for (const leaf of ['pending', 'servers', 'daemon']) {
    const path = join(root, leaf);
    if (existsSync(path)) assert.equal(lstatSync(path).mode & 0o777, 0o700);
  }
  if (existsSync(pendingPath(root))) assert.equal(lstatSync(pendingPath(root)).mode & 0o777, 0o600);
}
function redacted(value: unknown, token?: string) {
  const text = JSON.stringify(value);
  assert(!text.includes(password));
  if (token) assert(!text.includes(token));
  assert(!/"(?:token|fingerprint|password|masterKey)"/.test(text));
}
async function stopDaemon() { await daemon?.stop(); daemon = undefined; }

try {
  await command(['--disposable-init', deployment]);
  await owner('setup', { protocolVersion: 1, password });
  const preview = await foreground(serverBinary, ['--disposable-existing', deployment, '--port', '0'], /^http:\/\/127\.0\.0\.1:\d+$/);
  server = { url: preview.address, stop: preview.stop };
  upstream = server.url;
  // Self-signed TLS and redirects must not receive forwarded enrollment credentials.
  const tlsRoot = privateDirectory(join(scratch, 'tls'));
  const certPath = join(scratch, 'cert.pem'), keyPath = join(scratch, 'key.pem');
  const certificate = Bun.spawnSync(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', keyPath, '-out', certPath, '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost']);
  assert.equal(certificate.exitCode, 0, 'development-shell OpenSSL is required for TLS verification');
  let untrustedRequests = 0;
  const untrusted = Bun.serve({ hostname: '127.0.0.1', port: 0,
    tls: { cert: Bun.file(certPath), key: Bun.file(keyPath) },
    fetch() { untrustedRequests++; return new Response('{}'); } });
  let redirectedRequests = 0;
  const redirected = Bun.serve({ hostname: '127.0.0.1', port: 0,
    fetch() { redirectedRequests++; return new Response('{}'); } });
  try {
    daemon = await bloodDaemon(tlsRoot);
    await assert.rejects(daemonRequest(tlsRoot, 'connections.enroll', {
      ...params('TLS'), url: `https://localhost:${untrusted.port}`, password,
    }));
    assert.equal(untrustedRequests, 0, 'untrusted TLS must fail before HTTP credentials are sent');
    redirectLogin = redirected.url.href;
    await assert.rejects(daemonRequest(tlsRoot, 'connections.enroll', { ...params('Redirect'), password }));
    assert.equal(redirectedRequests, 0, 'password requests must not follow redirects');
    assert(!existsSync(pendingPath(tlsRoot)));
    for (const unsafe of ['http://remote.example.test', 'http://user:secret@localhost', `${url}/?query=1`]) {
      await assert.rejects(
        daemonRequest(tlsRoot, 'connections.enroll', { ...params('Unsafe'), url: unsafe, password }),
        { code: 'INVALID_INPUT' },
      );
    }
  } finally {
    redirectLogin = '';
    untrusted.stop(true); redirected.stop(true);
    await stopDaemon();
  }

  const root = privateDirectory(join(scratch, 'client'));
  daemon = await bloodDaemon(root);
  const first = await daemonRequest(root, 'connections.enroll', { ...params('Home'), password });
  assert.equal(first.status, 'pending');
  const saved = loadPending(root);
  const bytes = readFileSync(pendingPath(root));
  privateState(root);
  assert.equal((await owner('pending')).length, 1);
  const listed = await daemonRequest(root, 'connections.list', {});
  const fingerprintPrefix = Buffer.from(saved.fingerprint, 'base64url').subarray(0, 8).toString('hex');
  assert.equal(listed.pending[0]?.verificationCode, `${saved.deviceId}-${fingerprintPrefix}`.toUpperCase());
  redacted(first, saved.token); redacted(listed, saved.token);
  await assert.rejects(daemonRequest(root, 'connections.enroll', { ...params('Other') }));
  await assert.rejects(daemonRequest(root, 'connections.enroll', { ...params('Home'), fresh: true, password }));
  assert(readFileSync(pendingPath(root)).equals(bytes), 'pending request is unchanged');
  chmodSync(pendingPath(root), 0o644);
  await assert.rejects(daemonRequest(root, 'connections.enroll', params('Home')));
  chmodSync(pendingPath(root), 0o600);
  const hardlink = join(scratch, 'linked-request');
  linkSync(pendingPath(root), hardlink);
  await assert.rejects(daemonRequest(root, 'connections.enroll', params('Home')));
  unlinkSync(hardlink);
  assert(readFileSync(pendingPath(root)).equals(bytes), 'unsafe reads do not rewrite the request');
  await stopDaemon();
  daemon = await bloodDaemon(root);
  await owner('decide', { protocolVersion: 1, deviceId: saved.deviceId, decision: 'approve' });
  const approved = await daemonRequest(root, 'connections.enroll', { ...params('Home'), deviceName: 'ignored on resume' });
  assert.equal(approved.status, 'approved');
  const registration = servers(root)[0]!;
  privateState(root);
  assert.equal(lstatSync(join(root, 'servers', `${saved.serverId}.json`)).mode & 0o777, 0o600);
  assert.equal(registration.deviceId, saved.deviceId);
  assert.equal(registration.serverId, saved.serverId);
  assert(registration.token === saved.token, 'saved credential survives approval');
  assert(!existsSync(pendingPath(root)));
  const credentialBytes = readFileSync(join(root, 'servers', `${saved.serverId}.json`));
  assert.deepEqual(await daemonRequest(root, 'connections.enroll', { ...params('unused alias'), password: 'wrong ignored password' }), approved);
  assert(readFileSync(join(root, 'servers', `${saved.serverId}.json`)).equals(credentialBytes));
  await assert.rejects(daemonRequest(root, 'connections.enroll', { ...params('Home'), url: `${url}/other`, password }));
  redacted(approved, saved.token);
  // Both daemons consume the same registration and sanitized reply formats.
  await stopDaemon();
  daemon = await startDaemon({ directory: root });
  assert.deepEqual(await daemonRequest(root, 'connections.list', {}), { connections: [approved], pending: [] });
  await stopDaemon();

  const deniedRoot = privateDirectory(join(scratch, 'denied'));
  daemon = await bloodDaemon(deniedRoot);
  assert.equal((await daemonRequest(deniedRoot, 'connections.enroll', { ...params('Denied'), password })).status, 'pending');
  const rejected = loadPending(deniedRoot);
  await owner('decide', { protocolVersion: 1, deviceId: rejected.deviceId, decision: 'deny' });
  assert.equal((await daemonRequest(deniedRoot, 'connections.enroll', params('Denied'))).status, 'denied');
  await stopDaemon(); daemon = await bloodDaemon(deniedRoot);
  assert.equal((await daemonRequest(deniedRoot, 'connections.enroll', params('Denied'))).status, 'denied');
  assert.equal(loadPending(deniedRoot).deviceId, rejected.deviceId);
  assert.equal((await daemonRequest(deniedRoot, 'connections.enroll', { ...params('Denied'), password, fresh: true })).status, 'pending');
  assert.notEqual(loadPending(deniedRoot).deviceId, rejected.deviceId);
  await stopDaemon();

  // A lost submission reply must replay the exact body across a daemon/runtime handoff.
  const lostRoot = privateDirectory(join(scratch, 'lost'));
  daemon = await bloodDaemon(lostRoot);
  loseReply = true;
  assert.equal((await daemonRequest(lostRoot, 'connections.enroll', { ...params('Lost'), password })).status, 'pending');
  const lost = loadPending(lostRoot), submission = submissions.at(-1);
  await stopDaemon();
  daemon = await startDaemon({ directory: lostRoot });
  assert.equal((await daemonRequest(lostRoot, 'connections.enroll', { ...params('Lost'), deviceName: 'ignored' })).status, 'pending');
  await stopDaemon();
  assert.equal(submissions.at(-1), submission, 'lost-reply resume replays byte-identical JSON');
  assert(pendingEnrollments(lostRoot)[0]!.token === lost.token, 'legacy resume retains the credential');
  await owner('decide', { protocolVersion: 1, deviceId: lost.deviceId, decision: 'approve' });
  daemon = await bloodDaemon(lostRoot);
  assert.equal((await daemonRequest(lostRoot, 'connections.enroll', params('Lost'))).status, 'approved');
  assert(servers(lostRoot)[0]!.token === lost.token, 'Blood completion retains the credential');
  await stopDaemon();

  // Live wait/status uses an explicit server decision, not a timing race.
  const waitRoot = privateDirectory(join(scratch, 'wait'));
  daemon = await bloodDaemon(waitRoot);
  decideOnSubmission = 'approve';
  assert.equal((await daemonRequest(waitRoot, 'connections.enroll', { ...params('Wait'), password, waitMs: 60_000 })).status, 'approved');
  await stopDaemon();

  // Existing TypeScript server can reopen the deployment and enroll through Blood RPC.
  await server.stop();
  const reservation = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response('reserved') });
  const port = reservation.port!;
  reservation.stop(true);
  server = await runServer({ directory: deployment, host: '127.0.0.1', port });
  upstream = server.url.replace(/\/$/, '');
  const legacyRoot = privateDirectory(join(scratch, 'legacy'));
  // Start in the legacy runtime, then finish the exact saved request in Blood.
  assert.equal((await enrollServer(legacyRoot, url, password, 'Legacy device', 0, { alias: 'Legacy' })).status, 'pending');
  const legacy = loadPending(legacyRoot);
  daemon = await bloodDaemon(legacyRoot);
  await owner('decide', { protocolVersion: 1, deviceId: legacy.deviceId, decision: 'approve' });
  assert.equal((await daemonRequest(legacyRoot, 'connections.enroll', params('Legacy'))).status, 'approved');
  assert(servers(legacyRoot)[0]!.token === legacy.token, 'legacy pending credential is unchanged');
  assert.deepEqual(await daemonRequest(legacyRoot, 'connections.remove', { server: 'Legacy' }),
    { serverId: legacy.serverId, removed: true, remotelyRevoked: false });
  await stopDaemon();

  const directRoot = privateDirectory(join(scratch, 'direct'));
  daemon = await bloodDaemon(directRoot);
  assert.equal((await daemonRequest(directRoot, 'connections.enroll', { ...params('Direct'), password })).status, 'pending');
  const direct = loadPending(directRoot);
  // Explicitly advance the saved expiry, rather than sleeping or changing the system clock.
  writeFileSync(pendingPath(directRoot), JSON.stringify({ ...direct, expiresAtMs: 0 }));
  await stopDaemon(); daemon = await bloodDaemon(directRoot);
  assert.equal((await daemonRequest(directRoot, 'connections.list', {})).pending[0]!.status, 'expired');
  assert.equal((await daemonRequest(directRoot, 'connections.enroll', params('Direct'))).status, 'expired');
  assert.equal(loadPending(directRoot).deviceId, direct.deviceId);
  // A different display name is required while the original server-side request is still pending.
  const fresh = { ...params('Direct'), deviceName: 'Direct replacement', password, fresh: true };
  assert.equal((await daemonRequest(directRoot, 'connections.enroll', fresh)).status, 'pending');
  const replacement = loadPending(directRoot);
  assert.notEqual(replacement.deviceId, direct.deviceId);
  await owner('decide', { protocolVersion: 1, deviceId: replacement.deviceId, decision: 'approve' });
  assert.equal((await daemonRequest(directRoot, 'connections.enroll', params('Direct'))).status, 'approved');
  await stopDaemon();

  const capabilitiesRoot = privateDirectory(join(scratch, 'capabilities'));
  daemon = await bloodDaemon(capabilitiesRoot);
  const submittedBefore = submissions.length;
  unsupportedCapabilities = true;
  try {
    await assert.rejects(daemonRequest(capabilitiesRoot, 'connections.enroll', { ...params('Capabilities'), password }));
  } finally { unsupportedCapabilities = false; }
  assert.equal(submissions.length, submittedBefore, 'unsupported protocols never submit enrollment');
  const capabilityIdentity = loadPending(capabilitiesRoot).deviceId;
  assert.equal((await daemonRequest(capabilitiesRoot, 'connections.enroll', params('Capabilities'))).status, 'pending');
  assert.equal(loadPending(capabilitiesRoot).deviceId, capabilityIdentity);
  await stopDaemon();

  const interruptedRoot = privateDirectory(join(scratch, 'interrupted'));
  daemon = await bloodDaemon(interruptedRoot);
  const submitted = Promise.withResolvers<void>();
  notifySubmission = submitted.resolve;
  const waiting = daemonRequest(interruptedRoot, 'connections.enroll', {
    ...params('Interrupted'), password, waitMs: 60_000,
  }).then(() => undefined, (error: unknown) => error);
  await submitted.promise;
  const interruptedIdentity = loadPending(interruptedRoot).deviceId;
  await stopDaemon();
  const interruption = await waiting;
  assert(interruption instanceof Error && 'code' in interruption && interruption.code === 'INTERRUPTED');
  assert('exitCode' in interruption && interruption.exitCode === 130);
  daemon = await bloodDaemon(interruptedRoot);
  assert.equal((await daemonRequest(interruptedRoot, 'connections.enroll', params('Interrupted'))).status, 'pending');
  assert.equal(loadPending(interruptedRoot).deviceId, interruptedIdentity);
  await stopDaemon();

  // Removal is local-only; bound vaults, copied markers and live replica locks remain guards.
  const [bindingId, missingBindingId] = [randomUUID(), randomUUID()].sort() as [string, string];
  const vaultId = randomUUID();
  const worktree = privateDirectory(join(scratch, 'worktree'));
  writeFileSync(join(worktree, 'keep.txt'), 'preserved');
  const marker = { version: 1, connectionId: bindingId };
  writeFileSync(join(worktree, '.nanosync'), JSON.stringify(marker), { mode: 0o600 });
  const binding = { version: 1, connectionId: bindingId, root: worktree, serverId: saved.serverId, vaultId, deviceId: saved.deviceId };
  const connections = privateDirectory(join(root, 'connections'));
  writeFileSync(join(connections, `${bindingId}.json`), JSON.stringify(binding), { mode: 0o600 });
  writeFileSync(join(connections, `${missingBindingId}.json`), JSON.stringify({ ...binding,
    connectionId: missingBindingId, root: join(scratch, 'missing-worktree') }), { mode: 0o600 });
  writeFileSync(join(root, 'sync-schedule.json'), JSON.stringify({
    [bindingId]: { paused: true, lastSuccess: null }, [missingBindingId]: { paused: true, lastSuccess: null },
  }), { mode: 0o600 });
  const replicas = privateDirectory(join(root, 'replicas'));
  const replica = privateDirectory(join(replicas, bindingId));
  const missingReplica = privateDirectory(join(replicas, missingBindingId));
  const keys = privateDirectory(join(root, 'keys'));
  writeFileSync(join(keys, `${saved.serverId}-${vaultId}.json`), 'retained key fixture', { mode: 0o600 });
  daemon = await bloodDaemon(root);
  await assert.rejects(daemonRequest(root, 'connections.remove', { server: 'Home' }), /Vaults remain attached/);
  const release = acquireSyncLock(missingReplica);
  try { await assert.rejects(daemonRequest(root, 'connections.remove', { server: 'Home', force: true })); }
  finally { release(); }
  assert(existsSync(join(connections, `${bindingId}.json`)) && existsSync(join(connections, `${missingBindingId}.json`)));
  assert(!existsSync(join(replica, '.sync-owner')), 'failed batch releases earlier replica locks');
  writeFileSync(join(worktree, '.nanosync'), JSON.stringify({ ...marker, connectionId: randomUUID() }));
  await assert.rejects(daemonRequest(root, 'connections.remove', { server: 'Home', force: true }));
  assert(readFileSync(join(root, 'servers', `${saved.serverId}.json`)).equals(credentialBytes));
  writeFileSync(join(worktree, '.nanosync'), JSON.stringify(marker));
  writeFileSync(join(replica, 'local.sqlite'), 'discarded private journal');
  const removed = await daemonRequest(root, 'connections.remove', { server: 'Home', force: true });
  assert.deepEqual(removed, { serverId: saved.serverId, removed: true, remotelyRevoked: false });
  assert.equal(readFileSync(join(worktree, 'keep.txt'), 'utf8'), 'preserved');
  assert(!existsSync(join(worktree, '.nanosync')) && !existsSync(join(replica, 'local.sqlite')));
  assert(existsSync(join(keys, `${saved.serverId}-${vaultId}.json`)));
  assert.deepEqual(await daemonRequest(root, 'connections.list', {}), { connections: [], pending: [] });
  await stopDaemon(); daemon = await bloodDaemon(root);
  assert.deepEqual(await daemonRequest(root, 'status', {}), { points: [] });
  assert.deepEqual(await daemonRequest(root, 'connections.list', {}), { connections: [], pending: [] });
  const active = (await owner('devices')).find((device: { deviceId: string }) => device.deviceId === saved.deviceId);
  assert.equal(active.state, 'active', 'local removal must not revoke the credential');
  console.log('PASS Blood daemon enrollment: pending/approved/denied/expired, wait/status, restart/resume, '
    + 'exact lost-reply replay, legacy daemon/server handoffs, guarded local-only removal, '
    + 'TLS/redirect rejection and credential redaction/private formats.');
} finally {
  await stopDaemon();
  await server?.stop();
  proxy.stop(true);
  rmSync(scratch, { recursive: true, force: true });
}
