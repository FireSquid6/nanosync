import { readdir, lstat, readFile } from 'node:fs/promises';
import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { Cron } from 'croner';
import { YAML } from 'bun';
import { setTimeout as delay } from 'node:timers/promises';
import { api } from './client.ts';

export type FileEvent = 'create' | 'update' | 'delete';
export interface Job {
  name: string;
  command: string[];
  file?: { pattern: string; events: FileEvent[] };
  cron?: string;
  timeoutMs?: number;
}

export function parseJobs(source: string): Record<string, Job[]> {
  const parsed = YAML.parse(source);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Expected a YAML object containing jobs');
  }
  const config = parsed as Record<string, unknown>;
  if (Object.keys(config).some(key => key !== 'jobs') || !config.jobs ||
    typeof config.jobs !== 'object' || Array.isArray(config.jobs)) {
    throw new Error('Expected jobs: mapping of group names to job arrays');
  }
  const groups = Object.entries(config.jobs);
  if (groups.length > 100) throw new Error('Expected at most 100 job groups');
  return Object.fromEntries(groups.map(([group, jobs]) => {
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(group)) throw new Error(`Invalid group: ${group}`);
    return [group, parseJobList(jobs)];
  }));
}

function parseJobList(jobs: unknown): Job[] {
  if (!Array.isArray(jobs) || jobs.length > 100) {
    throw new Error('Expected a job array (maximum 100 jobs per group)');
  }
  const names = new Set<string>();
  for (const job of jobs) {
    if (!job || typeof job !== 'object' ||
      Object.keys(job).some(key => !['name', 'command', 'file', 'cron', 'timeoutMs'].includes(key)) ||
      typeof job.name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(job.name) ||
      names.has(job.name) || !Array.isArray(job.command) || !job.command.length ||
      job.command.some((arg: unknown) => typeof arg !== 'string' || arg.includes('\0')) || !job.command[0]) {
      throw new Error('Invalid job: unique name and nonempty command argv required');
    }
    names.add(job.name);
    if (job.timeoutMs !== undefined &&
      (!Number.isInteger(job.timeoutMs) || job.timeoutMs < 1 || job.timeoutMs > 2_147_483_647)) {
      throw new Error(`Invalid timeoutMs for ${job.name}: expected an integer from 1 to 2147483647`);
    }
    if (job.file !== undefined) {
      if (!job.file || Object.keys(job.file).some(key => !['pattern', 'events'].includes(key)) ||
        typeof job.file.pattern !== 'string' || !Array.isArray(job.file.events) ||
        !job.file.events.length || job.file.events.some((event: unknown) =>
          typeof event !== 'string' || !['create', 'update', 'delete'].includes(event))) {
        throw new Error(`Invalid file trigger: ${job.name}`);
      }
      new RegExp(job.file.pattern);
    }
    if (job.cron !== undefined) {
      if (typeof job.cron !== 'string') throw new Error(`Invalid cron: ${job.name}`);
      // No timezone override: Croner uses the runner's local system timezone.
      new Cron(job.cron, { paused: true }).stop();
    }
  }
  return jobs;
}

export async function readJobs(root: string): Promise<string> {
  const path = join(root, 'nanosync-jobs.yaml');
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size > 65_536) {
    throw new Error('Job config must be a regular file of at most 64 KiB');
  }
  return readFile(path, 'utf8');
}

// shortcut: snapshots miss intermediate file changes; use an event journal when every transition must be delivered.
export async function fileSnapshot(root: string, prefix = ''): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      for (const [child, stamp] of await fileSnapshot(root, path)) result.set(child, stamp);
    } else if (entry.isFile()) {
      const stat = await lstat(join(root, path), { bigint: true });
      result.set(path, `${stat.mtimeNs}:${stat.ctimeNs}:${stat.size}`);
    }
  }
  return result;
}

export function fileChanges(
  before: Map<string, string>, after: Map<string, string>,
): { path: string; event: FileEvent }[] {
  const changes: { path: string; event: FileEvent }[] = [];
  for (const [path, stamp] of after) {
    if (!before.has(path)) changes.push({ path, event: 'create' });
    else if (before.get(path) !== stamp) changes.push({ path, event: 'update' });
  }
  for (const path of before.keys()) if (!after.has(path)) changes.push({ path, event: 'delete' });
  return changes;
}

export interface JobConnection { baseUrl: string; token: string; vaultId: string; group: string }
export function jobRequest(
  connection: JobConnection, action: string, body: Record<string, unknown>, signal?: AbortSignal,
): Promise<any> {
  const timeout = AbortSignal.timeout(5_000);
  return api(connection.baseUrl, `/v1/jobs/${action}`, {
    method: 'POST', headers: { 'x-nanosync-vault-id': connection.vaultId },
    body: JSON.stringify({ ...body, group: connection.group }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  }, connection.token);
}

function killProcessGroup(child: ChildProcess): void {
  if (!child.pid) return;
  try { process.kill(-child.pid, 'SIGKILL'); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error; }
}

export async function runJobs(options: JobConnection & {
  root: string; approved: string; signal: AbortSignal; json?: boolean;
  report: (message: string) => void;
}, timers: {
  setTimeout: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (timer: ReturnType<typeof setTimeout>) => void;
} = { setTimeout, clearTimeout }): Promise<void> {
  const { root, approved, report } = options;
  const groups = parseJobs(approved);
  if (!Object.hasOwn(groups, options.group)) throw new Error(`Unknown job group: ${options.group}`);
  const jobs = groups[options.group]!;
  const requireApproval = async () => {
    if (await readJobs(root) !== approved) {
      throw new Error('Job configuration changed; review it and run nanosync job approve again');
    }
  };
  await requireApproval();
  const fileJobs = jobs.filter(job => job.file);
  let snapshot = fileJobs.length ? await fileSnapshot(root) : new Map<string, string>();
  const cancellation = new AbortController();
  const signal = AbortSignal.any([options.signal, cancellation.signal]);
  const { lease } = await jobRequest(options, 'claim', { jobs: jobs.map(job => job.name) }, signal);
  const children = new Map<ChildProcess, Promise<void>>();
  const schedules: Cron[] = [];
  let active = true;
  let heartbeatTimer: ReturnType<typeof setTimeout> | undefined;
  let heartbeatRequest: Promise<void> | undefined;
  const stopped = Promise.withResolvers<void>();

  const stop = () => {
    active = false;
    stopped.resolve();
    cancellation.abort();
    if (heartbeatTimer !== undefined) timers.clearTimeout(heartbeatTimer);

    for (const schedule of schedules) schedule.stop();
    for (const child of children.keys()) killProcessGroup(child);
  };
  options.signal.addEventListener('abort', stop, { once: true });
  if (options.signal.aborted) stop();
  const execute = async (job: Job, event: string, path = '') => {
    await requireApproval();
    if (!active || signal.aborted) return;
    await jobRequest(options, 'heartbeat', { lease }, signal);
    if (!active || signal.aborted) return;
    const child = spawn(job.command[0]!, job.command.slice(1), {
      cwd: root, stdio: ['ignore', options.json ? 2 : 'inherit', 'inherit'], detached: true,
      env: { ...process.env, NANOSYNC_JOB: job.name, NANOSYNC_EVENT: event, NANOSYNC_PATH: path },
    });
    const timeout = job.timeoutMs === undefined ? undefined : timers.setTimeout(() => {
      report(`Job ${job.name} timed out after ${job.timeoutMs}ms`);
      killProcessGroup(child);
    }, job.timeoutMs);
    const exited = new Promise<void>(resolve => {
      child.once('error', error => report(`Job ${job.name} failed to start: ${error.message}`));
      child.once('close', code => {
        if (timeout !== undefined) timers.clearTimeout(timeout);
        children.delete(child);
        report(`Job ${job.name} exited with code ${code}`);
        resolve();
      });
    });
    children.set(child, exited);
    report(`Started job ${job.name} (${event})`);
  };
  try {
    if (!active) return;
    await jobRequest(options, 'heartbeat', { lease }, signal);
    if (!active) return;
    const heartbeatFailure = new Promise<never>((_resolve, reject) => {
      const renew = () => {
        heartbeatRequest = (async () => {
          await requireApproval();
          if (!active) return;
          await jobRequest(options, 'heartbeat', { lease }, signal);
          if (active) heartbeatTimer = timers.setTimeout(renew, 1_000);
        })().catch(error => { reject(error); stop(); });
      };
      heartbeatTimer = timers.setTimeout(renew, 1_000);
    });
    for (const job of jobs) if (job.cron) schedules.push(new Cron(job.cron, () => {
      void execute(job, 'cron').catch(error => { report(String(error)); stop(); });
    }));
    const scanFiles = async () => {
      if (!active || !fileJobs.length) return;
      const next = await fileSnapshot(root);
      if (!active) return;
      for (const change of fileChanges(snapshot, next)) {
        for (const job of fileJobs) {
          if (!job.file?.events.includes(change.event)) continue;
          if (new RegExp(job.file.pattern).test(change.path)) await execute(job, change.event, change.path);
        }
      }
      snapshot = next;
    };
    const watch = async () => {
      while (active && !signal.aborted) {
        await requireApproval();
        const { triggers } = await jobRequest(options, 'poll', { lease }, signal);
        if (!active) return;
        for (const trigger of triggers) {
          const job = jobs.find(candidate => candidate.name === trigger.name);
          if (job) await execute(job, 'manual');
        }
        await scanFiles();
        await delay(1_000, undefined, { signal });
      }
    };
    await Promise.race([watch(), heartbeatFailure, stopped.promise]);
  } catch (error) {
    if (!options.signal.aborted) throw error;
  } finally {
    stop();
    options.signal.removeEventListener('abort', stop);
    await heartbeatRequest;
    await Promise.all(children.values());
    try { await jobRequest(options, 'release', { lease }); }
    catch (error) { report(`Runner release failed (lease will expire): ${String(error)}`); }
  }
}
