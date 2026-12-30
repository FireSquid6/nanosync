import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { encryptChunk, type ManifestV1 } from "../../../packages/sync-core/src/index.ts";
import { Journal } from "./journal.ts";
import { TestHost } from "./host.test-helper.ts";
const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "nanosync-android-journal-")); roots.push(root);
  const privateRoot = join(root, "private"), host = new TestHost(join(root, "files"), privateRoot, async () => new Response());
  return { host, privateRoot, files: () => readdirSync(privateRoot).filter(name => name !== "state") };
}
const vault = "123e4567-e89b-42d3-a456-426614174000", key = new Uint8Array(32).fill(7);
const revision = "123e4567-e89b-42d3-a456-426614174001";

test("incremental state migrates legacy checkpoints, elides no-ops, and ignores obsolete patches after compaction", () => {
  const { host, privateRoot } = fixture();
  const head = { revisionId: revision, sequence: 1 };
  new Journal(host.runtime.bridge).recordHead("observed", head);
  host.incrementalJournal = true;
  const writes: string[] = [];
  host.failure = method => { if (method !== "journalRead") writes.push(method); };
  const journal = new Journal(host.runtime.bridge);
  journal.recordHead("observed", head);
  journal.clearProposal();
  expect(writes).toEqual([]);

  journal.recordHead("accepted", head);
  const snapshotPath = join(privateRoot, "state");
  const snapshot = readFileSync(snapshotPath, "utf8");
  journal.recordHead("applied", head);
  expect(writes).toEqual(["journalSnapshot", "journalPatch"]);
  expect(readFileSync(snapshotPath, "utf8")).toBe(snapshot);
  expect(new Journal(host.runtime.bridge).head("applied")).toEqual(head);

  const request = { proposedRevision: { revisionId: revision } } as Parameters<Journal["freezeProposal"]>[0];
  journal.freezeProposal(request, new Uint8Array(65536));
  expect(writes.at(-1)).toBe("journalSnapshot");
  expect(new Journal(host.runtime.bridge).proposal()?.encryptedManifestFrame.length).toBe(65536);
  expect(new Journal(host.runtime.bridge).head("applied")).toEqual(head);
  journal.clearProposal();
  expect(new Journal(host.runtime.bridge).proposal()).toBeNull();

  const manifest: ManifestV1 = { version: 1, vaultId: vault, revisionId: revision, creatingDeviceId: revision,
    parents: [], entries: [{ id: revision, parentId: null, name: "", kind: "directory" }] };
  const inventory = [{ path: "", directory: true, modified: 1, size: 0 }];
  journal.commitEntries(manifest, inventory);
  const writeCount = writes.length;
  journal.commitEntries(manifest, inventory);
  expect(writes).toHaveLength(writeCount);
});

test("failed incremental publication does not expose new cache state or delete its durable stages", async () => {
  const { host, privateRoot } = fixture();
  host.incrementalJournal = true;
  const journal = new Journal(host.runtime.bridge);
  const bytes = new Uint8Array(4096).fill(1), object = await encryptChunk(bytes, key, vault);
  await journal.put(vault, object.reference, bytes);
  const old = Object.values(journal.state.chunks)[0]!;
  let staged = false;
  host.failure = method => {
    if (method === "stageWrite") staged = true;
    if (staged && method === "journalPatch") throw new Error("checkpoint rejected");
  };
  await expect(journal.put(vault, object.reference, bytes)).rejects.toThrow("checkpoint rejected");
  expect(readFileSync(join(privateRoot, old.id))).toEqual(Buffer.from(bytes));
  host.failure = undefined;
  const resumed = new Journal(host.runtime.bridge);
  expect(Object.values(resumed.state.chunks)[0]!.id).toBe(old.id);
  expect(resumed.state.garbage).toHaveLength(1);
  await resumed.collectGarbage();
  expect(await resumed.get(vault, object.reference)).toEqual(bytes);
  expect(new Journal(host.runtime.bridge).state.garbage).toEqual([]);
});
test("durable chunk cache is bounded and replaced stages are reclaimed only after checkpoint", async () => {
  const e = fixture(), journal = new Journal(e.host.runtime.bridge, 4096);
  const bytes = new Uint8Array(4096).fill(1), first = await encryptChunk(bytes, key, vault);
  await journal.put(vault, first.reference, bytes); expect(e.files()).toHaveLength(1);
  const oldId = e.files()[0];
  await journal.put(vault, first.reference, bytes);
  expect(e.files()).toHaveLength(1); expect(e.files()[0]).not.toBe(oldId);
  const secondBytes = new Uint8Array(4096).fill(2), second = await encryptChunk(secondBytes, key, vault);
  await journal.put(vault, second.reference, secondBytes);
  expect(e.files()).toHaveLength(1);
  expect(await journal.get(vault, first.reference)).toBeNull();
  expect(await journal.get(vault, second.reference)).toEqual(secondBytes);
});
test("garbage deletion failure is retryable across fresh journal instances without losing referenced cache", async () => {
  const e = fixture(), journal = new Journal(e.host.runtime.bridge, 4096);
  const bytes = new Uint8Array(4096).fill(1), object = await encryptChunk(bytes, key, vault);
  await journal.put(vault, object.reference, bytes);
  e.host.failure = method => { if (method === "stageDelete") throw new Error("injected cleanup failure"); };
  await journal.put(vault, object.reference, bytes);
  expect(e.files()).toHaveLength(2);
  e.host.failure = undefined;
  const fresh = new Journal(e.host.runtime.bridge, 4096); await fresh.collectGarbage();
  expect(e.files()).toHaveLength(1); expect(await fresh.get(vault, object.reference)).toEqual(bytes);
});

test("reconciliation branch and committed entry revision survive journal recreation until accepted apply", () => {
  const e = fixture(), journal = new Journal(e.host.runtime.bridge);
  const base = crypto.randomUUID(), local = crypto.randomUUID(), merged = crypto.randomUUID(), entryId = crypto.randomUUID();
  const request = (revisionId: string) => ({ proposedRevision: { revisionId } }) as Parameters<Journal["freezeProposal"]>[0];
  journal.recordHead("applied", { revisionId: base, sequence: 1 });
  expect(() => journal.beginReconciliation(base, local)).toThrow("branch changed");
  journal.freezeProposal(request(local), new Uint8Array([1]));
  journal.beginReconciliation(base, local);
  journal.discardStaleProposal(local);
  const resumed = new Journal(e.host.runtime.bridge);
  expect(resumed.reconciliation()).toEqual({ baseRevision: base, localRevision: local });
  expect(() => resumed.beginReconciliation(base, merged)).toThrow("already pending");
  resumed.commitEntries({ version: 1, vaultId: vault, revisionId: local, parents: [base], creatingDeviceId: crypto.randomUUID(),
    entries: [{ id: entryId, parentId: null, name: "", kind: "directory" }] }, [{ path: "", directory: true, size: 0, modified: 1 }]);
  expect(new Journal(e.host.runtime.bridge).entry(entryId)?.revision).toBe(local);
  expect(() => resumed.finishReconciliation()).toThrow("not applied");
  resumed.freezeProposal(request(merged), new Uint8Array([2]));
  resumed.acceptProposal(2);
  expect(() => resumed.finishReconciliation()).toThrow("not applied");
  resumed.recordHead("applied", { revisionId: merged, sequence: 2 });
  resumed.finishReconciliation();
  const finished = new Journal(e.host.runtime.bridge);
  expect(finished.reconciliation()).toBeNull(); expect(finished.proposal()).toBeNull();
});
