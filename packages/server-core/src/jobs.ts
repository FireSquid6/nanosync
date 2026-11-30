import { randomUUID } from "node:crypto";
import type { AuthorizationContext } from "./object-service.ts";
import { ApiError, json, readStrictJson } from "./http.ts";

export const JOB_LEASE_MS = 30_000;
export const MAX_JOB_QUEUE = 100;
export const MAX_JOB_NAMES = 100;
export const MAX_JOB_JSON_BYTES = 16_384;
export interface JobTrigger { id: string; name: string; }
interface Runner {
  lease: string;
  deviceId: AuthorizationContext["deviceId"];
  principalId: AuthorizationContext["principalId"];
  expiresAt: number;
  jobs: string[];
}
interface VaultJobs { runner?: Runner; triggers: JobTrigger[]; }

export class JobCoordinator {
  // shortcut: coordination is volatile and process-local; use shared persistence before running multiple server processes.
  private readonly vaults = new Map<string, VaultJobs>();
  constructor(private readonly clock: () => number = Date.now) {}

  claim(context: AuthorizationContext, jobs: unknown): { lease: string } {
    if (!Array.isArray(jobs) || jobs.length > MAX_JOB_NAMES) throw malformed("jobs must be an array of at most 100 names");
    jobs.forEach(validateName);
    const state = this.state(context);
    const lease = randomUUID();
    state.runner = { lease, deviceId: context.deviceId, principalId: context.principalId, expiresAt: this.clock() + JOB_LEASE_MS, jobs: [...jobs] };
    return { lease };
  }

  heartbeat(context: AuthorizationContext, lease: unknown): Record<string, never> {
    this.requireRunner(context, lease).expiresAt = this.clock() + JOB_LEASE_MS;
    return {};
  }

  release(context: AuthorizationContext, lease: unknown): Record<string, never> {
    this.requireRunner(context, lease);
    delete this.state(context).runner;
    return {};
  }

  trigger(context: AuthorizationContext, name: unknown): Record<string, never> {
    validateName(name);
    const state = this.state(context);
    if (state.triggers.length >= MAX_JOB_QUEUE) throw new ApiError(429, "RATE_LIMITED", "Job trigger queue is full");
    state.triggers.push({ id: randomUUID(), name });
    return {};
  }

  poll(context: AuthorizationContext, lease: unknown): { triggers: JobTrigger[] } {
    const runner = this.requireRunner(context, lease);
    const state = this.state(context);
    // Offline and unadvertised names stay queued until a runner claims those jobs.
    const triggers = state.triggers.filter(trigger => runner.jobs.includes(trigger.name));
    // Destructive dequeue is at-most-once: a lost response loses these triggers, with no acknowledgement or retry.
    state.triggers = state.triggers.filter(trigger => !runner.jobs.includes(trigger.name));
    return { triggers };
  }

  private state(context: AuthorizationContext): VaultJobs {
    let state = this.vaults.get(context.vaultId);
    if (!state) { state = { triggers: [] }; this.vaults.set(context.vaultId, state); }
    if (state.runner && state.runner.expiresAt <= this.clock()) delete state.runner;
    return state;
  }

  private requireRunner(context: AuthorizationContext, lease: unknown): Runner {
    if (typeof lease !== "string" || !/^[0-9a-f-]{36}$/.test(lease)) throw malformed("lease must be a lease token");
    const runner = this.state(context).runner;
    if (!runner || runner.lease !== lease || runner.deviceId !== context.deviceId || runner.principalId !== context.principalId) {
      throw new ApiError(409, "CONFLICT", "Lease is stale");
    }
    return runner;
  }
}

function malformed(message: string): ApiError { return new ApiError(400, "MALFORMED_REQUEST", message); }
function validateName(name: unknown): asserts name is string {
  if (typeof name !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(name)) throw malformed("Job names must be 1 to 128 ASCII letters, digits, dots, underscores or hyphens, starting with a letter or digit");
}

export async function handleJobRoute(request: Request, pathname: string, context: AuthorizationContext, jobs: JobCoordinator): Promise<Response> {
  const action = pathname.slice("/v1/jobs/".length);
  if (!["claim", "heartbeat", "release", "trigger", "poll"].includes(action)) throw new ApiError(404, "NOT_FOUND", "Route not found");
  if (request.method !== "POST") throw new ApiError(405, "MALFORMED_REQUEST", "Method is not supported for this route", { allow: "POST" });
  const body = await readStrictJson(request, MAX_JOB_JSON_BYTES);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw malformed("A JSON object is required");
  const fields = body as Record<string, unknown>;
  const key = action === "claim" ? "jobs" : action === "trigger" ? "name" : "lease";
  if (Object.keys(fields).length !== 1 || !Object.hasOwn(fields, key)) throw malformed("Unexpected request fields");
  switch (action) {
    case "claim": return json(jobs.claim(context, fields.jobs));
    case "trigger": return json(jobs.trigger(context, fields.name));
    case "heartbeat": return json(jobs.heartbeat(context, fields.lease));
    case "release": return json(jobs.release(context, fields.lease));
    default: return json(jobs.poll(context, fields.lease));
  }
}
