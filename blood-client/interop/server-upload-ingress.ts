import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import type { EncryptedObject } from '../../packages/sync-core/src/index.ts';

function peer(url: string, limit: number) {
  const address = new URL(url);
  const socket = connect({ host: address.hostname, port: Number(address.port) });
  const chunks: Buffer[] = [];
  let bytes = 0;
  let ended = false;
  const done = new Promise<Buffer>((resolve, reject) => {
    socket.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > limit) reject(Error('response exceeds fixture bound'));
      else chunks.push(Buffer.from(chunk));
    });
    socket.once('error', reject);
    socket.once('end', () => { ended = true; resolve(Buffer.concat(chunks)); });
    socket.once('close', () => { if (!ended) reject(Error('peer closed before EOF')); });
  });
  const ready = new Promise<void>(resolve => socket.once('connect', resolve));
  return { socket, done, ready, get bytes() { return bytes; }, get ended() { return ended; } };
}

function response(wire: Buffer, status: number) {
  const boundary = wire.indexOf('\r\n\r\n');
  assert(boundary > 0);
  const lines = wire.subarray(0, boundary).toString().split('\r\n');
  assert.equal(lines.shift(), `HTTP/1.1 ${status} Response`);
  const headers = new Map(lines.map(line => {
    const colon = line.indexOf(':');
    assert(colon > 0);
    return [line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()];
  }));
  const body = wire.subarray(boundary + 4);
  assert.equal(headers.get('transfer-encoding'), undefined);
  assert.equal(headers.get('connection'), 'close');
  assert.equal(Number(headers.get('content-length')), body.length);
  return { headers, body };
}

export async function uploadIngress(
  binary: string, root: string, token: string, vault: string, object: EncryptedObject,
  observer: string, cliEnvironment?: Record<string, string>, earlyEof = false,
  secondObject?: EncryptedObject,
) {
  assert(!(earlyEof && secondObject));
  const args = cliEnvironment
    ? ['server', 'run', '--server-dir', root, '--non-interactive',
      '--host', '127.0.0.1', '--port', '7341']
    : ['--disposable-existing', root, '--port', '0'];
  const child = spawn(binary, args, {
    cwd: cliEnvironment ? join(root, '..', 'outside checkout') : undefined,
    env: { ...(cliEnvironment ?? process.env), LD_PRELOAD: observer, NS_TEST_RECV_FD: '3' },
    stdio: ['ignore', 'pipe', 'pipe', 'pipe'],
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  const earlyExit = exited.then(() => { throw Error('server exited before fixture completion'); });
  const ready = Promise.withResolvers<string>();
  let stdout = '', stderr = '';
  child.stdout!.on('data', bytes => {
    stdout += bytes.toString();
    if (cliEnvironment) {
      if (stdout.includes('Server listening at http://127.0.0.1:7341/\n'))
        ready.resolve('http://127.0.0.1:7341');
    } else if (stdout.endsWith('\n')) ready.resolve(stdout.trim());
  });
  child.stderr!.on('data', bytes => { stderr += bytes.toString(); });

  // The unchanged observer has no fd identity: no other request may precede the upload.
  let received = 0;
  let pending = Buffer.alloc(0);
  let observerError = false;
  let changed = Promise.withResolvers<void>();
  (child.stdio[3] as Readable).on('data', bytes => {
    pending = Buffer.concat([pending, bytes]);
    while (pending.length >= 8) {
      const count = pending.readBigUInt64LE(); // Checked Linux x86_64 native uint64_t ABI.
      observerError ||= count === 0n || count > 16384n;
      received += Number(count);
      pending = pending.subarray(8);
    }
    observerError ||= received > 9 * 1024 * 1024;
    changed.resolve();
    changed = Promise.withResolvers<void>();
  });
  async function readCount(expected: number) {
    while (received < expected && !observerError)
      await Promise.race([changed.promise, earlyExit]);
    assert(!observerError, 'invalid or out-of-bound native receive count');
    assert.equal(received, expected, 'native receive accounting differs');
    assert.equal(pending.length, 0, 'partial native count event');
  }

  const peers: ReturnType<typeof peer>[] = [];
  try {
    const url = await Promise.race([ready.promise, earlyExit]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.equal(received, 0);
    const frame = Buffer.from(object.frame);
    assert.equal(frame.length, object.reference.ciphertextLength);
    assert(frame.length > 1024 * 1024 && frame.length <= 8_388_608);
    const path = `/v1/objects/${object.reference.objectType}/${object.reference.objectId}`;
    function uploadHeader(source: EncryptedObject, key: string) {
      const reference = source.reference;
      return Buffer.from(`PUT /v1/objects/${reference.objectType}/${reference.objectId} HTTP/1.1\r\n` +
        `Host: ${new URL(url).host}\r\nAuthorization: Bearer ${token}\r\n` +
        `X-Nanosync-Vault-Id: ${vault}\r\nContent-Length: ${source.frame.length}\r\n` +
        'X-Nanosync-Protocol-Version: 1\r\nX-Nanosync-Object-Format-Version: 1\r\n' +
        `X-Nanosync-Ciphertext-Sha256: ${reference.ciphertextChecksum}\r\n` +
        `Idempotency-Key: ${key}\r\nConnection: close\r\n\r\n`);
    }
    const header = uploadHeader(object, 'authorized-upload-ingress-single-chunk');
    const prefix = 65536;
    let sent = prefix;
    const upload = peer(url, 4096);
    peers.push(upload);
    const released = Promise.withResolvers<void>();
    const premature = upload.done.then(() => {
      throw Error('upload completed before release');
    });
    // Detach the pre-release sentinel after deliberate EOF; the real result is checked below.
    const beforeRelease = Promise.race([premature, released.promise]);
    await Promise.race([upload.ready, beforeRelease, earlyExit]);
    upload.socket.write(Buffer.concat([header, frame.subarray(0, prefix)]));
    await Promise.race([readCount(header.length + prefix), beforeRelease]);
    assert.equal(sent, prefix);
    assert.equal(upload.bytes, 0);
    assert(!upload.ended && !upload.socket.destroyed);
    console.log('UPLOAD_NATIVE_HEADER_AND_65536_BODY_BYTES_RECEIVED');

    const getHeader = Buffer.from(`GET ${path} HTTP/1.1\r\n` +
      `Host: ${new URL(url).host}\r\nAuthorization: Bearer ${token}\r\n` +
      `X-Nanosync-Vault-Id: ${vault}\r\nConnection: close\r\n\r\n`);
    let expectedReceived: number;
    if (secondObject) {
      const secondFrame = Buffer.from(secondObject.frame);
      assert.equal(secondFrame.length, secondObject.reference.ciphertextLength);
      assert(secondFrame.length > prefix && secondFrame.length <= 8_388_608);
      assert.notEqual(secondObject.reference.objectId, object.reference.objectId);
      assert(!secondFrame.equals(frame));
      const secondHeader = uploadHeader(secondObject, 'authorized-upload-ingress-second-chunk');
      const second = peer(url, 4096);
      peers.push(second);
      const secondPremature = second.done.then(() => {
        throw Error('second upload completed before remainder');
      });
      await Promise.race([second.ready, secondPremature, premature, earlyExit]);
      second.socket.write(Buffer.concat([secondHeader, secondFrame.subarray(0, prefix)]));
      await Promise.race([
        readCount(header.length + prefix + secondHeader.length + prefix),
        secondPremature, premature,
      ]);
      assert.equal(sent, prefix);
      assert.equal(upload.bytes, 0);
      assert(!upload.ended && !upload.socket.destroyed);
      assert.equal(second.bytes, 0);
      assert(!second.ended && !second.socket.destroyed);
      console.log('DUAL_UPLOAD_BOTH_NATIVE_HEADERS_AND_65536_PREFIXES_RECEIVED');

      second.socket.write(secondFrame.subarray(prefix));
      const secondStored = response(await Promise.race([second.done, premature, earlyExit]), 201);
      assert.equal(secondStored.body.toString(), '{"protocolVersion":1,"status":"stored"}');
      await Promise.race([
        readCount(header.length + prefix + secondHeader.length + secondFrame.length), premature,
      ]);
      assert.equal(sent, prefix);
      assert.equal(upload.bytes, 0);
      assert(!upload.ended && !upload.socket.destroyed);
      console.log('DUAL_UPLOAD_B_EXACT_201_EOF_A_PARTIAL_NO_RESPONSE');

      released.resolve();
      upload.socket.write(frame.subarray(prefix));
      sent = frame.length;
      const firstStored = response(await Promise.race([upload.done, earlyExit]), 201);
      assert.equal(firstStored.body.toString(), '{"protocolVersion":1,"status":"stored"}');
      expectedReceived = header.length + sent + secondHeader.length + secondFrame.length;
      await readCount(expectedReceived);
      console.log('DUAL_UPLOAD_A_REMAINDER_NATIVE_RECEIVED_EXACT_201_EOF');
    } else if (earlyEof) {
      released.resolve();
      upload.socket.end();
      const refused = response(await Promise.race([upload.done, earlyExit]), 400);
      assert.equal(refused.body.toString(),
        '{"protocolVersion":1,"code":"MALFORMED_REQUEST","message":"Request failed"}');
      await readCount(header.length + prefix);
      console.log('UPLOAD_WRITE_HALF_CLOSED_EXACT_400_MALFORMED_REQUEST_EOF');

      const absent = peer(url, 4096);
      peers.push(absent);
      await Promise.race([absent.ready, absent.done, earlyExit]);
      absent.socket.write(getHeader);
      const missing = response(await Promise.race([absent.done, earlyExit]), 404);
      assert.equal(missing.body.toString(),
        '{"protocolVersion":1,"code":"NOT_FOUND","message":"Request failed"}');
      await readCount(header.length + prefix + getHeader.length);

      // Only public selected counts; never read credentials, receipts or schema contents.
      const database = new Database(join(root, 'metadata.sqlite'), { readonly: true });
      try {
        const catalog = database.query('SELECT count(*) AS count FROM object_catalog ' +
          'WHERE vault_id=? AND object_id=?').get(vault, object.reference.objectId);
        const consumed = database.query('SELECT count(*) AS count FROM idempotency_records ' +
          'WHERE operation=? AND idempotency_key=?').get(`put-object-v1.${vault}`,
          'authorized-upload-ingress-single-chunk');
        assert.deepEqual(catalog, { count: 0 });
        assert.deepEqual(consumed, { count: 0 });
      } finally { database.close(); }
      const id = object.reference.objectId;
      assert(!existsSync(join(root, 'objects', 'v1', vault,
        object.reference.objectType, id.slice(0, 2), id)));
      assert.deepEqual(readdirSync(join(root, 'objects', '.nanosync-tmp')), []);
      console.log('BEFORE_RETRY_AUTHORIZED_404_NO_CATALOG_PUBLICATION_STAGE_OR_KEY_RESULT');

      const retry = peer(url, 4096);
      peers.push(retry);
      await Promise.race([retry.ready, retry.done, earlyExit]);
      retry.socket.end(Buffer.concat([header, frame]));
      const stored = response(await Promise.race([retry.done, earlyExit]), 201);
      assert.equal(stored.body.toString(), '{"protocolVersion":1,"status":"stored"}');
      expectedReceived = header.length + prefix + getHeader.length + header.length + frame.length;
      await readCount(expectedReceived);
      console.log('INDEPENDENT_SAME_KEY_ORIGINAL_FRAME_EXACT_201_STORED');
    } else {
      const healthHeader = Buffer.from(`GET /v1/health HTTP/1.1\r\n` +
        `Host: ${new URL(url).host}\r\nConnection: close\r\n\r\n`);
      const health = peer(url, 4096);
      peers.push(health);
      await Promise.race([health.ready, health.done, premature, earlyExit]);
      health.socket.write(healthHeader);
      const healthReply = await Promise.race([health.done, premature, earlyExit]);
      const healthResponse = response(healthReply, 200);
      assert.equal(healthResponse.body.toString(), '{"protocolVersion":1,"status":"ok"}');
      await Promise.race([readCount(header.length + prefix + healthHeader.length), premature]);
      assert.equal(sent, prefix);
      assert.equal(upload.bytes, 0);
      assert(!upload.ended && !upload.socket.destroyed);
      console.log('HEALTH_EXACT_200_EOF_WHILE_UPLOAD_PARTIAL_NO_RESPONSE');

      upload.socket.write(frame.subarray(prefix));
      sent = frame.length;
      const storedReply = await Promise.race([upload.done, earlyExit]);
      const stored = response(storedReply, 201);
      assert.equal(stored.body.toString(), '{"protocolVersion":1,"status":"stored"}');
      await readCount(header.length + sent + healthHeader.length);
      console.log('UPLOAD_REMAINDER_NATIVE_RECEIVED_EXACT_201_STORED');

      expectedReceived = header.length + frame.length + healthHeader.length;
    }

    for (const source of secondObject ? [object, secondObject] : [object]) {
      const snapshot = Buffer.from(source.frame);
      const reference = source.reference;
      const readHeader = Buffer.from(
        `GET /v1/objects/${reference.objectType}/${reference.objectId} HTTP/1.1\r\n` +
        `Host: ${new URL(url).host}\r\nAuthorization: Bearer ${token}\r\n` +
        `X-Nanosync-Vault-Id: ${vault}\r\nConnection: close\r\n\r\n`);
      const readback = peer(url, snapshot.length + 8192);
      peers.push(readback);
      await Promise.race([readback.ready, readback.done, earlyExit]);
      readback.socket.write(readHeader);
      const downloaded = response(await Promise.race([readback.done, earlyExit]), 200);
      assert.equal(downloaded.headers.get('x-nanosync-ciphertext-sha256'),
        reference.ciphertextChecksum);
      assert(downloaded.body.equals(snapshot), 'stored readback differs');
      expectedReceived += readHeader.length;
      await readCount(expectedReceived);
      console.log('AUTHORIZED_READBACK_EXACT_CIPHERTEXT_200_EOF');
    }

    assert(child.kill('SIGTERM'));
    assert.equal(await exited, 0);
    const expected = cliEnvironment
      ? `Starting server…\nServer listening at ${url}/\nServer stopped.\nStopped: true\n` : url + '\n';
    assert(stdout === expected && stderr === '', 'unexpected server streams (suppressed)');
    assert(!existsSync(join(root, '.sync-owner')));
    await new Promise<void>((resolve, reject) => {
      const address = new URL(url);
      const probe = connect({ host: address.hostname, port: Number(address.port) });
      probe.once('connect', () => { probe.destroy(); reject(Error('listener still reachable')); });
      probe.once('error', error => {
        if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') resolve();
        else reject(Error('unexpected listener probe failure'));
      });
    });
    console.log(cliEnvironment ? 'COPIED_CLI_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED'
      : 'PREVIEW_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED');
  } finally {
    for (const client of peers) client.socket.destroy();
    if (child.exitCode === null) child.kill('SIGKILL');
    await exited;
    for (const stream of child.stdio) stream?.destroy();
    console.log('UPLOAD_CHILD_REAPED_PEERS_OBSERVER_CLOSED');
  }
}
