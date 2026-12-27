import { watch } from 'node:fs';
import { join } from 'node:path';
import { daemonRequest } from '../../../packages/cli/src/daemon-rpc.ts';
import { privateDirectory } from '../../../packages/cli/src/security.ts';

export function waitForDaemon(directory: string, signal: AbortSignal): Promise<void> {
  const socketDirectory = privateDirectory(join(privateDirectory(directory), 'daemon'));
  return new Promise((resolve, reject) => {
    let checking = false;
    let changed = false;
    const watcher = watch(socketDirectory, () => { void check(); });
    const cleanup = () => { watcher.close(); signal.removeEventListener('abort', aborted); };
    const finish = (error?: unknown) => { cleanup(); error ? reject(error) : resolve(); };
    const aborted = () => finish(signal.reason);
    async function check() {
      changed = true;
      if (checking) return;
      checking = true;
      try {
        while (changed) {
          changed = false;
          try { await daemonRequest(directory, 'status', {}, signal); finish(); return; }
          catch (error) {
            if ((error as { code?: string }).code !== 'DAEMON_UNAVAILABLE') { finish(error); return; }
          }
        }
      } finally { checking = false; }
    }
    watcher.once('error', finish);
    signal.addEventListener('abort', aborted, { once: true });
    if (signal.aborted) aborted();
    else void check();
  });
}
