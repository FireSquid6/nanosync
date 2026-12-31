import { describe, expect, spyOn, test } from 'bun:test';
import { Cron } from 'croner';
import * as fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { main } from '../src/main.ts';
import { privateDirectory, secureCreate } from '../src/security.ts';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileChanges, fileSnapshot, parseJobs, runJobs } from '../src/jobs.ts';

const source = `jobs:
  dev:
    - name: build
      command: [bun, run, build]
      file:
        pattern: '\\.ts$'
        events: [create, update, delete]
      cron: '0 9 * * *'
`;

describe('vault jobs', () => {
  test('validates YAML, commands, regexps and cron before execution', () => {
    expect(parseJobs(source).dev?.[0]?.command).toEqual(['bun', 'run', 'build']);
    for (const invalid of [
      'jobs: []', 'jobs: {dev: null}', 'jobs: {"bad/group": []}',
      'jobs: {dev: [{name: x, command: []}]}',
      'jobs: {dev: [{name: x, command: [echo], file: {pattern: "[", events: [create]}}]}',
      'jobs: {dev: [{name: x, command: [echo], cron: nonsense}]}',
      'jobs: {dev: [{name: x, command: [echo]}, {name: x, command: [echo]}]}',
      'jobs: {dev: [{name: x, command: [echo], timezone: UTC}]}',
      'jobs: {dev: [{name: x, command: [echo], file: {pattern: x, events: [read]}}]}',
    ]) expect(() => parseJobs(invalid)).toThrow();
  });

  test('job names are unique within a group, not across groups', () => {
    const config = { jobs: { dev: [{ name: 'check', command: ['echo', 'dev'] }],
      reports: [{ name: 'check', command: ['echo', 'reports'] }] } };
    expect(Object.keys(parseJobs(JSON.stringify(config)))).toEqual(['dev', 'reports']);
    expect(() => parseJobs(JSON.stringify({ jobs: { dev: Array(101).fill(config.jobs.dev[0]) } })))
      .toThrow('maximum 100 jobs per group');
    const groups = Object.fromEntries(Array.from({ length: 101 }, (_, index) => [`group${index}`, []]));
    expect(() => parseJobs(JSON.stringify({ jobs: groups }))).toThrow('100 job groups');
  });

  test('unknown groups fail before claiming a runner lease', async () => {
    await expect(runJobs({ approved: source, root: '/not-read', group: 'missing',
      baseUrl: 'http://localhost:1', token: '', vaultId: 'vault',
      signal: new AbortController().signal, report: () => {} })).rejects.toThrow('Unknown job group');
    await expect(runJobs({ approved: source, root: '/not-read', group: 'constructor',
      baseUrl: 'http://localhost:1', token: '', vaultId: 'vault',
      signal: new AbortController().signal, report: () => {} })).rejects.toThrow('Unknown job group');
  });

  test('validates optional per-job timeout in milliseconds', () => {
    expect(parseJobs(source).dev?.[0]?.timeoutMs).toBeUndefined();
    for (const timeoutMs of [1, 60_000, 2_147_483_647]) {
      const groups = parseJobs(JSON.stringify({ jobs: { dev: [{ name: 'x', command: ['echo'], timeoutMs }] } }));
      expect(groups.dev?.[0]?.timeoutMs).toBe(timeoutMs);
    }
    for (const timeoutMs of [0, -1, 1.5, 2_147_483_648, '1000', null, true]) {
      expect(() => parseJobs(JSON.stringify({ jobs: { dev: [{ name: 'x', command: ['echo'], timeoutMs }] } })))
        .toThrow('Invalid timeoutMs');
    }
  });

  test('cron defaults to local system time', () => {
    const cron = new Cron('0 9 * * *', { paused: true });
    try {
      const next = cron.nextRun(new Date(2026, 0, 5, 10, 0, 0))!;
      expect(next.getHours()).toBe(9);
      expect(next.getDate()).toBe(6);
    } finally { cron.stop(); }
  });

  test('classifies file create/update/delete without startup events', () => {
    const before = new Map([['same', '1'], ['updated', '1'], ['deleted', '1']]);
    const after = new Map([['same', '1'], ['updated', '2'], ['created', '1']]);
    expect(fileChanges(before, after)).toEqual([
      { path: 'updated', event: 'update' }, { path: 'created', event: 'create' },
      { path: 'deleted', event: 'delete' },
    ]);
    expect(fileChanges(before, before)).toEqual([]);
  });

  test('manual trigger executes approved argv in vault and releases on shutdown', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-run-'));
    const approved = JSON.stringify({ jobs: {
      dev: [{ name: 'check', command: [process.execPath, '-e',
        'await Bun.write("result.txt", process.env.NANOSYNC_JOB + ":" + process.env.NANOSYNC_EVENT)'] }],
      other: [{ name: 'check', command: [process.execPath, '-e', 'throw new Error("wrong group")'] }],
    } });
    const controller = new AbortController();
    const actions: string[] = [];
    const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(async (
      input: RequestInfo | URL, init?: RequestInit,
    ) => {
      const request = JSON.parse(String(init?.body));
      expect(request.group).toBe('dev');
      const action = String(input).split('/').at(-1)!;
      if (action === 'claim') expect(request.jobs).toEqual(['check']);
      actions.push(action);
      return Response.json(action === 'claim' ? { lease: 'lease' } : action === 'poll'
        ? { triggers: [{ id: 'trigger', name: 'check' }] } : {});
    }, { preconnect: fetch.preconnect }));
    try {
      await writeFile(join(root, 'nanosync-jobs.yaml'), approved);
      await runJobs({ root, approved, signal: controller.signal,
        baseUrl: 'http://localhost:1', token: '', vaultId: 'vault', group: 'dev',
        report: message => { if (message.includes('exited')) controller.abort(); } });
      expect(await readFile(join(root, 'result.txt'), 'utf8')).toBe('check:manual');
      expect(actions).toEqual(['claim', 'heartbeat', 'poll', 'heartbeat', 'release']);
    } finally { fetchMock.mockRestore(); await rm(root, { recursive: true, force: true }); }
  });

  for (const cron of [undefined, '0 9 * * *']) test(
    `does not scan files for ${cron ? 'cron' : 'manual'}-only jobs`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-no-scan-'));
    const approved = JSON.stringify({ jobs: {
      dev: [{ name: 'check', command: ['echo'], cron }],
      other: [{ name: 'watch', command: ['echo'], file: { pattern: '.', events: ['create'] } }],
    } });
    const controller = new AbortController();
    const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(
      async (input: RequestInfo | URL) => {
        const action = String(input).split('/').at(-1)!;
        if (action === 'poll') controller.abort();
        return Response.json(action === 'claim' ? { lease: 'lease' } : { triggers: [] });
      }, { preconnect: fetch.preconnect }));
    const scan = spyOn(fs, 'readdir');
    try {
      await writeFile(join(root, 'nanosync-jobs.yaml'), approved);
      await runJobs({ root, approved, signal: controller.signal,
        baseUrl: 'http://localhost:1', token: '', vaultId: 'vault', group: 'dev', report: () => {} });
      expect(scan).not.toHaveBeenCalled();
    } finally {
      scan.mockRestore();
      fetchMock.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });

  test('renews the lease while a file scan is explicitly stalled', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-slow-scan-'));
    const controller = new AbortController();
    const scanning = Promise.withResolvers<void>();
    const unblock = Promise.withResolvers<void>();
    const renewed = Promise.withResolvers<void>();
    let fireHeartbeat: (() => void) | undefined;
    const handle = {} as ReturnType<typeof setTimeout>;
    const timers = {
      setTimeout: (callback: () => void, ms: number) => {
        expect(ms).toBe(1_000);
        fireHeartbeat = callback;
        return handle;
      },
      clearTimeout: () => {},
    };
    const readdir = fs.readdir;
    let scans = 0;
    const scan = spyOn(fs, 'readdir').mockImplementation((async (...args: Parameters<typeof readdir>) => {
      if (++scans === 2) { scanning.resolve(); await unblock.promise; }
      return readdir(...args);
    }) as typeof readdir);
    let heartbeats = 0;
    const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(
      async (input: RequestInfo | URL) => {
        const action = String(input).split('/').at(-1)!;
        if (action === 'heartbeat' && ++heartbeats === 2) renewed.resolve();
        return Response.json(action === 'claim' ? { lease: 'lease' } : { triggers: [] });
      }, { preconnect: fetch.preconnect }));
    let running: Promise<void> | undefined;
    try {
      await writeFile(join(root, 'nanosync-jobs.yaml'), source);
      running = runJobs({ root, approved: source, signal: controller.signal,
        baseUrl: 'http://localhost:1', token: '', vaultId: 'vault', group: 'dev',
        report: () => {} }, timers);
      await scanning.promise;
      expect(heartbeats).toBe(1);
      expect(fireHeartbeat).toBeDefined();
      fireHeartbeat!();
      await renewed.promise;
      expect(scans).toBe(2);
      expect(heartbeats).toBe(2);
    } finally {
      controller.abort();
      unblock.resolve();
      await running;
      scan.mockRestore();
      fetchMock.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });

  for (const reason of ['lease loss', 'approval change', 'cancellation']) test(
    `${reason} stops an active child without waiting for a stalled scan`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-fail-closed-'));
    const approved = JSON.stringify({ jobs: { dev: [{ name: 'wait',
      command: [process.execPath, '-e', 'await new Promise(() => {})'],
      file: { pattern: '\\.ts$', events: ['create'] } }] } });
    const controller = new AbortController();
    const scanning = Promise.withResolvers<void>();
    const unblock = Promise.withResolvers<void>();
    const scanFinished = Promise.withResolvers<void>();
    let fireHeartbeat: (() => void) | undefined;
    const handle = {} as ReturnType<typeof setTimeout>;
    const timers = {
      setTimeout: (callback: () => void) => { fireHeartbeat = callback; return handle; },
      clearTimeout: () => {},
    };
    const readdir = fs.readdir;
    let scans = 0;

    const scan = spyOn(fs, 'readdir').mockImplementation((async (...args: Parameters<typeof readdir>) => {
      if (++scans !== 2) return readdir(...args);
      scanning.resolve();
      await unblock.promise;
      const entries = await readdir(...args);
      scanFinished.resolve();
      return entries;
    }) as typeof readdir);
    const actions: string[] = [];
    let heartbeats = 0;
    const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(
      async (input: RequestInfo | URL) => {
        const action = String(input).split('/').at(-1)!;
        actions.push(action);
        if (action === 'heartbeat' && ++heartbeats === 3 && reason === 'lease loss') {
          return Response.json({ code: 'CONFLICT' }, { status: 409 });
        }
        return Response.json(action === 'claim' ? { lease: 'lease' } : {
          triggers: [{ id: 'trigger', name: 'wait' }],
        });
      }, { preconnect: fetch.preconnect }));
    const reports: string[] = [];
    let running: Promise<unknown> | undefined;
    try {
      await writeFile(join(root, 'nanosync-jobs.yaml'), approved);
      running = runJobs({ root, approved, signal: controller.signal,
        baseUrl: 'http://localhost:1', token: '', vaultId: 'vault', group: 'dev',
        report: message => reports.push(message) }, timers).then(() => undefined, error => error);
      await scanning.promise;
      expect(reports.filter(message => message.startsWith('Started'))).toHaveLength(1);
      if (reason === 'cancellation') controller.abort();
      else {
        if (reason === 'approval change') {
          await writeFile(join(root, 'nanosync-jobs.yaml'), 'jobs: {dev: []}');
        }
        expect(fireHeartbeat).toBeDefined();
        fireHeartbeat!();
      }
      const result = await running;
      if (reason === 'cancellation') expect(result).toBeUndefined();
      else expect(String(result)).toContain(reason === 'lease loss' ? '409' : 'configuration changed');
      expect(reports.some(message => message.startsWith('Job wait exited'))).toBe(true);
      expect(actions.at(-1)).toBe('release');
      expect(actions.filter(action => action === 'claim')).toHaveLength(1);
      await writeFile(join(root, 'new.ts'), 'must not trigger after shutdown');
      unblock.resolve();
      await scanFinished.promise;
      expect(reports.filter(message => message.startsWith('Started'))).toHaveLength(1);
    } finally {
      controller.abort();
      unblock.resolve();
      await running;
      scan.mockRestore();
      fetchMock.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  });

  test('CLI manual trigger needs server enrollment but no local vault binding', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-client-'));
    const serverId = randomUUID(), vaultId = randomUUID();
    const requests: { url: string; vault: string | null; body: unknown }[] = [];
    const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({ url: String(input), vault: new Headers(init?.headers).get('x-nanosync-vault-id'),
          body: JSON.parse(String(init?.body)) });
        return Response.json({});
      }, { preconnect: fetch.preconnect }));
    try {
      secureCreate(join(privateDirectory(join(root, 'servers')), `${serverId}.json`), JSON.stringify({
        version: 1, serverId, baseUrl: 'http://localhost', deviceId: randomUUID(), name: 'home',
        token: 'a'.repeat(43),
      }));
      expect(await main(['job', 'trigger', 'build', '--group', 'dev', '--server', 'home', '--vault', vaultId,
        '--client-dir', root, '--non-interactive'])).toBe(0);
      expect(requests).toEqual([{ url: 'http://localhost/v1/jobs/trigger', vault: vaultId,
        body: { name: 'build', group: 'dev' } }]);
      expect(await main(['job', 'trigger', 'build', '--server', 'home', '--vault', vaultId,
        '--client-dir', root, '--non-interactive'])).toBe(2);
      expect(requests).toHaveLength(1);
    } finally { fetchMock.mockRestore(); await rm(root, { recursive: true, force: true }); }
  });

  for (const timed of [false, true]) test(
    timed ? 'timeout kills the run and clears its timer' : 'shutdown kills an active subprocess and awaits its exit',
    async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-stop-'));
    const approved = JSON.stringify({ jobs: { dev: [{ name: 'wait', command: [process.execPath, '-e',
      'await new Promise(() => {})'], ...(timed ? { timeoutMs: 60_000 } : {}) }] } });
    let fireTimeout: (() => void) | undefined;
    let cancelled = false;
    const handle = {} as ReturnType<typeof setTimeout>;
    const heartbeatHandle = {} as ReturnType<typeof setTimeout>;
    const timers = {
      setTimeout: (callback: () => void, ms: number) => {
        if (ms === 1_000) return heartbeatHandle;
        expect(ms).toBe(60_000);
        fireTimeout = callback;
        return handle;
      },
      clearTimeout: (timer: ReturnType<typeof setTimeout>) => {
        if (timer === heartbeatHandle) return;
        expect(timer).toBe(handle);
        cancelled = true;
      },
    };
    const controller = new AbortController();
    const reports: string[] = [];
    const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(
      async (input: RequestInfo | URL) => {
        const action = String(input).split('/').at(-1)!;
        return Response.json(action === 'claim' ? { lease: 'lease' } : action === 'poll'
          ? { triggers: [{ id: 'trigger', name: 'wait' }] } : {});
      }, { preconnect: fetch.preconnect }));
    try {
      await writeFile(join(root, 'nanosync-jobs.yaml'), approved);
      await runJobs({ root, approved, signal: controller.signal,
        baseUrl: 'http://localhost:1', token: '', vaultId: 'vault', group: 'dev', report: message => {
          reports.push(message);
          if (message.startsWith('Started')) {
            if (timed) { expect(fireTimeout).toBeDefined(); fireTimeout!(); }
            else controller.abort();
          }
          if (timed && message.startsWith('Job wait exited')) controller.abort();
        } }, timers);
      expect(reports.some(message => message.startsWith('Job wait exited'))).toBe(true);
      expect(reports.includes('Job wait timed out after 60000ms')).toBe(timed);
      expect(cancelled).toBe(timed);
    } finally { fetchMock.mockRestore(); await rm(root, { recursive: true, force: true }); }
  });

  test('lost lease stops runner rather than reclaiming automatically', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-lease-'));
    const actions: string[] = [];
    const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(async (input: RequestInfo | URL) => {
      const action = String(input).split('/').at(-1)!;
      actions.push(action);
      return action === 'heartbeat' ? Response.json({ code: 'CONFLICT' }, { status: 409 })
        : Response.json({ lease: 'lease' });
    }, { preconnect: fetch.preconnect }));
    try {
      await writeFile(join(root, 'nanosync-jobs.yaml'), source);
      await expect(runJobs({ root, approved: source, signal: new AbortController().signal,
        baseUrl: 'http://localhost:1', token: '', vaultId: 'vault', group: 'dev',
        report: () => {} })).rejects.toThrow('409');
      expect(actions).toEqual(['claim', 'heartbeat', 'release']);
    } finally { fetchMock.mockRestore(); await rm(root, { recursive: true, force: true }); }
  });

  test('snapshots nested files and refuses unapproved config without claiming', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nanosync-jobs-'));
    try {
      await mkdir(join(root, 'nested'));
      await writeFile(join(root, 'nested', 'file.txt'), 'hello');
      expect((await fileSnapshot(root)).has('nested/file.txt')).toBe(true);
      await writeFile(join(root, 'nanosync-jobs.yaml'), source);
      await expect(runJobs({ root, approved: 'jobs: {dev: []}', signal: new AbortController().signal,
        baseUrl: 'http://localhost:1', token: '', vaultId: '', group: 'dev',
        report: () => {} })).rejects.toThrow('configuration changed');
    } finally { await rm(root, { recursive: true, force: true }); }
  });
});
