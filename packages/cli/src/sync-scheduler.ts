import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Head, SyncResult } from "@nanosync/sync-core";
import { privateDirectory, secureCreate, secureRead, secureReplace } from "./security.ts";

export interface SavedSyncSchedule {
  paused: boolean;
  lastSuccess: number | null;
}
export interface SyncScheduleStore {
  load(): Record<string, SavedSyncSchedule>;
  save(points: Record<string, SavedSyncSchedule>): void;
}

/** Filesystem adapter; scheduling itself needs only the synchronous store contract. */
export function fileSyncScheduleStore(stateDirectory: string): SyncScheduleStore {
  const path = join(privateDirectory(stateDirectory), "sync-schedule.json");
  return {
    load() {
      if (!existsSync(path)) return {};
      const value: unknown = JSON.parse(secureRead(path, 1_000_000).toString("utf8"));
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid sync schedule");
      for (const point of Object.values(value)) {
        if (!point || typeof point !== "object" || Object.keys(point).length !== 2 ||
            typeof point.paused !== "boolean" || !(point.lastSuccess === null ||
              (Number.isSafeInteger(point.lastSuccess) && point.lastSuccess >= 0))) {
          throw new Error("invalid sync schedule");
        }
      }
      return value as Record<string, SavedSyncSchedule>;
    },
    save(points) {
      const text = JSON.stringify(points);
      if (Buffer.byteLength(text) > 1_000_000) throw new Error("sync schedule too large");
      if (existsSync(path)) secureReplace(path, text);
      else secureCreate(path, text);
    },
  };
}

export interface SyncPointStatus extends SavedSyncSchedule {
  connectionId: string;
  running: boolean;
  status: "running" | "paused" | "error" | "idle";
  error: string | null;
}
const FULL_SCAN_MS = 60_000;

interface Request {
  promise: Promise<SyncResult>;
  resolve(result: SyncResult): void;
  reject(error: unknown): void;
  manual: boolean;
  poll: boolean;
}
interface Point extends SavedSyncSchedule {
  connectionId: string;
  error: string | null;
  nextPoll: number;
  lastFull?: SyncResult;
  active?: Request;
  checking?: AbortController;
  queued?: Request;
  removing: boolean;
}
export interface SyncSchedulerOptions {
  store: SyncScheduleStore;
  run(connectionId: string): Promise<SyncResult>;
  head?(connectionId: string, signal: AbortSignal, waitForChangeFrom?: number): Promise<Head>;
  cancel?(connectionId: string): void | Promise<void>;
  now?: () => number;
  pollMs?: number;
}

function request(manual: boolean, poll = false): Request {
  const pending = Promise.withResolvers<SyncResult>();
  // Automatic requests have no caller; failures remain visible in point status.
  void pending.promise.catch(() => {});
  return { ...pending, manual, poll };
}

export class SyncScheduler {
  private readonly points = new Map<string, Point>();
  private readonly saved: Record<string, SavedSyncSchedule>;
  private readonly now: () => number;
  private readonly pollMs: number;
  private stopped = false;

  constructor(private readonly options: SyncSchedulerOptions) {
    this.now = options.now ?? Date.now;
    this.pollMs = options.pollMs ?? 5_000;
    if (!Number.isSafeInteger(this.pollMs) || this.pollMs < 100) throw new Error("invalid poll interval");
    this.saved = options.store.load();
  }

  add(connectionId: string, options: { enabled?: boolean } = {}): SyncPointStatus {
    if (this.stopped) throw new Error("sync scheduler stopped");
    if (!connectionId || connectionId === "__proto__" || connectionId === "constructor" || connectionId === "prototype") {
      throw new Error("invalid connection ID");
    }
    if (this.points.has(connectionId)) throw new Error("sync point already scheduled");
    const saved = Object.hasOwn(this.saved, connectionId) ? this.saved[connectionId] : undefined;
    const point: Point = { connectionId, paused: saved?.paused ?? !options.enabled,
      lastSuccess: saved?.lastSuccess ?? null, error: null, nextPoll: this.now(), removing: false };
    this.persist(point);
    this.points.set(connectionId, point);
    if (!point.paused) this.enqueue(point, false);
    return this.status(connectionId);
  }

  status(connectionId: string): SyncPointStatus {
    const point = this.point(connectionId);
    const running = !!point.active && !point.checking;
    return { connectionId, paused: point.paused, lastSuccess: point.lastSuccess,
      running, error: point.error,
      status: running ? "running" : point.paused ? "paused" : point.error ? "error" : "idle" };
  }

  list(): SyncPointStatus[] { return [...this.points.keys()].map(id => this.status(id)); }

  pause(connectionId: string): SyncPointStatus {
    const point = this.available(connectionId);
    this.persist({ ...point, paused: true });
    point.paused = true;
    point.checking?.abort();
    if (point.queued && !point.queued.manual) this.cancelQueued(point, "sync point paused");
    return this.status(connectionId);
  }

  resume(connectionId: string): SyncPointStatus {
    const point = this.available(connectionId);
    this.persist({ ...point, paused: false });
    const wasPaused = point.paused;
    point.paused = false;
    if (wasPaused) this.enqueue(point, false);
    return this.status(connectionId);
  }

  syncNow(connectionId: string): Promise<SyncResult> {
    try { return this.enqueue(this.available(connectionId), true); }
    catch (error) { return Promise.reject(error); }
  }

  /** Call from the host's filesystem observer; polling also catches missed events. */
  changed(connectionId: string): void {
    const point = this.available(connectionId);
    if (!point.paused) this.enqueue(point, false);
  }

  /** The host owns timers so scheduler tests and other platform adapters need no real clock. */
  tick(): void {
    if (this.stopped) return;
    const now = this.now();
    for (const point of this.points.values()) {
      if (!point.paused && !point.removing && !point.active && now >= point.nextPoll) {
        this.start(point, request(false, true));
      }
    }
  }

  async remove(connectionIds: string | string[], action: () => Promise<void>): Promise<void> {
    const ids = [...new Set(typeof connectionIds === "string" ? [connectionIds] : connectionIds)];
    const points = ids.map(id => this.available(id));
    for (const point of points) {
      point.removing = true;
      point.checking?.abort();
      this.cancelQueued(point, "sync point being removed");
    }
    try {
      await Promise.all(points.map(point => point.active?.promise.catch(() => {})));
      await action();
      const saved = { ...this.saved };
      for (const id of ids) delete saved[id];
      this.options.store.save(saved);
      for (const id of ids) {
        delete this.saved[id];
        this.points.delete(id);
      }
    } finally {
      for (const point of points) point.removing = false;
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    const points = [...this.points.values()];
    for (const point of points) {
      point.checking?.abort();
      this.cancelQueued(point, "sync scheduler stopped");
    }
    const cancellations = await Promise.allSettled(points.filter(point => point.active).map(async point => {
      await this.options.cancel?.(point.connectionId);
    }));
    await Promise.all(points.map(point => point.active?.promise.catch(() => {})));
    const failed = cancellations.filter(result => result.status === "rejected");
    if (failed.length) throw new AggregateError(failed.map(result => result.reason), "sync cancellation failed");
  }

  private point(connectionId: string): Point {
    const point = this.points.get(connectionId);
    if (!point) throw new Error("unknown sync point");
    return point;
  }

  private available(connectionId: string): Point {
    if (this.stopped) throw new Error("sync scheduler stopped");
    const point = this.point(connectionId);
    if (point.removing) throw new Error("sync point being removed");
    return point;
  }

  private persist(point: SavedSyncSchedule & { connectionId: string }): void {
    const saved = { paused: point.paused, lastSuccess: point.lastSuccess };
    this.options.store.save({ ...this.saved, [point.connectionId]: saved });
    this.saved[point.connectionId] = saved;
  }

  private enqueue(point: Point, manual: boolean): Promise<SyncResult> {
    if (point.active) {
      point.queued ??= request(manual);
      point.queued.manual ||= manual;
      point.checking?.abort();
      return point.queued.promise;
    }
    const pending = request(manual);
    this.start(point, pending);
    return pending.promise;
  }

  private start(point: Point, pending: Request): void {
    point.active = pending;
    void this.execute(point, pending);
  }

  private async execute(point: Point, pending: Request): Promise<void> {
    const started = this.now();
    let idle = false;
    try {
      const previous = point.lastFull;
      // Only a completed pass in this daemon can authorize skipping journal recovery.
      const scanDue = point.lastSuccess === null || this.now() - point.lastSuccess >= FULL_SCAN_MS;
      if (pending.poll && previous && this.options.head && !scanDue) {
        const check = point.checking = new AbortController();
        const remaining = FULL_SCAN_MS - (started - point.lastSuccess!);
        let head: Head;
        try {
          head = await this.options.head(point.connectionId, check.signal, remaining >= 20_000 ? previous.sequence : undefined);
        } catch (error) {
          if (!check.signal.aborted) throw error;
          pending.resolve(previous);
          return;
        } finally { point.checking = undefined; }
        const unchanged = head.revisionId === previous.revisionId && head.sequence === previous.sequence;
        idle = unchanged;
        if (unchanged || check.signal.aborted || this.stopped || point.paused || point.removing) {
          if (unchanged) point.error = null;
          pending.resolve(previous);
          return;
        }
      }
      point.lastFull = undefined;
      const result = await this.options.run(point.connectionId);
      const lastSuccess = this.now();
      this.persist({ ...point, lastSuccess });
      point.lastSuccess = lastSuccess;
      point.lastFull = result;
      point.error = null;
      pending.resolve(result);
    } catch (error) {
      // Runner errors can contain credentials or server responses; never publish their text.
      point.error = "Synchronization failed; check the connection and retry.";
      pending.reject(error);
    } finally {
      // A long poll already spent the interval waiting. Older servers answer immediately.
      point.nextPoll = (idle ? started : this.now()) + this.pollMs;
      point.active = undefined;
      const queued = point.queued;
      point.queued = undefined;
      if (queued) this.start(point, queued);
    }
  }

  private cancelQueued(point: Point, message: string): void {
    point.queued?.reject(new Error(message));
    point.queued = undefined;
  }
}
