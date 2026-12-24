import { install, type RunContext } from "../android/engine/runtime.ts";

declare const webkit: { messageHandlers: { native: {
  postMessage(message: { method: string; json: string }): Promise<unknown>;
} } };

const send = (method: string, json: string) => webkit.messageHandlers.native.postMessage({ method, json });
let result: string | undefined;
const runtime = install({
  // WKUIDelegate replies only after the private journal has been atomically replaced.
  sync(method, json) {
    const reply = prompt(method, json);
    if (!reply) throw new Error("Journal unavailable; retry without clearing app data.");
    return reply;
  },
  validatePaths(paths) {
    const seen = new Map<string, string>();
    for (const path of paths) {
      const key = path.normalize("NFD").toUpperCase();
      if (seen.has(key) && seen.get(key) !== path) throw new Error(`Conflicting iOS filenames: ${path}`);
      seen.set(key, path);
    }
  },
  request(method, json, id) {
    void send(method, json).then(
      value => runtime.bridge.complete(id, { ok: true, value }),
      error => runtime.bridge.complete(id, { ok: false, error: String(error) }),
    );
  },
  event(json) { void send("progress", json); },
  finish(json) { result = json; },
  fail(error) { result = JSON.stringify({ error }); },
}, {}, { scanOnDemand: true });

Object.assign(globalThis, {
  async syncVault(context: RunContext) {
    result = undefined;
    await runtime.run(context);
    return result;
  },
});
