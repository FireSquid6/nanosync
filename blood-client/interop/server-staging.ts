import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runServer } from '../../packages/cli/src/server.ts';
import { acquireServerStorage } from '../../packages/cli/src/server-ownership.ts';
import { provisionSecret } from '../../packages/cli/src/security.ts';
import { LocalFilesystem } from '../../packages/server-object-storage/src/index.ts';

const binary = process.argv[2];
assert(binary, 'usage: bun blood-client/interop/server-staging.ts BLOOD_SERVER_PREVIEW');
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-server-staging-'));
const content = Buffer.from('owned publication fixture');
const checksum = createHash('sha256').update(content).digest('hex');

async function health(url: string) {
  const response = await fetch(`${url}/v1/health`);
  assert.equal(response.status, 200);
  await response.arrayBuffer();
}

async function legacyStart(directory: string) {
  // The fixture runs in a fresh network namespace; the baseline rejects port 0.
  return runServer({ directory, host: '127.0.0.1', port: 7337, scanIntervalMs: 2_147_483_647 });
}

async function bloodStart(directory: string, refuse = false) {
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
    if (refuse) {
      assert.equal(await child.exited, 2);
      assert.equal(await output, '');
      assert.match(await errors, /refused/);
      return;
    }
    const url = await Promise.race([
      ready.promise,
      child.exited.then(async status => { throw new Error(`preview exited ${status}: ${await errors}`); }),
    ]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert(existsSync(join(directory, '.sync-owner')));
    await health(url);
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0, await errors);
    assert.equal(await output, `${url}\n`);
    assert.equal(await errors, '');
  } finally {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    await errors;
  }
  assert(!existsSync(join(directory, '.sync-owner')));
}

try {
  for (const kind of ['regular', 'publication-link'] as const) {
    const directory = join(scratch, kind);
    mkdirSync(directory, { mode: 0o700 });
    provisionSecret(join(directory, 'pepper.hex'));
    const initial = await legacyStart(directory);
    try {
      assert(existsSync(join(directory, '.sync-owner')));
      await health(initial.url);
    } finally { await initial.stop(); }
    assert(!existsSync(join(directory, '.sync-owner')));

    const published = join(directory, 'objects', 'chunks', 'published');
    const release = acquireServerStorage(directory);
    try {
      const storage = new LocalFilesystem(join(directory, 'objects'));
      const stream = new ReadableStream<Uint8Array>({
        start(controller) { controller.enqueue(content); controller.close(); },
      });
      assert.equal((await storage.putIfAbsent('chunks/published', stream, checksum)).status, 'stored');
    } finally { release(); }
    await bloodStart(directory);
    const before = lstatSync(published);
    const staging = join(directory, 'objects', '.nanosync-tmp');
    const stage = join(staging, '12345678-1234-4234-9234-123456789abc');
    // Same stopped-publication residue shape as the existing restart unit fixture, not a crash injection.
    if (kind === 'publication-link') linkSync(published, stage);
    else writeFileSync(stage, 'owned abandoned legacy staging', { mode: 0o600, flag: 'wx' });
    const stagedBytes = readFileSync(stage);
    const staged = lstatSync(stage);
    assert(staged.isFile());
    assert.equal(staged.uid, process.getuid!());
    assert.equal(staged.mode & 0o7777, 0o600);
    assert.equal(staged.nlink, kind === 'publication-link' ? 2 : 1);
    assert.equal(lstatSync(staging).mode & 0o7777, 0o700);

    await bloodStart(directory, true);
    assert.deepEqual(lstatSync(stage), staged);
    assert.deepEqual(readFileSync(stage), stagedBytes);
    assert.equal(lstatSync(published).nlink, kind === 'publication-link' ? 2 : 1);
    assert.deepEqual(readFileSync(published), content);
    assert.equal(lstatSync(published).ino, before.ino);
    assert.equal(lstatSync(published).dev, before.dev);
    assert(!existsSync(join(directory, '.sync-owner')));

    const recovered = await legacyStart(directory);
    try {
      assert(existsSync(join(directory, '.sync-owner')));
      await health(recovered.url);
      assert.deepEqual(readdirSync(staging), []);
      const after = lstatSync(published);
      assert.equal(after.ino, before.ino);
      assert.equal(after.dev, before.dev);
      assert.equal(after.nlink, 1);
      assert.equal(after.mode & 0o7777, 0o600);
      assert.deepEqual(readFileSync(published), content);
    } finally { await recovered.stop(); }
    assert(!existsSync(join(directory, '.sync-owner')));
    await bloodStart(directory);
    console.log(`${kind}: clean Blood ready; staged Blood refused/preserved;`,
      'legacy reclaimed/healthy; inode retained; Blood healthy after recovery; owners released');
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
  assert(!existsSync(scratch));
  console.log('owned state removed; all awaited runtimes stopped');
}
