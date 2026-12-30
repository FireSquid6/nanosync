import { randomUUID } from "./compatibility.ts";
import { manifestPaths, type Head, type ManifestV1, type SyncJournal, type ChunkJournal } from "../../../packages/sync-core/src/index.ts";
import { parseRevisionId, type AdvanceHeadRequest, type VisibleObjectReference } from "@nanosync/protocol";
import { Bridge, fromBase64, toBase64 } from "./bridge.ts";
export interface Metadata { path: string; directory: boolean; size: number; modified: number; fileKey?: string; symlink?: boolean }
export interface SavedEntry { path: string; metadata?: Metadata; sha256?: string; revision?: string }
export interface ApplyFile { id: string; path: string; offset: number; expected: { size: number; modified: number; fileKey?: string } | { missing: true }; done?: boolean }
export interface ApplyIntent { id: string; revision: string; sequence: number; state: string; files: Record<string, ApplyFile>; baseline: Record<string, SavedEntry>; mutated?: boolean; removed?: string[]; ignorePolicy?: string }
interface State {
  version: 1; heads: Record<"observed" | "accepted" | "applied", Head>;
  proposal: { request: AdvanceHeadRequest; frame: string; state: "prepared" | "accepted"; acceptedSequence: number | null } | null;
  reconciliation: { baseRevision: string; localRevision: string } | null;
  entries: Record<string, SavedEntry>; conflicts: string[];
  applies: ApplyIntent[]; chunks: Record<string, { id: string; reference: VisibleObjectReference }>;
  garbage: string[];
}
type JournalPath = readonly [Exclude<keyof State, "version">, ...Array<number | string>];
type Update = [JournalPath, unknown?];
type Snapshot = { version: 2; checkpoint: string; state: State };
type Patch = { checkpoint: string; updates: Update[] };
type DiskState = { snapshot: Partial<State> | Snapshot; patch: Patch | null };
const PATCH_LIMIT = 64 * 1024; // UTF-16 units; the native byte bound allows UTF-8 expansion.
const emptyHead = (): Head => ({ revisionId: null, sequence: 0 });

function location(state: State, path: JournalPath): [Record<string | number, unknown>, string | number] {
  let parent = state as unknown;
  for (const key of path.slice(0, -1)) {
    if (!parent || typeof parent !== "object" || !Object.prototype.hasOwnProperty.call(parent, key)) {
      throw new Error("invalid journal path");
    }
    parent = (parent as Record<string | number, unknown>)[key];
  }
  const key = path[path.length - 1]!;
  if (!parent || typeof parent !== "object" || ["__proto__", "constructor", "prototype"].includes(String(key))) {
    throw new Error("invalid journal path");
  }
  return [parent as Record<string | number, unknown>, key];
}
export class Journal implements SyncJournal, ChunkJournal {
  readonly state: State;
  private checkpoint?: string;
  private updates = "";
  private readonly incremental: boolean;

  constructor(readonly bridge: Bridge, private cacheBytes = 64 * 1024 * 1024) {
    if (!Number.isSafeInteger(cacheBytes) || cacheBytes < 0) throw new Error("invalid cache budget");
    const disk = bridge.sync<DiskState | Partial<State>>("journalRead");
    this.incremental = "snapshot" in disk;
    const snapshot = "snapshot" in disk ? disk.snapshot : disk;
    const saved = snapshot.version === 2 ? snapshot.state : snapshot;
    if (!saved || typeof saved !== "object" || Array.isArray(saved) ||
        (snapshot.version === 2 || Object.keys(saved).length) && saved.version !== 1) {
      throw new Error("unsupported mobile journal");
    }
    this.state = Object.keys(saved).length ? saved as State : { version: 1, heads: { observed: emptyHead(), accepted: emptyHead(), applied: emptyHead() }, proposal: null, reconciliation: null, entries: {}, conflicts: [], applies: [], chunks: {}, garbage: [] };
    this.state.garbage ??= [];
    this.state.reconciliation ??= null;
    if (!("snapshot" in disk)) return;
    if (snapshot.version !== 2) {
      if (disk.patch !== null) throw new Error("journal patch has no snapshot");
      return;
    }
    this.checkpoint = snapshot.checkpoint;
    if (typeof this.checkpoint !== "string" || !this.checkpoint) throw new Error("invalid journal checkpoint");
    if (disk.patch === null) return;
    if (typeof disk.patch.checkpoint !== "string" || !Array.isArray(disk.patch.updates)) {
      throw new Error("invalid journal patch");
    }
    if (disk.patch.checkpoint !== this.checkpoint) return;
    for (const [path, value] of disk.patch.updates) {
      const [parent, key] = location(this.state, path);
      // Cache upserts also move an existing key to the back of the durable FIFO.
      if (value === undefined || path[0] === "chunks" && path.length === 2) delete parent[key];
      if (value !== undefined) parent[key] = value;
    }
    this.updates = disk.patch.updates.map(update => JSON.stringify(update)).join(",");
  }

  save(...paths: JournalPath[]) {
    if (!paths.length) return;
    if (!this.incremental) { this.bridge.sync("journalWrite", { state: this.state }); return; }
    if (this.checkpoint) {
      const changes = paths.map(path => {
        const [parent, key] = location(this.state, path);
        return JSON.stringify(parent[key] === undefined ? [path] : [path, parent[key]]);
      }).join(",");
      const updates = this.updates ? `${this.updates},${changes}` : changes;
      if (updates.length <= PATCH_LIMIT) {
        this.bridge.syncJson("journalPatch", `{"checkpoint":${JSON.stringify(this.checkpoint)},"updates":[${updates}]}`);
        this.updates = updates;
        return;
      }
    }
    // Publishing a new snapshot makes the old patch obsolete, even if killed immediately after rename.
    const checkpoint = randomUUID();
    this.bridge.sync("journalSnapshot", { version: 2, checkpoint, state: this.state } satisfies Snapshot);
    this.checkpoint = checkpoint;
    this.updates = "";
  }
  head(kind: "observed" | "accepted" | "applied"): Head { return { ...this.state.heads[kind] }; }
  recordHead(kind: "observed" | "accepted" | "applied", head: Head) {
    const old = this.head(kind);
    if (!Number.isSafeInteger(head.sequence) || head.sequence < old.sequence || head.sequence === old.sequence && old.revisionId !== head.revisionId) throw new Error("non-monotonic journal head");
    if (head.sequence === old.sequence) return;
    this.state.heads[kind] = { ...head }; this.save(["heads", kind]);
  }
  reconcileConflicts(manifest: ManifestV1) {
    const conflicts = [...manifestPaths(manifest)].filter(([, e]) => e.conflict && e.kind !== "tombstone").map(([p]) => p);
    if (conflicts.length === this.state.conflicts.length && conflicts.every((path, index) => path === this.state.conflicts[index])) return;
    this.state.conflicts = conflicts; this.save(["conflicts"]);
  }
  proposal() { const p = this.state.proposal; return p ? { request: structuredClone(p.request), encryptedManifestFrame: fromBase64(p.frame), state: p.state, acceptedSequence: p.acceptedSequence } : null; }
  freezeProposal(request: AdvanceHeadRequest, frame: Uint8Array) {
    if (this.state.proposal) throw new Error("proposal already frozen");
    this.state.proposal = { request: structuredClone(request), frame: toBase64(frame), state: "prepared", acceptedSequence: null }; this.save(["proposal"]);
  }
  acceptProposal(sequence: number) {
    const p = this.state.proposal; if (!p) throw new Error("no proposal");
    const old = this.head("accepted"), revisionId = p.request.proposedRevision.revisionId;
    if (sequence < old.sequence || sequence === old.sequence && revisionId !== old.revisionId) throw new Error("non-monotonic acceptance");
    if (p.state === "accepted" && p.acceptedSequence === sequence && old.sequence === sequence) return;
    p.state = "accepted"; p.acceptedSequence = sequence; this.state.heads.accepted = { revisionId, sequence };
    this.save(["proposal", "state"], ["proposal", "acceptedSequence"], ["heads", "accepted"]);
  }
  clearProposal() {
    if (!this.state.proposal) return;
    this.state.proposal = null; this.save(["proposal"]);
  }
  reconciliation(): { baseRevision: string; localRevision: string } | null {
    const current = this.state.reconciliation;
    return current ? { baseRevision: parseRevisionId(current.baseRevision), localRevision: parseRevisionId(current.localRevision) } : null;
  }
  beginReconciliation(baseRevision: string, localRevision: string) {
    parseRevisionId(baseRevision); parseRevisionId(localRevision);
    const current = this.reconciliation();
    if (current) {
      if (current.baseRevision !== baseRevision || current.localRevision !== localRevision) throw new Error("reconciliation already pending");
      return;
    }
    const proposal = this.state.proposal;
    if (this.head("applied").revisionId !== baseRevision || proposal?.state !== "prepared" ||
        proposal.request.proposedRevision.revisionId !== localRevision) throw new Error("reconciliation branch changed");
    this.state.reconciliation = { baseRevision, localRevision }; this.save(["reconciliation"]);
  }
  finishReconciliation() {
    const proposal = this.state.proposal;
    if (!this.reconciliation() || proposal?.state !== "accepted" || this.head("applied").revisionId !== proposal.request.proposedRevision.revisionId)
      throw new Error("reconciliation not applied");
    this.state.reconciliation = null; this.state.proposal = null; this.save(["reconciliation"], ["proposal"]);
  }
  discardStaleProposal(id: string) {
    if (this.state.proposal?.state !== "prepared" || this.state.proposal.request.proposedRevision.revisionId !== id) throw new Error("wrong stale proposal");
    this.clearProposal();
  }
  restoreProposal() { return null; }
  discardStaleRestore() { throw new Error("Android restore unsupported"); }
  finishRestoreProposal() { throw new Error("Android restore unsupported"); }
  pendingApplies() { return structuredClone(this.state.applies); }
  pendingHydration() { return null; }
  entry(id: string) { return this.state.entries[id] ?? null; }
  commitEntries(manifest: ManifestV1, inventory: Metadata[], applied?: ApplyIntent) {
    if (applied) {
      const old = this.head("applied");
      if (applied.sequence < old.sequence || applied.sequence === old.sequence && old.revisionId !== manifest.revisionId) {
        throw new Error("non-monotonic apply");
      }
    }
    const entries: Record<string, SavedEntry> = {}, metadata = new Map(inventory.map(e => [e.path, e]));
    let unchanged = !applied, count = 0;
    for (const [path, entry] of manifestPaths(manifest)) {
      if (entry.kind === "tombstone") continue;
      const previous = this.state.entries[entry.id], current = metadata.get(path);
      const next = !current && previous?.path === path
        ? { ...structuredClone(previous), revision: manifest.revisionId }
        : { path, metadata: current, sha256: entry.sha256, revision: manifest.revisionId };
      entries[entry.id] = next;
      count++;
      if (unchanged) unchanged = previous?.revision === next.revision && JSON.stringify(previous) === JSON.stringify(next);
    }
    if (applied) {
      this.state.entries = entries;
      this.state.heads.applied = { revisionId: manifest.revisionId, sequence: applied.sequence };
      this.discardApply(applied);
      this.save(["entries"], ["heads", "applied"], ["applies"], ["garbage"]);
    } else if (!unchanged || count !== Object.keys(this.state.entries).length) {
      this.state.entries = entries; this.save(["entries"]);
    }
  }
  private cacheKey(vault: string, ref: VisibleObjectReference) { return `${vault}:${ref.objectId}:${ref.ciphertextChecksum}`; }
  cachedStage(vault: string, ref: VisibleObjectReference) {
    return this.state.chunks[this.cacheKey(vault, ref)]?.id;
  }
  async get(vault: string, ref: VisibleObjectReference): Promise<Uint8Array | null> {
    const id = this.cachedStage(vault, ref); if (!id) return null;
    try {
      const read = await this.bridge.call<{ dataBase64: string; size: number }>("stageRead", { id, offset: 0, length: 4194304 });
      const bytes = fromBase64(read.dataBase64); if (read.size !== bytes.length) return null; return bytes;
    } catch { return null; } // Cache loss is safe: HttpRemote re-authenticates every hit.
  }
  private usedBytes?: number;
  private cacheUsage() {
    return this.usedBytes ??= Object.values(this.state.chunks).reduce((sum, chunk) =>
      sum + chunk.reference.ciphertextLength - 96, 0);
  }
  additionalCacheBytes(missingBytes: number) {
    const used = this.cacheUsage();
    // Existing bytes already reduce native free space. One replacement chunk can
    // coexist with the old cache until the durable mapping/garbage checkpoint.
    return Math.min(missingBytes, Math.max(0, this.cacheBytes - used) + Math.min(4194304, missingBytes));
  }
  async prepareStorage() {
    await this.collectGarbage();
    if (this.state.garbage.length) throw new Error("private stage cleanup blocked; retry after restoring private storage access");
  }
  async put(vault: string, ref: VisibleObjectReference, bytes: Uint8Array) {
    await this.prepareStorage();
    const key = this.cacheKey(vault, ref), id = randomUUID();
    // Reserve cleanup ownership BEFORE native writes, including partial failures.
    this.state.garbage.push(id); this.save(["garbage", this.state.garbage.length - 1]);
    await this.bridge.call("stageWrite", { id, offset: 0, dataBase64: toBase64(bytes) });
    const previous = this.state.chunks[key];
    let size = this.cacheUsage() + ref.ciphertextLength - 96;
    if (previous) {
      size -= previous.reference.ciphertextLength - 96;
      this.state.garbage.push(previous.id);
    }
    delete this.state.chunks[key]; // insertion order is a durable FIFO cache policy
    this.state.chunks[key] = { id, reference: { ...ref } };
    this.state.garbage = this.state.garbage.filter(item => item !== id);
    const changed: JournalPath[] = [["chunks", key], ["garbage"]];
    if (size > this.cacheBytes) {
      for (const [oldKey, old] of Object.entries(this.state.chunks)) {
        size -= old.reference.ciphertextLength - 96;
        delete this.state.chunks[oldKey]; this.state.garbage.push(old.id);
        if (oldKey !== key) changed.push(["chunks", oldKey]);
        if (size <= this.cacheBytes) break;
      }
    }
    this.usedBytes = size;
    this.save(...changed); // no referenced or pending-intent stage is deleted before this checkpoint
    await this.collectGarbage();
  }
  discardApply(intent: ApplyIntent) {
    this.state.garbage.push(...Object.values(intent.files).map(file => file.id));
    this.state.applies = this.state.applies.filter(item => item.id !== intent.id);
  }
  async collectGarbage() {
    if (!this.state.garbage.length) return;
    const pinned = new Set([...Object.values(this.state.chunks).map(c => c.id), ...this.state.applies.flatMap(i => Object.values(i.files).map(f => f.id))]);
    const deleted = new Set<string>();
    for (const id of new Set(this.state.garbage)) {
      if (pinned.has(id)) continue;
      try {
        await this.bridge.call("stageDelete", { id });
        deleted.add(id);
      } catch { /* Retry durable garbage after a later run. */ }
    }
    if (!deleted.size) return;
    this.state.garbage = this.state.garbage.filter(id => !deleted.has(id));
    this.save(["garbage"]);
  }
}
