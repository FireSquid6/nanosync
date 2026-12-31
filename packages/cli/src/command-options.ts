import type { Command } from 'commander';
import { defaultClientDirectory } from './daemon-rpc.ts';
import { CliError, hidden, interactive, text } from './prompts.ts';
import { secureRead } from './security.ts';

export async function waitForShutdown(running: { stop(): Promise<void> }) {
  const { promise, resolve } = Promise.withResolvers<void>();
  const stop = () => resolve();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try { await promise; }
  finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    await running.stop();
  }
  return { stopped: true };
}

export function canPrompt(command: Command) {
  return interactive(command.optsWithGlobals().nonInteractive);
}

export function clientRoot(command: Command): string {
  return command.optsWithGlobals().clientDir ?? defaultClientDirectory();
}

const labels: Record<string, string> = {
  'server-dir': 'Server directory', name: 'Vault name', alias: 'Connection alias', url: 'Server URL',
};

export async function need(command: Command, flag: string,
  label = `${labels[flag] ?? flag.replaceAll('-', ' ')} (--${flag})`): Promise<string> {
  const key = flag.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return command.optsWithGlobals()[key] ?? text(label, canPrompt(command));
}

export async function secret(command: Command, variable: string, fileFlag: string, label: string): Promise<string> {
  const path = command.optsWithGlobals()[fileFlag];
  if (path) return secureRead(path, 4096).toString('utf8').trimEnd();
  const value = process.env[variable];
  if (value !== undefined) return value;
  if (!canPrompt(command)) {
    const flag = fileFlag.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
    throw new CliError('INPUT_REQUIRED', `${label} is required; set ${variable} or supply --${flag} <file>.`);
  }
  return hidden(label, true);
}
