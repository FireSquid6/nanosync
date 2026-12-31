import assert from 'node:assert/strict';
import { Database } from 'bun:sqlite';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync,
  openSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync,
} from 'node:fs';
import { connect } from 'node:net';
import { join, resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { provisionSecret } from '../../packages/cli/src/security.ts';
import { encryptChunk } from '../../packages/sync-core/src/index.ts';

assert.equal(Bun.version, '1.4.2');
assert.equal(process.argv.length, 4);
const binary = resolve(process.argv[2]!);
const interposer = resolve(process.argv[3]!);
const scratch = mkdtempSync('/tmp/nanosync-publication-restart-');
const root = join(scratch, 'server');
const bin = join(scratch, 'copied prefix with spaces', 'bin');
const copied = join(bin, 'nanosync');
const outside = join(scratch, 'outside checkout');
const home = join(scratch, 'home');
const owner = join(root, '.sync-owner');
const staging = join(root, 'objects', '.nanosync-tmp');
const key = 'owned-publication-restart';
const phases = [
  'SETUP', 'HARNESS_SELF_CHECK', 'STARTUP', 'READINESS', 'HEALTH', 'LEASE',
  'UPLOAD', 'NATIVE_POST_LINK', 'KEEPALIVE', 'LINKED_DATA', 'PRECOMMIT_DB',
  'KILL_REAP', 'KILLED_DATA', 'KILLED_DB', 'RESTART', 'RESTART_READINESS',
  'RESTART_HEALTH', 'RESTART_LEASE', 'RESTART_STAGE_DATA', 'RESTART_DB',
  'ORPHAN_READ', 'ORPHAN_REFUSAL', 'ORPHAN_DB', 'RETRY', 'RETRY_RESULT',
  'COMMITTED_CATALOG', 'COMMITTED_KEY', 'UNRELATED_DB', 'RETRY_DATA',
  'READBACK', 'READBACK_DATA', 'REPLAY', 'REPLAY_DB_DATA', 'STOP', 'STOP_DATA', 'CLEANUP',
] as const;
type Phase = typeof phases[number];
let phase: Phase = 'SETUP';
function checkpoint(next: Phase) {
  console.log(`${phase}_PASS`);
  phase = next;
}
function status(label: 'HEALTH' | 'RESTART_HEALTH' | 'ORPHAN_READ' | 'RETRY' | 'READBACK' | 'REPLAY',
  value: number) {
  assert(Number.isInteger(value) && value >= 100 && value <= 599);
  console.log(`${label}_STATUS_${value}`);
}
function barrierPrefix(previous: string, bytes: Buffer) {
  const value = previous + bytes.toString('ascii');
  assert('POST_LINK\nHELD\n'.startsWith(value));
  return value;
}
type Catalog = Record<string, unknown>;
function scannerRow(row: Catalog, baseline: Catalog, floor: number, ceiling: number) {
  assert.equal(row.integrity_status, 'verified');
  const checked = row.integrity_checked_at_ms;
  assert(typeof checked === 'number' && Number.isSafeInteger(checked));
  assert(checked >= floor && checked <= ceiling);
  assert(baseline.integrity_checked_at_ms === null ||
    checked >= Number(baseline.integrity_checked_at_ms));
  return { ...row, integrity_status: baseline.integrity_status,
    integrity_checked_at_ms: baseline.integrity_checked_at_ms };
}
let legacy: Awaited<ReturnType<typeof runServer>> | undefined;
let server: Awaited<ReturnType<typeof start>> | undefined;
let database: Database | undefined;
const environment = {
  HOME: home, PATH: bin, TERM: 'dumb', NO_COLOR: '1',
  NANOSYNC_LEGACY_CLI: '/absent/legacy-nanosync',
  XDG_CONFIG_HOME: join(home, 'config'), XDG_STATE_HOME: join(home, 'state'),
  XDG_CACHE_HOME: join(home, 'cache'), XDG_RUNTIME_DIR: join(home, 'runtime'),
  XDG_DATA_HOME: join(home, 'data'),
};

async function start(hooked: boolean) {
  const config = hooked ? openSync(join(scratch, 'scope'), 'r') : undefined;
  const child = spawn(copied, ['server', 'run', '--server-dir', root, '--non-interactive',
    '--host', '127.0.0.1', '--port', '7341'], {
    cwd: outside, env: hooked ? { ...environment, LD_PRELOAD: interposer } : environment,
    stdio: hooked ? ['ignore', 'pipe', 'pipe', 'pipe', config!, 'pipe'] : ['ignore', 'pipe', 'pipe'],
  });
  if (config !== undefined) closeSync(config);
  const exited = new Promise<{ code: number | null; signal: string | null }>((accept, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => accept({ code, signal }));
  });
  const earlyExit = exited.then(() => { throw Error('owned server exited before barrier'); });
  void earlyExit.catch(() => {});
  const ready = Promise.withResolvers<void>();
  const linked = Promise.withResolvers<void>();
  const held = Promise.withResolvers<void>();
  void linked.promise.catch(() => {});
  void held.promise.catch(() => {});
  let stdout = '', stderrSeen = false, barrier = '';
  child.stdout!.on('data', bytes => {
    stdout = (stdout + bytes.toString()).slice(0, 4096);
    if (stdout.includes('Server listening at http://127.0.0.1:7341/\n')) ready.resolve();
  });
  child.stderr!.on('data', () => { stderrSeen = true; });
  if (hooked) (child.stdio[3] as Readable).on('data', bytes => {
    try {
      barrier = barrierPrefix(barrier, bytes);
      if (barrier.startsWith('POST_LINK\n')) linked.resolve();
      if (barrier === 'POST_LINK\nHELD\n') held.resolve();
    } catch {
      linked.reject(Error('invalid fixed barrier'));
      held.reject(Error('invalid fixed barrier'));
    }
  });
  const pipes: (Readable | Writable | null | undefined)[] = child.stdio;
  const keepalive = hooked ? pipes[5] as Writable : undefined;
  keepalive?.on('error', () => held.reject(Error('keepalive pipe failed')));
  async function finish(signal: 'SIGKILL' | 'SIGTERM') {
    assert(child.pid && child.exitCode === null && child.signalCode === null);
    assert(child.kill(signal));
    const result = await exited;
    assert(signal === 'SIGKILL' ? result.code === null && result.signal === 'SIGKILL'
      : result.code === 0 && result.signal === null, 'owned child termination differs');
    assert(!stderrSeen, 'owned server stderr not empty (suppressed)');
    const expected = 'Starting server…\nServer listening at http://127.0.0.1:7341/\n';
    assert(stdout === expected + (signal === 'SIGTERM' ? 'Server stopped.\nStopped: true\n' : ''),
      'owned server stdout differs (suppressed)');
    assert(barrier === (hooked ? 'POST_LINK\nHELD\n' : ''));
    keepalive?.destroy();
  }
  async function cleanup() {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited;
    keepalive?.destroy();
  }
  try {
    checkpoint(hooked ? 'READINESS' : 'RESTART_READINESS');
    await Promise.race([ready.promise, earlyExit]);
    assert.equal(readlinkSync(`/proc/${child.pid}/ns/pid`), readlinkSync('/proc/self/ns/pid'));
    checkpoint(hooked ? 'HEALTH' : 'RESTART_HEALTH');
    const health = await fetch('http://127.0.0.1:7341/v1/health');
    status(hooked ? 'HEALTH' : 'RESTART_HEALTH', health.status);
    assert.equal(health.status, 200);
    await health.arrayBuffer();
    return { pid: child.pid!, linked: () => Promise.race([linked.promise, earlyExit]),
      held: () => {
        assert(keepalive && !keepalive.destroyed && keepalive.writable);
        keepalive.write('KEEPALIVE\n');
        return Promise.race([held.promise, earlyExit]);
      }, finish, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

function identity(path: string) {
  const stat = lstatSync(path, { bigint: true });
  assert(stat.isFile());
  return {
    dev: String(stat.dev), ino: String(stat.ino), mode: String(stat.mode),
    uid: String(stat.uid), gid: String(stat.gid), size: String(stat.size), nlink: String(stat.nlink),
    mtime: String(stat.mtimeNs), ctime: String(stat.ctimeNs),
    sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
  };
}

function files(directory: string): Record<string, ReturnType<typeof identity>> {
  const result: Record<string, ReturnType<typeof identity>> = {};
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name);
    if (lstatSync(path).isDirectory()) Object.assign(result, files(path));
    else result[path] = identity(path);
  }
  return result;
}

async function main() {
  try {
    checkpoint('HARNESS_SELF_CHECK');
    let fragmented = '';
    for (const byte of Buffer.from('POST_LINK\nHELD\n')) {
      fragmented = barrierPrefix(fragmented, Buffer.from([byte]));
    }
    assert.equal(fragmented, 'POST_LINK\nHELD\n');
    assert.throws(() => barrierPrefix('', Buffer.from('BAD')));
    const sample = { integrity_status: 'unchecked', integrity_checked_at_ms: null, authority: 'fixed' };
    const verified = { ...sample, integrity_status: 'verified', integrity_checked_at_ms: 12 };
    assert.deepEqual(scannerRow(verified, sample, 10, 20), sample);
    for (const invalid of [
      { ...verified, integrity_status: 'corrupt' },
      { ...verified, integrity_checked_at_ms: 9 },
      { ...verified, integrity_checked_at_ms: 21 },
      { ...verified, integrity_checked_at_ms: null },
    ]) assert.throws(() => scannerRow(invalid, sample, 10, 20));
    assert.notDeepEqual(scannerRow({ ...verified, authority: 'changed' }, sample, 10, 20), sample);
    for (const path of [root, bin, outside, home]) mkdirSync(path, { recursive: true, mode: 0o700 });
    provisionSecret(join(root, 'pepper.hex'));
    copyFileSync(binary, copied);
    chmodSync(copied, 0o700);
    legacy = await runServer({ directory: root, host: '127.0.0.1', port: 7337,
      scanIntervalMs: 2_147_483_647 });
    await bootstrapWorkflow(join(scratch, 'client'), legacy.url, join(root, 'bootstrap.hex'),
      'disposable publication fixture password', async () => {});
    const saved = credentials(join(scratch, 'client'));
    const master = Buffer.from(saved.masterKey, 'hex');
    const object = await encryptChunk(new Uint8Array([19, 28, 37, 46]), master, saved.vaultId);
    master.fill(0);
    await legacy.stop(); legacy = undefined;
    assert(!existsSync(owner));
    const id = object.reference.objectId;
    const destination = join(root, 'objects', 'objects', 'v1', 'chunk', id.slice(0, 2), id);
    const path = `/v1/objects/chunk/${id}`;
    const headers = { authorization: `Bearer ${saved.token}`, 'x-nanosync-vault-id': saved.vaultId };
    const putHeaders = { ...headers, 'content-length': String(object.frame.length),
      'x-nanosync-protocol-version': '1', 'x-nanosync-object-format-version': '1',
      'x-nanosync-ciphertext-sha256': object.reference.ciphertextChecksum, 'idempotency-key': key };
    const request = (method: string) => fetch(`http://127.0.0.1:7341${path}`, {
      method, headers: method === 'PUT' ? putHeaders : headers,
      ...(method === 'PUT' ? { body: new Uint8Array(object.frame).buffer } : {}),
    });
    database = new Database(join(root, 'metadata.sqlite'), { readonly: true, create: false });
    const db = database;
    const tables = db.query<{ name: string }, []>(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map(row => row.name);
    const baselineCatalog = db.query<Catalog, []>('SELECT * FROM object_catalog ORDER BY rowid').all();
    assert(baselineCatalog.length > 0 && baselineCatalog.length < 100);
    for (const row of baselineCatalog) {
      assert(['unchecked', 'verified'].includes(String(row.integrity_status)));
      assert(row.integrity_checked_at_ms === null ||
        (Number.isSafeInteger(row.integrity_checked_at_ms) && Number(row.integrity_checked_at_ms) <= Date.now() &&
          Number(row.integrity_checked_at_ms) >= 0));
      const objectPath = join(root, 'objects', 'objects', 'v1', String(row.object_type),
        String(row.object_id).slice(0, 2), String(row.object_id));
      const bytes = readFileSync(objectPath);
      assert.equal(bytes.length, row.ciphertext_length);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), row.ciphertext_checksum);
    }
    let scannerFloor: number | undefined;
    const schema = () => JSON.stringify(db.query('SELECT * FROM sqlite_master ORDER BY type,name').all());
    const originalSchema = schema();
    function snapshot(excludeTarget = false) {
      assert.equal(schema(), originalSchema);
      return JSON.stringify(tables.map(table => {
        const where = !excludeTarget ? '' : table === 'object_catalog' ? ' WHERE object_id<>?'
          : table === 'idempotency_records' ? ' WHERE idempotency_key<>?' : '';
        const args = where ? [table === 'object_catalog' ? id : key] : [];
        const rows = db.query<Catalog, string[]>(`SELECT * FROM "${table}"${where} ORDER BY rowid`).all(...args);
        if (table === 'object_catalog' && scannerFloor !== undefined) {
          for (let index = 0; index < rows.length; index++) {
            const row = rows[index]!;
            const baseline = baselineCatalog.find(prior =>
              prior.vault_id === row.vault_id && prior.object_id === row.object_id);
            if (baseline) rows[index] = scannerRow(row, baseline, scannerFloor, Date.now());
          }
        }
        return [table, rows];
      }));
    }
    function absent() {
      assert(db.query('SELECT 1 FROM object_catalog WHERE object_id=?').all(id).length === 0,
        'target catalog committed unexpectedly');
      assert(db.query('SELECT 1 FROM idempotency_records WHERE idempotency_key=?').all(key).length === 0,
        'target key committed unexpectedly');
    }
    const before = snapshot();
    const unrelated = snapshot(true);
    const publishedBefore = files(join(root, 'objects'));
    assert(!existsSync(destination));
    assert.deepEqual(readdirSync(staging), []);
    writeFileSync(join(scratch, 'scope'), `${staging}\n${destination}`, { mode: 0o600 });

    checkpoint('STARTUP');
    scannerFloor = Date.now();
    server = await start(true);
    checkpoint('LEASE');
    const lease = identity(owner);
    const leaseBytes = readFileSync(owner);
    const procLease = (pid: number) => {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
      const ticks = stat.slice(stat.lastIndexOf(') ') + 2).trim().split(/\s+/)[19];
      assert(ticks && /^[1-9][0-9]*$/.test(ticks));
      return Buffer.from(`${pid}:${ticks}\n`);
    };
    assert(leaseBytes.equals(procLease(server.pid)));
    assert.equal(lease.nlink, '1');
    assert.equal(lstatSync(owner).mode & 0o7777, 0o600);
    assert.equal(Number(lease.uid), process.geteuid!());
    checkpoint('UPLOAD');
    const socket = connect({ host: '127.0.0.1', port: 7341 });
    const terminal = Promise.withResolvers<never>();
    void terminal.promise.catch(() => {});
    let killing = false;
    let responsePrefix = '';
    let received = 0;
    const disconnected = new Promise<void>(accept => {
      socket.on('data', bytes => {
        received += bytes.length;
        responsePrefix = (responsePrefix + bytes.toString('ascii')).slice(0, 32);
        const match = /^HTTP\/1\.1 ([1-5][0-9]{2}) /.exec(responsePrefix);
        if (match) console.log(`UPLOAD_STATUS_${Number(match[1])}`);
        terminal.reject(Error('upload returned before native barrier'));
      });
      socket.once('error', () => {
        terminal.reject(Error('upload socket failed'));
        socket.destroy();
      });
      socket.once('close', () => {
        if (!killing) terminal.reject(Error('upload closed before kill'));
        accept();
      });
    });
    socket.once('connect', () => socket.write(Buffer.concat([
      Buffer.from(`PUT ${path} HTTP/1.1\r\nHost: 127.0.0.1:7341\r\n` +
        Object.entries(putHeaders).map(([name, value]) => `${name}: ${value}\r\n`).join('') +
        '\r\n'), Buffer.from(object.frame),
    ])));
    checkpoint('NATIVE_POST_LINK');
    await Promise.race([server.linked(), terminal.promise]);
    checkpoint('KEEPALIVE');
    await Promise.race([server.held(), terminal.promise]);
    assert.equal(received, 0);
    checkpoint('LINKED_DATA');
    const names = readdirSync(staging);
    assert.equal(names.length, 1);
    assert.match(names[0]!, new RegExp(`^${server.pid}-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`));
    const stage = join(staging, names[0]!);
    const linked = identity(stage);
    assert.deepEqual(identity(destination), linked);
    assert.equal(linked.nlink, '2');
    assert.equal(lstatSync(stage).mode & 0o7777, 0o600);
    assert.equal(Number(linked.uid), process.geteuid!());
    assert(readFileSync(destination).equals(Buffer.from(object.frame)), 'linked bytes differ');
    checkpoint('PRECOMMIT_DB');
    absent();
    assert(snapshot() === before, 'database changed before commit (suppressed)');

    checkpoint('KILL_REAP');
    killing = true;
    const killedPid = server.pid;
    await server.finish('SIGKILL'); server = undefined;
    await disconnected;
    assert.equal(received, 0);
    assert.throws(() => process.kill(killedPid, 0), { code: 'ESRCH' });
    checkpoint('KILLED_DATA');
    assert.deepEqual(readdirSync(staging), names);
    assert.deepEqual(identity(stage), linked);
    assert.deepEqual(identity(destination), linked);
    assert.deepEqual(identity(owner), lease);
    assert(readFileSync(owner).equals(leaseBytes), 'stale lease bytes differ');
    assert(readFileSync(stage).equals(Buffer.from(object.frame)));
    assert(readFileSync(destination).equals(Buffer.from(object.frame)));
    checkpoint('KILLED_DB');
    absent();
    assert(snapshot() === before, 'database changed after kill (suppressed)');

    checkpoint('RESTART');
    server = await start(false);
    checkpoint('RESTART_LEASE');
    assert(!readFileSync(owner).equals(leaseBytes), 'stale owner not replaced');
    assert(readFileSync(owner).equals(procLease(server.pid)));
    assert.equal(identity(owner).nlink, '1');
    assert.equal(Number(identity(owner).uid), process.geteuid!());
    assert.equal(lstatSync(owner).mode & 0o7777, 0o600);
    checkpoint('RESTART_STAGE_DATA');
    assert.deepEqual(readdirSync(staging), []);
    const retained = identity(destination);
    assert.deepEqual({ ...retained, nlink: linked.nlink, ctime: linked.ctime }, linked);
    assert.equal(retained.nlink, '1');
    const restartedFiles = files(join(root, 'objects'));
    delete restartedFiles[destination];
    assert.deepEqual(restartedFiles, publishedBefore);
    checkpoint('RESTART_DB');
    absent();
    assert(snapshot() === before, 'restart database changed (suppressed)');

    checkpoint('ORPHAN_READ');
    const read = await request('GET');
    const readBody = Buffer.from(await read.arrayBuffer());
    status('ORPHAN_READ', read.status);
    checkpoint('ORPHAN_REFUSAL');
    // Source routes reads through catalog; never treat the surviving pathname as authority.
    assert(read.status === 404 && readBody.toString() ===
      '{"protocolVersion":1,"code":"NOT_FOUND","message":"Request failed"}',
    'actual before-retry read differs from catalog-gated NOT_FOUND (body suppressed)');
    checkpoint('ORPHAN_DB');
    absent();
    assert(snapshot() === before, 'pre-retry read mutated database (suppressed)');

    checkpoint('RETRY');
    const retryFloor = Date.now();
    const retry = await request('PUT');
    const retryBody = await retry.text();
    status('RETRY', retry.status);
    checkpoint('RETRY_RESULT');
    assert(retry.status === 200 && retryBody === '{"protocolVersion":1,"status":"alreadyPresent"}',
      'same-key retry result differs (body suppressed)');
    checkpoint('COMMITTED_CATALOG');
    const catalog = db.query('SELECT object_type,ciphertext_checksum,ciphertext_length,' +
      'object_format_version FROM object_catalog WHERE vault_id=? AND object_id=?').all(saved.vaultId, id);
    assert(JSON.stringify(catalog) === JSON.stringify([{ object_type: 'chunk',
      ciphertext_checksum: object.reference.ciphertextChecksum, ciphertext_length: object.frame.length,
      object_format_version: 1 }]), 'committed catalog differs (suppressed)');
    const fullCatalog = db.query<Catalog, [string, string]>(
      'SELECT * FROM object_catalog WHERE vault_id=? AND object_id=?').get(saved.vaultId, id)!;
    assert.deepEqual(fullCatalog, { vault_id: saved.vaultId, object_id: id, object_type: 'chunk',
      ciphertext_checksum: object.reference.ciphertextChecksum, ciphertext_length: object.frame.length,
      object_format_version: 1, durable_created_at_ms: fullCatalog.durable_created_at_ms,
      integrity_status: 'unchecked', integrity_checked_at_ms: null });
    assert(Number.isSafeInteger(fullCatalog.durable_created_at_ms) &&
      Number(fullCatalog.durable_created_at_ms) >= retryFloor &&
      Number(fullCatalog.durable_created_at_ms) <= Date.now());
    checkpoint('COMMITTED_KEY');
    assert.equal(db.query<{ singleton: number }, [string]>(
      'SELECT singleton FROM server_state WHERE vault_id=?',
    ).get(saved.vaultId)?.singleton, 1);
    const operation = 'put-object-v1';
    const records = db.query<{ operation: string; outcome: string; result_json: string }, [string]>(
      'SELECT operation,outcome,result_json FROM idempotency_records WHERE idempotency_key=?').all(key);
    assert(records.length === 1 && records[0]!.operation === operation &&
      records[0]!.outcome === 'success' && records[0]!.result_json === retryBody,
    'exact committed idempotency record differs (suppressed)');
    const record = db.query<Catalog, [string]>(
      'SELECT * FROM idempotency_records WHERE idempotency_key=?').get(key)!;
    const actor = db.query<Catalog, [string]>('SELECT principal_id,device_id FROM devices WHERE device_id=?')
      .get(saved.deviceId)!;
    const digest = createHash('sha256').update(['put-object-v1', saved.vaultId, 'chunk', id,
      String(object.frame.length), object.reference.ciphertextChecksum, '1'].join('\0')).digest('hex');
    assert.deepEqual(record, { ...actor, operation,
      idempotency_key: key, request_digest: digest, outcome: 'success', result_json: retryBody,
      created_at_ms: record.created_at_ms, expires_at_ms: record.expires_at_ms });
    assert(Number.isSafeInteger(record.created_at_ms) && Number(record.created_at_ms) >= retryFloor &&
      Number(record.created_at_ms) <= Date.now());
    assert.equal(Number(record.expires_at_ms) - Number(record.created_at_ms), 604_800_000);
    checkpoint('UNRELATED_DB');
    assert(snapshot(true) === unrelated, 'unrelated database changed (suppressed)');
    checkpoint('RETRY_DATA');
    assert.deepEqual(identity(destination), retained);
    assert.deepEqual(readdirSync(staging), []);

    checkpoint('READBACK');
    const readback = await request('GET');
    status('READBACK', readback.status);
    assert.equal(readback.status, 200);
    checkpoint('READBACK_DATA');
    assert(Buffer.from(await readback.arrayBuffer()).equals(Buffer.from(object.frame)), 'readback differs');
    assert(readback.headers.get('x-nanosync-ciphertext-sha256') === object.reference.ciphertextChecksum);
    const committed = snapshot();
    checkpoint('REPLAY');
    const replay = await request('PUT');
    status('REPLAY', replay.status);
    assert(replay.status === 200 && await replay.text() === retryBody, 'committed replay differs');
    checkpoint('REPLAY_DB_DATA');
    assert(snapshot() === committed, 'replay changed committed database (suppressed)');
    assert(snapshot(true) === unrelated, 'readback changed unrelated database (suppressed)');
    const afterFiles = files(join(root, 'objects'));
    assert.deepEqual(afterFiles[destination], retained);
    delete afterFiles[destination];
    assert.deepEqual(afterFiles, publishedBefore);
    checkpoint('STOP');
    await server.finish('SIGTERM'); server = undefined;
    checkpoint('STOP_DATA');
    assert(!existsSync(owner));
    assert.deepEqual(readdirSync(staging), []);
    assert.deepEqual(identity(destination), retained);
    checkpoint('CLEANUP');
  } finally {
    if (server) await server.cleanup();
    if (legacy) await legacy.stop();
    database?.close();
    rmSync(scratch, { recursive: true, force: true });
    assert(!existsSync(scratch));
    console.log('CLEANUP_PASS');
  }
}

main().catch(() => {
  console.error(`${phase}_FAIL`);
  process.exitCode = 1;
});
