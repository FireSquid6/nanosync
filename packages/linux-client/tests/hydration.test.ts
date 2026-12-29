import { afterEach, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ClientLocal } from "@nanosync/client-local";
import type { HttpRemote, ManifestV1 } from "@nanosync/sync-core";
import { hydrateFile } from "../src/hydration.ts";
import { openVaultFds } from "./open-vault-fds.ts";

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });
test("a racing destination is never overwritten; a two-link interruption replays safely", async () => {
  const root = mkdtempSync(join(tmpdir(), "nanosync-hydration-")); roots.push(root);
  const privateDir = join(root, "private"), sync = join(root, "sync");
  mkdirSync(privateDir, { mode: 0o700 }); mkdirSync(sync, { mode: 0o700 });
  const vault = "123e4567-e89b-12d3-a456-426614174000", device = "223e4567-e89b-12d3-a456-426614174000";
  const revision = "323e4567-e89b-12d3-a456-426614174000", rootId = "423e4567-e89b-12d3-a456-426614174000";
  const outer = "623e4567-e89b-12d3-a456-426614174000", inner = "723e4567-e89b-12d3-a456-426614174000";
  const path = "outer/inner/empty.txt", target = join(sync, path);
  mkdirSync(join(sync, "outer/inner"), { recursive: true, mode: 0o700 });
  const fileId = "523e4567-e89b-12d3-a456-426614174000", empty = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
  const manifest: ManifestV1 = { version: 1, vaultId: vault, revisionId: revision, parents: [], creatingDeviceId: device,
    entries: [{ id: rootId, parentId: null, name: "", kind: "directory" },
      { id: outer, parentId: rootId, name: "outer", kind: "directory" },
      { id: inner, parentId: outer, name: "inner", kind: "directory" },
      { id: fileId, parentId: inner, name: "empty.txt", kind: "file", size: 0, sha256: empty, executable: false, chunks: [] }] };
  const local = new ClientLocal(privateDir, vault, device);
  try {
    const head = { revisionId: revision, sequence: 1 };
    local.recordHead("observed", head); local.recordHead("accepted", head); local.recordHead("applied", head);
    const stat = lstatSync(sync);
    local.recordScan([{ id: rootId, path: "", kind: "directory", fingerprint: null, hydration: "downloaded", revision },
      { id: fileId, path, kind: "file", fingerprint: empty, hydration: "evicted", revision }],
      [{ entryId: rootId, device: String(stat.dev), inode: String(stat.ino) }]);
    const remote = { async *downloadChunks() {}, async presence() { return new Set<string>(); } } as unknown as HttpRemote;
    const args = [sync, local, remote, manifest, { references: [] }, new Uint8Array(32), "download", path] as const;
    chmodSync(join(sync, "outer/inner"), 0o770);
    await expect(hydrateFile(...args)).rejects.toThrow(/unsafe hydration parent/);
    expect(openVaultFds(sync)).toEqual([]);
    chmodSync(join(sync, "outer/inner"), 0o700);
    await expect(hydrateFile(...args, undefined, { beforeLink: () => writeFileSync(target, "user data") }))
      .rejects.toThrow(/EEXIST/);
    expect(openVaultFds(sync)).toEqual([]);
    expect(readFileSync(target, "utf8")).toBe("user data");
    const intent = local.pendingHydration()!;
    expect(intent.direction).toBe("download");
    unlinkSync(target);
    await expect(hydrateFile(...args, intent, { afterLink: () => { throw new Error("crash after link"); } })).rejects.toThrow(/crash after link/);
    const staged = join(sync, `.nanosync-hydrate-${intent.id}`);
    expect(lstatSync(staged).ino).toBe(lstatSync(target).ino);
    expect(lstatSync(staged).nlink).toBe(2);
    await hydrateFile(...args, intent);
    expect(local.pendingHydration()).toBeNull();
    expect(local.entry(fileId)?.hydration).toBe("downloaded");
    expect(openVaultFds(sync)).toEqual([]);
    expect(readdirSync(sync)).toEqual(["outer"]);
    expect(readdirSync(join(sync, "outer/inner"))).toEqual(["empty.txt"]);
    expect(local.head("applied")).toEqual(head);
  } finally { local.close(); }
});
