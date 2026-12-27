import { startDaemon } from '../../src/daemon.ts';
import { main as cliMain } from '../../src/main.ts';

const active = new Map<string, { ready: ReturnType<typeof startDaemon>; users: number }>();

// Short-lived real daemons leave runner-level tests free to inspect ownership and journals.
export async function main(args: string[]): Promise<number> {
  if (!args.includes('--non-interactive')) args = [...args, '--non-interactive'];
  const directory = args[args.indexOf('--client-dir') + 1];
  if (args[0] !== 'client' || !args.includes('--client-dir') || !directory) return cliMain(args);
  let daemon = active.get(directory);
  if (!daemon) {
    daemon = { ready: startDaemon({ directory }), users: 0 };
    active.set(directory, daemon);
  }
  daemon.users++;
  try {
    await daemon.ready;
    return await cliMain(args);
  } finally {
    if (--daemon.users === 0) {
      active.delete(directory);
      await (await daemon.ready).stop();
    }
  }
}
