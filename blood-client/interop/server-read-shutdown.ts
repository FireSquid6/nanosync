import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import type { EncryptedObject } from '../../packages/sync-core/src/index.ts';

export async function readShutdown(
  binary: string, root: string, token: string, vault: string, object: EncryptedObject, guard: string,
  cliEnvironment?: Record<string, string>,
) {
  function catalog() {
    const database = new Database(join(root, 'metadata.sqlite'), { readonly: true });
    try {
      return database.query('SELECT object_id,integrity_status,integrity_checked_at_ms ' +
        'FROM object_catalog ORDER BY object_id').all();
    } finally { database.close(); }
  }
  const args = cliEnvironment
    ? ['server', 'run', '--server-dir', root, '--non-interactive', '--host', '127.0.0.1', '--port', '7340']
    : ['--disposable-existing', root, '--port', '0'];
  const child = spawn(binary, args, {
    env: { ...(cliEnvironment ?? process.env), LD_PRELOAD: guard },
    stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'],
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  const earlyExit = exited.then(() => { throw Error('shutdown fixture exited before barrier'); });
  const ready = Promise.withResolvers<string>();
  const held = Promise.withResolvers<void>();
  const handled = Promise.withResolvers<void>();

  let stdout = '', stderr = '', events = '';
  child.stdout!.on('data', bytes => {
    stdout += bytes.toString();
    if (cliEnvironment) {
      if (stdout.includes('Server listening at http://127.0.0.1:7340/\n'))
        ready.resolve('http://127.0.0.1:7340');
    } else if (stdout.endsWith('\n')) ready.resolve(stdout.trim());
  });
  child.stderr!.on('data', bytes => { stderr += bytes.toString(); });
  (child.stdio[3] as Readable).on('data', bytes => {
    events += bytes.toString();
    assert(events === 'H' || events === 'HS');
    if (events.includes('H')) held.resolve();
    if (events === 'HS') handled.resolve();
  });
  let peer: ReturnType<typeof connect> | undefined;
  let stage = 'readiness';
  try {
    const url = await Promise.race([ready.promise, earlyExit]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    stage = 'capabilities';
    const capability = await fetch(new URL('/v1/capabilities', url));
    assert.equal(capability.status, 200);
    await capability.arrayBuffer();
    const before = catalog(); // Initial ordinary maintenance has completed.
    (child.stdio[4] as Writable).write('A');

    const address = new URL(url);
    const chunks: Buffer[] = [];
    const ended = new Promise<void>((resolve, reject) => {
      peer = connect({ host: address.hostname, port: Number(address.port) });
      peer.on('connect', () => peer!.write(
        `GET /v1/objects/manifest/${object.reference.objectId} HTTP/1.1\r\n` +
        `Host: localhost\r\nAuthorization: Bearer ${token}\r\n` +
        `X-Nanosync-Vault-Id: ${vault}\r\nConnection: close\r\n\r\n`));
      peer.on('data', bytes => chunks.push(Buffer.from(bytes)));
      peer.once('error', reject);
      peer.once('end', resolve);
    });

    stage = 'held barrier';
    await Promise.race([held.promise, earlyExit]);
    assert.equal(Buffer.concat(chunks).length, 0);

    stage = 'handled barrier';
    assert(child.kill('SIGTERM'));
    await Promise.race([handled.promise, earlyExit]);
    assert.equal(events, 'HS');
    assert.equal(Buffer.concat(chunks).length, 0);
    (child.stdio[4] as Writable).write('R');

    stage = 'exit';
    const [status] = await Promise.all([exited, ended]);
    assert.equal(status, 0);

    stage = 'streams';
    const expected = cliEnvironment
      ? `Starting server…\nServer listening at ${url}/\nServer stopped.\nStopped: true\n` : url + '\n';
    assert(stdout === expected && stderr === '', 'unexpected server streams (suppressed)');
    assert.equal(Buffer.concat(chunks).length, 0, 'no headers or body on cancellation');

    stage = 'catalog';
    assert(JSON.stringify(catalog()) === JSON.stringify(before),
      'catalog integrity state changed (suppressed)');

    stage = 'listener';
    await new Promise<void>((resolve, reject) => {
      const probe = connect({ host: address.hostname, port: Number(address.port) });
      probe.once('connect', () => { probe.destroy(); reject(Error('listener still reachable')); });
      probe.once('error', error => {
        if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') resolve();
        else reject(Error('unexpected listener probe error'));
      });
    });
    console.log('real held preverification: SIGTERM handler returned; exit 0; ' +
      'zero wire bytes; no integrity mark; listener released');
  } catch (error) {
    console.error(`held-read fixture failed at ${stage}; details suppressed`);
    throw error;
  } finally {
    peer?.destroy();
    if (child.exitCode === null) child.kill('SIGKILL');
    await exited;
    for (const stream of child.stdio) stream?.destroy();
  }
}
