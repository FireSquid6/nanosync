import { expect, spyOn, test } from 'bun:test';
import * as fs from 'node:fs';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  watch,
  writeFileSync,
  type FSWatcher,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDaemon } from '../src/daemon.ts';
import { daemonRequest } from '../src/daemon-rpc.ts';
import { acquireSyncLock } from '../src/sync-lock.ts';
import {
  initializeServerOwner,
  approveLocalDevice,
  runServer,
  withLocalOwner,
  localOwner,
} from '../src/server.ts';
import { provisionLocalVault } from '../src/local-provision.ts';
import { createConnection } from '../src/connections.ts';
import {
  enrollServer,
  pendingEnrollments,
  servers,
  unlockVault,
} from '../src/vault-client.ts';

test('headless daemon automatically converges two folders, persists pause and isolates a deleted vault', async () => {
  const base = mkdtempSync(join(tmpdir(), 'nano-auto-'));
  const serverDir = join(base, 'server'),
    directory = join(base, 'client'),
    first = join(base, 'first'),
    second = join(base, 'second'),
    broken = join(base, 'broken');
  for (const path of [serverDir, directory, first, second, broken])
    mkdirSync(path, { mode: 0o700 });
  const observers: FSWatcher[] = [];
  let remote: Awaited<ReturnType<typeof runServer>> | undefined;
  let daemon: Awaited<ReturnType<typeof startDaemon>> | undefined;
  function fileArrives(
    folder: string,
    name: string,
    value: string,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const check = () => {
        try {
          if (readFileSync(join(folder, name), 'utf8') === value) {
            observer.close();
            resolve();
          }
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            observer.close();
            reject(error);
          }
        }
      };
      const observer = watch(folder, check);
      observer.on('error', reject);
      observers.push(observer);
      check();
    });
  }
  try {
    await initializeServerOwner(serverDir, 'daemon-integration-password');
    let recovery = '',
      badRecovery = '';
    const vault = await provisionLocalVault(
      serverDir,
      'healthy',
      async (secret) => {
        recovery = secret;
      },
    );
    const badVault = await provisionLocalVault(
      serverDir,
      'deleted',
      async (secret) => {
        badRecovery = secret;
      },
    );
    remote = await runServer({ directory: serverDir, port: 17582 });
    await enrollServer(
      directory,
      remote.url,
      'daemon-integration-password',
      'headless',
      0,
      { alias: 'local' },
    );
    approveLocalDevice(serverDir, pendingEnrollments(directory)[0]!.deviceId);
    await enrollServer(directory, remote.url, undefined, 'headless', 0, {
      alias: 'local',
    });
    const info = servers(directory)[0]!;
    await unlockVault(directory, info, vault.vaultId, recovery);
    await unlockVault(directory, info, badVault.vaultId, badRecovery);
    const old = createConnection(
      directory,
      broken,
      info.serverId,
      badVault.vaultId,
      info.deviceId,
    );
    daemon = await startDaemon({ directory });
    expect((await daemonRequest(directory, 'status', {})).points).toMatchObject(
      [{ connectionId: old.connectionId, paused: true }],
    );
    const a = await daemonRequest(directory, 'points.connect', {
      server: info.serverId,
      vault: vault.vaultId,
      path: first,
    });
    const b = await daemonRequest(directory, 'points.connect', {
      server: info.serverId,
      vault: vault.vaultId,
      path: second,
    });
    await daemonRequest(directory, 'sync', { path: first });
    await daemonRequest(directory, 'sync', { path: second });
    const firstArrival = fileArrives(second, 'from-first.txt', 'one');
    writeFileSync(join(first, 'from-first.txt'), 'one', { mode: 0o600 });
    await firstArrival;
    const secondArrival = fileArrives(first, 'from-second.txt', 'two');
    writeFileSync(join(second, 'from-second.txt'), 'two', { mode: 0o600 });
    await secondArrival;
    expect(readFileSync(join(first, 'from-second.txt'), 'utf8')).toBe('two');
    await daemonRequest(directory, 'points.pause', {
      connectionId: a.connectionId,
    });
    await daemonRequest(directory, 'points.pause', {
      connectionId: b.connectionId,
    });
    await daemon.stop();
    daemon = await startDaemon({ directory });
    expect(
      (await daemonRequest(directory, 'status', {})).points
        .filter((point) => point.connectionId !== old.connectionId)
        .every((point) => point.paused),
    ).toBe(true);
    writeFileSync(join(first, 'manual.txt'), 'manual while paused', {
      mode: 0o600,
    });
    const opens = spyOn(fs, 'openSync');
    const openedManualFile = () =>
      opens.mock.calls.some(([path]) => String(path).endsWith('/manual.txt'));
    try {
      await daemonRequest(directory, 'sync', { path: first });
      expect(openedManualFile()).toBe(true);
      const release = acquireSyncLock(join(directory, 'replicas', a.connectionId));
      try {
        await expect(daemonRequest(directory, 'sync', { path: first })).rejects.toThrow(
          'another live process owns the sync ownership lock',
        );
      } finally { release(); }
      opens.mockClear();
      await daemonRequest(directory, 'sync', { path: first });
      expect(openedManualFile()).toBe(false);
    } finally { opens.mockRestore(); }
    await daemonRequest(directory, 'sync', { path: second });
    expect(readFileSync(join(second, 'manual.txt'), 'utf8')).toBe(
      'manual while paused',
    );
    expect(
      (await daemonRequest(directory, 'status', {})).points.every(
        (point) => point.paused,
      ),
    ).toBe(true);
    await withLocalOwner(serverDir, (owner) =>
      owner.markVaultDeleted(localOwner, badVault.vaultId),
    );
    await expect(
      daemonRequest(directory, 'sync', { path: broken }),
    ).rejects.toMatchObject({ code: 'VAULT_DELETED' });
    await daemonRequest(directory, 'points.resume', {
      connectionId: a.connectionId,
    });
    await daemonRequest(directory, 'points.resume', {
      connectionId: b.connectionId,
    });
    const healthyArrival = fileArrives(second, 'still-healthy.txt', 'alive');
    writeFileSync(join(first, 'still-healthy.txt'), 'alive', { mode: 0o600 });
    await healthyArrival;
    const status = (await daemonRequest(directory, 'status', {})).points;
    expect(
      status.find((point) => point.connectionId === old.connectionId)?.error,
    ).toBeTruthy();
    expect(
      status.find((point) => point.connectionId === a.connectionId)?.paused,
    ).toBe(false);
    expect(
      status.find((point) => point.connectionId === b.connectionId)
        ?.lastSuccess,
    ).not.toBeNull();

    const relative = 'third';
    const third = join(base, relative);
    mkdirSync(third);
    async function cli(...args: string[]) {
      const child = Bun.spawn([
        process.execPath, join(import.meta.dir, '../src/main.ts'), 'client', ...args,
        '--client-dir', directory, '--path', `./${relative}/`, '--non-interactive', '--json',
      ], { cwd: base, stdout: 'pipe', stderr: 'pipe' });
      const [code, stdout, stderr] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]);
      expect(code, stderr + stdout).toBe(0);
      return JSON.parse(stdout).data;
    }
    expect(await cli('vaults', 'connect', '--server', 'local', '--vault', 'healthy')).toMatchObject({ root: third });
    expect(await cli('vaults', 'pause')).toEqual({ paused: true });
    await cli('sync');
    expect(readFileSync(join(third, 'still-healthy.txt'), 'utf8')).toBe('alive');
    expect(await cli('vaults', 'resume')).toEqual({ paused: false });
    expect(await cli('vaults', 'disconnect')).toMatchObject({ disconnected: true });
    expect(fs.existsSync(join(third, '.nanosync'))).toBe(false);
  } finally {
    for (const observer of observers) observer.close();
    await daemon?.stop();
    await remote?.stop();
    rmSync(base, { recursive: true, force: true });
  }
}, 60_000);
