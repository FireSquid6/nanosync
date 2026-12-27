import assert from "node:assert/strict";
import { access, mkdtemp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { spawn, type ChildProcess } from "node:child_process";

const binary = await realpath(resolve(Bun.argv[2] ?? "dist/nanosync"));
const variant = Bun.argv[3] ?? "cli";
assert(["cli", "desktop"].includes(variant), "Usage: test-prefix.ts <installed-bin/nanosync> [cli|desktop]");
const root = await mkdtemp(join(tmpdir(), "ns-prefix-"));
const client = join(root, "client"), server = join(root, "server");
const first = join(root, "first"), second = join(root, "second");
const recovery = join(root, "recovery");
const env: NodeJS.ProcessEnv = {
  ...process.env, HOME: root, XDG_CONFIG_HOME: join(root, "config"),
  NANOSYNC_PASSWORD: "packaged-smoke-password",
};
delete env.NANOSYNC_CLI_PATH;
delete env.NANOSYNC_CLIENT_DIRECTORY;
delete env.DISPLAY;
delete env.WAYLAND_DISPLAY;
const children: ChildProcess[] = [];

async function cli(args: string[], expected = 0) {
  const process = Bun.spawn([binary, ...args, "--json", "--non-interactive"], {
    cwd: root, env, stdout: "pipe", stderr: "pipe",
  });
  const [stdout, stderr, exit] = await Promise.all([
    new Response(process.stdout).text(), new Response(process.stderr).text(), process.exited,
  ]);
  assert.equal(exit, expected, `${args.join(" ")}: ${stdout}\n${stderr}`);
  return { stdout, stderr, data: stdout ? JSON.parse(stdout).data : undefined };
}

async function start(args: string[], marker: string) {
  const child = spawn(binary, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  let transcript = "";
  return await new Promise<string>((accept, reject) => {
    const exited = (code: number | null) => reject(
      new Error(`Exited ${code} before ${marker}: ${transcript}`),
    );
    child.once("exit", exited);
    child.once("error", reject);
    for (const stream of [child.stdout!, child.stderr!]) {
      const lines = createInterface({ input: stream });
      lines.on("line", line => {
        transcript += line + "\n";
        if (!line.includes(marker)) return;
        child.off("exit", exited);
        accept(line.slice(line.indexOf(marker) + marker.length).trim());
      });
    }
  });
}

try {
  for (const path of [client, first, second]) await mkdir(path, { mode: 0o700 });
  await cli(["server", "init", "--server-dir", server]);
  await cli(["server", "vaults", "create", "--server-dir", server,
    "--name", "smoke", "--recovery-output", recovery]);
  const reservation = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = reservation.port!;
  await reservation.stop(true);
  const listening = await start(
    ["server", "run", "--server-dir", server, "--port", String(port), "--web-ui"],
    "Server listening at ",
  );
  const url = new URL(listening).origin;
  await start(["client", "daemon", "--client-dir", client], "Client daemon listening at ");
  const enrollment = ["client", "connections", "add", "--client-dir", client, "--url", url,
    "--alias", "smoke", "--device-name", "packaged", "--wait-ms", "0"];
  const pending = await cli(enrollment, 3);
  const login = await fetch(`${url}/admin/api/session`, {
    method: "POST",
    headers: { origin: url, "x-nanosync-csrf": "login", "content-type": "application/json" },
    body: JSON.stringify({ password: env.NANOSYNC_PASSWORD }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0]!;
  const { csrfToken } = await login.json() as { csrfToken: string };
  const approval = await fetch(`${url}/admin/api/devices/${pending.data.deviceId}/approve`, {
    method: "POST",
    headers: { origin: url, cookie, "x-nanosync-csrf": csrfToken, "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(approval.status, 200);
  await cli(enrollment);
  for (const path of [first, second]) {
    await cli(["client", "vaults", "connect", "--client-dir", client, "--server", "smoke",
      "--vault", "smoke", "--path", path, "--recovery-file", recovery]);
    await cli(["client", "vaults", "pause", "--client-dir", client, "--path", path]);
  }
  const sync = (path: string) => cli(["client", "sync", "--client-dir", client, "--path", path]);
  await writeFile(join(first, "hello"), "from first\n", { mode: 0o600 });
  await sync(first);
  await sync(second);
  assert.equal(await readFile(join(second, "hello"), "utf8"), "from first\n");
  await writeFile(join(second, "reply"), "from second\n", { mode: 0o600 });
  await sync(second);
  await sync(first);
  assert.equal(await readFile(join(first, "reply"), "utf8"), "from second\n");
  await cli(["client", "daemon", "--client-dir", client, "--make-systemd"]);
  const unit = await readFile(join(env.XDG_CONFIG_HOME!, "systemd/user/nanosync.service"), "utf8");
  assert(unit.includes(binary), "service must use the installed CLI");
  assert(unit.includes('"client" "daemon"'));
  if (variant === "desktop") {
    await access(resolve(dirname(binary), "../lib/nanosync-desktop/nanosync-desktop"), constants.X_OK);
  } else {
    const absent = await cli(["desktop", "--client-dir", client], 2);
    assert(absent.stderr.includes("desktop app not installed"));
  }
  console.log(`Clean-prefix ${variant} smoke passed: daemon, two-folder sync, packaged service path`);
} finally {
  await Promise.all(children.reverse().map(child => new Promise<void>(accept => {
    if (child.exitCode !== null || child.signalCode !== null) return accept();
    child.once("exit", () => accept());
    child.kill("SIGTERM");
  })));
  await rm(root, { recursive: true, force: true });
}
