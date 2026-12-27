import { accessSync, constants, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { CliError } from './prompts.ts';

export function desktopCompanion(executablePath: string): string {
  return resolve(dirname(realpathSync(executablePath)), '../lib/nanosync-desktop/nanosync-desktop');
}

export async function launchDesktop(options: {
  executablePath?: string;
  clientDirectory?: string;
} = {}): Promise<{ launched: true }> {
  const executablePath = options.executablePath ?? process.env.NANOSYNC_CLI_PATH ?? process.execPath;
  const companion = desktopCompanion(executablePath);
  try { accessSync(companion, constants.X_OK); }
  catch { throw new CliError('DESKTOP_NOT_INSTALLED', 'desktop app not installed'); }
  const clientDirectory = options.clientDirectory ? resolve(options.clientDirectory) : undefined;
  const args = clientDirectory ? ['--client-dir', clientDirectory] : [];
  const child = spawn(companion, args, {
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, NANOSYNC_CLI_PATH: executablePath, NANOSYNC_CLIENT_DIRECTORY: clientDirectory },
  });
  await new Promise<void>((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', reject);
  });
  child.unref();
  return { launched: true };
}
