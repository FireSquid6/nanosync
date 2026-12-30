import { BrowserWindow, BrowserView, Utils } from 'electrobun/main';
import { createHash } from 'node:crypto';
import { statSync, watch, type FSWatcher } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import {
  daemonRequest, defaultClientDirectory, parseDaemonRequest,
} from '../../../../packages/cli/src/daemon-rpc.ts';
import { quickSetupDaemonService } from '../../../../packages/cli/src/daemon-service.ts';
import { privateDirectory } from '../../../../packages/cli/src/security.ts';
import type { DesktopRPC } from '../rpc.ts';
import { claimDesktopWindow } from '../single-instance.ts';
import { waitForDaemon } from '../wait-daemon.ts';

const directoryFlag = process.argv.indexOf('--client-dir');
if (directoryFlag >= 0 && !process.argv[directoryFlag + 1]) {
  throw new Error('--client-dir requires a directory');
}
// Electrobun's embedded main process does not retain the launcher's argv.
const argumentDirectory = directoryFlag >= 0
  ? process.argv[directoryFlag + 1]!
  : defaultClientDirectory();
const directory = resolve(process.env.NANOSYNC_CLIENT_DIRECTORY ?? argumentDirectory);
const displayIdentity = JSON.stringify([directory, process.env.WAYLAND_DISPLAY, process.env.DISPLAY]);
const identity = createHash('sha256').update(displayIdentity).digest('hex').slice(0, 24);
const runtime = privateDirectory(join(
  process.env.XDG_RUNTIME_DIR ?? tmpdir(), `nanosync-desktop-${process.getuid!()}`,
));
const instanceDirectory = privateDirectory(join(runtime, identity));
const ready = Promise.withResolvers<BrowserWindow>();
const instance = await claimDesktopWindow(join(instanceDirectory, 'window.sock'), async () => {
  const window = await ready.promise;
  window.show();
  window.activate();
  console.log('NANOSYNC_DESKTOP_FOCUSED');
});
if (!instance.primary) process.exit(0);

let scheduleWatcher: FSWatcher | undefined;
function watchSchedule() {
  if (scheduleWatcher) return;
  try {
    scheduleWatcher = watch(directory, (_event, file) => {
      if (!file || file === 'sync-schedule.json') rpc.send.scheduleChanged({});
    });
    scheduleWatcher.on('error', () => {
      scheduleWatcher?.close();
      scheduleWatcher = undefined;
    });
  } catch {
    // The view also refreshes on focus and periodically if watches are unavailable.
    console.warn('Cannot watch sync status; using periodic refresh');
  }
}

const rpc = BrowserView.defineRPC<DesktopRPC>({
  maxRequestTime: 300_000,
  handlers: {
    requests: {
      async daemon(call) {
        try {
          const parsed = parseDaemonRequest({ version: 1, ...call });
          const result = await daemonRequest(directory, parsed.method, parsed.params);
          if (parsed.method === 'status') watchSchedule();
          return { ok: true, result };
        } catch (error) {
          const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
          return {
            ok: false,
            code: typeof code === 'string' ? code : 'DESKTOP_ERROR',
            message: error instanceof Error ? error.message : 'Desktop request failed',
          };
        }
      },
      async pickFolder() {
        const folders = await Utils.openFileDialog({
          canChooseFiles: false, canChooseDirectory: true, allowsMultipleSelection: false,
        });
        return folders[0] ?? null;
      },
      openFolder({ path }) {
        if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) {
          throw new Error('Choose an existing absolute folder');
        }
        if (!statSync(path).isDirectory()) throw new Error('Choose an existing absolute folder');
        return Utils.openPath(path);
      },
      openExternal({ url }) {
        const target = new URL(url);
        if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) {
          throw new Error('Only HTTP(S) links without credentials may open externally');
        }
        return Utils.openExternal(target.href);
      },
      async quickSetup() {
        const executablePath = process.env.NANOSYNC_CLI_PATH;
        if (!executablePath) throw new Error('Quick Setup requires the installed nanosync launcher');
        const result = await quickSetupDaemonService({
          executablePath, stateDir: directory, permissionGranted: true,
          waitForReady: () => waitForDaemon(directory, AbortSignal.timeout(10_000)),
        });
        return { ready: result.status === 'ready', foregroundCommand: result.foregroundCommand };
      },
    },
  },
});

const window = new BrowserWindow({
  title: 'Nanosync', url: 'views://main/index.html', rpc,
  frame: { x: 80, y: 60, width: 1100, height: 760 },
  navigationRules: JSON.stringify(['^*', 'views://main/*']),
});
ready.resolve(window);
console.log('NANOSYNC_DESKTOP_READY');
window.webview.on('dom-ready', () => console.log('NANOSYNC_DESKTOP_VIEW_READY'));
window.on('close', () => {
  scheduleWatcher?.close();
  void instance.close().catch(error => console.error('Desktop cleanup failed:', error.message));
});
process.once('exit', () => { void instance.close(); });
