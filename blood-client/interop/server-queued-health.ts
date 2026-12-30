import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import type { Readable, Writable } from 'node:stream';
import type { EncryptedObject } from '../../packages/sync-core/src/index.ts';

// Only called by the disposable large-read fixture with its own generated credentials/object.
export async function queuedHealth(
  binary: string, root: string, token: string, vault: string, object: EncryptedObject, guard: string,
) {
  const child = spawn(binary, ['--disposable-existing', root, '--port', '0'], {
    env: { ...process.env, LD_PRELOAD: guard }, stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'],
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
  const ready = Promise.withResolvers<string>();
  let stdout = '', stderr = '';
  child.stdout!.on('data', bytes => {
    stdout += bytes.toString();
    if (stdout.endsWith('\n')) ready.resolve(stdout.trim());
  });
  child.stderr!.on('data', bytes => { stderr += bytes.toString(); });
  const barrier = Promise.withResolvers<void>();
  (child.stdio[3] as Readable).once('data', bytes => {
    assert.equal(bytes.toString(), 'H');
    barrier.resolve();
  });
  const earlyExit = exited.then(() => { throw Error('queued fixture exited before barrier'); });
  let peer: ReturnType<typeof connect> | undefined;
  try {
    const url = await Promise.race([ready.promise, earlyExit]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    const address = new URL(url);
    const body = Promise.withResolvers<Buffer>();
    const parts: Buffer[] = [];
    let fileDone = false;
    peer = connect({ host: '127.0.0.1', port: Number(address.port) });
    peer.on('error', body.reject);
    peer.on('data', bytes => { assert(Buffer.isBuffer(bytes)); parts.push(bytes); });
    peer.once('end', () => { fileDone = true; body.resolve(Buffer.concat(parts)); });
    peer.once('connect', () => {
      peer!.write(`GET /v1/objects/manifest/${object.reference.objectId} HTTP/1.1\r\n` +
        `Host: localhost\r\nAuthorization: Bearer ${token}\r\nX-Nanosync-Vault-Id: ${vault}\r\n\r\n`);
    });

    await Promise.race([barrier.promise, earlyExit]);
    const health = await fetch(new URL('/v1/health', url));
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { protocolVersion: 1, status: 'ok' });
    assert(!fileDone, 'file must remain pending until explicit readiness release');

    (child.stdio[4] as Writable).write('R');
    const bytes = await Promise.race([body.promise, earlyExit]);

    const split = bytes.indexOf('\r\n\r\n');
    assert(split > 0);
    const header = bytes.subarray(0, split).toString();
    assert(header.startsWith('HTTP/1.1 200 Response\r\n'));
    assert(header.includes(`Content-Length: ${object.frame.length}\r\n`));
    assert.deepEqual(bytes.subarray(split + 4), Buffer.from(object.frame));

    // Complete a normal barrier before SIGTERM; no signal/readiness race.
    const normal = await fetch(new URL('/v1/capabilities', url));
    assert.equal(normal.status, 200);
    await normal.arrayBuffer();
    child.kill('SIGTERM');
    assert.equal(await exited, 0);
    assert.equal(stdout, `${url}\n`);
    assert.equal(stderr, '');
    console.log('guarded real loopback: file header sent -> Blood health 200 while file pending -> ' +
      'readiness released -> exact normal 9 MiB file/EOF -> SIGTERM 0');
  } finally {
    peer?.destroy();
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited;
    child.stdio[3]?.destroy();
    child.stdio[4]?.destroy();
  }
}
