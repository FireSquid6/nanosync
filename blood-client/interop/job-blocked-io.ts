import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Cron } from '../../packages/cli/node_modules/croner/dist/croner.js';

// Only the real schedulers are exercised, not runJobs admission or native coordinator I/O.
function barrier() {
  let release!: () => void;
  const promise = new Promise<void>(accept => { release = accept; });
  return { promise, release };
}

interface Case { label: string; expression: string; asyncDue: number[]; blockedDue: number[] }
interface BloodResult { accepted: boolean; message: string; due: boolean[]; times: number[] }
const observations = [1000, 2000, 3000, 4000, 5000, 5500, 5500, 6000];
const cases: Case[] = [
  { label: 'recurring seconds', expression: '* * * * * *',
    asyncDue: [1000, 2000, 3000, 4000, 5000, 6000], blockedDue: [5500, 6000] },
  { label: 'one-shot during I/O', expression: '1970-01-01T00:00:02Z',
    asyncDue: [2000], blockedDue: [5500] },
  { label: 'one-shot after I/O', expression: '1970-01-01T00:00:06Z',
    asyncDue: [6000], blockedDue: [6000] },
];

async function oracle(item: Case, blocked: boolean): Promise<number[]> {
  let wall = 0;
  let mono = 0;
  let sequence = 0;
  const fired: number[] = [];
  const callbacks = new Map<number, { at: number; callback: () => void }>();
  const io = barrier();
  let settled = false;
  const pendingIO = io.promise.then(() => { settled = true; });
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
  let cron: Cron | undefined;
  try {
    Object.defineProperty(globalThis, 'Date', { value: InjectedDate });
    Object.defineProperty(globalThis, 'setTimeout', { value: (callback: () => void, ms: number) => {
      assert(ms >= 0 && ms <= 30_000);
      callbacks.set(++sequence, { at: mono + ms, callback });
      return sequence;
    } });
    Object.defineProperty(globalThis, 'clearTimeout', { value: (id: number) => callbacks.delete(id) });
    cron = new Cron(item.expression, () => { fired.push(wall); });
    for (const now of observations) {
      wall = mono = now;
      if (now === 5500 && !settled) {
        io.release();
        await pendingIO;
      }
      if (blocked && !settled) continue;
      assert.equal(settled, now >= 5500, 'async timer can run before I/O completion');
      assert(callbacks.size <= 1);
      const pending = [...callbacks.entries()].find(([, timer]) => timer.at <= mono);
      if (pending) {
        callbacks.delete(pending[0]);
        pending[1].callback();
      }
    }
    return fired;
  } finally {
    io.release();
    await pendingIO;
    cron?.stop();
    assert.equal(callbacks.size, 0);
    for (const [name, descriptor] of originals) Object.defineProperty(globalThis, name, descriptor);
  }
}

assert.equal(Bun.version, '1.4.2');
const manifest = new URL('../../packages/cli/node_modules/croner/package.json', import.meta.url);
assert.equal((await Bun.file(manifest).json()).version, '11.0.1');
assert.equal(process.env.TZ, 'UTC');
assert(process.argv[2], 'usage: TZ=UTC bun job-blocked-io.ts BLOOD_JOB_CONFIGURATION_FIXTURE');
const requests = cases.flatMap(item => [false, true].map(blocked => {
  const serviced = observations.filter(now => !blocked || now >= 5500);
  return { mode: 'timer', expression: item.expression, after: '1970-01-01T00:00:00Z',
    paths: serviced.map(now => new Date(now).toISOString()),
    monotonic: serviced.map(now => now * 1_000_000) };
}));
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
assert.equal(results.length, requests.length);
for (const [index, item] of cases.entries()) {
  for (const [offset, blocked] of [false, true].entries()) {
    const expected = blocked ? item.blockedDue : item.asyncDue;
    const baseline = await oracle(item, blocked);
    const blood = results[index * 2 + offset]!;
    assert(blood.accepted, blood.message);
    assert.deepEqual(baseline, expected, `${item.label}: Croner`);
    assert.deepEqual(blood.times, expected, `${item.label}: actual Blood timer functions`);
    console.log(JSON.stringify({ label: item.label, blocked, baseline, blood: blood.times }));
  }
}
console.log('3 cases / 6 traces: scheduler service availability characterized; '
  + 'no runtime parity gate closed');
