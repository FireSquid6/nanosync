import { missingRuntimeFeatures, randomUUID } from "../../android/engine/compatibility.ts";
import { fromBase64, toBase64 } from "../../android/engine/bridge.ts";
import { CHUNK_SIZE } from "../../../packages/protocol/src/index.ts";
import { decryptObject, encryptChunk } from "../../../packages/sync-core/src/index.ts";

declare global {
  interface Window {
    webkit: { messageHandlers: {
      chunk: { postMessage(frame: string): Promise<string> };
      result: { postMessage(report: { ok: boolean; message: string }): void };
    } };
  }
}
const handlers = window.webkit.messageHandlers;

async function probe() {
  const missing = missingRuntimeFeatures();
  if (!window.isSecureContext || missing.length) {
    throw new Error(`Secure context: ${window.isSecureContext}; missing: ${missing.join(", ") || "none"}`);
  }
  randomUUID();
  const master = Uint8Array.from({ length: 32 }, (_, index) => index);
  const vault = "123e4567-e89b-42d3-a456-426614174000";
  const vector = await encryptChunk(new TextEncoder().encode("portable chunk vector"), master, vault);
  const expectedChecksum = "903128993d5ebdea0abe1f15a0eebcb4bf3afa06f283fd79709e24f6d1315879";
  if (vector.reference.ciphertextChecksum !== expectedChecksum) {
    throw new Error("Nanosync ciphertext does not match the fixed v1 vector");
  }

  const plaintext = new Uint8Array(CHUNK_SIZE).fill(42);
  const chunk = await encryptChunk(plaintext, master, vault);
  const returnedFrame = fromBase64(await handlers.chunk.postMessage(toBase64(chunk.frame)));
  const decoded = await decryptObject(returnedFrame, master, vault, chunk.reference);
  if (decoded.length !== plaintext.length || decoded.some((byte) => byte !== 42)) {
    throw new Error("Chunk changed during the native round trip");
  }
  return "WebCrypto vector and full-size encrypted chunk round trip passed.";
}

void probe().then(
  (message) => handlers.result.postMessage({ ok: true, message }),
  (error: unknown) => handlers.result.postMessage({ ok: false, message: String(error) }),
);
