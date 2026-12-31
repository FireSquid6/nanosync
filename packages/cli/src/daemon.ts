import { createServer } from 'node:http';
import {
  chmodSync,
  existsSync,
  lstatSync,
  unlinkSync,
  watch,
  type FSWatcher,
} from 'node:fs';
import { join } from 'node:path';
import { enrollmentVerificationCode, parseVaultId } from '@nanosync/protocol';
import { HttpRemote, RemoteError } from '@nanosync/sync-core';
import { ScanContentCache } from '@nanosync/linux-client';
import { api, baseUrl, withClientSignal } from './client.ts';
import {
  connectRegisteredVault,
  discoverConnection,
  disconnectConnections,
  records,
  removeServerConnection,
  withConnectionRegistry,
} from './connections.ts';
import {
  enrollServer,
  key,
  server,
  servers,
  unlockVault,
  pendingEnrollments,
  connectionSummary,
} from './vault-client.ts';
import { privateDirectory } from './security.ts';
import { acquireSyncLock } from './sync-lock.ts';
import { SyncRunner } from './sync-runner.ts';
import { SyncScheduler, fileSyncScheduleStore } from './sync-scheduler.ts';
import { CliError } from './prompts.ts';
import { CliOutput, output, withOutput } from './output.ts';
import {
  daemonSocketPath,
  parseDaemonRequest,
  type DaemonCall,
} from './daemon-rpc.ts';

export async function startDaemon({
  directory,
}: {
  directory: string;
}): Promise<{ socketPath: string; stop(): Promise<void> }> {
  const root = privateDirectory(directory),
    state = privateDirectory(join(root, 'daemon'));
  const socketPath = daemonSocketPath(root),
    release = acquireSyncLock(state);
  const watchers = new Map<string, FSWatcher>();
  const runners = new Map<string, SyncRunner>();
  const scanCaches = new Map<string, ScanContentCache>();
  const controllers = new Set<AbortController>();
  const progress = new Map<string, Set<(message: string) => void>>();
  let scheduler: SyncScheduler | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  const running = createServer();
  try {
    if (existsSync(socketPath)) {
      const stat = lstatSync(socketPath);
      if (
        !stat.isSocket() ||
        stat.uid !== process.getuid!() ||
        stat.mode & 0o077
      )
        throw new Error('unsafe stale daemon socket');
      unlinkSync(socketPath);
    }
    function target(connectionId: string) {
      const binding = records(root).find((point) => point.connectionId === connectionId);
      if (!binding) throw new Error('sync binding missing');
      const info = server(root, binding.serverId);
      if (binding.deviceId !== info.deviceId)
        throw new CliError('CONFLICT', 'binding device differs from connection');
      return { binding, info };
    }
    scheduler = new SyncScheduler({
      store: fileSyncScheduleStore(root),
      cancel: (connectionId) => runners.get(connectionId)?.stop(),
      head: (connectionId, signal, sequence) => {
        const { binding, info } = target(connectionId);
        return new HttpRemote({ baseUrl: info.baseUrl, token: info.token, vaultId: binding.vaultId,
          fetch, signal }).head(sequence);
      },
      run: async (connectionId) => {
        const { binding, info } = target(connectionId);
        const master = key(root, info.serverId, binding.vaultId);
        if (!master)
          throw new CliError(
            'INPUT_REQUIRED',
            'vault key is missing; reconnect to unlock',
          );
        const scanCache = scanCaches.get(connectionId) ?? new ScanContentCache();
        let runner: SyncRunner;
        try {
          runner = withConnectionRegistry(root, () => {
            if (
              discoverConnection(root, binding.root).connectionId !==
              binding.connectionId
            )
              throw new CliError('CONFLICT', 'binding changed');
            server(root, binding.serverId);
            return SyncRunner.start({
              clientDirectory: privateDirectory(
                join(
                  privateDirectory(join(root, 'replicas')),
                  binding.connectionId,
                ),
              ),
              syncDirectory: binding.root,
              vaultId: binding.vaultId,
              deviceId: binding.deviceId,
              masterKey: master,
              baseUrl: info.baseUrl,
              token: info.token,
              scanCache,
              onProgress: (message) => {
                for (const listener of progress.get(connectionId) ?? [])
                  listener(message);
              },
            });
          });
        } finally {
          master.fill(0);
        }
        scanCaches.set(connectionId, scanCache);
        runners.set(connectionId, runner);
        try {
          return await runner.syncOnce();
        } finally {
          await runner.stop();
          runners.delete(connectionId);
        }
      },
    });
    const schedule = scheduler;
    function observe(connectionId: string, path: string) {
      try {
        const watcher = watch(path, { recursive: true }, () => {
          // Removal has already closed enrollment to new work; polling covers a refused removal.
          try {
            schedule.changed(connectionId);
          } catch {
            /* Point is stopping or being removed. */
          }
        });
        watcher.on('error', () => {
          watcher.close();
          watchers.delete(connectionId);
        });
        watchers.set(connectionId, watcher);
      } catch {
        /* Periodic full scans catch local edits if observation is unavailable. */
      }
    }
    for (const point of records(root)) {
      schedule.add(point.connectionId);
      observe(point.connectionId, point.root);
    }
    timer = setInterval(() => schedule.tick(), 1000);
    // Serialize control mutations, not sync requests: requests during a pass must reach coalescing.
    let mutation = Promise.resolve();
    const enrollments = new Map<string, Promise<void>>();
    function mutate<T>(operation: () => Promise<T>): Promise<T> {
      const next = mutation.then(() => {
        if (stopped)
          throw new CliError('DAEMON_STOPPING', 'Client daemon is stopping');
        return operation();
      });
      mutation = next.then(
        () => {},
        () => {},
      );
      return next;
    }
    async function dispatch(
      { method, params: p }: DaemonCall,
      signal: AbortSignal,
    ): Promise<unknown> {
      switch (method) {
        case 'connections.list':
          return {
            connections: servers(root).map(connectionSummary),
            pending: pendingEnrollments(root).map((item) => ({
              alias: item.alias,
              url: item.url,
              deviceId: item.deviceId,
              deviceName: item.name,
              status:
                Date.now() >= item.expiresAtMs
                  ? 'expired'
                  : (item.status ?? 'pending'),
              verificationCode: enrollmentVerificationCode(
                item.deviceId,
                item.fingerprint,
              ),
            })),
          };
        case 'connections.enroll': {
          // Reserve identity and alias across network waits, without blocking unrelated mutations.
          const resources = [`url:${baseUrl(p.url)}`, `alias:${p.alias}`];
          if (resources.some((resource) => enrollments.has(resource)))
            output().progress('Waiting for an earlier enrollment…');
          const previous = resources.map((resource) => enrollments.get(resource));
          const next = Promise.all(previous).then(() => {
            if (stopped)
              throw new CliError('DAEMON_STOPPING', 'Client daemon is stopping');
            if (signal.aborted)
              throw new CliError('INTERRUPTED', 'Enrollment interrupted; retry to resume', 130);
            return enrollServer(root, p.url, p.password, p.deviceName, p.waitMs ?? 0, {
              alias: p.alias,
              fresh: p.fresh,
              signal,
            });
          });
          const settled = next.then(() => {}, () => {}).finally(() => {
            for (const resource of resources) {
              if (enrollments.get(resource) === settled) enrollments.delete(resource);
            }
          });
          for (const resource of resources) enrollments.set(resource, settled);
          return next;
        }
        case 'connections.remove':
          return mutate(async () => {
            const info = server(root, p.server),
              attached = records(root).filter(
                (point) => point.serverId === info.serverId,
              );
            await schedule.remove(
              attached.map((point) => point.connectionId),
              async () =>
                removeServerConnection(root, info.serverId, !!p.force),
            );
            for (const point of attached) {
              watchers.get(point.connectionId)?.close();
              watchers.delete(point.connectionId);
              scanCaches.delete(point.connectionId);
            }
            return {
              serverId: info.serverId,
              removed: true,
              remotelyRevoked: false,
            };
          });
        case 'vaults.list': {
          const info = server(root, p.server);
          const response = await api(
            info.baseUrl,
            '/v1/vaults',
            { signal },
            info.token,
          );
          return {
            vaults: response.vaults.map(
              (vault: { vaultId: string; name: string }) => {
                const master = key(root, info.serverId, vault.vaultId),
                  unlocked = !!master;
                master?.fill(0);
                return { vaultId: vault.vaultId, name: vault.name, unlocked };
              },
            ),
          };
        }
        case 'vaults.unlock':
          return mutate(async () => {
            await unlockVault(
              root,
              server(root, p.server),
              parseVaultId(p.vault),
              p.recoverySecret,
            );
            return { unlocked: true };
          });
        case 'points.list': {
          const list = servers(root);
          return {
            bindings: records(root).map((point) => ({
              ...point,
              serverAlias:
                list.find((info) => info.serverId === point.serverId)?.name ??
                null,
            })),
          };
        }
        case 'points.connect':
          return mutate(async () => {
            const info = server(root, p.server),
              vault = parseVaultId(p.vault),
              master = key(root, info.serverId, vault);
            if (!master)
              throw new CliError(
                'INPUT_REQUIRED',
                'vault key is missing; unlock before connecting',
              );
            master.fill(0);
            const point = connectRegisteredVault(
              root,
              p.path,
              info.serverId,
              vault,
              info.deviceId,
              !!p.confirmNonempty,
            );
            schedule.add(point.connectionId, { enabled: true });
            observe(point.connectionId, point.root);
            return point;
          });
        case 'points.disconnect':
          return mutate(async () => {
            const point = discoverConnection(root, p.path, !!p.force);
            await schedule.remove(point.connectionId, async () =>
              disconnectConnections(root, [point], !!p.force),
            );
            watchers.get(point.connectionId)?.close();
            watchers.delete(point.connectionId);
            scanCaches.delete(point.connectionId);
            return {
              connectionId: point.connectionId,
              disconnected: true,
              filesPreserved: true,
            };
          });
        case 'points.pause':
          return { paused: schedule.pause(p.connectionId).paused };
        case 'points.resume':
          return { paused: schedule.resume(p.connectionId).paused };
        case 'sync':
          return schedule.syncNow(
            discoverConnection(root, p.path).connectionId,
          );
        case 'status':
          return { points: schedule.list() };
      }
    }
    running.requestTimeout = 15_000;
    running.headersTimeout = 10_000;
    running.on('request', async (request, response) => {
      const controller = new AbortController();
      controllers.add(controller);
      response.on('close', () => {
        if (!response.writableEnded) controller.abort();
      });
      try {
        if (stopped)
          throw new CliError('DAEMON_STOPPING', 'Client daemon is stopping');
        if (
          request.method !== 'POST' ||
          request.url !== '/rpc' ||
          request.headers['content-type'] !== 'application/json'
        )
          throw new CliError('INVALID_INPUT', 'invalid daemon request');
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of request) {
          size += chunk.length;
          if (size <= 32_768) chunks.push(chunk);
        }
        if (size > 32_768)
          throw new CliError('INVALID_INPUT', 'daemon request too large');
        const call = parseDaemonRequest(
          JSON.parse(Buffer.concat(chunks).toString('utf8')),
        );
        response.setHeader('content-type', 'application/x-ndjson');
        const event = (kind: string, message: string) => {
          if (!response.destroyed)
            response.write(JSON.stringify({ event: kind, message }) + '\n');
        };
        class RpcOutput extends CliOutput {
          override info(message: string) {
            event('info', message);
          }
          override progress(message: string) {
            event('progress', message);
          }
          override warning(message: string) {
            event('warning', message);
          }
        }
        const onProgress = (message: string) => event('progress', message);
        const syncId =
          call.method === 'sync'
            ? discoverConnection(root, call.params.path)
                .connectionId
            : undefined;
        if (syncId) {
          if (!progress.has(syncId)) progress.set(syncId, new Set());
          progress.get(syncId)!.add(onProgress);
        }
        try {
          const result = await withOutput(new RpcOutput(true), () =>
            withClientSignal(controller.signal, () =>
              dispatch(call, controller.signal),
            ),
          );
          if (!response.destroyed)
            response.end(JSON.stringify({ ok: true, result }) + '\n');
        } finally {
          if (syncId) {
            progress.get(syncId)?.delete(onProgress);
            if (!progress.get(syncId)?.size) progress.delete(syncId);
          }
        }
      } catch (error) {
        const code =
          error instanceof CliError
            ? error.code
            : error instanceof RemoteError &&
                /^[A-Z][A-Z_]{0,63}$/.test(error.code)
              ? error.code
              : 'OPERATION_FAILED';
        const message =
          error instanceof RemoteError
            ? `Server request failed (${error.status}).`
            : error instanceof SyntaxError || error instanceof TypeError
              ? 'Invalid request or client state'
              : error instanceof Error
                ? error.message
                : 'Daemon operation failed';
        if (!response.destroyed)
          response.end(
            JSON.stringify({
              ok: false,
              code,
              message,
              exitCode:
                error instanceof CliError
                  ? error.exitCode
                  : error instanceof RemoteError
                    ? 5
                    : 2,
            }) + '\n',
          );
      } finally {
        controllers.delete(controller);
      }
    });
    await new Promise<void>((resolve, reject) => {
      running.once('error', reject);
      running.listen(socketPath, resolve);
    });
    chmodSync(socketPath, 0o600);
    const socketIdentity = lstatSync(socketPath);
    let stopping: Promise<void> | undefined;
    return {
      socketPath,
      stop() {
        return (stopping ??= (async () => {
          stopped = true;
          clearInterval(timer);
          for (const watcher of watchers.values()) watcher.close();
          for (const controller of controllers) controller.abort();
          const closed = new Promise<void>((resolve, reject) =>
            running.close((error) => (error ? reject(error) : resolve())),
          );
          running.closeIdleConnections();
          try {
            const drained = schedule.stop();
            await mutation;
            await Promise.all(enrollments.values());
            await drained;
            await closed;
          } finally {
            scanCaches.clear();
            if (existsSync(socketPath)) {
              const current = lstatSync(socketPath);
              if (
                current.dev === socketIdentity.dev &&
                current.ino === socketIdentity.ino
              )
                unlinkSync(socketPath);
            }
            release();
          }
        })());
      },
    };
  } catch (error) {
    clearInterval(timer);
    for (const watcher of watchers.values()) watcher.close();
    await scheduler?.stop();
    scanCaches.clear();
    running.close();
    release();
    throw error;
  }
}
