// Run in ADM: bun apps/desktop/src/view/dashboard.browser.ts /absolute/artifact-directory
import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

declare global {
  interface Window {
    calls: { name: string; value: unknown }[];
    offline: boolean;
  }
}

const fixture = `
import { mountDashboard } from '/dashboard.js';
const server = { serverId:'server', alias:'Work <img src=x onerror=alert(1)>', url:'https://sync.example', deviceId:'device' };
const point = { connectionId:'point', serverId:'server', vaultId:'vault', root:'/home/test/Notes', paused:true, running:false, lastSuccess:null, error:null };
window.state = { servers:[server], pending:[{alias:'Home',url:'https://home.example',deviceName:'Desktop',deviceId:'pending',status:'pending',verificationCode:'123-456',adminUrl:'https://home.example/admin'}], points:[point] };
window.calls = [];
window.offline = false;
const call = (name, value) => { window.calls.push({name,value}); };
const bridge = {
 snapshot:async () => { if(window.offline) throw {code:'DAEMON_UNAVAILABLE'}; return window.state; },
 enroll:async input => { call('enroll', {fresh:input.fresh ?? false,passwordPresent:!!input.password}); window.state.pending=[]; },
 removeServer:async (server,force) => { call('removeServer',{server,force}); if(!force) throw {code:'CONNECTION_IN_USE'}; window.state.servers=[]; window.state.points=[]; },
 vaults:async server => [{vaultId:'vault',name:'Notes',unlocked:false}],
 unlock:async (server,vault,secret) => { call('unlock',{server,vault,secretPresent:!!secret}); },
 connect:async input => { call('connect',input); window.state.points.push({...point,connectionId:'second',root:input.path,paused:false}); },
 disconnect:async (path,force) => { call('disconnect',{path,force}); if(!force) throw {code:'UNSYNCED_WORK'}; window.state.points=window.state.points.filter(point=>point.root!==path); },
 pause:async id => { call('pause',id); point.paused=true; },
 resume:async id => { call('resume',id); point.paused=false; },
 sync:async path => { call('sync',path); point.lastSuccess=1700000000000; },
 pickFolder:async () => '/home/test/Second',
 openFolder:async path => call('openFolder',path),
 openExternal:async url => call('openExternal',url),
 quickSetup:async () => { call('quickSetup',true); window.offline=false; return {ready:true}; }
};
window.dashboard=mountDashboard(document.getElementById('app'),bridge);
`;

export async function checkDashboard(artifacts: string) {
  await mkdir(artifacts, { recursive: true });
  const build = await Bun.build({ entrypoints: [join(import.meta.dir, "dashboard.ts")], target: "browser" });
  if (!build.success) throw new Error("Dashboard fixture build failed");
  const bundle = await build.outputs[0]!.text();
  const css = await Bun.file(join(import.meta.dir, "styles.css")).text();
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/dashboard.js") return new Response(bundle, { headers: { "content-type": "text/javascript" } });
    if (path === "/fixture.js") return new Response(fixture, { headers: { "content-type": "text/javascript" } });
    if (path === "/styles.css") return new Response(css, { headers: { "content-type": "text/css" } });
    return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dashboard test</title><link rel="stylesheet" href="/styles.css"></head><body><div id="app"></div><script type="module" src="/fixture.js"></script></body></html>', { headers: { "content-type": "text/html" } });
  } });
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    headless: process.env.HEADED !== "1",
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.name));
    page.on("dialog", async dialog => { errors.push("unexpected-script-dialog"); await dialog.dismiss(); });
    await page.goto(`http://127.0.0.1:${server.port}`);
    await expect(page.getByRole("heading", { name: "Your sync points" })).toBeVisible();
    await page.evaluate(() => {
      const state = (window as unknown as { state: { servers: { alias: string }[] } }).state;
      state.servers[0]!.alias = 'Updated by daemon';
      window.dispatchEvent(new Event('scheduleChanged'));
    });
    await expect(page.getByText('Updated by daemon', { exact: true }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your sync points" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Work <img src=x onerror=alert(1)>" })).toBeVisible();
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.getByText("123-456")).toBeVisible();
    await page.screenshot({ path: join(artifacts, "dashboard.png"), fullPage: true });

    await page.getByRole("button", { name: "Open /admin" }).click();
    await page.waitForFunction(() => window.calls.some(call => call.name === "openExternal"));
    await page.getByRole("button", { name: "Resume enrollment" }).click();
    await expect(page.getByText("123-456")).toHaveCount(0);
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await expect(page.getByText("Watching", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(page.getByText("Paused", { exact: true }).last()).toBeVisible();
    await page.getByRole("button", { name: "Sync Now", exact: true }).click();
    await expect(page.getByText("Last successful sync: Not synced yet")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Open Folder", exact: true }).click();
    await page.waitForFunction(() => window.calls.some(call => call.name === "openFolder"));

    await page.getByRole("button", { name: "Link folder", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel("Vault recovery key").fill("test-recovery-not-a-real-key");
    await page.getByRole("button", { name: "Choose folder…" }).click();
    await expect(page.getByLabel("Local folder")).toHaveValue("/home/test/Second");
    await page.getByRole("checkbox").check();
    await page.getByRole("dialog").getByRole("button", { name: "Link folder", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "/home/test/Second", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Disconnect", exact: true }).first().click();
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    await page.getByRole("dialog").getByRole("button", { name: "Disconnect", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Pending work remains");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("checkbox").check();
    await page.screenshot({ path: join(artifacts, "disconnect-confirmation.png") });
    await page.getByRole("dialog").getByRole("button", { name: "Disconnect", exact: true }).click();
    await expect(page.getByRole("heading", { name: "/home/test/Notes", exact: true })).toHaveCount(0);

    await page.getByRole("button", { name: "Remove server", exact: true }).click();
    await expect(page.getByRole("checkbox")).not.toBeChecked();
    await expect(page.getByRole("dialog")).toContainText("not the remote device");
    await page.getByRole("dialog").getByRole("button", { name: "Remove server", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("alert")).toContainText("linked folders");
    await page.getByRole("checkbox").check();
    await page.getByRole("dialog").getByRole("button", { name: "Remove server", exact: true }).click();
    await expect(page.getByRole("button", { name: "Add your first server" })).toBeVisible();

    await page.getByRole("button", { name: "Add your first server" }).click();
    await page.getByLabel("Server URL").fill("https://new.example");
    await page.getByLabel("Server alias").fill("New server");
    await page.getByLabel("Owner password").fill("test-password-never-log");
    await page.getByRole("button", { name: "Request approval" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("test-password-never-log");

    await page.evaluate(() => { window.offline = true; });
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Let's get sync running" })).toBeVisible();
    await page.screenshot({ path: join(artifacts, "daemon-down.png") });
    await page.getByRole("button", { name: "Quick Setup…" }).click();
    await page.waitForFunction(() => !window.calls.some(call => call.name === "quickSetup"));
    await expect(page.getByRole("dialog")).toContainText("systemctl --user enable --now");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("button", { name: "Quick Setup…" }).click();
    await page.getByRole("button", { name: "Install, enable & start" }).click();
    await expect(page.getByRole("heading", { name: "Let's get sync running" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add your first server" })).toBeVisible();
    expect(errors).toEqual([]);
    console.log("PASS: safe DOM; enrollment; vault unlock/link; pause/resume; Sync Now while paused; native openers; two folders; explicit force guards; daemon recovery; Quick Setup consent.");
  } finally {
    await browser.close();
    server.stop(true);
  }
}

if (import.meta.main) {
  const artifacts = process.argv[2];
  if (!artifacts?.startsWith("/")) throw new Error("Pass an absolute artifact directory");
  await checkDashboard(artifacts);
}
