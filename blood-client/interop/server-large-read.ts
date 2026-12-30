import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { provisionSecret } from '../../packages/cli/src/security.ts';
import { parseCiphertextChecksum } from '../../packages/protocol/src/index.ts';
import {
  HttpRemote, encryptChunk, encryptRandomized, type EncryptedObject,
} from '../../packages/sync-core/src/index.ts';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2], 'usage: bun blood-client/interop/server-large-read.ts BLOOD_SERVER_PREVIEW');
const binary = resolve(process.argv[2]!);
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-server-large-read-'));
const directory = join(scratch, 'server');
let legacy: Awaited<ReturnType<typeof runServer>> | undefined;
let preview: Awaited<ReturnType<typeof startPreview>> | undefined;
let stage = 'setup';

async function startPreview() {
  const child = Bun.spawn([binary, '--disposable-existing', directory, '--port', '0'], {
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
      child.exited.then(() => { throw Error('preview exited before readiness'); }),
    ]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    return { url, async stop() {
      child.kill('SIGTERM');
      const status = await child.exited;
      const stdout = await output;
      const stderr = await errors;
      assert.equal(status, 0);
      assert(stdout === url + '\n', 'unexpected preview stdout (not printed)');
      assert(stderr === '', 'unexpected preview stderr (not printed)');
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

async function compare(
  url: string, token: string, vault: string, object: EncryptedObject, unavailable: boolean,
) {
  const path = `/v1/objects/${object.reference.objectType}/${object.reference.objectId}`;
  for (const range of [undefined, 'bytes=80-95']) {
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
      const expected = range ? object.frame.subarray(80, 96) : object.frame;
      assert.equal(bytes.length, expected.length);
      assert(bytes.every((byte, index) => byte === expected[index]), 'response bytes differ');
      const expectedRange = range ? `bytes 80-95/${object.frame.length}` : null;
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
}

try {
  mkdirSync(directory, { mode: 0o700 });
  provisionSecret(join(directory, 'pepper.hex'));
  // Run only in a fresh network namespace; legacy config rejects port 0.
  legacy = await runServer({ directory, host: '127.0.0.1', port: 7337, scanIntervalMs: 2_147_483_647 });
  await healthy(legacy.url);
  const client = join(scratch, 'client');
  stage = 'bootstrap';
  await bootstrapWorkflow(client, legacy.url, join(directory, 'bootstrap.hex'),
    'disposable large-read fixture password', async () => {});
  stage = 'encrypt/upload';
  const saved = credentials(client);
  const master = Buffer.from(saved.masterKey, 'hex');
  // Same opaque-frame provenance as server-admin.ts: valid framing/checksum, not decryption.
  const seed = await encryptRandomized('manifest', new Uint8Array([7]), master, saved.vaultId);
  const frame = new Uint8Array(9 * 1024 * 1024 + 108);
  frame.set(seed.frame);
  new DataView(frame.buffer).setBigUint64(64, BigInt(frame.length - 108));
  new DataView(frame.buffer).setBigUint64(72, BigInt(frame.length - 108));
  const large = { frame, reference: { ...seed.reference, ciphertextLength: frame.length,
    ciphertextChecksum: parseCiphertextChecksum(createHash('sha256').update(frame).digest('hex')) } };
  const control = await encryptChunk(new Uint8Array([1, 2, 3]), master, saved.vaultId);
  master.fill(0);

  const remote = new HttpRemote({ ...saved, fetch, retries: 0 });
  const caps = await remote.capabilities();
  assert.equal(caps.limits.maximumObjectCiphertextBytes, 68_719_476_736);
  assert.equal(large.frame.length, 9_437_292);
  const upload = await fetch(new URL(`/v1/objects/manifest/${large.reference.objectId}`, legacy.url), {
    method: 'PUT', headers: {
      authorization: `Bearer ${saved.token}`, 'x-nanosync-vault-id': saved.vaultId,
      'content-length': String(frame.length), 'x-nanosync-protocol-version': '1',
      'x-nanosync-object-format-version': '1',
      'x-nanosync-ciphertext-sha256': large.reference.ciphertextChecksum,
      'idempotency-key': 'large-read-opaque',
    }, body: frame,
  });
  assert.equal(upload.status, 201);
  assert.deepEqual(await upload.json(), { protocolVersion: 1, status: 'stored' });
  assert.equal(await remote.upload(control, saved.vaultId, 'large-read-control'), 'stored');
  for (const object of [large, control]) {
    const { objectType, objectId } = object.reference;
    const path = join(directory, 'objects', 'objects', 'v1', objectType, objectId.slice(0, 2), objectId);
    const stats = lstatSync(path);
    assert(stats.isFile() && stats.uid === process.geteuid!());
    assert.equal(stats.mode & 0o7777, 0o600);
    assert.equal(stats.nlink, 1);
    assert.equal(stats.size, object.frame.length);
  }
  stage = 'legacy large';
  await compare(legacy.url, saved.token, saved.vaultId, large, false);
  stage = 'legacy control';
  await compare(legacy.url, saved.token, saved.vaultId, control, false);
  await legacy.stop(); legacy = undefined;
  assert(!existsSync(join(directory, '.sync-owner')));
  stage = 'Blood startup';
  preview = await startPreview();
  await healthy(preview.url);
  const blood = new HttpRemote({ ...saved, baseUrl: preview.url, fetch, retries: 0 });
  assert.deepEqual(await blood.capabilities(), {
    ...caps, limits: { ...caps.limits, maximumObjectCiphertextBytes: 8_388_608 },
  });
  stage = 'Blood large';
  await compare(preview.url, saved.token, saved.vaultId, large, true);
  stage = 'Blood control';
  await compare(preview.url, saved.token, saved.vaultId, control, false);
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
      console.log('owned scratch removed; fixture runtimes stopped/reaped');
    }
  }
}
