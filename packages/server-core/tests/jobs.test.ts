import { afterEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDeviceId, parsePrincipalId, parseVaultId } from "@nanosync/protocol";
import { ObjectCatalogRepository, RevisionRepository, ServerMetadataDatabase } from "@nanosync/server-metadata";
import { LocalFilesystem } from "@nanosync/server-object-storage";
import { createServerHandler, JobCoordinator, MAX_JOB_QUEUE, MAX_JOB_GROUPS } from "../src/index.ts";

const context = {
  principalId: parsePrincipalId("323e4567-e89b-12d3-a456-426614174000"),
  deviceId: parseDeviceId("223e4567-e89b-12d3-a456-426614174000"),
  vaultId: parseVaultId("123e4567-e89b-12d3-a456-426614174000"),
};
const other = { ...context, deviceId: parseDeviceId("423e4567-e89b-12d3-a456-426614174000") };

test("takeover replaces only the claimed group and leases bind device, vault and group", () => {
  const jobs = new JobCoordinator();
  const first = jobs.claim(context, "build", ["check"]).lease;
  const independent = jobs.claim(context, "reports", ["check"]).lease;
  const second = jobs.claim(other, "build", ["check"]).lease;
  expect(second).not.toBe(first);
  expect(() => jobs.heartbeat(context, "build", first)).toThrow("Lease is stale");
  expect(() => jobs.poll(context, "build", second)).toThrow("Lease is stale");
  expect(() => jobs.poll(other, "reports", second)).toThrow("Lease is stale");
  const otherVault = { ...other, vaultId: parseVaultId("523e4567-e89b-12d3-a456-426614174000") };
  expect(() => jobs.release(otherVault, "build", second)).toThrow("Lease is stale");
  expect(jobs.heartbeat(context, "reports", independent)).toEqual({});
  expect(jobs.heartbeat(other, "build", second)).toEqual({});
  expect(jobs.release(other, "build", second)).toEqual({});
  expect(() => jobs.poll(other, "build", second)).toThrow("Lease is stale");
  expect(jobs.poll(context, "reports", independent)).toEqual({ triggers: [] });
});

test("heartbeat and expiry affect only their own group", () => {
  let now = 0;
  const jobs = new JobCoordinator(() => now);
  const build = jobs.claim(context, "build", ["check"]).lease;
  const reports = jobs.claim(other, "reports", ["check"]).lease;
  now = 29_999;
  expect(jobs.heartbeat(context, "build", build)).toEqual({});
  now = 30_000;
  expect(() => jobs.heartbeat(other, "reports", reports)).toThrow("Lease is stale");
  expect(jobs.poll(context, "build", build)).toEqual({ triggers: [] });
  now = 59_998;
  expect(jobs.poll(context, "build", build)).toEqual({ triggers: [] });
  now = 59_999;
  expect(() => jobs.heartbeat(context, "build", build)).toThrow("Lease is stale");
  expect(() => jobs.poll(context, "build", build)).toThrow("Lease is stale");
  expect(() => jobs.release(context, "build", build)).toThrow("Lease is stale");
});

test("manual queues isolate groups and vaults, preserving offline and unmatched triggers", () => {
  let now = 0;
  const jobs = new JobCoordinator(() => now);
  jobs.trigger(other, "build", "check");
  jobs.trigger(other, "build", "cleanup");
  jobs.trigger(other, "reports", "check");
  const build = jobs.claim(context, "build", ["check"]).lease;
  const reports = jobs.claim(other, "reports", ["check"]).lease;
  expect(jobs.poll(context, "build", build).triggers).toEqual([{ name: "check", id: expect.any(String) }]);
  expect(jobs.poll(context, "build", build)).toEqual({ triggers: [] });
  expect(jobs.poll(other, "reports", reports).triggers).toEqual([{ name: "check", id: expect.any(String) }]);
  now = 30_000;
  jobs.trigger(other, "build", "check");
  expect(() => jobs.poll(context, "build", build)).toThrow("Lease is stale");
  const replacement = jobs.claim(other, "build", ["check", "cleanup"]).lease;
  expect(jobs.poll(other, "build", replacement).triggers.map(trigger => trigger.name)).toEqual(["cleanup", "check"]);
  const otherVault = { ...context, vaultId: parseVaultId("523e4567-e89b-12d3-a456-426614174000") };
  const otherLease = jobs.claim(otherVault, "build", ["check"]).lease;
  expect(jobs.poll(otherVault, "build", otherLease)).toEqual({ triggers: [] });
});

test("group state is bounded per vault and idle groups free capacity", () => {
  let now = 0;
  const jobs = new JobCoordinator(() => now);
  for (let index = 0; index < MAX_JOB_GROUPS; index++) {
    jobs.claim(context, `group${index}`, ["check"]);
  }
  expect(() => jobs.claim(context, "overflow", [])).toThrow("Job group limit reached");
  now = 30_000;
  jobs.trigger(other, "queued", "check");
  expect(jobs.claim(context, "new", [])).toHaveProperty("lease");
  const { lease } = jobs.claim(context, "queued", ["check"]);
  expect(jobs.poll(context, "queued", lease).triggers).toHaveLength(1);
  const otherVault = { ...context, vaultId: parseVaultId("523e4567-e89b-12d3-a456-426614174000") };
  expect(jobs.claim(otherVault, "new", [])).toHaveProperty("lease");
});

const databases: ServerMetadataDatabase[] = [];
const storage: { root: string; filesystem: LocalFilesystem }[] = [];
afterEach(async () => {
  for (const db of databases.splice(0)) db.close();
  for (const { root, filesystem } of storage.splice(0)) {
    await filesystem.existsBatch([]);
    await rm(root, { recursive: true, force: true });
  }
});
function setup(authorized = true) {
  const db = new ServerMetadataDatabase(":memory:");
  databases.push(db);
  const root = mkdtempSync(join(tmpdir(), "nanosync-jobs-"));
  const filesystem = new LocalFilesystem(root);
  storage.push({ root, filesystem });
  let now = 0;
  const handle = createServerHandler({
    filesystem,
    catalog: new ObjectCatalogRepository(db), revisions: new RevisionRepository(db),
    clock: () => now,
    authorize: async request => {
      if (!authorized) throw new Error("unauthorized");
      return { ...context, deviceId: request.headers.get("device") ?? context.deviceId,
        vaultId: request.headers.get("vault") ?? context.vaultId };
    },
  });
  return {
    setTime: (time: number) => { now = time; },
    request: (action: string, body: unknown, headers: Record<string, string> = {}, method = "POST") =>
      handle(new Request(`http://local/v1/jobs/${action}`, {
        method, headers: { "content-type": "application/json", ...headers },
        ...(method === "GET" ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
      })),
  };
}

test("job HTTP routes require authorization and group-scoped leases", async () => {
  const server = setup();
  const claimBody = { group: "build", jobs: ["check"] };
  expect((await setup(false).request("claim", claimBody)).status).toBe(401);
  const claim = await server.request("claim", claimBody);
  expect(claim.status).toBe(200);
  const { lease } = await claim.json() as { lease: string };
  const runner = { group: "build", lease };
  const queued = await server.request("trigger", { group: "build", name: "check" }, { device: other.deviceId });
  expect(await queued.json()).toEqual({});
  for (const action of ["heartbeat", "poll", "release"]) {
    for (const headers of [{ device: other.deviceId }, { vault: "523e4567-e89b-12d3-a456-426614174000" }] as Record<string, string>[]) {
      const response = await server.request(action, runner, headers);
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ code: "CONFLICT" });
    }
    expect((await server.request(action, { ...runner, group: "reports" })).status).toBe(409);
  }
  expect(await (await server.request("heartbeat", runner)).json()).toEqual({});
  expect(await (await server.request("poll", runner)).json()).toEqual({
    triggers: [{ id: expect.any(String), name: "check" }],
  });
  expect(await (await server.request("poll", runner)).json()).toEqual({ triggers: [] });
  server.setTime(30_000);
  expect((await server.request("heartbeat", runner)).status).toBe(409);
  const replacement = await (await server.request("claim", claimBody)).json() as { lease: string };
  expect(await (await server.request("release", { ...replacement, group: "build" })).json()).toEqual({});
  expect((await server.request("poll", { ...replacement, group: "build" })).status).toBe(409);
});

test("job HTTP validation bounds group names, job names, JSON and each group's queue", async () => {
  const server = setup();
  const invalidClaims = [null, [], {}, { jobs: [] }, { group: "build" },
    { group: "build", jobs: "check" }, { group: "build", jobs: [""] },
    { group: "build", jobs: ["a/b"] }, { group: "build", jobs: ["x".repeat(129)] },
    { group: "build", jobs: Array(101).fill("check") }, { group: "build", jobs: [], extra: true }];
  for (const body of invalidClaims) expect((await server.request("claim", body)).status).toBe(400);
  for (const name of ["", "../check", "white space", "é", 42, null, "x".repeat(129)]) {
    expect((await server.request("trigger", { group: "build", name })).status).toBe(400);
    expect((await server.request("claim", { group: name, jobs: [] })).status).toBe(400);
  }
  expect((await server.request("claim", '{"group":"a","group":"b","jobs":[]}')).status).toBe(400);
  expect((await server.request("claim", "{")).status).toBe(400);
  expect((await server.request("claim", " ".repeat(16_385))).status).toBe(413);
  expect((await server.request("claim", {}, {}, "GET")).status).toBe(405);
  expect((await server.request("unknown", {})).status).toBe(404);
  for (const action of ["heartbeat", "release", "poll"]) {
    expect((await server.request(action, { group: "build", lease: 42 })).status).toBe(400);
    expect((await server.request(action, { lease: "0".repeat(36) })).status).toBe(400);
  }
  const trigger = { group: "build", name: "check" };
  for (let index = 0; index < MAX_JOB_QUEUE; index++) {
    expect((await server.request("trigger", trigger)).status).toBe(200);
  }
  expect((await server.request("trigger", trigger)).status).toBe(429);
  expect((await server.request("trigger", { ...trigger, group: "reports" })).status).toBe(200);
  const { lease } = await (await server.request("claim", { group: "build", jobs: ["check"] })).json() as { lease: string };
  const result = await (await server.request("poll", { group: "build", lease })).json() as { triggers: unknown[] };
  expect(result.triggers).toHaveLength(100);
  expect((await server.request("trigger", trigger)).status).toBe(200);
});
