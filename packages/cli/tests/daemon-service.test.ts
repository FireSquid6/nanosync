import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installDaemonService, quickSetupDaemonService, type DaemonServiceOptions } from '../src/daemon-service.ts';

describe('opt-in daemon service setup', () => {
  let directory: string;
  let options: Required<DaemonServiceOptions>;
  let calls: string[][];
  let readyCalls: number;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'nanosync-service-'));
    const executablePath = join(directory, 'packaged nanosync');
    writeFileSync(executablePath, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    options = {
      executablePath,
      stateDir: join(directory, 'client state'),
      unitDirectory: join(directory, 'units'),
    };
    calls = [];
    readyCalls = 0;
  });

  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  const waitForReady = async () => { readyCalls++; };
  const runSystemctl = async (args: string[]) => {
    calls.push(args);
    return { exitCode: 0 };
  };

  test('CLI install writes a private unit targeting the installed CLI, never starts or enables it', () => {
    const result = installDaemonService(options);
    expect(result.changed).toBe(true);
    expect(result.enableCommand).toBe('systemctl --user enable --now nanosync.service');
    const unit = readFileSync(result.unitPath, 'utf8');
    expect(unit).toContain(`ExecStart="${options.executablePath}" "client" "daemon" "--client-dir" "${options.stateDir}"`);
    expect(unit).toContain('WantedBy=default.target');
    expect(unit).toContain('UMask=0077');
    expect(statSync(result.unitPath).mode & 0o777).toBe(0o600);
    expect(existsSync(join(options.unitDirectory, 'default.target.wants'))).toBe(false);
    expect(existsSync(options.stateDir)).toBe(false);
    expect(calls).toEqual([]);
  });

  test('packaging environment selects the installed wrapper instead of the runtime', () => {
    const previous = process.env.NANOSYNC_CLI_PATH;
    process.env.NANOSYNC_CLI_PATH = options.executablePath;
    try {
      const result = installDaemonService({ stateDir: options.stateDir, unitDirectory: options.unitDirectory });
      expect(readFileSync(result.unitPath, 'utf8')).toContain(`ExecStart="${options.executablePath}"`);
    } finally {
      if (previous === undefined) delete process.env.NANOSYNC_CLI_PATH;
      else process.env.NANOSYNC_CLI_PATH = previous;
    }
  });

  test('XDG config installation stays in the supplied disposable config directory', () => {
    const previous = process.env.XDG_CONFIG_HOME;
    process.env.XDG_CONFIG_HOME = join(directory, 'config');
    try {
      const result = installDaemonService({ executablePath: options.executablePath, stateDir: options.stateDir });
      expect(result.unitPath).toBe(join(directory, 'config', 'systemd', 'user', 'nanosync.service'));
      expect(existsSync(result.unitPath)).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = previous;
    }
  });

  test('identical installation is idempotent', () => {
    const first = installDaemonService(options);
    const before = statSync(first.unitPath);
    expect(installDaemonService(options)).toEqual({ ...first, changed: false });
    expect(statSync(first.unitPath).ino).toBe(before.ino);
    expect(statSync(first.unitPath).mtimeMs).toBe(before.mtimeMs);
  });

  test('customized unit is preserved byte for byte', () => {
    const result = installDaemonService(options);
    const customized = readFileSync(result.unitPath, 'utf8') + 'Environment=CUSTOM=1\n';
    writeFileSync(result.unitPath, customized);
    expect(() => installDaemonService(options)).toThrow('Refusing to overwrite customized unit');
    expect(readFileSync(result.unitPath, 'utf8')).toBe(customized);
  });

  test('an existing unit for different state or executable is not overwritten', () => {
    const result = installDaemonService(options);
    const original = readFileSync(result.unitPath, 'utf8');
    expect(() => installDaemonService({ ...options, stateDir: join(directory, 'other') })).toThrow('customized unit');
    expect(readFileSync(result.unitPath, 'utf8')).toBe(original);
  });

  test('symlinked units, including dangling symlinks, are never overwritten', () => {
    mkdirSync(options.unitDirectory);
    const unitPath = join(options.unitDirectory, 'nanosync.service');
    const target = join(directory, 'external.service');
    symlinkSync(target, unitPath);
    expect(() => installDaemonService(options)).toThrow('customized unit');
    expect(existsSync(target)).toBe(false);
    writeFileSync(target, 'custom');
    expect(() => installDaemonService(options)).toThrow('customized unit');
    expect(readFileSync(target, 'utf8')).toBe('custom');
  });

  test('escapes systemd expansions, quotes, backslashes, and shell guidance separately', async () => {
    const executablePath = join(directory, 'nano%$"\\sync\'');
    writeFileSync(executablePath, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const result = installDaemonService({ ...options, executablePath });
    expect(readFileSync(result.unitPath, 'utf8')).toContain('nano%%$$\\"\\\\sync\'');
    const child = Bun.spawn(['/bin/sh', '-c', `set -- ${result.foregroundCommand}; printf '%s\\n' "$@"`], { stdout: 'pipe' });
    expect(await new Response(child.stdout).text()).toBe([executablePath, 'client', 'daemon', '--client-dir', options.stateDir, ''].join('\n'));
    expect(await child.exited).toBe(0);
  });

  test('rejects source runtimes, relative executables, control characters and nonexecutables', () => {
    for (const executablePath of ['nanosync', '/usr/bin/bun', '/usr/bin/node']) {
      expect(() => installDaemonService({ ...options, executablePath })).toThrow('packaged nanosync CLI');
    }
    expect(() => installDaemonService({ ...options, stateDir: 'bad\n[Service]' })).toThrow('control characters');
    const directoryLink = join(directory, 'directory-link');
    symlinkSync(directory, directoryLink);
    expect(() => installDaemonService({ ...options, executablePath: directoryLink })).toThrow('executable file');
    chmodSync(options.executablePath, 0o600);
    expect(() => installDaemonService(options)).toThrow();
    expect(existsSync(options.unitDirectory)).toBe(false);
  });

  test('declining Quick Setup does not install or contact the user manager', async () => {
    const result = await quickSetupDaemonService({ ...options, permissionGranted: false, waitForReady }, { runSystemctl });
    expect(result.status).toBe('cancelled');
    expect(existsSync(options.unitDirectory)).toBe(false);
    expect(calls).toEqual([]);
    expect(readyCalls).toBe(0);
  });

  test('unreachable manager offers foreground command without changing anything', async () => {
    const result = await quickSetupDaemonService({ ...options, permissionGranted: true, waitForReady }, {
      runSystemctl: async args => { calls.push(args); return { exitCode: 1, stderr: 'Failed to connect to bus' }; },
    });
    expect(result.status).toBe('unavailable');
    expect(result.foregroundCommand).toContain("'client' 'daemon' '--client-dir'");
    expect(calls).toEqual([['show-environment']]);
    expect(existsSync(options.unitDirectory)).toBe(false);
    expect(readyCalls).toBe(0);
  });

  test('missing systemctl offers the same foreground fallback', async () => {
    const result = await quickSetupDaemonService({ ...options, permissionGranted: true, waitForReady }, {
      runSystemctl: async () => { throw Object.assign(new Error('missing'), { code: 'ENOENT' }); },
    });
    expect(result.status).toBe('unavailable');
    expect(existsSync(options.unitDirectory)).toBe(false);
  });

  test('unexpected probe failures are not swallowed', async () => {
    await expect(quickSetupDaemonService({ ...options, permissionGranted: true, waitForReady }, {
      runSystemctl: async () => { throw new Error('unexpected failure'); },
    })).rejects.toThrow('unexpected failure');
  });

  test('consented Quick Setup installs, reloads, enables and starts, then checks readiness', async () => {
    const result = await quickSetupDaemonService({
      ...options, permissionGranted: true,
      waitForReady: async () => {
        expect(calls).toEqual([['show-environment'], ['daemon-reload'], ['enable', '--now', 'nanosync.service']]);
        readyCalls++;
      },
    }, { runSystemctl });
    expect(result.status).toBe('ready');
    expect(existsSync(join(options.unitDirectory, 'nanosync.service'))).toBe(true);
    expect(readyCalls).toBe(1);
  });

  test('custom unit blocks Quick Setup before reload, enable, start or readiness', async () => {
    mkdirSync(options.unitDirectory);
    writeFileSync(join(options.unitDirectory, 'nanosync.service'), 'custom');
    await expect(quickSetupDaemonService({ ...options, permissionGranted: true, waitForReady }, { runSystemctl })).rejects.toThrow('customized unit');
    expect(calls).toEqual([['show-environment']]);
    expect(readyCalls).toBe(0);
  });

  for (const failedCommand of ['daemon-reload', 'enable']) {
    test(`reports ${failedCommand} failure without claiming readiness`, async () => {
      await expect(quickSetupDaemonService({ ...options, permissionGranted: true, waitForReady }, {
        runSystemctl: async args => {
          calls.push(args);
          return { exitCode: args[0] === failedCommand ? 1 : 0, stderr: 'mock failure' };
        },
      })).rejects.toThrow('mock failure');
      expect(calls.at(-1)?.[0]).toBe(failedCommand);
      expect(readyCalls).toBe(0);
    });
  }

  test('readiness failure is reported, never a ready result', async () => {
    await expect(quickSetupDaemonService({
      ...options, permissionGranted: true,
      waitForReady: async () => { throw new Error('daemon not ready'); },
    }, { runSystemctl })).rejects.toThrow('daemon not ready');
    expect(calls.at(-1)).toEqual(['enable', '--now', 'nanosync.service']);
  });
});
