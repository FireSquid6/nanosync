import { expect, test } from "bun:test";
import { chmod, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("desktop archive preserves the CLI and resolves its companion away from cwd", async () => {
  const root = await mkdtemp(join(tmpdir(), "desktop-package-"));
  try {
    await mkdir(join(root, "build"));
    await cp(new URL("desktop.sh", import.meta.url), join(root, "build/desktop.sh"));
    const directories = [
      "dist", "bundle/bin", "bundle/Resources", "packages/admin-ui", "installed", "away", "tools",
    ];
    for (const directory of directories) {
      await mkdir(join(root, directory), { recursive: true });
    }
    await writeFile(join(root, "dist/nanosync"), "inert CLI fixture");
    await chmod(join(root, "dist/nanosync"), 0o755);
    await writeFile(join(root, "bundle/Resources/build.json"), "{}");
    await writeFile(join(root, "packages/admin-ui/PAPER-UI-NOTICE.md"), "notice");
    await writeFile(join(root, "bundle/bin/launcher"),
      '#!/bin/sh\nprintf "%s\\n" "$NANOSYNC_CLI_PATH" "$@"\n');
    await chmod(join(root, "bundle/bin/launcher"), 0o755);
    await writeFile(join(root, "tools/uname"),
      '#!/bin/sh\ncase "$1" in -s) echo Linux;; -m) echo x86_64;; esac\n');
    await chmod(join(root, "tools/uname"), 0o755);
    const run = (args: string[], cwd = root) => Bun.spawnSync(args, {
      cwd, env: { ...process.env, PATH: `${join(root, "tools")}:${process.env.PATH}` },
    });
    expect(run(["bash", "build/desktop.sh", "bundle"]).exitCode).toBe(0);
    const extracted = run(["tar", "xzf", "dist/nanosync-desktop-linux-x64.tar.gz", "-C", "installed"]);
    expect(extracted.exitCode).toBe(0);
    expect(await readFile(join(root, "installed/bin/nanosync"), "utf8")).toBe("inert CLI fixture");
    const companion = join(root, "installed/lib/nanosync-desktop/nanosync-desktop");
    const launched = run([companion, "--client-dir", "/tmp/state with spaces"], join(root, "away"));
    expect(launched.exitCode).toBe(0);
    expect(launched.stdout.toString()).toContain(
      "/../../bin/nanosync\n--client-dir\n/tmp/state with spaces\n",
    );
    await rm(join(root, "bundle/Resources/build.json"));
    expect(run(["bash", "build/desktop.sh", "bundle"]).exitCode).not.toBe(0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
