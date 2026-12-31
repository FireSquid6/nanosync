import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { EventEmitter, once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { provisionSecret } from '../../packages/cli/src/security.ts';
import { encryptChunk } from '../../packages/sync-core/src/index.ts';

assert.equal(Bun.version, '1.4.2');
assert.equal(process.argv.length, 3);
const binary = resolve(process.argv[2]!);
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-owned-stage-'));
const directory = join(scratch, 'server');
let legacy: Awaited<ReturnType<typeof runServer>> | undefined;
let child: ReturnType<typeof Bun.spawn> | undefined;
let phase = 'seed';
const events = new EventEmitter();
const releases: string[] = [];
let begins = 0;
let prefixes = 0;
let heldTails = 0;
let stderr = '';
let output: Promise<string> | undefined;
let errors: Promise<void> | undefined;
let database: Database | undefined;
let exited = false;

async function waitFor(test: () => boolean) {
  while (!test()) {
    assert(!exited, 'preview exited before expected phase');
    await once(events, 'progress');
  }
}

function exactJson(status: number, body: string) {
  return Buffer.from(`HTTP/1.1 ${status} Response\r\nContent-Type: application/json; charset=utf-8\r\n` +
    `Content-Length: ${body.length}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n${body}`);
}

function exchange(url: string, header: string, prefix: Uint8Array = new Uint8Array()) {
  const address = new URL(url);
  const socket = connect({ host: address.hostname, port: Number(address.port) });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((accept, reject) => {
    socket.on('data', bytes => chunks.push(Buffer.from(bytes)));
    socket.once('error', reject);
    socket.once('end', () => accept(Buffer.concat(chunks)));
  });
  socket.once('connect', () => socket.write(Buffer.concat([Buffer.from(header), prefix])));
  return { socket, done, received: () => Buffer.concat(chunks).length };
}

function snapshot() {
  assert(database);
  // Periodic integrity timestamps are not upload authority or transaction results.
  const catalog = database.query('SELECT vault_id,object_id,object_type,ciphertext_checksum,' +
    'ciphertext_length,object_format_version,durable_created_at_ms FROM object_catalog ORDER BY rowid').all();
  return JSON.stringify([catalog, ...['idempotency_records', 'server_state', 'password_sessions', 'upload_sessions']
    .map(table => database!.query(`SELECT * FROM ${table} ORDER BY rowid`).all())]);
}

function noTransaction() {
  assert(database);
  database.exec('BEGIN IMMEDIATE');
  database.exec('ROLLBACK');
}

function emptyStage() {
  assert.deepEqual(readdirSync(join(directory, 'objects', '.nanosync-tmp')), []);
}

async function main() {
  try {
    mkdirSync(directory, { mode: 0o700 });
    provisionSecret(join(directory, 'pepper.hex'));
    phase = 'ordinary fixture listener';
    legacy = await runServer({ directory, host: '127.0.0.1', port: 7337, scanIntervalMs: 2_147_483_647 });
    phase = 'ordinary fixture bootstrap';
    const client = join(scratch, 'client');
    await bootstrapWorkflow(client, legacy.url, join(directory, 'bootstrap.hex'),
      'disposable owned stage fixture password', async () => {});
    phase = 'ordinary fixture credentials and encryption';
    const saved = credentials(client);
    const master = Buffer.from(saved.masterKey, 'hex');
    const plaintext = new Uint8Array(4 * 1024 * 1024).fill(0x5a);
    const object = await encryptChunk(plaintext, master, saved.vaultId);
    plaintext[0] = 0x5b;
    const retryObject = await encryptChunk(plaintext, master, saved.vaultId);
    assert.notEqual(retryObject.reference.objectId, object.reference.objectId);
    plaintext[0] = 0x5c;
    const mixedObject = await encryptChunk(plaintext, master, saved.vaultId);
    assert.notEqual(mixedObject.reference.objectId, object.reference.objectId);
    assert.notEqual(mixedObject.reference.objectId, retryObject.reference.objectId);
    assert.equal(mixedObject.frame.length, 4_194_400);
    master.fill(0);
    assert.equal(object.frame.length, 4_194_400);
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    database = new Database(join(directory, 'metadata.sqlite'), { readwrite: true, create: false });

    phase = 'owner startup';
    child = Bun.spawn([binary, '--disposable-existing', directory, '--port', '0', '--staged-upload-test'],
      { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
    child.exited.then(() => { exited = true; events.emit('progress'); });
    const ready = Promise.withResolvers<string>();
    output = (async () => {
      let text = '';
      for await (const bytes of child!.stdout as ReadableStream<Uint8Array>) {
        text += new TextDecoder().decode(bytes);
        if (text.endsWith('\n')) ready.resolve(text.trim());
      }
      return text;
    })();
    errors = (async () => {
      let pending = '';
      for await (const bytes of child!.stderr as ReadableStream<Uint8Array>) {
        const text = new TextDecoder().decode(bytes);
        stderr += text;
        pending += text;
        while (pending.includes('\n')) {
          const boundary = pending.indexOf('\n');
          const line = pending.slice(0, boundary);
          pending = pending.slice(boundary + 1);
          if (line === 'PREVIEW_STAGE_BEGIN') begins++;
          if (line === 'PREVIEW_STAGE_PREFIX') prefixes++;
          if (line === 'PREVIEW_STAGE_TAIL_HELD') heldTails++;
          if (line.startsWith('PREVIEW_RELEASE ')) releases.push(line);
          events.emit('progress');
        }
      }
      assert.equal(pending, '');
    })();
    const url = await Promise.race([ready.promise,
      child.exited.then(() => { throw Error('preview exited before readiness'); })]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert(existsSync(join(directory, '.sync-owner')));
    const caps = await fetch(new URL('/v1/capabilities', url));
    assert.equal(caps.status, 200);
    assert.equal((await caps.json()).limits.maximumObjectCiphertextBytes, 8_388_608);
    const reference = object.reference;
    const header = (key: string, token = saved.token, target = object) =>
      `PUT /v1/objects/chunk/${target.reference.objectId} HTTP/1.1\r\nHost: localhost\r\n` +
      `Authorization: Bearer ${token}\r\nX-Nanosync-Vault-Id: ${saved.vaultId}\r\n` +
      `Content-Length: ${target.frame.length}\r\nX-Nanosync-Protocol-Version: 1\r\n` +
      `X-Nanosync-Object-Format-Version: 1\r\nX-Nanosync-Ciphertext-Sha256: ${target.reference.ciphertextChecksum}\r\n` +
      `Idempotency-Key: ${key}\r\n\r\n`;
    const rejected = exactJson(401, '{"protocolVersion":1,"code":"UNAUTHORIZED","message":"Request failed"}');
    const before = snapshot();
    phase = 'authenticated pre-stage refusal';
    assert.deepEqual(await exchange(url, header('denied', 'not-a-session')).done, rejected);
    await waitFor(() => releases.length === 1);
    assert.equal(snapshot(), before);
    emptyStage();

    phase = 'real staged 201';
    const upload = exchange(url, header('owned-stage-store'), object.frame.subarray(0, -512));
    await waitFor(() => heldTails === 1);
    assert.equal(prefixes, 1);
    assert.equal(begins, 1);
    assert.equal(readdirSync(join(directory, 'objects', '.nanosync-tmp')).length, 1);
    noTransaction(); // External writer lock succeeds while the actual listener waits for body.
    phase = 'held-body exact health and capabilities bypass';
    const healthRead = exchange(url, 'GET /v1/health HTTP/1.1\r\nHost: localhost\r\n\r\n');
    assert.deepEqual(await healthRead.done, exactJson(200, '{"protocolVersion":1,"status":"ok"}'));
    const capabilityBody = '{"webAdministration":{"enabled":false},"protocolVersions":[1],' +
      '"revisionFormatVersions":[1],"objectFormatVersions":[1],"objectTypes":["chunk","manifest","revision-private"],' +
      '"limits":{"maximumObjectCiphertextBytes":8388608,"maximumReferencesPerRevision":20000,"maximumParents":2,' +
      '"maximumPresenceQuery":1000,"maximumPageSize":1000,"maximumJsonMetadataBytes":8388608,' +
      '"maximumIdempotencyKeyLength":128,"chunkSizeBytes":4194304}}';
    assert.deepEqual(await exchange(url, 'GET /v1/capabilities HTTP/1.1\r\nHost: localhost\r\nContent-Length: 0\r\n\r\n').done,
      exactJson(200, capabilityBody));
    assert.equal(upload.received(), 0);
    assert.equal(upload.socket.destroyed, false);
    assert.equal(releases.length, 1);
    assert.equal(snapshot(), before);
    assert.equal(readdirSync(join(directory, 'objects', '.nanosync-tmp')).length, 1);
    noTransaction();
    console.log('OWNED_STAGE_REAL_PREFIX_HELD_HEALTH_CAPABILITIES_EXACT_EOF_BEFORE_TAIL_PASS');
    phase = 'mixed ordinary buffered 4 MiB PUT before staged tail';
    const stageDirectory = join(directory, 'objects', '.nanosync-tmp');
    const [stageName] = readdirSync(stageDirectory);
    assert(stageName);
    assert.equal(statSync(join(stageDirectory, stageName)).size, object.frame.length - 512);
    const destination = (target: typeof object) => join(directory, 'objects', 'objects', 'v1', 'chunk',
      target.reference.objectId.slice(0, 2), target.reference.objectId);
    assert(!existsSync(destination(object)));
    assert.deepEqual(await exchange(url, header('owned-mixed-buffered', saved.token, mixedObject), mixedObject.frame).done,
      exactJson(201, '{"protocolVersion":1,"status":"stored"}'));
    assert.equal(upload.received(), 0);
    assert.equal(upload.socket.destroyed, false);
    assert.equal(begins, 1);
    assert.equal(releases.length, 1);
    assert.equal(statSync(join(stageDirectory, stageName)).size, object.frame.length - 512);
    assert.deepEqual(readdirSync(stageDirectory), [stageName]);
    assert(!existsSync(destination(object)));
    assert.deepEqual(readFileSync(destination(mixedObject)), Buffer.from(mixedObject.frame));
    assert.deepEqual(database.query('SELECT vault_id,object_type,ciphertext_checksum,ciphertext_length,' +
      'object_format_version FROM object_catalog WHERE object_id=?').all(mixedObject.reference.objectId), [{
      vault_id: saved.vaultId, object_type: 'chunk', ciphertext_checksum: mixedObject.reference.ciphertextChecksum,
      ciphertext_length: mixedObject.frame.length, object_format_version: 1,
    }]);
    assert.deepEqual(database.query('SELECT outcome,result_json FROM idempotency_records WHERE idempotency_key=?')
      .all('owned-mixed-buffered'), [{ outcome: 'success', result_json: '{"protocolVersion":1,"status":"stored"}' }]);
    assert.deepEqual(JSON.parse(snapshot()).slice(2), JSON.parse(before).slice(2));
    assert.equal(database.query<{ count: number }, [string]>('SELECT count(*) AS count FROM object_catalog WHERE object_id=?')
      .get(reference.objectId)?.count, 0);
    assert.equal(database.query<{ count: number }, [string]>('SELECT count(*) AS count FROM idempotency_records WHERE idempotency_key=?')
      .get('owned-stage-store')?.count, 0);
    noTransaction();
    console.log('OWNED_MIXED_BUFFERED_4MIB_201_EOF_COMMITTED_BEFORE_GENUINE_512_BYTE_TAIL_PASS');
    phase = 'release body for staged 201';
    upload.socket.end(object.frame.subarray(-512));
    assert.deepEqual(await upload.done, exactJson(201, '{"protocolVersion":1,"status":"stored"}'));
    await waitFor(() => releases.length === 2);
    emptyStage();
    assert.equal(database.query<{ count: number }, [string]>('SELECT count(*) AS count FROM object_catalog WHERE object_id=?')
      .get(reference.objectId)?.count, 1);
    let committed = snapshot();
    assert.equal(database.query<{ count: number }, [string]>('SELECT count(*) AS count FROM idempotency_records WHERE idempotency_key=?')
      .get('owned-stage-store')?.count, 1);
    console.log('OWNED_SERVE_STAGE_201_COMMITTED_NO_NETWORK_TRANSACTION_PASS');

    phase = 'exact file-backed GET';
    async function exactReadback(target: typeof object) {
      const reference = target.reference;
      const read = await exchange(url, `GET /v1/objects/chunk/${reference.objectId} HTTP/1.1\r\nHost: localhost\r\n` +
        `Authorization: Bearer ${saved.token}\r\nX-Nanosync-Vault-Id: ${saved.vaultId}\r\n\r\n`).done;
      const getHeader = `HTTP/1.1 200 Response\r\nContent-Type: application/octet-stream\r\nAccept-Ranges: bytes\r\n` +
        `X-Nanosync-Protocol-Version: 1\r\nX-Nanosync-Object-Format-Version: 1\r\nX-Nanosync-Object-Type: chunk\r\n` +
        `X-Nanosync-Ciphertext-Sha256: ${reference.ciphertextChecksum}\r\nContent-Length: ${target.frame.length}\r\n` +
        'Connection: close\r\nCache-Control: no-store\r\n\r\n';
      assert.deepEqual(read, Buffer.concat([Buffer.from(getHeader), target.frame]));
      assert.deepEqual(readFileSync(join(directory, 'objects', 'objects', 'v1', 'chunk',
        reference.objectId.slice(0, 2), reference.objectId)), Buffer.from(target.frame));
    }
    await exactReadback(object);
    await exactReadback(mixedObject);
    console.log('OWNED_SERVE_EXACT_ENCRYPTED_4MIB_GET_EOF_PASS');
    console.log('OWNED_MIXED_BOTH_EXACT_AUTHENTICATED_READBACKS_PASS');

    phase = 'complete changed-body replay';
    const changed = object.frame.slice();
    changed[0] = 0;
    const replay = exchange(url, header('owned-stage-store'), changed);
    assert.deepEqual(await replay.done, exactJson(200, '{"protocolVersion":1,"status":"stored"}'));
    await waitFor(() => releases.length === 3);
    assert.equal(snapshot(), committed);
    emptyStage();

    phase = 'fresh malformed body';
    assert.deepEqual(await exchange(url, header('owned-stage-malformed'), changed).done,
      exactJson(400, '{"protocolVersion":1,"code":"MALFORMED_REQUEST","message":"Request failed"}'));
    await waitFor(() => releases.length === 4);
    assert.equal(snapshot(), committed);
    emptyStage();

    phase = 'short transport EOF';
    const short = exchange(url, header('owned-stage-short', saved.token, retryObject), retryObject.frame.subarray(0, 512));
    await waitFor(() => prefixes === 4);
    assert.equal(begins, 4);
    short.socket.end();
    assert.deepEqual(await short.done,
      exactJson(400, '{"protocolVersion":1,"code":"MALFORMED_REQUEST","message":"Request failed"}'));
    await waitFor(() => releases.length === 5);
    assert.equal(snapshot(), committed);
    emptyStage();
    const health = await fetch(new URL('/v1/health', url));
    assert.equal(health.status, 200);
    assert.equal(await health.text(), '{"protocolVersion":1,"status":"ok"}');

    assert.equal(releases[4], 'PREVIEW_RELEASE stages=1 inspections=0 publications=0 disposals=1');
    assert(!existsSync(join(directory, 'objects', 'objects', 'v1', 'chunk',
      retryObject.reference.objectId.slice(0, 2), retryObject.reference.objectId)));
    console.log('OWNED_EARLY_FIN_EXACT_400_EOF_NO_AUTHORITY_CONSUMPTION_PASS');

    phase = 'same-key full retry fresh 201';
    const retry = exchange(url, header('owned-stage-short', saved.token, retryObject), retryObject.frame);
    assert.deepEqual(await retry.done, exactJson(201, '{"protocolVersion":1,"status":"stored"}'));
    await waitFor(() => releases.length === 6);
    assert.equal(database.query<{ count: number }, [string]>('SELECT count(*) AS count FROM object_catalog WHERE object_id=?')
      .get(retryObject.reference.objectId)?.count, 1);
    assert.equal(database.query<{ count: number }, [string]>('SELECT count(*) AS count FROM idempotency_records WHERE idempotency_key=?')
      .get('owned-stage-short')?.count, 1);
    await exactReadback(retryObject);
    emptyStage();
    committed = snapshot();
    console.log('OWNED_SAME_KEY_RETRY_FRESH_201_EXACT_READBACK_PASS');

    phase = 'stop with owned stage';
    const stopped = exchange(url, header('owned-stage-stop'), object.frame.subarray(0, 512));
    await waitFor(() => prefixes === 6);
    assert.equal(begins, 6);
    noTransaction();
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0);
    assert.equal((await stopped.done).length, 0);
    assert.equal(await output, url + '\n');
    await errors;
    assert.equal(snapshot(), committed);
    emptyStage();
    assert.deepEqual(releases, [
      'PREVIEW_RELEASE stages=0 inspections=0 publications=0 disposals=0',
      'PREVIEW_RELEASE stages=1 inspections=1 publications=1 disposals=1',
      'PREVIEW_RELEASE stages=1 inspections=0 publications=0 disposals=1',
      'PREVIEW_RELEASE stages=1 inspections=1 publications=0 disposals=1',
      'PREVIEW_RELEASE stages=1 inspections=0 publications=0 disposals=1',
      'PREVIEW_RELEASE stages=1 inspections=1 publications=1 disposals=1',
      'PREVIEW_RELEASE stages=1 inspections=0 publications=0 disposals=1',
    ]);
    assert(stderr.split('\n').filter(Boolean).every(line => line === 'PREVIEW_STAGE_BEGIN' ||
      line === 'PREVIEW_STAGE_PREFIX' || line === 'PREVIEW_STAGE_TAIL_HELD' || line === 'PREVIEW_STAGE_COMPLETE' ||
      line === 'PREVIEW_STAGE_EOF_REPLY' || releases.includes(line)), 'unexpected preview diagnostic');
    assert.equal(stderr.split('\n').filter(line => line === 'PREVIEW_STAGE_EOF_REPLY').length, 1);
    assert.equal(prefixes, 6);
    assert(!existsSync(join(directory, '.sync-owner')));
    await new Promise<void>((accept, reject) => {
      const probe = connect({ host: '127.0.0.1', port: Number(new URL(url).port) });
      probe.once('connect', () => { probe.destroy(); reject(Error('listener still reachable')); });
      probe.once('error', error => {
        if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') accept();
        else reject(Error('unexpected listener probe failure'));
      });
    });
    console.log('OWNED_SERVE_REPLAY_ERROR_EOF_STOP_DISPOSE_ONCE_LEASE_LISTENER_PASS');
  } finally {
    if (child && child.exitCode === null) { child.kill('SIGKILL'); await child.exited; }
    await output;
    await errors;
    await legacy?.stop();
    database?.close();
    rmSync(scratch, { recursive: true, force: true });
    assert(!existsSync(scratch));
    console.log('OWNED_FIXTURE_REMOVED_PASS');
  }
}

main().catch((error: unknown) => {
  console.error(`owned stage fixture failed at ${phase}; credential-bearing exception suppressed`);
  if (error instanceof Error) {
    console.error(error.name);
    console.error(error.stack?.split('\n').filter(line => /^\s+at /.test(line)).slice(0, 6).join('\n'));
  }
  process.exitCode = 1;
});
