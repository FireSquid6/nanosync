import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  chmodSync, closeSync, constants, copyFileSync, existsSync, fstatSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readlinkSync, renameSync, rmSync, lstatSync, symlinkSync, writeFileSync, writeSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { enrollServer, server } from '../../packages/cli/src/vault-client.ts';
import { createConnection } from '../../packages/cli/src/connections.ts';
import { unwrapMasterKey, decodeRecoverySecret, decryptManifest } from '../../packages/sync-core/src/index.ts';
import { parsePersistedRevisionEnvelope } from '../../packages/protocol/src/index.ts';
import { __unsafeOpenWithMigrationsForTests } from '../../packages/server-metadata/src/database.ts';
import { METADATA_MIGRATIONS } from '../../packages/server-metadata/src/migrations.ts';
import { ServerMetadataDatabase } from '../../packages/server-metadata/src/index.ts';

assert.equal(Bun.version, '1.4.2');
assert(process.argv[2], 'usage: bun cli-server.ts BLOOD_CLI [NATIVE_JOB_FIXTURE '
  + '[--held-heartbeat-probe|--held-admission-probe|--held-poll-probe|--timeout-probe|--overlap-probe'
  + '|--file-rename|--file-symlink|--file-ascii-class|--file-ascii-range|--spawn-contract|--merged-spawn-contract|--missing-executable|--state-handoff|--lease-replacement [--direction=blood-to-bun|--direction=bun-to-blood]]]');
assert(process.argv[4] === undefined || ['--held-heartbeat-probe', '--held-admission-probe', '--held-poll-probe',
  '--timeout-probe', '--overlap-probe', '--file-rename', '--file-symlink', '--file-ascii-class', '--file-ascii-range', '--spawn-contract', '--merged-spawn-contract', '--missing-executable', '--state-handoff', '--lease-replacement'].includes(process.argv[4]));
assert(!['--state-handoff', '--lease-replacement', '--overlap-probe', '--file-rename', '--file-symlink', '--file-ascii-class', '--file-ascii-range', '--spawn-contract', '--merged-spawn-contract', '--missing-executable'].includes(process.argv[4]!) || process.argv[3],
  'handoff/replacement requires native helper');
assert(process.argv.length <= 6);
assert(process.argv[5] === undefined || (process.argv[4] === '--lease-replacement' &&
  ['--direction=blood-to-bun', '--direction=bun-to-blood'].includes(process.argv[5])));
const replacementDirection = process.argv[5]?.slice('--direction='.length) ?? 'blood-to-bun';
const scratch = mkdtempSync('/tmp/ns-cli-server-');
const bin = join(scratch, 'bin');
mkdirSync(bin);
const cli = join(bin, 'nanosync');
copyFileSync(resolve(process.argv[2]), cli);
chmodSync(cli, 0o700);
const root = join(scratch, 'server');
const client = join(scratch, 'client');
mkdirSync(root, { mode: 0o700 });
mkdirSync(client, { mode: 0o700 });
const password = 'benign local CLI server fixture password';
const passwordFile = join(scratch, 'password');
writeFileSync(passwordFile, `${password}\n`, { mode: 0o600 });
const env: NodeJS.ProcessEnv = {
  ...process.env, PATH: bin, HOME: scratch, TERM: 'dumb',
  NANOSYNC_LEGACY_CLI: '/absent/legacy',
};
delete env.NANOSYNC_PASSWORD;
delete env.NANOSYNC_RECOVERY_SECRET;
const repository = resolve(import.meta.dir, '../..');
const children: Bun.Subprocess<'ignore' | Blob, 'pipe', 'pipe'>[] = [];
let recovery = '';
async function collect(child: Bun.Subprocess<'ignore', 'pipe', 'pipe'>) {
  const [exit, out, err] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  assert(!out.includes(password) && !err.includes(password));
  if (recovery) assert(!out.includes(recovery) && !err.includes(recovery));
  return { exit, out, err };
}
function invoke(args: string[], baseline = false) {
  const executable = baseline
    ? [process.execPath, join(repository, 'packages/cli/src/main.ts')]
    : [cli];
  return collect(Bun.spawn([...executable, ...args, '--json', '--non-interactive'], {
    cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  }));
}
async function success(args: string[], baseline = false) {
  const result = await invoke(args, baseline);
  assert.equal(result.exit, 0, `${args}: ${result.err}`);
  assert.equal(JSON.parse(result.out).code, 'OK');
  return JSON.parse(result.out).data;
}
async function failure(args: string[], code = 'OPERATION_FAILED', exit = 2) {
  const result = await invoke(args);
  assert.equal(result.exit, exit, `${args}: ${result.out} ${result.err}`);
  assert.equal(result.out, '');
  assert.equal(JSON.parse(result.err.trim().split('\n').at(-1)!).code, code);
}
const local = (args: string[]) => ['server', ...args, '--server-dir', root];
async function same(args: string[]) {
  assert.deepEqual(await success(args), await success(args, true), args.join(' '));
}
async function startServer(externalOrigin?: string, trustedProxy?: string, directory = root) {
  const reserve = Bun.listen({ hostname: '127.0.0.1', port: 0, socket: { data() {} } });
  const port = reserve.port;
  reserve.stop();
  const url = `http://127.0.0.1:${port}`;
  const args = [
    'server', 'run', '--server-dir', directory, '--port', String(port),
    '--web-ui', '--external-origin', externalOrigin ?? url,
    ...(trustedProxy ? ['--trusted-proxy', trustedProxy] : []),
  ];
  const child = Bun.spawn([cli, ...args, '--json', '--non-interactive'], {
    cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  children.push(child);
  const ready = Promise.withResolvers<void>();
  const errors = (async () => {
    let text = '';
    for await (const bytes of child.stderr) {
      text += new TextDecoder().decode(bytes);
      if (text.includes(`Server listening at ${url}/\n`)) ready.resolve();
    }
    return text;
  })();
  const output = new Response(child.stdout).text();
  await Promise.race([
    ready.promise,
    child.exited.then(async code => { throw new Error(`server exited ${code}: ${await errors}`); }),
  ]);
  return { url, pid: child.pid, async stop() {
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0, await errors);
    assert.deepEqual(JSON.parse(await output), { ok: true, code: 'OK', data: { stopped: true } });
  } };
}
async function stateHandoff() {
  await success(local(['init', '--password-file', passwordFile]));
  const vault = await success(local(['vaults', 'create', '--name', 'handoff',
    '--recovery-output', join(scratch, 'unread-recovery')]));
  const running = await startServer();
  const pending = await enrollServer(client, running.url, password, 'Handoff fixture', 0,
    { alias: 'home' });
  assert.equal(pending.status, 'pending');
  assert(typeof pending.deviceId === 'string');
  await success(local(['devices', 'approve', '--device-id', pending.deviceId]));
  const registered = await enrollServer(client, running.url, undefined, 'Handoff fixture', 0,
    { alias: 'home' });
  assert.equal(registered.status, 'approved');
  assert(typeof registered.serverId === 'string' && typeof registered.deviceId === 'string');
  const files = join(scratch, 'handoff-root');
  mkdirSync(files, { mode: 0o700 });
  const binding = createConnection(client, files, registered.serverId, vault.vaultId,
    registered.deviceId, false);
  const job = join(bin, 'fixture-job');
  copyFileSync(resolve(process.argv[3]!), job);
  chmodSync(job, 0o700);
  const config = JSON.stringify({ jobs: {
    dev: ['forward', 'rollback'].map(name => ({ name, command: [job, `${name}-result`] })),
    other: [{ name: 'wrong', command: [job, 'wrong'] }],
  } });
  const configPath = join(files, 'nanosync-jobs.yaml');
  const source = join(files, 'owned-source.txt');
  writeFileSync(configPath, config, { mode: 0o600 });
  writeFileSync(source, 'owned handoff source\n', { mode: 0o600 });
  const args = (action: string[]) => ['job', ...action, '--client-dir', client, '--path', files];
  assert.deepEqual(await success(args(['approve', '--yes']), true), {
    approved: { dev: ['forward', 'rollback'], other: ['wrong'] },
  });
  const approval = join(client, 'job-approvals', `${binding.connectionId}.yaml`);
  const record = join(client, 'connections', `${binding.connectionId}.json`);
  const marker = join(files, '.nanosync');
  assert.equal(readFileSync(approval, 'utf8'), config);
  assert.deepEqual(JSON.parse(readFileSync(record, 'utf8')), binding);
  assert.deepEqual(JSON.parse(readFileSync(marker, 'utf8')),
    { version: 1, connectionId: binding.connectionId });
  const snapshot = () => [approval, record, marker, configPath, source].map(path => {
    const stat = lstatSync(path);
    assert(stat.isFile() && stat.nlink === 1 && stat.uid === process.getuid!());
    assert.equal(stat.mode & 0o777, 0o600);
    return { path, bytes: readFileSync(path, 'utf8'), mode: stat.mode & 0o777,
      inode: stat.ino, device: stat.dev, uid: stat.uid };
  });
  for (const directory of [client, files, join(client, 'connections'),
    join(client, 'job-approvals')]) {
    const stat = lstatSync(directory);
    assert(stat.isDirectory() && stat.uid === process.getuid!());
    assert.equal(stat.mode & 0o777, 0o700);
  }
  assert.equal(readFileSync(source, 'utf8'), 'owned handoff source\n');
  assert.equal(readFileSync(configPath, 'utf8'), config);
  const before = snapshot();
  const results = [];
  for (const [name, baseline] of [['forward', false], ['rollback', true]] as const) {
    assert.deepEqual(snapshot(), before);
    assert(!existsSync(join(files, `${name}-result`)));
    assert.deepEqual(await success(args(['trigger', name, '--group', 'dev']), baseline),
      { group: 'dev', triggered: name });
    const executable = baseline
      ? [process.execPath, join(repository, 'packages/cli/src/main.ts')] : [cli];
    const child = Bun.spawn([...executable, ...args(['run', '--group', 'dev']),
      '--json', '--non-interactive'], {
      cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    });
    children.push(child);
    const completed = Promise.withResolvers<void>();
    const errors = (async () => {
      let text = '';
      for await (const bytes of child.stderr) {
        text += new TextDecoder().decode(bytes);
        if (text.includes(`Job ${name} exited with code 0\n`)) completed.resolve();
      }
      return text;
    })();
    const output = new Response(child.stdout).text();
    try {
      await Promise.race([completed.promise, child.exited.then(async code => {
        throw new Error(`handoff ${name} exited ${code}: ${await errors}`);
      })]);
      assert.equal(readFileSync(join(files, `${name}-result`), 'utf8'), `${name}:manual:`);
    } finally {
      if (child.exitCode === null) child.kill('SIGTERM');
      await child.exited;
    }
    assert.equal(child.exitCode, 0, await errors);
    assert.equal(await output, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
    assert.equal(await errors,
      `Started job ${name} (manual)\nJob ${name} exited with code 0\n`);
    assert.deepEqual(snapshot(), before);
    assert(!existsSync(join(files, 'wrong')));
    results.push({ implementation: baseline ? 'bun' : 'blood', runner: child.pid,
      group: 'dev', result: readFileSync(join(files, `${name}-result`), 'utf8'),
      exit: child.exitCode, out: await output, err: await errors });
  }
  assert.equal(readFileSync(join(files, 'forward-result'), 'utf8'), 'forward:manual:');
  assert.equal(readFileSync(join(files, 'rollback-result'), 'utf8'), 'rollback:manual:');
  await running.stop();
  console.log(JSON.stringify({ rehearsal: 'CLI state handoff', binding, before, results,
    server: { pid: running.pid, url: running.url, stopped: true },
    unchanged: true, streamsEOF: true }));
}
async function leaseReplacement() {
  assert.equal(process.platform, 'linux');
  const oldBaseline = replacementDirection === 'bun-to-blood';
  await success(local(['init', '--password-file', passwordFile]));
  const vault = await success(local(['vaults', 'create', '--name', 'replacement',
    '--recovery-output', join(scratch, 'unread-recovery')]));
  const running = await startServer();
  const job = join(bin, 'fixture-job');
  copyFileSync(resolve(process.argv[3]!), job);
  chmodSync(job, 0o700);
  const pipe = join(scratch, 'owned.pipe');
  const replacementClaimed = Promise.withResolvers<void>();
  const candidateEntered = Promise.withResolvers<void>();
  const ready = Promise.withResolvers<void>();
  const completed = Promise.withResolvers<void>();
  const proxyFailure = Promise.withResolvers<never>();
  const wire: { runner: string; action: string; status: number; names?: string[] }[] = [];
  const barriers: string[] = [];
  const proxies: ReturnType<typeof Bun.serve>[] = [];
  const runners: { child: Bun.Subprocess<'ignore', 'pipe', 'pipe'>;
    errors: Promise<string>; output: Promise<string> }[] = [];
  let oldHeartbeats = 0;
  let ownedFixture = 0;
  try {
    const setups = [];
    for (const role of ['old', 'replacement'] as const) {
      const forwarding = Bun.serve({ hostname: '127.0.0.1', port: 0, idleTimeout: 0,
        async fetch(request) {
          try {
            const path = new URL(request.url).pathname;
            const body = await request.arrayBuffer();
            const action = path.startsWith('/v1/jobs/') ? path.slice('/v1/jobs/'.length) : '';
            if (action) assert.equal(JSON.parse(new TextDecoder().decode(body)).group, 'dev');
            // Hold transmission, not a successful stale reply: the ordinary replacement claim must win.
            if (role === 'old' && action === 'heartbeat' && ++oldHeartbeats === 3) {
              candidateEntered.resolve();
              await replacementClaimed.promise;
            }
            const response = await fetch(`${running.url}${path}`, {
              method: request.method, headers: request.headers,
              ...(request.method === 'GET' ? {} : { body }), redirect: 'error',
            });
            const bytes = await response.arrayBuffer();
            if (action) {
              const expected = role === 'old' &&
                ((action === 'heartbeat' && oldHeartbeats === 3) || action === 'release') ? 409 : 200;
              assert.equal(response.status, expected, `${role} ${action}`);
              const decoded = JSON.parse(new TextDecoder().decode(bytes));
              const names = action === 'poll'
                ? decoded.triggers.map((trigger: { name: string }) => trigger.name) : undefined;
              if (response.status === 409) assert.equal(decoded.code, 'CONFLICT');
              wire.push({ runner: role, action, status: response.status, ...(names ? { names } : {}) });
              if (role === 'old' && action === 'poll') assert.deepEqual(names, ['hold', 'tail']);
              if (role === 'replacement' && action === 'claim') {
                assert.equal(runners[0]!.child.exitCode, null);
                const state = readFileSync(`/proc/${ownedFixture}/stat`, 'utf8')
                  .split(') ')[1]!.split(' ')[0]!;
                assert(!['Z', 'X'].includes(state), 'prior ready fixture still live at claim 200');
                barriers.push('replacement-claim-200-old-still-live');
                replacementClaimed.resolve();
              }
            }
            return new Response(bytes, { status: response.status, headers: response.headers });
          } catch (error) {
            proxyFailure.reject(error);
            return new Response(null, { status: 500 });
          }
        },
      });
      proxies.push(forwarding);
      const directory = join(scratch, `${role}-client`);
      const files = join(scratch, `${role}-root`);
      mkdirSync(directory, { mode: 0o700 });
      mkdirSync(files, { mode: 0o700 });
      const url = `http://127.0.0.1:${forwarding.port}`;
      const pending = await enrollServer(directory, url, password, `${role} lease fixture`, 0);
      assert.equal(pending.status, 'pending');
      assert(typeof pending.deviceId === 'string');
      await success(local(['devices', 'approve', '--device-id', pending.deviceId]));
      const enrolled = await enrollServer(directory, url, undefined, `${role} lease fixture`, 0);
      assert.equal(enrolled.status, 'approved');
      assert(typeof enrolled.serverId === 'string' && typeof enrolled.deviceId === 'string');
      createConnection(directory, files, enrolled.serverId, vault.vaultId, enrolled.deviceId, false);
      const config = JSON.stringify({ jobs: { dev: role === 'old' ? [
        { name: 'hold', command: [job, '--hold-pipe', pipe] },
        { name: 'tail', command: [job, 'tail-result'] },
      ] : [{ name: 'distinct', command: [job, 'distinct-result'] }] } });
      writeFileSync(join(files, 'nanosync-jobs.yaml'), config, { mode: 0o600 });
      const args = (action: string[]) => ['job', ...action,
        '--client-dir', directory, '--path', files];
      await success(args(['approve', '--yes']), role === 'old' ? oldBaseline : !oldBaseline);
      setups.push({ role, files, args });
    }
    const [old, replacement] = setups;
    assert(old && replacement);
    const launch = (setup: typeof old, baseline: boolean) => {
      const executable = baseline
        ? [process.execPath, join(repository, 'packages/cli/src/main.ts')] : [cli];
      const child = Bun.spawn([...executable, ...setup.args(['run', '--group', 'dev']),
        '--json', '--non-interactive'], {
        cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
      });
      children.push(child);
      const errors = (async () => {
        let text = '';
        for await (const bytes of child.stderr) {
          text += new TextDecoder().decode(bytes);
          if (setup.role === 'old' && text.includes('Started job hold (manual)\n') &&
              text.includes('fixture-pipe-ready\n')) ready.resolve();
          if (setup.role === 'replacement' && text.includes('Job distinct exited with code 0\n')) {
            completed.resolve();
          }
        }
        return text;
      })();
      const runner = { child, errors, output: new Response(child.stdout).text() };
      runners.push(runner);
      return runner;
    };
    await success(old.args(['trigger', 'hold', '--group', 'dev']), oldBaseline);
    await success(old.args(['trigger', 'tail', '--group', 'dev']), oldBaseline);
    const prior = launch(old, oldBaseline);
    const priorExit = prior.child.exited.then(async code => {
      throw new Error(`old runner exited early ${code}: ${await prior.errors}`);
    });
    await Promise.race([Promise.all([ready.promise, candidateEntered.promise]),
      priorExit, proxyFailure.promise]);

    const owned = readFileSync(`/proc/${prior.child.pid}/task/${prior.child.pid}/children`, 'utf8')
      .trim().split(/\s+/).filter(Boolean).map(Number);
    assert.equal(owned.length, 1);
    const leader = owned[0]!;
    ownedFixture = leader;
    const fields = readFileSync(`/proc/${leader}/stat`, 'utf8').split(') ')[1]!.split(' ');
    assert(!['Z', 'X'].includes(fields[0]!));
    assert.equal(Number(fields[1]), prior.child.pid);
    assert.equal(Number(fields[2]), leader);
    assert.equal(prior.child.exitCode, null);
    barriers.push('old-live-child-ready-and-tail-heartbeat-entered');

    const next = launch(replacement, !oldBaseline);
    const nextExit = next.child.exited.then(async code => {
      throw new Error(`replacement exited early ${code}: ${await next.errors}`);
    });

    assert.equal(await Promise.race([prior.child.exited, nextExit, proxyFailure.promise]), 5);
    assert.equal(await prior.output, '');
    const diagnostics = await prior.errors;
    const lines = diagnostics.trimEnd().split('\n');
    assert.equal(lines.length, 5);
    assert.deepEqual(lines.slice(0, 2).sort(),
      ['Started job hold (manual)', 'fixture-pipe-ready'].sort());
    const unwind = [
      'Job hold exited with code null',
      'Runner release failed (lease will expire): RemoteError: server 409: CONFLICT',
    ];
    assert.deepEqual(lines.slice(2, -1), unwind);
    assert.deepEqual(JSON.parse(lines.at(-1)!),
      { ok: false, code: 'CONFLICT', message: 'server 409: CONFLICT', exitCode: 5 });
    assert(!existsSync(`/proc/${leader}`), 'old fixture killed and reaped');
    assert(!existsSync(join(old.files, 'tail-result')));
    assert.deepEqual(wire.filter(entry => entry.runner === 'old').map(({ action, status }) =>
      [action, status]), [['trigger', 200], ['trigger', 200], ['claim', 200], ['heartbeat', 200],
      ['poll', 200], ['heartbeat', 200], ['heartbeat', 409], ['release', 409]]);
    barriers.push('old-exit-5-EOF-child-reaped-release-409');

    await success(replacement.args(['trigger', 'distinct', '--group', 'dev']), !oldBaseline);
    await Promise.race([completed.promise, nextExit, proxyFailure.promise]);
    assert.equal(readFileSync(join(replacement.files, 'distinct-result'), 'utf8'), 'distinct:manual:');
    barriers.push('replacement-distinct-completed');
    next.child.kill('SIGTERM');
    assert.equal(await next.child.exited, 0, await next.errors);
    assert.equal(await next.output, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
    assert.equal(await next.errors, 'Started job distinct (manual)\nJob distinct exited with code 0\n');
    const replacementClaims = wire.filter(entry =>
      entry.runner === 'replacement' && entry.action === 'claim');
    assert.equal(replacementClaims.length, 1);
    assert.deepEqual(wire.at(-1), { runner: 'replacement', action: 'release', status: 200 });
    assert(!existsSync(join(old.files, 'tail-result')));
    await running.stop();
    console.log(JSON.stringify({ t41: 'ordinary approved lease replacement',
      direction: replacementDirection, wire, barriers,
      old: { runner: prior.child.pid, fixture: leader, exit: 5, diagnostics, tailAbsent: true },
      replacement: { runner: next.child.pid, exit: 0, result: 'distinct:manual:' },
      server: { pid: running.pid, url: running.url, stopped: true }, scratch, streamsEOF: true }));
  } finally {
    replacementClaimed.resolve();
    for (const runner of runners) {
      if (runner.child.exitCode === null) runner.child.kill('SIGTERM');
      await runner.child.exited;
      await Promise.all([runner.errors, runner.output]);
    }
    for (const proxy of proxies) await proxy.stop(true);
  }
}
async function spawnContract(job: string, fileRoot: string, fileClient: string, baseline: boolean,
  approval?: string) {
  const merged = approval !== undefined;
  const command = [job, '--spawn-contract', fileRoot, 'literal space', '', ';|&<>$(){}[]*?!'];
  const config = merged ? `jobs:
  anchors:
    - &literal
      name: base
      command: ${JSON.stringify(command)}
    - &nested
      <<: *literal
      name: nested-base
    - &fallback
      name: fallback
      command: ${JSON.stringify([job, 'benign-fallback'])}
  dev:
    - <<: [*nested, *fallback]
      name: contract
` : JSON.stringify({ jobs: { dev: [{ name: 'contract', command }] } });
  writeFileSync(join(fileRoot, 'nanosync-jobs.yaml'), config);
  const fileArgs = (args: string[]) => ['job', ...args, '--client-dir', fileClient, '--path', fileRoot];
  const executable = baseline
    ? [process.execPath, join(repository, 'packages/cli/src/main.ts')] : [cli];
  assert.deepEqual(await success(fileArgs(['approve', '--yes']), baseline), {
    approved: { ...(merged ? { anchors: ['base', 'nested-base', 'fallback'] } : {}), dev: ['contract'] },
  });
  for (const json of [false, true]) {
    if (merged && !json) {
      const approve = await collect(Bun.spawn([...executable, ...fileArgs(['approve', '--yes']),
        '--non-interactive'], { cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' }));
      assert.equal(approve.exit, 0);
      assert.equal(approve.err, '');
      assert.equal(approve.out, 'Warning: Approving these commands grants code execution as your local user, '
        + 'including manual triggers from other authenticated clients.\n' + config + '\n'
        + 'Job approve\nApproved:\n  Anchors:\n    Record 1:\n      base\n'
        + '    Record 2:\n      nested-base\n    Record 3:\n      fallback\n'
        + '  Dev:\n    Record 1:\n      contract\n');
    }
    if (approval) assert.deepEqual(readFileSync(approval), Buffer.from(config));
    if (merged && !json) {
      const trigger = await collect(Bun.spawn([...executable,
        ...fileArgs(['trigger', 'contract', '--group', 'dev']), '--non-interactive'],
      { cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' }));
      assert.deepEqual(trigger, { exit: 0, out: `Job trigger${baseline ? '' : ' contract'}\n`
        + 'Group: dev\nTriggered: contract\n', err: '' });
    } else {
      assert.deepEqual(await success(fileArgs(['trigger', 'contract', '--group', 'dev']), baseline),
        { group: 'dev', triggered: 'contract' });
    }
    if (approval) assert.deepEqual(readFileSync(approval), Buffer.from(config));
    const checking = Bun.spawn([...executable, ...fileArgs(['run', '--group', 'dev']),
      ...(json ? ['--json'] : []), '--non-interactive'], {
      cwd: scratch, env: { ...env, NANOSYNC_JOB: 'fixture-sentinel',
        NANOSYNC_EVENT: 'fixture-sentinel', NANOSYNC_PATH: 'fixture-sentinel',
        NANOSYNC_FIXTURE_INHERITED: 'owned-inherited' },
      stdin: new Blob(['owned parent stdin must not reach job\n']),
      stdout: 'pipe', stderr: 'pipe',
    });
    children.push(checking);
    const completed = Promise.withResolvers<void>();
    const drain = async (stream: ReadableStream<Uint8Array>, diagnostics: boolean) => {
      let text = '';
      for await (const bytes of stream) {
        text += new TextDecoder().decode(bytes);
        if (diagnostics && text.includes('Job contract exited with code 0\n')) completed.resolve();
      }
      return text;
    };
    const errors = drain(checking.stderr, json);
    const output = drain(checking.stdout, !json);
    try {
      await Promise.race([completed.promise, checking.exited.then(async code => {
        throw new Error(`contract runner exited ${code}: ${await errors}`);
      })]);
    } finally {
      if (checking.exitCode === null) checking.kill('SIGTERM');
      await checking.exited;
    }
    const out = await output;
    const err = await errors;
    assert.equal(checking.exitCode, 0, err);
    assert.equal(checking.signalCode, null);
    const diagnostics = ['Started job contract (manual)', 'Job contract exited with code 0'];
    if (json) {
      assert.deepEqual(err.trimEnd().split('\n').sort(),
        [...diagnostics, 'contract-stdout', 'contract-stderr'].sort());
      assert.equal(out, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
    } else {
      assert.equal(err, 'contract-stderr\n');
      assert(out.endsWith('Job run\nStopped: true\n'));
      assert.deepEqual(out.trimEnd().split('\n').sort(),
        [...diagnostics, 'contract-stdout', 'Job run', 'Stopped: true'].sort());
    }
    if (approval) {
      assert.deepEqual(readFileSync(approval), Buffer.from(config));
      assert(!existsSync(join(fileRoot, 'benign-fallback')));
    }
    console.log(JSON.stringify({ t41: 'paired spawn contract', implementation: baseline ? 'bun' : 'blood',
      ...(merged ? { merged: true } : {}), json,
      runner: checking.pid, root: fileRoot, exit: checking.exitCode, out, err,
      argv: ['literal space', '', ';|&<>$(){}[]*?!'], stdinEOF: true,
      overridden: { job: 'contract', event: 'manual', path: '' },
      inherited: 'owned-inherited', streamsEOF: true }));
  }
}
async function mergedSpawnContract() {
  await success(local(['init', '--password-file', passwordFile]));
  const vault = await success(local(['vaults', 'create', '--name', 'merged-contract',
    '--recovery-output', join(scratch, 'unread-recovery')]));
  const running = await startServer();
  const job = join(bin, 'fixture-job');
  copyFileSync(resolve(process.argv[3]!), job);
  chmodSync(job, 0o700);
  for (const baseline of [false, true]) {
    const implementation = baseline ? 'bun' : 'blood';
    const fileClient = join(scratch, `${implementation}-client`);
    const fileRoot = join(scratch, `${implementation}-root with space`);
    mkdirSync(fileClient, { mode: 0o700 });
    mkdirSync(fileRoot, { mode: 0o700 });
    const pending = await enrollServer(fileClient, running.url, password, implementation, 0, { alias: 'home' });
    assert.equal(pending.status, 'pending');
    assert(typeof pending.deviceId === 'string');
    await success(local(['devices', 'approve', '--device-id', pending.deviceId]));
    assert.equal((await enrollServer(fileClient, running.url, undefined, implementation, 0,
      { alias: 'home' })).status, 'approved');
    const registration = server(fileClient, 'home');
    const binding = createConnection(fileClient, fileRoot, registration.serverId, vault.vaultId,
      registration.deviceId, false);
    await spawnContract(job, fileRoot, fileClient, baseline,
      join(fileClient, 'job-approvals', `${binding.connectionId}.yaml`));
  }
  await running.stop();
}
async function ordinaryFixture() {
  await failure(['server', 'devices', 'view'], 'INPUT_REQUIRED');
  await failure(local(['init']), 'INPUT_REQUIRED');
  assert(!existsSync(join(root, 'metadata.sqlite')));
  await success(local(['init', '--password-file', passwordFile]));
  const pepper = readFileSync(join(root, 'pepper.hex'));
  assert(!existsSync(join(root, 'bootstrap.hex')), 'owner initialization must not provision bootstrap authority');
  await failure(local(['init', '--password-file', passwordFile]));
  assert.deepEqual(readFileSync(join(root, 'pepper.hex')), pepper);
  await same(local(['devices', 'view']));
  await same(local(['vaults', 'view']));
  await failure(local(['vaults', 'create', '--name', 'notes', '--yes']), 'INPUT_REQUIRED');
  const output = join(scratch, 'recovery');
  const create = local(['vaults', 'create', '--name', 'notes', '--recovery-output', output]);
  const vault = await success(create);
  recovery = readFileSync(output, 'utf8').trimEnd();
  assert.deepEqual(await success(create), vault);
  assert.deepEqual(await success(create, true), vault, 'TypeScript replays Blood encrypted receipt');
  const receiptPath = join(root, 'owner-creations', `${createHash('sha256').update(output).digest('hex')}.json`);
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
  assert(!JSON.stringify(receipt).includes(recovery));
  const key = await unwrapMasterKey(receipt.request.recoveryWrap, await decodeRecoverySecret(recovery), vault.vaultId);
  const revision = parsePersistedRevisionEnvelope(receipt.request.genesisRevision);
  const manifest = await decryptManifest(new Uint8Array(Buffer.from(receipt.request.frame, 'base64url')), revision, key);
  assert.equal(manifest.entries.length, 1);
  key.fill(0);
  writeFileSync(output, 'wrong recovery\n');
  await failure(create);
  writeFileSync(output, `${recovery}\n`);
  chmodSync(output, 0o644);
  await failure(create);
  chmodSync(output, 0o600);
  const prepared = { ...receipt, phase: 'prepared' };
  writeFileSync(receiptPath, JSON.stringify(prepared));
  assert.deepEqual(await success(create), vault, 'prepared receipt verifies and flushes original delivery');
  const secondOutput = join(scratch, 'second-recovery');
  const secondCreate = local(['vaults', 'create', '--name', 'second', '--recovery-output', secondOutput]);
  const second = await success(secondCreate, true);
  assert.deepEqual(await success(secondCreate), second, 'Blood replays TypeScript receipt');
  await success(local(['vaults', 'rename', '--vault', vault.vaultId, '--name', 'renamed']));
  await same(local(['vaults', 'view']));
  for (const name of ['storage', 'retention-dry-run', 'gc-dry-run', 'diagnostics']) await same(local(['admin', name]));
  await success(local(['admin', 'scan']));
  for (const flags of [['--port', '0'], ['--port', '1.5'], ['--host', '0.0.0.0'], ['--external-origin', 'http://remote.example'],
    ['--trusted-proxy', '127.0.0.1'], ['--external-origin', 'https://sync.example', '--trusted-proxy', 'hostname']]) {
    await failure(local(['run', ...flags]));
  }
  const running = await startServer();
  assert.equal(readFileSync(join(root, 'bootstrap.hex')).length, 64);
  const capabilities = await (await fetch(`${running.url}/v1/capabilities`)).json();
  assert.deepEqual(capabilities.webAdministration, { enabled: true, url: `${running.url}/admin` });
  await same(local(['vaults', 'view']));
  await failure(local(['admin', 'storage']));
  const busyOutput = join(scratch, 'busy-recovery');
  await failure(local(['vaults', 'create', '--name', 'busy', '--recovery-output', busyOutput]));
  assert(!existsSync(busyOutput));
  const pending = await enrollServer(client, running.url, password, 'Fixture device', 0, { alias: 'home' });
  assert.equal(pending.status, 'pending');
  const deviceId = pending.deviceId;
  assert(typeof deviceId === 'string');
  await success(local(['devices', 'approve', '--device-id', deviceId]));
  assert.equal((await enrollServer(client, running.url, undefined, 'Fixture device', 0, { alias: 'home' })).status, 'approved');
  await same(local(['devices', 'view']));
  const deniedClient = join(scratch, 'denied');
  mkdirSync(deniedClient, { mode: 0o700 });
  const denied = await enrollServer(deniedClient, running.url, password, 'Denied fixture', 0);
  const deniedId = denied.deviceId;
  assert(typeof deniedId === 'string');
  await success(local(['devices', 'deny', '--device-id', deniedId]));
  assert.equal((await enrollServer(deniedClient, running.url, undefined, 'Denied fixture', 0)).status, 'denied');
  await failure(local(['devices', 'approve', '--device-id', 'display-name']));
  await failure(local(['vaults', 'delete', '--vault', second.vaultId, '--yes']), 'INPUT_REQUIRED');
  await failure(local(['vaults', 'delete', '--vault', second.vaultId, '--confirm-delete', vault.vaultId]), 'INVALID_INPUT');
  await success(local(['vaults', 'delete', '--vault', second.vaultId, '--confirm-delete', second.vaultId]));
  const files = join(scratch, 'files');
  mkdirSync(files, { mode: 0o700 });
  const info = server(client, 'home');
  const binding = createConnection(client, files, info.serverId, vault.vaultId, info.deviceId, false);
  if (process.argv[3]) {
    const job = join(bin, 'fixture-job');
    copyFileSync(resolve(process.argv[3]), job);
    chmodSync(job, 0o700);
    const config = JSON.stringify({ jobs: {
      dev: [{ name: 'check', command: [job, 'result'] }],
      other: [{ name: 'wrong', command: [job, 'wrong'] }],
    } });
    writeFileSync(join(files, 'nanosync-jobs.yaml'), config);
    const jobArgs = (args: string[]) => ['job', ...args, '--client-dir', client, '--path', files];
    await failure(jobArgs(['run', '--group', 'dev']), 'INPUT_REQUIRED');
    await failure(jobArgs(['approve']), 'INPUT_REQUIRED');
    assert.deepEqual(await success(jobArgs(['approve', '--yes'])), { approved: { dev: ['check'], other: ['wrong'] } });
    assert.equal(readFileSync(join(client, 'job-approvals', `${binding.connectionId}.yaml`), 'utf8'), config);
    await failure(jobArgs(['run', '--group', 'missing']));
    await success(['job', 'trigger', 'check', '--group', 'dev', '--server', 'home', '--vault', vault.vaultId, '--client-dir', client]);
    const args = [...jobArgs(['run', '--group', 'dev']), '--json', '--non-interactive'];
    const child = Bun.spawn([cli, ...args], {
      cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    });
    children.push(child);
    const exitedJob = Promise.withResolvers<void>();
    const diagnostics = (async () => {
      let text = '';
      for await (const bytes of child.stderr) {
        text += new TextDecoder().decode(bytes);
        if (text.includes('Job check exited with code 0\n')) exitedJob.resolve();
      }
      return text;
    })();
    const output = new Response(child.stdout).text();
    await Promise.race([
      exitedJob.promise,
      child.exited.then(async code => {
        throw new Error(`runner exited ${code}: ${await diagnostics}`);
      }),
    ]);
    assert.equal(readFileSync(join(files, 'result'), 'utf8'), 'check:manual:');
    assert(!existsSync(join(files, 'wrong')));
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0, await diagnostics);
    assert.deepEqual(JSON.parse(await output).data, { stopped: true });
    writeFileSync(join(files, 'nanosync-jobs.yaml'), `${config}\n`);
    await failure(jobArgs(['run', '--group', 'dev']));

    const cronConfig = JSON.stringify({ jobs: {
      dev: [{ name: 'clock', command: [job, 'cron-result'], cron: '* * * * * *' }],
      other: [{ name: 'wrong', command: [job, 'wrong'], cron: '* * * * * *' }],
    } });
    writeFileSync(join(files, 'nanosync-jobs.yaml'), cronConfig);
    await success(jobArgs(['approve', '--yes']));
    const scheduled = Bun.spawn([cli, ...args], {
      cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    });
    children.push(scheduled);
    const cronExited = Promise.withResolvers<void>();
    const cronErrors = (async () => {
      let text = '';
      for await (const bytes of scheduled.stderr) {
        text += new TextDecoder().decode(bytes);
        if (text.includes('Job clock exited with code 0\n')) cronExited.resolve();
      }
      return text;
    })();
    const cronOutput = new Response(scheduled.stdout).text();
    await Promise.race([
      cronExited.promise,
      scheduled.exited.then(async code => {
        throw new Error(`scheduled runner exited ${code}: ${await cronErrors}`);
      }),
    ]);
    assert.equal(readFileSync(join(files, 'cron-result'), 'utf8'), 'clock:cron:');
    assert(!existsSync(join(files, 'wrong')));
    scheduled.kill('SIGTERM');
    assert.equal(await scheduled.exited, 0, await cronErrors);
    assert.deepEqual(JSON.parse(await cronOutput).data, { stopped: true });

    const pairedResults = [];
    for (const baseline of [false, true]) {
      const implementation = baseline ? 'bun' : 'blood';
      const fileClient = join(scratch, `${implementation}-file-client`);
      const fileRoot = join(scratch, `${implementation}-file-root${process.argv[4] === '--spawn-contract' ? ' with space' : ''}`);
      mkdirSync(fileClient, { mode: 0o700 });
      mkdirSync(fileRoot, { mode: 0o700 });
      const pending = await enrollServer(fileClient, running.url, password, implementation, 0,
        { alias: 'home' });
      assert.equal(pending.status, 'pending');
      assert(typeof pending.deviceId === 'string');

      await success(local(['devices', 'approve', '--device-id', pending.deviceId]));
      assert.equal((await enrollServer(fileClient, running.url, undefined, implementation, 0,
        { alias: 'home' })).status, 'approved');
      const registration = server(fileClient, 'home');
      createConnection(fileClient, fileRoot, registration.serverId, vault.vaultId,
        registration.deviceId, false);
      const asciiClass = process.argv[4] === '--file-ascii-class';
      const asciiRange = process.argv[4] === '--file-ascii-range';
      const asciiFixture = asciiClass || asciiRange;
      const sourcePath = asciiFixture
        ? `${'a'.repeat(180)}${asciiRange ? 'X' : 'Z'}-source.txt` : 'owned-source.txt';
      const createdPath = asciiFixture ? `${'a'.repeat(180)}Z-created.txt` : 'owned-created.txt';
      const unmatchedPath = asciiFixture
        ? [...Array<string>(15).fill('a'.repeat(230)), `${'a'.repeat(230)}.txt`].join('/')
        : 'unmatched.txt';
      const source = join(fileRoot, sourcePath);
      const created = join(fileRoot, createdPath);
      const unmatched = join(fileRoot, unmatchedPath);
      if (asciiFixture) {
        assert.equal(Buffer.byteLength(unmatchedPath), 3699);
        for (const path of [source, created, unmatched]) {
          assert(Buffer.byteLength(path) < 4096);
          assert(path.split('/').every(component => Buffer.byteLength(component) < 255));
        }
        mkdirSync(join(fileRoot, ...unmatchedPath.split('/').slice(0, -1)), { recursive: true });
      }
      writeFileSync(source, 'before\n');
      writeFileSync(unmatched, 'unmatched before\n');
      const rename = process.argv[4] === '--file-rename';
      const renameOld = join(fileRoot, 'rename-owned-old.txt');
      const renameNew = join(fileRoot, 'rename-owned-new.txt');
      const renameEvents = rename ? ['create', 'delete'] : [];
      const renamePattern = '^rename-owned-(old|new)\\.txt$';
      if (rename) writeFileSync(renameOld, 'owned rename contents\n');
      const symlink = process.argv[4] === '--file-symlink';
      const targetRoot = join(scratch, `${implementation}-owned-target`);
      const target = join(targetRoot, 'owned-target.txt');
      const link = join(fileRoot, 'owned-link');
      if (symlink) {
        mkdirSync(targetRoot, { mode: 0o700 });
        writeFileSync(target, 'owned target before\n');
        symlinkSync(targetRoot, link, 'dir');
      }
      const linkBefore = symlink ? lstatSync(link) : undefined;
      const events = ['update', 'create', 'delete'] as const;
      const pattern = asciiRange ? '[X-Z]' : asciiClass ? '[Z]' : symlink
        ? '^(owned-(source|created)\\.txt|owned-link/owned-target\\.txt)$'
        : '^owned-(source|created)\\.txt$';
      if (asciiFixture) {
        const oracle = new RegExp(pattern);
        assert.equal(oracle.flags, '');
        if (asciiRange) {
          for (const endpoint of ['X', 'Y', 'Z']) assert(oracle.test(endpoint));
          for (const outside of ['W', '[']) assert(!oracle.test(outside));
        }
        for (const path of [sourcePath, createdPath]) assert(oracle.test(path));
        for (const path of [unmatchedPath, 'nanosync-jobs.yaml', '.nanosync', 'file-ready',
          'file-update', 'file-create', 'file-delete', 'wrong']) {
          assert(!oracle.test(path));
          assert(path.split('/').every(component => !oracle.test(component)));
        }
      }
      if (symlink) assert(new RegExp(pattern).test('owned-link/owned-target.txt'));
      const fileConfig = JSON.stringify({ jobs: {
        dev: [
          { name: 'ready', command: [job, 'file-ready'] },
          ...events.map(event => ({ name: `watch-${event}`, command: [job, `file-${event}`],
            file: { pattern, events: [event] } })),
          ...renameEvents.map(event => ({ name: `rename-${event}`, command: [job, `rename-${event}-result`],
            file: { pattern: renamePattern, events: [event] } })),
        ],
        other: [{ name: 'wrong', command: [job, 'wrong'], file: { pattern, events } },
          ...(rename ? [{ name: 'rename-wrong', command: [job, 'rename-wrong-result'],
            file: { pattern: renamePattern, events: renameEvents } }] : [])],
      } });
      writeFileSync(join(fileRoot, 'nanosync-jobs.yaml'), fileConfig);
      const fileArgs = (args: string[]) => [
        'job', ...args, '--client-dir', fileClient, '--path', fileRoot,
      ];
      assert.deepEqual(await success(fileArgs(['approve', '--yes']), baseline), {
        approved: { dev: ['ready', ...events.map(event => `watch-${event}`),
          ...renameEvents.map(event => `rename-${event}`)], other: ['wrong', ...(rename ? ['rename-wrong'] : [])] },
      });
      await success(fileArgs(['trigger', 'ready', '--group', 'dev']), baseline);
      const executable = baseline
        ? [process.execPath, join(repository, 'packages/cli/src/main.ts')]
        : [cli];
      const watching = Bun.spawn([...executable, ...fileArgs(['run', '--group', 'dev']),
        '--json', '--non-interactive'], {
        cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
      });
      children.push(watching);
      const completions = new Map(['ready', ...events.map(event => `watch-${event}`),
        ...renameEvents.map(event => `rename-${event}`)]
        .map(name => [name, Promise.withResolvers<void>()]));
      const fileErrors = (async () => {
        let text = '';
        for await (const bytes of watching.stderr) {
          text += new TextDecoder().decode(bytes);
          for (const [name, completion] of completions) {
            if (text.includes(`Job ${name} exited with code 0\n`)) completion.resolve();
          }
        }
        return text;
      })();
      const fileOutput = new Response(watching.stdout).text();
      const unexpectedExit = watching.exited.then(async code => {
        throw new Error(`${implementation} file runner exited ${code}: ${await fileErrors}`);
      });
      await Promise.race([completions.get('ready')!.promise, unexpectedExit]);
      assert.equal(readFileSync(join(fileRoot, 'file-ready'), 'utf8'), 'ready:manual:');
      for (const event of events) assert(!existsSync(join(fileRoot, `file-${event}`)));
      assert.equal(readFileSync(unmatched, 'utf8'), 'unmatched before\n');
      writeFileSync(unmatched, 'unmatched after: one size-changing update\n');
      // Ready follows the initial snapshot; later create/delete completions gate subsequent scans.
      if (symlink) writeFileSync(target, 'owned target after: one size-changing update\n');
      const observed = [];
      for (const event of events) {
        // Create follows update's completed snapshot; delete then proves another full scan.
        // Both must see the earlier unmatched mutation and the now-unchanged matching source.
        if (event === 'update') writeFileSync(source, 'after: owned matching file changed\n');
        else if (event === 'create') writeFileSync(created, 'new owned file\n');
        else rmSync(created);
        await Promise.race([completions.get(`watch-${event}`)!.promise, unexpectedExit]);
        const result = readFileSync(join(fileRoot, `file-${event}`), 'utf8');
        const path = event === 'update' ? sourcePath : createdPath;
        assert.equal(result, `watch-${event}:${event}:${path}`);
        observed.push(result);
        assert(!existsSync(join(fileRoot, 'wrong')));
      }
      const renameObserved: string[] = [];
      if (rename) {
        assert.equal(readFileSync(renameOld, 'utf8'), 'owned rename contents\n');
        assert(!existsSync(renameNew));
        for (const event of renameEvents) assert(!existsSync(join(fileRoot, `rename-${event}-result`)));
        assert(!existsSync(join(fileRoot, 'rename-wrong-result')));
        // One mutation after all ordinary gates; no claim that traversal is atomic.
        renameSync(renameOld, renameNew);
        await Promise.race([
          Promise.all(renameEvents.map(event => completions.get(`rename-${event}`)!.promise)),
          unexpectedExit,
        ]);
        for (const event of renameEvents) {
          const path = event === 'create' ? 'rename-owned-new.txt' : 'rename-owned-old.txt';
          const result = readFileSync(join(fileRoot, `rename-${event}-result`), 'utf8');
          assert.equal(result, `rename-${event}:${event}:${path}`);
          renameObserved.push(result);
        }
        assert(!existsSync(renameOld));
        assert.equal(readFileSync(renameNew, 'utf8'), 'owned rename contents\n');
        assert(!existsSync(join(fileRoot, 'rename-wrong-result')));
      }
      watching.kill('SIGTERM');
      const exit = await watching.exited;
      const output = await fileOutput;
      const diagnostics = await fileErrors;
      assert(!existsSync(join(fileRoot, 'wrong')));
      const expectedDiagnostics = [
        'Started job ready (manual)', 'Job ready exited with code 0',
        ...events.flatMap(event => [
          `Started job watch-${event} (${event})`, `Job watch-${event} exited with code 0`,
        ]),
        ...renameEvents.flatMap(event => [
          `Started job rename-${event} (${event})`, `Job rename-${event} exited with code 0`,
        ]),
      ];
      if (rename) {
        const starts = diagnostics.split('\n').filter(line => line.startsWith('Started job rename-'));
        assert.deepEqual(starts, ['Started job rename-create (create)', 'Started job rename-delete (delete)']);
        assert(!existsSync(renameOld));
        assert.equal(readFileSync(renameNew, 'utf8'), 'owned rename contents\n');
        assert(!existsSync(join(fileRoot, 'rename-wrong-result')));
        console.log(JSON.stringify({ t41: 'paired file rename', implementation, group: 'dev',
          observed: renameObserved, starts, otherGroupAbsent: true,
          scope: 'observed Started order only; scan placement and captured pair not certified' }));
      }
      assert.deepEqual(diagnostics.trimEnd().split('\n').sort(), expectedDiagnostics.sort());
      if (symlink) {
        const linkAfter = lstatSync(link);
        assert(linkBefore!.isSymbolicLink() && linkAfter.isSymbolicLink());
        assert.equal(linkAfter.ino, linkBefore!.ino);
        assert.equal(linkAfter.dev, linkBefore!.dev);
        assert.equal(readlinkSync(link), targetRoot);
        assert.equal(readFileSync(target, 'utf8'), 'owned target after: one size-changing update\n');
        assert(!diagnostics.includes('owned-link'));
        console.log(JSON.stringify({ t41: 'paired stable directory symlink', implementation,
          linkedPath: 'owned-link/owned-target.txt', patternMatchesLinkedPath: true,
          targetMutations: 1, stableLink: true, laterScanGates: ['create', 'delete'],
          observed, diagnosticLines: expectedDiagnostics.length, linkedStarts: 0,
          scope: 'stable owned sibling target only; no replacement or traversal-atomicity claim' }));
      }
      assert.equal(readFileSync(source, 'utf8'), 'after: owned matching file changed\n');
      assert.equal(readFileSync(unmatched, 'utf8'), 'unmatched after: one size-changing update\n');
      assert(!existsSync(created));
      for (const [index, event] of events.entries()) {
        assert.equal(readFileSync(join(fileRoot, `file-${event}`), 'utf8'), observed[index]);
      }
      const stopped = { exit, out: output.trim(), diagnosticTail: diagnostics.trim().split('\n').at(-1) };
      console.log(JSON.stringify({ t41: 'paired file triggers', implementation, runner: watching.pid,
        group: 'dev', observed, diagnosticLines: expectedDiagnostics.length,
        ...(asciiFixture ? { variant: asciiRange ? 'bare ASCII range' : 'bare ASCII class', pattern, flags: '',
          unmatchedBytes: Buffer.byteLength(unmatchedPath),
          absoluteUnmatchedBytes: Buffer.byteLength(unmatched),
          maxComponentBytes: Math.max(...unmatchedPath.split('/').map(component => Buffer.byteLength(component))),
          matchingBasenameBytes: Buffer.byteLength(sourcePath) } : {}),
        unmatched: { path: unmatchedPath, mutations: 1, starts: 0 },
        unchanged: { path: sourcePath, laterScanGates: ['create', 'delete'], repeatStarts: 0 },
        otherGroupAbsent: true, stopped }));
      pairedResults.push([...observed, ...renameObserved]);
      assert.equal(exit, 0, diagnostics);
      assert.deepEqual(JSON.parse(output), { ok: true, code: 'OK', data: { stopped: true } });

      if (process.argv[4] === '--missing-executable') {
        const missing = join(fileRoot, 'owned-absent-executable');
        const result = join(fileRoot, 'after-missing-result');
        assert.throws(() => lstatSync(missing), { code: 'ENOENT' });
        assert(!existsSync(result));
        writeFileSync(join(fileRoot, 'nanosync-jobs.yaml'), JSON.stringify({ jobs: {
          dev: [{ name: 'missing', command: [missing, 'owned-normal-argument'] },
            { name: 'after-missing', command: [job, 'after-missing-result'] }],
        } }));
        assert.deepEqual(await success(fileArgs(['approve', '--yes']), baseline), {
          approved: { dev: ['missing', 'after-missing'] },
        });
        for (const name of ['missing', 'after-missing']) {
          await success(fileArgs(['trigger', name, '--group', 'dev']), baseline);
        }
        const checking = Bun.spawn([...executable, ...fileArgs(['run', '--group', 'dev']),
          '--json', '--non-interactive'], {
          cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
        });
        children.push(checking);
        const completed = Promise.withResolvers<void>();
        const errors = (async () => {
          let text = '';
          for await (const bytes of checking.stderr) {
            text += new TextDecoder().decode(bytes);
            if (text.includes('Job after-missing exited with code 0\n')) completed.resolve();
          }
          return text;
        })();
        const output = new Response(checking.stdout).text();
        let gate: string;
        let sigterm = false;
        try {
          gate = await Promise.race([
            completed.promise.then(() => 'after-missing-completed'),
            checking.exited.then(() => 'runner-exited'),
          ]);
          if (gate === 'after-missing-completed') {
            assert.equal(readFileSync(result, 'utf8'), 'after-missing:manual:');
            assert.equal(checking.exitCode, null);
            sigterm = true;
            checking.kill('SIGTERM');
          }
          await checking.exited;
        } finally {
          if (checking.exitCode === null) checking.kill('SIGKILL');
          await checking.exited;
        }
        const out = await output;
        const err = await errors;
        assert.throws(() => lstatSync(missing), { code: 'ENOENT' });
        assert.equal(gate, 'after-missing-completed');
        assert(sigterm);
        assert.equal(checking.exitCode, 0);
        assert.equal(checking.signalCode, null);
        assert.equal(out, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
        const expected = baseline ? [
          'Started job missing (manual)',
          `Job missing failed to start: ENOENT: no such file or directory, posix_spawn '${missing}'`,
          'Job missing exited with code -2',
        ] : ['Job missing failed to start (errno 2)'];
        expected.push('Started job after-missing (manual)', 'Job after-missing exited with code 0');
        assert.deepEqual(err.trimEnd().split('\n').sort(), expected.sort());
        assert.equal(readFileSync(result, 'utf8'), 'after-missing:manual:');
        console.log(JSON.stringify({ t41: 'paired missing executable', implementation,
          argv: [missing, 'owned-normal-argument'], gate, sigterm,
          exit: checking.exitCode, signal: checking.signalCode, out, err,
          secondResult: existsSync(result) ? readFileSync(result, 'utf8') : null,
          executableAbsent: true, streamsEOF: true }));
      }

      if (process.argv[4] === '--spawn-contract') {
        await spawnContract(job, fileRoot, fileClient, baseline);
      }

      // Opt-in: requires Linux /proc and an external child-subreaper for orphan reaping.
      if (process.argv[4] === '--overlap-probe') {
        assert.equal(process.platform, 'linux');
        const overlapConfig = JSON.stringify({ jobs: {
          dev: [{ name: 'overlap', command: [job, '--hold-group'] }],
          other: [{ name: 'wrong', command: [job, 'wrong'] }],
        } });
        writeFileSync(join(fileRoot, 'nanosync-jobs.yaml'), overlapConfig);
        await success(fileArgs(['approve', '--yes']), baseline);
        await success(fileArgs(['trigger', 'overlap', '--group', 'dev']), baseline);
        const overlapping = Bun.spawn([...executable, ...fileArgs(['run', '--group', 'dev']),
          '--json', '--non-interactive'], {
          cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
        });
        children.push(overlapping);
        const readiness = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
        const overlapErrors = (async () => {
          let text = '';
          for await (const bytes of overlapping.stderr) {
            text += new TextDecoder().decode(bytes);
            const lines = text.split('\n');
            const readyCount = lines.filter(line => line === 'fixture-ready').length;
            const startCount = lines.filter(line => line === 'Started job overlap (manual)').length;
            for (const [index, ready] of readiness.entries()) {
              if (readyCount > index && startCount > index) ready.resolve();
            }
          }
          return text;
        })();
        const overlapOutput = new Response(overlapping.stdout).text();
        const prematureEnd = overlapErrors.then(text => {
          throw new Error(`${implementation} overlap stream ended before readiness: ${text}`);
        });
        const directChildren = (pid: number) => readFileSync(
          `/proc/${pid}/task/${pid}/children`, 'utf8',
        ).trim().split(/\s+/).filter(Boolean).map(Number);
        const liveMember = (pid: number, parent: number, group: number) => {
          const fields = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1]!.split(' ');
          assert(!['Z', 'X'].includes(fields[0]!));
          assert.equal(Number(fields[1]), parent, 'actual parent task');
          assert.equal(Number(fields[2]), group, 'owned process group');
          return { pid, parent, group, startTicks: fields[19]! };
        };
        const liveGroup = (leader: number) => {
          const descendants = directChildren(leader);
          assert.equal(descendants.length, 1);
          return [liveMember(leader, overlapping.pid, leader),
            liveMember(descendants[0]!, leader, leader)];
        };
        try {
          await Promise.race([readiness[0]!.promise, prematureEnd]);
          const firstLeaders = directChildren(overlapping.pid);
          assert.equal(firstLeaders.length, 1);
          const first = liveGroup(firstLeaders[0]!);
          // Queue the second request only after the first real child/descendant readiness event.
          await success(fileArgs(['trigger', 'overlap', '--group', 'dev']), baseline);
          await Promise.race([readiness[1]!.promise, prematureEnd]);
          const leaders = directChildren(overlapping.pid);
          assert.equal(leaders.length, 2);
          assert(leaders.includes(firstLeaders[0]!));
          const secondLeader = leaders.find(pid => pid !== firstLeaders[0])!;
          assert.deepEqual(liveGroup(firstLeaders[0]!), first, 'first group still live, same identities');
          const second = liveGroup(secondLeader);
          const owned = [...first, ...second];
          assert.equal(new Set(owned.map(member => member.pid)).size, 4);
          assert.equal(overlapping.exitCode, null);
          overlapping.kill('SIGTERM');
          const result = { exit: await overlapping.exited,
            out: await overlapOutput, err: await overlapErrors };
          assert.equal(result.exit, 0, result.err);
          assert.equal(result.out, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
          const diagnostics = result.err.trimEnd().split('\n');
          const expected = ['Started job overlap (manual)', 'fixture-ready',
            'Job overlap exited with code null'];
          assert.deepEqual([...diagnostics].sort(), [...expected, ...expected].sort());
          for (const leader of leaders) assert(!existsSync(`/proc/${leader}`), 'leader reaped');
          for (const member of [first[1]!, second[1]!]) {
            if (!existsSync(`/proc/${member.pid}/stat`)) continue;
            const fields = readFileSync(`/proc/${member.pid}/stat`, 'utf8').split(') ')[1]!.split(' ');
            assert.equal(fields[19], member.startTicks);
            assert.equal(fields[0], 'Z', 'dead descendant pending external subreaper waitpid');
          }
          assert(!existsSync(join(fileRoot, 'wrong')));
          console.log(JSON.stringify({ t41: 'paired same-job manual overlap', implementation,
            runner: overlapping.pid, owned, barriers: ['first-group-ready',
              'second-trigger-queued', 'both-groups-live-before-SIGTERM'], result,
            diagnostics, streamsEOF: true, otherGroupAbsent: true }));
        } finally {
          if (overlapping.exitCode === null) overlapping.kill('SIGTERM');
          await overlapping.exited;
          await Promise.all([overlapErrors, overlapOutput]);
        }
      }

      // Opt-in: the real app deadline may outrun descendant readiness under scheduler load.
      if (process.argv[4] === '--timeout-probe') {
        assert.equal(process.platform, 'linux');
        const timeoutMs = 2000;
        const timeoutConfig = JSON.stringify({ jobs: {
          dev: [{ name: 'deadline', command: [job, '--hold-group'], timeoutMs }],
          other: [{ name: 'wrong', command: [job, 'wrong'] }],
        } });
        writeFileSync(join(fileRoot, 'nanosync-jobs.yaml'), timeoutConfig);
        await success(fileArgs(['approve', '--yes']), baseline);
        await success(fileArgs(['trigger', 'deadline', '--group', 'dev']), baseline);
        const timing = Bun.spawn([...executable, ...fileArgs(['run', '--group', 'dev']),
          '--json', '--non-interactive'], {
          cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
        });
        children.push(timing);
        const completed = Promise.withResolvers<void>();
        let owned: number[] = [];
        const timeoutLine = `Job deadline timed out after ${timeoutMs}ms\n`;
        const exitLine = 'Job deadline exited with code null\n';
        const deadlineErrors = (async () => {
          let text = '';
          for await (const bytes of timing.stderr) {
            text += new TextDecoder().decode(bytes);
            if (!owned.length && text.includes('fixture-ready\n')) {
              if (text.includes(timeoutLine) || text.includes(exitLine)) {
                throw new Error(`${implementation}: INCONCLUSIVE: readiness not observed before timeout`);
              }
              try {
                const leaders = readFileSync(`/proc/${timing.pid}/task/${timing.pid}/children`, 'utf8')
                  .trim().split(/\s+/).filter(Boolean).map(Number);
                assert.equal(leaders.length, 1);
                const leader = leaders[0]!;
                const descendants = readFileSync(`/proc/${leader}/task/${leader}/children`, 'utf8')
                  .trim().split(/\s+/).filter(Boolean).map(Number);
                assert.equal(descendants.length, 1);
                owned = [leader, descendants[0]!];
                for (const pid of owned) {
                  const fields = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1]!.split(' ');
                  assert(!['Z', 'X'].includes(fields[0]!));
                  assert.equal(Number(fields[2]), leader, 'owned process group');
                }
              } catch (error) {
                throw new Error(`${implementation}: INCONCLUSIVE: live descendant readiness unavailable`,
                  { cause: error });
              }
            }
            if (text.includes(exitLine)) completed.resolve();
          }
          return text;
        })();
        const deadlineOutput = new Response(timing.stdout).text();
        try {
          await Promise.race([
            completed.promise,
            deadlineErrors.then(text => { throw new Error(`deadline stream ended: ${text}`); }),
            timing.exited.then(code => { throw new Error(`deadline runner exited early: ${code}`); }),
          ]);
          assert.equal(owned.length, 2, `${implementation}: INCONCLUSIVE: no observed descendant readiness`);
          assert(!existsSync(`/proc/${owned[0]}`), 'leader reaped before exit diagnostic');
          if (existsSync(`/proc/${owned[1]}/stat`)) {
            const state = readFileSync(`/proc/${owned[1]}/stat`, 'utf8').split(') ')[1]!.split(' ')[0];
            assert.equal(state, 'Z', 'descendant killed; external subreaper must reap the orphan');
          }
          timing.kill('SIGTERM');
          const result = { exit: await timing.exited, out: await deadlineOutput, err: await deadlineErrors };
          const expectedDiagnostics = [
            'Started job deadline (manual)', 'fixture-ready', timeoutLine.trim(), exitLine.trim(),
          ];
          const diagnostics = result.err.trimEnd().split('\n');
          console.log(JSON.stringify({ t41: 'paired configured timeout', implementation,
            runner: timing.pid, owned, timeoutMs, result, diagnostics, streamsEOF: true,
            otherGroupAbsent: !existsSync(join(fileRoot, 'wrong')) }));
          assert.equal(result.exit, 0, result.err);
          assert.equal(result.out, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
          // Start/ready writers race; retain their observed order, assert the exact line multiset.
          assert.deepEqual([...diagnostics].sort(), [...expectedDiagnostics].sort());
          assert(diagnostics.indexOf(timeoutLine.trim()) < diagnostics.indexOf(exitLine.trim()));
          assert(!existsSync(join(fileRoot, 'wrong')));
        } finally {
          if (timing.exitCode === null) timing.kill('SIGTERM');
          await timing.exited;
        }
      }
    }
    assert.deepEqual(pairedResults[0], pairedResults[1]);

    // Opt-in one-off observation, not a CI timing gate: Curl retains its real 5000ms timeout.
    if (['--held-heartbeat-probe', '--held-admission-probe', '--held-poll-probe'].includes(process.argv[4]!)) {
      const poll = process.argv[4] === '--held-poll-probe';
      const admission = process.argv[4] !== '--held-heartbeat-probe';
      const candidate = 'fresh-approval-candidate';
      const candidateResult = join(files, 'fresh-approval-result');
      const sentinel = 'fresh-poll-sentinel';
      const sentinelResult = join(files, 'fresh-poll-result');
      assert(!existsSync(candidateResult));
      if (poll) assert(!existsSync(sentinelResult));
      const pipe = join(scratch, 'heartbeat-release.pipe');
      const probeConfig = JSON.stringify({ jobs: {
        dev: admission
          ? [{ name: candidate, command: [job, 'fresh-approval-result'] },
            ...(poll ? [{ name: sentinel, command: [job, 'fresh-poll-result'] }] : [])]
          : [{ name: 'pipe', command: [job, '--hold-pipe', pipe] }],
      } });
      writeFileSync(join(files, 'nanosync-jobs.yaml'), probeConfig);
      await success(jobArgs(['approve', '--yes']));
      if (!admission) await success(jobArgs(['trigger', 'pipe', '--group', 'dev']));
      const ready = Promise.withResolvers<void>();
      const held = Promise.withResolvers<void>();
      const reaped = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();

      const sequence: string[] = [];
      const barriers: string[] = [];
      let heartbeats = 0;
      let fresh = false;
      let freshPolls = 0;
      let responseHeld = false;
      let started = false;
      let observedReap = false;
      const forwarding = Bun.serve({ hostname: '127.0.0.1', port: 0, idleTimeout: 0,
        async fetch(request) {
          const path = new URL(request.url).pathname;
          assert.match(path, /^\/v1\/jobs\/(trigger|claim|heartbeat|poll|release)$/);
          if (!admission) assert.notEqual(path, '/v1/jobs/trigger');
          sequence.push(path.slice('/v1/jobs/'.length));
          const response = await fetch(`${running.url}${path}`, {
            method: request.method, headers: request.headers, body: await request.arrayBuffer(),
            redirect: 'error',
          });
          assert.equal(response.status, 200);
          const body = await response.arrayBuffer();
          if (path === '/v1/jobs/poll' && admission) {
            const polled = JSON.parse(new TextDecoder().decode(body));
            const expected = fresh ? (freshPolls++ === 0 ? [sentinel] : []) : [candidate];
            assert.deepEqual(polled.triggers.map((trigger: { name: string }) => trigger.name), expected);
          }
          const holdHeartbeat = path === '/v1/jobs/heartbeat'
            && ++heartbeats === (admission ? 2 : 3);
          if ((poll && !fresh && path === '/v1/jobs/poll') || (!poll && holdHeartbeat)) {
            // No cron/file sources: poll holds before admission; HB 2 holds after its first approval.
            if (poll) {
              assert.deepEqual(sequence, ['trigger', 'claim', 'heartbeat', 'poll']);
              assert(!started && !existsSync(candidateResult));
            } else if (admission) {
              assert.deepEqual(sequence, ['trigger', 'claim', 'heartbeat', 'poll', 'heartbeat']);
              assert(!started && !existsSync(candidateResult));
            } else {
              assert.deepEqual(sequence, ['claim', 'heartbeat', 'poll', 'heartbeat', 'heartbeat']);
              await ready.promise;
              assert(started && !observedReap);
            }
            responseHeld = true;
            barriers.push(poll ? 'poll-200-candidate-buffered'
              : admission ? 'admission-200-buffered' : 'response-held-after-child-ready');
            held.resolve();
            await release.promise;
            barriers.push('response-released');
            responseHeld = false;
          }
          return new Response(body, { status: response.status, headers: response.headers });
        },
      });
      const registrationPath = join(client, 'servers', `${info.serverId}.json`);
      const registration = readFileSync(registrationPath);
      try {
        writeFileSync(registrationPath, JSON.stringify({ ...info,
          baseUrl: `http://127.0.0.1:${forwarding.port}`,
        }), { mode: 0o600 });
        if (admission) {
          assert.equal(readFileSync(join(files, 'nanosync-jobs.yaml'), 'utf8'), probeConfig);
          assert.equal(readFileSync(join(client, 'job-approvals', `${binding.connectionId}.yaml`), 'utf8'), probeConfig);
          await success(jobArgs(['trigger', candidate, '--group', 'dev']));
          assert.deepEqual(sequence, ['trigger']);
        }
        const probing = Bun.spawn([cli, ...args], {
          cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
        });
        children.push(probing);
        const probeErrors = (async () => {
          let text = '';
          for await (const bytes of probing.stderr) {
            text += new TextDecoder().decode(bytes);
            started = text.includes(`Started job ${admission ? candidate : 'pipe'} (manual)\n`);
            if (started && text.includes('fixture-pipe-ready\n')) ready.resolve();
            if (!observedReap && text.includes('Job pipe exited with code 0\n')) {
              assert(responseHeld, 'actual owner must reap before fixture HTTP response release');
              observedReap = true;
              barriers.push('owner-reap-diagnostic');
              reaped.resolve();
            }
          }
          return text;
        })();
        const probeOutput = new Response(probing.stdout).text();
        try {
          const unexpectedExit = probing.exited.then(async code => {
            throw new Error(`held-response runner exited ${code}: ${await probeErrors}`);
          });
          await Promise.race([held.promise, unexpectedExit]);
          if (admission) {
            assert(responseHeld);
            writeFileSync(join(files, 'nanosync-jobs.yaml'), `${probeConfig}\n`);
            assert.equal(readFileSync(join(files, 'nanosync-jobs.yaml'), 'utf8'), `${probeConfig}\n`);
            assert.equal(readFileSync(join(client, 'job-approvals', `${binding.connectionId}.yaml`), 'utf8'), probeConfig);
            barriers.push('approval-bytes-mutated');
            release.resolve();
            assert.equal(await probing.exited, 2);
            const diagnostics = await probeErrors;
            assert.equal(await probeOutput, '');
            assert.equal(JSON.parse(diagnostics.trim().split('\n').at(-1)!).code, 'OPERATION_FAILED');
            assert(diagnostics.includes('Job configuration changed'));
            assert(!diagnostics.includes('Started job '));
            assert(!existsSync(candidateResult));
            assert.deepEqual(sequence, poll
              ? ['trigger', 'claim', 'heartbeat', 'poll', 'release']
              : ['trigger', 'claim', 'heartbeat', 'poll', 'heartbeat', 'release']);
            assert.equal(heartbeats, poll ? 1 : 2);
            assert.deepEqual(barriers, [poll ? 'poll-200-candidate-buffered' : 'admission-200-buffered',
              'approval-bytes-mutated', 'response-released']);
            assert(!existsSync(`/proc/${probing.pid}`), 'owner reaped before probe completion');
            console.log(JSON.stringify({ t41: poll ? 'held destructive poll fresh approval'
              : 'held admission fresh approval', runner: probing.pid,
              sequence, barriers, candidateAbsent: true, exit: 2, code: 'OPERATION_FAILED',
              diagnostic: 'Job configuration changed', stdoutEmpty: true, streamsEOF: true }));
            if (poll) {
              // Restore only after the consumed batch's owner has exited, released and drained both streams.
              fresh = true;
              sequence.length = 0;
              writeFileSync(join(files, 'nanosync-jobs.yaml'), probeConfig);
              assert.equal(readFileSync(join(files, 'nanosync-jobs.yaml'), 'utf8'), probeConfig);
              assert.equal(readFileSync(join(client, 'job-approvals', `${binding.connectionId}.yaml`), 'utf8'), probeConfig);
              await success(jobArgs(['trigger', sentinel, '--group', 'dev']));
              const scanning = Bun.spawn([cli, ...args], {
                cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
              });
              children.push(scanning);
              const completed = Promise.withResolvers<void>();
              const scanErrors = (async () => {
                let text = '';
                for await (const bytes of scanning.stderr) {
                  text += new TextDecoder().decode(bytes);
                  if (text.includes(`Job ${sentinel} exited with code 0\n`)) completed.resolve();
                }
                return text;
              })();
              const scanOutput = new Response(scanning.stdout).text();
              try {
                await Promise.race([completed.promise, scanErrors.then(text => {
                  throw new Error(`fresh poll runner stream ended before completion: ${text}`);
                })]);
                assert(freshPolls >= 1, 'real successful sentinel poll observed');
                scanning.kill('SIGTERM');
                assert.equal(await scanning.exited, 0, await scanErrors);
                assert.equal(await scanOutput, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
                const diagnostics = (await scanErrors).trimEnd().split('\n');
                assert.deepEqual([...diagnostics].sort(), [
                  `Started job ${sentinel} (manual)`, `Job ${sentinel} exited with code 0`,
                ].sort());
                assert.equal(readFileSync(sentinelResult, 'utf8'), `${sentinel}:manual:`);
                assert(!existsSync(candidateResult));
                assert.equal(sequence.at(-1), 'release');
                assert(!existsSync(`/proc/${scanning.pid}`));
                console.log(JSON.stringify({ t41: 'fresh poll sentinel without consumed candidate',
                  runner: scanning.pid, sequence, successfulPolls: freshPolls,
                  firstPollNames: [sentinel], candidateAbsent: true, diagnostics,
                  exit: 0, stopped: true, streamsEOF: true }));
              } finally {
                if (scanning.exitCode === null) scanning.kill('SIGTERM');
                await scanning.exited;
                await Promise.all([scanErrors, scanOutput]);
              }
            }
          } else {
            const descriptor = openSync(pipe,
              constants.O_WRONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
            try {
              assert(fstatSync(descriptor).isFIFO());
              assert.equal(writeSync(descriptor, 'x'), 1);
              barriers.push('pipe-released');
            } finally { closeSync(descriptor); }
            await Promise.race([reaped.promise, unexpectedExit]);
            assert(responseHeld && observedReap);
            assert.deepEqual(sequence, ['claim', 'heartbeat', 'poll', 'heartbeat', 'heartbeat']);
            release.resolve();

            probing.kill('SIGTERM');
            assert.equal(await probing.exited, 0, await probeErrors);
            assert.deepEqual(JSON.parse(await probeOutput).data, { stopped: true });
            const diagnostics = await probeErrors;
            assert.equal(diagnostics.split('Job pipe exited with code 0\n').length - 1, 1);
            assert.equal(sequence.at(-1), 'release');
            assert.equal(heartbeats, 3);
            assert.deepEqual(barriers, ['response-held-after-child-ready', 'pipe-released',
              'owner-reap-diagnostic', 'response-released']);
            console.log(JSON.stringify({ t41: 'held periodic Curl heartbeat', runner: probing.pid,
              sequence, barriers, stopped: true }));
          }
        } finally {
          release.resolve();
          if (probing.exitCode === null) probing.kill('SIGTERM');
          await probing.exited;
          await Promise.all([probeErrors, probeOutput]);
        }
      } finally {
        release.resolve();
        await forwarding.stop(true);
        writeFileSync(registrationPath, registration);
      }
    }

    const holdConfig = JSON.stringify({ jobs: {
      dev: [{ name: 'hold', command: [job, '--hold-group'] }],
    } });
    writeFileSync(join(files, 'nanosync-jobs.yaml'), holdConfig);
    await success(jobArgs(['approve', '--yes']));
    await success(jobArgs(['trigger', 'hold', '--group', 'dev']));
    const holding = Bun.spawn([cli, ...args], {
      cwd: scratch, env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    });
    children.push(holding);
    const groupReady = Promise.withResolvers<void>();
    const holdErrors = (async () => {
      let text = '';
      for await (const bytes of holding.stderr) {
        text += new TextDecoder().decode(bytes);
        if (text.includes('fixture-ready\n')) groupReady.resolve();
      }
      return text;
    })();
    const holdOutput = new Response(holding.stdout).text();
    await Promise.race([
      groupReady.promise,
      holding.exited.then(async code => {
        throw new Error(`holding runner exited ${code}: ${await holdErrors}`);
      }),
    ]);
    writeFileSync(join(files, 'nanosync-jobs.yaml'), `${holdConfig}\n`);
    assert.equal(await holding.exited, 2);
    const stopped = await holdErrors;
    assert.equal(JSON.parse(stopped.trim().split('\n').at(-1)!).code, 'OPERATION_FAILED');
    assert(stopped.includes('Job configuration changed'));
    assert.equal(await holdOutput, '');
    // EOF above also requires the holding grandchild's inherited diagnostic pipe to close.

  }
  await failure(local(['devices', 'revoke', '--device-id', deviceId]), 'INPUT_REQUIRED');
  await success(local(['devices', 'revoke', '--device-id', deviceId, '--yes']));
  await running.stop();

  const external = 'https://sync.example';
  const proxy = await startServer(external, '127.0.0.1');
  const proxiedLogin = await fetch(`${proxy.url}/admin/api/session`, {
    method: 'POST',
    headers: { origin: external, host: 'untrusted-forwarded.example',
      'content-type': 'application/json', 'x-nanosync-csrf': 'fixture' },
    body: JSON.stringify({ password }),
  });
  assert.equal(proxiedLogin.status, 200, await proxiedLogin.clone().text());
  assert.match(proxiedLogin.headers.get('set-cookie')!, /; Secure/);
  const advertised = await (await fetch(`${proxy.url}/v1/capabilities`)).json();
  assert.equal(advertised.webAdministration.url, `${external}/admin`);
  await proxy.stop();

  const untrusted = await startServer(external, '192.0.2.1');
  const spoof = await fetch(`${untrusted.url}/admin/api/session`, {
    headers: { origin: external, 'x-forwarded-host': 'sync.example', 'x-forwarded-proto': 'https' },
  });
  assert.equal(spoof.status, 403, 'forwarding headers cannot create exact-peer trust');
  await untrusted.stop();

  const older = join(scratch, 'v4');
  mkdirSync(older, { mode: 0o700 });
  mkdirSync(join(older, 'objects'), { mode: 0o700 });
  writeFileSync(join(older, 'pepper.hex'), pepper, { mode: 0o600 });
  const oldDatabase = __unsafeOpenWithMigrationsForTests(
    join(older, 'metadata.sqlite'), METADATA_MIGRATIONS.slice(0, 4),
  );
  const oldLedger = oldDatabase.all('SELECT * FROM metadata_migrations ORDER BY version');
  oldDatabase.close();
  const upgraded = await startServer(undefined, undefined, older);
  assert.equal((await fetch(`${upgraded.url}/v1/health`)).status, 200);
  await upgraded.stop();
  const upgradedDatabase = new ServerMetadataDatabase(join(older, 'metadata.sqlite'));
  try {
    assert.deepEqual(upgradedDatabase.all(
      'SELECT * FROM metadata_migrations WHERE version<=4 ORDER BY version',
    ), oldLedger);
  } finally { upgradedDatabase.close(); }
  assert.deepEqual(readFileSync(join(older, 'pepper.hex')), pepper);
  await failure(['desktop', '--client-dir', client], 'DESKTOP_NOT_INSTALLED');
  if (process.argv[3]) {
    const received = Promise.withResolvers<string>();
    let text = '';
    const socket = join(scratch, 'launcher.sock');
    const listener = Bun.listen({ unix: socket, socket: {
      data(connection, bytes) {
        text += bytes.toString();
        if (text.split('\n').length === 4) { received.resolve(text); connection.end(); }
      },
    } });
    try {
      const companion = join(scratch, 'lib/nanosync-desktop/nanosync-desktop');
      mkdirSync(join(scratch, 'lib/nanosync-desktop'), { recursive: true });
      copyFileSync(resolve(process.argv[3]), companion);
      chmodSync(companion, 0o600);
      await failure(['desktop', '--client-dir', client], 'DESKTOP_NOT_INSTALLED');
      chmodSync(companion, 0o700);
      env.NANOSYNC_TEST_LAUNCH_SOCKET = socket;
      env.NANOSYNC_CLI_PATH = '/wrong/cli';
      env.NANOSYNC_CLIENT_DIRECTORY = '/wrong/directory';
      assert.deepEqual(await success(['desktop', '--client-dir', client]), { launched: true });
      assert.equal(await received.promise, `${cli}\n${client}\n${client}\n`);
    } finally { listener.stop(true); }
  }
  console.log('CLI server: helper-free init/run/admin; encrypted receipt interoperability; '
    + 'live owner decisions; guarded deletion; locally approved group argv jobs; clean stop');
}
try {
  if (process.argv[4] === '--state-handoff') await stateHandoff();
  else if (process.argv[4] === '--lease-replacement') await leaseReplacement();
  else if (process.argv[4] === '--merged-spawn-contract') await mergedSpawnContract();
  else await ordinaryFixture();
} finally {
  for (const child of children) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
  }
  rmSync(scratch, { recursive: true, force: true });
  assert(!existsSync(scratch));
}
