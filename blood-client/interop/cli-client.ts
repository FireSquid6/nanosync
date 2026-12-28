import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { OWNER_GENESIS_AUTHOR_ID, parsePersistedRevisionEnvelope } from '../../packages/protocol/src/index.ts';
import {
  displayRecoverySecret, encryptManifest, generateRecoverySecret, generateVaultMasterKey,
  referenceSetMac, wrapMasterKey,
} from '../../packages/sync-core/src/index.ts';
import help from './cli-help.json';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2] && process.argv[3], 'usage: bun cli-client.ts BLOOD_CLI BLOOD_SERVER');
const scratch = mkdtempSync('/tmp/ns-cli-client-');
const bin = join(scratch, 'bin');
mkdirSync(bin);
const cli = join(bin, 'nanosync');
copyFileSync(resolve(process.argv[2]), cli);
chmodSync(cli, 0o700);
const server = resolve(process.argv[3]);

const deployment = join(scratch, 'server');
const client = join(scratch, 'client');
const password = 'disposable CLI client owner password';
const protectedPassword = join(scratch, 'password');
writeFileSync(protectedPassword, password + '\n', { mode: 0o600 });

const cleanEnv: NodeJS.ProcessEnv = { ...process.env, HOME: scratch, XDG_CONFIG_HOME: join(scratch, 'config'),
  PATH: bin, TERM: 'dumb' };
delete cleanEnv.NANOSYNC_LEGACY_CLI;
delete cleanEnv.NANOSYNC_PASSWORD;
delete cleanEnv.NANOSYNC_RECOVERY_SECRET;

const repository = resolve(import.meta.dir, '../..');
const pendingFile = (url: string) => {
  const digest = createHash('sha256').update(url).digest('hex');
  return join(client, 'pending', `${digest}.json`);
};

const running: { stop(): Promise<void> }[] = [];
let url = '';
let recovery = '';
let loseReply = false;

let holdLogin: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let loginEntered: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let submissionEntered: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let upstream = '';
const proxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
  const address = new URL(request.url);
  const path = address.pathname;
  if (path === '/v1/auth/password' && holdLogin) {
    loginEntered?.resolve();
    await holdLogin.promise;
  }
  const body = request.method === 'GET' ? undefined : new Uint8Array(await request.arrayBuffer());
  const headers = new Headers(request.headers);
  headers.delete('transfer-encoding');
  if (body !== undefined) headers.set('content-length', String(Buffer.byteLength(body)));
  const response = await fetch(`${upstream}${path}${address.search}`, {
    method: request.method, headers, body,
  });
  if (path === '/v1/auth/enrollments' && body) {
    submissionEntered?.resolve();
    if (loseReply) {
      loseReply = false;
      await response.arrayBuffer();
      return new Response('lost reply', { status: 503 });
    }
  }
  return response;
} });

async function collect(child: Bun.Subprocess<Bun.SpawnOptions.Writable, 'pipe', 'pipe'>) {
  const [exit, out, err] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  assert(!out.includes(password) && !err.includes(password), 'password must not leak');
  if (recovery) assert(!out.includes(recovery) && !err.includes(recovery), 'recovery key must not leak');
  return { exit, out, err };
}
async function command(args: string[], input?: unknown) {
  const result = await collect(Bun.spawn([server, ...args], {
    stdin: input === undefined ? 'ignore' : new Blob([JSON.stringify(input)]), stdout: 'pipe', stderr: 'pipe',
  }));
  assert.equal(result.exit, 0, result.err);
  return result.out.trim() ? JSON.parse(result.out) : undefined;
}
const owner = (operation: string, input: unknown = {}) =>
  command(['--disposable-owner', deployment], { operation, input });
function spawnClient(args: string[], root = client) {
  return Bun.spawn([cli, ...args, '--client-dir', root], {
    env: cleanEnv, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
}
const invoke = (args: string[], root = client) =>
  collect(spawnClient([...args, '--json', '--non-interactive'], root));
async function success(args: string[], root = client) {
  const result = await invoke(args, root);
  assert.equal(result.exit, 0, `${args.join(' ')}: ${result.err}`);
  const parsed = JSON.parse(result.out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.code, 'OK');
  return parsed.data;
}
async function failure(args: string[], code: string, exit = 2, root = client) {
  const result = await invoke(args, root);
  assert.equal(result.exit, exit, `${args.join(' ')}: ${result.out} ${result.err}`);
  assert.equal(result.out, '');
  const parsed = JSON.parse(result.err.trim().split('\n').at(-1)!);
  assert.deepEqual(Object.keys(parsed).sort(), ['code', 'exitCode', 'message', 'ok']);
  assert.equal(parsed.code, code, `${args.join(' ')}: ${result.err}`);
  assert.equal(parsed.exitCode, exit);
  assert.equal(parsed.ok, false);
  return parsed;
}
async function baseline(args: string[]) {
  return collect(Bun.spawn([process.execPath, 'packages/cli/src/main.ts', ...args,
    '--client-dir', client, '--json', '--non-interactive'], {
    cwd: repository, env: cleanEnv, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  }));
}
async function compare(args: string[], exact = true) {
  const expected = await baseline(args);
  const actual = await invoke(args);
  assert.equal(actual.exit, expected.exit, args.join(' '));
  const actualData = actual.out.trim() ? JSON.parse(actual.out) : '';
  const expectedData = expected.out.trim() ? JSON.parse(expected.out) : '';
  assert.deepEqual(actualData, expectedData);
  if (expected.out.trim() === '') {
    const left = JSON.parse(actual.err.trim().split('\n').at(-1)!);
    const right = JSON.parse(expected.err.trim().split('\n').at(-1)!);
    if (exact) assert.deepEqual(left, right);
    else assert.deepEqual([left.ok, left.code, left.exitCode], [right.ok, right.code, right.exitCode]);
  }
}
async function foreground(binary: string, args: string[], expected: RegExp, env = process.env) {
  const child = Bun.spawn([binary, ...args], { env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
  const ready = Promise.withResolvers<string>();
  const output = (async () => {
    let text = '';
    for await (const bytes of child.stdout) {
      text += new TextDecoder().decode(bytes);
      const line = text.split('\n')[0]!;
      if (text.includes('\n')) ready.resolve(line);
    }
    return text;
  })();
  const errors = new Response(child.stderr).text();
  const address = await Promise.race([ready.promise, child.exited.then(async exit => {
    throw new Error(`foreground exited ${exit}: ${await errors}`);
  })]);
  assert.match(address, expected);
  const handle = { address, async stop() {
    child.kill('SIGTERM');
    assert.equal(await child.exited, 0, await errors);
    assert(!(await output).includes(password));
    assert.equal(await errors, '');
  } };
  running.push(handle);
  return handle;
}

try {
  assert.deepEqual(readdirSync(bin), ['nanosync'], 'no legacy or helper binary on tested PATH');
  for (const [path, text] of Object.entries(help)) {
    const result = await collect(spawnClient([...path.split(' ').filter(Boolean), '--help', '--json']));
    assert.equal(result.exit, 0, result.err);
    assert.equal(result.out, text, `help: ${path}`);
    assert.equal(result.err, '');
  }
  for (const [args, target] of [
    [['help', 'client'], 'client'], [['client', 'help', 'connections'], 'client connections'],
    [['client', 'connections', 'help', 'add'], 'client connections add'],
  ] as const) {
    const result = await collect(spawnClient([...args]));
    assert.equal(result.exit, 0, result.err);
    assert.equal(result.out, help[target]);
  }
  for (const group of ['client', 'client connections', 'client vaults']) {
    const result = await collect(spawnClient(group.split(' ')));
    assert.equal(result.exit, 0);
    assert.equal(result.out, help[group as keyof typeof help]);
  }
  for (const args of [
    ['client', 'status', '--unknown'], ['client', 'sync', '--path'],
    ['client', 'status', '--path', '/bad'], ['client', 'status', '--json'],
    ['client', 'status', '--password', 'do-not-accept-argv-secrets'],
    ['client', 'unknown'], ['client', 'vaults', 'unknown'],
    ['client', 'status', 'extra'], ['client', 'connections', 'view', 'extra'],
    ['--path', '/bad', 'client', 'sync'],
  ]) await compare(args);
  await compare(['client', 'status']);
  await failure(['client', 'connections', 'add'], 'INPUT_REQUIRED');
  await command(['--disposable-init', deployment]);
  await owner('setup', { protocolVersion: 1, password });
  const vaultId = randomUUID(), revisionId = randomUUID(), master = generateVaultMasterKey();
  const secret = generateRecoverySecret();
  recovery = await displayRecoverySecret(secret);
  const encrypted = await encryptManifest({ version: 1, vaultId, revisionId, parents: [],
    creatingDeviceId: OWNER_GENESIS_AUTHOR_ID, entries: [{ id: randomUUID(), parentId: null, name: '', kind: 'directory' }] }, master);
  const unsigned = parsePersistedRevisionEnvelope({ protocolVersion: 1, revisionFormatVersion: 1,
    vaultId, revisionId, parents: [], creatingDeviceId: OWNER_GENESIS_AUTHOR_ID,
    createdAt: '2026-01-01T00:00:00.000Z', encryptedManifestObjectId: encrypted.reference.objectId,
    references: [encrypted.reference], referenceSetMac: '0'.repeat(64) });
  await owner('createVault', { vaultId, name: 'notes', recoveryWrap: await wrapMasterKey(master, secret, vaultId),
    genesisRevision: { ...unsigned, referenceSetMac: await referenceSetMac(unsigned, master) },
    frame: Buffer.from(encrypted.frame).toString('base64url') });
  const serverProcess = await foreground(server,
    ['--disposable-existing', deployment, '--port', '0'], /^http:\/\/127\.0\.0\.1:\d+$/);
  upstream = serverProcess.address;
  url = proxy.url.href.replace(/\/$/, '');
  const daemon = await foreground(cli,
    ['client', 'daemon', '--client-dir', client], /^Client daemon listening at /, cleanEnv);
  for (const args of [
    ['client', 'status'], ['client', 'connections', 'view'], ['client', 'vaults', 'view'],
  ]) await compare(args);

  const add = ['client', 'connections', 'add', '--url', url, '--alias', 'home',
    '--device-name', 'Blood CLI', '--wait-ms', '0'];
  await failure(add, 'INPUT_REQUIRED');
  chmodSync(protectedPassword, 0o644);
  await failure([...add, '--password-file', protectedPassword], 'OPERATION_FAILED');
  chmodSync(protectedPassword, 0o600);
  const linked = join(scratch, 'password-link');
  linkSync(protectedPassword, linked);
  await failure([...add, '--password-file', protectedPassword], 'OPERATION_FAILED');
  unlinkSync(linked);
  symlinkSync(protectedPassword, linked);
  await failure([...add, '--password-file', linked], 'OPERATION_FAILED');
  unlinkSync(linked);
  const wrongPassword = join(scratch, 'wrong-password');
  writeFileSync(wrongPassword, 'incorrect owner password\n', { mode: 0o600 });
  await failure([...add, '--password-file', wrongPassword], 'UNAUTHORIZED', 5);

  loseReply = true;
  const submitted = await invoke([...add, '--password-file', protectedPassword]);
  assert.equal(submitted.exit, 3, submitted.err);
  const first = JSON.parse(submitted.out).data;
  assert.equal(JSON.parse(submitted.out).code, 'PENDING_APPROVAL');
  assert(submitted.err.includes(`nanosync server devices approve --device-id ${first.deviceId}`));
  assert(submitted.err.includes('Verification code:'));
  assert(!submitted.err.includes('Administration:'));

  const saved = JSON.parse(readFileSync(pendingFile(url), 'utf8'));
  assert(!submitted.out.includes(saved.token) && !submitted.err.includes(saved.token));
  assert.equal((await invoke(add)).exit, 3);
  assert.equal(JSON.parse(readFileSync(pendingFile(url), 'utf8')).deviceId, saved.deviceId);
  await compare(add);
  await compare(['client', 'connections', 'view']);

  await owner('decide', { protocolVersion: 1, deviceId: first.deviceId, decision: 'deny' });
  const denied = await invoke(add);
  assert.equal(denied.exit, 4);
  assert.equal(JSON.parse(denied.out).code, 'ENROLLMENT_DENIED');
  assert.equal((await invoke(add)).exit, 4);
  await compare(add);
  const expiredState = JSON.parse(readFileSync(pendingFile(url), 'utf8'));
  writeFileSync(pendingFile(url), JSON.stringify({ ...expiredState, expiresAtMs: 1 }));
  const expired = await invoke(add);
  assert.equal(expired.exit, 4);
  assert.equal(JSON.parse(expired.out).code, 'ENROLLMENT_EXPIRED');

  const fresh = await invoke([...add, '--fresh', '--password-file', protectedPassword]);
  assert.equal(fresh.exit, 3, fresh.err);
  const newDevice = JSON.parse(fresh.out).data.deviceId;
  assert.notEqual(newDevice, first.deviceId);
  // Interruption is synchronized on submission, never on a sleep or wall-clock guess.
  submissionEntered = Promise.withResolvers<void>();
  const waitingArgs = [...add.slice(0, -1), '60000', '--json', '--non-interactive'];
  const waiting = spawnClient(waitingArgs);
  const waitingResult = collect(waiting);
  await submissionEntered.promise;
  waiting.kill('SIGINT');
  assert.equal((await waitingResult).exit, 130);
  submissionEntered = undefined;
  await success(['client', 'connections', 'view']);
  assert.equal(JSON.parse(readFileSync(pendingFile(url), 'utf8')).deviceId, newDevice);
  await owner('decide', { protocolVersion: 1, deviceId: newDevice, decision: 'approve' });
  const approved = await success(add);
  assert.equal(approved.deviceId, newDevice);
  assert(!existsSync(pendingFile(url)));
  assert.deepEqual(await success([...add, '--password-file', '/does-not-exist']), approved);
  await compare(['client', 'connections', 'view']);

  const python = Bun.which('python3');
  assert(python, 'Python 3 is required for PTY verification');
  const tty = await collect(Bun.spawn([python, join(import.meta.dir, 'cli-tty.py'), cli, client, url], {
    env: cleanEnv, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  }));
  assert.equal(tty.exit, 0, tty.err);
  console.log(tty.out.trim());
  await compare(['client', 'connections', 'remove', '--server', 'missing']);
  await compare(['client', 'vaults', 'pause', '--path', join(scratch, 'missing')]);
  await compare(['client', 'sync', '--path', join(scratch, 'missing')], false);

  const recoveryFile = join(scratch, 'recovery');
  writeFileSync(recoveryFile, recovery + '\n', { mode: 0o600 });
  const firstRoot = join(scratch, 'files-a');
  const secondRoot = join(scratch, 'files-b');
  for (const root of [firstRoot, secondRoot]) mkdirSync(root);
  writeFileSync(join(firstRoot, 'note.txt'), 'preserve original local contents\n');
  const connect = (root: string) => ['client', 'vaults', 'connect', '--server', 'home',
    '--vault', 'notes', '--path', root];
  await failure(connect(firstRoot), 'INPUT_REQUIRED');
  await failure([...connect(firstRoot), '--confirm-nonempty'], 'INPUT_REQUIRED');

  const firstBinding = await success([
    ...connect(firstRoot), '--confirm-nonempty', '--recovery-file', recoveryFile,
  ]);
  await success(['client', 'vaults', 'pause', '--path', firstRoot]);
  const secondBinding = await success(connect(secondRoot));
  assert.notEqual(firstBinding.connectionId, secondBinding.connectionId);
  await success(['client', 'vaults', 'pause', '--path', secondRoot]);
  await compare(['client', 'vaults', 'view']);
  await compare(['client', 'status']);

  await success(['client', 'sync', '--path', firstRoot]);
  await success(['client', 'sync', '--path', secondRoot]);
  assert.equal(readFileSync(join(secondRoot, 'note.txt'), 'utf8'), 'preserve original local contents\n');
  await failure(['client', 'connections', 'remove', '--server', 'home', '--yes'], 'CONNECTION_IN_USE');

  writeFileSync(join(firstRoot, 'unscanned.txt'), 'unsynced work must survive\n');
  await failure(['client', 'vaults', 'disconnect', '--path', firstRoot, '--yes'], 'OPERATION_FAILED');
  assert(existsSync(join(firstRoot, '.nanosync')));
  await success(['client', 'vaults', 'disconnect', '--path', firstRoot, '--force']);
  assert.equal(readFileSync(join(firstRoot, 'unscanned.txt'), 'utf8'), 'unsynced work must survive\n');

  await owner('deleteVault', { vaultId, confirmDelete: vaultId });
  await failure(['client', 'sync', '--path', secondRoot], 'VAULT_DELETED', 5);
  assert.equal(readFileSync(join(secondRoot, 'note.txt'), 'utf8'), 'preserve original local contents\n');
  await compare(['client', 'sync', '--path', secondRoot]);

  await success(['client', 'vaults', 'disconnect', '--path', secondRoot]);
  await success(['client', 'connections', 'remove', '--server', 'home']);
  assert(existsSync(join(secondRoot, 'note.txt')));
  await daemon.stop();
  running.splice(running.indexOf(daemon), 1);

  const service = await success(['client', 'daemon', '--make-systemd']);
  assert.equal(service.enableCommand, 'systemctl --user enable --now nanosync.service');
  assert.equal(service.changed, true);
  assert.equal((await success(['client', 'daemon', '--make-systemd'])).changed, false);
  assert(readFileSync(service.unitPath, 'utf8').includes(' client daemon "--client-dir"'));
  writeFileSync(service.unitPath, 'custom unit\n');
  await failure(['client', 'daemon', '--make-systemd'], 'OPERATION_FAILED');
  assert.equal(readFileSync(service.unitPath, 'utf8'), 'custom unit\n');

  // Initial login cancellation does not publish a pending identity after the client exits.
  const cancelledRoot = join(scratch, 'cancelled');
  const cancelDaemon = await foreground(cli,
    ['client', 'daemon', '--client-dir', cancelledRoot], /^Client daemon listening at /, cleanEnv);
  loginEntered = Promise.withResolvers<void>();
  holdLogin = Promise.withResolvers<void>();
  const initialArgs = [...add, '--password-file', protectedPassword, '--json', '--non-interactive'];
  const initial = spawnClient(initialArgs, cancelledRoot);
  const initialResult = collect(initial);
  await loginEntered.promise;
  initial.kill('SIGINT');
  assert.equal((await initialResult).exit, 130);
  // A subsequent serialized status RPC is the cancellation completion barrier.
  await success(['client', 'status'], cancelledRoot);
  assert(!existsSync(join(cancelledRoot, 'pending')));
  holdLogin.resolve(); holdLogin = undefined;
  await cancelDaemon.stop(); running.splice(running.indexOf(cancelDaemon), 1);
  console.log('Blood CLI client parity, enrollment/recovery, two-replica sync, safety guards, '
    + 'and service setup passed with legacy/helper executables absent.');
} finally {
  holdLogin?.resolve();
  for (const process of running.reverse()) await process.stop();
  proxy.stop(true);
  rmSync(scratch, { recursive: true, force: true });
}
