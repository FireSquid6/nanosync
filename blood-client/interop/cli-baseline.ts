import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

assert.equal(Bun.version, '1.4.2');
const paths = ['', 'desktop', 'client', 'client daemon', 'client status', 'client connections',
  'client connections view', 'client connections add', 'client connections remove',
  'client vaults', 'client vaults view', 'client vaults connect', 'client vaults disconnect',
  'client vaults pause', 'client vaults resume', 'client sync',
  'server', 'server init', 'server run', 'server devices', 'server devices view',
  'server devices approve', 'server devices deny', 'server devices revoke',
  'server vaults', 'server vaults view', 'server vaults create', 'server vaults rename',
  'server vaults delete', 'server admin', 'server admin storage', 'server admin retention-dry-run',
  'server admin gc-dry-run', 'server admin scan', 'server admin diagnostics',
  'job', 'job approve', 'job run', 'job trigger'];
const baseline: Record<string, string> = {};
for (const path of paths) {
  const child = Bun.spawnSync([process.execPath, 'packages/cli/src/main.ts',
    ...path.split(' ').filter(Boolean), '--help'], { cwd: resolve(import.meta.dir, '../..') });
  assert.equal(child.exitCode, 0);
  baseline[path] = child.stdout.toString();
}
writeFileSync(resolve(import.meta.dir, 'cli-help.json'), JSON.stringify(baseline, null, 2) + '\n');
const cases = Object.entries(baseline).map(([path, help]) =>
  `        ${JSON.stringify(path)} => ${JSON.stringify(help)},`).join('\n');
writeFileSync(resolve(import.meta.dir, '../cli/help.blood'),
  `namespace nanosync_cli

pub fn command_help(command: str) -> Option<str> {
    let help = match command {
${cases}
        _ => return .None,
    }
    .Some(help)
}
`);
