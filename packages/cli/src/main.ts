#!/usr/bin/env bun
import { resolve } from 'node:path';
import { Command, CommanderError, Option } from 'commander';
import { RemoteError } from '@nanosync/sync-core';
import * as client from './client-commands.ts';
import { clientRoot } from './command-options.ts';
import { launchDesktop } from './desktop.ts';
import { jobCommand } from './job-commands.ts';
import { CliOutput, withOutput } from './output.ts';
import { CliError } from './prompts.ts';
import * as server from './server-commands.ts';

export async function main(args = process.argv.slice(2)): Promise<number> {
  const flagArgs = args.slice(0, args.indexOf('--') < 0 ? args.length : args.indexOf('--'));
  const presentation = new CliOutput(flagArgs.includes('--json'));
  return withOutput(presentation, () => execute(args, presentation));
}

function configureHelp(command: Command, presentation: CliOutput) {
  if (!command.commands.length) return;
  command.addHelpCommand(true);
  command.allowExcessArguments().action(() => {
    if (command.args.length) {
      const invocation = ['nanosync', presentation.command].filter(Boolean).join(' ');
      throw new CliError('INVALID_INPUT', `Unknown subcommand: ${command.args[0]}. Run ${invocation} --help.`);
    }
    command.outputHelp();
  });
  for (const child of command.commands) configureHelp(child, presentation);
}

async function execute(args: string[], presentation: CliOutput): Promise<number> {
  const program = new Command().name('nanosync').description('Explicit server-local administration and client synchronization')
    .exitOverride().configureOutput({ writeErr: () => {} }).showHelpAfterError(false);
  const seen = new Set<string>();
  const common = ['--json', '--non-interactive', '--yes'];
  const local = '--server-dir <directory>', state = '--client-dir <directory>';
  const path = '--path <directory>', alias = '--server <alias-or-id>';
  let result: unknown, exitCode = 0, resultCode = 'OK';

  function flags(command: Command, ...definitions: string[]) {
    for (const definition of [...definitions, ...common]) {
      const option = new Option(definition);
      if (option.long === '--path') option.argParser(value => {
        if (!value) throw new CliError('INVALID_INPUT', '--path cannot be empty');
        return resolve(value);
      });
      command.addOption(option).on(`option:${option.name()}`, () => {
        if (seen.has(option.long!)) throw new CliError('INVALID_INPUT', `duplicate flag: ${option.long}`);
        seen.add(option.long!);
      });
    }
    return command;
  }
  function run(command: Command, handler: (command: Command) => Promise<unknown>) {
    command.action(async () => { result = await handler(command); });
  }

  try {
    flags(program, local, state);
    const owner = flags(program.command('server').description('Local server administration'), local);
    run(flags(owner.command('init'), local, '--password-file <file>'), server.init);
    run(flags(owner.command('run'), local, '--host <host>', '--port <port>', '--acknowledge-exposure',
      '--web-ui', '--external-origin <origin>', '--trusted-proxy <ip>'), server.run);
    const devices = flags(owner.command('devices'), local);
    run(flags(devices.command('view'), local), server.devices);
    for (const action of ['approve', 'deny', 'revoke'] as const) {
      run(flags(devices.command(action), local, '--device-id <uuid>'), command => server.decide(command, action));
    }
    const vaults = flags(owner.command('vaults'), local);
    run(flags(vaults.command('view'), local), server.vaults);
    run(flags(vaults.command('create'), local, '--name <name>', '--recovery-output <file>'), server.createVault);
    run(flags(vaults.command('rename'), local, '--vault <uuid>', '--name <name>'), server.renameVault);
    run(flags(vaults.command('delete'), local, '--vault <uuid>', '--confirm-delete <uuid>'), server.deleteVault);
    const admin = flags(owner.command('admin'), local);
    for (const name of ['storage', 'retention-dry-run', 'gc-dry-run', 'scan', 'diagnostics']) {
      run(flags(admin.command(name), local), server.report);
    }

    run(flags(program.command('desktop').description('Open the optional desktop client'), state),
      command => launchDesktop({ clientDirectory: clientRoot(command) }));
    const user = flags(program.command('client').description('Local connections, vault bindings and sync'), state);
    run(flags(user.command('daemon').description('Run the headless client daemon'), state, '--make-systemd'), client.runDaemon);
    run(flags(user.command('status'), state), command => client.rpc(command, 'status', {}));
    const connections = flags(user.command('connections'), state);
    run(flags(connections.command('view'), state), command => client.rpc(command, 'connections.list', {}));
    const add = flags(connections.command('add'), state, '--url <url>', '--alias <alias>', '--device-name <name>',
      '--password-file <file>', '--wait-ms <milliseconds>', '--fresh');
    run(add, async command => {
      const response = await client.addConnection(command);
      if (response.status === 'pending') {
        exitCode = 3;
        resultCode = 'PENDING_APPROVAL';
      } else if (response.status === 'denied' || response.status === 'expired') {
        exitCode = 4;
        resultCode = response.status === 'denied' ? 'ENROLLMENT_DENIED' : 'ENROLLMENT_EXPIRED';
      }
      return response;
    });
    run(flags(connections.command('remove'), state, alias, '--force'), client.removeConnection);
    const bindings = flags(user.command('vaults'), state);
    run(flags(bindings.command('view'), state), command => client.rpc(command, 'points.list', {}));
    run(flags(bindings.command('connect'), state, alias, '--vault <name-or-uuid>', path,
      '--confirm-nonempty', '--recovery-file <file>'), client.connectVault);
    run(flags(bindings.command('disconnect'), state, path, '--force'), client.disconnectVault);
    for (const action of ['pause', 'resume'] as const) {
      run(flags(bindings.command(action), state, path), command => client.changeSchedule(command, action));
    }
    run(flags(user.command('sync'), state, path), command => client.rpc(command, 'sync', {
      path: command.optsWithGlobals().path ?? process.cwd(),
    }));

    const job = flags(program.command('job').description('Approve, run and trigger vault jobs'), state);
    run(flags(job.command('approve'), state, path), jobCommand);
    run(flags(job.command('run'), state, path, '--group <name>'), jobCommand);
    run(flags(job.command('trigger <name>'), state, path, '--group <name>', alias, '--vault <uuid>'), jobCommand);
    configureHelp(program, presentation);
    program.hook('preAction', (_command, action) => {
      const names: string[] = [];
      for (let current: Command | null = action; current?.parent; current = current.parent) names.unshift(current.name());
      presentation.command = names.join(' ');
    });
    await program.parseAsync(args, { from: 'user' });
    if (result !== undefined) presentation.result(result, resultCode);
    return exitCode;
  } catch (error) {
    if (error instanceof CommanderError && error.exitCode === 0) return 0;
    let code = 'OPERATION_FAILED', status = 2;
    if (error instanceof CliError) {
      code = error.code;
      status = error.exitCode;
    } else if (error instanceof Error && error.name === 'ExitPromptError') {
      code = 'INTERRUPTED';
      status = 130;
    } else if (error instanceof RemoteError) {
      code = error.code;
      status = 5;
    } else if (error instanceof CommanderError) code = 'INVALID_INPUT';
    let message = error instanceof Error ? error.message : 'Command failed';
    if (!presentation.json && error instanceof CommanderError) message += '\nRun nanosync --help to see available commands and flags.';
    presentation.error(code, message, status);
    return status;
  } finally { presentation.stop(); }
}
if (import.meta.main) process.exitCode = await main();
