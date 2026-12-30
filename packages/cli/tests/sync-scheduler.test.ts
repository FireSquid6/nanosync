import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SyncResult } from "@nanosync/sync-core";
import { fileSyncScheduleStore, SyncScheduler, type SavedSyncSchedule, type SyncScheduleStore } from "../src/sync-scheduler.ts";

const directories: string[] = [];
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});
function directory(): string {
  const path = mkdtempSync(join(tmpdir(), "nanosync-scheduler-"));
  directories.push(path);
  return path;
}
const result = (sequence: number): SyncResult => ({ revisionId: `revision-${sequence}`, sequence });
function fixture(store?: SyncScheduleStore) {
  let saved: Record<string, SavedSyncSchedule> = {};
  const memory: SyncScheduleStore = {
    load: () => structuredClone(saved),
    save: points => { saved = structuredClone(points); },
  };
  let now = 100;
  const calls: { id: string; pending: ReturnType<typeof Promise.withResolvers<SyncResult>> }[] = [];
  const scheduler = new SyncScheduler({ store: store ?? memory, now: () => now, pollMs: 100,
    run: id => {
      const pending = Promise.withResolvers<SyncResult>();
      calls.push({ id, pending });
      return pending.promise;
    } });
  return { scheduler, calls, store: store ?? memory, advance: (time: number) => { now = time; } };
}

test("Sync Now on paused points serializes and shares exactly one follow-up result", async () => {
  const { scheduler, calls, advance } = fixture();
  expect(scheduler.add("point").paused).toBe(true);
  const first = scheduler.syncNow("point");
  const second = scheduler.syncNow("point");
  const third = scheduler.syncNow("point");
  expect(second).toBe(third);
  expect(second).not.toBe(first);
  expect(calls).toHaveLength(1);
  expect(scheduler.status("point")).toMatchObject({ status: "running", paused: true });
  advance(200);
  calls[0]!.pending.resolve(result(1));
  expect(await first).toEqual(result(1));
  expect(calls).toHaveLength(2);
  expect(scheduler.status("point").lastSuccess).toBe(200);
  const fourth = scheduler.syncNow("point");
  calls[1]!.pending.resolve(result(2));
  expect(await second).toEqual(result(2));
  expect(await third).toEqual(result(2));
  expect(calls).toHaveLength(3);
  calls[2]!.pending.resolve(result(3));
  expect(await fourth).toEqual(result(3));
  expect(scheduler.status("point")).toMatchObject({ status: "paused", running: false, paused: true });
  await scheduler.stop();
});

test("existing points default paused, new points enable, pause/resume and last success survive restart", async () => {
  const path = directory(), store = fileSyncScheduleStore(path);
  const { scheduler, calls, advance } = fixture(store);
  scheduler.add("existing");
  scheduler.add("new", { enabled: true });
  expect(calls.map(call => call.id)).toEqual(["new"]);
  scheduler.pause("new");
  advance(250);
  calls[0]!.pending.resolve(result(1));
  await scheduler.stop();
  const restarted = fixture(fileSyncScheduleStore(path));
  expect(restarted.scheduler.add("existing").paused).toBe(true);
  expect(restarted.scheduler.add("new", { enabled: true })).toMatchObject({ paused: true, lastSuccess: 250 });
  expect(restarted.calls).toHaveLength(0);
  restarted.scheduler.resume("existing");
  restarted.calls[0]!.pending.resolve(result(2));
  await restarted.scheduler.stop();
  const again = fixture(fileSyncScheduleStore(path));
  expect(again.scheduler.add("existing").paused).toBe(false);
  again.calls[0]!.pending.resolve(result(3));
  await again.scheduler.stop();
  expect(statSync(join(path, "sync-schedule.json")).mode & 0o777).toBe(0o600);
});

test("poll and local edit hints schedule only enabled points; pause drops automatic but not manual follow-up", async () => {
  const { scheduler, calls, advance } = fixture();
  scheduler.add("paused");
  scheduler.add("enabled", { enabled: true });
  scheduler.changed("paused");
  scheduler.changed("enabled");
  scheduler.pause("enabled");
  calls[0]!.pending.resolve(result(1));
  await calls[0]!.pending.promise;
  expect(calls).toHaveLength(1);
  scheduler.resume("enabled");
  const queued = scheduler.syncNow("enabled");
  scheduler.pause("enabled");
  calls[1]!.pending.resolve(result(2));
  await calls[1]!.pending.promise;
  expect(calls).toHaveLength(3);
  calls[2]!.pending.resolve(result(3));
  await queued;
  scheduler.resume("enabled");
  calls[3]!.pending.resolve(result(4));
  await calls[3]!.pending.promise;
  advance(199);
  scheduler.tick();
  expect(calls).toHaveLength(4);
  advance(200);
  scheduler.tick();
  expect(calls).toHaveLength(5);
  calls[4]!.pending.resolve(result(5));
  await scheduler.stop();
});

test("a long poll stays idle and never delays local edits or shutdown", async () => {
  let now = 0, runs = 0;
  const checks: AbortSignal[] = [];
  const scheduler = new SyncScheduler({ now: () => now,
    store: { load: () => ({}), save() {} },
    run: async () => result(++runs),
    head: (_id, signal, sequence) => {
      expect(sequence).toBe(runs);
      checks.push(signal);
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    },
  });
  scheduler.add('point');
  scheduler.resume('point');
  await Promise.resolve();
  now += 5000;
  scheduler.tick();
  expect(scheduler.status('point').running).toBe(false);
  scheduler.changed('point');
  expect(checks[0]?.aborted).toBe(true);
  expect(await scheduler.syncNow('point')).toEqual(result(2));
  now += 5000;
  scheduler.tick();
  await scheduler.stop();
  expect(checks[1]?.aborted).toBe(true);
});

test("idle head checks skip full scans until the recovery scan is due or the server advances", async () => {
  let now = 100;
  let remoteHead = result(1);
  let runs = 0, polls = 0, writes = 0;
  const scheduler = new SyncScheduler({ now: () => now, pollMs: 100,
    store: { load: () => ({}), save: () => { writes++; } },
    head: async () => { polls++; return remoteHead; },
    run: async () => { runs++; return remoteHead; },
  });
  scheduler.add("point", { enabled: true });
  await Promise.resolve();
  const initialWrites = writes;
  now = 200;
  scheduler.tick();
  await Promise.resolve();
  expect({ runs, polls, writes }).toEqual({ runs: 1, polls: 1, writes: initialWrites });
  expect(scheduler.status("point").lastSuccess).toBe(100);

  now = 300;
  remoteHead = { ...remoteHead, sequence: 2 };
  scheduler.tick();
  await Promise.resolve();
  await Promise.resolve();
  expect({ runs, polls }).toEqual({ runs: 2, polls: 2 });

  now = 60_300;
  scheduler.tick();
  await Promise.resolve();
  expect({ runs, polls }).toEqual({ runs: 3, polls: 2 });
  await scheduler.stop();
});

test("a failed full pass is retried even if the remote head did not change", async () => {
  let now = 100;
  let runs = 0, polls = 0;
  const scheduler = new SyncScheduler({ now: () => now, pollMs: 100,
    store: { load: () => ({}), save: () => {} },
    head: async () => { polls++; return result(1); },
    run: async () => {
      if (++runs === 2) throw new Error("interrupted full pass");
      return result(1);
    },
  });
  scheduler.add("point", { enabled: true });
  await Promise.resolve();
  await expect(scheduler.syncNow("point")).rejects.toThrow("interrupted full pass");
  now = 200;
  scheduler.tick();
  await Promise.resolve();
  expect({ runs, polls }).toEqual({ runs: 3, polls: 0 });
  expect(scheduler.status("point").error).toBeNull();
  await scheduler.stop();
});

test("a watcher event or Sync Now during an unchanged head check forces a full follow-up", async () => {
  let now = 100, runs = 0;
  const head = Promise.withResolvers<SyncResult>();
  const scheduler = new SyncScheduler({ now: () => now, pollMs: 100,
    store: { load: () => ({}), save: () => {} },
    head: () => head.promise,
    run: async () => result(++runs),
  });
  scheduler.add("point", { enabled: true });
  await Promise.resolve();
  now = 200;
  scheduler.tick();
  scheduler.changed("point");
  const manual = scheduler.syncNow("point");
  head.resolve(result(1));
  expect(await manual).toEqual(result(2));
  expect(runs).toBe(2);
  await scheduler.stop();
});

test("one failure does not block other points or its queued retry, and errors cannot leak secrets", async () => {
  const { scheduler, calls } = fixture();
  scheduler.add("broken"); scheduler.add("healthy");
  const broken = scheduler.syncNow("broken");
  const retry = scheduler.syncNow("broken");
  const healthy = scheduler.syncNow("healthy");
  calls[0]!.pending.reject(new Error("VAULT_DELETED token=secret"));
  await expect(broken).rejects.toThrow("VAULT_DELETED");
  expect(calls.map(call => call.id)).toEqual(["broken", "healthy", "broken"]);
  expect(JSON.stringify(scheduler.list())).not.toContain("secret");
  calls[1]!.pending.resolve(result(1));
  expect(await healthy).toEqual(result(1));
  calls[2]!.pending.resolve(result(2));
  await retry;
  expect(scheduler.status("broken").error).toBeNull();
  scheduler.resume("broken");
  calls[3]!.pending.reject(new Error("offline"));
  await calls[3]!.pending.promise.catch(() => {});
  expect(scheduler.status("broken")).toMatchObject({ status: "error", lastSuccess: 100 });
  await scheduler.stop();
});

test("removal drains active work, rejects queued requests and restores scheduling if disconnect refuses", async () => {
  const { scheduler, calls } = fixture();
  scheduler.add("point");
  const active = scheduler.syncNow("point");
  const queued = scheduler.syncNow("point");
  let actionCalled = false;
  const removal = scheduler.remove("point", async () => {
    actionCalled = true;
    throw new Error("unsynced work");
  });
  expect(actionCalled).toBe(false);
  await expect(queued).rejects.toThrow("removed");
  await expect(scheduler.syncNow("point")).rejects.toThrow("removed");
  expect(() => scheduler.resume("point")).toThrow("removed");
  calls[0]!.pending.resolve(result(1));
  await active;
  await expect(removal).rejects.toThrow("unsynced work");
  expect(actionCalled).toBe(true);
  expect(scheduler.status("point").paused).toBe(true);
  const next = scheduler.syncNow("point");
  calls[1]!.pending.resolve(result(2));
  await next;
  await scheduler.remove("point", async () => {});
  expect(scheduler.list()).toEqual([]);
  expect(() => scheduler.status("point")).toThrow("unknown");
  await scheduler.stop();
});

test("batch removal drains all points and an atomic validation refusal preserves every point", async () => {
  const { scheduler, calls, store } = fixture();
  scheduler.add("first");
  scheduler.add("second", { enabled: true });
  const first = scheduler.syncNow("first");
  let validated = false;
  const removal = scheduler.remove(["first", "second"], async () => {
    validated = true;
    throw new Error("unsynced second point");
  });
  calls[1]!.pending.resolve(result(1));
  await first;
  expect(validated).toBe(false);
  await expect(scheduler.syncNow("second")).rejects.toThrow("removed");
  calls[0]!.pending.resolve(result(2));
  await expect(removal).rejects.toThrow("unsynced second point");
  expect(scheduler.list().map(point => point.paused)).toEqual([true, false]);
  expect(Object.keys(store.load()).sort()).toEqual(["first", "second"]);
  await scheduler.remove(["first", "second"], async () => {});
  expect(scheduler.list()).toEqual([]);
  expect(store.load()).toEqual({});
  await scheduler.stop();
});

test("invalid batch removal leaves valid points available", async () => {
  const { scheduler, calls } = fixture();
  scheduler.add("point");
  await expect(scheduler.remove(["point", "unknown"], async () => {})).rejects.toThrow("unknown");
  const pass = scheduler.syncNow("point");
  calls[0]!.pending.resolve(result(1));
  await pass;
  await scheduler.stop();
});

test("shutdown cancellation aborts active work before draining without exposing cancellation as success", async () => {
  const pending = Promise.withResolvers<SyncResult>();
  const cancelled: string[] = [];
  const scheduler = new SyncScheduler({
    store: { load: () => ({}), save: () => {} }, run: () => pending.promise,
    cancel: id => { cancelled.push(id); pending.reject(new Error("aborted")); },
  });
  scheduler.add("point", { enabled: true });
  await scheduler.stop();
  expect(cancelled).toEqual(["point"]);
  expect(scheduler.status("point")).toMatchObject({ running: false, lastSuccess: null });
});

test("shutdown drops queued work, drains active passes, and does not change saved pause settings", async () => {
  const { scheduler, calls, store } = fixture();
  scheduler.add("point", { enabled: true });
  const queued = scheduler.syncNow("point");
  const stopped = scheduler.stop();
  await expect(queued).rejects.toThrow("stopped");
  await expect(scheduler.syncNow("point")).rejects.toThrow("stopped");
  expect(() => scheduler.add("late")).toThrow("stopped");
  calls[0]!.pending.resolve(result(1));
  await stopped;
  expect(calls).toHaveLength(1);
  expect(store.load().point?.paused).toBe(false);
});

test("persistence failures leave pause/resume settings unchanged and surface sync status errors", async () => {
  let fail = false;
  const store: SyncScheduleStore = { load: () => ({}), save: () => { if (fail) throw new Error("disk full"); } };
  const { scheduler, calls } = fixture(store);
  scheduler.add("point");
  fail = true;
  expect(() => scheduler.resume("point")).toThrow("disk full");
  expect(scheduler.status("point").paused).toBe(true);
  const pass = scheduler.syncNow("point");
  calls[0]!.pending.resolve(result(1));
  await expect(pass).rejects.toThrow("disk full");
  expect(scheduler.status("point")).toMatchObject({ lastSuccess: null, error: expect.any(String) });
  await scheduler.stop();
});

test("file store refuses malformed and symlink state without overwriting it", () => {
  const path = directory(), state = join(path, "sync-schedule.json");
  writeFileSync(state, '{"point":{"paused":"false","lastSuccess":null}}', { mode: 0o600 });
  expect(() => fixture(fileSyncScheduleStore(path))).toThrow("invalid sync schedule");
  expect(readFileSync(state, "utf8")).toContain('"false"');
  rmSync(state);
  const target = join(path, "target");
  writeFileSync(target, "{}", { mode: 0o600 });
  symlinkSync(target, state);
  expect(() => fixture(fileSyncScheduleStore(path))).toThrow();
  expect(readFileSync(target, "utf8")).toBe("{}");
});
