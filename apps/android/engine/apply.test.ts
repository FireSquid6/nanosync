import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encryptChunk, type ManifestV1 } from "../../../packages/sync-core/src/index.ts";
import { Applier } from "./apply.ts";
import { TestHost } from "./host.test-helper.ts";
import { Journal } from "./journal.ts";
import { Scanner } from "./scanner.ts";

const vaultId = "123e4567-e89b-42d3-a456-426614174000";
const revisionId = "123e4567-e89b-42d3-a456-426614174001";
const rootId = "123e4567-e89b-42d3-a456-426614174002";
const fileId = "123e4567-e89b-42d3-a456-426614174003";
const creatingDeviceId = "123e4567-e89b-42d3-a456-426614174004";
const chunkBytes = 4 * 1024 * 1024;

test("resumed apply verifies its staged prefix and batches only pending references with serial checkpoints", async () => {
  const directory = mkdtempSync(join(tmpdir(), "nanosync-apply-test-"));
  try {
    const host = new TestHost(join(directory, "vault"), join(directory, "private"), async () => new Response());
    host.incrementalJournal = true;
    const { bridge } = host.runtime;
    const key = new Uint8Array(32).fill(9);
    const plaintext = [new Uint8Array(chunkBytes).fill(1), new Uint8Array(chunkBytes).fill(2), new Uint8Array([3])];
    const references = await Promise.all(plaintext.map(async bytes => (await encryptChunk(bytes, key, vaultId)).reference));
    const digest = createHash("sha256");
    for (const bytes of plaintext) digest.update(bytes);
    const manifest: ManifestV1 = { version: 1, vaultId, revisionId, creatingDeviceId, parents: [], entries: [
      { id: rootId, parentId: null, name: "", kind: "directory" },
      { id: fileId, parentId: rootId, name: "file", kind: "file", size: 2 * chunkBytes + 1,
        sha256: digest.digest("hex"), executable: false,
        chunks: references.map((reference, index) => ({ objectId: reference.objectId, length: plaintext[index]!.length })) },
    ] };
    const batches: string[][] = [];
    const remote = {
      async manifest() { return { sequence: 1, revision: { references } }; },
      async *downloadChunks(pending: typeof references) {
        batches.push(pending.map(reference => reference.objectId));
        for (const reference of pending) yield plaintext[references.indexOf(reference)]!;
      },
    } as unknown as ConstructorParameters<typeof Applier>[3];
    const apply = () => {
      const journal = new Journal(bridge);
      return new Applier(bridge, journal, new Scanner(bridge, journal), remote).apply(manifest, 1, key);
    };
    let interrupted = false;
    const offsets: number[] = [];
    host.failure = (method, args) => {
      if (method !== "stageWrite") return;
      offsets.push(new Journal(bridge).pendingApplies()[0]!.files[fileId]!.offset);
      if (args.offset === chunkBytes && !interrupted) {
        interrupted = true;
        throw new Error("stage write interrupted");
      }
    };
    await expect(apply()).rejects.toThrow("stage write interrupted");
    await apply();
    expect(batches).toEqual([references.map(ref => ref.objectId), references.slice(1).map(ref => ref.objectId)]);
    expect(offsets).toEqual([0, chunkBytes, chunkBytes, 2 * chunkBytes]);
    expect(host.calls.filter(call => call.method === "stageRead").map(call => call.args.offset)).toEqual([0]);
    const completed = new Journal(bridge);
    expect(completed.head("applied")).toEqual({ revisionId, sequence: 1 });
    expect(completed.pendingApplies()).toEqual([]);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
