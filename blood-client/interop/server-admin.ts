import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, expect, type Browser } from '@playwright/test';
import { adminAssets } from '../../packages/admin-ui/generated/assets.ts';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { login } from '../../packages/cli/src/client.ts';
import { jobRequest, parseJobs, runJobs } from '../../packages/cli/src/jobs.ts';
import { MaintenanceRepository, ServerMetadataDatabase } from '../../packages/server-metadata/src/index.ts';
import { encryptChunk, encryptRandomized } from '../../packages/sync-core/src/index.ts';
import { LocalFilesystem } from '../../packages/server-object-storage/src/index.ts';
import { ServerMaintenance } from '../../packages/server-core/src/maintenance.ts';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2], 'usage: bun blood-client/interop/server-admin.ts BLOOD_SERVER_PREVIEW');
const binary = resolve(process.argv[2]!);
const cliServerRun = process.argv[3] === '--cli-server-run';
if (cliServerRun) assert(process.argv.length === 5 && process.argv[4]);
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-server-admin-'));
const root = join(scratch, 'server');
const password = 'disposable browser fixture password';
let running: Awaited<ReturnType<typeof start>> | undefined;
let address = '';
let browser: Browser | undefined;
let phase = 'BROWSER_LAUNCH';
let cleanupWarningExpected = false;
let cliBinary = '';
const cliEnvironment: Record<string, string> = {};
const safeCodes = new Set(['ERR_ASSERTION', 'ENOENT', 'EACCES', 'ECONNREFUSED',
  'OPERATION_FAILED', 'CLI_EXIT_BEFORE_READY']);

async function startCli(web: boolean, integrityFailures: boolean) {
  const port = 7340;
  const url = `http://127.0.0.1:${port}`;
  const listening = `Server listening at ${url}/\n`;
  const child = Bun.spawn([cliBinary, 'server', 'run', '--server-dir', root,
    '--host', '127.0.0.1', '--port', String(port), '--non-interactive', '--json',
    ...(web ? ['--web-ui'] : [])], {
    cwd: join(scratch, 'outside checkout'), env: cliEnvironment,
    stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<void>();
  const output = new Response(child.stdout).text();
  const errors = (async () => {
    let text = '';
    const decoder = new TextDecoder();
    for await (const bytes of child.stderr) {
      text += decoder.decode(bytes, { stream: true });
      if (text.startsWith(listening)) ready.resolve();
    }
    return text + decoder.decode();
  })();
  try {
    await Promise.race([ready.promise, child.exited.then(async () => {
      let code = 'CLI_EXIT_BEFORE_READY';
      try {
        const result = JSON.parse(await errors);
        if (result?.code === 'OPERATION_FAILED') code = result.code;
      } catch { /* Non-JSON child streams are deliberately not exposed. */ }
      throw Object.assign(Error('CLI did not reach readiness'), { code });
    })]);
    const barrier = await fetch(url + '/v1/capabilities');
    assert.equal(barrier.status, 200);
    assert.deepEqual((await barrier.json()).webAdministration, { enabled: web });
    address = url;
    console.log('COPIED_CLI_READY_BARRIER_PASS');
    return { async stop() {
      child.kill('SIGTERM');
      assert.equal(await child.exited, 0);
      assert.equal(await output, '{"ok":true,"code":"OK","data":{"stopped":true}}\n');
      const stderr = await errors;
      assert(stderr.startsWith(listening));
      const warnings = stderr.slice(listening.length);
      const expectedWarning = integrityFailures ? 'Integrity failures: missing=1, corrupt=1'
        : cleanupWarningExpected ? 'Vault deletion cleanup failed; will retry' : null;
      if (warnings || integrityFailures) {
        const lines = warnings.split('\n');
        assert(lines.pop() === '' && lines.length > 0 &&
          lines.every(line => line === expectedWarning));
        if (cleanupWarningExpected) console.log('EXPECTED_VAULT_CLEANUP_WARNING_PASS');
      }
      await new Promise<void>((accept, reject) => {
        const socket = connect({ host: '127.0.0.1', port });
        socket.once('connect', () => { socket.destroy(); reject(Error('listener still reachable')); });
        socket.once('error', error => {
          if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') accept();
          else reject(error);
        });
      });
      assert(!existsSync(join(root, '.sync-owner')));
      console.log('COPIED_CLI_EXACT_STREAMS_STOP_RELEASE_PASS');
    } };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    await output;
    await errors;
    throw error;
  }
}

async function local(operation: string, input: unknown = {}, success = true) {
  const child = Bun.spawn([binary, '--disposable-owner', root], {
    stdin: new Blob([JSON.stringify({ operation, input })]), stdout: 'pipe', stderr: 'pipe',
  });
  const [code, out, errors] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  assert(!errors.includes(password));
  if (!success) { assert.notEqual(code, 0); assert.equal(out, ''); return; }
  assert.equal(code, 0, errors);
  return JSON.parse(out);
}
async function start(web = true, integrityFailures = false) {
  if (cliServerRun) return startCli(web, integrityFailures);
  const args = [binary, '--disposable-existing', root, '--port', '0', ...(web ? ['--web-ui'] : [])];
  const child = Bun.spawn(args, {
    stdout: 'pipe', stderr: 'pipe', stdin: 'ignore',
  });
  const ready = Promise.withResolvers<string>();
  const output = (async () => {
    let text = '';
    for await (const bytes of child.stdout) {
      text += new TextDecoder().decode(bytes);
      if (text.endsWith('\n')) ready.resolve(text.trim());
    }
    return text;
  })();
  const errors = new Response(child.stderr).text();
  try {
    address = await Promise.race([
      ready.promise,
      child.exited.then(async code => { throw Error(`server exited ${code}: ${await errors}`); }),
    ]);
    assert.match(address, /^http:\/\/127\.0\.0\.1:\d+$/);
    const url = address;
    return { async stop() {
      child.kill('SIGTERM');
      assert.equal(await child.exited, 0, await errors);
      assert.equal(await output, url + '\n');
      assert(!(await errors).includes(password));
    } };
  } catch (error) {
    if (child.exitCode === null) child.kill('SIGKILL');
    await child.exited;
    throw error;
  }
}
async function stop() { await running?.stop(); running = undefined; }
function metadata<T>(work: (db: ServerMetadataDatabase) => T): T {
  const db = new ServerMetadataDatabase(join(root, 'metadata.sqlite'));
  try { return work(db); } finally { db.close(); }
}
async function request(path: string, expected: number, options: {
  token?: string; method?: string; body?: unknown; headers?: Record<string, string>;
} = {}) {
  const { token, method = options.body === undefined ? 'GET' : 'POST', body, headers } = options;
  const response = await fetch(address + path, {
    method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  assert.equal(response.status, expected, `${path}: ${await response.clone().text()}`);
  return response;
}

async function maintenanceObjects(token: string, vaultId: string, masterKey: string) {
  const master = Buffer.from(masterKey, 'hex');
  const seed = await encryptRandomized('manifest', new Uint8Array([7]), master, vaultId);
  // Integrity is frame/checksum validation, not decryption; seed a valid oversized opaque frame.
  const large = new Uint8Array(9 * 1024 * 1024 + 108);
  large.set(seed.frame);
  new DataView(large.buffer).setBigUint64(64, BigInt(large.length - 108));
  new DataView(large.buffer).setBigUint64(72, BigInt(large.length - 108));
  const objects = [
    { frame: large, reference: { ...seed.reference, ciphertextLength: large.length,
      ciphertextChecksum: createHash('sha256').update(large).digest('hex') } },
    await encryptChunk(new Uint8Array([1]), master, vaultId),
    await encryptChunk(new Uint8Array([2]), master, vaultId),
  ];
  master.fill(0);
  const storage = new LocalFilesystem(join(root, 'objects'));
  const keys = objects.map(({ reference }) =>
    `objects/v1/${reference.objectType}/${reference.objectId.slice(0, 2)}/${reference.objectId}`);
  for (const index of [0, 2]) {
    const object = objects[index]!;
    const stream = new Blob([Uint8Array.from(object.frame).buffer]).stream();
    await storage.putIfAbsent(keys[index]!, stream, object.reference.ciphertextChecksum);
  }
  writeFileSync(join(root, 'objects', keys[2]!), new Uint8Array(97));
  const ledger = metadata(database => {
    database.writeTransaction(transaction => {
      for (const { reference } of objects) transaction.run('INSERT INTO object_catalog(vault_id,object_id,object_type,ciphertext_checksum,ciphertext_length,object_format_version,durable_created_at_ms) VALUES(?,?,?,?,?,1,0)',
        [vaultId, reference.objectId, reference.objectType, reference.ciphertextChecksum, reference.ciphertextLength]);
    });
    return database.all('SELECT * FROM metadata_migrations ORDER BY version');
  });
  running = await start(true, true);
  const scanned = await (await request('/v1/admin/integrity/scan', 200, { token, method: 'POST' })).json();
  assert.deepEqual(scanned.counts, { verified: 2, missing: 1, corrupt: 1 });
  assert.equal(scanned.done, true);
  const downloaded = await request(
    `/v1/objects/manifest/${objects[0]!.reference.objectId}`, 200, { token });
  assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), large);
  for (const path of ['/v1/admin/storage', '/v1/admin/retention/dry-run', '/v1/admin/gc/dry-run', '/v1/admin/diagnostics']) {
    const response = await request(path, 200, { token });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const actual = await response.json();
    const expected = metadata(db => {
      const service = new ServerMaintenance(new MaintenanceRepository(db), storage);
      const time = Date.now();
      if (path.endsWith('storage')) return service.storageStatus();
      if (path.includes('retention')) return service.retentionDryRun(time);
      if (path.includes('/gc/')) return service.gcDryRun(time);
      return { storage: service.storageStatus(), retention: service.retentionDryRun(time), gc: service.gcDryRun(time) };
    });
    assert.deepEqual(actual, { protocolVersion: 1, ...expected });
  }
  assert.deepEqual(metadata(db => db.all('SELECT * FROM metadata_migrations ORDER BY version')), ledger);
  assert.equal(metadata(db => db.get<{ count: number }>('SELECT count(*) AS count FROM gc_candidates'))!.count, 0);
  await stop();
  for (const index of [1, 2]) {
    const path = join(root, 'objects', keys[index]!);
    mkdirSync(join(path, '..'), { recursive: true, mode: 0o700 });
    writeFileSync(path, objects[index]!.frame, { mode: 0o600 });
  }
  running = await start();
  const repaired = await (await request('/v1/admin/integrity/scan', 200, { token, method: 'POST' })).json();
  assert.deepEqual(repaired.counts, { verified: 4, missing: 0, corrupt: 0 });
  await stop();
  console.log('server-admin maintenance: baseline-equal reports, read-only GC, missing/corrupt repair, streaming 9MiB integrity and unchanged ledger passed');
}

async function benignRunner(token: string, vaultId: string) {
  const directory = join(scratch, 'ordinary-local-jobs');
  mkdirSync(directory, { mode: 0o700 });
  const connection = { baseUrl: address, token, vaultId, group: 'fixture' };
  const approved = JSON.stringify({ jobs: {
    fixture: [{ name: 'check', command: [process.execPath, '-e',
      'await Bun.write("result.txt", process.env.NANOSYNC_JOB + ":" + process.env.NANOSYNC_EVENT)'] }],
    other: [{ name: 'check', command: [process.execPath, '-e', 'throw Error("wrong group")'] }],
  } });
  writeFileSync(join(directory, 'nanosync-jobs.yaml'), approved, { mode: 0o600 });
  await assert.rejects(runJobs({ ...connection, root: directory, approved: approved + '\n',
    signal: new AbortController().signal, report: () => {} }), /configuration changed/);
  await assert.rejects(runJobs({ ...connection, group: 'missing', root: directory, approved,
    signal: new AbortController().signal, report: () => {} }), /Unknown job group/);
  for (const timeoutMs of [0, -1, 1.5, 2_147_483_648, '1000']) {
    assert.throws(() => parseJobs(JSON.stringify({ jobs: { fixture: [{ name: 'check', command: ['echo'], timeoutMs }] } })));
  }
  assert.throws(() => parseJobs('jobs: [{name: check, command: [echo]}]'));
  await jobRequest(connection, 'trigger', { name: 'check' });
  const controller = new AbortController();
  const reports: string[] = [];
  await runJobs({ ...connection, root: directory, approved, signal: controller.signal, report(message) {
    reports.push(message);
    if (message.startsWith('Job check exited')) controller.abort();
  } });
  assert(reports.includes('Started job check (manual)'));
  assert.equal(readFileSync(join(directory, 'result.txt'), 'utf8'), 'check:manual');
  // Exercise the baseline timeout seam without wall-clock guesses or a dangerous command.
  const timed = JSON.stringify({ jobs: { fixture: [{ name: 'wait', timeoutMs: 60_000,
    command: [process.execPath, '-e', 'await new Promise(() => {})'] }] } });
  writeFileSync(join(directory, 'nanosync-jobs.yaml'), timed);
  await jobRequest(connection, 'trigger', { name: 'wait' });
  const timedController = new AbortController();
  let fire: (() => void) | undefined;
  let cleared = false;
  const handle = {} as ReturnType<typeof setTimeout>;
  await runJobs({ ...connection, root: directory, approved: timed, signal: timedController.signal, report(message) {
    reports.push(message);
    if (message.startsWith('Started job wait')) { assert(fire); fire(); }
    if (message.startsWith('Job wait exited')) timedController.abort();
  } }, { setTimeout(callback, milliseconds) { assert.equal(milliseconds, 60_000); fire = callback; return handle; },
    clearTimeout(timer) { assert.equal(timer, handle); cleared = true; } });
  assert(cleared);
  assert(reports.includes('Job wait timed out after 60000ms'));
  console.log('server-admin jobs: unchanged local approval/argv/group/timeout runner passed');
}

try {
  if (cliServerRun) {
    phase = 'COPIED_CLI_SETUP';
    const bin = join(scratch, 'copied prefix with spaces', 'bin');
    mkdirSync(bin, { recursive: true, mode: 0o700 });
    cliBinary = join(bin, 'nanosync');
    copyFileSync(resolve(process.argv[4]!), cliBinary);
    chmodSync(cliBinary, 0o700);
    mkdirSync(join(scratch, 'outside checkout'), { mode: 0o700 });
    cliEnvironment.PATH = bin;
    cliEnvironment.NANOSYNC_LEGACY_CLI = '/absent/legacy-nanosync';
    for (const name of ['HOME', 'XDG_CONFIG_HOME', 'XDG_STATE_HOME', 'XDG_CACHE_HOME',
      'XDG_DATA_HOME', 'XDG_RUNTIME_DIR']) {
      const directory = join(scratch, name);
      mkdirSync(directory, { mode: 0o700 });
      cliEnvironment[name] = directory;
    }
  }
  phase = 'BROWSER_LAUNCH';
  browser = await chromium.launch({
    headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
  phase = 'DISPOSABLE_INIT';
  const init = Bun.spawn([binary, '--disposable-init', root], { stdout: 'pipe', stderr: 'pipe' });
  assert.equal(await init.exited, 0, await new Response(init.stderr).text());
  phase = 'DISABLED_BOOTSTRAP';
  running = await start(false);
  const disabledPaths = [
    ...Object.keys(adminAssets), '/admin/api/session', '/admin/api/devices', '/admin/api/vaults',
    '/admin/api/activity',
  ];
  for (const path of disabledPaths) for (const method of ['GET', 'POST', 'DELETE']) await request(path, 404, { method });
  const client = join(scratch, 'bootstrap-client');
  await bootstrapWorkflow(client, address, join(root, 'bootstrap.hex'), password, async () => {});
  const saved = credentials(client);
  const originalHead = await (await request('/v1/head', 200, { token: saved.token })).json();
  await local('diagnostics', {}, false); // Offline reports cannot bypass the live ownership gate.
  await local('collect', {}, false);
  for (const path of ['/v1/admin/storage', '/v1/admin/retention/dry-run', '/v1/admin/gc/dry-run', '/v1/admin/diagnostics']) {
    await request(path, 401);
    await request(path, 200, { token: saved.token });
    await request(path + '?limit=1', 400, { token: saved.token });
    await request(path, 405, { token: saved.token, method: 'POST' });
  }
  await request('/v1/admin/integrity/scan', 400, { token: saved.token, body: {} });
  await request('/v1/admin/integrity/scan', 200, { token: saved.token, method: 'POST' });
  await request('/v1/admin/gc/collect', 404, { token: saved.token, method: 'POST' });
  await stop();
  phase = 'OFFLINE_ORACLE';
  const offline = await local('diagnostics');
  metadata(db => {
    const repo = new MaintenanceRepository(db);
    assert.deepEqual(offline.storage, repo.integritySummary());
    assert.equal(offline.retention.deletableRevisions, 0);
    assert.equal(offline.gc.graceMs, 86_400_000);
  });
  phase = 'BUNDLED_BROWSER_ADMIN';
  running = await start();
  assert.deepEqual((await (await request('/v1/capabilities', 200)).json()).webAdministration, { enabled: true });
  for (const [path, asset] of Object.entries(adminAssets)) {
    const response = await request(path, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(asset.body));
    assert.equal(response.headers.get('content-type'), asset.contentType);
    const cache = path.startsWith('/admin/assets/') ? 'public, max-age=31536000, immutable' : 'no-store';
    assert.equal(response.headers.get('cache-control'), cache);
    assert(response.headers.get('content-security-policy')?.includes("script-src 'self'"));
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
  for (const path of ['/admin/files', '/admin/assets/unknown.js']) await request(path, 404);
  if (cliServerRun) console.log('BUNDLED_ASSETS_EXACT_PASS');
  phase = 'BROWSER_SESSION';
  const sessionPath = '/admin/api/session';
  const invalidOrigins: Record<string, string>[] = [{}, { origin: 'null', 'x-nanosync-csrf': 'login' },
    { origin: 'https://foreign.invalid', 'x-nanosync-csrf': 'login' }, { origin: address }];
  for (const headers of invalidOrigins) {
    await request(sessionPath, 403, { body: { password }, headers });
  }
  await request('/admin', 403, { headers: { host: 'public.invalid', 'x-forwarded-proto': 'https' } });
  await request(sessionPath, 401, { token: saved.token });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const bodyOnGet = await context.request.get(address + '/v1/admin/storage', {
    headers: { authorization: `Bearer ${saved.token}` }, data: 'x',
  });
  assert.equal(bodyOnGet.status(), 400);
  const page = await context.newPage();
  await page.goto(address + '/admin/vaults');
  await expect(page.getByLabel('Owner password', { exact: true })).toBeVisible();
  await page.getByLabel('Owner password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByLabel('New vault name')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('New vault name')).toBeVisible();
  const cookie = (await context.cookies()).find(value => value.name === 'nanosync_admin')!;
  assert(cookie.httpOnly && cookie.sameSite === 'Strict' && cookie.path === '/admin' && !cookie.secure);
  assert.equal(cookie.expires, -1);

  const session = await context.request.get(address + sessionPath);
  const { csrfToken } = await session.json();
  const auth = { cookie: `nanosync_admin=${cookie.value}`, origin: address, 'x-nanosync-csrf': csrfToken };
  await request(sessionPath, 403, { method: 'DELETE', headers: { ...auth, 'x-nanosync-csrf': 'wrong' } });
  await request(sessionPath, 401, { headers: { ...auth, cookie: `${auth.cookie}; ${auth.cookie}` } });
  for (const path of ['/v1/head', '/v1/recovery-wrap', '/v1/admin/storage', '/v1/jobs/claim']) {
    await request(path, 401, { headers: auth, ...(path.includes('jobs') ? { body: { group: 'dev', jobs: [] } } : {}) });
  }

  phase = 'BROWSER_ENROLLMENTS';
  const memberToken = await login(address, password);
  await request('/v1/jobs/claim', 401, { token: memberToken, body: { group: 'dev', jobs: [] } });
  const memberId = randomUUID();
  await request('/v1/auth/enrollments', 202, { token: memberToken, body: { protocolVersion: 1,
    deviceId: memberId, displayName: 'Browser approved', platform: 'linux', clientVersion: '1', fingerprint: randomBytes(32).toString('base64url') } });
  const deniedToken = await login(address, password);
  const deniedId = randomUUID();
  await request('/v1/auth/enrollments', 202, { token: deniedToken, body: { protocolVersion: 1,
    deviceId: deniedId, displayName: 'Browser denied', platform: 'linux', clientVersion: '1', fingerprint: randomBytes(32).toString('base64url') } });
  await page.getByRole('link', { name: 'Clients', exact: true }).click();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Approve Browser approved', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Approve Browser approved', exact: true }).click();
  await page.getByRole('button', { name: 'Deny Browser denied', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Deny Browser denied', exact: true })).toHaveCount(0);
  await request('/v1/admin/storage', 403, { token: memberToken });
  await request('/v1/admin/integrity/scan', 403, { token: memberToken, method: 'POST' });
  await request('/admin/api/devices', 401, { token: memberToken });
  const denied = await request('/v1/auth/enrollments/status', 200, { token: deniedToken });
  assert.equal((await denied.json()).status, 'denied');

  phase = 'JOBS';
  const vaultHeader = { 'x-nanosync-vault-id': saved.vaultId };
  const job = (action: string, body: unknown, expected = 200, token = saved.token, headers = vaultHeader) =>
    request('/v1/jobs/' + action, expected, { token, body, headers });
  await job('claim', { group: 'dev', jobs: [] }, 401, deniedToken);
  await job('claim', { group: 'dev', jobs: [] }, 403, saved.token, { 'x-nanosync-vault-id': randomUUID() });
  for (const body of [{ group: 'dev', jobs: [], command: ['echo'] }, { group: 'dev', jobs: [], approve: true },
    { group: 'dev', jobs: [], runner: {} }, { group: 'dev', jobs: [], timeoutMs: 1000 },
    { group: '../dev', jobs: [] }, { group: 'dev', jobs: Array(101).fill('check') },
    '{"group":"a","group":"b","jobs":[]}', '{"group":"dev","jobs":[]} trailing']) await job('claim', body, 400);
  await job('claim', ' '.repeat(16_385), 413);
  await request('/v1/jobs/claim', 405, { token: saved.token });
  await job('execute', {}, 404);
  await job('trigger', { group: 'dev', name: 'offline' });
  await job('trigger', { group: 'dev', name: 'check' });
  const first = await (await job('claim', { group: 'dev', jobs: ['check'] })).json();
  const independent = await (await job('claim', { group: 'reports', jobs: ['check'] })).json();
  const runner = { group: 'dev', lease: first.lease };
  const polled = await (await job('poll', runner)).json();
  assert.deepEqual(polled.triggers.map((value: { name: string }) => value.name), ['check']);
  assert.deepEqual(await (await job('poll', runner)).json(), { triggers: [] });
  await job('poll', runner, 409, memberToken);
  const replacement = await (await job('claim', { group: 'dev', jobs: ['offline'] }, 200, memberToken)).json();
  await job('heartbeat', runner, 409);
  assert.equal((await (await job('poll', { group: 'dev', lease: replacement.lease }, 200, memberToken)).json()).triggers[0].name, 'offline');
  await job('heartbeat', { group: 'reports', lease: independent.lease });
  await job('release', { group: 'dev', lease: replacement.lease }, 200, memberToken);
  await job('poll', { group: 'dev', lease: replacement.lease }, 409, memberToken);
  for (let index = 0; index < 100; index++) await job('trigger', { group: 'full', name: 'check' });
  await job('trigger', { group: 'full', name: 'check' }, 429);
  await benignRunner(saved.token, saved.vaultId);

  phase = 'BROWSER_VAULT_ACTIVITY';
  await page.getByRole('button', { name: 'Revoke Browser approved', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Confirm revocation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Revoke Browser approved', exact: true })).toHaveCount(0);
  await job('trigger', { group: 'dev', name: 'check' }, 401, memberToken);

  await page.getByRole('link', { name: 'Vaults', exact: true }).click();
  await page.getByLabel('New vault name').fill('Browser fixture');
  await page.getByRole('button', { name: 'Prepare recovery key' }).click();
  const secret = await page.getByTestId('recovery-secret').innerText();
  await page.getByLabel('I saved the vault recovery key').check();
  await page.getByRole('button', { name: 'Save encrypted receipt' }).click();
  await expect(page.getByLabel('Vault recovery key', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Vault recovery key', { exact: true })).toBeVisible();
  let submitted = '';
  await page.route('**/admin/api/vaults', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    submitted = route.request().postData()!;
    await route.fetch();
    await route.abort('failed');
  });
  await page.getByLabel('Vault recovery key', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Verify and publish' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  assert(submitted && !submitted.includes(secret));

  await page.unroute('**/admin/api/vaults');
  await page.reload();
  const replay = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/admin/api/vaults'));
  await page.getByLabel('Vault recovery key', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Verify and publish' }).click();
  assert.equal((await replay).postData(), submitted);
  await expect(page.getByRole('heading', { name: 'Browser fixture', exact: true })).toBeVisible();
  assert(!(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes(secret));

  await request(`/admin/api/vaults/${randomUUID()}/rename`, 404, {
    headers: auth, body: { name: 'missing' },
  });
  await request('/admin/api/vaults', 400, { headers: auth, body: { plaintextKey: 'forbidden' } });
  const created = JSON.parse(submitted);
  assert.deepEqual(Object.keys(created).sort(), ['frame', 'genesisRevision', 'name', 'recoveryWrap', 'vaultId']);
  await page.getByRole('button', { name: 'Rename Browser fixture', exact: true }).click();
  await page.getByLabel('Vault name', { exact: true }).fill('Renamed fixture');
  await page.getByRole('button', { name: 'Save name', exact: true }).click();

  const extraDirectory = join(root, 'objects', 'objects', 'v1', created.vaultId, 'chunk', 'ff');
  mkdirSync(extraDirectory, { recursive: true, mode: 0o700 });
  const extraObject = join(extraDirectory, 'f'.repeat(64));
  writeFileSync(extraObject, Buffer.from(created.frame, 'base64url'), { mode: 0o600 });
  const outside = join(scratch, 'outside-sentinel');
  writeFileSync(outside, 'must survive cleanup', { mode: 0o600 });
  const unsafeObject = join(extraDirectory, 'e'.repeat(64));
  symlinkSync(outside, unsafeObject);
  cleanupWarningExpected = true;
  await page.getByRole('button', { name: 'Delete Renamed fixture', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  await page.getByLabel('Exact vault name').fill('wrong name');
  await page.getByLabel('Owner password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Permanently delete', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Exact vault name');
  await page.getByLabel('Exact vault name').fill('Renamed fixture');
  await page.getByLabel('Owner password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Permanently delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Renamed fixture', exact: true })).toHaveCount(0);
  await job('claim', { group: 'dev', jobs: [] }, 410, saved.token, { 'x-nanosync-vault-id': created.vaultId });
  await request('/admin/api/vaults', 410, { body: created, headers: auth });

  await page.getByRole('link', { name: 'Activity', exact: true }).click();
  await expect(page.getByText('vault.deleted', { exact: true })).toBeVisible();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const activity = await (await context.request.get(address + '/admin/api/activity?limit=6')).json();
  assert(activity.activity.every((value: { origin: string }) => value.origin === 'browser'));
  for (const query of ['limit=0', 'limit=101', 'limit=1&limit=2', 'secret=x']) await request('/admin/api/activity?' + query, 400, { headers: auth });
  await page.screenshot({ path: '/tmp/nanosync-server-admin-browser.png', fullPage: true });

  phase = 'RESTARTS_CLEANUP_LOCKOUT';
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible();
  await request(sessionPath, 401, { headers: auth });
  await stop();
  running = await start();
  await request(sessionPath, 401, { headers: { ...auth, origin: address } });
  await job('poll', runner, 409);
  const reclaimed = await (await job('claim', { group: 'full', jobs: ['check'] })).json();
  assert.deepEqual(await (await job('poll', { group: 'full', lease: reclaimed.lease })).json(), { triggers: [] });
  const original = await request('/v1/head', 200, { token: saved.token });
  assert.deepEqual(await original.json(), originalHead);
  await stop();
  assert.equal(metadata(db => db.get<{ cleanup_state: string }>('SELECT cleanup_state FROM vault_deletions WHERE vault_id=?', [created.vaultId]))!.cleanup_state, 'pending');
  assert.equal(readFileSync(outside, 'utf8'), 'must survive cleanup');
  unlinkSync(unsafeObject);
  cleanupWarningExpected = false;
  running = await start();
  await request('/v1/health', 200); // Startup maintenance has completed before the first accepted request.
  assert(!existsSync(extraObject));
  assert.equal(readFileSync(outside, 'utf8'), 'must survive cleanup');

  const originHeaders = { origin: address, 'x-nanosync-csrf': 'login' };
  for (const body of ['{\"password\":\"x\",\"password\":\"x\"}', '{\"password\":\"x\",\"extra\":true}', '{\"password\":\"x\"} trailing', { password: 42 }]) {
    await request(sessionPath, 400, { body, headers: originHeaders });
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    await request(sessionPath, attempt === 4 ? 429 : 401, { body: { password: 'wrong' }, headers: originHeaders });
  }
  await stop();
  running = await start();
  await request(sessionPath, 429, { body: { password }, headers: { origin: address, 'x-nanosync-csrf': 'login' } });
  await request('/v1/head', 200, { token: saved.token });
  await stop();
  assert.equal(metadata(db => db.get<{ cleanup_state: string }>('SELECT cleanup_state FROM vault_deletions WHERE vault_id=?', [created.vaultId]))!.cleanup_state, 'complete');
  assert.equal(metadata(db => db.get<{ count: number }>('SELECT count(*) AS count FROM object_catalog WHERE vault_id=?', [created.vaultId]))!.count, 0);
  await context.close();
  phase = 'MAINTENANCE_9MIB';
  await maintenanceObjects(saved.token, saved.vaultId, saved.masterKey);
  console.log('server-admin: authenticated maintenance, opt-in byte-exact assets, real browser encrypted receipt/replay, approval/denial/revocation, rename/confirmed deletion/activity, session separation/logout/restart, bounded isolated volatile jobs passed');
} catch (error) {
  if (!cliServerRun) throw error;
  const code = (error as NodeJS.ErrnoException)?.code;
  console.log(`SERVER_ADMIN_BLOCKED_${phase}`);
  console.log(`SERVER_ADMIN_CODE_${code && safeCodes.has(code) ? code : 'UNCLASSIFIED'}`);
  const line = error instanceof Error && error.stack?.match(/\/interop\/server-admin\.ts:([1-9][0-9]{0,2}):[1-9][0-9]{0,2}\b/)?.[1];
  if (line) console.log(`SERVER_ADMIN_SOURCE_LINE_${line}`);
  process.exitCode = 1;
} finally {
  if (!cliServerRun) {
    await stop();
    await browser?.close();
    rmSync(scratch, { recursive: true, force: true });
  } else {
    try { await stop(); } finally {
      try { await browser?.close(); } finally {
        rmSync(scratch, { recursive: true, force: true });
        assert(!existsSync(scratch));
        console.log('SERVER_ADMIN_SCRATCH_REMOVED_PASS');
      }
    }
  }
}
