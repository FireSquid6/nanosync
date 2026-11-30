import { afterEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDeviceId, parsePrincipalId, parseVaultId } from "@nanosync/protocol";
import { ObjectCatalogRepository, RevisionRepository, ServerMetadataDatabase } from "@nanosync/server-metadata";
import { LocalFilesystem } from "@nanosync/server-object-storage";
import { createServerHandler, JobCoordinator, MAX_JOB_QUEUE } from "../src/index.ts";

const context = {
  principalId: parsePrincipalId("323e4567-e89b-12d3-a456-426614174000"),
  deviceId: parseDeviceId("223e4567-e89b-12d3-a456-426614174000"),
  vaultId: parseVaultId("123e4567-e89b-12d3-a456-426614174000"),
};

test("a new claim kicks the previous runner and binds the lease to its device and vault", () => {
  const jobs = new JobCoordinator();
  const first = jobs.claim(context, ["backup"]).lease;
  const other = { ...context, deviceId: parseDeviceId("423e4567-e89b-12d3-a456-426614174000") };
  const second = jobs.claim(other, ["backup"]).lease;
  expect(second).not.toBe(first);
  expect(() => jobs.heartbeat(context, first)).toThrow("Lease is stale");
  expect(() => jobs.poll(context, second)).toThrow("Lease is stale");
  expect(() => jobs.release({ ...other, vaultId: parseVaultId("523e4567-e89b-12d3-a456-426614174000") }, second)).toThrow("Lease is stale");
  expect(jobs.heartbeat(other, second)).toEqual({});
  expect(jobs.release(other, second)).toEqual({});
  expect(() => jobs.poll(other, second)).toThrow("Lease is stale");
});

test("heartbeat extends a live lease but never revives it at the 30 second boundary", () => {
  let now = 0;
  const jobs = new JobCoordinator(() => now);
  const { lease } = jobs.claim(context, ["backup"]);
  now = 29_999;
  expect(jobs.heartbeat(context, lease)).toEqual({});
  now = 59_998;
  expect(jobs.poll(context, lease)).toEqual({ triggers: [] });
  now = 59_999;
  expect(() => jobs.heartbeat(context, lease)).toThrow("Lease is stale");
  expect(() => jobs.poll(context, lease)).toThrow("Lease is stale");
  expect(() => jobs.release(context, lease)).toThrow("Lease is stale");
});

test("any authorized device can enqueue, polling dequeues matching names only and vaults stay isolated", () => {
  let now = 0;
  const jobs = new JobCoordinator(() => now);
  const client = { ...context, deviceId: parseDeviceId("423e4567-e89b-12d3-a456-426614174000") };
  jobs.trigger(client, "backup");
  jobs.trigger(client, "cleanup");
  const { lease } = jobs.claim(context, ["backup"]);
  const result = jobs.poll(context, lease);
  expect(result.triggers).toHaveLength(1);
  expect(result.triggers[0]).toMatchObject({ name: "backup", id: expect.any(String) });
  expect(jobs.poll(context, lease)).toEqual({ triggers: [] });
  now = 30_000;
  jobs.trigger(client, "backup"); // Expiry is also enforced on manual triggers.
  expect(() => jobs.poll(context, lease)).toThrow("Lease is stale");
  const replacement = jobs.claim(client, ["backup", "cleanup"]).lease;
  expect(jobs.poll(client, replacement).triggers.map(trigger => trigger.name)).toEqual(["cleanup", "backup"]);
  const otherVault = { ...context, vaultId: parseVaultId("523e4567-e89b-12d3-a456-426614174000") };
  const otherLease = jobs.claim(otherVault, ["backup"]).lease;
  expect(jobs.poll(otherVault, otherLease)).toEqual({ triggers: [] });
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
async function body(response: Response): Promise<any> { return response.json(); }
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
      return { ...context, deviceId: request.headers.get("device") ?? context.deviceId, vaultId: request.headers.get("vault") ?? context.vaultId };
    },
  });
  return {
    setTime: (time: number) => { now = time; },
    request: (action: string, body: unknown, headers: Record<string, string> = {}, method = "POST") => handle(new Request(`http://local/v1/jobs/${action}`, {
      method, headers: { "content-type": "application/json", ...headers },
      ...(method === "GET" ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
    })),
  };
}

test("job HTTP routes authorize, bind leases, expire and return the specified response shapes", async () => {
  const server = setup();
  expect((await setup(false).request("claim", { jobs: [] })).status).toBe(401);
  const claim = await server.request("claim", { jobs: ["backup"] });
  expect(claim.status).toBe(200);
  const { lease } = await body(claim);
  expect(await (await server.request("trigger", { name: "backup" }, { device: "423e4567-e89b-12d3-a456-426614174000" })).json()).toEqual({});
  for (const action of ["heartbeat", "poll", "release"]) {
    for (const headers of [{ device: "423e4567-e89b-12d3-a456-426614174000" }, { vault: "523e4567-e89b-12d3-a456-426614174000" }] as Record<string, string>[]) {
      const response = await server.request(action, { lease }, headers);
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ code: "CONFLICT" });
    }
  }
  expect(await (await server.request("heartbeat", { lease })).json()).toEqual({});
  const result = await body(await server.request("poll", { lease }));
  expect(result.triggers).toEqual([{ id: expect.any(String), name: "backup" }]);
  expect(await (await server.request("poll", { lease })).json()).toEqual({ triggers: [] });
  server.setTime(30_000);
  expect((await server.request("heartbeat", { lease })).status).toBe(409);
  const replacement = await body(await server.request("claim", { jobs: [] }));
  expect(await (await server.request("release", replacement)).json()).toEqual({});
  expect((await server.request("poll", replacement)).status).toBe(409);
});

test("job HTTP validation bounds JSON, names, registered jobs and the pending queue", async () => {
  const server = setup();
  for (const body of [null, [], {}, { jobs: "backup" }, { jobs: [""] }, { jobs: ["a/b"] }, { jobs: ["x".repeat(129)] }, { jobs: Array(101).fill("backup") }, { jobs: [], extra: true }]) {
    expect((await server.request("claim", body)).status).toBe(400);
  }
  for (const name of ["", "../backup", "white space", "é", 42, null]) expect((await server.request("trigger", { name })).status).toBe(400);
  expect((await server.request("claim", '{"jobs":[],"jobs":[]}')).status).toBe(400);
  expect((await server.request("claim", "{" )).status).toBe(400);
  expect((await server.request("claim", " ".repeat(16_385))).status).toBe(413);
  expect((await server.request("claim", { jobs: [] }, {}, "GET")).status).toBe(405);
  expect((await server.request("unknown", {})).status).toBe(404);
  for (const action of ["heartbeat", "release", "poll"]) expect((await server.request(action, { lease: 42 })).status).toBe(400);
  for (let index = 0; index < MAX_JOB_QUEUE; index++) expect((await server.request("trigger", { name: "backup" })).status).toBe(200);
  expect((await server.request("trigger", { name: "backup" })).status).toBe(429);
  const { lease } = await body(await server.request("claim", { jobs: ["backup"] }));
  expect((await body(await server.request("poll", { lease }))).triggers).toHaveLength(100);
  expect((await server.request("trigger", { name: "backup" })).status).toBe(200);
});
