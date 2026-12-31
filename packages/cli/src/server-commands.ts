import type { Command } from 'commander';
import { parseDeviceId, parseVaultId } from '@nanosync/protocol';
import { canPrompt, need, secret, waitForShutdown } from './command-options.ts';
import { provisionLocalVault } from './local-provision.ts';
import { output } from './output.ts';
import { acknowledge, choose, CliError, hidden, text } from './prompts.ts';
import { privateDirectory, secureCreate } from './security.ts';
import { initializeServerOwner, localAdminReport, localOwner, runServer, withLocalOwner } from './server.ts';

export async function init(command: Command) {
  const directory = privateDirectory(await need(command, 'server-dir'));
  const password = await secret(command, 'NANOSYNC_PASSWORD', 'passwordFile', 'Owner password');
  if (!command.optsWithGlobals().passwordFile && !process.env.NANOSYNC_PASSWORD &&
      password !== await hidden('Confirm owner password', canPrompt(command))) {
    throw new CliError('INVALID_INPUT', 'password confirmation mismatch');
  }
  output().progress('Initializing server…');
  await initializeServerOwner(directory, password);
  return { initialized: true, serverDirectory: directory };
}

export async function run(command: Command) {
  const options = command.optsWithGlobals();
  const directory = await need(command, 'server-dir');
  output().progress('Starting server…');
  const running = await runServer({
    directory, host: options.host, port: options.port === undefined ? undefined : Number(options.port),
    acknowledgeExposure: !!options.acknowledgeExposure, webUi: !!options.webUi,
    externalOrigin: options.externalOrigin, trustedProxyAddresses: options.trustedProxy ? [options.trustedProxy] : undefined,
  });
  output().info(`Server listening at ${running.url}`);
  return waitForShutdown(running);
}

export async function devices(command: Command) {
  return withLocalOwner(await need(command, 'server-dir'), owner => ({
    devices: owner.devices(localOwner), pending: owner.pending(localOwner),
  }));
}

export async function decide(command: Command, action: 'approve' | 'deny' | 'revoke') {
  const directory = await need(command, 'server-dir');
  const options = command.optsWithGlobals();
  if (!options.deviceId && !canPrompt(command)) await need(command, 'device-id');
  const selected = options.deviceId ?? await choose(`Choose a device to ${action} (--device-id)`,
    await withLocalOwner(directory, owner => {
      const candidates = action === 'revoke'
        ? owner.devices(localOwner).filter(device => device.state === 'active') : owner.pending(localOwner);
      return candidates.map(device => ({ name: `${device.displayName} — ${device.deviceId}`, value: device.deviceId }));
    }), canPrompt(command), action === 'revoke' ? 'No active devices to revoke.'
      : 'No pending requests. Run nanosync client connections add on a client.');
  const deviceId = parseDeviceId(selected);
  if (action === 'revoke') {
    output().warning('Revocation blocks future access; downloaded ciphertext, plaintext and keys are not erased.');
    if (!options.yes && !await acknowledge('Revoke this device?', canPrompt(command))) {
      throw new CliError('CANCELLED', 'revocation cancelled');
    }
  }
  return withLocalOwner(directory, owner => {
    if (action === 'revoke') {
      owner.revoke(localOwner, deviceId);
      return { deviceId, status: 'revoked' };
    }
    const request = owner.pending(localOwner).find(item => item.deviceId === deviceId);
    if (request) output().info(`Verification code: ${request.verificationCode}`);
    owner.decideEnrollment(localOwner, { protocolVersion: 1, deviceId, decision: action });
    return { deviceId, status: action === 'approve' ? 'approved' : 'denied' };
  });
}

export async function vaults(command: Command) {
  return withLocalOwner(await need(command, 'server-dir'), owner => ({ vaults: owner.listVaults(localOwner) }));
}

async function selectVault(command: Command, directory: string) {
  const specified = command.optsWithGlobals().vault;
  if (specified || !canPrompt(command)) return parseVaultId(await need(command, 'vault'));
  const choices = await withLocalOwner(directory, owner => owner.listVaults(localOwner).map(vault => ({
    name: `${vault.name} — ${vault.vaultId}`, value: vault.vaultId,
  })));
  return parseVaultId(await choose('Choose a vault (--vault)', choices, true, 'No vaults. Create one with nanosync server vaults create.'));
}

export async function createVault(command: Command) {
  const directory = await need(command, 'server-dir'), name = await need(command, 'name');
  const path = command.optsWithGlobals().recoveryOutput;
  if (!path && !canPrompt(command)) throw new CliError('INPUT_REQUIRED', '--recovery-output is required in scripts');
  output().progress('Creating vault…');
  return provisionLocalVault(directory, name, async recovery => {
    if (path) return secureCreate(path, recovery + '\n');
    output().info('Your vault recovery key unlocks this vault’s encryption key on new devices. It is not your owner password or a backup of your files.');
    output().info('Save it in a password manager or offline. Anyone with this key and the encrypted vault data can decrypt your files.');
    output().info(`Vault recovery key: ${recovery}`);
    if (await hidden('Retype vault recovery key to confirm you saved it', canPrompt(command)) !== recovery) {
      throw new CliError('INVALID_INPUT', 'recovery key acknowledgement mismatch; no vault created');
    }
  }, path);
}

export async function renameVault(command: Command) {
  const directory = await need(command, 'server-dir');
  const vaultId = await selectVault(command, directory);
  const name = await need(command, 'name', 'New vault name (--name)');
  await withLocalOwner(directory, owner => owner.renameVault(localOwner, vaultId, name));
  return { vaultId, name };
}

export async function deleteVault(command: Command) {
  const directory = await need(command, 'server-dir');
  const vaultId = await selectVault(command, directory);
  const vault = await withLocalOwner(directory, owner => owner.listVaults(localOwner).find(item => item.vaultId === vaultId));
  if (!vault) throw new CliError('NOT_FOUND', 'vault not found');
  output().warning(`PERMANENT deletion: ${directory} / ${vault.name} / ${vaultId}. History, encrypted objects and recovery wraps are destroyed. Recovery keys cannot restore data without a server backup. Offline clients may have unsynced work. Client files are preserved.`);
  if (canPrompt(command)) {
    if (await text(`Type exact vault name: ${vault.name}`, true) !== vault.name) throw new CliError('INVALID_INPUT', 'vault name confirmation mismatch');
  } else {
    const { confirmDelete } = command.optsWithGlobals();
    if (!confirmDelete) throw new CliError('INPUT_REQUIRED', '--confirm-delete <same vault UUID> is required in scripts; --yes/--force cannot authorize deletion');
    if (confirmDelete !== vaultId) throw new CliError('INVALID_INPUT', '--confirm-delete must equal --vault UUID');
  }
  await withLocalOwner(directory, owner => owner.markVaultDeleted(localOwner, vaultId));
  return { vaultId, status: 'deleted', cleanup: 'pending' };
}

export async function report(command: Command) {
  const directory = await need(command, 'server-dir');
  output().progress('Preparing server report…');
  return localAdminReport(directory, command.name());
}
