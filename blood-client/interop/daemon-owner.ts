import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startDaemon } from '../../packages/cli/src/daemon.ts';
import { daemonRequest } from '../../packages/cli/src/daemon-rpc.ts';

const binary = process.argv[2];
if (!binary) throw new Error('usage: bun blood-client/interop/daemon-owner.ts BLOOD_INTEROP_BINARY');
const executable = resolve(binary);
const directory = mkdtempSync('/tmp/nanosync-owner-');
const state = join(directory, 'daemon');
const owner = join(state, '.sync-owner');
const socket = join(state, 'control.sock');
mkdirSync(state, { mode: 0o700 });
const connections = join(directory, 'connections');
mkdirSync(connections, { mode: 0o700 });
const connectionId = '123e4567-e89b-42d3-a456-426614174011';
const binding = {
  version: 1,
  connectionId,
  root: join(directory, 'missing-worktree'),
  serverId: '123e4567-e89b-42d3-a456-426614174012',
  vaultId: '123e4567-e89b-42d3-a456-426614174013',
  deviceId: '123e4567-e89b-42d3-a456-426614174014',
};
writeFileSync(join(connections, `${connectionId}.json`), JSON.stringify(binding), { mode: 0o600 });
const servers = join(directory, 'servers');
mkdirSync(servers, { mode: 0o700 });
const serverAlias = 'Local "test"';
const server = {
  version: 1, serverId: binding.serverId, deviceId: binding.deviceId,
  baseUrl: 'http://127.0.0.1:1', name: serverAlias, token: 'A'.repeat(43),
};
writeFileSync(join(servers, `${server.serverId}.json`), JSON.stringify(server), { mode: 0o600 });
const expectedBindings = { bindings: [{ ...binding, serverAlias }] };
const pendingDir = join(directory, 'pending');
mkdirSync(pendingDir, { mode: 0o700 });
const pending = {
  url: 'https://pending.example.test', token: Buffer.alloc(32, 2).toString('base64url'), deviceId: binding.deviceId,
  serverId: binding.serverId, name: 'pending device', alias: 'pending server',
  fingerprint: Buffer.alloc(32, 1).toString('base64url'), expiresAtMs: 0,
};
const pendingId = createHash('sha256').update(pending.url).digest('hex');
writeFileSync(join(pendingDir, `${pendingId}.json`), JSON.stringify(pending), { mode: 0o600 });
const expectedConnections = {
  connections: [{ serverId: server.serverId, alias: serverAlias, url: server.baseUrl,
    deviceId: server.deviceId, status: 'approved' }],
  pending: [{ alias: pending.alias, url: pending.url, deviceId: pending.deviceId,
    deviceName: pending.name, status: 'expired', verificationCode: `${pending.deviceId.toUpperCase()}-0101010101010101` }],
};
const lastSuccess = 123;
const schedule = { [connectionId]: { paused: true, lastSuccess } };
writeFileSync(join(directory, 'sync-schedule.json'), JSON.stringify(schedule), { mode: 0o600 });
const expectedStatus = {
  points: [{ connectionId, paused: true, running: false, status: 'paused', error: null, lastSuccess }],
};

function probe() {
  return Bun.spawn([executable, 'owner-probe'], {
    stdin: new Blob([JSON.stringify(state)]), stdout: 'pipe', stderr: 'inherit',
  });
}

try {
  const blood = probe();
  const output = blood.stdout.getReader();
  try {
    const ready = await output.read();
    assert.equal(new TextDecoder().decode(ready.value), 'ready\n');
    const record = readFileSync(owner, 'utf8');
    assert.match(record, new RegExp(`^${blood.pid}:[1-9][0-9]*\\n$`));
    await assert.rejects(async () => {
      const unexpected = await startDaemon({ directory });
      await unexpected.stop();
    }, /another live process owns/);
    assert.equal(readFileSync(owner, 'utf8'), record);
    assert.deepEqual(await daemonRequest(directory, 'status', {}), {
      points: expectedStatus.points.map(point => ({ ...point, queued: false, openConflicts: 0 })),
    });
    assert.deepEqual(await daemonRequest(directory, 'points.list', {}), expectedBindings);
    assert.deepEqual(await daemonRequest(directory, 'connections.list', {}), expectedConnections);
    assert.equal(await blood.exited, 0);
    assert(!existsSync(owner) && !existsSync(socket));
  } finally {
    blood.kill();
    await blood.exited;
    output.releaseLock();
  }

  const legacy = await startDaemon({ directory });
  try {
    const record = readFileSync(owner, 'utf8');
    const contender = probe();
    try {
      assert.equal(await new Response(contender.stdout).text(), '');
      assert.equal(await contender.exited, 3);
    } finally {
      contender.kill();
      await contender.exited;
    }
    assert.equal(readFileSync(owner, 'utf8'), record);
    assert.deepEqual(await daemonRequest(directory, 'status', {}), expectedStatus);
    assert.deepEqual(await daemonRequest(directory, 'points.list', {}), expectedBindings);
    assert.deepEqual(await daemonRequest(directory, 'connections.list', {}), expectedConnections);
  } finally {
    await legacy.stop();
  }
  console.log('Blood and TypeScript daemon listeners exclude one another using the same ownership record.');
} finally {
  rmSync(directory, { recursive: true, force: true });
}
