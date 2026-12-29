import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Cron } from '../../packages/cli/node_modules/croner/dist/croner.js';

// Each row is one event-loop service point, not a request to drain newly armed callbacks.
interface Observation { mono: number; wall: number }
interface Case {
  label: string;
  expression: string;
  start: number;
  observations: Observation[];
  oracleDue: boolean[];
  bloodDue: boolean[];
  timeoutAt: (number | null)[];
}
interface OracleTrace { due: boolean; timeoutAt: number | null; nextRun: number | null }
interface BloodResult {
  accepted: boolean;
  message: string;
  due: boolean[];
  times: number[];
  pending: (number | null)[];
  waits: number[];
}

function clockOracle(item: Case): OracleTrace[] {
  let wall = item.start;
  let mono = 0;
  let fired = 0;
  const originals = ['Date', 'setTimeout', 'clearTimeout'].map(name =>
    [name, Object.getOwnPropertyDescriptor(globalThis, name)!] as const);
  const InjectedDate = new Proxy(Date, {
    construct(target, args, newTarget) {
      return Reflect.construct(target, args.length === 0 ? [wall] : args, newTarget);
    },
    get(target, key, receiver) {
      return key === 'now' ? () => wall : Reflect.get(target, key, receiver);
    },
  });
  const callbacks = new Map<number, { at: number; callback: () => void }>();
  let sequence = 0;
  Object.defineProperty(globalThis, 'Date', { value: InjectedDate });
  Object.defineProperty(globalThis, 'setTimeout', { value: (callback: () => void, delay: number) => {
    assert(Number.isFinite(delay) && delay >= 0 && delay <= 30_000);
    callbacks.set(++sequence, { at: mono + delay, callback });
    return sequence;
  } });
  Object.defineProperty(globalThis, 'clearTimeout', { value: (id: number) => callbacks.delete(id) });
  let cron: Cron | undefined;
  try {
    cron = new Cron(item.expression, () => { fired++; });
    return item.observations.map(observation => {
      assert(observation.mono >= mono, 'monotonic clock must not move backward');
      mono = observation.mono;
      wall = observation.wall;
      const before = fired;
      assert(callbacks.size <= 1, 'one outstanding timeout per Croner instance');
      const pending = [...callbacks.entries()].find(([, timer]) => timer.at <= mono);
      if (pending) {
        callbacks.delete(pending[0]);
        pending[1].callback();
      }
      assert(callbacks.size <= 1);
      return { due: fired !== before, timeoutAt: [...callbacks.values()][0]?.at ?? null,
        nextRun: cron!.nextRun()?.getTime() ?? null };
    });
  } finally {
    cron?.stop();
    assert.equal(callbacks.size, 0, 'stop must clear the fake timeout');
    for (const [name, descriptor] of originals) {
      Object.defineProperty(globalThis, name, descriptor);
    }
  }
}

const cases: Case[] = [
  { label: 'no jump: fractional boundary and blocked loop', expression: '* * * * * *', start: 100,
    observations: [{ mono: 899, wall: 999 }, { mono: 900, wall: 1000 },
      { mono: 900, wall: 1000 }, { mono: 5600, wall: 5700 }],
    oracleDue: [false, true, false, true], bloodDue: [false, true, false, true],
    timeoutAt: [900, 1900, 1900, 5900] },
  { label: 'forward second: wall target crossed before timeout', expression: '* * * * * *', start: 0,
    observations: [{ mono: 0, wall: 5000 }, { mono: 1000, wall: 6000 }],
    oracleDue: [false, true], bloodDue: [true, true], timeoutAt: [1000, 2000] },
  { label: 'same forward wall observation but timeout already elapsed',
    expression: '* * * * * *', start: 0,
    observations: [{ mono: 1000, wall: 5000 }],
    oracleDue: [true], bloodDue: [true], timeoutAt: [2000] },
  { label: 'backward second: early timeout re-arms before old target',
    expression: '* * * * * *', start: 10_000,
    observations: [{ mono: 1000, wall: 5000 }, { mono: 2000, wall: 6000 }],
    oracleDue: [false, true], bloodDue: [false, false], timeoutAt: [2000, 3000] },
  { label: 'backward after callback: earlier civil seconds can run again',
    expression: '* * * * * *', start: 10_000,
    observations: [{ mono: 1000, wall: 11_000 }, { mono: 2000, wall: 5000 },
      { mono: 3000, wall: 6000 }],
    oracleDue: [true, false, true], bloodDue: [true, false, false],
    timeoutAt: [2000, 3000, 4000] },
  { label: 'forward minute: timeout capped at thirty seconds', expression: '* * * * *', start: 0,
    observations: [{ mono: 0, wall: 120_000 }, { mono: 29_999, wall: 149_999 },
      { mono: 30_000, wall: 150_000 }, { mono: 60_000, wall: 180_000 }],
    oracleDue: [false, false, true, true], bloodDue: [true, false, false, true],
    timeoutAt: [30_000, 30_000, 60_000, 90_000] },
  { label: 'backward minute: repeated thirty-second rechecks', expression: '* * * * *', start: 120_000,
    observations: [{ mono: 30_000, wall: 60_000 }, { mono: 60_000, wall: 90_000 },
      { mono: 90_000, wall: 120_000 }],
    oracleDue: [false, false, true], bloodDue: [false, false, false],
    timeoutAt: [60_000, 90_000, 120_000] },
  { label: 'no jump: minute recheck is not a callback', expression: '* * * * *', start: 0,
    observations: [{ mono: 30_000, wall: 30_000 }, { mono: 60_000, wall: 60_000 }],
    oracleDue: [false, true], bloodDue: [false, true], timeoutAt: [60_000, 90_000] },
  { label: 'forward one-shot: fractional timeout still gates callback',
    expression: '1970-01-01T00:00:01.123Z', start: 0,
    observations: [{ mono: 0, wall: 5000 }, { mono: 1122, wall: 6122 },
      { mono: 1123, wall: 6123 }, { mono: 1123, wall: 6123 }],
    oracleDue: [false, false, true, false], bloodDue: [true, false, false, false],
    timeoutAt: [1123, 1123, null, null] },
  { label: 'backward one-shot: original instant retained on early timeout',
    expression: '1970-01-01T00:00:01.123Z', start: 0,
    observations: [{ mono: 1123, wall: 500 }, { mono: 1745, wall: 1122 },
      { mono: 1746, wall: 1123 }, { mono: 1746, wall: 1123 }],
    oracleDue: [false, false, true, false], bloodDue: [false, false, true, false],
    timeoutAt: [1746, 1746, null, null] },
  { label: 'blocked loop after forward jump: one callback, no catch-up',
    expression: '* * * * * *', start: 0,
    observations: [{ mono: 100_000, wall: 120_000 }, { mono: 100_000, wall: 120_000 }],
    oracleDue: [true, false], bloodDue: [true, false], timeoutAt: [101_000, 101_000] },
  { label: 'no jump: inclusive one-shot startup grace',
    expression: '1970-01-01T00:00:01.123Z', start: 2123,
    observations: [{ mono: 0, wall: 2123 }, { mono: 0, wall: 2123 }],
    oracleDue: [true, false], bloodDue: [true, false], timeoutAt: [null, null] },
];

assert.equal(Bun.version, '1.4.2');
const manifest = new URL('../../packages/cli/node_modules/croner/package.json', import.meta.url);
assert.equal((await Bun.file(manifest).json()).version, '11.0.1');
assert.equal(process.env.TZ, 'UTC', 'run with TZ=UTC; no Croner timezone override');
assert(process.argv[2], 'usage: TZ=UTC bun job-clock.ts BLOOD_JOB_CONFIGURATION_FIXTURE');

const requests = cases.map(item => ({ mode: 'timer', expression: item.expression,
  after: new Date(item.start).toISOString(),
  paths: item.observations.map(observation => new Date(observation.wall).toISOString()) }));
const child = Bun.spawn([resolve(process.argv[2])], {
  env: { TZ: 'UTC', PATH: '/absent', NANOSYNC_LEGACY_CLI: '/absent/legacy' },
  stdin: new Blob([JSON.stringify(requests)]), stdout: 'pipe', stderr: 'pipe', timeout: 60_000,
});
const [exit, out, err] = await Promise.all([
  child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
]);
assert.equal(exit, 0, err);
assert.equal(err, '');
const results = JSON.parse(out) as BloodResult[];
assert.equal(results.length, cases.length);

let differences = 0;
for (const [index, item] of cases.entries()) {
  const baseline = clockOracle(item);
  const blood = results[index]!;

  assert(blood.accepted, blood.message);
  assert.deepEqual(baseline.map(point => point.due), item.oracleDue, `${item.label}: Croner`);
  assert.deepEqual(baseline.map(point => point.timeoutAt), item.timeoutAt,
    `${item.label}: armed monotonic deadline`);
  assert.deepEqual(blood.due, item.bloodDue, `${item.label}: Blood`);
  assert.deepEqual(blood.times, item.observations.filter((_, position) => item.bloodDue[position])
    .map(point => point.wall), `${item.label}: callback observations`);

  const different = item.oracleDue.some((due, position) => due !== item.bloodDue[position]);
  if (different) differences++;
  console.log(JSON.stringify({ label: item.label, different, observations: item.observations,
    baseline, blood: { due: blood.due, pending: blood.pending, waits: blood.waits } }));
}

assert.equal(differences, 6);
console.log(`Clock characterization: ${cases.length} cases, ${differences} known decision differences; `
  + 'not parity successes; fake wall/monotonic clocks only; no configured argv');
