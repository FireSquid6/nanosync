import { describe, expect, test } from "bun:test";
import type { DesktopBridge } from "../rpc.ts";
import { dashboardBridge } from "./adapter.ts";
import { actionableError, formatSuccess } from "./dashboard.ts";

function nativeFixture() {
  const calls: { method: string; params: unknown }[] = [];
  const replies: Record<string, unknown> = {
    "connections.list": {
      connections: [{ serverId: "server", alias: "Work", url: "https://sync.example", deviceId: "device" }],
      pending: [{ alias: "Home", url: "https://home.example", deviceId: "pending", deviceName: "Desktop",
        status: "pending", verificationCode: "123-456", administrationUrl: "https://home.example/admin" }],
    },
    "points.list": { bindings: [
      { connectionId: "point", serverId: "server", vaultId: "vault", root: "/files" },
      { connectionId: "not-scheduled", serverId: "server", vaultId: "vault", root: "/other" },
    ] },
    status: { points: [{ connectionId: "point", paused: false, running: true, lastSuccess: 123, error: null }] },
    "vaults.list": { vaults: [{ vaultId: "vault", name: "Notes", unlocked: false }] },
  };
  const native: DesktopBridge = {
    request: (async (method: string, params: unknown) => {
      calls.push({ method, params });
      return replies[method];
    }) as DesktopBridge["request"],
    pickFolder: async () => "/picked",
    openFolder: async () => true,
    openExternal: async () => true,
    quickSetup: async () => ({ ready: true }),
  };
  return { native, calls, replies, view: dashboardBridge(native) };
}

describe("desktop view adapter", () => {
  test("combines redacted server, enrollment, binding and scheduler snapshots", async () => {
    const { view } = nativeFixture();
    const snapshot = await view.snapshot();
    expect(snapshot.servers[0]?.alias).toBe("Work");
    expect(snapshot.pending[0]?.adminUrl).toBe("https://home.example/admin");
    expect(snapshot.pending[0]?.verificationCode).toBe("123-456");
    expect(snapshot.points[0]).toMatchObject({ connectionId: "point", root: "/files", running: true, lastSuccess: 123 });
    expect(snapshot.points[1]).toMatchObject({ paused: true, running: false, lastSuccess: null, error: null });
  });

  test("maps every client mutation without implicit force or daemon startup", async () => {
    const { view, calls } = nativeFixture();
    await view.enroll({ url: "https://sync.example", alias: "Work", deviceName: "Desktop", password: "secret" });
    await view.enroll({ url: "https://sync.example", alias: "Work", deviceName: "Desktop" });
    await view.removeServer("server", false);
    expect(await view.vaults("server")).toHaveLength(1);
    await view.unlock("server", "vault", "recovery");
    await view.connect({ server: "server", vault: "vault", path: "/files", confirmNonempty: false });
    await view.disconnect("/files", false);
    await view.pause("point");
    await view.resume("point");
    await view.sync("/files");
    expect(calls).toEqual([
      { method: "connections.enroll", params: { url: "https://sync.example", alias: "Work", deviceName: "Desktop", password: "secret", waitMs: 0 } },
      { method: "connections.enroll", params: { url: "https://sync.example", alias: "Work", deviceName: "Desktop", waitMs: 0 } },
      { method: "connections.remove", params: { server: "server", force: false } },
      { method: "vaults.list", params: { server: "server" } },
      { method: "vaults.unlock", params: { server: "server", vault: "vault", recoverySecret: "recovery" } },
      { method: "points.connect", params: { server: "server", vault: "vault", path: "/files", confirmNonempty: false } },
      { method: "points.disconnect", params: { path: "/files", force: false } },
      { method: "points.pause", params: { connectionId: "point" } },
      { method: "points.resume", params: { connectionId: "point" } },
      { method: "sync", params: { path: "/files" } },
    ]);
    await view.removeServer("server", true);
    await view.disconnect("/files", true);
    expect(calls.slice(-2).map(call => call.params)).toEqual([{ server: "server", force: true }, { path: "/files", force: true }]);
  });

  test("native opener failure is not reported as success", async () => {
    const { native } = nativeFixture();
    native.openFolder = async () => false;
    native.openExternal = async () => false;
    const view = dashboardBridge(native);
    expect(await view.pickFolder()).toBe("/picked");
    await expect(view.openFolder("/files")).rejects.toMatchObject({ code: "OPEN_FAILED" });
    await expect(view.openExternal("https://sync.example/admin")).rejects.toMatchObject({ code: "OPEN_FAILED" });
  });

  test("transport failures propagate instead of inventing empty dashboard state", async () => {
    const { native } = nativeFixture();
    native.request = async () => { throw { code: "DAEMON_UNAVAILABLE" }; };
    await expect(dashboardBridge(native).snapshot()).rejects.toMatchObject({ code: "DAEMON_UNAVAILABLE" });
  });
});

test("errors never echo exception messages, credentials, or unknown codes", () => {
  expect(actionableError(Object.assign(new Error("password=hunter2"), { code: "hunter2" }))).not.toContain("hunter2");
  expect(actionableError({ code: "UNSYNCED_WORK" })).toContain("explicitly confirm");
  expect(actionableError({ code: "DAEMON_UNAVAILABLE" })).toContain("daemon");
  expect(formatSuccess(null)).toBe("Not synced yet");
  expect(formatSuccess(Number.NaN)).toBe("Not synced yet");
});
