import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Cron } from '../../packages/cli/node_modules/croner/dist/croner.js';
import { parseJobs } from '../../packages/cli/src/jobs.ts';

interface Request {
  mode: 'config' | 'cron' | 'regex' | 'timer';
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
  group_order: string[];
  times: number[];
  matches: boolean[];
  due: boolean[];
  pending: (number | null)[];
  waits: number[];
  deadlines: (number | null)[];
}
interface Case { label: string; request: Request; gap?: 'refused' | 'range' }

function timerOracle(request: Request, result: Result): void {
  let wall = +new Date(request.after!);
  const start = wall;
  const originalDate = Object.getOwnPropertyDescriptor(globalThis, 'Date')!;
  const originalSet = Object.getOwnPropertyDescriptor(globalThis, 'setTimeout')!;
  const originalClear = Object.getOwnPropertyDescriptor(globalThis, 'clearTimeout')!;
  class InjectedDate extends Date {
    constructor(value?: string | number | Date) { super(value === undefined ? wall : value.valueOf()); }
    static now() { return wall; }
  }
  const callbacks = new Map<number, { at: number; callback: () => void }>();
  let sequence = 0;
  Object.defineProperty(globalThis, 'Date', { value: InjectedDate });
  Object.defineProperty(globalThis, 'setTimeout', { value: (callback: () => void, delay: number) => {
    callbacks.set(++sequence, { at: wall + delay, callback });
    return sequence;
  } });
  Object.defineProperty(globalThis, 'clearTimeout', { value: (id: number) => callbacks.delete(id) });
  let cron: Cron | undefined;
  try {
    cron = new Cron(request.expression!, () => { result.times.push(wall); });
    result.pending.push(cron.nextRun()?.getTime() ?? null);
    for (const observation of request.paths!) {
      wall = +new Date(observation);
      const firedBefore = result.times.length;
      const pending = [...callbacks.entries()].find(([, timer]) => timer.at <= wall);
      if (pending) {
        callbacks.delete(pending[0]);
        pending[1].callback();
      }
      result.due.push(result.times.length !== firedBefore);
      const next = cron.nextRun()?.getTime() ?? null;
      result.pending.push(next);
      const timeout = [...callbacks.values()][0]?.at ?? null;
      result.deadlines.push(timeout === null ? null : (timeout - start) * 1_000_000);
      result.waits.push(Math.min(25, timeout === null ? 25 : Math.max(0, timeout - wall)) * 1_000_000);
    }
  } finally {
    cron?.stop();
    Object.defineProperty(globalThis, 'Date', originalDate);
    Object.defineProperty(globalThis, 'setTimeout', originalSet);
    Object.defineProperty(globalThis, 'clearTimeout', originalClear);
  }
}

function oracle(request: Request): Result {
  const result: Result = {
    accepted: true, message: '', groups: {}, group_order: [], times: [], matches: [], due: [],
    pending: [], waits: [], deadlines: [],
  };
  try {
    if (request.mode === 'config') {
      const groups = parseJobs(request.source!);
      result.group_order = Object.keys(groups);
      result.groups = Object.fromEntries(Object.entries(groups).map(([group, jobs]) => [group,
        jobs.map(job => ({ name: job.name, command: job.command,
          timeout_ms: job.timeoutMs ?? null, events: job.file?.events ?? [] })),
      ]));
    } else if (request.mode === 'timer') {
      timerOracle(request, result);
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

async function probe(argv: string[], requests: Request[], zone: string): Promise<Result[]> {
  if (requests.length > 80 || Buffer.byteLength(JSON.stringify(requests)) > 65_536) {
    assert(requests.length > 1, 'single request exceeds fixture transport budget');
    const middle = Math.floor(requests.length / 2);
    return [...await probe(argv, requests.slice(0, middle), zone),
      ...await probe(argv, requests.slice(middle), zone)];
  }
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
    } else if (item.gap === 'range') {
      assert(baseline.accepted && blood.accepted && baseline.times.length > 0, label);
      assert.deepEqual(blood.times, [], label);
      console.log(`GAP signed-nanosecond range ${label}`);
    } else {
      assert.deepEqual({ ...blood, message: '' }, { ...baseline, message: '' }, label);
    }
  }
}

function nestedGroupCases(): Case[] {
  const cases: Case[] = [];
  for (const [label, body, order] of [
    ['direct', '<<: {a: [], <<: {b: [], c: []}, d: []}', ['d', 'b', 'c', 'a']],
    ['sequence', '<<: [{a: [], <<: [{b: [], c: []}, {d: [], e: []}], f: []}, {g: [], h: []}]',
      ['f', 'd', 'e', 'b', 'c', 'a', 'h', 'g']],
    ['effective reversal counterexample',
      '<<: {a: [], <<: [{a: [], b: []}, {e: []}], b: []}, z: []', ['b', 'e', 'a', 'z']],
    ['raw replay counterexample',
      '<<: {a: [], <<: {a: [], c: []}, b: []}, z: []', ['b', 'c', 'a', 'z']],
    ['destination positions', 'before: [], <<: {a: [], <<: {b: [], c: []}, d: []}, after: []',
      ['before', 'd', 'b', 'c', 'a', 'after']],
    ['aliases', '<<: &base {a: [], <<: {b: [], c: []}, d: []}, <<: [null, *base, {}, ~]',
      ['d', 'b', 'c', 'a']],
    ['empty members', '<<: {a: [], <<: [null, {}, ~], b: []}', ['b', 'a']],
    ['empty sequence', '<<: {<<: []}', []],
    ['numeric final order', '<<: {a: [], <<: {10: [], 2: [], "01": [], 4294967295: []}, b: []}',
      ['2', '10', 'b', '01', '4294967295', 'a']],
  ] as const) {
    const request: Request = { mode: 'config', source: `jobs: {${body}}` };
    const baseline = oracle(request);
    assert(baseline.accepted, label);
    assert.deepEqual(baseline.group_order, order, label);
    cases.push({ label: `nested group ${label}`, request, gap: 'refused' });
  }
  for (const [label, body, winner] of [
    ['explicit winner', '<<: {a: invalid, <<: {a: []}}, a: [{name: outer, command: [never]}]', 'outer'],
    ['first effective source',
      '<<: {<<: [{a: [{name: first, command: [never]}]}, {a: invalid}]}', 'first'],
  ] as const) {
    const request: Request = { mode: 'config', source: `jobs: {${body}}` };
    const baseline = oracle(request);
    assert(baseline.accepted, label);
    assert.equal(baseline.groups.a?.[0]?.name, winner, label);
    cases.push({ label: `nested group ${label}`, request, gap: 'refused' });
  }
  for (const [label, body, accepted, gap] of [
    ['direct control', '<<: {a: [], b: []}', true, undefined],
    ['empty control', '<<: [null, {}, ~]', true, undefined],
    ['duplicate guard', '<<: {<<: {a: [], a: []}}', true, 'refused'],
    ['normalized collision guard', '<<: {<<: {1: [], "1": []}}', true, 'refused'],
    ['null guard', '<<: {<<: null}', false, undefined],
    ['missing alias guard', '<<: {<<: *missing}', false, undefined],
    ['recursive alias guard', '<<: &base {<<: *base}', false, undefined],
    ['invalid argv guard', '<<: {<<: {a: [{name: x, command: []}]}}', false, undefined],
    ['unsafe number guard', '<<: {<<: {9007199254740993: []}}', true, 'refused'],
  ] as const) {
    const request: Request = { mode: 'config', source: `jobs: {${body}}` };
    assert.equal(oracle(request).accepted, accepted, label);
    cases.push({ label: `nested group ${label}`, request, gap });
  }
  return cases;
}

function mergeCases(): Case[] {
  const cases: Case[] = [];
  const add = (label: string, source: string, accepted: boolean, gap?: Case['gap']) => {
    const request: Request = { mode: 'config', source };
    assert.equal(oracle(request).accepted, accepted, label);
    cases.push({ label: `YAML merge ${label}`, request, gap });
  };
  for (const key of ['<<', '"<<"', "'<<'", '"\\x3c<"', '!!str <<', '!!merge <<',
    '!<tag:yaml.org,2002:merge> <<', '!!%6derge <<', '!merge <<', '!custom <<']) {
    for (const [body, name] of [
      [`${key}: {name: x, command: [echo, ok]}`, 'x'],
      [`name: kept, ${key}: {name: x, command: [echo, ok]}`, 'kept'],
      [`${key}: {name: x, command: [echo, ok]}, name: kept`, 'kept'],
      [`name: first, ${key}: {name: x, command: [echo, ok]}, name: last`, 'last'],
      [`${key}: {name: ignored, name: x, command: [], command: [echo, ok], `
        + 'timeoutMs: 0}, timeoutMs: 12', 'x'],
    ] as const) {
      const source = `jobs: {dev: [{${body}}]}`;
      const result = oracle({ mode: 'config', source });
      assert.equal(result.groups.dev?.[0]?.name, name);
      assert.deepEqual(result.groups.dev?.[0]?.command, ['echo', 'ok']);
      add(body, source, true);
    }
  }
  for (const source of [
    'jobs: {dev: [&sample {name: x, command: [echo, ok]}], other: [{<<: *sample, name: y}]}',
    'jobs: {dev: [{<<: {name: x, command: [echo], cron: bad}, cron: "@daily"}]}',
    'jobs: {dev: [{<<: {name: x, command: [echo], file: invalid}, file: {pattern: x, events: [create]}}]}',
    'jobs: {dev: [{name: x, command: [echo], '
      + 'file: {events: [update], <<: {pattern: x, events: [read]}}}]}',
    'jobs: {dev: [&sample {name: x, command: [echo], '
      + 'file: &file {pattern: x, events: [create]}}], '
      + 'other: [{<<: *sample, name: y, file: {<<: *file, events: [delete]}}]}',
    'jobs: {dev: [{<<: {name: x, command: [echo, "literal; not a shell", ""]}}]}',
    'jobs: {dev: [{<<: {name: x, command: [echo], timeoutMs: 2147483647}}]}',
    'jobs: {dev: [{<<: {name: x, command: [echo], timeoutMs: 1}}]}',
  ]) add(source, source, true);
  for (const body of [
    '<<: {name: x, command: []}', '<<: {name: bad/name, command: [echo]}',
    '<<: {name: x, command: [false]}', '<<: {name: x, command: [echo, "\\0"]}',
    '<<: {name: x, command: [echo], timeoutMs: 0}',
    '<<: {name: x, command: [echo], timeoutMs: 2147483648}',
    '<<: {name: x, command: [echo], timeoutMs: "1"}',
    '<<: {name: x, command: [echo], cron: nonsense}',
    '<<: {name: x, command: [echo], file: {pattern: "[", events: [create]}}',
    '<<: {name: x, command: [echo], file: {pattern: x, events: [read]}}',
    '<<: {name: x, command: [echo], unknown: x}', '<<: {name: x, command: [echo]}, command: []',
    '<<: *missing', '<<: null', '<<: text', '<<: 1', '<<: []', '<<: [null]',
    '<<: {name: x, command: [echo], file: {<<: {pattern: x, events: [create], unknown: x}}}',
  ]) add(body, `jobs: {dev: [{${body}}]}`, false);
  add('duplicate names', 'jobs: {dev: [&sample {name: x, command: [echo]}, {<<: *sample}]}', false);
  for (const [body, name, command] of [
    ['<<: {name: x, command: [echo]}, <<: {name: y, command: [printf]}', 'x', ['echo']],
    ['<<: [{name: x, command: [echo]}, {name: y, command: [printf]}]', 'x', ['echo']],
    ['<<: [{name: y, command: [printf]}, {name: x, command: [echo]}]', 'y', ['printf']],
    ['<<: {name: x}, <<: {command: [echo]}', 'x', ['echo']],
    ['<<: [{name: x}, {command: [echo]}]', 'x', ['echo']],
    ['name: x, command: [echo], <<: [null]', 'x', ['echo']],
  ] as const) {
    const source = `jobs: {dev: [{${body}}]}`;
    const result = oracle({ mode: 'config', source });
    assert.equal(result.groups.dev?.[0]?.name, name);
    assert.deepEqual(result.groups.dev?.[0]?.command, command);
    add(body, source, true);
  }
  for (const body of [
    '<<: [{name: ignored, name: x, command: [], command: [echo]}, {name: later, command: [printf]}]',
    '<<: {name: ignored, name: x, command: [], command: [echo]}, <<: {name: later, command: [printf]}',
    '<<: [{name: x}, {}], <<: {name: later, command: [echo]}',
    '<<: {name: x}, <<: [null, {name: later, command: [echo]}, {}]',
    '<<: [{name: x}], <<: [{name: later}, {command: [echo]}]',
    'name: x, <<: [{name: later, command: [echo]}], <<: {name: last}',
    '<<: {name: later, command: [echo]}, name: x, <<: [{name: last}]',
    '<<: [{name: later, command: [echo]}], <<: {name: last}, name: first, name: x',
    'name: x, command: [echo], <<: []', 'name: x, command: [echo], <<: [null, ~, {}, null]',
  ]) {
    const source = `jobs: {dev: [{${body}}]}`;
    const job = oracle({ mode: 'config', source }).groups.dev?.[0];
    assert.equal(job?.name, 'x');
    assert.deepEqual(job?.command, ['echo']);
    add(body, source, true);
  }
  for (const body of [
    '<<: [{pattern: ignored, pattern: literal, events: [read], events: [create]}, '
      + '{pattern: "[", events: [delete]}]',
    '<<: {pattern: literal}, <<: [{pattern: "[", events: [create]}]',
    '<<: [{pattern: literal}], <<: {pattern: "[", events: [create]}',
    'events: [create], <<: [{pattern: literal, events: [read]}], <<: {events: [delete]}',
    '<<: {pattern: literal, events: [read]}, events: [create], <<: [{events: [delete]}]',
    '<<: [{pattern: literal, events: [read]}], <<: {events: [delete]}, events: [read], events: [create]',
    'pattern: literal, events: [create], <<: [null, {}, ~], <<: []',
  ]) {
    const source = `jobs: {dev: [{name: x, command: [echo], file: {${body}}}]}`;
    assert.deepEqual(oracle({ mode: 'config', source }).groups.dev?.[0]?.events, ['create']);
    add(body, source, true);
  }
  add('sequence aliases in job and file', 'jobs: {dev: [&sample {name: base, command: [echo], '
    + 'file: &file {pattern: literal, events: [create]}}], other: [{<<: [*sample, {name: later}], '
    + 'name: x, file: {<<: [*file, {events: [delete]}]}}]}', true);
  for (const scope of ['job', 'file']) {
    for (const merge of ['[]', '[{}]', '[null]', '[~]', '[null, {}, null]', '{}',
      '[text]', '[false]', '[1]', '[[]]', 'null', '~', '[,]']) {
      const source = scope === 'job' ? `jobs: {dev: [{name: x, command: [echo], <<: ${merge}}]}`
        : `jobs: {dev: [{name: x, command: [echo], file: {pattern: x, events: [create], <<: ${merge}}}]}`;
      const unsupported = ['[text]', '[false]', '[1]', '[[]]'].includes(merge);
      add(`${scope} empty/null/unsupported ${merge}`, source,
        !['null', '~', '[,]'].includes(merge), unsupported ? 'refused' : undefined);
    }
  }
  for (const body of [
    '<<: [{name: x, command: []}, {command: [echo]}]',
    '<<: [{name: x, command: [echo]}, {unknown: x}]',
    'name: x, command: [echo], <<: [{unknown: x}]',
    'name: x, command: [echo], file: {<<: [{pattern: x, events: [create]}, {unknown: x}]}',
  ]) add(body, `jobs: {dev: [{${body}}]}`, false);
  for (const body of [
    '<<: {<<: {name: x, command: [echo]}}',
    '<<: [{name: x, command: [echo]}, {<<: {name: later}}]',
  ]) add(body, `jobs: {dev: [{${body}}]}`, true);
  for (const body of [
    '<<: [{<<: {name: x, command: [echo]}}, {name: later, command: [printf]}]',
    '<<: [{name: x}, {<<: {name: deep, command: [echo]}}]',
    '<<: {name: x, <<: {name: deep, command: [echo]}}',
    '<<: {<<: {name: deep, command: [echo]}, name: x}',
    'name: x, <<: {<<: {name: deep, command: [echo]}}',
    '<<: {<<: [{name: x}, {name: later, command: [echo]}]}, <<: {name: last}',
    '<<: {name: ignored, name: x, <<: {name: deep, command: [echo]}}',
  ]) {
    const source = `jobs: {dev: [{${body}}]}`;
    const job = oracle({ mode: 'config', source }).groups.dev?.[0];
    assert.equal(job?.name, 'x');
    assert.deepEqual(job?.command, ['echo']);
    add(`nested ${body}`, source, true);
  }
  for (const body of [
    '<<: [{<<: {pattern: literal, events: [create]}}, {pattern: "[", events: [delete]}]',
    '<<: {events: [create], <<: {pattern: literal, events: [read]}}',
    'events: [create], <<: {<<: {pattern: literal, events: [delete]}}',
  ]) {
    const source = `jobs: {dev: [{name: x, command: [echo], file: {${body}}}]}`;
    assert.deepEqual(oracle({ mode: 'config', source }).groups.dev?.[0]?.events, ['create']);
    add(`nested file ${body}`, source, true);
  }
  for (const body of [
    '<<: [{name: x, command: [echo]}, {<<: {unknown: x}}]',
    'name: x, command: [echo], <<: {<<: null}',
    'name: x, command: [echo], file: {pattern: literal, events: [create], <<: {<<: {unknown: x}}}',
  ]) add(`nested invalid ${body}`, `jobs: {dev: [{${body}}]}`, false);
  for (const file of [false, true]) {
    for (const branching of [false, true]) {
      const base = file ? 'pattern: literal, events: [create]' : 'name: x, command: [echo]';
      const within = branching ? 12 : 31;
      let source = `jobs: {defs: [&a0 {${base}}`;
      for (let index = 1; index <= within + 1; index++) {
        const previous = index - 1;
        const merge = branching ? `[*a${previous}, *a${previous}]` : `*a${previous}`;
        source += `,&a${index} {<<: ${merge}}`;
      }
      source += '], defs: [], dev: [';
      for (const [label, index, gap] of [
        ['within', within, undefined], ['over', within + 1, 'refused'],
      ] as const) {
        const job = file ? `{name: x, command: [echo], file: *a${index}}` : `*a${index}`;
        add(`nested ${file ? 'file' : 'job'} ${branching ? 'work' : 'depth'} ${label}`,
          `${source}${job}]}`, true, gap);
      }
    }
  }
  for (const key of ['<<', '"<<"', "'<<'", '"\\x3c<"', '!!str <<', '!!merge <<', '!custom <<']) {
    for (const body of [
      `${key}: {jobs: {kept: []}}`,
      `jobs: {kept: []}, ${key}: {jobs: invalid}`,
      `${key}: {jobs: invalid}, jobs: {kept: []}`,
      `${key}: [{jobs: {kept: []}}, {jobs: invalid}]`,
      `${key}: {jobs: {kept: []}}, ${key}: {jobs: invalid}`,
      `${key}: [{<<: {jobs: {kept: []}}}, {jobs: invalid}]`,
      `${key}: {jobs: invalid, jobs: {kept: []}}`,
      `jobs: {kept: []}, ${key}: [null, {}, ~]`,
    ]) {
      const source = `{${body}}`;
      assert.deepEqual(oracle({ mode: 'config', source }).group_order, ['kept']);
      add(`root ${body}`, source, true);
    }
  }
  for (const body of [
    '<<: {jobs: {}, unknown: private-sentinel}',
    'jobs: {}, <<: [{jobs: {}}, {unknown: private-sentinel}]',
    '<<: [{jobs: invalid}, {jobs: {}}]',
    '<<: {jobs: {dev: [{name: x, command: []}]}}',
    'jobs: {}, <<: null', 'jobs: {}, <<: ~', 'jobs: {}, <<: *missing',
  ]) add(`root invalid ${body}`, `{${body}}`, false);
  for (const merge of ['private-sentinel', '[private-sentinel]', '[[]]', '[false]', '[1]']) {
    const accepted = merge !== 'private-sentinel';
    add(`root unsupported ${merge}`, `{jobs: {}, <<: ${merge}}`, accepted, accepted ? 'refused' : undefined);
  }
  for (const [source, order] of [
    ['jobs: {<<: {dev: []}}', ['dev']],
    ['jobs: {before: [], <<: {middle: [], before: invalid}, after: []}', ['before', 'middle', 'after']],
    ['jobs: {<<: {middle: [], end: invalid}, after: [], end: []}', ['end', 'middle', 'after']],
    ['jobs: {<<: [{z: [], same: []}, {a: [], same: invalid}], last: []}', ['same', 'z', 'a', 'last']],
    ['jobs: {before: [], <<: {10: [], 2: [], true: [], null: [], 1.5: [], "01": []}, after: []}',
      ['2', '10', 'before', '01', '1.5', 'null', 'true', 'after']],
    ['jobs: {<<: {!!str 01: [], !!int 2: [], !!bool true: [], !!null null: []}}', ['2', 'null', 'true', '01']],
    ['jobs: {dev: [], <<: {dev: invalid}}', ['dev']],
    ['jobs: {<<: {9007199254740993: []}}', ['9007199254740992']],
  ] as const) {
    assert.deepEqual(oracle({ mode: 'config', source }).group_order, order);
    add('group source order', source, true, source.includes('9007199254740993') ? 'refused' : undefined);
  }
  for (const source of ['jobs: {<<: {"bad/group": []}}', 'jobs: {<<: {dev: []}, dev: invalid}']) {
    add('group invalid effective value', source, false);
  }
  for (const keys of [
    [['a', 'a'], ['b', 'b'], ['c', 'c'], ['d', 'd'], ['e', 'e'], ['f', 'f']],
    [['a', 'a'], ['10', '10'], ['b', 'b'], ['2', '2'], ['"01"', '01'], ['4294967295', '4294967295']],
    [['!!str a', 'a'], ['!!int 10', '10'], ['!!bool true', 'true'], ['!!null null', 'null'], ['!!str 01', '01']],
  ]) {
    for (let offset = 0; offset < keys.length; offset++) {
      const pairs = [...keys.slice(offset), ...keys.slice(0, offset)];
      const inheritedOrder = pairs.map(([, normalized]) => normalized!).reverse();
      const fields = pairs.map(([spelling]) => `${spelling}: []`).join(', ');
      const sorted = (order: string[]) => Object.keys(Object.fromEntries(order.map(key => [key, []])));
      for (const [body, order] of [
        [`<<: {${fields}}`, sorted(inheritedOrder)],
        [`before: [], <<: {${fields}}, after: []`, sorted(['before', ...inheritedOrder, 'after'])],
        [`<<: [{${fields}}, {later: []}], <<: {last: []}`, sorted([...inheritedOrder, 'later', 'last'])],
        [`<<: &base {${fields}}, <<: [null, *base, {}, ~]`, sorted(inheritedOrder)],
      ] as const) {
        const source = `jobs: {${body}}`;
        assert.deepEqual(oracle({ mode: 'config', source }).group_order, order, source);
        add('unique group source rotation', source, true);
      }
    }
  }
  for (const key of ['<<', '"<<"', "'<<'", '"\\x3c<"', '!!str <<', '!!merge <<', '!custom <<']) {
    const source = `jobs: {${key}: {a: [], b: []}, c: []}`;
    assert.deepEqual(oracle({ mode: 'config', source }).group_order, ['b', 'a', 'c']);
    add('group merge key spelling', source, true);
  }
  for (const [body, order, gap] of [
    ['a: [], <<: {a: invalid, b: [], c: []}, d: [], b: []', ['a', 'c', 'b', 'd'], undefined],
    ['<<: {a: [], b: [], c: []}, b: [], <<: {d: [], b: invalid, e: []}', ['c', 'b', 'a', 'e', 'd'], undefined],
    ['<<: {a: [], b: [], a: [], c: []}', ['c', 'a', 'b'], 'refused'],
    ['<<: {1: [], 01: [], "1": [], a: []}', ['1', 'a'], 'refused'],
    ['<<: {!!str true: [], !!bool true: []}', ['true'], 'refused'],
    ['<<: {a: [], <<: {b: [], c: []}, d: []}', ['d', 'b', 'c', 'a'], 'refused'],
    ['<<: [{a: [], <<: [{b: [], c: []}, {d: [], e: []}], f: []}, {g: [], h: []}]',
      ['f', 'd', 'e', 'b', 'c', 'a', 'h', 'g'], 'refused'],
  ] as const) {
    const source = `jobs: {${body}}`;
    assert.deepEqual(oracle({ mode: 'config', source }).group_order, order);
    add('group explicit or unproven order', source, true, gap);
  }
  for (const body of [
    '<<: {a: invalid, b: []}, a: [{name: final, command: [never]}]',
    'a: [{name: final, command: [never]}], <<: {a: invalid, b: []}',
    '<<: [{a: [{name: final, command: [never]}], b: []}, {a: invalid}]',
    '<<: {a: [{name: final, command: [never]}], b: []}, <<: {a: invalid, c: []}',
  ]) {
    const source = `jobs: {${body}}`;
    assert.equal(oracle({ mode: 'config', source }).groups.a?.[0]?.name, 'final');
    add('group winning value', source, true);
  }
  for (const body of [
    '<<: null', '<<: private-sentinel', '<<: *missing', '<<: {a: invalid}',
    '<<: {a: [{name: x, command: []}]}', '<<: {a: [{name: x, command: [false]}]}',
    '<<: {a: [{name: x, command: [echo, "\\0"]}]}',
  ]) add('group invalid shape or scalar', `jobs: {${body}}`, false);
  for (const body of ['<<: [private-sentinel]', '<<: [[]]', '<<: [false]', '<<: [1]',
    '<<: {!!int 01: []}', '<<: {!!float 1.0: []}', '<<: {<<: []}']) {
    add('group reserved source', `jobs: {${body}}`, true, 'refused');
  }
  const hundredGroups = Array.from({ length: 100 }, (_, index) => `g${index}: []`).join(',');
  add('group source cap within', `jobs: {<<: {${hundredGroups}}}`, true);
  add('group source cap over', `jobs: {<<: {${hundredGroups}, extra: []}}`, false);
  add('group aggregate cap over', `jobs: {<<: {${hundredGroups}}, extra: []}`, false);
  for (const level of ['group', 'root', 'job', 'file']) {
    const within = level === 'group' ? 322 : 321;
    let source = `jobs: {<<: &base {${hundredGroups}}${',<<: *base'.repeat(within - 1)}`;
    if (level === 'root') source = `<<: {${'jobs: invalid,'.repeat(100)}}\n${source}`;
    if (level === 'job') source += `,g0: [{name: x, command: [echo], <<: {${'command: [echo],'.repeat(100)}}}]`;
    if (level === 'file') source += ',g0: [{name: x, command: [echo], file: {pattern: literal, events: [create], '
      + `<<: {${'pattern: literal,'.repeat(100)}}}}]`;
    add(`group shared ${level} budget within`, `${source}}`, true);
    add(`group shared ${level} budget over`, `${source},<<: *base}`, true, 'refused');
  }
  for (const shape of ['null', '{}']) {
    const within = shape === 'null' ? 65 : 32;
    const source = `jobs: {<<: &many [${`${shape},`.repeat(1000)}]${',<<: *many'.repeat(within - 1)}`;
    add(`group repeated ${shape} within`, `${source}}`, true);
    add(`group repeated ${shape} over`, `${source},<<: *many}`, true, 'refused');
  }
  add('root unsafe numeric group stays refused', '<<: {jobs: {9007199254740993: []}}', true, 'refused');
  for (const branching of [false, true]) {
    const within = branching ? 12 : 30;
    let source = '{jobs: [&a0 {jobs: {}}';
    for (let index = 1; index <= within + 1; index++) {
      const previous = index - 1;
      const merge = branching ? `[*a${previous}, *a${previous}]` : `*a${previous}`;
      source += `,&a${index} {<<: ${merge}}`;
    }
    source += '], jobs: {}';
    add(`root ${branching ? 'work' : 'depth'} within`, `${source}, <<: *a${within}}`, true);
    add(`root ${branching ? 'work' : 'depth'} over`, `${source}, <<: *a${within + 1}}`, true, 'refused');
  }
  const rootWork = `{<<: {${'jobs: invalid,'.repeat(1000)}}, jobs: {dev: [&sample {name: base, `
    + 'command: [echo],'.repeat(1000) + '}'
    + Array.from({ length: 31 }, (_, index) => `,{<<: *sample, name: j${index}}`).join('');
  add('root shared job budget within', `${rootWork}]}}`, true);
  add('root shared job budget over', `${rootWork},{<<: *sample, name: over}]}}`, true, 'refused');
  const base = `jobs: {dev: [&sample {name: base, ${'command: [echo],'.repeat(1000)}}`;
  const aliases = Array.from({ length: 32 }, (_, index) => `,{<<: *sample, name: j${index}}`);
  const within = base + aliases.join('');
  add('shared scan budget within', `${within}]}`, true);
  add('shared scan budget over', `${within},{<<: *sample, name: over}]}`, true, 'refused');
  for (const file of [false, true]) {
    for (const shape of ['null', '{}', 'keys'] as const) {
      const body = shape === 'keys' ? '<<: [],'.repeat(1000) : `<<: [${`${shape},`.repeat(1000)}]`;
      const job = file ? `name: x, command: [echo], file: {pattern: literal, events: [create], ${body}}`
        : `name: x, command: [echo], ${body}`;
      const count = { keys: 21, '{}': 32, null: 65 }[shape]!;
      const source = `jobs: {base: [&sample {${job}}]`
        + Array.from({ length: count - 1 }, (_, index) => `,g${index}: [*sample]`).join('');
      add(`${file ? 'file' : 'job'} ${shape} work within`, `${source}}`, true);
      add(`${file ? 'file' : 'job'} ${shape} work over`, `${source},over: [*sample]}`, true, 'refused');
    }
  }
  const plain = `jobs: {base: [&sample {name: x, ${'command: [echo],'.repeat(1000)}}]`
    + Array.from({ length: 33 }, (_, index) => `,g${index}: [*sample]`).join('') + '}';
  assert(34 * 2003 > 65_536);
  add('nonmerge alias reuse above merge-only work allowance', plain, true);
  const nested = '['.repeat(33) + ']'.repeat(33);
  const deep = `jobs: {dev: [{<<: {name: x, command: ${nested}}, command: [echo]}]}`;
  add('shadowed depth still bounded', deep, true, 'refused');
  return cases;
}

assert.equal(Bun.version, '1.4.2');
const cronerManifest = new URL('../../packages/cli/node_modules/croner/package.json', import.meta.url);
assert.equal((await Bun.file(cronerManifest).json()).version, '11.0.1');
if (process.argv[2] === '--oracle') {
  const requests = JSON.parse(await Bun.stdin.text()) as Request[];
  process.stdout.write(JSON.stringify(requests.map(oracle)));
} else if (process.argv[2] === '--nested-groups-oracle') {
  const cases = nestedGroupCases();
  console.log(JSON.stringify(cases.map(item => ({ ...item, result: oracle(item.request) }))));
  console.log(`nested group oracle: ${cases.length} cases characterized; no Blood comparison`);
} else if (process.argv[3] === '--merges' || process.argv[3] === '--nested-groups') {
  const cases = process.argv[3] === '--merges' ? mergeCases() : nestedGroupCases();
  const requests = cases.map(item => item.request);
  compare(cases, await probe([process.execPath, import.meta.path, '--oracle'], requests, 'UTC'),
    await probe([resolve(process.argv[2]!)], requests, 'UTC'), 'UTC');
  const refused = cases.filter(item => item.gap).length;
  const scope = process.argv[3]!.slice(2);
  console.log(`job configuration ${scope}: ${cases.length} cases; ${refused} explicit refusals`);
} else {
  assert(process.argv[2], 'usage: bun job-configuration.ts BLOOD_JOB_CONFIGURATION_FIXTURE');
  const executable = resolve(process.argv[2]);
  const cases: Case[] = mergeCases();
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
    '2026-06-01T09:00:00Z', '0 0 30 FEB *']) cron(expression);
  for (const expression of [
    '* * * * * *', '7,37 * * * * *', '*/60 * * * * *',
    '0-59/17 10,20 9-10 * * *', '0 0 9 * * * 2026-2030/2',
    '0 0 9 1 JAN * */2', '0 0 9 1 JAN * */3', '0 0 9 * * * */10000',
    '0 0 0 29 FEB * 2096,2104', '0 0 0 1 * * 2027',
    '0 9 L,15 * *', '0 9 1W,15W,31W * *', '0 9 31W FEB *',
    '0 9 * * MON-FRI#2', '0 9 * * FRI-SUN#L', '0 9 * * 1-5/2#3',
    '0 9 * * */2#L', '0 9 1 * +MON', '0 9 */2 * +MON',
    '0 9 * * +MON', '0 9 30 FEB MON', '0 9 30 FEB +MON',
    '0 9 31 APR *', '0 0 30 FEB *', '0 0 * * 7', '0 0 * * FRI-SUN',
    '0 0 * * 0-7', '0 0 * * */7', '0 0 */31 * *', '0 0 * */12 *',
    '2026-06-01T09:00:00.123Z', '2026-06-01T09:00:00.123456789Z',
    '2026-06-01T09:00:00+05:45', '2026-06-01T09:00:00',
    '2020-06-01T09:00:00Z', '0\u00a09\uFEFF* * *',
  ]) cron(expression);
  for (const expression of [
    '5/10 * * * *', '*/61 * * * *', '*/0 * * * *', '0 9 * *', '@reboot', '0 9 LW,L * *', '0 9 1W-5W * *',
    '0 9 */2W * *', '0 9 * * MON#0', '0 9 * * MON#6', '0 9 * * MON#',
    '0 9 * * *#2', '0 9 * * +', '0 9 * * MON##2', '0 9 * JANJAN *',
    '0 9 * JAN1 *', '0 9 * * MONDAY', '0 9 * * 7-0', '0 9 * * 8',
    '0 0 9 * * * 0', '0 0 9 * * * 10000', '0 0 9 * * * 2026/2',
    '0 0 9 * * * */10001',
  ]) cron(expression);

  for (const day of ['L', 'LW', '1W', '15W', '28W', '29W', '30W', '31W', 'L,1', '*']) {
    for (const weekday of ['*', 'MON#2', 'FRI#L', '+MON', '+SUN#1']) {
      cron(`0 9 ${day} * ${weekday}`, '2026-01-30T00:00:00Z');
    }
  }
  for (const expression of [
    '2026-06-01T09:00', '2026-06-01T09:00Z',
    '2026-06-01T09:00+05:45', '2026-06-01T09:00-04:00',
  ]) cron(expression);
  for (const expression of [
    '2026-06-01T09:00+0545', '2026-06-01T09:00-0400',
    '2026-06-01T09:00:00+0000', '2026-06-01T09:00:00-0000',
    '2026-06-01T09:00:00.123456789+0545', '2026-06-01T09:00:00.123-0400',
    '2026-06-01T09:00+2359', '2026-06-01T09:00-2359',
    '2026-06-01T24:00', '2026-06-01T24:00Z', '2026-06-01T24:00:00',
    '2026-06-01T24:00:00.0000000000Z', '2026-12-31T24:00Z',
    '2028-02-29T24:00:00.0000000000+0545', '2026-06-01T24:00-04:00',
    '2026-06-01T24:01Z', '2026-06-01T24:00:01Z', '2026-06-01T24:00:00.0000000001Z',
    '2026-06-01T09:00+2400', '2026-06-01T09:00+2360', '2026-06-01T09:00+545',
    '2026-06-01T09:00+05', '2026-06-01T09:00+05x5',
    '2026-06-01T24:00:00.Z', '2026-06-01T24:00.000Z',
  ]) cron(expression);
  for (const expression of [
    '2026-06-01 09:00', '2026-06-01 09:00z', '2026-06-01t09:00z',
    '2026-06-01 09:00:00.123456789+0545', '2026-06-01 09:00-04:00',
    ' \t2026-06-01  24:00Z\r\n', '2028-02-29 24:00Z',
    '2026-03-08 02:30', '2026-11-01 01:30',
    '2026-06-01 24:01Z', '\f2026-06-01\t09:00Z\f',
  ]) cron(expression);
  for (const whitespace of ['\v', '\u2028', '\u2029']) {
    const text = '2026-06-01 09:00:00';
    cron(`${text}${whitespace}`);
    cron(`${whitespace}${text}${whitespace}`);
    if (whitespace !== '\v') cron(`${whitespace}${text}`);
  }
  cron('\v2026-06-01 09:00:00', undefined, 'refused');
  for (const expression of ['2026-02-30 09:00Z', '2026-02-29 24:00', '2026-04-31 09:00:00+0545',
    '2026-06-01 09:00+05', '2026-06-01 09:00+2400',
  ]) cron(expression, undefined, 'refused');
  cron('2026-06-01 09:00 UTC');
  cron('2026-02-30T24:00Z', undefined, 'refused');
  cron('2262-04-11T24:00Z', undefined, 'refused');
  cron('2026-02-30T09:00:00Z', undefined, 'refused');

  const timer = (expression: string, after: string, observations: string[]) => {
    cases.push({ label: `timer ${expression} from ${after}`,
      request: { mode: 'timer', expression, after, paths: observations } });
  };
  timer('* * * * * *', '2026-02-01T00:00:00.100Z', [
    '2026-02-01T00:00:00.999Z', '2026-02-01T00:00:01Z',
    '2026-02-01T00:00:01Z', '2026-02-01T00:00:05.700Z',
    '2026-02-01T00:00:05.700Z', '2026-02-01T00:00:06Z',
  ]);
  timer('7,37 * * * * *', '2026-02-01T00:00:07Z', [
    '2026-02-01T00:00:36.999Z', '2026-02-01T00:00:37Z', '2026-02-01T00:05:07Z',
  ]);
  timer('2026-02-01T00:00:01.123Z', '2026-02-01T00:00:00Z', [
    '2026-02-01T00:00:01Z', '2026-02-01T00:00:01.122Z',
    '2026-02-01T00:00:01.123Z', '2026-02-01T00:00:01.123Z', '2026-02-01T00:10:00Z',
  ]);
  timer('2026-02-01T00:00:01.123Z', '2026-02-01T00:00:00Z', ['2026-02-01T00:10:00Z']);
  for (const expression of ['2026-02-01T00:00:01.123+0000', '2026-01-31T24:00Z']) {
    timer(expression, '2026-01-31T23:59:59Z', [
      '2026-01-31T23:59:59.999Z', '2026-02-01T00:00:00Z',
      '2026-02-01T00:00:01.123Z', '2026-02-01T00:00:01.123Z', '2026-02-01T00:10:00Z',
    ]);
  }
  for (const start of ['01.123', '02.123', '02.124']) {
    const after = `2026-02-01T00:00:${start}Z`;
    timer('2026-02-01T00:00:01.123Z', after, [after, after]);
  }

  cron('0 0 9 * * * 2263', undefined, 'range');
  cron('3000-06-01T09:00:00Z', undefined, 'refused');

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
  regex('z', ['a'.repeat(12_000)]);
  for (const character of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz') {
    regex(character, ['', character, `é😀\0${character}λ`, 'é😀\0λ', '١９𝟡',
      character === character.toUpperCase() ? character.toLowerCase() : character.toUpperCase()]);
  }
  for (const path of ['z' + 'a'.repeat(12_000), 'a'.repeat(12_000) + 'z',
    'a'.repeat(12_000) + 'Z', 'é😀' + 'a'.repeat(12_000) + 'zλ']) regex('z', [path]);
  for (const expression of ['', '.', '^', '$', '/', ':', '@', '_', '`', '{', 'é', '😀', 'zz', '[z]', '\\z']) {
    regex(expression, ['', 'z', 'Z', 'zz', 'é😀z', 'é😀', '_', '\n']);
  }
  for (let length = 1; length <= 16; length++) {
    for (const expression of ['aB3dE6gH9jK2mN5q'.slice(0, length), 'a'.repeat(length),
      'a'.repeat(length - 1) + 'z']) {
      regex(expression, ['', expression.slice(0, -1), expression, `é😀\0\n${expression}λ`,
        expression.toUpperCase(), expression.toLowerCase(), 'a'.repeat(length - 1) + 'Z']);
      regex(expression, Array.from({ length }, (_, position) =>
        expression.slice(0, position) + 'x' + expression.slice(position + 1)));
      regex(expression, ['ab'.repeat(6000), 'ab'.repeat(6000) + expression]);
      for (const offset of [15, 16, 31, 32, 63, 64, 127, 128, 255, 256, 12_000]) {
        regex(expression, ['x'.repeat(offset), 'x'.repeat(offset) + expression]);
      }
      regex(expression, ['a'.repeat(12_000), expression + 'a'.repeat(12_000),
        'a'.repeat(12_000) + expression]);
    }
    for (const excluded of ['_', '.', 'é', '😀']) {
      regex('a'.repeat(length - 1) + excluded, ['', 'a'.repeat(length),
        'a'.repeat(length - 1) + excluded, `é😀\0${'a'.repeat(length - 1) + excluded}λ`]);
    }
  }
  regex('z'.repeat(17), ['', 'z'.repeat(16), 'z'.repeat(17), 'z'.repeat(18),
    'z'.repeat(17) + 'a'.repeat(12_000)]);
  cases.push({ label: 'RegExp first width above fixed verification retains engine work refusal',
    gap: 'refused',
    request: { mode: 'regex', expression: 'z'.repeat(17), paths: ['a'.repeat(12_000)] } });
  regex('[z]', ['a'.repeat(12_000)]);
  for (const member of '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz') {
    regex(`[${member}]`, ['', member, `é😀\0\n${member}λ`, 'é😀\0\nλ', '١７𝟟',
      member.toLowerCase(), member.toUpperCase()]);
  }
  for (let width = 1; width <= 16; width++) {
    for (const members of ['z'.repeat(width), 'A7zB8yC9xD0wE1vF'.slice(0, width)]) {
      regex(`[${members}]`, ['', ...members, members.toLowerCase(), members.toUpperCase(),
        'a', 'Z', '7', '７', '𝟟', 'é😀\0\nλ']);
      regex(`[${members}]`, ['a'.repeat(12_000), 'a'.repeat(12_000) + members.at(-1)]);
      regex(`[${members}]`, [members.at(-1) + 'a'.repeat(12_000),
        'a'.repeat(12_000) + 'é😀\0\nλ', 'a'.repeat(12_000) + `é😀\0\n${members.at(-1)}λ`]);
    }
    for (let position = 0; position < width; position++) {
      for (const excluded of ['_', '-', '^', 'é', '\\z']) {
        regex(`[${'z'.repeat(position)}${excluded}${'z'.repeat(width - position - 1)}]`,
          ['', 'z', excluded, 'a', 'é😀\0\n']);
      }
    }
  }
  for (const expression of ['[]', '[^z]', '[a-z]', '[z-z]', '[\\z]', '[é]', '[😀]',
    '[z]a', '^[z]', '[z]+', '[z][A]', '[zzzzzzzzzzzzzzzzz]', ' [z]', '[z] ']) {
    regex(expression, ['', 'z', 'Z', 'a', 'zz', 'za', 'é😀z', '\n']);
  }
  for (const band of ['0123456789', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz']) {
    for (let start = 0; start < band.length; start++) {
      for (let end = start; end < band.length; end++) {
        const lower = band[start]!;
        const upper = band[end]!;
        const expression = `[${lower}-${upper}]`;
        regex(expression, ['', lower, upper, String.fromCharCode(lower.charCodeAt(0) - 1),
          String.fromCharCode(upper.charCodeAt(0) + 1), 'é😀\0\nλ١７𝟟', `é😀\0${lower}λ`,
          ...[0, 15, 16, 31, 32, 255, 256, 12_000].map(offset => '_'.repeat(offset) + upper),
          '_'.repeat(12_000), lower + '_'.repeat(12_000)]);
      }
    }
  }
  for (const expression of ['[a-z]', '[A-Z]', '[0-9]', '[b-d]', '[B-D]', '[2-7]', '[z-z]']) {
    regex(expression, ['_'.repeat(12_000), 'a'.repeat(12_000), 'Z'.repeat(12_000)]);
  }
  for (const expression of ['[z-a]', '[Z-A]', '[9-0]', '[A-z]', '[0-z]', '[9-A]',
    '[a-zA-Z]', '[a-z0]', '[a-z_]', '[a-z]+', '^[a-z]', '[a-z]x', '[^a-z]',
    '[\\x61-z]', '[é-ê]', '[a-z][0-9]']) {
    regex(expression, ['', '/', ':', '@', '[', '\\', ']', '^', '_', '`', '{',
      'a', 'z', 'A', 'Z', '0', '9', 'ax', 'a7', 'é😀\0\n']);
  }
  for (const expression of ['[z-z_]', '[zzzzzzzzzzzzzzzzz]']) {
    regex(expression, ['z' + 'a'.repeat(12_000)]);
    cases.push({ label: `RegExp excluded class engine work ${expression}`, gap: 'refused',
      request: { mode: 'regex', expression, paths: ['a'.repeat(12_000)] } });
  }

  // The probe's 65536-byte JSON transport cannot carry a full-size path; paired native tests cover its cap.
  for (const length of [65_536, 65_537]) {
    for (const expression of ['[z]', '[A7z]', '[zzzzzzzzzzzzzzzz]', '[z-z]', '[b-z]']) {
      const boundary = oracle({ mode: 'regex', expression,
        paths: ['a'.repeat(length), 'a'.repeat(length - 1) + 'z', 'z' + 'a'.repeat(length - 1)] });
      assert(boundary.accepted);
      assert.deepEqual(boundary.matches, [false, true, true]);
    }
    for (let width = 1; width <= 16; width++) {
      const expression = 'a'.repeat(width - 1) + 'z';
      const boundary = oracle({ mode: 'regex', expression, paths: ['a'.repeat(length),
        'a'.repeat(length - width) + expression] });
      assert(boundary.accepted);
      assert.deepEqual(boundary.matches, [false, true]);
    }
  }

  const configs = [
    'jobs: null\njobs: {dev: []}',
    'jobs:\n  &one 01: invalid\n  *one : []\n',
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
  for (const key of ['1', '01', '0x10', '0o10', '1.0', '1e2', '-0', 'true', 'False',
    'NULL', '~', '.inf', '.nan', '1.5', '1e-6', '1e-7', '1.25e-5', '1_000', '0b10',
    '4294967294', '4294967295', '9007199254740991', '1e21']) {
    cases.push({ label: `YAML scalar group key ${key}`,
      request: { mode: 'config', source: `jobs: {${key}: []}` } });
  }
  cases.push({ label: 'YAML coerced duplicates and integer enumeration', request: { mode: 'config',
    source: 'jobs: {dev: [], 10: [], 2: invalid, "2": [], 01: invalid, "1": [], '
      + 'true: invalid, "true": [], "01": [], 4294967295: [], 0: []}' } });
  for (const [prefix, tag] of [
    ['', '!!str'], ['', '!<tag:yaml.org,2002:str>'], ['', '!!%73tr'],
    ['', '!<tag:yaml.org,2002:%73tr>'],
    ['%TAG !s! tag:yaml.org,2002:\n---\n', '!s!str'],
    ['%TAG !! tag:yaml.org,2002:\n---\n', '!!str'],
    ['%TAG ! tag:yaml.org,2002:\n---\n', '!str'],
  ] as const) {
    for (const key of ['01', '1', 'true', 'True', 'null', 'NULL', 'false', '0x10',
      '9007199254740993', "'01'", '"01"', '"tr\\u0075e"', "''", '"bad/group"', '[]', '{}']) {
      cases.push({ label: `YAML standard string group key ${prefix}${tag} ${key}`,
        request: { mode: 'config', source: `${prefix}jobs: {${tag} ${key}: []}` } });
    }
  }
  for (const source of [
    'jobs: {dev: [], !!str 10: [], !!str 2: invalid, "2": [], !!str 01: invalid, other: [], '
      + '"01": [{name: kept, command: [never-executed]}], 01: []}',
    'jobs:\n  &key !!str 01: invalid\n  other: []\n  *key : [{name: kept, command: [never-executed]}]\n',
    'jobs: {!!str true: invalid, true: [], !!str null: invalid, null: []}',
    'jobs: {!!str dev: [{name: x, command: []}]}',
    'jobs: {!!str dev: [{name: x, command: [never-executed]}, {name: x, command: [never-executed]}]}',
    'jobs: {!!str dev: [{name: x, command: [false]}]}',
    'jobs: {!!str {dev: x}: []}',
    'jobs: {dev: !!str []}',
    'jobs: {dev: [{name: !!str true, command: [!!str 01]}]}',
    'jobs: {dev: [{name: x, command: [never-executed], timeoutMs: !!str 1}]}',
    `jobs: {${Array.from({ length: 101 }, () => '!!str dev: []').join(',')}}`,
    `jobs: {${Array.from({ length: 101 }, (_, index) => `!!str g${index}: []`).join(',')}}`,
  ]) cases.push({ label: `YAML string tag replacement/validation ${source}`,
    request: { mode: 'config', source } });
  for (const source of [
    'jobs: {!!str [dev]: []}',
    '%TAG !! tag:example.org,2002:\n---\njobs: {!!str 01: []}',
    '%TAG !s! tag:example.org,2002:\n---\njobs: {!s!str 01: []}',
  ]) cases.push({ label: `YAML unsupported tag identity/collection ${source}`, gap: 'refused',
    request: { mode: 'config', source } });
  for (const key of ['9007199254740993', '1e20', '0x10000000000000000', '!str 01',
    '!!int 01', '!<tag:example.org,2002:str> 01']) {
    cases.push({ label: `YAML unsupported numeric/tagged group key ${key}`, gap: 'refused',
      request: { mode: 'config', source: `jobs: {${key}: []}` } });
  }
  for (const [prefix, boolTag, nullTag, oracleCore] of [
    ['', '!!bool', '!!null', true],
    ['', '!<tag:yaml.org,2002:bool>', '!<tag:yaml.org,2002:null>', false],
    ['', '!!%62ool', '!!%6eull', false],
    ['', '!<tag:yaml.org,2002:%62ool>', '!<tag:yaml.org,2002:%6eull>', false],
    ['%TAG !t! tag:yaml.org,2002:\n---\n', '!t!bool', '!t!null', false],
    ['%TAG !! tag:yaml.org,2002:\n---\n', '!!bool', '!!null', true],
    ['%TAG ! tag:yaml.org,2002:\n---\n', '!bool', '!null', true],
  ] as const) {
    for (const [tag, spellings] of [[boolTag, ['true', 'True', 'TRUE', 'false', 'False', 'FALSE']],
      [nullTag, ['null', 'Null', 'NULL', '~', '']]] as const) {
      for (const spelling of spellings) {
        const request: Request = { mode: 'config', source: `${prefix}jobs: {${tag} ${spelling}: []}` };
        const accepted = oracleCore || spelling !== '~';
        let expectedKey: string = spelling || 'null';
        if (oracleCore) expectedKey = tag === boolTag ? spelling.toLowerCase() : 'null';
        const baseline = oracle(request);
        assert.equal(baseline.accepted, accepted);
        assert.deepEqual(baseline.group_order, accepted ? [expectedKey] : []);
        const supported = tag === boolTag
          ? spelling === 'true' || spelling === 'false' : spelling === 'null';
        cases.push({ label: `YAML plain standard bool/null key ${prefix}${tag} ${spelling}`,
          gap: accepted && !supported ? 'refused' : undefined, request });
      }
    }
  }
  for (const [tag, spellings] of [
    ['!!bool', ['true', 'True', 'TRUE', 'false', 'False', 'FALSE', 'yes', '1', 'truE', 'null']],
    ['!!null', ['null', 'Null', 'NULL', '~', '', 'nil', 'true', '0', 'nulL']],
  ] as const) {
    for (const spelling of spellings) {
      for (const key of [`'${spelling}'`, JSON.stringify(spelling)]) {
        cases.push({ label: `YAML deliberately unsupported quoted typed key ${tag} ${key}`,
          gap: spelling === '~' || spelling === '' ? undefined : 'refused',
          request: { mode: 'config', source: `jobs: {${tag} ${key}: []}` } });
      }
    }
  }
  for (const [tag, keys] of [['!!bool', ['yes', '1', 'truE', 'null', '']],
    ['!!null', ['nil', 'true', '0', 'nulL']]] as const) {
    for (const key of keys) cases.push({ label: `YAML malformed typed key kept refused ${tag} ${key}`,
      gap: 'refused', request: { mode: 'config', source: `jobs: {${tag} ${key}: []}` } });
  }
  for (const source of [
    'jobs: {!!bool "tr\\u0075e": []}', 'jobs: {!!null "n\\u0075ll": []}',
    'jobs:\n  ? !!bool |-\n    true\n  : []\n', 'jobs:\n  ? !!null >-\n    null\n  : []\n',
    'jobs: {!bool true: []}', 'jobs: {!null null: []}',
    'jobs: {!<tag:example.org,2002:bool> true: []}',
    'jobs: {!<tag:example.org,2002:null> null: []}',
    '%TAG !! tag:example.org,2002:\n---\njobs: {!!bool True: []}',
    '%TAG !t! tag:example.org,2002:\n---\njobs: {!t!null Null: []}',
    'jobs: {!!bool [true]: []}', 'jobs: {!!null [true]: []}',
  ]) cases.push({ label: `YAML typed key excluded style/identity/collection ${source}`, gap: 'refused',
    request: { mode: 'config', source } });
  for (const source of [
    'jobs: {dev: [], !!bool true: invalid, 10: [], !!null null: invalid, other: [], 2: [], '
      + '"true": [{name: kept, command: [never-executed]}], null: [], false: invalid, !!bool false: [], '
      + '"01": [], 4294967295: []}',
    'jobs: {"true": invalid, !!bool true: [], "null": invalid, !!null null: []}',
    'jobs:\n  &boolean !!bool true: invalid\n  other: []\n  *boolean : []\n'
      + '  &null !!null null: invalid\n  *null : []\n',
    'jobs: {!!bool true: [{name: x, command: []}]}',
    'jobs: {!!null null: [{name: x, command: [false]}]}',
    'jobs: {!!bool false: [{name: x, command: [never-executed]}, {name: x, command: [never-executed]}]}',
    'jobs: {!!bool ~: []}', 'jobs: {!!bool []: []}', 'jobs: {!!null {}: []}',
    'jobs: {!!null "": []}', 'jobs: {!!null "~": []}',
    'jobs: {True: [], "True": [], NULL: [], "NULL": [], yes: [], "": []}',
    'jobs: {True: [], "True": [], NULL: [], "NULL": [], yes: []}',
    'jobs: {!!bool true: [*missing]}',
    `jobs: {${Array.from({ length: 101 }, () => '!!bool true: [], !!null null: []').join(',')}}`,
    'jobs: {!!bool true: [], !!null null: [], '
      + Array.from({ length: 99 }, (_, index) => `g${index}: []`).join(',') + '}',
  ]) cases.push({ label: `YAML typed key replacement/validation/control ${source}`,
    request: { mode: 'config', source } });
  for (const [prefix, tag] of [
    ['', '!!int'], ['', '!<tag:yaml.org,2002:int>'], ['', '!!%69nt'],
    ['', '!<tag:yaml.org,2002:%69nt>'],
    ['%TAG !t! tag:yaml.org,2002:\n---\n', '!t!int'],
    ['%TAG !! tag:yaml.org,2002:\n---\n', '!!int'],
    ['%TAG ! tag:yaml.org,2002:\n---\n', '!int'],
  ] as const) {
    const supported = ['0', '1', '2', '10', '4294967294', '4294967295',
      '9007199254740990', '9007199254740991'];
    for (const spelling of [...supported, '9007199254740992', '9007199254740993',
      '18446744073709551615', '18446744073709551616', '00', '01', '+1', '-1', '-0',
      '0x10', '0o10', '0b10', '1.0', '1e2', '1_000', '1:20', 'true', 'null', 'no', '',
      '١', '１２', '[]', '{}']) {
      for (const key of [spelling, `'${spelling}'`, JSON.stringify(spelling)]) {
        const request: Request = { mode: 'config', source: `${prefix}jobs: {${tag} ${key}: []}` };
        const baseline = oracle(request);
        const accepted = key === spelling && supported.includes(spelling);
        if (accepted) {
          assert(baseline.accepted);
          assert.deepEqual(baseline.group_order, [spelling]);
        }
        cases.push({ label: `YAML bounded standard integer key ${prefix}${tag} ${key}`,
          gap: baseline.accepted && !accepted ? 'refused' : undefined, request });
      }
    }
  }
  for (const source of [
    'jobs: {!int 1: []}', 'jobs: {!<tag:example.org,2002:int> 1: []}',
    '%TAG !! tag:example.org,2002:\n---\njobs: {!!int 1: []}',
    '%TAG !t! tag:example.org,2002:\n---\njobs: {!t!int 1: []}',
    'jobs: {!!int "\\x31": []}', 'jobs:\n  ? !!int |-\n    1\n  : []\n',
  ]) cases.push({ label: `YAML integer excluded identity/style ${source}`, gap: 'refused',
    request: { mode: 'config', source } });
  for (const source of [
    'jobs: {dev: [], !!int 10: invalid, !!int 4294967295: [], !!int 2: [], '
      + '"10": [{name: kept, command: [never-executed]}], !!int 0: [], !!int 4294967294: [], '
      + '!!int 9007199254740991: [], other: []}',
    'jobs: {"1": invalid, !!int 1: []}',
    'jobs:\n  &key !!int 1: invalid\n  other: []\n  *key : []\n',
    'jobs: {!!int 1: [*missing]}', 'jobs: {!!int 1: [{name: x, command: []}]}',
    'jobs: {!!int 1: [{name: x, command: [never-executed]}, {name: x, command: [never-executed]}]}',
    'jobs: {!!int 1: [{name: x, command: [false]}]}',
    'jobs: {!!int 1: [{name: x, command: [never-executed], timeoutMs: 0}]}',
    `jobs: {${Array.from({ length: 101 }, () => '!!int 1: [], "1": []').join(',')}}`,
    `jobs: {${Array.from({ length: 101 }, (_, index) => `!!int ${index}: []`).join(',')}}`,
  ]) cases.push({ label: `YAML integer replacement/validation ${source}`,
    request: { mode: 'config', source } });
  // Standard float URIs normalize in Blood but disagree in Bun, even for safe N.0 keys.
  const floatSpellings: [string, string | null, string | null][] = [
    ['0.0', '0', '0.0'], ['1.0', '1', '1.0'], ['2.0', '2', '2.0'], ['10.0', '10', '10.0'],
    ['4294967294.0', '4294967294', '4294967294.0'],
    ['4294967295.0', '4294967295', '4294967295.0'],
    ['9007199254740990.0', '9007199254740990', '9007199254740990.0'],
    ['9007199254740991.0', '9007199254740991', '9007199254740991.0'],
    ['9007199254740992.0', '9007199254740992', '9007199254740992.0'],
    ['9007199254740993.0', '9007199254740992', '9007199254740993.0'],
    ['18446744073709551616.0', '18446744073709552000', '18446744073709551616.0'],
    ['00.0', '0', '00.0'], ['01.0', '1', '01.0'], ['+1.0', '1', null],
    ['-1.0', null, null], ['-0.0', '0', null], ['1.5', '1.5', '1.5'],
    ['0.5', '0.5', '0.5'], ['.5', '0.5', null], ['1.', '1', '1.'], ['1.00', '1', '1.00'],
    ['1e2', '100', '1e2'], ['1.0e2', '100', '1.0e2'], ['1e-7', '1e-7', '1e-7'],
    ['1e21', null, '1e21'], ['.nan', 'NaN', null], ['.NaN', 'NaN', null],
    ['.inf', 'Infinity', null], ['-.inf', null, null], ['+.inf', 'Infinity', null],
    ['1_000.0', '1_000.0', '1_000.0'], ['0x10', '16', '0x10'],
    ['true', 'true', 'true'], ['null', 'null', 'null'], ['', 'null', null],
    ['١.0', null, null], ['１２.0', null, null], ['[]', null, null], ['{}', null, null],
  ];
  for (const [prefix, tag, core] of [
    ['', '!!float', true], ['', '!<tag:yaml.org,2002:float>', false],
    ['', '!!%66loat', false], ['', '!<tag:yaml.org,2002:%66loat>', false],
    ['%TAG !t! tag:yaml.org,2002:\n---\n', '!t!float', false],
    ['%TAG !! tag:yaml.org,2002:\n---\n', '!!float', true],
    ['%TAG ! tag:yaml.org,2002:\n---\n', '!float', true],
  ] as const) {
    for (const [spelling, numericKey, literalKey] of floatSpellings) {
      for (const [style, key] of [spelling, `'${spelling}'`, JSON.stringify(spelling)].entries()) {
        const plainLiteralKey = spelling === '' ? 'null' : literalKey;
        const plainKey = core ? numericKey : plainLiteralKey;
        const expectedKey = style === 0 ? plainKey : literalKey;
        const source = `${prefix}jobs: {${tag} ${key}: []}`;
        const request: Request = { mode: 'config', source };
        const baseline = oracle(request);
        assert.equal(baseline.accepted, expectedKey !== null, source);
        assert.deepEqual(baseline.group_order, expectedKey === null ? [] : [expectedKey], source);
        cases.push({ label: `YAML float remains refused ${prefix}${tag} ${key}`,
          gap: expectedKey === null ? undefined : 'refused', request });
      }
    }
  }
  const floatControls: [string, string[] | null][] = [
    ['jobs: {!!float 1.0: invalid, "1": []}', ['1']],
    ['jobs: {!<tag:yaml.org,2002:float> 1.0: invalid, "1": []}', null],
    ['jobs: {"1": invalid, !!float 1.0: []}', ['1']],
    ['jobs: {"1": invalid, !<tag:yaml.org,2002:float> 1.0: []}', null],
    ['jobs: {!!float 1.0: invalid, "1.0": []}', null],
    ['jobs: {!<tag:yaml.org,2002:float> 1.0: invalid, "1.0": []}', ['1.0']],
    ['jobs:\n  &key !!float 1.0: invalid\n  *key : []\n', ['1']],
    ['jobs:\n  &key !<tag:yaml.org,2002:float> 1.0: invalid\n  *key : []\n', ['1.0']],
    ['jobs: {<<: &base {!!float 1.0: []}, "1": []}', ['1']],
    ['jobs: {<<: &base {!<tag:yaml.org,2002:float> 1.0: []}, "1": []}', ['1', '1.0']],
    ['jobs: {!!float 1.0: [], <<: {"1": invalid}}', null],
    ['jobs: {!!float -1.0: invalid, "-1.0": []}', null],
    ['jobs: {!!float 1e21: invalid, "1e+21": []}', null],
    ['jobs: {!!float 1.0: [{name: x, command: []}]}', null],
    ['jobs: {!!float 1.0: [{name: x, command: [false]}]}', null],
    ['jobs: {!!float 1.0: [{name: x, command: [never-executed]}, '
      + '{name: x, command: [never-executed]}]}', null],
    ['jobs: {!!float 1.0: [*missing]}', null],
    ['jobs: {!float 1.0: []}', ['1']],
    ['jobs: {!<tag:example.org,2002:float> 1.0: []}', ['1.0']],
    ['%TAG !! tag:example.org,2002:\n---\njobs: {!!float 1.0: []}', ['1']],
    ['jobs:\n  ? !!float |-\n    1.0\n  : []\n', ['1.0']],
    ['jobs: {!!float "\\x31.0": []}', ['1.0']],
    ['jobs: {dev: [], !!float 10.0: [], !!float 2.0: [], !!float 0.0: [], '
      + '!!float 4294967295.0: []}', ['0', '2', '10', 'dev', '4294967295']],
    ['jobs: {dev: [], !<tag:yaml.org,2002:float> 10.0: [], !<tag:yaml.org,2002:float> 2.0: [], '
      + '!<tag:yaml.org,2002:float> 0.0: [], !<tag:yaml.org,2002:float> 4294967295.0: []}',
    ['dev', '10.0', '2.0', '0.0', '4294967295.0']],
    [`jobs: {${Array.from({ length: 101 }, () => '!!float 1.0: [], "1": []').join(',')}}`, ['1']],
    [`jobs: {${Array.from({ length: 101 }, (_, index) => `!!float ${index}.0: []`).join(',')}}`, null],
  ];
  for (const [source, expectedKeys] of floatControls) {
    const request: Request = { mode: 'config', source };
    const baseline = oracle(request);
    assert.equal(baseline.accepted, expectedKeys !== null, source);
    assert.deepEqual(baseline.group_order, expectedKeys ?? [], source);
    cases.push({ label: `YAML float identity replacement/validation ${source}`,
      gap: expectedKeys === null ? undefined : 'refused', request });
  }
  const dateStart = cases.length;
  const dateCase = (expression: string, gap?: Case['gap'], after?: string) => {
    cron(expression, after, gap);
    cases.push({ label: `quoted cron config ${JSON.stringify(expression)}`, gap, request: {
      mode: 'config', source: JSON.stringify({ jobs: { dev: [
        { name: 'benign', command: ['never-executed'], cron: expression },
      ] } }),
    } });
  };
  for (const date of ['2026-6-1', '2026-6-01', '2026-06-1']) {
    for (const time of ['09:00', '09:00Z', '09:00z', '09:00+05:45', '09:00-04:00', '09:00+0545',
      '09:00-0400', '09:00+2359', '09:00-2359', '09:00:15', '09:00:15.123456789Z',
      '09:00:15.123456789+0545', '24:00', '24:00Z', '24:00:00.0000000000+0545']) {
      dateCase(`${date} ${time}`);
    }
  }
  dateCase('  2026-6-1  09:00Z ');
  dateCase('2024-2-29 24:00Z', undefined, '2024-02-01T00:00:00Z');
  dateCase('1969-6-1 09:00:00.123456789Z');
  dateCase('1677-9-22 00:00Z');
  dateCase('2262-4-11 23:47:16.854Z');
  dateCase('2026-3-8 02:30:15.125', undefined, '2026-03-08T06:59:59Z');
  dateCase('2026-3-08 02:30', undefined, '2026-03-08T06:59:59Z');
  dateCase('2026-03-8 02:30-0500', undefined, '2026-03-08T06:59:59Z');
  dateCase('2026-11-1 01:30:15.125', undefined, '2026-11-01T04:59:59Z');
  dateCase('2011-12-3 24:00', undefined, '2011-12-01T00:00:00Z');
  for (const expression of ['2026-0-1 09:00Z', '2026-13-1 09:00Z', '2026-1-0 09:00Z', '2026-1-32 09:00Z',
    '2026-6-1T09:00Z', '2026-6-01t09:00Z', '2026-06-1T09:00Z', '2026-6-1', '2026-6-1 0900Z',
    '2026-6-1 24:01Z', '2026-6-1 24:00:01Z', '2026-6-1 09:00.123Z', '2026-6-1 09:00:00.Z',
    '026-6-1 09:00Z']) dateCase(expression);
  for (const expression of ['2026-2-29 09:00Z', '2026-2-30 24:00Z', '2026-4-31 09:00Z', '1900-2-29 09:00Z',
    '2026-6-1 9:00Z', '2026-6-1 09:0Z', '2026/6/1 09:00Z',
    '2026-6-1 09:00+05', '2026-6-1 09:00+545', '2026-6-1 09:00+2400', '2026-6-1 09:00+2360',
    '2026-6-1 24:00:00.0000000001Z', '+2026-6-1 09:00Z', '2026-006-1 09:00Z', '2026-6-001 09:00Z',
    '3000-6-1 09:00Z', '1677-9-21 00:00Z', '2262-4-11 24:00Z', '2262-4-11 23:47:16.855Z',
    '0000-6-1 09:00Z']) dateCase(expression, 'refused');
  for (const whitespace of ['\t', '\r', '\n', '\f', '\v', '\u00a0', '\u2028', '\u2029']) {
    for (const expression of [`2026-6-1${whitespace}09:00Z`, `${whitespace}2026-6-1 09:00Z`,
      `2026-6-1 09:00Z${whitespace}`]) {
      dateCase(expression, whitespace === '\u2028' || whitespace === '\u2029' ? undefined : 'refused');
    }
  }
  for (const date of ['2026-06-01', '2026-6-1', '2026-6-01', '2026-06-1']) {
    for (const clock of ['09:00', '09:00:15', '09:00:15.123456789', '24:00', '24:00:00.0000000000']) {
      for (const suffix of ['UTC', 'GMT', 'utc', 'gmt', 'UtC', 'gMt']) {
        dateCase(`${date} ${clock} ${suffix}`);
      }
    }
  }
  for (const suffix of ['UTC', 'GMT']) {
    for (const core of [' 2026-06-01  09:00 ', '2024-02-29 24:00', '1969-06-01 09:00:00.123',
      '1677-09-22 00:00', '2262-04-11 23:47:16.854', '2026-03-08 02:30:15.125',
      '2026-11-01 01:30:15.125', '2011-12-30 12:30:15.125']) dateCase(`${core} ${suffix} `);
    for (const core of ['2026-06-01T09:00', '2026-06-01t09:00', '2026-6-1T09:00',
      '2026-06-01 09:00:00.', '2026-06-01 09:00.123', '2026-06-01 24:01', '2026-06-01 24:00:01',
      '2026-00-01 09:00', '2026-13-01 09:00', '2026-01-00 09:00', '2026-01-32 09:00',
      '026-06-01 09:00']) dateCase(`${core} ${suffix}`);
    dateCase(`2026-06-01 09:00${suffix}`);
    for (const core of ['2026-06-01 9:00', '2026-06-01 09:0', '2026-06-01 09:00:1',
      '2026-06-01 24:00:00.0000000001', '2026-02-30 09:00', '2026-02-29 24:00', '2026-04-31 09:00',
      '0000-06-01 09:00', '3000-06-01 09:00', '1677-09-21 00:00', '2262-04-11 23:47:16.855',
      '2262-04-11 24:00', '2026-06-01 09:00Z', '2026-06-01 09:00+0545', '2026-006-01 09:00',
      '2026/06/01 09:00']) dateCase(`${core} ${suffix}`, 'refused');
    for (const offset of ['+0545', '-0400', '+2400', '-2360']) {
      dateCase(`2026-06-01 09:00 ${suffix}${offset}`,
        suffix === 'GMT' && (offset === '+0545' || offset === '-0400') ? undefined : 'refused');
    }
    for (const whitespace of ['\t', '\r', '\n', '\f', '\v', '\u00a0', '\u2028', '\u2029']) {
      for (const [position, expression] of [`2026-06-01${whitespace}09:00 ${suffix}`,
        `2026-06-01 09:00${whitespace}${suffix}`, `${whitespace}2026-06-01 09:00 ${suffix}`,
        `2026-06-01 09:00 ${suffix}${whitespace}`].entries()) {
        const rejectedByOracle = whitespace === '\u2028' || whitespace === '\u2029'
          || (whitespace === '\v' && position === 1);
        dateCase(expression, rejectedByOracle ? undefined : 'refused');
      }
    }
  }
  for (const suffix of ['UT', 'Z', 'EST', 'EDT', 'PST', 'UTC GMT', 'UTC UTC']) {
    dateCase(`2026-06-01 09:00 ${suffix}`, 'refused');
  }
  for (const suffix of ['CET', 'Europe/London', 'Etc/UTC', 'UTCx', 'GMTx', 'ＵＴＣ']) {
    dateCase(`2026-06-01 09:00 ${suffix}`);
  }
  for (const suffix of ['GMT+0545', 'GMT-0400', 'GMT+0000', 'GMT-0000', 'GMT+0015',
    'GMT-0030', 'GMT+2359', 'GMT-2359', 'gmt+0545', 'gMt-0345',
    'GMT+05:45', 'GMT-04:00', 'GMT+00:00', 'GMT-00:00', 'GMT+00:15', 'GMT-00:30',
    'GMT+23:59', 'GMT-23:59', 'gmt+05:45', 'gMt-03:45', 'GmT+05:45', 'gmT-03:45',
    'Gmt+05:45', 'gMT-03:45', 'GMt+05:45', 'GMT+05', 'GMT-04', 'GMT+00', 'GMT-00']) {
    for (const date of ['2026-06-01', '2026-6-1', '2026-6-01', '2026-06-1']) {
      for (const clock of ['09:00', '09:00:15', '09:00:15.123456789', '24:00', '24:00:00.0000000000']) {
        dateCase(`${date} ${clock} ${suffix}`);
      }
    }
    for (const core of [' 2026-06-01  09:00 ', '2024-02-29 24:00', '1969-06-01 09:00:00.123',
      '2026-03-08 02:30:15.125', '2026-11-01 01:30:15.125', '2011-12-30 12:30:15.125']) {
      dateCase(`${core} ${suffix} `);
    }
  }
  for (const suffix of ['GMT+0545', 'GMT-0400', 'GMT+05:45', 'GMT-04:00', 'GMT+00:00',
    'GMT+05', 'GMT-04', 'GMT+00']) {
    for (const core of ['2026-06-01T09:00', '2026-06-01t09:00', '2026-06-01 09:00.123',
      '2026-06-01 09:00:00.', '2026-06-01 24:01', '2026-06-01 24:00:01',
      '2026-00-01 09:00', '2026-13-01 09:00', '2026-01-00 09:00', '2026-01-32 09:00']) {
      dateCase(`${core} ${suffix}`);
    }
    for (const core of ['2026-06-01 9:00', '2026-06-01 09:0', '2026-06-01 09:00:1',
      '2026-06-01 24:00:00.0000000001', '2026-02-30 09:00', '2026-02-29 24:00',
      '2026-04-31 09:00', '1900-02-29 09:00', '0000-06-01 09:00', '3000-06-01 09:00',
      '1677-09-20 00:00', '2262-04-12 24:00', '2026-006-01 09:00', '2026/06/01 09:00',
      '2026-06-01 09:00Z', '2026-06-01 09:00+0545']) dateCase(`${core} ${suffix}`, 'refused');
    dateCase(`1677-09-22 00:00 ${suffix}`);
    dateCase(`2262-04-11 23:47:16.854 ${suffix}`,
      suffix === 'GMT-0400' || suffix === 'GMT-04:00' || suffix === 'GMT-04' ? 'refused' : undefined);
    for (const whitespace of ['\t', '\r', '\n', '\f', '\v', '\u00a0', '\u2028', '\u2029']) {
      for (const [position, expression] of [`2026-06-01${whitespace}09:00 ${suffix}`,
        `2026-06-01 09:00${whitespace}${suffix}`, `${whitespace}2026-06-01 09:00 ${suffix}`,
        `2026-06-01 09:00 ${suffix}${whitespace}`].entries()) {
        const rejectedByOracle = whitespace === '\u2028' || whitespace === '\u2029'
          || (whitespace === '\v' && position === 1);
        dateCase(expression, rejectedByOracle ? undefined : 'refused');
      }
    }
  }
  for (const suffix of ['GMT+2400', 'GMT-2360', 'GMT+545',
    'GMT+0545 UTC', 'UTC+0545', 'UTC-0400', 'UT+0545', 'EST+0545', 'GMT +0545', 'GMT+0545 GMT']) {
    dateCase(`2026-06-01 09:00 ${suffix}`, 'refused');
  }
  for (const suffix of ['GMT+05450', 'GMT+０５４５', 'GMT＋0545', 'GMT+05a5', 'GMT++0545', 'GMT+0545x']) {
    dateCase(`2026-06-01 09:00 ${suffix}`);
  }
  dateCase('2026-06-01 09:00GMT+0545');
  dateCase('2262-04-11 23:47:16.854 GMT+0000');
  dateCase('2262-04-11 23:47:16.855 GMT+0000', 'refused');
  dateCase('1677-09-21 00:12:43.146 GMT+0000');
  dateCase('1677-09-21 00:12:43.145 GMT+0000', 'refused');
  for (const suffix of ['GMT+24:00', 'GMT-24:00', 'GMT+5:45', 'GMT+05:4',
    'GMT+005:45', 'GMT+05::45', 'UTC+05:45', 'UTC-04:00', 'UT+05:45', 'EST+05:45',
    'GMT +05:45', 'GMT+05:45 UTC', 'GMT+05:45 GMT', 'GMT+05:45+00:00', 'GMT+05:45Z',
    'GMT+05:45-0400']) dateCase(`2026-06-01 09:00 ${suffix}`, 'refused');
  for (const suffix of ['GMT+23:60', 'GMT-23:60', 'GMT+05:450', 'GMT+05:45x',
    'GMT+０５:４５', 'GMT＋05:45', 'GMT+é:45', 'GMT+05:é', 'GMT+१4', 'GMT+05:a5', 'GMT++05:45']) {
    dateCase(`2026-06-01 09:00 ${suffix}`);
  }
  dateCase('2026-06-01 09:00GMT+05:45');
  dateCase('2262-04-11 23:47:16.854 GMT+00:00');
  dateCase('1677-09-21 00:12:43.146 GMT+00:00');
  for (const expression of ['2262-04-11 23:47:16.855 GMT+00:00',
    '1677-09-21 00:12:43.145 GMT+00:00', '2262-04-11 24:00 GMT+00:00',
    `${' '.repeat(240)}2026-06-01 09:00 GMT+05:45`]) dateCase(expression, 'refused');
  for (const suffix of ['GMT+05:45', 'GMT-04:00', 'GMT+05', 'GMT-04']) {
    for (const whitespace of [' ', '\t', '\r', '\n', '\f', '\v', '\u00a0', '\u2028', '\u2029']) {
      dateCase(`2026-06-01 09:00 ${suffix.slice(0, 4)}${whitespace}${suffix.slice(4)}`);
    }
  }
  for (const name of ['GMT', 'gmt', 'gMt', 'GmT', 'gmT', 'Gmt', 'gMT', 'GMt']) {
    for (const sign of ['+', '-']) {
      for (let hour = 0; hour < 24; hour++) {
        const suffix = `${name}${sign}${String(hour).padStart(2, '0')}`;
        dateCase(`2026-06-01 09:00 ${suffix}`);
        dateCase(`2024-2-29 24:00 ${suffix}`, undefined, '2024-02-01T00:00:00Z');
      }
    }
  }
  for (const suffix of ['GMT+24', 'GMT-24', 'GMT+99', 'GMT-99', 'GMT+5', 'GMT-4',
    'GMT+005', 'GMT-004', 'GMT-400', 'GMT+05 UTC', 'GMT+05 GMT', 'GMT+05+00:00',
    'GMT+05Z', 'GMT+05-0400', 'GMT +05', 'UTC+05', 'UT+05', 'EST+05']) {
    dateCase(`2026-06-01 09:00 ${suffix}`, 'refused');
  }
  for (const suffix of ['GMT++05', 'GMT--04', 'GMT+-05', 'GMT05', 'GMT+0a',
    'GMT+０５', 'GMT＋05', 'GMT−04', 'GMT+é', 'GMT+१', 'GMT+05x']) {
    dateCase(`2026-06-01 09:00 ${suffix}`);
  }
  dateCase('2026-06-01 09:00GMT+05');
  dateCase('2262-04-11 23:47:16.854 GMT+00');
  dateCase('1677-09-21 00:12:43.146 GMT-00');
  for (const expression of ['2262-04-11 23:47:16.855 GMT-00',
    '1677-09-21 00:12:43.145 GMT+00', '2262-04-11 23:47:16.854 GMT-01',
    '1677-09-21 00:12:43.146 GMT+01', '2262-04-11 24:00 GMT+00',
    `${' '.repeat(240)}2026-06-01 09:00 GMT+05`]) dateCase(expression, 'refused');
  const dateCases = cases.slice(dateStart);
  const utcRequests = cases.map(item => item.request);
  const utcOracle = await probe([process.execPath, import.meta.path, '--oracle'], utcRequests, 'UTC');
  compare(cases, utcOracle, await probe([executable], utcRequests, 'UTC'), 'UTC');

  let total = cases.length;
  for (const zone of ['America/New_York', 'Asia/Kathmandu', 'Pacific/Apia']) {
    const requests = dateCases.map(item => item.request);
    compare(dateCases, await probe([process.execPath, import.meta.path, '--oracle'], requests, zone),
      await probe([executable], requests, zone), zone);
    total += dateCases.length;
  }
  for (const [zone, after, expressions] of [
    ['America/New_York', '2026-03-08T06:59:59Z', ['30 2 * * *', '30 2,14 * * *', '*/15 * * * *',
      '15 30 2 * * *', '*/15 30 2 * * *', '15,45 30 2 * * *']],
    ['America/New_York', '2026-11-01T04:59:59Z', ['30 1 * * *', '30 1,2 * * *', '*/15 * * * *',
      '15 30 1 * * *', '*/15 30 1 * * *', '15,45 30 1 * * *']],
    ['Europe/Berlin', '2026-03-29T00:59:59Z', ['30 2 * * *', '30 2,14 * * *']],
    ['Europe/Berlin', '2026-10-25T00:00:00Z', ['30 2 * * *', '30 2,14 * * *']],
    ['Australia/Lord_Howe', '2026-10-03T15:29:59Z', ['15 2 * * *', '15 2,14 * * *']],
    ['Australia/Lord_Howe', '2026-04-04T14:00:00Z', ['45 1 * * *', '45 1,2 * * *']],
    ['Asia/Kathmandu', '2026-02-01T00:00:00Z', ['0 9 * * *', '*/15 * * * *', '7,37 * * * * *']],
    ['America/New_York', '2026-03-08T04:59:59Z', ['2026-03-07T24:00']],
    ['America/New_York', '2026-11-01T03:59:59Z', ['2026-10-31T24:00']],
    ['Asia/Kathmandu', '2026-02-01T00:00:00Z', ['2026-02-01T24:00', '2026-02-01T24:00+0545']],
    ['America/New_York', '2026-03-08T06:59:59Z',
      ['2026-03-08T02:30:15.125', '2026-03-08T03:30:15', '2026-03-08T02:30']],
    ['America/New_York', '2026-11-01T04:59:59Z', ['2026-11-01T01:30:15.125', '2026-11-01T01:30']],
    ['Australia/Lord_Howe', '2026-10-03T15:29:59Z',
      ['15 15 2 * * *', '*/15 15 2 * * *', '2026-10-04T02:15:15', '2026-10-04T02:15']],
    ['Australia/Lord_Howe', '2026-04-04T14:00:00Z',
      ['15 45 1 * * *', '*/15 45 1 * * *', '2026-04-05T01:45:15', '2026-04-05T01:45']],
  ] as const) {
    const tomorrow = new Date(+new Date(after) + 86_400_000).toISOString();
    const dayAfter = new Date(+new Date(after) + 172_800_000).toISOString();
    const localCases: Case[] = expressions.flatMap(expression => [
      { label: expression, request: { mode: 'cron', expression, after, count: 4 } },
      { label: `blocked timer ${expression}`, request: { mode: 'timer', expression, after,
        paths: [after, tomorrow, tomorrow, dayAfter] } },
    ]);
    total += localCases.length;
    const requests = localCases.map(item => item.request);
    compare(localCases, await probe([process.execPath, import.meta.path, '--oracle'], requests, zone),
      await probe([executable], requests, zone), zone);
  }
  const skippedDay: Case[] = [{ label: 'date-line gap spanning a calendar day',
    request: { mode: 'cron', expression: '30 12 30 DEC *', after: '2011-12-30T09:59:59Z', count: 4 } },
    { label: 'local ISO date-line gap', request: { mode: 'cron', expression: '2011-12-30T12:30:15',
      after: '2011-12-30T09:59:59Z', count: 4 } },
    { label: 'local end-of-day ISO date-line gap', request: {
      mode: 'cron', expression: '2011-12-29T24:00', after: '2011-12-30T09:59:59Z', count: 4 } },
    { label: 'local minute ISO date-line gap', request: { mode: 'cron', expression: '2011-12-30T12:30',
      after: '2011-12-30T09:59:59Z', count: 4 } }];
  const skippedRequests = skippedDay.map(item => item.request);
  const skippedOracle = await probe(
    [process.execPath, import.meta.path, '--oracle'], skippedRequests, 'Pacific/Apia',
  );
  const skippedActual = await probe([executable], skippedRequests, 'Pacific/Apia');
  compare(skippedDay, skippedOracle, skippedActual, 'Pacific/Apia');
  console.log(`Job configuration: ${total + skippedDay.length} deterministic cases; `
    + 'no job execution; explicit gaps remain above');
}
