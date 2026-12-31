import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Command } from 'commander';
import { parseVaultId } from '@nanosync/protocol';
import { canPrompt, clientRoot, need } from './command-options.ts';
import { discoverConnection } from './connections.ts';
import { jobRequest, parseJobs, readJobs, runJobs } from './jobs.ts';
import { output } from './output.ts';
import { acknowledge, choose, CliError } from './prompts.ts';
import { privateDirectory, secureCreate, secureRead, secureReplace } from './security.ts';
import { server, servers } from './vault-client.ts';

export async function jobCommand(command: Command) {
  const options = command.optsWithGlobals();
  const action = command.name();
  const directory = privateDirectory(clientRoot(command));
  const group = action === 'approve' ? '' : await need(command, 'group', 'Job group (--group)');
  if (action === 'trigger' && (options.vault || options.server)) {
    const choice = options.server ?? await choose('Choose a server (--server)',
      servers(directory).map(info => ({ name: `${info.name}: ${info.baseUrl}`, value: info.serverId })),
      canPrompt(command), 'No server connections. Run nanosync client connections add.');
    const { baseUrl, token } = server(directory, choice);
    const vaultId = parseVaultId(await need(command, 'vault'));
    await jobRequest({ baseUrl, token, vaultId, group }, 'trigger', { name: command.args[0] });
    return { group, triggered: command.args[0] };
  }

  const binding = discoverConnection(directory, options.path ?? process.cwd());
  const { baseUrl, token } = server(directory, binding.serverId);
  const connection = { baseUrl, token, vaultId: binding.vaultId, group };
  if (action === 'trigger') {
    await jobRequest(connection, 'trigger', { name: command.args[0] });
    return { group, triggered: command.args[0] };
  }
  const approvals = privateDirectory(join(directory, 'job-approvals'));
  const approval = join(approvals, `${binding.connectionId}.yaml`);
  if (action === 'approve') {
    const source = await readJobs(binding.root);
    const jobs = parseJobs(source);
    output().warning('Approving these commands grants code execution as your local user, including manual triggers from other authenticated clients.');
    output().info(source);
    if (!options.yes && !await acknowledge('Approve this exact job configuration?', canPrompt(command))) {
      throw new CliError('CANCELLED', 'approval cancelled');
    }
    if (existsSync(approval)) secureReplace(approval, source);
    else secureCreate(approval, source);
    return { approved: Object.fromEntries(Object.entries(jobs)
      .map(([name, list]) => [name, list.map(job => job.name)])) };
  }

  if (!existsSync(approval)) throw new CliError('INPUT_REQUIRED', 'Review nanosync-jobs.yaml and run nanosync job approve first');
  const approved = secureRead(approval, 65_536).toString('utf8');
  const controller = new AbortController(), stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    await runJobs({ ...connection, root: binding.root, approved, signal: controller.signal,
      json: output().json, report: message => output().info(message) });
    return { stopped: true };
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}
