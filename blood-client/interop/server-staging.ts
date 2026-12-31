import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, readlinkSync, rmSync, writeFileSync, type Stats,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runServer } from '../../packages/cli/src/server.ts';
import { acquireServerStorage } from '../../packages/cli/src/server-ownership.ts';
import { provisionSecret } from '../../packages/cli/src/security.ts';
import { LocalFilesystem } from '../../packages/server-object-storage/src/index.ts';

const binary = process.argv[2];
const writerBinary = process.argv[3];
assert(binary && writerBinary,
  'usage: bun blood-client/interop/server-staging.ts BLOOD_SERVER_PREVIEW STAGING_WRITER');
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-server-staging-'));
const content = Buffer.from('owned publication fixture');
const checksum = createHash('sha256').update(content).digest('hex');

function retained(path: string, before: Stats, bytes: Buffer) {
  const after = lstatSync(path);
  // Our own reads may update atime; identity, permissions and content must not change.
  for (const field of ['dev', 'ino', 'mode', 'nlink', 'uid', 'gid', 'size', 'mtimeMs', 'ctimeMs'] as const) {
    assert.equal(after[field], before[field], `${path}: ${field}`);
  }
  assert.deepEqual(readFileSync(path), bytes);
}

async function health(url: string) {
  const response = await fetch(`${url}/v1/health`);
  assert.equal(response.status, 200);
  await response.arrayBuffer();
}

async function legacyStart(directory: string) {
  // The fixture runs in a fresh network namespace; the baseline rejects port 0.
  return runServer({ directory, host: '127.0.0.1', port: 7337, scanIntervalMs: 2_147_483_647 });
}

async function bloodStart(directory: string, expectedStatus = 0, verify?: () => void) {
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
    if (expectedStatus !== 0) {
      assert.equal(await child.exited, expectedStatus);
      assert.equal(await output, '');
      assert.match(await errors, expectedStatus === 3 ? /ownership is already held/ : /refused/);
      return;
    }
    const url = await Promise.race([
      ready.promise,
      child.exited.then(async status => { throw new Error(`preview exited ${status}: ${await errors}`); }),
    ]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert(existsSync(join(directory, '.sync-owner')));
    await health(url);
    assert.deepEqual(readdirSync(join(directory, 'objects', '.nanosync-tmp')), []);
    verify?.();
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

async function offlineRefuses(directory: string) {
  const child = Bun.spawn([resolve(binary!), '--disposable-owner', directory], {
    stdin: new Response(JSON.stringify({ operation: 'storage', input: {} })),
    stdout: 'pipe', stderr: 'pipe',
  });
  const output = new Response(child.stdout).text();
  const errors = new Response(child.stderr).text();
  assert.equal(await child.exited, 2);
  assert.equal(await output, '');
  assert.match(await errors, /refused/);
  assert(!existsSync(join(directory, '.sync-owner')));
}

async function writerChild(command = [process.execPath, '-e',
  'console.log("ready"); await new Response(Bun.stdin).text();']) {
  const child = Bun.spawn(command, {
    stdin: 'pipe', stdout: 'pipe', stderr: 'pipe',
  });
  const errors = new Response(child.stderr).text();
  const ready = Promise.withResolvers<void>();
  const output = (async () => {
    let text = '';
    for await (const bytes of child.stdout) {
      text += new TextDecoder().decode(bytes);
      if (text === 'ready\n') ready.resolve();
      else if (text.includes('\n')) ready.reject(new Error('unexpected helper handshake'));
    }
    return text;
  })();
  try {
    await Promise.race([
      ready.promise,
      child.exited.then(() => { throw new Error('helper exited before readiness'); }),
    ]);
    assert.equal(readlinkSync(`/proc/${child.pid}/ns/pid`), readlinkSync('/proc/self/ns/pid'));
    return { child, errors, output };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    await errors;
    throw error;
  }
}

async function stopWriter(helper: Awaited<ReturnType<typeof writerChild>>) {
  helper.child.stdin.end();
  const [status, output, errors] = await Promise.all([
    helper.child.exited, helper.output, helper.errors,
  ]);
  assert.equal(status, 0);
  assert.equal(output, 'ready\n');
  assert.equal(errors, '');
}

function confirmedAbsent(pid: number) {
  assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
}

async function interruptedPublication() {
  const directory = join(scratch, 'interrupted-publication');
  mkdirSync(directory, { mode: 0o700 });
  provisionSecret(join(directory, 'pepper.hex'));
  const initial = await legacyStart(directory);
  try { await health(initial.url); } finally { await initial.stop(); }
  assert(!existsSync(join(directory, '.sync-owner')));
  await bloodStart(directory);

  const staging = join(directory, 'objects', '.nanosync-tmp');
  const published = join(directory, 'objects', 'chunks', 'interrupted');
  assert.deepEqual(readdirSync(staging), []);
  assert(!existsSync(published));
  // C disk operations require caller ownership; keep the parent's real lease through reaping.
  const release = acquireServerStorage(directory);
  let before: Stats;
  try {
    const owner = join(directory, '.sync-owner');
    const ownerStat = lstatSync(owner);
    const ownerBytes = readFileSync(owner);
    const helper = await writerChild([resolve(writerBinary!), directory]);
    try {
      const names = readdirSync(staging);
      assert.equal(names.length, 1);
      const stagePattern = `^${helper.child.pid}-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$`;
      assert.match(names[0]!, new RegExp(stagePattern));
      const stage = join(staging, names[0]!);
      const staged = lstatSync(stage);
      before = lstatSync(published);

      assert(staged.isFile() && before.isFile());
      assert.equal(staged.uid, process.getuid!());
      assert.equal(staged.mode & 0o7777, 0o600);
      assert.equal(staged.nlink, 2);
      assert.equal(before.dev, staged.dev);
      assert.equal(before.ino, staged.ino);
      retained(published, staged, content);
      retained(stage, staged, content);
      process.kill(helper.child.pid, 0);
      await bloodStart(directory, 3);
      retained(owner, ownerStat, ownerBytes);
      retained(stage, staged, content);
      retained(published, before, content);

      helper.child.kill('SIGKILL');
      assert.equal(await helper.child.exited, 137);
      assert.equal(helper.child.signalCode, 'SIGKILL');
      assert.equal(await helper.output, 'ready\n');
      assert.equal(await helper.errors, '');
      confirmedAbsent(helper.child.pid);
      retained(stage, staged, content);
      retained(published, before, content);
      retained(owner, ownerStat, ownerBytes);
      assert.deepEqual(readdirSync(staging), names);
    } finally {
      if (helper.child.exitCode === null) helper.child.kill('SIGKILL');
      await helper.child.exited;
      await helper.output;
      await helper.errors;
    }
  } finally { release(); }
  assert(!existsSync(join(directory, '.sync-owner')));

  const preserved = () => {
    const after = lstatSync(published);
    assert.equal(after.dev, before.dev);
    assert.equal(after.ino, before.ino);
    assert.equal(after.mode, before.mode);
    assert.equal(after.uid, before.uid);
    assert.equal(after.gid, before.gid);
    assert.equal(after.nlink, 1);
    assert.deepEqual(readFileSync(published), content);
    assert.deepEqual(readdirSync(staging), []);
  };
  await bloodStart(directory, 0, preserved);
  preserved();
  console.log('interrupted-publication: real C put/link checkpoint; owned writer killed/reaped;',
    'lease normally released; Blood healthy/staging removed;',
    'publication inode/bytes/0600/nlink 1 retained');
}

let live: Awaited<ReturnType<typeof writerChild>> | undefined;
try {
  live = await writerChild();
  const dead = await writerChild();
  await stopWriter(dead);
  confirmedAbsent(dead.child.pid);
  for (const kind of ['regular', 'publication-link', 'mixed-pid', 'dead-pid'] as const) {
    const directory = join(scratch, kind);
    mkdirSync(directory, { mode: 0o700 });
    provisionSecret(join(directory, 'pepper.hex'));
    const initial = await legacyStart(directory);
    try {
      assert(existsSync(join(directory, '.sync-owner')));
      await health(initial.url);
      await bloodStart(directory, 3);
      assert(existsSync(join(directory, '.sync-owner')));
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
    if (kind !== 'regular') linkSync(published, stage);
    else writeFileSync(stage, 'owned abandoned legacy staging', { mode: 0o600, flag: 'wx' });
    const stagedBytes = readFileSync(stage);
    const staged = lstatSync(stage);
    assert(staged.isFile());
    assert.equal(staged.uid, process.getuid!());
    assert.equal(staged.mode & 0o7777, 0o600);
    const linked = kind !== 'regular';
    assert.equal(staged.nlink, linked ? 2 : 1);
    assert.equal(lstatSync(staging).mode & 0o7777, 0o700);

    if (kind === 'mixed-pid') assert(live);
    const writer = kind === 'mixed-pid' ? live!.child.pid : dead.child.pid;
    const second = join(staging, kind === 'mixed-pid' || kind === 'dead-pid'
      ? `${writer}-abcdef01-1234-4234-9234-123456789abc`
      : 'abcdef01-1234-4234-9234-123456789abc');
    writeFileSync(second, 'second owned synthetic stage', { mode: 0o600, flag: 'wx' });
    const secondBytes = readFileSync(second);
    const secondStat = lstatSync(second);
    assert(secondStat.isFile());
    assert.equal(secondStat.uid, process.getuid!());
    assert.equal(secondStat.mode & 0o7777, 0o600);
    assert.equal(secondStat.nlink, 1);
    const names = readdirSync(staging).sort();

    // This report exercises the unchanged generic Disk.open with occupied staging.
    await offlineRefuses(directory);
    retained(stage, staged, stagedBytes);
    retained(second, secondStat, secondBytes);
    assert.deepEqual(readdirSync(staging).sort(), names);

    const releaseLegacy = acquireServerStorage(directory);
    try { await bloodStart(directory, 3); } finally { releaseLegacy(); }
    retained(stage, staged, stagedBytes);
    retained(second, secondStat, secondBytes);
    assert.deepEqual(readdirSync(staging).sort(), names);

    if (kind === 'mixed-pid') process.kill(live!.child.pid, 0);
    if (kind === 'dead-pid') confirmedAbsent(dead.child.pid);
    await bloodStart(directory, kind === 'mixed-pid' ? 2 : 0);
    if (kind !== 'mixed-pid') {
      assert.deepEqual(readdirSync(staging), []);
    } else {
      retained(stage, staged, stagedBytes);
      retained(second, secondStat, secondBytes);
      assert.deepEqual(readdirSync(staging).sort(), names);
    }
    assert.equal(lstatSync(published).nlink, kind === 'mixed-pid' ? 2 : 1);
    assert.equal(lstatSync(published).mode & 0o7777, 0o600);
    assert.deepEqual(readFileSync(published), content);
    assert.equal(lstatSync(published).ino, before.ino);
    assert.equal(lstatSync(published).dev, before.dev);
    assert(!existsSync(join(directory, '.sync-owner')));

    if (kind === 'mixed-pid') {
      assert(live);
      process.kill(live.child.pid, 0);
      await stopWriter(live);
      confirmedAbsent(live.child.pid);
      live = undefined;
      // The same retained batch is now recoverable, without fixture-file removal.
      await bloodStart(directory);
      assert.deepEqual(readdirSync(staging), []);
    }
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
    console.log(`${kind}: offline open refused/preserved; legacy ownership excluded Blood;`,
      kind !== 'mixed-pid'
        ? 'Blood reclaimed supported stages/healthy;'
        : 'Blood refused/full batch preserved; stopped/reaped helper; Blood recovered same batch;',
      'legacy healthy; published inode retained; Blood healthy after recovery; owners released');
  }
  await interruptedPublication();
} finally {
  try { if (live) await stopWriter(live); }
  finally {
    rmSync(scratch, { recursive: true, force: true });
    assert(!existsSync(scratch));
  }
  console.log('owned state removed; all awaited runtimes and helper children stopped/reaped');
}
