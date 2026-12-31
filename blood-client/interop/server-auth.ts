import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { connect } from 'node:net';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  OWNER_GENESIS_AUTHOR_ID, canonicalizePersistedRevisionEnvelope, parseDeviceId,
  parseDeviceListResponse, parseEnrollmentStatusResponse, parsePersistedRevisionEnvelope,
  parseRecoveryWrapResponse, parsePrincipalId,
} from '../../packages/protocol/src/index.ts';
import {
  HttpRemote, decodeRecoverySecret, displayRecoverySecret, encryptManifest,
  generateRecoverySecret, generateVaultMasterKey, referenceSetMac, wrapMasterKey, unwrapMasterKey,
} from '../../packages/sync-core/src/index.ts';
import { api, login } from '../../packages/cli/src/client.ts';
import {
  enrollServer, key, pendingEnrollments, server, servers, unlockVault,
} from '../../packages/cli/src/vault-client.ts';
import { bootstrapWorkflow, credentials, enroll } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { BootstrapRepository, ServerMetadataDatabase } from '../../packages/server-metadata/src/index.ts';
import { __unsafeOpenWithMigrationsForTests } from '../../packages/server-metadata/src/database.ts';
import { METADATA_MIGRATIONS } from '../../packages/server-metadata/src/migrations.ts';
import { OwnerOperations } from '../../packages/server-core/src/index.ts';
import { LocalFilesystem } from '../../packages/server-object-storage/src/index.ts';

import { formatAuthFailure, type AuthPhase } from './server-auth-failure.ts';

let phase: AuthPhase = 'setup';
let failure: string | undefined;
async function run() {
const binary = resolve(process.argv[2] ?? '');
assert(process.argv[2], 'usage: bun blood-client/interop/server-auth.ts BINARY [--migration-only|--cli-startup-migration-only]');
const cliStartupMigration = process.argv[3] === '--cli-startup-migration-only';
assert(process.argv.length === 3 || (process.argv.length === 4 &&
  (process.argv[3] === '--migration-only' || cliStartupMigration)));
const migrationOnly = process.argv[3] === '--migration-only' || cliStartupMigration;
assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-server-auth-'));
const password = 'disposable auth fixture password';
const timestamp = '2026-01-01T00:00:00.000Z';
const actor = { origin: 'server-local', actorId: null } as const;
let running: Awaited<ReturnType<typeof start>> | undefined;
let upstream = '';
let loseEnrollmentReply = false;
const proxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete('transfer-encoding');
  const body = request.method === 'GET' ? undefined : new Uint8Array(await request.arrayBuffer());
  if (body) headers.set('content-length', String(body.length));
  const response = await fetch(`${upstream}${url.pathname}${url.search}`, {
    method: request.method, headers, body,
  });
  if (loseEnrollmentReply && url.pathname === '/v1/auth/enrollments') {
    loseEnrollmentReply = false;
    await response.arrayBuffer();
    return new Response('fixture lost reply', { status: 503 });
  }
  return response;
} });
const url = proxy.url.href.replace(/\/$/, '');

async function command(root: string, mode: string, input?: unknown, success = true) {
  const child = Bun.spawn([binary, mode, root], {
    stdin: input === undefined ? 'ignore' : new Blob([JSON.stringify(input)]),
    stdout: 'pipe', stderr: 'pipe',
  });
  const [status, out, errors] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  if (success) { assert.equal(status, 0, errors); return JSON.parse(out); }
  assert.notEqual(status, 0);
  assert.equal(out, '', 'failed owner operations must not report success');
  assert(!errors.includes(password));
}
const owner = (root: string, operation: string, input: unknown = {}, success = true) =>
  command(root, '--disposable-owner', { operation, input }, success);

async function start(root: string) {
  const child = Bun.spawn([binary, '--disposable-existing', root, '--port', '0'], {
    stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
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
  try {
    const address = await Promise.race([
      ready.promise,
      child.exited.then(async code => { throw new Error(`preview exited ${code}: ${await errors}`); }),
    ]);
    assert.match(address, /^http:\/\/127\.0\.0\.1:\d+$/);
    upstream = address;
    return { async stop() {
      child.kill('SIGTERM');
      assert.equal(await child.exited, 0, await errors);
      assert.equal(await output, `${address}\n`);
    } };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    throw error;
  }
}
async function listenerReleased(port: number) {
  await new Promise<void>((accept, reject) => {
    const socket = connect({ host: '127.0.0.1', port });
    socket.once('connect', () => { socket.destroy(); reject(Error('listener still reachable')); });
    socket.once('error', error => {
      if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') accept();
      else reject(Error('unexpected listener probe failure'));
    });
  });
}

async function startCli(root: string) {
  const bin = join(scratch, 'copied prefix with spaces', 'bin');
  const cwd = join(scratch, 'outside checkout');
  mkdirSync(bin, { recursive: true, mode: 0o700 });
  mkdirSync(cwd, { mode: 0o700 });
  const cli = join(bin, 'nanosync');
  copyFileSync(binary, cli);
  chmodSync(cli, 0o700);
  const env: Record<string, string> = { PATH: bin, NANOSYNC_LEGACY_CLI: '/absent/legacy-nanosync' };
  for (const name of ['HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME']) {
    env[name] = join(scratch, name);
    mkdirSync(env[name]!, { mode: 0o700 });
  }
  const port = 7341;
  await listenerReleased(port);
  assert(!existsSync(join(root, '.sync-owner')));
  const address = `http://127.0.0.1:${port}`;
  const listening = `Server listening at ${address}/\n`;
  const child = Bun.spawn([cli, 'server', 'run', '--server-dir', root,
    '--host', '127.0.0.1', '--port', String(port), '--non-interactive', '--json'], {
    cwd, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<void>();
  const output = new Response(child.stdout).text();
  const errors = (async () => {
    let text = '';
    const decoder = new TextDecoder();
    for await (const bytes of child.stderr) {
      text += decoder.decode(bytes, { stream: true });
      if (text === listening) ready.resolve();
    }
    return text + decoder.decode();
  })();
  try {
    await Promise.race([ready.promise, child.exited.then(() => { throw Error('CLI exited before readiness'); })]);
    const health = await fetch(`${address}/v1/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { protocolVersion: 1, status: 'ok' });
    const proc = readFileSync(`/proc/${child.pid}/stat`, 'utf8');
    const starttime = proc.slice(proc.lastIndexOf(') ') + 2).trim().split(/\s+/)[19];
    assert(starttime && /^[1-9]\d*$/.test(starttime));
    assert(readFileSync(join(root, '.sync-owner'), 'utf8') === `${child.pid}:${starttime}\n`,
      'CLI must own the live storage lease');
    upstream = address;
    console.log('server-auth: copied CLI exact readiness + health passed');
    return { async stop() {
      child.kill('SIGTERM');
      assert.equal(await child.exited, 0);
      assert((await output) === '{"ok":true,"code":"OK","data":{"stopped":true}}\n',
        'unexpected CLI stdout (not printed)');
      assert((await errors) === listening, 'unexpected CLI stderr (not printed)');
      await listenerReleased(port);
      assert(!existsSync(join(root, '.sync-owner')));
      console.log('server-auth: copied CLI exact stop + listener/ownership release passed');
    } };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    await errors;
    throw error;
  }
}

function rawLedger(root: string) {
  const database = new Database(join(root, 'metadata.sqlite'), { readonly: true });
  try {
    return database.query<{ version: number; name: string; checksum: string; applied_at_ms: number }, []>(
      'SELECT * FROM metadata_migrations ORDER BY version',
    ).all();
  }
  finally { database.close(); }
}

async function stop() { await running?.stop(); running = undefined; }
async function restart(root: string) { await stop(); running = await start(root); }
function metadata<T>(root: string, work: (database: ServerMetadataDatabase) => T): T {
  const database = new ServerMetadataDatabase(join(root, 'metadata.sqlite'));
  try { return work(database); } finally { database.close(); }
}
async function request(path: string, token?: string, body?: unknown, headers: Record<string, string> = {}) {
  return fetch(`${url}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}
async function status(
  path: string, expected: number, token?: string, body?: unknown, headers?: Record<string, string>,
) {
  const response = await request(path, token, body, headers);
  assert.equal(response.status, expected, `${path}: ${await response.clone().text()}`);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response;
}
async function material(name: string, deviceId = OWNER_GENESIS_AUTHOR_ID) {
  const vaultId = randomUUID(), revisionId = randomUUID();
  const master = generateVaultMasterKey(), recovery = generateRecoverySecret();
  const encrypted = await encryptManifest({
    version: 1, vaultId, revisionId, parents: [], creatingDeviceId: deviceId,
    entries: [{ id: randomUUID(), parentId: null, name: '', kind: 'directory' }],
  }, master);
  const unsigned = parsePersistedRevisionEnvelope({ protocolVersion: 1, revisionFormatVersion: 1, vaultId,
    revisionId, parents: [], creatingDeviceId: deviceId, createdAt: timestamp,
    encryptedManifestObjectId: encrypted.reference.objectId,
    references: [encrypted.reference], referenceSetMac: '0'.repeat(64),
  });
  const genesisRevision = parsePersistedRevisionEnvelope({
    ...unsigned, referenceSetMac: await referenceSetMac(unsigned, master),
  });
  return { master, recovery, display: await displayRecoverySecret(recovery), input: {
    vaultId, name, recoveryWrap: await wrapMasterKey(master, recovery, vaultId), genesisRevision,
    frame: Buffer.from(encrypted.frame).toString('base64url'),
  } };
}

async function fullSequence() {
  phase = 'fresh-bootstrap';
  const root = join(scratch, 'fresh-bootstrap');
  await command(root, '--disposable-init');
  await command(root, '--disposable-init', undefined, false);
  running = await start(root);
  assert.deepEqual(await owner(root, 'pending'), []);
  await owner(root, 'createVault', {}, false);
  assert.deepEqual(await api(url, '/v1/bootstrap/status'), {
    protocolVersion: 1, status: 'uninitialized',
  });
  await status('/v1/bootstrap/initialize', 401, undefined, {});
  await status('/v1/bootstrap/initialize', 401, undefined, {}, { 'x-nanosync-bootstrap-authorization': 'wrong' });
  const client = join(scratch, 'legacy-bootstrap-client');
  let recoveryDisplay = '';
  await bootstrapWorkflow(client, url, join(root, 'bootstrap.hex'), password, async display => {
    recoveryDisplay = display;
  });
  const saved = credentials(client);
  const registrationBytes = readFileSync(join(client, 'client.json'));
  const remote = new HttpRemote({ ...saved, fetch, retries: 0 });
  const originalHead = await remote.head();
  const initialManifest = await remote.manifest(originalHead.revisionId!, Buffer.from(saved.masterKey, 'hex'));
  assert.equal(initialManifest.manifest.vaultId, saved.vaultId);
  await status('/v1/bootstrap/initialize', 409, undefined, {
    protocolVersion: 1, principalId: randomUUID(), vaultId: saved.vaultId,
    initialDeviceId: saved.deviceId, password,
    recoveryWrap: (await api(url, '/v1/recovery-wrap', {}, saved.token)).recoveryWrap,
  }, { 'x-nanosync-bootstrap-authorization': readFileSync(join(root, 'bootstrap.hex'), 'utf8') });
  const rawWrap = await status('/v1/recovery-wrap', 200, saved.token);
  parseRecoveryWrapResponse(await rawWrap.json());
  const pendingToken = await login(url, password);
  await status('/v1/head', 401, pendingToken);
  await status('/v1/recovery-wrap', 401, pendingToken);
  const memberId = randomUUID(), fingerprint = randomBytes(32).toString('base64url');
  assert.equal((await enroll(url, pendingToken, memberId, undefined, fingerprint)).status, 'pending');
  assert.equal((await enroll(url, pendingToken, memberId, undefined, fingerprint)).status, 'pending');
  await status('/v1/admin/devices', 401, pendingToken);
  await status(`/v1/admin/enrollments/${memberId}/approve`, 401, pendingToken, { protocolVersion: 1 });
  await status(`/v1/admin/enrollments/${memberId}/approve`, 200, saved.token, { protocolVersion: 1 });
  await status(`/v1/admin/enrollments/${memberId}/approve`, 200, saved.token, { protocolVersion: 1 });
  await status('/v1/head', 200, pendingToken);
  await status('/v1/admin/devices', 403, pendingToken);
  await status(`/v1/admin/devices/${saved.deviceId}/revoke`, 403, saved.token, { protocolVersion: 1 });
  parseDeviceListResponse(await (await status('/v1/admin/devices', 200, saved.token)).json());
  for (const body of ['{"protocolVersion":1,"password":"x","password":"x"}',
    '{"protocolVersion":1,"password":"x","extra":1}', '{"protocolVersion":1,"password":"x"} trailing']) {
    await status('/v1/auth/password', 400, undefined, body);
  }
  await status('/v1/auth/password', 400, undefined, { protocolVersion: 2, password });
  await status('/v1/head', 403, saved.token, undefined, { 'x-nanosync-vault-id': randomUUID() });
  await status('/v1/head', 400, saved.token, undefined, { 'x-nanosync-vault-id': 'bad' });
  for (const path of ['/admin', '/v1/jobs']) await status(path, 404, saved.token);
  await status('/v1/admin/storage', 200, saved.token);

  phase = 'enrollment-owner';
  const modernClient = join(scratch, 'modern-client');
  loseEnrollmentReply = true;
  const pending = await enrollServer(modernClient, url, password, 'Modern device', 0, { alias: 'fixture' });
  assert.equal(pending.status, 'pending');
  const pendingFile = pendingEnrollments(modernClient)[0]!;
  assert.equal(servers(modernClient).length, 0);
  const queue = await owner(root, 'pending');
  assert.equal(queue[0].deviceId, pendingFile.deviceId);
  const fingerprintSuffix = Buffer.from(pendingFile.fingerprint, 'base64url')
    .subarray(0, 8).toString('hex').toUpperCase();
  assert.equal(queue[0].verificationCode, `${pendingFile.deviceId.toUpperCase()}-${fingerprintSuffix}`);
  await owner(root, 'decide', { protocolVersion: 1, deviceId: pendingFile.deviceId, decision: 'approve' });
  await owner(root, 'decide', { protocolVersion: 1, deviceId: pendingFile.deviceId, decision: 'approve' });
  await stop();
  const creation = await material('Created by Blood');
  await owner(root, 'createVault', creation.input);
  await owner(root, 'renameVault', { vaultId: creation.input.vaultId, name: 'Renamed' });
  await owner(root, 'createVault', creation.input);
  await owner(root, 'createVault', { ...creation.input, name: 'different' }, false);
  const database = new ServerMetadataDatabase(join(root, 'metadata.sqlite'));
  try {
    // Both runtimes must recognize exactly the same durable creation identity after rename.
    const operations = new OwnerOperations(database, new LocalFilesystem(join(root, 'objects')));
    await operations.createVault(actor, creation.input);
  } finally { database.close(); }
  running = await start(root);
  const resumed = await enrollServer(modernClient, url, undefined, 'Modern device', 0, { alias: 'fixture' });
  assert.equal(resumed.status, 'approved');
  const connection = server(modernClient, 'fixture');
  const connectionBytes = readFileSync(join(modernClient, 'servers', `${connection.serverId}.json`));
  await unlockVault(modernClient, connection, creation.input.vaultId, creation.display);
  assert.deepEqual(
    key(modernClient, connection.serverId, creation.input.vaultId), Buffer.from(creation.master),
  );
  const vaultRemote = new HttpRemote({ ...saved, vaultId: creation.input.vaultId, fetch, retries: 0 });
  const createdManifest = await vaultRemote.manifest(creation.input.genesisRevision.revisionId, creation.master);
  assert.equal(createdManifest.manifest.creatingDeviceId, OWNER_GENESIS_AUTHOR_ID);
  await status('/v1/head', 200, connection.token);
  await status('/v1/head', 200, connection.token, undefined, { 'x-nanosync-vault-id': creation.input.vaultId });
  const discovered = await api(url, '/v1/vaults', {}, connection.token);
  assert.deepEqual(discovered.vaults, [{ vaultId: creation.input.vaultId, name: 'Renamed', sequence: 1 }]);
  await status('/v1/vaults', 404, saved.token, creation.input);
  await status('/v1/vaults', 404, connection.token, creation.input);
  assert.deepEqual(readFileSync(join(client, 'client.json')), registrationBytes);
  assert.deepEqual(
    readFileSync(join(modernClient, 'servers', `${connection.serverId}.json`)), connectionBytes,
  );

  phase = 'denial-recovery';
  const deniedClient = join(scratch, 'denied-client');
  const denied = await enrollServer(deniedClient, url, password, 'Denied device', 0);
  assert.equal(denied.status, 'pending');
  const deniedSaved = pendingEnrollments(deniedClient)[0]!;
  await owner(root, 'decide', { protocolVersion: 1, deviceId: denied.deviceId, decision: 'deny' });
  assert.equal((await api(url, '/v1/auth/enrollments/status', {}, deniedSaved.token)).status, 'denied');
  await stop();
  await owner(root, 'decide', { protocolVersion: 1, deviceId: denied.deviceId, decision: 'deny' });
  await owner(root, 'decide', { protocolVersion: 1, deviceId: denied.deviceId, decision: 'approve' }, false);
  await owner(root, 'deleteVault', { vaultId: creation.input.vaultId, confirmDelete: creation.input.vaultId });
  await owner(root, 'createVault', creation.input, false);
  running = await start(root);
  assert.equal((await enrollServer(deniedClient, url, undefined, 'Denied device', 0)).status, 'denied');
  assert.equal(pendingEnrollments(deniedClient)[0]!.status, 'denied');
  assert.equal(servers(deniedClient).length, 0);
  parseEnrollmentStatusResponse(await api(url, '/v1/auth/enrollments/status', {}, deniedSaved.token));
  await status('/v1/head', 401, deniedSaved.token);
  await status('/v1/recovery-wrap', 401, deniedSaved.token);
  await status('/v1/head', 410, saved.token, undefined, { 'x-nanosync-vault-id': creation.input.vaultId });
  await status('/v1/recovery-wrap', 410, saved.token, undefined, {
    'x-nanosync-vault-id': creation.input.vaultId,
  });
  await status(`/v1/admin/devices/${memberId}/revoke`, 200, saved.token, { protocolVersion: 1 });
  await status('/v1/head', 401, pendingToken);
  assert.deepEqual(await remote.head(), originalHead);
  // The original recovery material remains decryptable through unchanged client code.
  const recovery = await decodeRecoverySecret(recoveryDisplay);
  const originalWrap = await api(url, '/v1/recovery-wrap', {}, saved.token);
  const recoveredMaster = await unwrapMasterKey(originalWrap.recoveryWrap, recovery, saved.vaultId);
  assert.deepEqual(Buffer.from(recoveredMaster), Buffer.from(saved.masterKey, 'hex'));
  recoveredMaster.fill(0);
  recovery.fill(0);
  await stop();

  phase = 'fresh-owner-lockout';
  const freshOwner = join(scratch, 'fresh-owner');
  await command(freshOwner, '--disposable-init');
  await owner(freshOwner, 'setup', { protocolVersion: 1, password });
  await owner(freshOwner, 'setup', { protocolVersion: 1, password }, false);
  assert.deepEqual(await owner(freshOwner, 'devices'), []);
  running = await start(freshOwner);
  assert.equal((await api(url, '/v1/bootstrap/status')).status, 'sealed');
  const standalone = await login(url, password);
  const standaloneId = randomUUID();
  await enroll(url, standalone, standaloneId);
  await status('/v1/recovery-wrap', 401, standalone);
  await stop();
  await owner(freshOwner, 'decide', { protocolVersion: 1, deviceId: standaloneId, decision: 'approve' });
  const standaloneVault = await material('Standalone');
  await owner(freshOwner, 'createVault', standaloneVault.input);
  running = await start(freshOwner);
  await status('/v1/head', 400, standalone);
  await status('/v1/head', 200, standalone, undefined, { 'x-nanosync-vault-id': standaloneVault.input.vaultId });
  for (let attempt = 0; attempt < 5; attempt++) {
    await status('/v1/auth/password', attempt === 4 ? 429 : 401, undefined, {
      protocolVersion: 1, password: 'wrong',
    });
  }
  const locked = await status('/v1/auth/password', 429, undefined, { protocolVersion: 1, password });
  assert(Number(locked.headers.get('retry-after')) > 0);
  await restart(freshOwner);
  await status('/v1/auth/password', 429, undefined, { protocolVersion: 1, password });
  await status('/v1/head', 200, standalone, undefined, { 'x-nanosync-vault-id': standaloneVault.input.vaultId });
  await stop();

}

async function migrationSequence() {
  phase = 'migration-seed';
  const upgraded = join(scratch, 'upgraded-v4');
  mkdirSync(upgraded, { mode: 0o700 });
  mkdirSync(join(upgraded, 'objects'), { mode: 0o700 });
  const pepper = randomBytes(32);
  writeFileSync(join(upgraded, 'pepper.hex'), pepper.toString('hex'), { mode: 0o600 });
  const initialDevice = randomUUID();
  const legacyMaterial = await material('legacy singleton', parseDeviceId(initialDevice));
  const legacyDb = __unsafeOpenWithMigrationsForTests(
    join(upgraded, 'metadata.sqlite'), METADATA_MIGRATIONS.slice(0, 4),
  );
  const phc = await Bun.password.hash(password, { algorithm: 'argon2id', memoryCost: 8192, timeCost: 1 });
  const [, algorithm, version, parameters, encodedSalt, encodedHash] = phc.split('$');
  assert.equal(algorithm, 'argon2id');
  assert.equal(version, 'v=19');
  assert.equal(parameters, 'm=8192,t=1,p=1');
  const salt = Buffer.from(encodedSalt!, 'base64');
  const hash = Buffer.from(encodedHash!, 'base64');
  const verifierTime = 4_000_000_000_000;
  const token = randomBytes(32).toString('base64url');
  const digest = createHmac('sha256', pepper)
    .update('nanosync/v1/bearer-token\0').update(Buffer.from(token, 'base64url')).digest();
  let ledger: unknown;
  try {
    const bootstrap = new BootstrapRepository(legacyDb);
    const genesis = legacyMaterial.input.genesisRevision;
    bootstrap.initialize({ protocolVersion: 1, principalId: parsePrincipalId(randomUUID()), vaultId: genesis.vaultId,
      initialDeviceId: genesis.creatingDeviceId, password, recoveryWrap: legacyMaterial.input.recoveryWrap },
    { algorithm: 'argon2id', version: 19, memoryKiB: 65536, iterations: 3, parallelism: 1, salt: randomBytes(16), hash: randomBytes(32) }, 1);
    const frame = Buffer.from(legacyMaterial.input.frame, 'base64url');
    const ref = genesis.references[0]!;
    const storage = new LocalFilesystem(join(upgraded, 'objects'));
    await storage.putIfAbsent(`objects/v1/manifest/${ref.objectId.slice(0, 2)}/${ref.objectId}`, new Blob([frame]).stream(), ref.ciphertextChecksum);
    legacyDb.writeTransaction(tx => {
      tx.run('INSERT INTO object_catalog(vault_id,object_id,object_type,ciphertext_checksum,ciphertext_length,object_format_version,durable_created_at_ms) VALUES(?,?,\'manifest\',?,?,1,2)',
        [genesis.vaultId, ref.objectId, ref.ciphertextChecksum, frame.length]);
      tx.run("UPDATE devices SET state='active',credential_digest=?,approved_at_ms=2,display_name='Existing administrator' WHERE device_id=?", [digest, initialDevice]);
      tx.run('UPDATE accounts SET password_memory_kib=8192,password_iterations=1,password_salt=?,password_hash=?,password_updated_at_ms=?',
        [salt, hash, verifierTime]);
    });
    bootstrap.complete(genesis.vaultId, genesis, 3);
    ledger = legacyDb.all('SELECT * FROM metadata_migrations ORDER BY version');
  } finally { legacyDb.close(); }
  phase = 'migration-upgrade';
  if (cliStartupMigration) {
    const before = rawLedger(upgraded);
    assert.deepEqual(before, ledger);
    assert.deepEqual(before.map(row => row.version), [1, 2, 3, 4]);
    console.log('server-auth: raw readonly populated v4 before first live startup passed');
    running = await startCli(upgraded);
    // No migration-capable helper may open the database before this startup proof.
    const after = rawLedger(upgraded);
    assert.deepEqual(after.map(row => row.version), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(after.slice(0, 4), ledger);
    assert.deepEqual(after.map(({ version, name, checksum }) => ({ version, name, checksum })),
      METADATA_MIGRATIONS.map(({ version, name, checksum }) => ({ version, name, checksum })));
    console.log('server-auth: raw readonly startup ledger 1-6 + exact old prefix passed');
  } else {
    await command(upgraded, '--disposable-upgrade');
  }
  phase = 'migration-preservation';
  const upgradedLedger = metadata(upgraded, database => database.all(
    'SELECT * FROM metadata_migrations WHERE version<=4 ORDER BY version',
  ));
  assert.deepEqual(upgradedLedger, ledger);
  const preservedDigest = metadata(upgraded, database => database.get<{ credential_digest: Uint8Array }>(
    'SELECT credential_digest FROM devices WHERE device_id=?', [initialDevice],
  ))!.credential_digest;
  assert.deepEqual(Buffer.from(preservedDigest), digest);
  phase = 'migration-auth';
  if (!cliStartupMigration) running = await start(upgraded);
  await status('/v1/head', 200, token);
  const legacyRemote = new HttpRemote({
    baseUrl: url, vaultId: legacyMaterial.input.vaultId, token, fetch, retries: 0,
  });
  const upgradedManifest = await legacyRemote.manifest(
    legacyMaterial.input.genesisRevision.revisionId, legacyMaterial.master,
  );
  assert.equal(upgradedManifest.manifest.vaultId, legacyMaterial.input.vaultId);
  phase = 'migration-verifier';
  const upgradedSession = await login(url, password);
  await status('/v1/head', 401, upgradedSession);
  const upgradedVerifier = metadata(upgraded, database => database.get(
    'SELECT password_memory_kib,password_iterations,password_parallelism,length(password_salt) AS salt,length(password_hash) AS hash,password_updated_at_ms FROM accounts',
  ));
  assert.deepEqual(upgradedVerifier, {
    password_memory_kib: 65536, password_iterations: 3, password_parallelism: 1, salt: 16, hash: 32,
    password_updated_at_ms: verifierTime + 1,
  });
  await stop();
  phase = 'typescript-reopen';
  // Ordinary CLI startup provisions a proof; explicit preview upgrade leaves it absent.
  assert.equal(existsSync(join(upgraded, 'bootstrap.hex')), cliStartupMigration);
  const reservation = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response('reserved') });
  const port = reservation.port!;
  await reservation.stop(true);
  const legacyRuntime = await runServer({ directory: upgraded, port, scanIntervalMs: 2_147_483_647 });
  try {
    assert(await login(legacyRuntime.url, password));
    const handedOff = await api(legacyRuntime.url, '/v1/head', {}, token);
    assert.equal(handedOff.revisionId, legacyMaterial.input.genesisRevision.revisionId);
  } finally { await legacyRuntime.stop(); }
  phase = 'migration-envelope';
  const persistedEnvelope = metadata(upgraded, database => database.get<{ canonical_envelope_json: string }>(
    'SELECT canonical_envelope_json FROM revisions',
  ))!.canonical_envelope_json;
  assert.equal(canonicalizePersistedRevisionEnvelope(legacyMaterial.input.genesisRevision), persistedEnvelope);
}

try {
  if (!migrationOnly) await fullSequence();
  await migrationSequence();
} catch (error) {
  failure = formatAuthFailure(phase, error);
} finally {
  phase = 'cleanup';
  try { await stop(); } finally {
    try { await proxy.stop(true); } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
}
if (!failure) {
  if (cliStartupMigration) {
    console.log('server-auth: CLI startup-only synthetic populated v4-to-v6 + digest/manifest + Argon2 upgrade + TypeScript handoff passed');
  } else if (migrationOnly) {
    console.log('server-auth: migration-only populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed');
  } else {
    console.log('server-auth: fresh bootstrap + owner setup, real registration lost-reply resume,',
      'approval/denial, recovery unlock, owner-only creation/replay, access denial/revocation/deletion,',
      'persistent lockout, populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed');
  }
}
}

try { await run(); } catch (error) { failure ??= formatAuthFailure(phase, error); }
if (failure) {
  console.error(failure);
  process.exitCode = 1;
}
