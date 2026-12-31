import assert from 'node:assert/strict';
import {
  chmodSync, copyFileSync, existsSync, linkSync, lstatSync, mkdirSync,
  mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { daemonRequest } from '../../packages/cli/src/daemon-rpc.ts';
import { startDaemon } from '../../packages/cli/src/daemon.ts';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
const binary = process.argv[2];
if (!binary) throw new Error('usage: bun blood-client/interop/daemon-service.ts BLOOD_DAEMON_PREVIEW');
const executable = resolve(binary);
const directory = mkdtempSync('/tmp/ns-service-');
const client = join(directory, 'client');
const state = join(client, 'daemon');
const owner = join(state, '.sync-owner');
const socket = join(state, 'control.sock');
const children = new Set<ReturnType<typeof spawnDaemon>>();
mkdirSync(client, { mode: 0o700 });
mkdirSync(state, { mode: 0o700 });

function spawnDaemon() {
  return Bun.spawn([executable, '--client-dir', client], { stdout: 'pipe', stderr: 'pipe' });
}

async function ready(child: ReturnType<typeof spawnDaemon>) {
  const reader = child.stdout.getReader();
  let text = '';
  try {
    while (!text.includes('\n')) {
      const part = await reader.read();
      if (part.done) {
        const errors = await new Response(child.stderr).text();
        throw new Error(`daemon exited before ready: ${errors}`);
      }
      text += new TextDecoder().decode(part.value);
    }
    assert.equal(text, 'ready\n');
  } finally {
    reader.releaseLock();
  }
}

async function start() {
  const child = spawnDaemon();
  children.add(child);
  await ready(child);
  assert.equal(lstatSync(state).mode & 0o777, 0o700);
  assert.equal(lstatSync(socket).mode & 0o777, 0o600);
  assert.equal(lstatSync(owner).mode & 0o777, 0o600);
  assert.equal(lstatSync(owner).nlink, 1);
  assert.match(readFileSync(owner, 'utf8'), new RegExp(`^${child.pid}:[1-9][0-9]*\\n$`));
  assert.deepEqual(await daemonRequest(client, 'status', {}), { points: [] });
  return child;
}

async function stop(child: ReturnType<typeof spawnDaemon>, signal: 'SIGTERM' | 'SIGINT' | 'SIGKILL') {
  child.kill(signal);
  const status = await child.exited;
  children.delete(child);
  if (signal !== 'SIGKILL') {
    assert.equal(status, 0, await new Response(child.stderr).text());
    assert(!existsSync(owner) && !existsSync(socket));
  }
}

async function refused() {
  const stamp = lstatSync(owner);
  const record = stamp.isFile() ? readFileSync(owner, 'utf8') : undefined;
  const child = spawnDaemon();
  children.add(child);
  assert.notEqual(await child.exited, 0);
  children.delete(child);
  assert.equal(await new Response(child.stdout).text(), '');
  assert.equal(lstatSync(owner).ino, stamp.ino);
  if (record !== undefined) assert.equal(readFileSync(owner, 'utf8'), record);
}

async function install(executablePath: string, config: string, statePath: string) {
  const child = Bun.spawn([executablePath, '--client-dir', statePath, '--make-systemd'], {
    env: { ...process.env, XDG_CONFIG_HOME: config, HOME: directory }, stdout: 'pipe', stderr: 'pipe',
  });
  const [status, stdout, stderr] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  return { status, stdout, stderr };
}

try {
  let blood = await start();
  const live = readFileSync(owner, 'utf8');
  const liveStage = join(state, '.sync-owner-123e4567-e89b-42d3-a456-426614174011');
  linkSync(owner, liveStage);
  await refused();
  assert.equal(readFileSync(liveStage, 'utf8'), live);
  rmSync(liveStage);
  await refused();
  await assert.rejects(async () => {
    const unexpected = await startDaemon({ directory: client });
    await unexpected.stop();
  }, /another live process owns/);
  assert.equal(readFileSync(owner, 'utf8'), live);

  await stop(blood, 'SIGTERM');
  blood = await start();
  await stop(blood, 'SIGINT');

  blood = await start();
  const crashed = readFileSync(owner, 'utf8');
  await stop(blood, 'SIGKILL');
  assert(existsSync(owner) && existsSync(socket));
  blood = await start();
  assert.notEqual(readFileSync(owner, 'utf8'), crashed);
  await stop(blood, 'SIGKILL');
  const legacy = await startDaemon({ directory: client });
  try {
    await refused();
    assert.deepEqual(await daemonRequest(client, 'status', {}), { points: [] });
  } finally {
    await legacy.stop();
  }

  const module = new URL('../../packages/cli/src/daemon.ts', import.meta.url).pathname;
  const legacySource = `
    import {startDaemon} from ${JSON.stringify(module)};
    await startDaemon({directory:${JSON.stringify(client)}});
    console.log('ready');
  `;
  const legacyChild = Bun.spawn([process.execPath, '--eval', legacySource], {
    stdout: 'pipe', stderr: 'pipe',
  });
  try {
    await ready(legacyChild);
    await refused();
    legacyChild.kill('SIGKILL');
    await legacyChild.exited;
    blood = await start();
    await stop(blood, 'SIGTERM');
  } finally {
    legacyChild.kill();
    await legacyChild.exited;
  }

  const staged = join(state, '.sync-owner-123e4567-e89b-42d3-a456-426614174011');
  writeFileSync(owner, crashed, { mode: 0o600 });
  linkSync(owner, staged);
  blood = await start();
  assert(!existsSync(staged));
  await stop(blood, 'SIGTERM');

  const malformedRecords = [
    '', '0:1\n', '01:1\n', '1:0\n', '1:01\n', '2147483648:1\n', '1:2', '1:2\nextra', 'x'.repeat(129),
  ];
  for (const malformed of malformedRecords) {
    writeFileSync(owner, malformed, { mode: 0o600 });
    await refused();
    rmSync(owner);
  }
  writeFileSync(owner, crashed, { mode: 0o600 });
  for (const name of ['unknown-hardlink', '.sync-owner-not-a-valid-uuid']) {
    const other = join(state, name);
    linkSync(owner, other);
    await refused();
    rmSync(other);
  }
  linkSync(owner, staged);
  const third = join(state, '.sync-owner-123e4567-e89b-42d3-a456-426614174012');
  linkSync(owner, third);
  await refused();
  rmSync(third);
  rmSync(staged);

  chmodSync(owner, 0o644);
  await refused();
  rmSync(owner);

  const target = join(directory, 'external-owner');
  writeFileSync(target, crashed, { mode: 0o600 });
  symlinkSync(target, owner);
  await refused();
  assert.equal(readFileSync(target, 'utf8'), crashed);
  rmSync(owner);

  mkdirSync(owner, { mode: 0o700 });
  await refused();
  rmSync(owner, { recursive: true });
  if (lstatSync('/proc/1').uid !== process.getuid!()) {
    writeFileSync(owner, '1:1\n', { mode: 0o600 });
    await refused();
    rmSync(owner);
  }
  blood = await start();
  await stop(blood, 'SIGTERM');

  const packaged = join(directory, 'preview %$');
  copyFileSync(executable, packaged);
  chmodSync(packaged, 0o700);
  const config = join(directory, 'config');
  const unusedState = join(directory, 'not created %$"\\\'');
  const unit = join(config, 'systemd/user/nanosync.service');
  const result = await install(packaged, config, unusedState);
  assert.equal(result.status, 0, result.stderr);
  assert(result.stdout.includes(unit));
  assert(!existsSync(unusedState));
  const content = readFileSync(unit, 'utf8');
  assert(content.includes('preview %%$" "--client-dir"'));
  assert(content.includes('not created %%$$\\"\\\\\''));
  assert(content.includes('TimeoutStopSec=infinity\n'));
  assert.equal(lstatSync(unit).mode & 0o777, 0o600);
  assert(!existsSync(join(config, 'systemd/user/default.target.wants')));
  const before = lstatSync(unit);
  assert.equal((await install(packaged, config, unusedState)).status, 0);
  assert.equal(lstatSync(unit).ino, before.ino);
  assert.equal(lstatSync(unit).mtimeMs, before.mtimeMs);
  writeFileSync(unit, 'custom unit');
  assert.notEqual((await install(packaged, config, unusedState)).status, 0);
  assert.equal(readFileSync(unit, 'utf8'), 'custom unit');
  rmSync(unit);
  symlinkSync(join(directory, 'missing-unit'), unit);
  assert.notEqual((await install(packaged, config, unusedState)).status, 0);
  assert(lstatSync(unit).isSymbolicLink());
  assert(!existsSync(join(directory, 'missing-unit')));

  for (const name of ['preview"quote', "preview'apostrophe", 'preview\\backslash']) {
    const unsupported = join(directory, name);
    const unusedConfig = join(directory, 'unsupported-config');
    copyFileSync(executable, unsupported);
    chmodSync(unsupported, 0o700);
    assert.notEqual((await install(unsupported, unusedConfig, unusedState)).status, 0);
    assert(!existsSync(unusedConfig));
  }
  console.log('PASS: disposable Blood/legacy exclusion, crash handoff, SIGTERM/SIGINT restart, '
    + 'private IPC, fail-closed ownership and opt-in unit installation.');
  console.log('Systemd manager lifecycle is not exercised by this fixture.');
} finally {
  for (const child of children) child.kill('SIGKILL');
  await Promise.all([...children].map(child => child.exited));
  rmSync(directory, { recursive: true, force: true });
}
