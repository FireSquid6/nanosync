import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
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
  observer: string, cliEnvironment?: Record<string, string>,
) {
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
    const header = Buffer.from(`PUT ${path} HTTP/1.1\r\n` +
      `Host: ${new URL(url).host}\r\nAuthorization: Bearer ${token}\r\n` +
      `X-Nanosync-Vault-Id: ${vault}\r\nContent-Length: ${frame.length}\r\n` +
      'X-Nanosync-Protocol-Version: 1\r\nX-Nanosync-Object-Format-Version: 1\r\n' +
      `X-Nanosync-Ciphertext-Sha256: ${object.reference.ciphertextChecksum}\r\n` +
      'Idempotency-Key: authorized-upload-ingress-single-chunk\r\nConnection: close\r\n\r\n');
    const prefix = 65536;
    let sent = prefix;
    const upload = peer(url, 4096);
    peers.push(upload);
    const premature = upload.done.then(() => { throw Error('upload completed before release'); });
    await Promise.race([upload.ready, premature, earlyExit]);
    upload.socket.write(Buffer.concat([header, frame.subarray(0, prefix)]));
    await Promise.race([readCount(header.length + prefix), premature]);
    assert.equal(sent, prefix);
    assert.equal(upload.bytes, 0);
    assert(!upload.ended && !upload.socket.destroyed);
    console.log('UPLOAD_NATIVE_HEADER_AND_65536_BODY_BYTES_RECEIVED');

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

    const getHeader = Buffer.from(`GET ${path} HTTP/1.1\r\n` +
      `Host: ${new URL(url).host}\r\nAuthorization: Bearer ${token}\r\n` +
      `X-Nanosync-Vault-Id: ${vault}\r\nConnection: close\r\n\r\n`);
    const readback = peer(url, frame.length + 8192);
    peers.push(readback);
    await Promise.race([readback.ready, readback.done, earlyExit]);
    readback.socket.write(getHeader);
    const downloaded = response(await Promise.race([readback.done, earlyExit]), 200);
    assert.equal(downloaded.headers.get('x-nanosync-ciphertext-sha256'),
      object.reference.ciphertextChecksum);
    assert(downloaded.body.equals(frame), 'stored readback differs');
    await readCount(header.length + frame.length + healthHeader.length + getHeader.length);
    console.log('AUTHORIZED_READBACK_EXACT_CIPHERTEXT_200_EOF');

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
