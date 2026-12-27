import { test, expect } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { desktopCompanion, launchDesktop } from '../src/desktop.ts';

function installation() {
  const root = mkdtempSync(join(tmpdir(), 'nanosync-desktop-'));
  mkdirSync(join(root, 'bin'));
  const cli = join(root, 'bin/nanosync');
  writeFileSync(cli, 'CLI fixture');
  return { root, cli, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

test('CLI-only installation fails without loading GUI dependencies or requiring a display', async () => {
  const fixture = installation();
  try {
    await expect(launchDesktop({ executablePath: fixture.cli })).rejects.toMatchObject({
      code: 'DESKTOP_NOT_INSTALLED', message: 'desktop app not installed', exitCode: 2,
    });
  } finally { fixture.cleanup(); }
});

test('installed companion resolves beside real CLI, not cwd or a PATH symlink', () => {
  const fixture = installation();
  try {
    const alias = join(fixture.root, 'alias');
    symlinkSync(fixture.cli, alias);
    expect(desktopCompanion(alias)).toBe(join(fixture.root, 'lib/nanosync-desktop/nanosync-desktop'));
  } finally { fixture.cleanup(); }
});

test('launcher forwards state directory and installed CLI path to detached companion', async () => {
  const fixture = installation();
  const server = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    fetch: async request => { received.resolve(await request.json()); return new Response('ok'); },
  });
  const received = Promise.withResolvers<{ args: string[]; cli: string; directory: string }>();
  try {
    mkdirSync(join(fixture.root, 'lib/nanosync-desktop'), { recursive: true });
    const companion = desktopCompanion(fixture.cli);
    writeFileSync(companion, `#!${process.execPath}\nawait fetch(${JSON.stringify(server.url.href)}, {method:'POST',body:JSON.stringify({args:process.argv.slice(2),cli:process.env.NANOSYNC_CLI_PATH,directory:process.env.NANOSYNC_CLIENT_DIRECTORY})});\n`);
    chmodSync(companion, 0o755);
    expect(await launchDesktop({ executablePath: fixture.cli, clientDirectory: fixture.root })).toEqual({ launched: true });
    expect(await received.promise).toEqual({ args: ['--client-dir', fixture.root], cli: fixture.cli, directory: fixture.root });
  } finally { await server.stop(); fixture.cleanup(); }
});
