import type { DesktopBridge } from "../rpc.ts";
import type { ViewBridge } from "./dashboard.ts";

export function dashboardBridge(native: DesktopBridge): ViewBridge {
  return {
    async snapshot() {
      const [connections, bindings, status] = await Promise.all([
        native.request("connections.list", {}),
        native.request("points.list", {}),
        native.request("status", {}),
      ]);
      return {
        servers: connections.connections,
        pending: connections.pending.map(pending => ({ ...pending, adminUrl: pending.administrationUrl })),
        points: bindings.bindings.map(binding => {
          const state = status.points.find(point => point.connectionId === binding.connectionId);
          return { ...binding, paused: state?.paused ?? true, running: state?.running ?? false,
            lastSuccess: state?.lastSuccess ?? null, error: state?.error ?? null };
        }),
      };
    },
    enroll: input => native.request("connections.enroll", { ...input, waitMs: 0 }),
    removeServer: (server, force) => native.request("connections.remove", { server, force }),
    vaults: async server => (await native.request("vaults.list", { server })).vaults,
    unlock: (server, vault, recoverySecret) => native.request("vaults.unlock", { server, vault, recoverySecret }),
    connect: input => native.request("points.connect", input),
    disconnect: (path, force) => native.request("points.disconnect", { path, force }),
    pause: connectionId => native.request("points.pause", { connectionId }),
    resume: connectionId => native.request("points.resume", { connectionId }),
    sync: path => native.request("sync", { path }),
    pickFolder: () => native.pickFolder(),
    openFolder: async path => {
      if (!await native.openFolder({ path })) throw { code: "OPEN_FAILED" };
    },
    openExternal: async url => {
      if (!await native.openExternal({ url })) throw { code: "OPEN_FAILED" };
    },
    quickSetup: () => native.quickSetup(),
  };
}
