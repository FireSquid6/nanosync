import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { EventEmitter, once } from 'node:events';
import { publicHead, queuedHealth } from './server-queued-health.ts';
import { readShutdown } from './server-read-shutdown.ts';
import { uploadIngress } from './server-upload-ingress.ts';
import { createHash } from 'node:crypto';
import {
  chmodSync, closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeSync,
} from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { provisionSecret } from '../../packages/cli/src/security.ts';
import { acquireServerStorage } from '../../packages/cli/src/server-ownership.ts';
import { parseCiphertextChecksum } from '../../packages/protocol/src/index.ts';
import {
  HttpRemote, encryptChunk, encryptRandomized, type EncryptedObject,
} from '../../packages/sync-core/src/index.ts';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2], 'usage: bun server-large-read.ts BINARY [--cli-server-run]');
assert(process.argv.length === 3 ||
  (process.argv.length === 4 && process.argv[3] === '--cli-server-run'));
const cliServerRun = process.argv[3] === '--cli-server-run';
const largeManifest = process.env.NS_TEST_LARGE_MANIFEST;
assert(!largeManifest || (largeManifest === 'true' && !cliServerRun &&
  Object.keys(process.env).every(key => !key.startsWith('NS_TEST_') || key === 'NS_TEST_LARGE_MANIFEST')));
const stageEvents = new EventEmitter();
const stageTrace: string[] = [];
const observer = process.env.NS_TEST_EGRESS_OBSERVER;
const ordinaryChunk = process.env.NS_TEST_ORDINARY_CHUNK;
assert(!ordinaryChunk || (ordinaryChunk === 'true' && observer && !cliServerRun &&
  !process.env.NS_TEST_INDEX_CHROMIUM && !process.env.NS_TEST_UPLOAD_INGRESS &&
  !process.env.NS_TEST_READ_HOLD), 'ordinary chunk mode requires only the passive egress observer');
const readHold = process.env.NS_TEST_READ_HOLD;
const uploadObserver = process.env.NS_TEST_UPLOAD_INGRESS;
const uploadEarlyEof = process.env.NS_TEST_UPLOAD_EARLY_EOF;
const dualUpload = process.env.NS_TEST_DUAL_UPLOAD;
assert(!dualUpload || (dualUpload === 'true' && uploadObserver && !uploadEarlyEof),
  'dual upload mode requires the receive observer and excludes early EOF');
assert(!uploadEarlyEof || (uploadEarlyEof === 'true' && uploadObserver),
  'early EOF mode requires the upload receive observer');
assert(!uploadObserver || (!observer && !readHold && !process.env.NS_TEST_EGRESS_GUARD &&
  !process.env.NS_TEST_INDEX_CHROMIUM && !process.env.NS_TEST_FRONTEND_GET));
assert(!observer || (!cliServerRun && !process.env.NS_TEST_EGRESS_GUARD && !readHold));
assert(!readHold || !process.env.NS_TEST_EGRESS_GUARD);
assert(!process.env.NS_TEST_FRONTEND_GET || ['true', 'populated'].includes(process.env.NS_TEST_FRONTEND_GET));
assert(!process.env.NS_TEST_FRONTEND_GET || (process.env.NS_TEST_INDEX_CHROMIUM &&
  process.env.NS_TEST_EGRESS_GUARD && !observer && !readHold && !cliServerRun),
'frontend GET mode requires guarded Chromium preview');
const binary = resolve(process.argv[2]!);
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-server-large-read-'));
const directory = join(scratch, 'server');
let legacy: Awaited<ReturnType<typeof runServer>> | undefined;
let preview: Awaited<ReturnType<typeof startPreview>> | undefined;
let stage = 'setup';
let cliBinary = '';
let cliEnvironment: Record<string, string> = {};

async function startCli(integrityFailures: boolean) {
  // The second handoff exercises JSON without changing the read comparison.
  const machine = integrityFailures;
  const port = machine ? 7339 : 7338;
  const url = `http://127.0.0.1:${port}`;
  const listening = `Server listening at ${url}/\n`;
  const child = Bun.spawn([cliBinary, 'server', 'run', '--server-dir', directory,
    '--non-interactive', '--host', '127.0.0.1', '--port', String(port),
    ...(machine ? ['--json'] : [])], {
    cwd: join(scratch, 'outside checkout'), env: cliEnvironment,
    stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<void>();
  async function capture(stream: ReadableStream<Uint8Array>, readiness: boolean) {
    let text = '';
    const decoder = new TextDecoder();
    for await (const bytes of stream) {
      text += decoder.decode(bytes, { stream: true });
      if (readiness && text.includes(listening)) ready.resolve();
    }
    return text + decoder.decode();
  }
  const output = capture(child.stdout, !machine);
  const errors = capture(child.stderr, machine);
  try {
    await Promise.race([ready.promise,
      child.exited.then(() => { throw Error('CLI exited before readiness'); })]);
    // As in cli-offline.py --server-run: complete HTTP before any signal.
    const barrier = await fetch(new URL('/v1/capabilities', url));
    assert.equal(barrier.status, 200);
    await barrier.arrayBuffer();
    return { url, async stop() {
      child.kill('SIGTERM');
      const status = await child.exited;
      const stdout = await output;
      const stderr = await errors;
      assert.equal(status, 0);

      const result = machine ? '{"ok":true,"code":"OK","data":{"stopped":true}}\n'
        : 'Server stopped.\nStopped: true\n';
      assert(stdout === (machine ? result : `Starting server…\n${listening}${result}`),
        'unexpected CLI stdout (not printed)');

      const diagnostic = machine ? listening : '';
      assert(stderr.startsWith(diagnostic), 'missing CLI listening diagnostic (not printed)');
      const warnings = stderr.slice(diagnostic.length);
      const lines = warnings.split('\n');
      assert(integrityFailures
        ? lines.pop() === '' && lines.length > 0 &&
          lines.every(line => line === 'Integrity failures: missing=1, corrupt=1')
        : warnings === '', 'unexpected CLI stderr (not printed)');

      await new Promise<void>((accept, reject) => {
        const socket = connect({ host: '127.0.0.1', port });
        socket.once('connect', () => { socket.destroy(); reject(Error('listener still reachable')); });
        socket.once('error', error => {
          if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') accept();
          else reject(Error('unexpected listener probe failure'));
        });
      });
      console.log(`ordinary CLI ${machine ? 'JSON' : 'human'} streams exact; ` +
        'capabilities barrier 200; SIGTERM exit 0; listener released');
    } };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    await errors;
    throw error;
  }
}

async function startPreview(integrityFailures = false, staged = false) {
  if (cliServerRun) return startCli(integrityFailures);
  const child = Bun.spawn([binary, '--disposable-existing', directory, '--port', '0',
    ...(staged ? ['--staged-upload-test'] : [])], {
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
  let stopped = false;
  child.exited.then(() => { stopped = true; stageEvents.emit('progress'); });
  const errors = (async () => {
    let text = '';
    let pending = '';
    for await (const bytes of child.stderr) {
      const part = new TextDecoder().decode(bytes);
      text += part;
      if (!staged) continue;
      pending += part;
      while (pending.includes('\n')) {
        const boundary = pending.indexOf('\n');
        stageTrace.push(pending.slice(0, boundary));
        pending = pending.slice(boundary + 1);
        stageEvents.emit('progress');
      }
    }
    assert.equal(pending, '');
    return text;
  })();
  try {
    const url = await Promise.race([
      ready.promise,
      child.exited.then(() => { throw Error('preview exited before readiness'); }),
    ]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    return { url, async waitStage(line: string) {
      while (!stageTrace.includes(line)) {
        assert(!stopped, 'preview exited before stage barrier');
        await once(stageEvents, 'progress');
      }
    }, async stop() {
      child.kill('SIGTERM');
      const status = await child.exited;
      const stdout = await output;
      const stderr = await errors;
      assert.equal(status, 0);
      assert(stdout === url + '\n', 'unexpected preview stdout (not printed)');
      if (staged) {
        assert.equal(stderr, 'PREVIEW_STAGE_BEGIN\nPREVIEW_STAGE_PREFIX\nPREVIEW_STAGE_TAIL_HELD\n' +
          'PREVIEW_STAGE_COMPLETE\nPREVIEW_RELEASE stages=1 inspections=1 publications=1 disposals=1\n');
        return;
      }
      const lines = stderr.trim().split('\n').filter(Boolean);
      assert(integrityFailures
        ? lines.length > 0 && lines.every(line => line === 'Integrity failures: missing=1, corrupt=1')
        : stderr === '', 'unexpected preview stderr (not printed)');
    } };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    await errors;
    throw error;
  }
}

async function healthy(url: string) {
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
  const response = await fetch(new URL('/v1/health', url));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { protocolVersion: 1, status: 'ok' });
}

// Write the field verbatim: pinned Fetch/node:http may normalize or reject empty values.
async function emptyRangeReply(
  url: string, path: string, token: string | undefined, vault: string, range: string,
) {
  const address = new URL(url);
  const wire = await new Promise<Buffer>((accept, reject) => {
    const chunks: Buffer[] = [];
    const socket = connect({ host: address.hostname, port: Number(address.port) });
    socket.on('connect', () => socket.write(`GET ${path} HTTP/1.1\r\n` +
      `Host: ${address.host}\r\n` + (token ? `Authorization: Bearer ${token}\r\n` : '') +
      `X-Nanosync-Vault-Id: ${vault}\r\nRange:${range}\r\nConnection: close\r\n\r\n`));
    socket.on('data', chunk => chunks.push(Buffer.from(chunk)));
    socket.on('error', reject);
    socket.on('end', () => accept(Buffer.concat(chunks)));
  });

  const boundary = wire.indexOf('\r\n\r\n');
  assert(boundary >= 0);
  const lines = wire.subarray(0, boundary).toString().split('\r\n');
  const headers = Object.fromEntries(lines.slice(1).map(line => {
    const colon = line.indexOf(':');
    assert(colon > 0);
    return [line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()];
  }));
  const body = wire.subarray(boundary + 4);
  assert.equal(headers['transfer-encoding'], undefined);
  assert.equal(Number(headers['content-length']), body.length);
  return { status: Number(lines[0]!.split(' ')[1]), headers, body };
}

async function emptyRanges(
  url: string, token: string, vault: string, object: EncryptedObject, native: boolean,
) {
  const length = object.frame.length;
  const path = `/v1/objects/${object.reference.objectType}/${object.reference.objectId}`;
  const missing = `/v1/objects/${object.reference.objectType}/${'0'.repeat(64)}`;
  assert(missing !== path);
  const capped = native && length > 67_108_864;
  const targets = [
    { name: 'known', path, token, status: capped ? 503 : 416,
      code: capped ? 'UNAVAILABLE' : 'MALFORMED_REQUEST',
      message: 'Requested byte range is not satisfiable' },
    { name: 'unauthorized', path, token: undefined, status: 401,
      code: 'UNAUTHORIZED', message: 'Authorization is required' },
    { name: 'missing', path: missing, token, status: 404,
      code: 'NOT_FOUND', message: 'Object not found' },
  ];
  for (const target of targets) {
    for (const range of ['', '   ']) {
      const result = await emptyRangeReply(url, target.path, target.token, vault, range);
      assert.equal(result.status, target.status);
      assert.deepEqual(JSON.parse(result.body.toString()), {
        protocolVersion: 1, code: target.code, message: native ? 'Request failed' : target.message,
      });
      const contentRange = target.status === 416 ? `bytes */${length}` : undefined;
      assert.equal(result.headers['content-range'], contentRange);
      assert.equal(result.headers['x-nanosync-ciphertext-sha256'], undefined);
      for (const header of ['authorization', 'set-cookie', 'x-nanosync-csrf']) {
        assert.equal(result.headers[header], undefined);
      }

      console.log(`${stage}: ${target.name} explicit ${range ? 'spaces' : 'empty'} Range` +
        ` status=${result.status} code=${target.code} content-range=${contentRange ?? 'absent'}` +
        ` bytes=${result.body.length}; exact JSON, no ciphertext`);
    }
  }
}

async function invalidRanges(
  url: string, token: string, vault: string, object: EncryptedObject, capped: boolean,
) {
  const length = object.frame.length;
  const path = `/v1/objects/${object.reference.objectType}/${object.reference.objectId}`;
  for (const range of [`bytes=${length}-`, 'bytes=6-5', 'bytes=-0', 'bytes=bad']) {
    const response = await fetch(new URL(path, url), { headers: {
      authorization: `Bearer ${token}`, 'x-nanosync-vault-id': vault, range,
    } });
    assert.equal(response.status, capped ? 503 : 416);
    const body = await response.json();
    assert.equal(body.protocolVersion, 1);
    assert.equal(body.code, capped ? 'UNAVAILABLE' : 'MALFORMED_REQUEST');
    assert.equal(response.headers.get('content-range'), capped ? null : `bytes */${length}`);
    assert.equal(response.headers.get('x-nanosync-ciphertext-sha256'), null);
  }
  console.log(`${stage}: invalid ranges status=${capped ? 503 : 416}; exact code/content-range`);
}

async function rangeControls(url: string, token: string, vault: string, object: EncryptedObject) {
  for (const authorized of [false, true]) {
    const id = authorized ? '0'.repeat(64) : object.reference.objectId;
    assert(!authorized || id !== object.reference.objectId);
    const response = await fetch(new URL(`/v1/objects/${object.reference.objectType}/${id}`, url), {
      headers: { 'x-nanosync-vault-id': vault, range: 'bytes=bad',
        ...(authorized ? { authorization: `Bearer ${token}` } : {}) },
    });
    assert.equal(response.status, authorized ? 404 : 401);
    const body = await response.json();
    assert.equal(body.protocolVersion, 1);
    assert.equal(body.code, authorized ? 'NOT_FOUND' : 'UNAUTHORIZED');
    assert.equal(response.headers.get('content-range'), null);
  }
  console.log('invalid range controls: unauthorized 401; absent catalog 404; no content-range');
}

async function compare(
  url: string, token: string, vault: string, object: EncryptedObject, unavailable: boolean,
) {
  const path = `/v1/objects/${object.reference.objectType}/${object.reference.objectId}`;
  const length = object.frame.length;
  await invalidRanges(url, token, vault, object, unavailable && length > 67_108_864);
  const spans = [
    { range: undefined, start: 0, end: length },
    { range: 'bytes=80-95', start: 80, end: 96 },
    { range: `bytes=${length - 1}-`, start: length - 1, end: length },
    { range: 'bytes=-1', start: length - 1, end: length },
    ...(length > 65550 ? [{ range: 'bytes=65530-65549', start: 65530, end: 65550 }] : []),
  ];
  for (const { range, start, end } of spans) {
    const response = await fetch(new URL(path, url), { headers: {
      authorization: `Bearer ${token}`, 'x-nanosync-vault-id': vault,
      ...(range ? { range } : {}),
    } });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const successStatus = range ? 206 : 200;
    assert.equal(response.status, unavailable ? 503 : successStatus);
    const length = response.headers.get('content-length');
    if (length !== null) assert.equal(Number(length), bytes.length);
    if (unavailable) {
      assert.deepEqual(JSON.parse(new TextDecoder().decode(bytes)), {
        protocolVersion: 1, code: 'UNAVAILABLE', message: 'Request failed',
      });
      assert.equal(response.headers.get('content-range'), null);
    } else {
      const expected = object.frame.subarray(start, end);
      assert.equal(bytes.length, expected.length);
      assert(bytes.every((byte, index) => byte === expected[index]), 'response bytes differ');
      const expectedRange = range ? `bytes ${start}-${end - 1}/${object.frame.length}` : null;
      assert.equal(response.headers.get('content-range'), expectedRange);
      assert.equal(response.headers.get('accept-ranges'), 'bytes');
      assert.equal(response.headers.get('x-nanosync-ciphertext-sha256'),
        object.reference.ciphertextChecksum);
    }
    const contentRange = response.headers.get('content-range') ?? 'absent';
    console.log(`${stage}: ${range ?? 'full'} status=${response.status} bytes=${bytes.length}` +
      ` content-length=${length ?? 'absent'} content-range=${contentRange}` +
      ` ${unavailable ? 'UNAVAILABLE' : 'byte-equal'}`);
  }
  if (!unavailable) {
    const response = await fetch(new URL(path, url), { headers: {
      authorization: `Bearer ${token}`, 'x-nanosync-vault-id': vault, range: `bytes=${length}-`,
    } });
    assert.equal(response.status, 416);
    assert.equal(response.headers.get('content-range'), `bytes */${length}`);
    await response.arrayBuffer();
  }
}

async function opaque(length: number, master: Uint8Array, vault: string) {
  // Same server-admin.ts opaque-frame provenance: framing/checksum, NOT decryption.
  const seed = await encryptRandomized('manifest', new Uint8Array([7]), master, vault);
  const frame = new Uint8Array(length);
  frame.set(seed.frame);
  new DataView(frame.buffer).setBigUint64(64, BigInt(frame.length - 108));
  new DataView(frame.buffer).setBigUint64(72, BigInt(frame.length - 108));
  return { frame, reference: { ...seed.reference, ciphertextLength: frame.length,
    ciphertextChecksum: parseCiphertextChecksum(createHash('sha256').update(frame).digest('hex')) } };
}

function objectPath(object: EncryptedObject) {
  const { objectType, objectId } = object.reference;
  return join(directory, 'objects', 'objects', 'v1', objectType, objectId.slice(0, 2), objectId);
}

async function main() {
try {
  mkdirSync(directory, { mode: 0o700 });
  provisionSecret(join(directory, 'pepper.hex'));
  if (cliServerRun) {
    const bin = join(scratch, 'copied prefix with spaces', 'bin');
    mkdirSync(bin, { recursive: true, mode: 0o700 });
    cliBinary = join(bin, 'nanosync');
    copyFileSync(binary, cliBinary);
    chmodSync(cliBinary, 0o700);
    const home = join(scratch, 'home');
    mkdirSync(home, { mode: 0o700 });
    mkdirSync(join(scratch, 'outside checkout'), { mode: 0o700 });
    cliEnvironment = {
      HOME: home, PATH: bin, TERM: 'dumb', NO_COLOR: '1',
      NANOSYNC_LEGACY_CLI: '/absent/legacy-nanosync',
      XDG_CONFIG_HOME: join(home, 'config'), XDG_STATE_HOME: join(home, 'state'),
      XDG_CACHE_HOME: join(home, 'cache'), XDG_RUNTIME_DIR: join(home, 'runtime'),
      XDG_DATA_HOME: join(home, 'data'),
    };
    const refused = Bun.spawnSync([cliBinary, 'server', 'run', '--server-dir', directory,
      '--host', '127.0.0.1', '--port', '0', '--non-interactive', '--json'], {
      cwd: join(scratch, 'outside checkout'), env: cliEnvironment, stdin: 'ignore',
    });
    assert.equal(refused.exitCode, 2, 'CLI must reject port zero');
    assert.equal(refused.stdout.length, 0);
    assert.equal(JSON.parse(refused.stderr.toString()).code, 'OPERATION_FAILED');
    assert(!existsSync(join(directory, '.sync-owner')));
    console.log(uploadObserver ? 'COPIED_CLI_PORT_ZERO_REFUSED' :
      'ordinary CLI rejects port 0; fixed namespace ports 7337/7338/7339');
  }
  // Run only in a fresh network namespace; legacy config rejects port 0.
  legacy = await runServer({ directory, host: '127.0.0.1', port: 7337, scanIntervalMs: 2_147_483_647 });
  await healthy(legacy.url);
  const client = join(scratch, 'client');
  stage = 'bootstrap';
  const ownerPassword = 'disposable large-read fixture password';
  await bootstrapWorkflow(client, legacy.url, join(directory, 'bootstrap.hex'),
    ownerPassword, async () => {});
  stage = 'encrypt/upload';
  const saved = credentials(client);
  const master = Buffer.from(saved.masterKey, 'hex');
  if (largeManifest) {
    stage = 'opaque manifest provenance';
    const object = await opaque(9 * 1024 * 1024 + 108, master, saved.vaultId);
    master.fill(0);
    assert.equal(object.frame.length, 9_437_292);
    assert.equal(object.reference.objectType, 'manifest');
    assert.equal(object.reference.ciphertextChecksum, createHash('sha256').update(object.frame).digest('hex'));
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    const database = new Database(join(directory, 'metadata.sqlite'), { readwrite: true, create: false });
    const sockets = new Set<ReturnType<typeof connect>>();
    const path = `/v1/objects/manifest/${object.reference.objectId}`;
    const header = `PUT ${path} HTTP/1.1\r\nHost: localhost\r\n` +
      `Authorization: Bearer ${saved.token}\r\nX-Nanosync-Vault-Id: ${saved.vaultId}\r\n` +
      `Content-Length: ${object.frame.length}\r\nX-Nanosync-Protocol-Version: 1\r\n` +
      `X-Nanosync-Object-Format-Version: 1\r\nX-Nanosync-Ciphertext-Sha256: ${object.reference.ciphertextChecksum}\r\n` +
      'Idempotency-Key: large-stage-opaque\r\n\r\n';
    const exchange = (url: string, headers: string, prefix = new Uint8Array()) => {
      const address = new URL(url);
      const socket = connect({ host: address.hostname, port: Number(address.port) });
      sockets.add(socket);
      const chunks: Buffer[] = [];
      const done = new Promise<Buffer>((accept, reject) => {
        socket.on('data', bytes => chunks.push(Buffer.from(bytes)));
        socket.once('error', reject);
        socket.once('end', () => accept(Buffer.concat(chunks)));
        socket.once('close', () => sockets.delete(socket));
      });
      socket.once('connect', () => socket.write(Buffer.concat([Buffer.from(headers), prefix])));
      return { socket, done, received: () => Buffer.concat(chunks).length };
    };
    const exactJson = (status: number, body: string) => Buffer.from(
      `HTTP/1.1 ${status} Response\r\nContent-Type: application/json; charset=utf-8\r\n` +
      `Content-Length: ${body.length}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n${body}`);
    const snapshot = () => JSON.stringify([
      database.query('SELECT vault_id,object_id,object_type,ciphertext_checksum,ciphertext_length,' +
        'object_format_version,durable_created_at_ms FROM object_catalog ORDER BY rowid').all(),
      ...['idempotency_records', 'server_state', 'password_sessions', 'upload_sessions']
        .map(table => database.query(`SELECT * FROM ${table} ORDER BY rowid`).all()),
    ]);
    const stageDirectory = join(directory, 'objects', '.nanosync-tmp');
    try {
      const before = snapshot();
      stage = 'ordinary default 8 MiB header-only rejection';
      preview = await startPreview();
      const caps = await (await fetch(new URL('/v1/capabilities', preview.url))).json();
      assert.equal(caps.limits.maximumObjectCiphertextBytes, 8_388_608);
      assert.deepEqual(await exchange(preview.url, header).done, exactJson(413,
        '{"protocolVersion":1,"code":"OBJECT_LIMIT_EXCEEDED","message":"Request failed"}'));
      assert.equal(snapshot(), before);
      assert(!existsSync(objectPath(object)));
      assert.deepEqual(readdirSync(stageDirectory), []);
      await preview.stop(); preview = undefined;
      assert(!existsSync(join(directory, '.sync-owner')));
      console.log('OPAQUE_MANIFEST_DEFAULT_8MIB_SAME_HEADERS_413_EOF_NO_BODY_NO_AUTHORITY_PASS');

      stage = 'opt-in staged opaque manifest prefix';
      preview = await startPreview(false, true);
      assert.deepEqual(await (await fetch(new URL('/v1/capabilities', preview.url))).json(), caps);
      const upload = exchange(preview.url, header, object.frame.subarray(0, -512));
      assert('waitStage' in preview);
      await preview.waitStage('PREVIEW_STAGE_TAIL_HELD');
      assert.deepEqual(stageTrace, ['PREVIEW_STAGE_BEGIN', 'PREVIEW_STAGE_PREFIX', 'PREVIEW_STAGE_TAIL_HELD']);
      const names = readdirSync(stageDirectory);
      assert.equal(names.length, 1);
      const stagedPath = join(stageDirectory, names[0]!);
      assert.equal(statSync(stagedPath).size, object.frame.length - 512);
      assert(statSync(stagedPath).size > 8_388_608);
      assert(!existsSync(objectPath(object)));
      assert.equal(snapshot(), before);
      database.exec('BEGIN IMMEDIATE'); database.exec('ROLLBACK');
      await healthy(preview.url);
      assert.equal(upload.received(), 0);
      assert(!upload.socket.destroyed);
      assert.equal(snapshot(), before);
      console.log('OPAQUE_MANIFEST_9436780_STAGED_PREFIX_UNPUBLISHED_NO_AUTHORITY_NO_TRANSACTION_PASS');

      stage = 'exact staged 201 and committed authority';
      upload.socket.end(object.frame.subarray(-512));
      assert.deepEqual(await upload.done, exactJson(201, '{"protocolVersion":1,"status":"stored"}'));
      await preview.waitStage('PREVIEW_RELEASE stages=1 inspections=1 publications=1 disposals=1');
      assert.deepEqual(readdirSync(stageDirectory), []);
      assert.deepEqual(database.query('SELECT vault_id,object_id,object_type,ciphertext_checksum,ciphertext_length,' +
        'object_format_version FROM object_catalog WHERE object_id=?').all(object.reference.objectId), [{ vault_id: saved.vaultId,
        object_id: object.reference.objectId, object_type: 'manifest',
        ciphertext_checksum: object.reference.ciphertextChecksum, ciphertext_length: object.frame.length,
        object_format_version: 1 }]);
      assert.deepEqual(database.query('SELECT idempotency_key,outcome,result_json FROM idempotency_records ' +
        'WHERE idempotency_key=?').all('large-stage-opaque'), [{
        idempotency_key: 'large-stage-opaque', outcome: 'success', result_json: '{"protocolVersion":1,"status":"stored"}',
      }]);
      const committed = JSON.parse(snapshot());
      assert.deepEqual(committed[0].slice(0, -1), JSON.parse(before)[0]);
      assert.deepEqual(committed[1].slice(0, -1), JSON.parse(before)[1]);
      assert.deepEqual(committed.slice(2), JSON.parse(before).slice(2));
      database.exec('BEGIN IMMEDIATE'); database.exec('ROLLBACK');
      console.log('OPAQUE_MANIFEST_EXACT_201_EOF_CATALOG_IDEMPOTENCY_COMMITTED_PASS');

      stage = 'authenticated exact GET/readback/EOF';
      const read = await exchange(preview.url, `GET ${path} HTTP/1.1\r\nHost: localhost\r\n` +
        `Authorization: Bearer ${saved.token}\r\nX-Nanosync-Vault-Id: ${saved.vaultId}\r\n\r\n`).done;
      const getHeader = 'HTTP/1.1 200 Response\r\nContent-Type: application/octet-stream\r\nAccept-Ranges: bytes\r\n' +
        'X-Nanosync-Protocol-Version: 1\r\nX-Nanosync-Object-Format-Version: 1\r\nX-Nanosync-Object-Type: manifest\r\n' +
        `X-Nanosync-Ciphertext-Sha256: ${object.reference.ciphertextChecksum}\r\nContent-Length: ${object.frame.length}\r\n` +
        'Connection: close\r\nCache-Control: no-store\r\n\r\n';
      assert.deepEqual(read, Buffer.concat([Buffer.from(getHeader), object.frame]));
      assert.deepEqual(readFileSync(objectPath(object)), Buffer.from(object.frame));
      const stats = lstatSync(objectPath(object));
      assert(stats.isFile() && stats.uid === process.geteuid!());
      assert.equal(stats.mode & 0o7777, 0o600);
      assert.equal(stats.nlink, 1);
      assert.equal(stats.size, object.frame.length);
      console.log('OPAQUE_MANIFEST_AUTHENTICATED_EXACT_GET_9437292_READBACK_EOF_PASS');
      await preview.stop(); preview = undefined;
      assert(!existsSync(join(directory, '.sync-owner')));
      console.log('OPAQUE_MANIFEST_SIGTERM_ZERO_LEASE_RELEASED_PASS');
    } finally {
      for (const socket of sockets) socket.destroy();
      database.close();
    }
    return;
  }
  if (ordinaryChunk) {
    stage = 'ordinary chunk generation';
    const plaintext = new Uint8Array(4 * 1024 * 1024);
    for (let index = 0; index < plaintext.length; index++) plaintext[index] = index % 251;
    const object = await encryptChunk(plaintext, master, saved.vaultId);
    master.fill(0);
    assert.equal(object.frame.length, 4_194_400);
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    stage = 'ordinary Blood chunk upload';
    preview = await startPreview();
    const remote = new HttpRemote({ ...saved, baseUrl: preview.url, fetch, retries: 0 });
    const caps = await remote.capabilities();
    assert.equal(caps.limits.maximumObjectCiphertextBytes, 8_388_608);
    assert.equal(await remote.upload(object, saved.vaultId, 'ordinary-chunk-egress'), 'stored');
    await healthy(preview.url);
    await preview.stop(); preview = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    stage = 'ordinary chunk observed nonwritable health and drain';
    await queuedHealth(binary, directory, saved.token, saved.vaultId, object, observer!, caps, true);
    assert(!existsSync(join(directory, '.sync-owner')));
    console.log('ORDINARY_CHUNK_EXACT_EOF_LEASE_RELEASED');
    return;
  }
  if (uploadObserver) {
    stage = 'authorized upload ingress';
    const plaintext = new Uint8Array(4 * 1024 * 1024);
    for (let index = 0; index < plaintext.length; index++) plaintext[index] = index % 251;
    const object = await encryptChunk(plaintext, master, saved.vaultId);
    let secondObject: EncryptedObject | undefined;
    if (dualUpload) {
      plaintext[0] = 251;
      secondObject = await encryptChunk(plaintext, master, saved.vaultId);
      assert.notEqual(secondObject.reference.objectId, object.reference.objectId);
      assert(!Buffer.from(secondObject.frame).equals(Buffer.from(object.frame)));
    }
    master.fill(0);
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    console.log('ORDINARY_BOOTSTRAP_COMPLETE_LEGACY_STOPPED');
    await uploadIngress(cliServerRun ? cliBinary : binary, directory, saved.token, saved.vaultId,
      object, resolve(uploadObserver), cliServerRun ? cliEnvironment : undefined, !!uploadEarlyEof,
      secondObject);
    assert(!existsSync(join(directory, '.sync-owner')));
    return;
  }
  const large = await opaque(9 * 1024 * 1024 + 108, master, saved.vaultId);
  const boundaries: EncryptedObject[] = [];
  for (const length of observer || readHold || process.env.NS_TEST_INDEX_CHROMIUM ? [] : [8_388_608, 8_388_609, 67_108_864, 67_108_865]) {
    boundaries.push(await opaque(length, master, saved.vaultId));
  }
  const control = await encryptChunk(new Uint8Array([1, 2, 3]), master, saved.vaultId);
  master.fill(0);

  const remote = new HttpRemote({ ...saved, fetch, retries: 0 });
  const caps = await remote.capabilities();
  assert.equal(caps.limits.maximumObjectCiphertextBytes, 68_719_476_736);
  assert.equal(large.frame.length, 9_437_292);
  for (const [index, object] of [large, ...boundaries].entries()) {
    const url = new URL(`/v1/objects/manifest/${object.reference.objectId}`, legacy.url);
    const upload: Response = await fetch(url, {
      method: 'PUT', headers: {
        authorization: `Bearer ${saved.token}`, 'x-nanosync-vault-id': saved.vaultId,
        'content-length': String(object.frame.length), 'x-nanosync-protocol-version': '1',
        'x-nanosync-object-format-version': '1',
        'x-nanosync-ciphertext-sha256': object.reference.ciphertextChecksum,
        'idempotency-key': `large-read-opaque-${index}`,
      }, body: Uint8Array.from(object.frame).buffer,
    });
    assert.equal(upload.status, 201);
    assert.deepEqual(await upload.json(), { protocolVersion: 1, status: 'stored' });
  }
  assert.equal(await remote.upload(control, saved.vaultId, 'large-read-control'), 'stored');
  for (const object of [large, control, ...boundaries]) {
    const stats = lstatSync(objectPath(object));
    assert(stats.isFile() && stats.uid === process.geteuid!());
    assert.equal(stats.mode & 0o7777, 0o600);
    assert.equal(stats.nlink, 1);
    assert.equal(stats.size, object.frame.length);
  }
  const head = await publicHead(legacy.url, saved.token, saved.vaultId);
  assert.deepEqual(await publicHead(legacy.url, saved.token), head);
  const bloodCapabilities = {
    ...caps, limits: { ...caps.limits, maximumObjectCiphertextBytes: 8_388_608 },
  };
  if (readHold) {
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    stage = 'held normal preverification shutdown';
    await readShutdown(cliServerRun ? cliBinary : binary, directory, saved.token, saved.vaultId,
      large, readHold, cliServerRun ? cliEnvironment : undefined);
    assert(!existsSync(join(directory, '.sync-owner')));
    console.log('held read ownership lease released');
    return;
  }
  if (observer) {
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    stage = 'observed real socket backpressure + health/capabilities + optional browser + full drain';
    await queuedHealth(binary, directory, saved.token, saved.vaultId, large,
      observer, process.env.NS_TEST_INDEX_CHROMIUM
        ? { ...bloodCapabilities, webAdministration: { enabled: true } } : bloodCapabilities, true);
    assert(!existsSync(join(directory, '.sync-owner')));
    console.log('observer ownership lease released');
    return;
  }
  if (!!process.env.NS_TEST_INDEX_CHROMIUM) {
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(join(directory, '.sync-owner')));
    stage = process.env.NS_TEST_FRONTEND_GET ? 'guarded browser frontend GETs' : 'guarded browser main document';
    await queuedHealth(binary, directory, saved.token, saved.vaultId, large,
      process.env.NS_TEST_EGRESS_GUARD!,
      { ...bloodCapabilities, webAdministration: { enabled: true } }, false, head, ownerPassword);
    assert(!existsSync(join(directory, '.sync-owner')));
    return;
  }
  stage = 'legacy explicit Range';
  await emptyRanges(legacy.url, saved.token, saved.vaultId, control, false);
  await emptyRanges(legacy.url, saved.token, saved.vaultId, large, false);
  await emptyRanges(legacy.url, saved.token, saved.vaultId, boundaries.at(-1)!, false);
  stage = 'legacy range controls';
  await rangeControls(legacy.url, saved.token, saved.vaultId, control);
  stage = 'legacy large';
  await compare(legacy.url, saved.token, saved.vaultId, large, false);
  stage = 'legacy control';
  await compare(legacy.url, saved.token, saved.vaultId, control, false);
  for (const object of boundaries) {
    stage = `legacy boundary ${object.frame.length}`;
    await compare(legacy.url, saved.token, saved.vaultId, object, false);
  }
  await legacy.stop(); legacy = undefined;
  assert(!existsSync(join(directory, '.sync-owner')));
  stage = 'Blood startup';
  preview = await startPreview();
  await healthy(preview.url);
  const blood = new HttpRemote({ ...saved, baseUrl: preview.url, fetch, retries: 0 });
  assert.deepEqual(await blood.capabilities(), bloodCapabilities);
  stage = 'Blood explicit Range';
  await emptyRanges(preview.url, saved.token, saved.vaultId, control, true);
  await emptyRanges(preview.url, saved.token, saved.vaultId, large, true);
  await emptyRanges(preview.url, saved.token, saved.vaultId, boundaries.at(-1)!, true);
  stage = 'Blood range controls';
  await rangeControls(preview.url, saved.token, saved.vaultId, control);
  stage = 'Blood large';
  await compare(preview.url, saved.token, saved.vaultId, large, false);
  stage = 'Blood control';
  await compare(preview.url, saved.token, saved.vaultId, control, false);
  for (const object of boundaries) {
    stage = `Blood boundary ${object.frame.length}`;
    await compare(preview.url, saved.token, saved.vaultId, object, object.frame.length > 67_108_864);
  }
  await preview.stop(); preview = undefined;
  assert(!existsSync(join(directory, '.sync-owner')));
  if (!cliServerRun && process.env.NS_TEST_EGRESS_GUARD) {
    stage = 'synchronized queued file + health/capabilities/head/session';
    await queuedHealth(binary, directory, saved.token, saved.vaultId, large,
      process.env.NS_TEST_EGRESS_GUARD,
      { ...bloodCapabilities, webAdministration: { enabled: true } }, false, head, ownerPassword);
    assert(!existsSync(join(directory, '.sync-owner')));
    stage = 'controlled queued file with browser disabled';
    await queuedHealth(binary, directory, saved.token, saved.vaultId, large,
      process.env.NS_TEST_EGRESS_GUARD, bloodCapabilities);
    assert(!existsSync(join(directory, '.sync-owner')));
  }
  stage = 'offline benign missing/corrupt fixture';
  const release = acquireServerStorage(directory);
  try {
    unlinkSync(objectPath(boundaries[1]!));
    const file = openSync(objectPath(large), 'r+');
    try { assert.equal(writeSync(file, new Uint8Array([1]), 0, 1, large.frame.length - 1), 1); }
    finally { closeSync(file); }
  } finally { release(); }

  stage = 'legacy unavailable-object invalid ranges';
  legacy = await runServer({ directory, host: '127.0.0.1', port: 7337, scanIntervalMs: 2_147_483_647 });
  await invalidRanges(legacy.url, saved.token, saved.vaultId, boundaries[1]!, false);
  await invalidRanges(legacy.url, saved.token, saved.vaultId, large, false);
  await legacy.stop(); legacy = undefined;
  assert(!existsSync(join(directory, '.sync-owner')));

  preview = await startPreview(true);
  stage = 'Blood missing';
  await compare(preview.url, saved.token, saved.vaultId, boundaries[1]!, true);
  stage = 'Blood corrupt';
  await compare(preview.url, saved.token, saved.vaultId, large, true);
  await healthy(preview.url);
  await preview.stop(); preview = undefined;
  assert(!existsSync(join(directory, '.sync-owner')));
  console.log('healthy legacy/Blood handoff; ordinary legacy uploads; ' +
    'Blood SIGTERM exit 0; ownership released');
} catch {
  // Do not print exception payloads that could contain disposable credentials.
  console.error(`large-read fixture failed at ${stage}; details intentionally suppressed`);
  process.exitCode = 1;
} finally {
  try { await legacy?.stop(); } finally {
    try { await preview?.stop(); } finally {
      rmSync(scratch, { recursive: true, force: true });
      assert(!existsSync(scratch));
      console.log(uploadObserver ? 'UPLOAD_SCRATCH_REMOVED_RUNTIMES_REAPED' :
        'owned scratch removed; fixture runtimes stopped/reaped');
    }
  }
}
}
await main();
