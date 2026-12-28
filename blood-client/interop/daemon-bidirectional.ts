import assert from 'node:assert/strict';
import {
  chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { Database } from 'bun:sqlite';

assert.equal(Bun.version, '1.4.2', 'use the pinned baseline Bun');
assert(process.argv[2] && process.argv[3], 'usage: bun daemon-bidirectional.ts BLOOD_CLI BLOOD_SERVER');

const scratch = mkdtempSync('/tmp/ns-bidirectional-');
const bin = join(scratch, 'bin');
mkdirSync(bin);
const cli = join(bin, 'nanosync');
copyFileSync(resolve(process.argv[2]), cli);
chmodSync(cli, 0o700);
const server = resolve(process.argv[3]);

const client = join(scratch, 'client');
const deployment = join(scratch, 'server');
const password = 'disposable bidirectional owner password';
const passwordFile = join(scratch, 'password');
const recoveryFile = join(scratch, 'recovery');
writeFileSync(passwordFile, password + '\n', { mode: 0o600 });

const env: NodeJS.ProcessEnv = {
  ...process.env, HOME: scratch, XDG_CONFIG_HOME: join(scratch, 'config'), PATH: bin,
};
delete env.NANOSYNC_PASSWORD;
delete env.NANOSYNC_RECOVERY_SECRET;
delete env.NANOSYNC_LEGACY_CLI;

const logs: string[] = [];
const secrets = [password];
const running = new Set<{ stop(): Promise<void> }>();
let phase = 'setup';
let upstream = '';
let duringDownload: (() => void) | undefined;
const proxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
  if (!upstream) return new Response('disposable server offline', { status: 503 });
  const address = new URL(request.url);
  if (request.method === 'GET' && address.pathname.startsWith('/v1/objects/chunk/')) duringDownload?.();
  return fetch(`${upstream}${address.pathname}${address.search}`, {
    method: request.method, headers: request.headers,
    body: request.method === 'GET' ? undefined : await request.arrayBuffer(),
  });
} });

async function command(args: string[], expected = 0) {
  const child = Bun.spawn([cli, ...args, '--json', '--non-interactive'], {
    env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const [exit, out, err] = await Promise.all([
    child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
  ]);
  logs.push(out, err);
  assert.equal(exit, expected, `${phase}: ${err}`);
  const result = (out || err).trim().split('\n').at(-1)!;
  return JSON.parse(result).data;
}
const owner = (args: string[]) => command(['server', ...args, '--server-dir', deployment, '--yes']);
const invoke = (args: string[], expected = 0) =>
  command(['client', ...args, '--client-dir', client], expected);
const sync = (root: string) => invoke(['sync', '--path', root]);
const pause = (root: string) => invoke(['vaults', 'pause', '--path', root]);

async function foreground(binary: string, args: string[], marker: RegExp) {
  const child = Bun.spawn([binary, ...args], {
    env, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const ready = Promise.withResolvers<string>();
  const output = (async () => {
    let text = '';
    for await (const bytes of child.stdout) {
      text += new TextDecoder().decode(bytes);
      if (text.includes('\n')) ready.resolve(text.split('\n')[0]!);
    }
    return text;
  })();
  const errors = new Response(child.stderr).text();
  const handle = { async stop() {
    if (child.exitCode === null) child.kill('SIGTERM');
    const exit = await child.exited;
    logs.push(await output, await errors);
    running.delete(handle);
    assert.equal(exit, 0, `${phase}: ${await errors}`);
    assert.equal(await errors, '');
    if (binary === cli) assert(!existsSync(join(client, 'daemon', 'control.sock')));
  } };
  running.add(handle);
  const address = await Promise.race([ready.promise, child.exited.then(async exit => {
    throw new Error(`foreground exited ${exit}: ${await errors}`);
  })]);
  assert.match(address, marker);
  return { ...handle, address };
}

function journalCounts(id: string) {
  const database = new Database(join(client, 'replicas', id, 'local.sqlite'), { readonly: true });
  try {
    return {
      heads: database.query('SELECT kind,sequence FROM heads ORDER BY kind').all() as {
        kind: string; sequence: number;
      }[],
      proposals: database.query('SELECT count(*) AS count FROM proposals').get(),
      unfinished: database.query("SELECT count(*) AS count FROM operations WHERE state<>'done'").get(),
    };
  } finally { database.close(); }
}

function alterJournal(id: string, sql: string) {
  const database = new Database(join(client, 'replicas', id, 'local.sqlite'));
  try { database.exec(sql); } finally { database.close(); }
}

function pendingPlans(id: string) {
  const database = new Database(join(client, 'replicas', id, 'local.sqlite'), { readonly: true });
  try {
    const query = "SELECT detail FROM operations WHERE kind='apply' AND state<>'done' ORDER BY id";
    return database.query(query).all();
  } finally { database.close(); }
}

try {
  await owner(['init', '--password-file', passwordFile]);
  const vault = await owner(['vaults', 'create', '--name', 'notes', '--recovery-output', recoveryFile]);
  let serving = await foreground(server,
    ['--disposable-existing', deployment, '--port', '0'], /^http:\/\/127\.0\.0\.1:\d+$/);
  upstream = serving.address;
  const url = proxy.url.href.replace(/\/$/, '');
  let daemon = await foreground(cli,
    ['client', 'daemon', '--client-dir', client], /^Client daemon listening at /);
  const add = ['connections', 'add', '--url', url, '--alias', 'home',
    '--device-name', 'bidirectional', '--wait-ms', '0'];
  const pending = await invoke([...add, '--password-file', passwordFile], 3);
  for (const name of readdirSync(join(client, 'pending'))) {
    const saved = JSON.parse(readFileSync(join(client, 'pending', name), 'utf8'));
    secrets.push(saved.token);
  }
  await owner(['devices', 'approve', '--device-id', pending.deviceId]);
  await invoke(add);
  const roots = [join(scratch, 'first'), join(scratch, 'second')];
  const bindings: { connectionId: string }[] = [];
  for (const root of roots) mkdirSync(root);
  writeFileSync(join(roots[0]!, 'note.txt'), 'base\n');
  for (const root of roots) {
    bindings.push(await invoke(['vaults', 'connect', '--server', 'home', '--vault', vault.vaultId,
      '--path', root, '--confirm-nonempty', '--recovery-file', recoveryFile]));
    await pause(root);
    await sync(root);
  }
  const first = roots[0]!, second = roots[1]!;
  phase = 'conflict';
  writeFileSync(join(first, 'note.txt'), 'local choice\n');
  writeFileSync(join(second, 'note.txt'), 'remote choice\n');
  await sync(second);
  assert.equal((await sync(first)).conflictCopies, 1);
  const copies = readdirSync(first).filter(name => !['note.txt', '.nanosync'].includes(name));
  assert.equal(copies.length, 1);
  assert.equal(readFileSync(join(first, copies[0]!), 'utf8'), 'local choice\n');
  assert.equal(readFileSync(join(first, 'note.txt'), 'utf8'), 'remote choice\n');

  phase = 'resolution';
  unlinkSync(join(first, copies[0]!));
  await sync(first);
  await daemon.stop();
  daemon = await foreground(cli,
    ['client', 'daemon', '--client-dir', client], /^Client daemon listening at /);

  phase = 'outage';
  await serving.stop();
  upstream = '';
  await invoke(['sync', '--path', first], 2);
  serving = await foreground(server,
    ['--disposable-existing', deployment, '--port', '0'], /^http:\/\/127\.0\.0\.1:\d+$/);
  upstream = serving.address;
  await sync(first);

  for (const interrupted of [false, true]) {
    phase = interrupted ? 'interrupted forward/reverse' : 'forward/reverse';
    const forward = interrupted ? 'after-restart.txt' : 'after-close.txt';
    const reverse = interrupted ? 'reverse-restart.txt' : 'reverse.txt';
    const sentinel = interrupted ? 'later-restart-sentinel.txt' : 'later-download-sentinel.txt';
    const forwardText = `first to second: ${forward}\n`;
    const reverseBytes = Buffer.from(`second to first: ${reverse}\n\0preserve plaintext\xff`, 'latin1');
    writeFileSync(join(first, forward), forwardText);
    writeFileSync(join(first, sentinel), `separate remote chunk: ${sentinel}\n`);
    const published = await sync(first);
    assert(Number.isSafeInteger(published.sequence) && published.sequence > 0);
    const secondId = bindings[1]!.connectionId;

    let injected = false;
    duringDownload = () => {
      const file = join(second, forward);
      if (!existsSync(file)) return;
      assert.equal(readFileSync(file, 'utf8'), forwardText);
      writeFileSync(join(second, reverse), reverseBytes);
      if (interrupted) {
        alterJournal(secondId, `CREATE TRIGGER regression_abort_apply BEFORE UPDATE OF state ON operations
          WHEN NEW.kind='apply' AND NEW.state='done'
            AND json_extract(NEW.detail,'$.sequence')=${published.sequence}
          BEGIN SELECT RAISE(ABORT,'fixture commit interruption'); END`);
      }
      injected = true;
      duringDownload = undefined;
    };
    await invoke(['sync', '--path', second], interrupted ? 2 : 0);
    assert(injected, 'reverse write follows a real install, before final apply verification');
    const sourceInode = lstatSync(join(second, reverse)).ino;
    if (interrupted) {
      const pending = journalCounts(bindings[1]!.connectionId);
      const accepted = pending.heads.find(head => head.kind === 'accepted')!;
      const applied = pending.heads.find(head => head.kind === 'applied')!;
      assert(accepted.sequence > applied.sequence, 'interrupted apply remains journaled');
      assert.deepEqual(readFileSync(join(second, reverse)), reverseBytes);
      const frozen = pendingPlans(secondId);
      assert(JSON.stringify(frozen).includes('local_additions'), 'addition observation is durable before commit');
      alterJournal(secondId, 'DROP TRIGGER regression_abort_apply');
      const changed = Buffer.from(reverseBytes);
      changed[0] = changed[0]! ^ 1;
      writeFileSync(join(second, reverse), changed);
      await invoke(['sync', '--path', second], 2);
      assert.deepEqual(pendingPlans(secondId), frozen,
        'changed frozen addition cannot rewrite the journal');
      assert.deepEqual(readFileSync(join(second, reverse)), changed,
        'rejection preserves changed plaintext');
      writeFileSync(join(second, reverse), reverseBytes);
      await daemon.stop();
      daemon = await foreground(cli,
        ['client', 'daemon', '--client-dir', client], /^Client daemon listening at /);
    }
    await sync(second);
    if (interrupted) await sync(second);
    assert.equal(lstatSync(join(second, reverse)).ino, sourceInode, 'local addition is never relocated');
    await sync(first);
    for (const root of roots) {
      assert.equal(readFileSync(join(root, 'note.txt'), 'utf8'), 'remote choice\n');
      assert.equal(readFileSync(join(root, forward), 'utf8'), forwardText);
      assert.deepEqual(readFileSync(join(root, reverse)), reverseBytes);
      assert(!existsSync(join(root, copies[0]!)));
    }
    for (const root of roots) await sync(root);
    const settled = bindings.map(binding => journalCounts(binding.connectionId));
    for (const journal of settled) {
      assert.deepEqual(journal.proposals, { count: 0 });
      assert.deepEqual(journal.unfinished, { count: 0 });
      assert(journal.heads.every(head => head.sequence === settled[0]!.heads[0]!.sequence));
    }
    const beforeIdle = JSON.stringify(settled);
    for (const root of roots) await sync(root);
    const afterIdle = bindings.map(binding => journalCounts(binding.connectionId));
    assert.equal(JSON.stringify(afterIdle), beforeIdle);
    console.log(JSON.stringify({ scenario: phase, injected, sourceInodePreserved: true,
      converged: true, journalsClear: true, idleStable: true }));
  }
  console.log('Blood daemon bidirectional convergence, plaintext and journal recovery passed.');
} catch (error) {
  console.error(`Failed phase: ${phase}`);
  throw error;
} finally {
  const stopped = await Promise.allSettled([...running].reverse().map(child => child.stop()));
  if (existsSync(recoveryFile)) secrets.push(readFileSync(recoveryFile, 'utf8').trim());
  for (const directory of ['servers', 'keys', 'pending']) {
    const path = join(client, directory);
    if (!existsSync(path)) continue;
    for (const name of readdirSync(path)) {
      const saved = JSON.parse(readFileSync(join(path, name), 'utf8'));
      for (const field of ['token', 'masterKey']) if (saved[field]) secrets.push(saved[field]);
    }
  }
  proxy.stop(true);
  rmSync(scratch, { recursive: true, force: true });
  for (const secret of secrets) assert(!logs.join('\n').includes(secret), 'diagnostic secret leak');
  for (const result of stopped) if (result.status === 'rejected') throw result.reason;
  assert(!existsSync(scratch), 'disposable state removed');
}
