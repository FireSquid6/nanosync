import { expect, test } from 'bun:test';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { randomUUID } from 'node:crypto';
import { startDaemon } from '../src/daemon.ts';
import {
  daemonRequest,
  daemonSocketPath,
  parseDaemonRequest,
} from '../src/daemon-rpc.ts';
import { secureCreate } from '../src/security.ts';

function temporary() {
  return mkdtempSync(join(tmpdir(), 'nano-daemon-'));
}
function raw(socketPath: string, body: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const outgoing = request(
      {
        socketPath,
        path: '/rpc',
        method: 'POST',
        headers: { 'content-type': 'application/json' },
      },
      (response) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (text += chunk));
        response.on('end', () => {
          try {
            resolve(JSON.parse(text));
          } catch (error) {
            reject(error);
          }
        });
        response.on('error', reject);
      },
    );
    outgoing.on('error', reject);
    outgoing.end(body);
  });
}

test('daemon validates IPC, redacts credentials, owns its state and shuts down cleanly', async () => {
  const directory = temporary();
  const serverId = randomUUID(),
    deviceId = randomUUID(),
    token = 'private-test-token-do-not-publish';
  mkdirSync(join(directory, 'servers'), { mode: 0o700 });
  secureCreate(
    join(directory, 'servers', `${serverId}.json`),
    JSON.stringify({
      version: 1,
      serverId,
      deviceId,
      name: 'home',
      baseUrl: 'http://localhost:1234',
      token,
    }),
  );
  let daemon: Awaited<ReturnType<typeof startDaemon>> | undefined;
  try {
    daemon = await startDaemon({ directory });
    expect(lstatSync(daemon.socketPath).mode & 0o777).toBe(0o600);
    await expect(startDaemon({ directory })).rejects.toThrow(
      'another live process',
    );
    const result = await daemonRequest(directory, 'connections.list', {});
    expect(result.connections).toEqual([
      {
        serverId,
        deviceId,
        alias: 'home',
        url: 'http://localhost:1234',
        status: 'approved',
      },
    ]);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(JSON.stringify(result)).not.toContain('token');
    expect(await daemonRequest(directory, 'status', {})).toEqual({
      points: [],
    });
    for (const body of [
      '{',
      JSON.stringify({ version: 1, method: 'status', params: { token } }),
      JSON.stringify({ version: 1, method: '__proto__', params: {} }),
      'x'.repeat(32769),
    ]) {
      const response = await raw(daemon.socketPath, body);
      expect(response.ok).toBe(false);
      expect(JSON.stringify(response)).not.toContain(token);
    }
    await daemon.stop();
    daemon = undefined;
    expect(existsSync(daemonSocketPath(directory))).toBe(false);
    await expect(
      daemonRequest(directory, 'sync', { path: directory }),
    ).rejects.toThrow('nanosync client daemon');
    daemon = await startDaemon({ directory });
    expect(await daemonRequest(directory, 'points.list', {})).toEqual({
      bindings: [],
    });
  } finally {
    await daemon?.stop();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('daemon recovers a socket and owner lock after an unclean process exit', async () => {
  const directory = temporary();
  const module = new URL('../src/daemon.ts', import.meta.url).pathname;
  const child = Bun.spawn(
    [
      process.execPath,
      '--eval',
      `import {startDaemon} from ${JSON.stringify(module)}; await startDaemon({directory:${JSON.stringify(directory)}}); console.log('ready');`,
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  let daemon: Awaited<ReturnType<typeof startDaemon>> | undefined;
  try {
    const reader = child.stdout.getReader();
    const first = await reader.read();
    reader.releaseLock();
    expect(new TextDecoder().decode(first.value)).toContain('ready');
    child.kill('SIGKILL');
    await child.exited;
    expect(existsSync(daemonSocketPath(directory))).toBe(true);
    daemon = await startDaemon({ directory });
    expect(await daemonRequest(directory, 'status', {})).toEqual({
      points: [],
    });
  } finally {
    child.kill();
    await child.exited;
    await daemon?.stop();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('daemon rejects unsafe state and socket entries instead of replacing them', async () => {
  const directory = temporary(),
    target = temporary();
  try {
    chmodSync(directory, 0o755);
    await expect(startDaemon({ directory })).rejects.toThrow('0700');
    chmodSync(directory, 0o700);
    mkdirSync(join(directory, 'daemon'), { mode: 0o700 });
    symlinkSync(target, join(directory, 'daemon', 'control.sock'));
    await expect(startDaemon({ directory })).rejects.toThrow(
      'unsafe stale daemon socket',
    );
    expect(
      lstatSync(join(directory, 'daemon', 'control.sock')).isSymbolicLink(),
    ).toBe(true);
    await expect(daemonRequest(directory, 'status', {})).rejects.toThrow(
      'unsafe daemon socket',
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
    rmSync(target, { recursive: true, force: true });
  }
});

test('shutdown cancels an in-flight unlock without exposing its recovery secret', async () => {
  const directory = temporary(),
    serverId = randomUUID(),
    deviceId = randomUUID();
  mkdirSync(join(directory, 'servers'), { mode: 0o700 });
  secureCreate(
    join(directory, 'servers', `${serverId}.json`),
    JSON.stringify({
      version: 1,
      serverId,
      deviceId,
      name: 'local',
      baseUrl: 'http://localhost:1234',
      token: 'private-token',
    }),
  );
  const nativeFetch = globalThis.fetch;
  const started = Promise.withResolvers<void>();
  let requestSignal: AbortSignal | undefined;
  globalThis.fetch = ((_input: unknown, init?: RequestInit) => {
    requestSignal = init?.signal ?? undefined;
    started.resolve();
    return new Promise((_resolve, reject) => {
      const abort = () => reject(new DOMException('cancelled', 'AbortError'));
      if (requestSignal?.aborted) abort();
      else requestSignal?.addEventListener('abort', abort, { once: true });
    });
  }) as typeof fetch;
  let daemon: Awaited<ReturnType<typeof startDaemon>> | undefined;
  try {
    daemon = await startDaemon({ directory });
    const unlocking = daemonRequest(directory, 'vaults.unlock', {
      server: serverId,
      vault: randomUUID(),
      recoverySecret: 'private-recovery-secret',
    }).catch((error) => error);
    await started.promise;
    await daemon.stop();
    expect(requestSignal?.aborted).toBe(true);
    const error = await unlocking;
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).not.toContain('private-recovery-secret');
  } finally {
    globalThis.fetch = nativeFetch;
    await daemon?.stop();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('RPC schema rejects extra fields, invalid types and nonfinite waits', () => {
  for (const params of [
    { path: '' },
    { path: './relative' },
    { path: '/tmp', force: true },
    { path: 4 },
    [],
    { path: '/tmp\0evil' },
  ]) {
    expect(() =>
      parseDaemonRequest({ version: 1, method: 'sync', params }),
    ).toThrow();
  }
  expect(() =>
    parseDaemonRequest({
      version: 1,
      method: 'connections.enroll',
      params: {
        url: 'https://example.test',
        alias: 'home',
        deviceName: 'desktop',
        waitMs: Infinity,
      },
    }),
  ).toThrow();
  expect(
    parseDaemonRequest({ version: 1, method: 'status', params: {} }),
  ).toEqual({ method: 'status', params: {} });
});
