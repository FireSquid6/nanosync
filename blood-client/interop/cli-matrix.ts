import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import help from './cli-help.json';

assert.equal(Bun.version, '1.4.2');
assert(process.argv[2], 'usage: bun cli-matrix.ts BLOOD_CLI');
const scratch = mkdtempSync('/tmp/ns-cli-matrix-');
const bin = join(scratch, 'bin');
mkdirSync(bin);
const cli = join(bin, 'nanosync');
copyFileSync(resolve(process.argv[2]), cli);
chmodSync(cli, 0o700);
const env = {
  ...process.env, PATH: bin, HOME: scratch, TERM: 'dumb',
  NANOSYNC_LEGACY_CLI: '/absent/legacy-nanosync',
};
const repository = resolve(import.meta.dir, '../..');
const definitions = new Map<string, string | undefined>();
for (const text of Object.values(help)) {
  for (const match of text.matchAll(/^  (--[a-z-]+)(?: <([^>]+)>)?/gm)) {
    definitions.set(match[1]!, match[2]);
  }
}
const errors: string[] = [];
let cases = 0;
function compare(args: string[]) {
  const command = [process.execPath, join(repository, 'packages/cli/src/main.ts'), ...args];
  const options = { cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' } as const;
  const expected = Bun.spawnSync(command, options);
  const actual = Bun.spawnSync([cli, ...args], options);
  cases++;
  const output = [actual.exitCode, actual.stdout.toString(), actual.stderr.toString()];
  const baseline = [expected.exitCode, expected.stdout.toString(), expected.stderr.toString()];
  if (JSON.stringify(output) !== JSON.stringify(baseline)) {
    errors.push(JSON.stringify({ args, expected: baseline, actual: output }));
  }
}
try {
  for (const [path, text] of Object.entries(help)) {
    const words = path.split(' ').filter(Boolean);
    const declared = new Set([...text.matchAll(/^  (--[a-z-]+)/gm)].map(match => match[1]!));
    for (const flag of ['--help', '-h']) {
      const actual = Bun.spawnSync([cli, ...words, flag], { cwd: scratch, env, stdin: 'ignore' });
      assert.equal(actual.exitCode, 0, path);
      assert.equal(actual.stdout.toString(), text, path);
      cases++;
    }
    compare([...words, 'help']);
    if (text.includes('[command]')) compare(words);
    compare([...words, '--unknown', '--json', '--non-interactive']);
    for (const [flag, operand] of definitions) {
      if (flag === '--help') continue;
      const value = operand === undefined ? [] : ['fixture-value'];
      compare([...words, flag, ...value, '--help']);
      if (declared.has(flag)) {
        if (operand !== undefined) compare([...words, `${flag}=fixture-value`, '--help']);
        compare([...words, flag, ...value, flag, ...value, '--json', '--non-interactive', '--help']);
      }
      const inherited = ['--server-dir', '--client-dir'].includes(flag);
      if (!inherited && !declared.has(flag)) {
        compare([...words, flag, ...value, '--json', '--non-interactive']);
      }
      if (declared.has(flag) && operand !== undefined) {
        compare([...words, '--json', '--non-interactive', flag]);
      }
    }
  }
  for (const args of [
    ['help', 'server', 'devices'], ['server', 'help', 'vaults'], ['job', 'help', 'trigger'],
    ['job', 'trigger', 'build', '--help'], ['job', 'trigger', '--json'],
    ['job', 'trigger', 'one', 'two', '--json'], ['server', 'init', 'extra', '--json'],
    ['server', 'run', '--json', '--json'], ['server', 'vaults', 'delete', '--force', '--json'],
    ['--json=true'], ['--json=false'], ['server', 'devices', 'view', '--json=true'],
  ]) compare(args);
  assert.equal(errors.length, 0, `${errors.length} mismatches in ${cases} cases:\n${errors.join('\n')}`);
  console.log(`complete CLI matrix: ${cases} cases; exact baseline help/flags/errors; `
    + 'PATH contains only Blood CLI, legacy absent');
} finally { rmSync(scratch, { recursive: true, force: true }); }
