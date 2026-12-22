import { merge } from "node-diff3";
import type { VisibleObjectReference } from "@nanosync/protocol";
import { encryptChunk, type EncryptedObject } from "./index.ts";
import type { ManifestEntry } from "./manifest.ts";
import type { HttpRemote } from "./remote.ts";

// Bound diff work on repetitive lines and keep each result within one chunk.
const MAX_BYTES = 256 * 1024;
const MAX_LINES = 2048;

async function fingerprint(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", bytes.slice());
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function textMerger(remote: Pick<HttpRemote, "downloadChunks">, key: Uint8Array, vault: string,
  known: Map<string, VisibleObjectReference>) {
  const chunks = new Map<string, EncryptedObject>();
  let remaining = 8 * 1024 * 1024;
  let count = 0;

  async function lines(entry: ManifestEntry) {
    if (!entry.size) return [];
    const ref = known.get(entry.chunks![0]!.objectId);
    if (!ref) throw new Error("missing merge chunk reference");
    for await (const bytes of remote.downloadChunks([ref], key, vault)) {
      if (bytes.length !== entry.size || await fingerprint(bytes) !== entry.sha256)
        throw new Error("merge input digest mismatch");
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
      catch (error) { if (error instanceof TypeError) return null; throw error; }
      if (/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/.test(text)) return null;
      // Include terminators so CRLF and missing final newlines survive intact.
      const parts = text.split(/(?<=\n)/, MAX_LINES + 1);
      return parts.length <= MAX_LINES ? parts : null;
    }
    throw new Error("missing merge input");
  }

  async function mergeText(base: ManifestEntry, local: ManifestEntry, incoming: ManifestEntry) {
    const versions = [base, local, incoming];
    if (versions.some(e => e.size! > MAX_BYTES || e.executable !== base.executable)) return null;
    const cost = base.size! + local.size! + incoming.size!;
    if (cost > remaining) return null;
    remaining -= cost;
    const [original, left, right] = await Promise.all(versions.map(lines));
    if (!original || !left || !right) return null;
    const result = merge(left, original, right);
    if (result.conflict) return null;
    const bytes = new TextEncoder().encode(result.result.join(""));
    const object = bytes.length ? await encryptChunk(bytes, key, vault) : null;
    if (object && !known.has(object.reference.objectId)) chunks.set(object.reference.objectId, object);
    count++;
    return { size: bytes.length, sha256: await fingerprint(bytes),
      chunks: object ? [{ objectId: object.reference.objectId, length: bytes.length }] : [] };
  }
  return { mergeText, chunks, get count() { return count; } };
}
