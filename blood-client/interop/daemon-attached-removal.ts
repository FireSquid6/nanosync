import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { daemonRequest, daemonSocketPath } from '../../packages/cli/src/daemon-rpc.ts';
import { acquireSyncLock } from '../../packages/cli/src/sync-lock.ts';

assert.equal(Bun.version, '1.4.2');
assert.equal(process.argv[2], '--reconstructed-local-seed');
assert(process.argv[3] && process.argv[4]);
const binary = resolve(process.argv[3]);
const checkout = resolve(process.argv[4]);
const scratch = mkdtempSync('/tmp/ns-attached-');
let phase = 'seed';

function directory(path: string) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  return path;
}
function file(path: string, value: string) {
  directory(dirname(path));
  writeFileSync(path, value, { mode: 0o600, flag: 'wx' });
}
function snapshot(root: string, includeOwners = false): Record<string, string> {
  const result: Record<string, string> = {};
  function visit(path: string) {
    for (const name of readdirSync(path).sort()) {
      const full = join(path, name);
      const stat = lstatSync(full);
      if (stat.isDirectory()) {
        if (includeOwners) result[full.slice(root.length + 1)] = `directory:${stat.mode & 0o777}`;
        visit(full);
      }
      else if (!stat.isSocket() && (includeOwners || name !== '.sync-owner')) {
        assert(stat.isFile() && stat.nlink === 1 && stat.uid === process.getuid!());
        result[full.slice(root.length + 1)] = `${stat.mode & 0o777}:${createHash('sha256').update(readFileSync(full)).digest('hex')}`;
      }
    }
  }
  visit(root);
  return result;
}
async function run(kind: 'legacy' | 'blood') {
  const home = directory(join(scratch, kind));
  const client = directory(join(home, 'client'));
  for (const name of ['servers', 'connections', 'replicas', 'keys', 'pending', 'registry-lock', 'daemon'])
    directory(join(client, name));
  const uuid = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
  const selected = uuid(1);
  const control = uuid(2);
  const registrations = [selected, control].map((serverId, index) => ({
    version: 1, serverId, baseUrl: `http://127.0.0.1:${19001 + index}`, deviceId: uuid(10 + index),
    name: index ? 'control' : 'selected', token: '0123456789012345678901234567890123456789012',
  }));
  for (const registration of registrations)
    file(join(client, 'servers', `${registration.serverId}.json`), JSON.stringify(registration));
  const bindings = [0, 1, 2].map(index => {
    const registration = registrations[index === 2 ? 1 : 0]!;
    const binding = { version: 1, connectionId: uuid(20 + index), root: directory(join(home, `root-${index}`)),
      serverId: registration.serverId, vaultId: uuid(30 + index), deviceId: registration.deviceId };
    file(join(client, 'connections', `${binding.connectionId}.json`), JSON.stringify(binding));
    file(join(binding.root, '.nanosync'), JSON.stringify({ version: 1, connectionId: binding.connectionId }));
    file(join(binding.root, 'note.txt'), `harmless local plaintext ${kind} ${index}\n`);
    file(join(client, 'keys', `${binding.serverId}-${binding.vaultId}.json`), JSON.stringify({
      version: 1, serverId: binding.serverId, vaultId: binding.vaultId, masterKey: String(index + 1).repeat(64),
    }));
    file(join(client, 'replicas', binding.connectionId, 'chunks', 'fixture'), `disposable cache ${index}\n`);
    return binding;
  });
  const saved = Object.fromEntries(bindings.map(binding => [binding.connectionId, { paused: true, lastSuccess: null }]));
  file(join(client, 'sync-schedule.json'), JSON.stringify(saved));
  const seed = snapshot(home);
  const order = (leaf: string) => {
    const names = readdirSync(join(client, leaf));
    return kind === 'blood' ? names.sort() : names;
  };
  const pointOrder = order('connections').map(name => bindings.find(binding => `${binding.connectionId}.json` === name)!);
  const serverOrder = order('servers').map(name => registrations.find(registration => `${registration.serverId}.json` === name)!);
  const command = kind === 'legacy' ? [process.execPath, join(checkout, 'packages/cli/src/main.ts')]
    : [binary];
  const child = Bun.spawn([...command, 'client', 'daemon', '--client-dir', client, '--json', '--non-interactive'], {
    cwd: home, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<void>();
  const listening = `Client daemon listening at ${daemonSocketPath(client)}\n`;
  const stdout = new Response(child.stdout).text();
  const stderr = (async () => {
    let text = '';
    for await (const bytes of child.stderr) {
      text += new TextDecoder().decode(bytes);
      if (text === listening) ready.resolve();
    }
    return text;
  })();
  async function projection(remaining: typeof bindings, servers: typeof registrations, held?: 'replica' | 'registry') {
    assert.deepEqual(await daemonRequest(client, 'points.list', {}), { bindings: remaining.map(binding => ({
      ...binding, serverAlias: binding.serverId === selected ? 'selected' : 'control',
    })) });
    assert.deepEqual(await daemonRequest(client, 'connections.list', {}), {
      connections: servers.map(info => ({ serverId: info.serverId, alias: info.name, url: info.baseUrl,
        deviceId: info.deviceId, status: 'approved' })), pending: [],
    });
    assert.deepEqual(await daemonRequest(client, 'status', {}), { points: remaining.map(binding => ({
      connectionId: binding.connectionId, paused: true, running: false, status: 'paused', error: null,
      lastSuccess: null, ...(kind === 'blood' ? { queued: false,
        openConflicts: held === 'registry' || (held === 'replica' && binding === bindings[1]) ? null : 0 } : {}),
    })) });
  }
  try {
    phase = `${kind}-ready`;
    await Promise.race([ready.promise, child.exited.then(() => { throw new Error('early exit'); })]);
    phase = `${kind}-before`;
    await projection(pointOrder, serverOrder);
    assert.deepEqual(snapshot(home), seed);
    phase = `${kind}-refusal`;
    await assert.rejects(daemonRequest(client, 'connections.remove', { server: 'selected', force: false }), {
      code: 'CONNECTION_IN_USE', message: 'Vaults remain attached; disconnect them or explicitly use --force', exitCode: 2,
    });
    assert.deepEqual(snapshot(home), seed);
    await projection(pointOrder, serverOrder);
    phase = `${kind}-lease`;
    const replicas = bindings.slice(0, 2).map(binding => join(client, 'replicas', binding.connectionId));
    const second = replicas[1]!;
    const ownerPath = join(second, '.sync-owner');
    const release = acquireSyncLock(second);
    try {
      const owner = readFileSync(ownerPath);
      const proc = readFileSync(`/proc/${process.pid}/stat`, 'utf8');
      const starttime = proc.slice(proc.lastIndexOf(') ') + 2).trim().split(/\s+/)[19]!;
      assert.match(starttime, /^[1-9]\d*$/);
      assert.equal(owner.toString(), `${process.pid}:${starttime}\n`);
      const identity = () => {
        const stat = lstatSync(ownerPath);
        assert(stat.isFile() && !stat.isSymbolicLink());
        assert.equal(stat.uid, process.getuid!());
        assert.equal(stat.mode & 0o7777, 0o600);
        assert.equal(stat.nlink, 1);
        return { dev: stat.dev, ino: stat.ino, size: stat.size, mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs };
      };
      const current = identity();
      assert.deepEqual(readdirSync(second).sort(), ['.sync-owner', 'chunks']);
      assert.throws(() => acquireSyncLock(second), { message: 'another live process owns the sync ownership lock' });
      assert.deepEqual(snapshot(home), seed);
      const held = snapshot(home, true);
      await projection(pointOrder, serverOrder, 'replica');
      phase = `${kind}-rollback`;
      await assert.rejects(daemonRequest(client, 'connections.remove', { server: 'selected', force: true }), {
        code: 'OPERATION_FAILED', exitCode: 2,
        message: kind === 'legacy' ? 'another live process owns the sync ownership lock'
          : 'Could not remove connection; check binding identity and active ownership',
      });
      assert.deepEqual(snapshot(home, true), held);
      assert.deepEqual(readFileSync(ownerPath), owner);
      assert.deepEqual(identity(), current);
      await projection(pointOrder, serverOrder, 'replica');
      assert.deepEqual(readFileSync(ownerPath), owner);
      assert.deepEqual(identity(), current);
      for (const path of [replicas[0]!, join(client, 'registry-lock')]) {
        assert.deepEqual(readdirSync(path).filter(name => name.startsWith('.sync-owner')), []);
        acquireSyncLock(path)();
      }
      assert.deepEqual(snapshot(home, true), held);
    } finally { release(); }
    phase = `${kind}-released`;
    assert.deepEqual(snapshot(home), seed);
    assert(!existsSync(ownerPath));
    await projection(pointOrder, serverOrder);
    phase = `${kind}-registry`;
    const registry = join(client, 'registry-lock');
    const releaseRegistry = acquireSyncLock(registry);
    try {
      const held = snapshot(home, true);
      await projection(pointOrder, serverOrder, 'registry');
      assert.deepEqual(snapshot(home, true), held);
    } finally { releaseRegistry(); }
    await projection(pointOrder, serverOrder);
    assert.deepEqual(snapshot(home), seed);
    if (kind === 'blood') {
      phase = 'blood-unsafe';
      file(ownerPath, 'invalid owner record\n');
      try {
        const unsafe = snapshot(home, true);
        await assert.rejects(daemonRequest(client, 'status', {}), {
          code: 'OPERATION_FAILED', message: 'Could not read local sync status', exitCode: 2,
        });
        assert.deepEqual(snapshot(home, true), unsafe);
        acquireSyncLock(registry)();
      } finally { rmSync(ownerPath); }
      await projection(pointOrder, serverOrder);
      assert.deepEqual(snapshot(home), seed);
    }
    phase = `${kind}-force`;
    assert.deepEqual(await daemonRequest(client, 'connections.remove', { server: 'selected', force: true }), {
      serverId: selected, removed: true, remotelyRevoked: false,
    });
    const expected = { ...seed };
    delete expected[`client/servers/${selected}.json`];
    for (const binding of bindings.slice(0, 2)) {
      delete expected[`client/connections/${binding.connectionId}.json`];
      delete expected[`${binding.root.slice(home.length + 1)}/.nanosync`];
      delete expected[`client/replicas/${binding.connectionId}/chunks/fixture`];
      assert(!existsSync(join(client, 'replicas', binding.connectionId, 'chunks')));
    }
    const remaining = pointOrder.filter(binding => binding.serverId === control);
    const schedule = readFileSync(join(client, 'sync-schedule.json'));
    assert.deepEqual(JSON.parse(schedule.toString()), Object.fromEntries(remaining.map(binding => [binding.connectionId, saved[binding.connectionId]])));
    expected['client/sync-schedule.json'] = `384:${createHash('sha256').update(schedule).digest('hex')}`;
    assert.deepEqual(snapshot(home), expected);
    phase = `${kind}-after`;
    await projection(remaining, serverOrder.filter(info => info.serverId === control));
  } finally {
    child.kill('SIGTERM');
    const exit = await child.exited;
    assert.equal(exit, 0);
    assert.equal(await stdout, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
    assert.equal(await stderr, listening);
    assert(!existsSync(join(client, 'daemon', '.sync-owner')));
    assert(!existsSync(daemonSocketPath(client)));
  }
  phase = `${kind}-cleanup`;
  await new Promise<void>((done, reject) => {
    const socket = createConnection(daemonSocketPath(client));
    socket.once('connect', () => { socket.destroy(); reject(new Error('socket survived')); });
    socket.once('error', error => { try { assert.equal((error as NodeJS.ErrnoException).code, 'ENOENT'); done(); } catch { reject(new Error('socket cleanup')); } });
  });
  for (const leaf of ['registry-lock', ...bindings.map(binding => `replicas/${binding.connectionId}`)])
    assert(!existsSync(join(client, leaf, '.sync-owner')));
  console.log(`attached-removal: ${kind} reconstructed local seed passed`);
}
try {
  await run('legacy');
  await run('blood');
} catch {
  console.error(`ATTACHED_REMOVAL_PHASE ${phase}`);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
