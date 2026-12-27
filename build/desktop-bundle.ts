// Hutch's trusted-temp check rejects Nix's UID-mapped sandbox root; build the SDK layout directly.
import assert from "node:assert/strict";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const configUrl = new URL("../apps/desktop/electrobun.config.ts", import.meta.url);
const { default: config } = await import(configUrl.href);

const [kitArgument, bunArgument, outputArgument] = Bun.argv.slice(2);
assert(kitArgument && bunArgument && outputArgument, "Usage: desktop-bundle.ts <native-kit> <bun> <output>");
const kit = resolve(kitArgument), output = resolve(outputArgument);
const project = resolve("apps/desktop");
const manifest = JSON.parse(await readFile(join(kit, "native-devkit.json"), "utf8"));
assert.equal(manifest.product.version, "2.0.8");
assert.equal(manifest.target.os, "linux");
assert.equal(manifest.target.arch, "x64");
assert.equal(Bun.version, "1.4.4");
assert.equal(config.build.linux.bundleCEF, false, "Nix desktop supports the native WebKit renderer only");
assert.deepEqual(Object.keys(config.build.views), ["main"]);
const resources = join(output, "Resources");
await mkdir(join(output, "bin"), { recursive: true });
await mkdir(join(resources, "app/bun"), { recursive: true });
await mkdir(join(resources, "app/views/main"), { recursive: true });
const runtimeFiles = [
  "launcher", "libNativeWrapper.so", "libElectrobunCore.so", "libasar.so", "zig-zstd", "bspatch",
];
for (const name of runtimeFiles) {
  await cp(join(kit, name), join(output, "bin", name));
}
await cp(resolve(bunArgument), join(output, "bin/bun"));
for (const name of ["main.js", "preload-full.js", "preload-sandboxed.js"]) {
  await cp(join(kit, name), join(resources, name));
}
const exports = manifest.layout.sdks.javascript.exports as Record<string, string>;
for (const [entrypoint, target, outdir] of [
  [config.build.bun.entrypoint, "bun", join(resources, "app/bun")],
  [config.build.views.main.entrypoint, "browser", join(resources, "app/views/main")],
] as const) {
  const result = await Bun.build({
    entrypoints: [join(project, entrypoint)], target, outdir,
    plugins: [{
      name: "electrobun-sdk",
      setup(build) {
        build.onResolve({ filter: /^electrobun(?:\/.*)?$/ }, ({ path }) => {
          const key = path === "electrobun" ? "." : `.${path.slice("electrobun".length)}`;
          assert(exports[key], `Unsupported SDK import: ${path}`);
          return { path: join(kit, exports[key]) };
        });
      },
    }],
  });
  if (!result.success) throw new AggregateError(result.logs, "Desktop bundle failed");
}
const copies: Record<string, string> = config.build.copy;
for (const [source, destination] of Object.entries(copies)) {
  await cp(join(project, source), join(resources, "app", destination));
}
await writeFile(join(resources, "build.json"), JSON.stringify({
  mainProcess: "bun", electrobunVersion: manifest.product.version,
  runtimeVersions: { bun: Bun.version }, defaultRenderer: "native", availableRenderers: ["native"],
  buildEnvironment: "stable", updateAuthority: "direct", runtime: config.runtime,
}));
await writeFile(join(resources, "version.json"), JSON.stringify({
  ...config.app, hash: "nix", channel: "stable", baseUrl: "", updateAuthority: "direct",
}));
