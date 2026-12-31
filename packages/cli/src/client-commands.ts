import { readdirSync } from 'node:fs';
import { hostname } from 'node:os';
import type { Command } from 'commander';
import { baseUrl } from './client.ts';
import { canPrompt, clientRoot, need, secret, waitForShutdown } from './command-options.ts';
import { daemonRequest, type DaemonMethod, type DaemonParams } from './daemon-rpc.ts';
import { installDaemonService } from './daemon-service.ts';
import { startDaemon } from './daemon.ts';
import { output } from './output.ts';
import { acknowledge, choose, CliError, text } from './prompts.ts';

export function rpc<M extends DaemonMethod>(command: Command, method: M, params: DaemonParams<M>, signal?: AbortSignal) {
  const presentation = output();
  return daemonRequest(clientRoot(command), method, params, signal, event => {
    if (event.event === 'progress' && method === 'sync') presentation.syncProgress(event.message, false);
    else presentation[event.event](event.message);
  });
}

export async function runDaemon(command: Command) {
  const directory = clientRoot(command);
  if (command.optsWithGlobals().makeSystemd) {
    const service = installDaemonService({ stateDir: directory });
    output().info(service.enableCommand);
    return service;
  }
  const running = await startDaemon({ directory });
  output().info(`Client daemon listening at ${running.socketPath}`);
  return waitForShutdown(running);
}

async function selectServer(command: Command) {
  const { connections } = await rpc(command, 'connections.list', {});
  const choice = command.optsWithGlobals().server ?? await choose('Choose a server (--server)',
    connections.map(info => ({ name: `${info.alias}: ${info.url}`, value: info.serverId })),
    canPrompt(command), 'No server connections. Run nanosync client connections add.');
  const matches = connections.filter(info => [info.serverId, info.alias, info.url].includes(choice));
  if (matches.length !== 1) throw new CliError('NOT_FOUND', 'server not found or ambiguous');
  return matches[0]!.serverId;
}

export async function addConnection(command: Command) {
  const options = command.optsWithGlobals();
  const url = baseUrl(await need(command, 'url'));
  const state = await rpc(command, 'connections.list', {});
  const existing = state.connections.find(item => item.url === url);
  const pending = state.pending.find(item => item.url === url);
  // The daemon reconciles an interrupted save when both records exist.
  if (existing && !pending) return existing;
  const alias = options.alias ?? pending?.alias ?? await need(command, 'alias');
  const defaultName = () => canPrompt(command) ? text('Device display name (--device-name)', true, hostname()) : hostname();
  const deviceName = options.deviceName ?? pending?.deviceName ?? await defaultName();
  const defaultWait = canPrompt(command) ? Number.MAX_SAFE_INTEGER : 0;
  const waitMs = options.waitMs === undefined ? defaultWait : Number(options.waitMs);
  if (!Number.isSafeInteger(waitMs) || waitMs < 0) throw new CliError('INVALID_INPUT', '--wait-ms must be a nonnegative integer');
  const controller = new AbortController(), stop = () => controller.abort();
  process.once('SIGINT', stop);
  try {
    const password = existing || (pending && !options.fresh) ? undefined
      : await secret(command, 'NANOSYNC_PASSWORD', 'passwordFile', 'Owner password');
    return await rpc(command, 'connections.enroll', {
      url, alias, deviceName, waitMs, fresh: options.fresh, password,
    }, controller.signal);
  } catch (error) {
    if (controller.signal.aborted) throw new CliError('INTERRUPTED', 'Enrollment interrupted; retry the same command to resume', 130);
    throw error;
  } finally { process.off('SIGINT', stop); }
}

export async function removeConnection(command: Command) {
  const server = await selectServer(command);
  output().warning('Local removal only: remote device access is NOT revoked. Files and remote data are preserved. --force discards pending synchronization state.');
  return rpc(command, 'connections.remove', { server, force: !!command.optsWithGlobals().force });
}

export async function connectVault(command: Command) {
  const options = command.optsWithGlobals();
  const server = await selectServer(command);
  output().progress('Loading available vaults…');
  const { vaults } = await rpc(command, 'vaults.list', { server });
  const choice = options.vault ?? await choose('Choose a vault (--vault)',
    vaults.map(vault => ({ name: `${vault.name} — ${vault.vaultId}`, value: vault.vaultId })),
    canPrompt(command), 'No vaults available. Ask the server owner to run nanosync server vaults create.');
  const matches = vaults.filter(vault => vault.vaultId === choice || vault.name === choice);
  if (matches.length !== 1) throw new CliError('NOT_FOUND', 'vault not found or ambiguous');
  const { vaultId: vault, unlocked } = matches[0]!;
  const path = options.path ?? process.cwd();
  let confirmNonempty = !!options.confirmNonempty;
  if (readdirSync(path).length && !confirmNonempty) {
    confirmNonempty = !!options.yes || await acknowledge('Existing files will participate in synchronization. Continue?', canPrompt(command));
    if (!confirmNonempty) throw new CliError('CANCELLED', 'connection cancelled');
  }
  if (!unlocked) {
    const recoverySecret = await secret(command, 'NANOSYNC_RECOVERY_SECRET', 'recoveryFile',
      'Vault recovery key (unlocks encryption on this device; not your owner password)');
    await rpc(command, 'vaults.unlock', { server, vault, recoverySecret });
  }
  const binding = await rpc(command, 'points.connect', { path, server, vault, confirmNonempty });
  if (output().json) output().info('Connected; automatic synchronization enabled.');
  return binding;
}

export function disconnectVault(command: Command) {
  const { path = process.cwd(), force } = command.optsWithGlobals();
  if (force) output().warning('Disconnect discards pending synchronization state. Local files and remote data are preserved.');
  return rpc(command, 'points.disconnect', { path, force: !!force });
}

export async function changeSchedule(command: Command, action: 'pause' | 'resume') {
  const path = command.optsWithGlobals().path ?? process.cwd();
  const { bindings } = await rpc(command, 'points.list', {});
  const point = bindings.find(item => item.root === path);
  if (!point) throw new CliError('NOT_FOUND', 'sync point not found; specify its root with --path');
  return rpc(command, `points.${action}`, { connectionId: point.connectionId });
}
