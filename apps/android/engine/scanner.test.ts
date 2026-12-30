import { afterEach, expect, spyOn, test } from "bun:test";
import { linkSync, mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { CHUNK_SIZE } from "@nanosync/protocol";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseManifest } from "../../../packages/sync-core/src/index.ts";
import { Journal } from "./journal.ts";
import { Scanner } from "./scanner.ts";
import { TestHost } from "./host.test-helper.ts";
const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
function defaultFiles(files: string) {
  writeFileSync(join(files, "unchanged"), "known bytes");
  writeFileSync(join(files, "changed"), "old bytes");
}
async function fixture(prepare = defaultFiles) {
  const root = mkdtempSync(join(tmpdir(), "nanosync-scan-reuse-")); roots.push(root);
  const files = join(root, "files"), host = new TestHost(files, join(root, "private"), async () => { throw new Error("unexpected HTTP"); });
  const journal = new Journal(host.runtime.bridge), scanner = new Scanner(host.runtime.bridge, journal), key = new Uint8Array(32).fill(7);
  const device = crypto.randomUUID();
  const genesis = parseManifest({ version: 1, vaultId: crypto.randomUUID(), revisionId: crypto.randomUUID(), parents: [], creatingDeviceId: device,
    entries: [{ id: crypto.randomUUID(), parentId: null, name: "", kind: "directory" }] });
  prepare(files);
  const first = await scanner.plan(genesis, crypto.randomUUID(), device, key); await first.commit(); host.calls = [];
  const known = new Set(first.manifest.entries.flatMap(e => e.chunks?.map(c => c.objectId) ?? []));
  return { files, host, scanner, key, device, prior: first.manifest, known };
}

test("unchanged scans and fully known publication perform native digest guards but no content reads", async () => {
  const e = await fixture();
  const plan = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  expect(plan.manifest.entries).toEqual(e.prior.entries);
  expect(await Array.fromAsync(plan.chunks(e.known))).toEqual([]); await plan.commit();
  expect(e.host.calls.filter(c => c.method === "read")).toHaveLength(0);
  expect(e.host.calls.filter(c => c.method === "digest").map(c => c.args.path)).toContain("unchanged");
  expect(e.host.calls.filter(c => c.method === "digest").map(c => c.args.path)).toContain("changed");
});

test("publishing one changed file does not reread the other known file", async () => {
  const e = await fixture(); writeFileSync(join(e.files, "changed"), "new content");
  const plan = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  expect(e.host.calls.filter(c => c.method === "read").map(c => c.args.path)).toEqual(["changed"]);
  e.host.calls = [];
  expect(await Array.fromAsync(plan.chunks(e.known))).toHaveLength(1);
  expect(e.host.calls.filter(c => c.method === "read")).toHaveLength(0);
  expect(e.host.calls.filter(c => c.method === "digest").map(c => c.args.path)).toEqual(["changed", "changed"]);
  await plan.commit();
});

test("digest renames hash each same-sized file once and reject ambiguous matches on either side", async () => {
  const e = await fixture(files => {
    for (const [name, content] of Object.entries({ first: "aaa", second: "bbb", copied: "ccc", left: "ddd", right: "ddd" }))
      writeFileSync(join(files, name), content);
  });
  for (const [name, content] of Object.entries({ "new-first": "aaa", "new-second": "bbb", "copy-a": "ccc", "copy-b": "ccc", "old-dupes": "ddd" }))
    writeFileSync(join(e.files, name), content);
  // Create the replacements before unlinking so the old file keys cannot be reused.
  for (const name of ["first", "second", "copied", "left", "right"]) rmSync(join(e.files, name));

  const plan = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  const oldId = (name: string) => e.prior.entries.find(entry => entry.name === name)!.id;
  const liveId = (name: string) => plan.manifest.entries.find(entry => entry.kind === "file" && entry.name === name)!.id;
  expect(liveId("new-first")).toBe(oldId("first"));
  expect(liveId("new-second")).toBe(oldId("second"));
  expect([liveId("copy-a"), liveId("copy-b")]).not.toContain(oldId("copied"));
  expect([oldId("left"), oldId("right")]).not.toContain(liveId("old-dupes"));
  const hashed = e.host.calls.filter(c => c.method === "digest").map(c => c.args.path);
  for (const name of ["new-first", "new-second"]) expect(hashed.filter(path => path === name)).toHaveLength(1);
  for (const name of ["copy-a", "copy-b", "old-dupes"]) expect(hashed.filter(path => path === name)).toHaveLength(2);
});

test("a path match leaves the remaining shared file key eligible for a rename", async () => {
  const e = await fixture(files => {
    writeFileSync(join(files, "a"), "same inode");
    linkSync(join(files, "a"), join(files, "b"));
  });
  renameSync(join(e.files, "b"), join(e.files, "c"));
  const plan = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  expect(plan.manifest.entries.find(entry => entry.name === "c")?.id).toBe(e.prior.entries.find(entry => entry.name === "b")?.id);
});

test("nested deletions archive tombstones under the nearest live ancestor", async () => {
  const e = await fixture(files => {
    mkdirSync(join(files, "keep/outer/inner"), { recursive: true });
    writeFileSync(join(files, "keep/outer/inner/one"), "one");
    writeFileSync(join(files, "keep/outer/inner/two"), "two");
  });
  rmSync(join(e.files, "keep/outer"), { recursive: true });
  const plan = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  const parentId = e.prior.entries.find(entry => entry.name === "keep")!.id;
  const deleted = plan.manifest.entries.filter(entry => entry.kind === "tombstone");
  expect(deleted).toHaveLength(4);
  expect(new Set(deleted.map(entry => entry.parentId))).toEqual(new Set([parentId]));
});

test("changed files beyond the shared staging budget use guarded streaming publication", async () => {
  const e = await fixture();
  writeFileSync(join(e.files, "a-staged"), Buffer.alloc(CHUNK_SIZE + 1, 1));
  writeFileSync(join(e.files, "b-overflow"), Buffer.alloc(CHUNK_SIZE + 1, 2));
  const plan = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  e.host.calls = [];
  const published = await Array.fromAsync(plan.chunks(e.known));
  expect(published).toHaveLength(4);
  expect(e.host.calls.filter(c => c.method === "read").map(c => c.args.path)).toEqual(["b-overflow", "b-overflow"]);
  await plan.commit();
});

test("staging rejects read bytes that disagree with unchanged native digests", async () => {
  const e = await fixture();
  const path = join(e.files, "changed");
  writeFileSync(path, "new content");
  const request = e.host.request.bind(e.host);
  const read = spyOn(e.host, "request").mockImplementation((method, json, id) => {
    if (method !== "read" || JSON.parse(json).path !== "changed") return request(method, json, id);
    const { mtimeMs: modified, size } = statSync(path);
    e.host.target.NanosyncBridge!.complete(id, { ok: true, value: { size, modified, dataBase64: Buffer.from("other bytes").toString("base64") } });
  });
  try {
    await expect(e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key)).rejects.toThrow("content changed while staging");
  } finally { read.mockRestore(); }
});

test("staged publication catches edits before and during iteration", async () => {
  const e = await fixture(), path = join(e.files, "changed");
  writeFileSync(path, "new content");
  const before = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  writeFileSync(path, "edit before publication");
  await expect(Array.fromAsync(before.chunks(e.known))).rejects.toThrow("changed");

  const during = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  const chunks = during.chunks(e.known);
  expect((await chunks.next()).done).toBe(false);
  writeFileSync(path, "edit while publishing");
  await expect(chunks.next()).rejects.toThrow("changed");
  await expect(during.commit()).rejects.toThrow("changed");
});

test("repair reopens only a file with missing refs and validates reused content before commit", async () => {
  const e = await fixture();
  // A replaced inode with identical content can reuse authenticated chunk IDs.
  writeFileSync(join(e.files, "replacement"), "known bytes"); renameSync(join(e.files, "replacement"), join(e.files, "unchanged"));
  const plan = await e.scanner.plan(e.prior, crypto.randomUUID(), e.device, e.key);
  const missing = e.prior.entries.find(entry => entry.name === "unchanged")!.chunks![0]!.objectId;
  const available = new Set(e.known); available.delete(missing);
  const repaired = await Array.fromAsync(plan.chunks(available));
  expect(repaired.map(object => String(object.reference.objectId))).toEqual([missing]);
  expect(e.host.calls.filter(c => c.method === "read").map(c => c.args.path)).not.toContain("changed");
  writeFileSync(join(e.files, "unchanged"), "concurrent edit");
  await expect(plan.commit()).rejects.toThrow("changed");
  await expect(Array.fromAsync(plan.chunks(available))).rejects.toThrow("changed");
});
