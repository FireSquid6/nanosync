import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Cron } from '../../packages/cli/node_modules/croner/dist/croner.js';
import { parseJobs } from '../../packages/cli/src/jobs.ts';

interface Request {
  mode: 'config' | 'cron' | 'regex';
  source?: string;
  expression?: string;
  paths?: string[];
  after?: string;
  count?: number;
}
interface Result {
  accepted: boolean;
  message: string;
  groups: Record<string, {
    name: string;
    command: string[];
    timeout_ms: number | null;
    events: string[];
  }[]>;
  times: number[];
  matches: boolean[];
  due: boolean[];
}
interface Case { label: string; request: Request; gap?: 'refused' }

function oracle(request: Request): Result {
  const result: Result = { accepted: true, message: '', groups: {}, times: [], matches: [], due: [] };
  try {
    if (request.mode === 'config') {
      const groups = parseJobs(request.source!);
      result.groups = Object.fromEntries(Object.entries(groups).map(([group, jobs]) => [group,
        jobs.map(job => ({ name: job.name, command: job.command,
          timeout_ms: job.timeoutMs ?? null, events: job.file?.events ?? [] })),
      ]));
    } else if (request.mode === 'regex') {
      const source = JSON.stringify({ jobs: { dev: [{ name: 'benign', command: ['never-executed'],
        file: { pattern: request.expression, events: ['create'] } }] } });
      parseJobs(source);
      result.matches = request.paths!.map(path => new RegExp(request.expression!).test(path));
    } else {
      const cron = new Cron(request.expression!, { paused: true });
      try {
        result.times = cron.nextRuns(request.count ?? 4, new Date(request.after!)).map(date => +date);
        result.due = result.times.map(() => true);
      } finally { cron.stop(); }
    }
  } catch (error) {
    result.accepted = false;
    result.message = String(error);
  }
  return result;
}

async function probe(argv: string[], requests: Request[], zone: string) {
  const child = Bun.spawn(argv, {
    env: { ...process.env, TZ: zone, PATH: '/absent', NANOSYNC_LEGACY_CLI: '/absent/legacy' },
    stdin: new Blob([JSON.stringify(requests)]), stdout: 'pipe', stderr: 'pipe', timeout: 60_000,
  });
  const [exit, out, err] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  assert.equal(exit, 0, err);
  assert.equal(err, '');
  const results = JSON.parse(out) as Result[];
  assert.equal(results.length, requests.length);
  return results;
}

function compare(cases: Case[], expected: Result[], actual: Result[], zone: string) {
  for (const [index, item] of cases.entries()) {
    const baseline = expected[index]!;
    const blood = actual[index]!;
    const label = `${zone}: ${item.label}`;
    if (item.gap === 'refused') {
      assert(baseline.accepted && !blood.accepted, label);
      console.log(`GAP refused ${label}`);
    } else {
      assert.deepEqual({ ...blood, message: '' }, { ...baseline, message: '' }, label);
    }
  }
}

assert.equal(Bun.version, '1.4.2');
if (process.argv[2] === '--oracle') {
  const requests = JSON.parse(await Bun.stdin.text()) as Request[];
  process.stdout.write(JSON.stringify(requests.map(oracle)));
} else {
  assert(process.argv[2], 'usage: bun job-configuration.ts BLOOD_JOB_CONFIGURATION_FIXTURE');
  const executable = resolve(process.argv[2]);
  const cases: Case[] = [];
  const cron = (expression: string, after = '2026-02-01T00:00:00Z', gap?: Case['gap']) => {
    cases.push({ label: expression, gap,
      request: { mode: 'cron', expression, after, count: 4 } });
  };
  for (const expression of [
    '0 9 * * *', '*/15 9-17 * * MON-FRI', '0 0 1 * MON', '0 0 */2 * MON',
    '0 0 1 * */2', '0 0 * JAN,MAR SUN', '0 0 9 ? * ?', '0 0 9 ? * ? *',
    '30-30 2,2 * * *', '@DAILY', '@weekly', '0 0 29 FEB *',
  ]) cron(expression);
  for (const expression of ['*/5 * * * * *', '0 0 9 * * * 2026', '0 9 L * *',
    '0 9 LW * *', '0 9 15W * *', '0 9 * * MON#2', '0 9 * * FRI#L', '0 9 1 * +MON',
    '2026-06-01T09:00:00Z', '0 0 30 FEB *']) cron(expression, undefined, 'refused');
  for (const expression of [
    '5/10 * * * *', '*/61 * * * *', '*/0 * * * *', '0 9 * *', '@reboot',
  ]) cron(expression);

  const regex = (expression: string, paths: string[], gap?: Case['gap']) => {
    cases.push({ label: `RegExp ${JSON.stringify(expression)}`, gap,
      request: { mode: 'regex', expression, paths } });
  };
  regex('^src/.*\\.ts$', ['src/main.ts', 'src/nested/file.ts', 'src/file.js', 'docs/main.ts']);
  regex('(?:notes|docs)/[a-z0-9_-]+\\.md$', ['notes/one.md', 'docs/test-2.md', 'docs/TWO.md']);
  regex('file\\d+\\.txt', ['file12.txt', 'fileA.txt', 'file١.txt']);
  regex('^[\\s]+$', [' ', '\t', '\r', '\n', '\uFEFF', '\u0085']);
  regex('^\\D+$', ['notes', '123', '١']);
  regex('^\\W+$', ['---', 'notes', 'λ']);
  regex('^\\S+$', ['notes', '\uFEFF', '\u0085']);
  regex('^.$', ['a', '\n', '\r', '\u2028', '\u2029', '😀']);
  regex('^..$', ['ab', '😀', 'éa']);
  regex('^\\w+$', ['notes', 'café', 'λ']);
  regex('^\\Afile$', ['Afile', 'file']);
  regex('^\\p{L}+$', ['p{L}', 'notes', 'λ']);
  regex('^note(?=\\.md)', ['note.md', 'note.txt']);
  regex('(?<=docs/)note', ['docs/note.md', 'notes/note.md']);
  regex('^(note)\\1$', ['notenote', 'note']);
  regex('^a{2,3}?$', ['a', 'aa', 'aaa', 'aaaa']);
  regex('^a++$', ['aa']);
  regex('(?i)note', ['note']);
  regex('^\\u{41}$', ['A']);
  regex('[', ['note.md']);

  const unitPaths = ['', 'a', 'aa', 'é', '😀', '😀😀', 'a😀', '😀a', '\n', '\r\n'];
  for (const atom of ['.', '[^a]', '[😀]', '😀', '(?:😀)', '\\uD83D', '\\uDE00']) {
    for (const repeat of ['', '?', '+', '*?', '{2}', '{1,2}?']) {
      regex(`^(?:${atom}${repeat})$`, unitPaths);
    }
  }
  const advanced: [string, string[]][] = [
    ['^note(?!\\.md)', ['note.md', 'note.txt']],
    ['(?<!docs/)note', ['docs/note', 'notes/note']],
    ['^(?<word>note)\\k<word>$', ['note', 'notenote', 'notenotes']],
    ['^(a)?\\1b$', ['b', 'ab', 'aab']],
    ['^\\1(a)$', ['a', 'aa']],
    ['(?<=([ab]+)([bc]+))$', ['abc', 'abbc', 'x']],
    ['^\\bnote\\b$', ['note', 'notes', 'é note']],
    ['\\Bnote', ['anote', 'note', 'é note']],
    ['^[\\D]+$', ['123', 'é😀', 'a1']],
    ['^[\\W]+$', ['notes', 'é😀', '---']],
    ['^[\\S]+$', ['notes', '\uFEFF', '\u0085']],
    ['[[:alpha:]]', ['a', 'a]', ':]', '[']],
    ['^[]$', ['', 'a', ']']],
    ['^[^]$', ['a', '\n', '😀']],
    ['^a{word}$', ['a{word}', 'a']],
    ['^\\u{2}$', ['uu', 'A']],
    ['^\\1$', ['\x01', '1']],
    ['^\\8$', ['8', '\b']],
    ['^\\xZ$', ['xZ', 'Z']],
    ['^\\cA$', ['\x01', 'cA']],
    ['^[\\c0]$', ['\x10', '0']],
    ['^a\0b$', ['a\0b', 'a', 'ab']],
    ['^\\uD83D\\uDE00$', ['😀', '😀😀']],
    ['^\\é$', ['é', 'e']],
    ['^a$', ['a', 'a\n', 'a\r', 'a\u2028', 'a\u2029']],
    ['(?<x>a)(?<x>b)', ['ab']],
    ['(?:(?<x>a)|(?<x>b))\\k<x>', ['aa', 'bb', 'ab']],
    ['(?<\\u0061>note)\\k<a>', ['notenote', 'note']],
    ['(?=(a+))a*b\\1', ['aaba', 'aaaba', 'aba']],
    ['[a-\\d]', ['-', 'a', '3', 'z']],
    ['^\\😀$', ['😀', '😀😀']],
    ['\\k<missing>(?<x>a)', ['a']],
    ['(?i:note)', ['note', 'NOTE']],
    ['(?i)note', ['note']],
    ['^a{3,2}$', ['aa']],
    ['^\\', ['a']],
  ];
  for (const [expression, paths] of advanced) regex(expression, paths);

  cases.push({ label: 'RegExp 4097-byte compilation budget', gap: 'refused',
    request: { mode: 'regex', expression: 'a'.repeat(4097), paths: ['a'] } });
  cases.push({ label: 'RegExp bounded benign search work', gap: 'refused',
    request: { mode: 'regex', expression: 'z', paths: ['a'.repeat(12_000)] } });

  const configs = [
    'jobs: null\njobs: {dev: []}',
    'jobs: {dev: invalid, other: [], dev: [{name: ignored, name: kept, command: [], '
      + 'command: [echo, literal], timeoutMs: 0, timeoutMs: 12}]}',
    'jobs: {dev: [{name: x, command: [echo], command: []}]}',
    "jobs: {dev: [{name: x, command: [echo], file: {pattern: '[', pattern: literal, "
      + "events: [read], events: [create]}, cron: bad, cron: '@daily'}]}",
    'jobs: {dev: [], "d\\u0065v": [{name: x, command: [echo]}]}',
    `jobs: {${Array.from({ length: 101 }, () => 'dev: []').join(',')}}`,
    'jobs: {dev: [{name: x, command: [echo]}, {name: x, command: [echo]}]}',
  ];
  for (const [index, source] of configs.entries()) {
    cases.push({ label: `YAML ${index}`, request: { mode: 'config', source } });
  }
  cases.push({ label: 'YAML non-string group key', gap: 'refused',
    request: { mode: 'config', source: 'jobs: {1: []}' } });
  const utcRequests = cases.map(item => item.request);
  const utcOracle = await probe([process.execPath, import.meta.path, '--oracle'], utcRequests, 'UTC');
  compare(cases, utcOracle, await probe([executable], utcRequests, 'UTC'), 'UTC');

  for (const [zone, after, expressions] of [
    ['America/New_York', '2026-03-08T06:59:59Z', ['30 2 * * *', '30 2,14 * * *', '*/15 * * * *']],
    ['America/New_York', '2026-11-01T04:59:59Z', ['30 1 * * *', '30 1,2 * * *', '*/15 * * * *']],
    ['Europe/Berlin', '2026-03-29T00:59:59Z', ['30 2 * * *', '30 2,14 * * *']],
    ['Europe/Berlin', '2026-10-25T00:00:00Z', ['30 2 * * *', '30 2,14 * * *']],
    ['Australia/Lord_Howe', '2026-10-03T15:29:59Z', ['15 2 * * *', '15 2,14 * * *']],
    ['Australia/Lord_Howe', '2026-04-04T14:00:00Z', ['45 1 * * *', '45 1,2 * * *']],
    ['Asia/Kathmandu', '2026-02-01T00:00:00Z', ['0 9 * * *', '*/15 * * * *']],
  ] as const) {
    const localCases: Case[] = expressions.map(expression => ({ label: expression,
      request: { mode: 'cron', expression, after, count: 4 } }));
    const requests = localCases.map(item => item.request);
    compare(localCases, await probe([process.execPath, import.meta.path, '--oracle'], requests, zone),
      await probe([executable], requests, zone), zone);
  }
  const skippedDay: Case[] = [{ label: 'date-line gap spanning a calendar day', gap: 'refused',
    request: { mode: 'cron', expression: '30 12 30 DEC *', after: '2011-12-30T09:59:59Z', count: 4 } }];
  const skippedRequests = skippedDay.map(item => item.request);
  const skippedOracle = await probe(
    [process.execPath, import.meta.path, '--oracle'], skippedRequests, 'Pacific/Apia',
  );
  compare(skippedDay, skippedOracle, await probe([executable], skippedRequests, 'Pacific/Apia'), 'Pacific/Apia');
  console.log(`Job configuration: ${cases.length + 17} deterministic cases; `
    + 'no job execution; explicit gaps remain above');
}
