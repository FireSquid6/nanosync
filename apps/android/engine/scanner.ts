import { randomUUID } from "./compatibility.ts";
import { AES_GCM_TAG_BYTES, CHUNK_SIZE, OBJECT_FRAME_HEADER_BYTES } from "@nanosync/protocol";
import {
  encryptChunk, encryptFileChunks, IgnoreMatcher, manifestPaths, parseManifest,
  type EncryptedObject, type ManifestEntry, type ManifestV1, type ScanPlan, type SyncScanner,
} from "../../../packages/sync-core/src/index.ts";
import { Bridge, fromBase64 } from "./bridge.ts";
import { Journal, type Metadata } from "./journal.ts";

const CHUNK_OVERHEAD = OBJECT_FRAME_HEADER_BYTES + AES_GCM_TAG_BYTES;
const STAGED_FRAME_BUDGET = 2 * (CHUNK_SIZE + CHUNK_OVERHEAD);

function indexCandidate(index: Map<string, Set<ManifestEntry>>, key: string, entry: ManifestEntry) {
  const candidates = index.get(key);
  if (candidates) candidates.add(entry);
  else index.set(key, new Set([entry]));
}

function uniqueCandidate(candidates?: Set<ManifestEntry>): ManifestEntry | undefined {
  if (candidates?.size === 1) return candidates.values().next().value;
}

export function sameMetadata(a: Pick<Metadata, "size" | "modified" | "fileKey">, b: Pick<Metadata, "size" | "modified" | "fileKey">): boolean {
  return a.size === b.size && a.modified === b.modified && (!a.fileKey || !b.fileKey || a.fileKey === b.fileKey);
}
export function safeInventory(input: Metadata[]): Metadata[] {
  if (!Array.isArray(input)) throw new Error("incomplete inventory");
  const seen = new Set<string>();
  for (const entry of input) {
    if (typeof entry.path !== "string" || entry.path.startsWith("/") || entry.path.includes("\\") || entry.path.split("/").some(p => p === "." || p === "..") || seen.has(entry.path) || entry.symlink) throw new Error("unsafe inventory");
    if (entry.path && entry.path.split("/").some(p => !p)) throw new Error("unsafe inventory path");
    seen.add(entry.path);
  }
  if (!input.some(e => e.path === "" && e.directory)) throw new Error("inventory root missing");
  return input;
}
export class Scanner implements SyncScanner {
  private inventory: Metadata[] = [];
  private directories = new Set<string>();
  matcher = new IgnoreMatcher("");
  exclusionsActive = false;
  private ignoreText = "";
  constructor(readonly bridge: Bridge, readonly journal: Journal) {}
  async refresh() {
    const root = await this.bridge.call<Metadata | { missing: true }>("stat", { path: "" });
    if ("missing" in root || !root.directory || root.symlink) throw new Error("vault root inaccessible");
    const children = await this.bridge.call<Metadata[]>("listDirectory", { path: "" });
    const ignore = children.find(e => e.path === ".nanosyncignore");
    let text = "";
    if (ignore) {
      if (ignore.directory || ignore.symlink || ignore.size > 65536) throw new Error("invalid ignore file");
      const read = await this.bridge.call<{ dataBase64: string; size: number; modified: number }>("read", { path: ignore.path, offset: 0, length: 65536 });
      if (!sameMetadata(ignore, read)) throw new Error("ignore changed during scan");
      const bytes = fromBase64(read.dataBase64); if (bytes.length !== ignore.size) throw new Error("incomplete ignore file");
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
    this.matcher = new IgnoreMatcher(text); this.exclusionsActive = !!text.trim(); this.ignoreText = text;
    const inventory: Metadata[] = [{ ...root, path: "" }];
    const walk = async (parent: string, items: Metadata[]) => {
      for (const item of items) {
        const parentPath = item.path.includes("/") ? item.path.slice(0, item.path.lastIndexOf("/")) : "";
        if (!item.path || parentPath !== parent) throw new Error("incomplete or invalid directory inventory");
        // Do not inspect, open or descend excluded entries (including symlinks).
        if (this.matcher.ignores(item.path, item.directory)) continue;
        if (item.symlink) throw new Error(`unsafe filesystem entry: ${item.path}`);
        inventory.push(item);
        if (item.directory) await walk(item.path, await this.bridge.call<Metadata[]>("listDirectory", { path: item.path }));
      }
    };
    await walk("", children);
    this.inventory = safeInventory(inventory);
    this.directories = new Set(inventory.filter(item => item.directory).map(item => item.path));
  }
  hasDirectory(path: string) { return this.directories.has(path); }
  snapshot() { return this.inventory.slice(); }
  policySignature() { return this.ignoreText; }
  async verifyPolicy(expected: string) {
    const meta = await this.bridge.call<Metadata | { missing: true }>("stat", { path: ".nanosyncignore" });
    let text = "";
    if (!("missing" in meta)) {
      if (meta.directory || meta.symlink || meta.size > 65536) throw new Error("invalid ignore file");
      const read = await this.bridge.call<{ dataBase64: string; size: number; modified: number }>("read", { path: ".nanosyncignore", offset: 0, length: 65536 });
      const bytes = fromBase64(read.dataBase64);
      if (!sameMetadata(meta, read) || bytes.length !== meta.size) throw new Error("ignore policy changed during read; retry sync");
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
    if (text !== expected) throw new Error("ignore policy changed during apply; retry sync before applying");
  }
  async digest(meta: Metadata): Promise<string> {
    const result = await this.bridge.call<{ sha256: string; size: number; modified: number; fileKey?: string }>("digest", { path: meta.path });
    if (!sameMetadata(meta, result) || !/^[a-f0-9]{64}$/.test(result.sha256)) throw new Error(`file changed during scan: ${meta.path}`);
    return result.sha256;
  }
  private source(meta: Metadata): ReadableStream<Uint8Array> {
    let offset = 0;
    return new ReadableStream({ pull: async controller => {
      if (offset === meta.size) { controller.close(); return; }
      const length = Math.min(CHUNK_SIZE, meta.size - offset);
      const read = await this.bridge.call<{ dataBase64: string; size: number; modified: number }>(
        "read", { path: meta.path, offset, length },
      );
      const bytes = fromBase64(read.dataBase64);
      if (!sameMetadata(meta, read) || !bytes.length || bytes.length > meta.size - offset) throw new Error(`unstable source: ${meta.path}`);
      offset += bytes.length; controller.enqueue(bytes);
    } });
  }
  private async *stageFile(meta: Metadata, sha: string, key: Uint8Array, vaultId: string) {
    const stableKey = key.slice();
    const bytes = new Uint8Array(meta.size), reader = this.source(meta).getReader();
    try {
      let offset = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes.set(value, offset); offset += value.length;
      }
    } finally { reader.releaseLock(); }
    // Verify the exact captured bytes, even if the original content returned before the next native digest.
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const actual = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
    if (actual !== sha) throw new Error(`file content changed while staging: ${meta.path}`);
    for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE)
      yield await encryptChunk(bytes.subarray(offset, offset + CHUNK_SIZE), stableKey, vaultId);
  }
  async plan(prior: ManifestV1, revisionId: string, deviceId: string, key: Uint8Array, hints?: ManifestV1): Promise<ScanPlan> {
    await this.refresh();
    const oldPaths = manifestPaths(prior), hintsPaths = hints && manifestPaths(hints);
    const byOldId = new Map([...oldPaths.values()].map(e => [e.id, e]));
    const used = new Set<string>(), currentPaths = new Set(this.inventory.map(meta => meta.path));
    const byFileKey = new Map<string, Set<ManifestEntry>>(), missingByDigest = new Map<string, Set<ManifestEntry>>();
    const fileKeys = new Map<string, string>();
    for (const [path, entry] of oldPaths) {
      if (entry.kind === "tombstone") continue;
      const fileKey = this.journal.entry(entry.id)?.metadata?.fileKey;
      if (fileKey) {
        const candidateKey = `${entry.kind}:${fileKey}`;
        fileKeys.set(entry.id, candidateKey);
        indexCandidate(byFileKey, candidateKey, entry);
      }
      if (entry.sha256 && !currentPaths.has(path)) indexCandidate(missingByDigest, entry.sha256, entry);
    }

    const entries: ManifestEntry[] = [], paths = new Map<string, string>();
    const sources = new Map<string, { meta: Metadata; sha: string }>();
    const staged = new Map<string, EncryptedObject[]>();
    let remainingStageBytes = STAGED_FRAME_BUDGET;
    const root = prior.entries.find(e => e.parentId === null)!;
    const included = this.snapshot().sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));
    const digests = new Map<string, string>(), digestCounts = new Map<string, number>();
    for (const meta of included) {
      if (meta.directory) continue;
      const sha = await this.digest(meta), digestKey = `${meta.size}:${sha}`;
      digests.set(meta.path, sha);
      digestCounts.set(digestKey, (digestCounts.get(digestKey) ?? 0) + 1);
    }

    for (const meta of included) {
      const kind = meta.directory ? "directory" : "file", sha = digests.get(meta.path);
      let match: ManifestEntry | undefined;
      if (!meta.path) match = root;
      if (!match && meta.fileKey) match = uniqueCandidate(byFileKey.get(`${kind}:${meta.fileKey}`));
      if (!match) { const e = oldPaths.get(meta.path); if (e?.kind === kind && !used.has(e.id)) match = e; }
      if (!match && sha && digestCounts.get(`${meta.size}:${sha}`) === 1)
        match = uniqueCandidate(missingByDigest.get(sha));
      const hinted = hintsPaths?.get(meta.path);
      const id = match?.id ?? (hinted?.kind === kind && !used.has(hinted.id) ? hinted.id : randomUUID());
      used.add(id); paths.set(meta.path, id);
      const old = byOldId.get(id), oldFileKey = fileKeys.get(id);
      if (old && oldFileKey) byFileKey.get(oldFileKey)?.delete(old);
      if (old?.sha256) missingByDigest.get(old.sha256)?.delete(old);
      const parentPath = meta.path.includes("/") ? meta.path.slice(0, meta.path.lastIndexOf("/")) : "";
      const entry: ManifestEntry = { id, parentId: meta.path ? paths.get(parentPath)! : null, name: meta.path.split("/").pop()!, kind };
      if (match?.conflict) entry.conflict = match.conflict;
      if (!meta.directory) {
        const unchanged = match?.kind === "file" && match.size === meta.size && match.sha256 === sha;
        // The prior tree is authenticated. A fresh native SHA/size match permits
        // reusing its canonical chunk IDs, even after a rename/inode replacement.
        const chunks: { objectId: string; length: number }[] = unchanged && match ? match.chunks!.map(chunk => ({ ...chunk })) : [];
        if (!unchanged) {
          const frameBytes = meta.size + Math.ceil(meta.size / CHUNK_SIZE) * CHUNK_OVERHEAD;
          const frames: EncryptedObject[] | undefined = frameBytes > 0 && frameBytes <= remainingStageBytes ? [] : undefined;
          const objects = frames
            ? this.stageFile(meta, sha!, key, prior.vaultId)
            : encryptFileChunks(this.source(meta), key, prior.vaultId);
          for await (const object of objects) {
            const length = Math.min(CHUNK_SIZE, meta.size - chunks.length * CHUNK_SIZE);
            chunks.push({ objectId: object.reference.objectId, length });
            frames?.push(object);
          }
          if (await this.digest(meta) !== sha) throw new Error("file content changed while chunking");
          if (frames) {
            staged.set(id, frames);
            remainingStageBytes -= frameBytes;
          }
        }
        Object.assign(entry, { size: meta.size, sha256: sha, executable: match?.executable ?? false, chunks }); sources.set(id, { meta, sha: sha! });
      }
      entries.push(entry);
    }
    const suppressed: string[] = [];
    for (const [path, e] of oldPaths) {
      if (used.has(e.id)) continue;
      if (this.matcher.ignores(path, e.kind === "directory")) { entries.push(structuredClone(e)); suppressed.push(path); }
      else if (e.kind === "tombstone") entries.push(structuredClone(e));
      else entries.push({ id: e.id, parentId: e.parentId, name: e.name, kind: "tombstone", deletedKind: e.kind });
    }
    // Tombstones cannot remain under deleted directories or occupy a live name.
    const liveDirectories = new Set(entries.filter(e => e.kind === "directory").map(e => e.id));
    const relocatedParents = new Map<string, string>();
    const occupied = new Set(entries.filter(e => e.kind !== "tombstone" && e.parentId !== null).map(e => `${e.parentId}/${e.name.toLowerCase()}`));
    for (const tombstone of entries.filter(e => e.kind === "tombstone").sort((a, b) => a.id.localeCompare(b.id))) {
      let parentId = tombstone.parentId!;
      const deletedParents: string[] = [];
      while (!liveDirectories.has(parentId)) {
        const cached = relocatedParents.get(parentId);
        if (cached) { parentId = cached; break; }
        deletedParents.push(parentId);
        parentId = byOldId.get(parentId)?.parentId ?? root.id;
      }
      for (const deleted of deletedParents) relocatedParents.set(deleted, parentId);
      const relocated = parentId !== tombstone.parentId; tombstone.parentId = parentId;
      if (relocated || occupied.has(`${parentId}/${tombstone.name.toLowerCase()}`)) {
        let chosen: string | undefined;
        for (let attempt = 0; attempt < 32; attempt++) {
          const suffix = ` (deleted ${tombstone.id}${attempt ? `-${attempt}` : ""})`; let stem = "";
          for (const char of tombstone.name) if (new TextEncoder().encode(stem + char + suffix).length <= 255) stem += char;
          const candidate = `${stem.replace(/[. ]+$/u, "") || "entry"}${suffix}`;
          if (!occupied.has(`${parentId}/${candidate.toLowerCase()}`)) { chosen = candidate; break; }
        }
        if (!chosen) throw new Error("tombstone archival name collision limit exceeded");
        tombstone.name = chosen;
      }
      occupied.add(`${parentId}/${tombstone.name.toLowerCase()}`);
    }
    const manifest = parseManifest({ ...prior, revisionId, parents: [prior.revisionId], creatingDeviceId: deviceId, entries });
    const scanner = this, plannedInventory = structuredClone(this.inventory), ignoreText = this.ignoreText;
    return { manifest, suppressed, commit: async () => {
      await this.refresh();
      if (ignoreText !== this.ignoreText || plannedInventory.length !== this.inventory.length) throw new Error("local tree or ignore policy changed before scan commit");
      const current = new Map(this.inventory.map(meta => [meta.path, meta]));
      for (const before of plannedInventory) {
        const after = current.get(before.path);
        if (!after || before.directory !== after.directory || (before.directory ? !!before.fileKey && before.fileKey !== after.fileKey : !sameMetadata(before, after))) throw new Error(`local tree changed before scan commit: ${before.path}`);
      }
      for (const source of sources.values()) if (await this.digest(source.meta) !== source.sha) throw new Error(`local content changed before scan commit: ${source.meta.path}`);
      await this.verifyPolicy(ignoreText);
      this.journal.commitEntries(manifest, this.inventory);
      staged.clear();
    },
      async *chunks(known = new Set<string>()): AsyncGenerator<EncryptedObject> {
        const yielded = new Set<string>();
        for (const entry of manifest.entries) {
          const source = sources.get(entry.id); if (!source) continue;
          // Known refs already have authenticated remote bytes; commit still rechecks every local source.
          if (entry.chunks!.every(chunk => known.has(chunk.objectId))) continue;
          if (await scanner.digest(source.meta) !== source.sha) throw new Error("source changed before publication");
          const frames = staged.get(entry.id);
          staged.delete(entry.id); // Yielded frames belong to the caller; retries use the guarded reopen path.
          const objects = frames ?? encryptFileChunks(scanner.source(source.meta), key, prior.vaultId);
          let index = 0;
          for await (const object of objects) {
            if (entry.chunks?.[index++]?.objectId !== object.reference.objectId) throw new Error("source chunks changed");
            if (!known.has(object.reference.objectId) && !yielded.has(object.reference.objectId)) { yielded.add(object.reference.objectId); yield object; }
          }
          if (index !== entry.chunks!.length || await scanner.digest(source.meta) !== source.sha) throw new Error("source changed during publication");
        }
      },
    };
  }
}
