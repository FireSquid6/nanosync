import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { createConnection, createServer } from 'node:net';
import { join, resolve } from 'node:path';
import {
  OWNER_GENESIS_AUTHOR_ID, parseAdvanceHeadRequest,
  parseDeviceId, parsePersistedRevisionEnvelope,
  type AdvanceHeadRequest,
} from '../../packages/protocol/src/index.ts';
import {
  HttpRemote, decryptObject, encryptChunk, encryptManifest, encryptRandomized, referenceSetMac,
  type EncryptedObject, type ManifestV1,
} from '../../packages/sync-core/src/index.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { SyncRunner } from '../../packages/cli/src/sync-runner.ts';
import { login } from '../../packages/cli/src/client.ts';
import { bootstrapWorkflow, credentials, enroll } from '../../packages/cli/tests/support/legacy-fixture.ts';
import {
  AuthenticationRepository, ServerMetadataDatabase,
} from '../../packages/server-metadata/src/index.ts';
import { OwnerOperations } from '../../packages/server-core/src/index.ts';
import { LocalFilesystem } from '../../packages/server-object-storage/src/index.ts';

const binary = process.argv[2];
if (!binary) throw new Error('usage: bun blood-client/interop/server-storage.ts BINARY [--cli-populated]');
const cliPopulated = process.argv[3] === '--cli-populated';
assert(process.argv.length === 3 || (process.argv.length === 4 && cliPopulated));
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-server-storage-'));
const directory = join(scratch, 'server');
const client = join(scratch, 'client');
const owner = { origin: 'server-local', actorId: null } as const;
const timestamp = '2026-01-02T00:00:00.000Z';
const checksum = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
let legacy: Awaited<ReturnType<typeof runServer>> | undefined;
let preview: Awaited<ReturnType<typeof startPreview>> | undefined;

function metadata<T>(run: (database: ServerMetadataDatabase) => T): T {
  const database = new ServerMetadataDatabase(join(directory, 'metadata.sqlite'));
  try { return run(database); } finally { database.close(); }
}

async function startPreview() {
  if (cliPopulated) return startCli();
  const child = Bun.spawn([resolve(binary!), '--disposable-existing', directory, '--port', '0'], {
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
    const url = await Promise.race([
      ready.promise,
      child.exited.then(async status => { throw new Error(`preview exited ${status}: ${await errors}`); }),
    ]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    return {
      url,
      async stop() {
        child.kill('SIGTERM');
        assert.equal(await child.exited, 0, await errors);
        assert.equal(await output, `${url}\n`);
      },
    };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    throw error;
  }
}

async function refusedStart() {
  if (cliPopulated) {
    const lease = join(directory, '.sync-owner');
    const before = existsSync(lease) ? readFileSync(lease) : undefined;
    const child = spawnCli();
    const [status, output, errors] = await Promise.all([
      child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
    ]);
    assert.equal(status, 2);
    assert.equal(output, '');
    assert.equal(errors, '{"ok":false,"code":"OPERATION_FAILED","message":"Server startup refused unsafe, busy or unavailable storage.","exitCode":2}\n');
    if (before) {
      assert.deepEqual(readFileSync(lease), before);
      console.log('server-storage: copied CLI ownership-contended second launch refused + live lease unchanged');
    } else {
      assert(!existsSync(lease));
    }
    return;
  }
  const child = Bun.spawn([resolve(binary!), '--disposable-existing', directory, '--port', '0'], {
    stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const [status, output, errors] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  assert.notEqual(status, 0, 'unsafe startup must fail');
  assert.equal(output, '');
  assert.match(errors, /refused|ownership/);
}

const cliPort = 7342;
const cliAddress = `http://127.0.0.1:${cliPort}`;
const cliBin = join(scratch, 'copied prefix with spaces', 'bin');
const cliCwd = join(scratch, 'outside checkout');
const cliEnv: Record<string, string> = { PATH: cliBin, NANOSYNC_LEGACY_CLI: '/absent/legacy-nanosync' };

function prepareCli() {
  assert.equal(Bun.version, '1.4.2');
  mkdirSync(cliBin, { recursive: true, mode: 0o700 });
  mkdirSync(cliCwd, { mode: 0o700 });
  copyFileSync(resolve(binary!), join(cliBin, 'nanosync'));
  chmodSync(join(cliBin, 'nanosync'), 0o700);
  for (const name of ['HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME']) {
    cliEnv[name] = join(scratch, name);
    mkdirSync(cliEnv[name]!, { mode: 0o700 });
  }
}

function spawnCli() {
  return Bun.spawn([join(cliBin, 'nanosync'), 'server', 'run', '--server-dir', directory,
    '--host', '127.0.0.1', '--port', String(cliPort), '--non-interactive', '--json'], {
    cwd: cliCwd, env: cliEnv, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
}

async function listenerReleased() {
  await new Promise<void>((accept, reject) => {
    const socket = createConnection(cliPort, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); reject(Error('listener still reachable')); });
    socket.once('error', error => {
      if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') accept();
      else reject(Error('unexpected listener probe failure'));
    });
  });
}

async function startCli() {
  await listenerReleased();
  assert(!existsSync(join(directory, '.sync-owner')));
  const child = spawnCli();
  const listening = `Server listening at ${cliAddress}/\n`;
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
    const health = await fetch(`${cliAddress}/v1/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { protocolVersion: 1, status: 'ok' });
    const proc = readFileSync(`/proc/${child.pid}/stat`, 'utf8');
    const starttime = proc.slice(proc.lastIndexOf(') ') + 2).trim().split(/\s+/)[19];
    assert(starttime && /^[1-9]\d*$/.test(starttime));
    assert.equal(readFileSync(join(directory, '.sync-owner'), 'utf8'), `${child.pid}:${starttime}\n`);
    console.log('server-storage: copied CLI exact readiness + health + live ownership passed');
    return { url: cliAddress, async stop() {
      child.kill('SIGTERM');
      assert.equal(await child.exited, 0);
      assert.equal(await output, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
      assert.equal(await errors, listening);
      await listenerReleased();
      assert(!existsSync(join(directory, '.sync-owner')));
      console.log('server-storage: copied CLI exact stop + listener/ownership release passed');
    } };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    await errors;
    throw error;
  }
}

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

async function rawRequest(url: string, frame: string): Promise<string> {
  const address = new URL(url);
  return new Promise((resolve, reject) => {
    const socket = createConnection(Number(address.port), '127.0.0.1');
    let response = '';
    socket.setEncoding('utf8');
    socket.once('connect', () => socket.end(frame));
    socket.on('data', bytes => { response += bytes; });
    socket.once('end', () => resolve(response));
    socket.once('error', reject);
  });
}

function uploadHeaders(object: EncryptedObject, key: string) {
  return {
    'content-length': String(object.frame.length), 'x-nanosync-protocol-version': '1',
    'x-nanosync-object-format-version': '1',
    'x-nanosync-ciphertext-sha256': object.reference.ciphertextChecksum,
    'idempotency-key': key,
  };
}

try {
  if (cliPopulated) prepareCli();
  mkdirSync(directory, { mode: 0o700 });
  mkdirSync(client, { mode: 0o700 });
  writeFileSync(join(directory, 'pepper.hex'), 'a'.repeat(64), { mode: 0o600 });
  legacy = await runServer({ directory, port: await loopbackPort(), scanIntervalMs: 2_147_483_647 });
  await bootstrapWorkflow(client, legacy.url, join(directory, 'bootstrap.hex'),
    'disposable fixture password', async () => {});

  const saved = credentials(client);
  const master = Buffer.from(saved.masterKey, 'hex');
  const original = new HttpRemote({ ...saved, fetch, retries: 0 });
  const caps = await original.capabilities();
  const genesisHead = await original.head();
  assert(genesisHead.revisionId);
  const genesis = await original.manifest(genesisHead.revisionId, master);

  const seedObject = await encryptChunk(new TextEncoder().encode('legacy seed'), master, saved.vaultId);
  assert.equal(await original.upload(seedObject, saved.vaultId, 'legacy-upload'), 'stored');

  let seededRequest: AdvanceHeadRequest | undefined;
  const seededManifest = {
    ...genesis.manifest, revisionId: randomUUID(), parents: [genesisHead.revisionId],
  };
  assert.equal((await original.publish(seededManifest, [], [], master,
    genesisHead.revisionId, timestamp,
    request => { seededRequest = request; })).status, 'accepted');
  assert(seededRequest);

  const session = await login(legacy.url, 'disposable fixture password');
  const pending = await login(legacy.url, 'disposable fixture password');
  await enroll(legacy.url, pending, randomUUID());
  const member = await login(legacy.url, 'disposable fixture password');
  const memberId = randomUUID();
  await enroll(legacy.url, member, memberId);
  metadata(database => new AuthenticationRepository(database)
    .approve(owner, parseDeviceId(memberId), Date.now()));

  const secondVault = randomUUID();
  const secondManifest: ManifestV1 = {
    version: 1, vaultId: secondVault, revisionId: randomUUID(), parents: [],
    creatingDeviceId: OWNER_GENESIS_AUTHOR_ID,
    entries: [{ id: randomUUID(), parentId: null, name: '', kind: 'directory' }],
  };
  const encrypted = await encryptManifest(secondManifest, master);
  const secondGenesis = parsePersistedRevisionEnvelope({
    protocolVersion: 1, revisionFormatVersion: 1, vaultId: secondVault,
    revisionId: secondManifest.revisionId, parents: [], creatingDeviceId: OWNER_GENESIS_AUTHOR_ID,
    createdAt: timestamp, encryptedManifestObjectId: encrypted.reference.objectId,
    references: [encrypted.reference], referenceSetMac: '0'.repeat(64),
  });
  secondGenesis.referenceSetMac = (await referenceSetMac(secondGenesis, master)) as
    typeof secondGenesis.referenceSetMac;
  const database = new ServerMetadataDatabase(join(directory, 'metadata.sqlite'));
  try {
    const storage = new LocalFilesystem(join(directory, 'objects'));
    await new OwnerOperations(database, storage).createVault(owner, {
      vaultId: secondVault, name: 'Second', genesisRevision: secondGenesis,
      recoveryWrap: {
        version: 1, algorithm: 'A256GCM', nonce: Buffer.alloc(12).toString('base64url'),
        ciphertext: Buffer.alloc(48).toString('base64url'),
      },
      frame: Buffer.from(encrypted.frame).toString('base64url'),
    });
  } finally { database.close(); }
  await legacy.stop();
  legacy = undefined;
  const ledger = metadata(database => database.all('SELECT * FROM metadata_migrations ORDER BY version'));
  const schemaQuery = "SELECT * FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY name";
  const schema = metadata(database => database.all(schemaQuery));

  preview = await startPreview();
  await refusedStart();
  const base = preview.url;
  const remote = new HttpRemote({ ...saved, baseUrl: base, fetch, retries: 0 });
  assert.deepEqual(await remote.capabilities(), {
    ...caps, limits: { ...caps.limits, maximumObjectCiphertextBytes: 8_388_608 },
  });
  assert.deepEqual(await remote.head(), { revisionId: seededManifest.revisionId, sequence: 2 });
  assert.deepEqual((await remote.manifest(genesisHead.revisionId, master)).manifest, genesis.manifest);
  assert.equal((await remote.advance(seededRequest)).status, 'alreadyAccepted');
  assert.equal(await remote.upload(seedObject, saved.vaultId, 'legacy-upload'), 'stored');
  assert.deepEqual(await remote.download(seedObject.reference, master, saved.vaultId),
    new TextEncoder().encode('legacy seed'));

  async function request(path: string, init: RequestInit = {}, token = saved.token, vault = saved.vaultId) {
    const headers = new Headers(init.headers);
    if (token) headers.set('authorization', `Bearer ${token}`);
    if (vault) headers.set('x-nanosync-vault-id', vault);
    return fetch(`${preview!.url}${path}`, { ...init, headers });
  }
  async function error(path: string, status: number, code: string,
    init: RequestInit = {}, token = saved.token, vault = saved.vaultId) {
    const response = await request(path, init, token, vault);
    assert.equal(response.status, status, `${path}: ${await response.clone().text()}`);
    assert.deepEqual(await response.json(), { protocolVersion: 1, code, message: 'Request failed' });
  }
  async function post(path: string, body: unknown) {
    const response = await request(path, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  for (const token of ['', 'A'.repeat(43), session, pending, `${saved.token}=`, 'malformed']) {
    await error('/v1/head', 401, 'UNAUTHORIZED', {}, token);
    await error(`/v1/objects/chunk/${seedObject.reference.objectId}`, 401, 'UNAUTHORIZED', {}, token);
  }
  await error('/v1/head', 400, 'MALFORMED_REQUEST', {}, saved.token, 'not-a-vault');
  await error('/v1/head', 403, 'FORBIDDEN', {}, saved.token, randomUUID());
  assert.equal((await request('/v1/head', {}, saved.token, '')).status, 200);
  assert.equal((await request('/v1/head', {}, member)).status, 200);
  metadata(database => new AuthenticationRepository(database)
    .revoke(owner, parseDeviceId(memberId), Date.now()));
  await error('/v1/head', 401, 'UNAUTHORIZED', {}, member);
  const secondRemote = new HttpRemote({ ...saved, baseUrl: base, vaultId: secondVault, fetch, retries: 0 });
  const secondVerified = await secondRemote.manifest(secondManifest.revisionId, master);
  assert.equal(secondVerified.manifest.vaultId, secondVault);
  const secondChunk = await encryptChunk(new Uint8Array([3]), master, secondVault);
  assert.equal(await secondRemote.upload(secondChunk, secondVault, 'legacy-upload'), 'stored');
  await error(`/v1/objects/chunk/${seedObject.reference.objectId}`,
    404, 'NOT_FOUND', {}, saved.token, secondVault);

  const methodReply = await request('/v1/head', { method: 'POST' });
  assert.equal(methodReply.status, 405);
  assert.equal(methodReply.headers.get('allow'), 'GET');

  const content = new TextEncoder().encode('existing TypeScript client talks to Blood');
  const chunk = await encryptChunk(content, master, saved.vaultId);
  assert.equal(await remote.upload(chunk, saved.vaultId, 'blood-upload'), 'stored');
  assert.equal(await remote.upload(chunk, saved.vaultId, 'blood-upload'), 'stored');
  assert.equal(await remote.upload(chunk, saved.vaultId, 'another-key'), 'alreadyPresent');
  assert.deepEqual(await remote.download(chunk.reference, master, saved.vaultId), content);
  const privateObject = await encryptRandomized('revision-private', content, master, saved.vaultId);
  await remote.upload(privateObject, saved.vaultId, 'private-upload');
  const privateReply = await request(`/v1/objects/revision-private/${privateObject.reference.objectId}`);
  const privateBytes = new Uint8Array(await privateReply.arrayBuffer());
  assert.deepEqual(await decryptObject(privateBytes, master, saved.vaultId,
    privateObject.reference), content);

  const objectPath = `/v1/objects/chunk/${chunk.reference.objectId}`;
  const range = await request(objectPath, { headers: { range: 'bytes=5-12' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), `bytes 5-12/${chunk.frame.length}`);
  assert.deepEqual(new Uint8Array(await range.arrayBuffer()), chunk.frame.slice(5, 13));
  await error(objectPath, 416, 'MALFORMED_REQUEST', { headers: { range: 'bytes=999999-' } });
  assert.deepEqual(await remote.presence('chunk', [chunk.reference.objectId, 'f'.repeat(64)]),
    new Set(['f'.repeat(64)]));

  const manifest: ManifestV1 = {
    ...seededManifest, revisionId: randomUUID(), parents: [seededManifest.revisionId],
    entries: [...genesis.manifest.entries, {
      id: randomUUID(), parentId: genesis.manifest.entries[0]!.id,
      name: 'fixture.txt', kind: 'file' as const,
      size: content.length, executable: true, sha256: checksum(content),
      chunks: [{ objectId: chunk.reference.objectId, length: content.length }],
    }].sort((left, right) => left.id.localeCompare(right.id)),
  };
  let published: AdvanceHeadRequest | undefined;
  assert.equal((await remote.publish(manifest, [chunk.reference], [], master,
    seededManifest.revisionId, timestamp,
    request => { published = request; })).status, 'accepted');
  assert(published);
  assert.deepEqual((await remote.manifest(manifest.revisionId, master)).manifest, manifest);
  assert.equal((await remote.advance(published)).status, 'alreadyAccepted');
  await error('/v1/head/advance', 409, 'IDEMPOTENCY_KEY_REUSE', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...published,
      proposedRevision: { ...published.proposedRevision, createdAt: '2026-01-03T00:00:00.000Z' },
    }),
  });

  const left = { ...manifest, revisionId: randomUUID(), parents: [manifest.revisionId] };
  const right = { ...manifest, revisionId: randomUUID(), parents: [manifest.revisionId] };
  let leftRequest: AdvanceHeadRequest | undefined;
  let rightRequest: AdvanceHeadRequest | undefined;

  const results = await Promise.all([
    remote.publish(left, [chunk.reference], [], master, manifest.revisionId, timestamp,
      request => { leftRequest = request; }),
    remote.publish(right, [chunk.reference], [], master, manifest.revisionId, timestamp,
      request => { rightRequest = request; }),
  ]);
  assert.deepEqual(results.map(result => result.status).sort(), ['accepted', 'staleHead']);
  assert(leftRequest && rightRequest);

  const accepted = results.find(result => result.status === 'accepted');
  const stale = results.find(result => result.status === 'staleHead');
  assert(accepted?.status === 'accepted' && stale);
  const staleRequest = accepted.revisionId === left.revisionId ? rightRequest : leftRequest;
  assert.equal((await remote.manifest(staleRequest.proposedRevision.revisionId, master)).sequence, null);
  const merge = {
    ...manifest, revisionId: randomUUID(), parents: [left.revisionId, right.revisionId].sort(),
  };
  assert.equal((await remote.publish(merge, [chunk.reference], [], master,
    accepted.revisionId, timestamp)).status, 'accepted');
  assert.deepEqual(await remote.advance(staleRequest), stale);

  const missingChunk = await encryptChunk(new Uint8Array([42]), master, saved.vaultId);
  const nextManifest: ManifestV1 = {
    ...merge, revisionId: randomUUID(), parents: [merge.revisionId],
    entries: [...merge.entries, {
      id: randomUUID(), parentId: genesis.manifest.entries[0]!.id,
      name: 'missing.txt', kind: 'file' as const, size: 1, executable: false,
      sha256: checksum(new Uint8Array([42])),
      chunks: [{ objectId: missingChunk.reference.objectId, length: 1 }],
    }].sort((left, right) => left.id.localeCompare(right.id)),
  };
  const nextFrame = await encryptManifest(nextManifest, master);
  await remote.upload(nextFrame, saved.vaultId, 'next-manifest');
  const nextEnvelope = parsePersistedRevisionEnvelope({
    ...published.proposedRevision, revisionId: nextManifest.revisionId, parents: nextManifest.parents,
    encryptedManifestObjectId: nextFrame.reference.objectId,
    references: [nextFrame.reference, chunk.reference, missingChunk.reference]
      .sort((left, right) => left.objectId.localeCompare(right.objectId)),
  });
  nextEnvelope.referenceSetMac = (await referenceSetMac(nextEnvelope, master)) as
    typeof nextEnvelope.referenceSetMac;
  const next = parseAdvanceHeadRequest({
    protocolVersion: 1, vaultId: saved.vaultId, expectedRevisionId: merge.revisionId,
    proposedRevision: nextEnvelope, idempotencyKey: 'missing-then-transaction',
  });
  assert.deepEqual(await remote.advance(next), {
    status: 'missingObjects', objectIds: [missingChunk.reference.objectId],
  });
  await remote.upload(missingChunk, saved.vaultId, 'missing-chunk');
  const before = await remote.head();
  metadata(database => database.writeTransaction(transaction => transaction.run(`
    CREATE TRIGGER fixture_abort BEFORE INSERT ON idempotency_records
    BEGIN SELECT RAISE(ABORT,'fixture rollback'); END`)));
  assert(metadata(database => database.get("SELECT 1 FROM sqlite_schema WHERE name='fixture_abort'")));
  await error('/v1/head/advance', 500, 'INTERNAL', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next),
  });
  assert.deepEqual(await remote.head(), before);
  assert.equal(metadata(database => database.get('SELECT 1 FROM revisions WHERE revision_id=?',
    [nextManifest.revisionId])), null);

  const orphan = await encryptChunk(new Uint8Array([41, 42]), master, saved.vaultId);
  await error(`/v1/objects/chunk/${orphan.reference.objectId}`, 500, 'INTERNAL', {
    method: 'PUT', headers: uploadHeaders(orphan, 'aborted-upload'), body: new Uint8Array(orphan.frame),
  });
  assert.equal(metadata(database => database.get('SELECT 1 FROM object_catalog WHERE object_id=?',
    [orphan.reference.objectId])), null);
  metadata(database => database.writeTransaction(tx => tx.run('DROP TRIGGER fixture_abort')));
  assert.equal(await remote.upload(orphan, saved.vaultId, 'aborted-upload'), 'alreadyPresent');
  assert.equal((await remote.advance(next)).status, 'accepted');

  const damaged = chunk.frame.slice();
  damaged[0] = 0;
  await error(objectPath, 400, 'MALFORMED_REQUEST', {
    method: 'PUT', body: damaged,
    headers: {
      ...uploadHeaders(chunk, 'bad-magic'), 'x-nanosync-ciphertext-sha256': checksum(damaged),
    },
  });
  await error(objectPath, 400, 'CHECKSUM_MISMATCH', {
    method: 'PUT', body: new Uint8Array(chunk.frame),
    headers: {
      ...uploadHeaders(chunk, 'bad-checksum'), 'x-nanosync-ciphertext-sha256': '0'.repeat(64),
    },
  });
  await error(objectPath, 400, 'UNSUPPORTED_FORMAT_VERSION', {
    method: 'PUT', body: new Uint8Array(chunk.frame),
    headers: { ...uploadHeaders(chunk, 'bad-format'), 'x-nanosync-object-format-version': '2' },
  });
  await error(objectPath, 409, 'IDEMPOTENCY_KEY_REUSE', {
    method: 'PUT', body: new Uint8Array(chunk.frame),
    headers: {
      ...uploadHeaders(chunk, 'blood-upload'), 'x-nanosync-ciphertext-sha256': '0'.repeat(64),
    },
  });
  const unsupportedProtocol = { ...next, protocolVersion: 2 };
  const unsupportedFormat = {
    ...next, proposedRevision: { ...next.proposedRevision, revisionFormatVersion: 2 },
  };
  await error('/v1/head/advance', 400, 'UNSUPPORTED_PROTOCOL_VERSION', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(unsupportedProtocol),
  });
  await error('/v1/head/advance', 400, 'UNSUPPORTED_FORMAT_VERSION', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(unsupportedFormat),
  });

  const diskObject = join(directory, 'objects', 'objects', 'v1', 'chunk',
    chunk.reference.objectId.slice(0, 2), chunk.reference.objectId);
  const retained = join(scratch, 'retained-object');
  renameSync(diskObject, retained);
  symlinkSync(retained, diskObject);
  await error(objectPath, 500, 'INTERNAL');
  unlinkSync(diskObject);
  linkSync(retained, diskObject);
  await error(objectPath, 500, 'INTERNAL');
  unlinkSync(diskObject);
  renameSync(retained, diskObject);
  chmodSync(diskObject, 0o644);
  await error(objectPath, 500, 'INTERNAL');
  chmodSync(diskObject, 0o600);

  const truncated = chunk.frame.slice(0, -1);
  writeFileSync(diskObject, truncated, { mode: 0o600 });
  await error(objectPath, 503, 'UNAVAILABLE');
  writeFileSync(diskObject, chunk.frame, { mode: 0o600 });
  assert.equal(await remote.upload(chunk, saved.vaultId, 'repair-metadata'), 'alreadyPresent');
  unlinkSync(diskObject);
  assert.deepEqual(await remote.presence('chunk', [chunk.reference.objectId]),
    new Set([chunk.reference.objectId]));
  await error(objectPath, 503, 'UNAVAILABLE');
  assert.equal(await remote.upload(chunk, saved.vaultId, 'repair-missing'), 'stored');

  const presence = { protocolVersion: 1, objectType: 'chunk', objectIds: [chunk.reference.objectId] };
  const malformedBodies = [
    JSON.stringify({ ...presence, extra: true }),
    JSON.stringify(presence).replace('"protocolVersion":1', '"protocolVersion":1,"protocolVersion":1'),
    `${JSON.stringify(presence)} trailing`,
  ];
  for (const body of malformedBodies) {
    await error('/v1/objects/presence', 400, 'MALFORMED_REQUEST', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body,
    });
  }
  await error('/v1/objects/presence', 400, 'UNSUPPORTED_PROTOCOL_VERSION', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...presence, protocolVersion: 2 }),
  });
  const wrongDevice = { ...next.proposedRevision, creatingDeviceId: randomUUID() };
  const invalid = await post('/v1/head/advance', { ...next, proposedRevision: wrongDevice });
  assert.equal(invalid.reasonCode, 'CREATING_DEVICE_MISMATCH');
  assert.deepEqual(await (await request('/v1/bootstrap/status')).json(), {
    protocolVersion: 1, status: 'sealed',
  });
  for (const path of ['/v1/auth/login', '/admin', '/v1/jobs']) {
    await error(path, 404, 'NOT_FOUND');
  }

  for (const [path, code] of [
    [objectPath, 'OBJECT_LIMIT_EXCEEDED'], ['/v1/objects/presence', 'BODY_LIMIT_EXCEEDED'],
  ] as const) {
    const header = `PUT ${path} HTTP/1.1\r\nHost: localhost\r\nContent-Length: 8388609\r\n\r\n`;
    const response = await rawRequest(preview.url, header);
    assert.match(response, /^HTTP\/1\.1 413 /);
    assert.equal(JSON.parse(response.split('\r\n\r\n')[1]!).code, code);
  }
  const duplicateAuth = `Authorization: Bearer ${saved.token}\r\n`.repeat(2);
  const duplicateReply = await rawRequest(preview.url,
    `GET /v1/head HTTP/1.1\r\nHost: localhost\r\n${duplicateAuth}\r\n`);
  assert.match(duplicateReply, /^HTTP\/1\.1 400 /);

  const worktree = join(scratch, 'worktree');
  mkdirSync(worktree, { mode: 0o700 });
  const runner = SyncRunner.start({
    clientDirectory: join(scratch, 'replica'), syncDirectory: worktree,
    vaultId: saved.vaultId, deviceId: saved.deviceId, masterKey: master,
    baseUrl: preview.url, token: saved.token, fetch,
  });
  try {
    await runner.syncOnce();
    assert.deepEqual(readFileSync(join(worktree, 'fixture.txt')), Buffer.from(content));
    assert.deepEqual(readFileSync(join(worktree, 'missing.txt')), Buffer.from([42]));
    writeFileSync(join(worktree, 'from-typescript.txt'), 'real existing SyncRunner', { mode: 0o600 });
    const publishedByRunner = await runner.syncOnce();
    assert.deepEqual(await runner.syncOnce(), publishedByRunner);
    const verified = await remote.manifest(publishedByRunner.revisionId, master);
    assert(verified.manifest.entries.some(entry => entry.name === 'from-typescript.txt'));
  } finally { await runner.stop(); }

  metadata(database => new OwnerOperations(database, new LocalFilesystem(join(directory, 'objects')))
    .markVaultDeleted(owner, secondVault));
  await error('/v1/head', 410, 'VAULT_DELETED', {}, saved.token, secondVault);
  const finalHead = await remote.head();
  await preview.stop();
  preview = await startPreview();
  const reopened = new HttpRemote({ ...saved, baseUrl: preview.url, fetch, retries: 0 });
  assert.deepEqual(await reopened.head(), finalHead);
  assert.equal((await reopened.advance(published)).status, 'alreadyAccepted');
  assert.deepEqual(await reopened.advance(staleRequest), stale);
  assert.equal(await reopened.upload(chunk, saved.vaultId, 'blood-upload'), 'stored');
  await preview.stop();
  preview = undefined;

  chmodSync(directory, 0o755);
  await refusedStart();
  chmodSync(directory, 0o700);

  const databasePath = join(directory, 'metadata.sqlite');
  chmodSync(databasePath, 0o644);
  await refusedStart();
  chmodSync(databasePath, 0o600);
  const staged = join(directory, 'objects', '.nanosync-tmp', 'unknown');
  writeFileSync(staged, 'must not be reclaimed', { mode: 0o600 });
  await refusedStart();
  assert.equal(readFileSync(staged, 'utf8'), 'must not be reclaimed');
  unlinkSync(staged);

  const path = join(directory, 'pepper.hex');
  chmodSync(path, 0o644);
  await refusedStart();
  chmodSync(path, 0o600);

  const pepper = readFileSync(path);
  unlinkSync(path);
  const target = join(scratch, 'pepper-target');
  writeFileSync(target, pepper, { mode: 0o600 });
  symlinkSync(target, path);
  await refusedStart();
  unlinkSync(path);

  linkSync(target, path);
  await refusedStart();
  unlinkSync(path);
  writeFileSync(path, pepper, { mode: 0o600 });

  metadata(database => database.writeTransaction(transaction => transaction.run(
    'CREATE TRIGGER fixture_unknown AFTER INSERT ON upload_sessions BEGIN SELECT 1; END',
  )));
  await refusedStart();
  metadata(database => database.writeTransaction(tx => tx.run('DROP TRIGGER fixture_unknown')));
  const finalLedger = metadata(database => database.all(
    'SELECT * FROM metadata_migrations ORDER BY version',
  ));
  assert.deepEqual(finalLedger, ledger);
  assert.deepEqual(metadata(database => database.all(schemaQuery)), schema);
  assert(!existsSync(join(directory, '.sync-owner')));
  const recovered = await runServer({
    directory, port: await loopbackPort(), scanIntervalMs: 2_147_483_647,
  });
  legacy = recovered;
  const afterBlood = new HttpRemote({ ...saved, baseUrl: recovered.url, fetch, retries: 0 });
  assert.deepEqual(await afterBlood.head(), finalHead);
  assert.equal((await afterBlood.advance(next)).status, 'alreadyAccepted');
  assert.equal(await afterBlood.upload(chunk, saved.vaultId, 'blood-upload'), 'stored');
  assert.deepEqual(await afterBlood.download(chunk.reference, master, saved.vaultId), content);
  console.log('server-storage: legacy HttpRemote + SyncRunner + both disk layouts + crypto +',
    'transactional rollback + accepted/stale restart replay + negative safeguards passed');
} finally {
  await preview?.stop();
  await legacy?.stop();
  rmSync(scratch, { recursive: true, force: true });
}
