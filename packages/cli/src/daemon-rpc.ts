import { request } from 'node:http';
import { lstatSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import type { SyncResult } from '@nanosync/sync-core';
import type { Connection } from './connections.ts';
import { privateDirectory } from './security.ts';
import { CliError } from './prompts.ts';

export type ConnectionSummary = {
  serverId: string;
  alias: string;
  url: string;
  deviceId: string;
  status: string;
};
export type EnrollmentSummary = {
  alias: string;
  url: string;
  deviceId: string;
  deviceName: string;
  status: string;
  verificationCode: string;
  administrationUrl?: string;
};
export type PointStatus = {
  connectionId: string;
  paused: boolean;
  running: boolean;
  error: string | null;
  lastSuccess: number | null;
};
export interface DaemonMethods {
  'connections.list': {
    params: {};
    result: { connections: ConnectionSummary[]; pending: EnrollmentSummary[] };
  };
  'connections.enroll': {
    params: {
      url: string;
      alias: string;
      deviceName: string;
      password?: string;
      waitMs?: number;
      fresh?: boolean;
    };
    result: Record<string, unknown> & { status: string };
  };
  'connections.remove': {
    params: { server: string; force?: boolean };
    result: { serverId: string; removed: boolean; remotelyRevoked: boolean };
  };
  'vaults.list': {
    params: { server: string };
    result: { vaults: { vaultId: string; name: string; unlocked: boolean }[] };
  };
  'vaults.unlock': {
    params: { server: string; vault: string; recoverySecret: string };
    result: { unlocked: boolean };
  };
  'points.list': {
    params: {};
    result: { bindings: (Connection & { serverAlias: string | null })[] };
  };
  'points.connect': {
    params: {
      server: string;
      vault: string;
      path: string;
      confirmNonempty?: boolean;
    };
    result: Connection;
  };
  'points.disconnect': {
    params: { path: string; force?: boolean };
    result: {
      connectionId: string;
      disconnected: boolean;
      filesPreserved: boolean;
    };
  };
  'points.pause': {
    params: { connectionId: string };
    result: { paused: boolean };
  };
  'points.resume': {
    params: { connectionId: string };
    result: { paused: boolean };
  };
  sync: { params: { path: string }; result: SyncResult };
  status: { params: {}; result: { points: PointStatus[] } };
}
export type DaemonMethod = keyof DaemonMethods;
export type DaemonParams<M extends DaemonMethod> = DaemonMethods[M]['params'];
export type DaemonResult<M extends DaemonMethod> = DaemonMethods[M]['result'];
export function defaultClientDirectory(): string {
  return join(process.env.HOME ?? '', '.nanosync');
}
export function daemonSocketPath(directory: string): string {
  const path = join(privateDirectory(directory), 'daemon', 'control.sock');
  if (Buffer.byteLength(path) > 103)
    throw new Error('client directory is too long for a Unix socket');
  return path;
}
export type DaemonCall = {
  [M in DaemonMethod]: { method: M; params: DaemonParams<M> }
}[DaemonMethod];

type Field<T> = T extends string ? 'string' : T extends boolean ? 'boolean' : T extends number ? 'number' : never;
type Schema<T> = {
  [K in keyof T]-?: undefined extends T[K] ? `${Field<T[K]>}?` : Field<T[K]>
};
const schemas: { [M in DaemonMethod]: Schema<DaemonParams<M>> } = {
  'connections.list': {},
  'connections.enroll': {
    url: 'string',
    alias: 'string',
    deviceName: 'string',
    password: 'string?',
    waitMs: 'number?',
    fresh: 'boolean?',
  },
  'connections.remove': { server: 'string', force: 'boolean?' },
  'vaults.list': { server: 'string' },
  'vaults.unlock': {
    server: 'string',
    vault: 'string',
    recoverySecret: 'string',
  },
  'points.list': {},
  'points.connect': {
    server: 'string',
    vault: 'string',
    path: 'string',
    confirmNonempty: 'boolean?',
  },
  'points.disconnect': { path: 'string', force: 'boolean?' },
  'points.pause': { connectionId: 'string' },
  'points.resume': { connectionId: 'string' },
  sync: { path: 'string' },
  status: {},
};
export function parseDaemonRequest(value: unknown): DaemonCall {
  const invalid = () => new CliError('INVALID_INPUT', 'invalid daemon request');
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw invalid();
  const envelope = value as Record<string, unknown>;
  if (
    Object.keys(envelope).length !== 3 ||
    envelope.version !== 1 ||
    typeof envelope.method !== 'string' ||
    !Object.hasOwn(schemas, envelope.method)
  )
    throw invalid();
  const method = envelope.method as DaemonMethod,
    params = envelope.params;
  if (!params || typeof params !== 'object' || Array.isArray(params))
    throw invalid();
  const fields = params as Record<string, unknown>,
    schema = schemas[method];
  if (Object.keys(fields).some((name) => !Object.hasOwn(schema, name)))
    throw invalid();
  for (const [name, kind] of Object.entries(schema)) {
    const field = fields[name];
    if (field === undefined && kind.endsWith('?')) continue;
    if (typeof field !== kind.replace('?', '')) throw invalid();
    if (name === 'path' && typeof field === 'string' && !isAbsolute(field)) throw invalid();
    if (
      typeof field === 'string' &&
      (!field.length || Buffer.byteLength(field) > 8192 || field.includes('\0'))
    )
      throw invalid();
    if (
      typeof field === 'number' &&
      (!Number.isSafeInteger(field) || field < 0)
    )
      throw invalid();
  }
  return { method, params: fields } as DaemonCall;
}
export type DaemonEvent = {
  event: 'info' | 'progress' | 'warning';
  message: string;
};
export async function daemonRequest<M extends DaemonMethod>(
  directory: string,
  method: M,
  params: DaemonParams<M>,
  signal?: AbortSignal,
  onEvent?: (event: DaemonEvent) => void,
): Promise<DaemonResult<M>> {
  const body = JSON.stringify({ version: 1, method, params });
  parseDaemonRequest(JSON.parse(body));
  const socketPath = daemonSocketPath(directory);
  const hint = new CliError(
    'DAEMON_UNAVAILABLE',
    'Client daemon is not running. Start it with: ' +
      `nanosync client daemon --client-dir ${JSON.stringify(directory)}`,
  );
  try {
    privateDirectory(join(privateDirectory(directory), 'daemon'));
    const stat = lstatSync(socketPath);
    if (!stat.isSocket() || stat.uid !== process.getuid!() || stat.mode & 0o077)
      throw new Error('unsafe daemon socket');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw hint;
    throw error;
  }
  return new Promise((resolve, reject) => {
    const outgoing = request(
      {
        socketPath,
        path: '/rpc',
        method: 'POST',
        agent: false,
        headers: {
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
        },
        signal,
      },
      (response) => {
        let text = '',
          finished = false;
        function receive(line: string) {
          const result = JSON.parse(line);
          if (
            ['info', 'progress', 'warning'].includes(result.event) &&
            typeof result.message === 'string'
          ) {
            onEvent?.(result);
            return;
          }
          if (result.ok === true && response.statusCode === 200) {
            finished = true;
            resolve(result.result);
            return;
          }
          if (
            result.ok === false &&
            typeof result.code === 'string' &&
            typeof result.message === 'string'
          ) {
            finished = true;
            reject(
              new CliError(result.code, result.message, result.exitCode ?? 2),
            );
            return;
          }
          throw new Error('invalid daemon response');
        }
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => {
          text += chunk;
          if (text.length > 1_000_000) {
            outgoing.destroy(new Error('daemon response too large'));
            return;
          }
          let newline: number;
          while ((newline = text.indexOf('\n')) >= 0) {
            const line = text.slice(0, newline);
            text = text.slice(newline + 1);
            try {
              receive(line);
            } catch (error) {
              outgoing.destroy();
              reject(error);
            }
          }
        });
        response.on('error', reject);
        response.on('end', () => {
          if (!finished) reject(new Error('incomplete daemon response'));
        });
      },
    );
    outgoing.on('error', (error) =>
      reject(
        ['ENOENT', 'ECONNREFUSED'].includes(
          (error as NodeJS.ErrnoException).code ?? '',
        )
          ? hint
          : error,
      ),
    );
    outgoing.end(body);
  });
}
