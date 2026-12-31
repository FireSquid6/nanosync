import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { manifestPaths } from '../../packages/sync-core/src/history.ts';
import type { HttpRemote } from '../../packages/sync-core/src/remote.ts';
import type { AdvanceHeadRequest } from '../../packages/protocol/src/envelopes.ts';

type Saved = { baseUrl: string; token: string; vaultId: string; deviceId: string; masterKey: string };
type Replica = ReturnType<typeof replica>;
type Proposal = {
  request_json: string; manifest: Uint8Array; state: string; accepted_sequence: number | null;
};
type Apply = { id: string; state: string; detail: string };
type Plan = { format?: string; path?: string; stage?: string; children?: string[]; quarantined?: boolean };

function replica(saved: Saved, scratch: string, name: string) {
  const root = join(scratch, `recovery-${name}`);
  mkdirSync(root, { mode: 0o700 });
  return {
    base_url: saved.baseUrl, token: saved.token, vault_id: saved.vaultId, device_id: saved.deviceId,
    master_hex: saved.masterKey, journal_dir: `${root}-journal`, merge_id: randomUUID(),
    published_worktree: root, stale_worktree: root,
  };
}

function local<T>(input: Replica, inspect: (database: Database) => T): T {
  const database = new Database(join(input.journal_dir, 'local.sqlite'), { readonly: true });
  try { return inspect(database); } finally { database.close(); }
}

function frozen(input: Replica) {
  const result = local(input, database => database.query<Proposal, []>(
    'SELECT request_json,manifest,state,accepted_sequence FROM proposals',
  ).get());
  assert(result);
  return result;
}

function applies(input: Replica) {
  return local(input, database => database.query<Apply, []>(
    "SELECT id,state,detail FROM operations WHERE kind='apply' ORDER BY id",
  ).all()).map(row => {
    const detail = JSON.parse(row.detail) as { revision: string; plan?: string };
    return { ...row, revision: detail.revision, plan: JSON.parse(detail.plan ?? '{}') as Plan };
  });
}

function heads(input: Replica) {
  return local(input, database => database.query<{ kind: string; revision: string; sequence: number }, []>(
    'SELECT * FROM heads ORDER BY kind',
  ).all());
}

function inventory(input: Replica) {
  return local(input, database => ['entries', 'file_identity', 'ignored_entries']
    .map(table => database.query(`SELECT * FROM ${table} ORDER BY 1`).all()));
}

function journal(input: Replica) {
  return local(input, database => [
    'heads', 'entries', 'file_identity', 'ignored_entries', 'suppression', 'operations',
    'proposals', 'restores', 'hydration', 'conflicts',
  ].map(table => database.query(`SELECT * FROM ${table} ORDER BY 1`).all()));
}

function schema(input: Replica) {
  return local(input, database => [
    database.query('SELECT * FROM migrations ORDER BY version').all(),
    database.query('SELECT type,name,sql FROM sqlite_schema ORDER BY type,name').all(),
    database.query('PRAGMA user_version').get(),
  ]);
}

function clean(input: Replica) {
  local(input, database => {
    for (const table of ['proposals', 'restores', 'hydration']) {
      assert.deepEqual(database.query(`SELECT * FROM ${table}`).all(), [], table);
    }
    assert.deepEqual(database.query(
      "SELECT id FROM operations WHERE kind IN ('apply','merge') AND state<>'done'",
    ).all(), []);
  });
  for (const operation of applies(input)) {
    if (operation.plan.format?.startsWith('blood-remove-')) {
      assert(!existsSync(join(input.journal_dir, operation.id)), 'quarantine must be cleaned');
    }
    if (operation.plan.stage) {
      assert(!existsSync(join(input.journal_dir, operation.plan.stage)), 'install stage must be cleaned');
    }
  }
  assert.deepEqual(readdirSync(input.journal_dir).filter(name =>
    name !== 'chunks' && !['local.sqlite', 'local.sqlite-wal', 'local.sqlite-shm'].includes(name)), []);
}

export async function coreRecovery(
  remote: HttpRemote, saved: Saved, master: Uint8Array, scratch: string,
  probe: (input: object, mode: string) => Promise<unknown>,
  crash: (input: object, mode: string, boundary?: Promise<void>) => Promise<void>,
) {
  const publisher = replica(saved, scratch, 'publisher');
  assert.equal(await probe(publisher, 'history-sync'), true);
  const root = publisher.published_worktree;
  mkdirSync(join(root, 'Recovery', 'old'), { recursive: true, mode: 0o700 });
  writeFileSync(join(root, 'Recovery', 'old', 'edited.txt'), 'original moved file\n');
  writeFileSync(join(root, 'Recovery', 'old', 'keep.txt'), 'unchanged moved child\n');
  writeFileSync(join(root, 'Recovery', 'stationary.txt'), 'original stationary file\n');
  assert.equal(await probe({ ...publisher, merge_id: randomUUID() }, 'history-sync'), true);
  const base = await remote.head();

  const modes = ['extract', 'installed', 'commit', 'cleanup'] as const;
  const receivers = await Promise.all(modes.map(async mode => {
    const input = replica(saved, scratch, mode);
    assert.equal(await probe(input, 'history-sync'), true);
    return {
      input, ledger: schema(input), before: inventory(input),
      keep: lstatSync(join(input.published_worktree, 'Recovery/old/keep.txt')),
    };
  }));

  renameSync(join(root, 'Recovery', 'old'), join(root, 'Recovery', 'new'));
  writeFileSync(join(root, 'Recovery', 'new', 'edited.txt'), 'edited and moved file\n');
  writeFileSync(join(root, 'Recovery', 'stationary.txt'), 'replaced stationary file\n');
  assert.equal(await probe({ ...publisher, merge_id: randomUUID() }, 'history-sync'), true);
  const target = await remote.head();
  assert.equal(target.sequence, base.sequence + 1);
  assert(target.revisionId);
  const accepted = await remote.manifest(target.revisionId, master);

  for (const [index, mode] of modes.entries()) {
    const { input, ledger, keep, before } = receivers[index]!;
    await crash(input, `recovery-${mode}`);
    assert.deepEqual(schema(input), ledger, 'crash probes must not alter the persistent schema');
    const durable = heads(input);
    assert.equal(durable.find(head => head.kind === 'accepted')?.revision, target.revisionId);
    assert.equal(durable.find(head => head.kind === 'applied')?.revision,
      mode === 'cleanup' ? target.revisionId : base.revisionId);
    if (mode !== 'cleanup') assert.deepEqual(inventory(input), before, 'uncommitted inventory must roll back');

    const operations = applies(input).filter(operation => operation.revision === target.revisionId);
    const backup = operations.find(operation => operation.plan.path === 'Recovery/old/edited.txt');
    assert(backup);
    const backupPath = join(input.journal_dir, backup.id);
    assert.equal(readFileSync(backupPath, 'utf8'), 'original moved file\n');
    if (mode === 'extract') assert.equal(backup.plan.quarantined, undefined);
    if (mode === 'installed') {
      assert.equal(operations.find(operation => operation.plan.format === 'blood-stationary-apply-v1')
        ?.plan.children, undefined);
    }
    if (mode === 'commit') {
      assert(operations.find(operation => operation.plan.format === 'blood-stationary-apply-v1')?.plan.children);
    }
    if (mode === 'cleanup') assert(operations.every(operation => operation.state === 'done'));

    const parent = mode === 'extract' ? 'old' : 'new';
    const destination = join(input.published_worktree, 'Recovery', parent, 'edited.txt');
    const obstruction = mode === 'cleanup' ? backupPath : destination;
    const held = join(scratch, `recovery-held-${mode}`);
    if (mode !== 'extract') renameSync(obstruction, held);
    writeFileSync(obstruction, 'unexpected local data: never overwrite or unlink\n');
    assert.equal(await probe(input, 'recovery-apply-blocked'), true, mode);
    assert.equal(readFileSync(obstruction, 'utf8'), 'unexpected local data: never overwrite or unlink\n');
    assert.deepEqual(heads(input), durable);
    assert.deepEqual(await remote.head(), target);
    if (mode !== 'cleanup') assert.equal(readFileSync(backupPath, 'utf8'), 'original moved file\n');

    renameSync(obstruction, join(scratch, `recovery-preserved-${mode}`));
    if (mode !== 'extract') renameSync(held, obstruction);
    assert.equal(await probe(input, 'layout-pull'), true, `restart ${mode}`);
    clean(input);

    const stable = journal(input);
    assert.equal(await probe(input, 'import-idle'), true);
    assert.deepEqual(journal(input), stable);
    clean(input);

    const moved = lstatSync(join(input.published_worktree, 'Recovery/new/keep.txt'));
    assert.equal(moved.ino, keep.ino);
    assert.equal(moved.dev, keep.dev);
    for (const [path, entry] of manifestPaths(accepted.manifest)) {
      if (entry.kind !== 'file' || path === 'Nested/wrong-digest.txt') continue;
      const bytes = readFileSync(join(input.published_worktree, path));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, path);
    }
    assert.deepEqual(schema(input), ledger);
  }

  // Hold requests/replies, not clocks: the owner kills only after this handler reaches the boundary.
  async function crashRequest(input: Replica, path: string, afterAcceptance = false, forceManifest = false) {
    const ready = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let captured: Buffer | undefined;
    let reply: unknown;
    const proxy = Bun.serve({
      hostname: '127.0.0.1', port: 0,
      async fetch(request) {
        const url = new URL(request.url);
        const body = request.method === 'GET' ? undefined : Buffer.from(await request.arrayBuffer());
        if (forceManifest && url.pathname === '/v1/objects/presence') {
          const query = JSON.parse(body!.toString()) as { objectType: string; objectIds: string[] };
          if (query.objectType === 'manifest') {
            return Response.json({ protocolVersion: 1, objectType: 'manifest',
              objects: query.objectIds.map(objectId => ({ objectId, present: false })) });
          }
        }
        if (url.pathname === path) {
          captured = body;
          let response: Response | undefined;
          if (afterAcceptance) {
            response = await fetch(`${saved.baseUrl}${url.pathname}`, {
              method: request.method, headers: request.headers, body,
            });
            reply = await response.clone().json();
          }
          ready.resolve();
          await release.promise;
          return response ?? new Response('owned probe killed', { status: 503 });
        }
        return fetch(`${saved.baseUrl}${url.pathname}`, {
          method: request.method, headers: request.headers, body,
        });
      },
    });
    try {
      await crash({ ...input, base_url: proxy.url.origin }, 'history-sync', ready.promise);
      assert(captured, 'the expected frozen request must reach the server');
      return { body: captured, reply };
    } finally {
      release.resolve();
      await proxy.stop(true);
    }
  }

  const proposer = replica(saved, scratch, 'proposal');
  assert.equal(await probe(proposer, 'history-sync'), true);
  const proposalLedger = schema(proposer);
  const proposalPath = join(proposer.published_worktree, 'Recovery', 'proposal.txt');
  writeFileSync(proposalPath, 'frozen local proposal\n');
  const inode = lstatSync(proposalPath).ino;
  const beforeProposal = await remote.head();

  const first = await crashRequest(proposer, '/v1/head/advance');
  const proposal = frozen(proposer);
  assert.equal(proposal.state, 'prepared');
  assert.equal(proposal.accepted_sequence, null);
  assert.equal(first.body.toString(), proposal.request_json);
  assert.deepEqual(await remote.head(), beforeProposal);

  const request = JSON.parse(proposal.request_json) as AdvanceHeadRequest;
  const upload = await crashRequest(proposer,
    `/v1/objects/manifest/${request.proposedRevision.encryptedManifestObjectId}`, false, true);
  assert.deepEqual(upload.body, Buffer.from(proposal.manifest),
    'recovery must upload the exact frozen frame');
  assert.deepEqual(frozen(proposer), proposal);

  const lost = await crashRequest(proposer, '/v1/head/advance', true);
  assert.equal(lost.body.toString(), proposal.request_json,
    'recovery must replay exact frozen request bytes');
  assert.equal((lost.reply as { status: string }).status, 'accepted');
  const published = await remote.head();
  assert.equal(published.revisionId, proposer.merge_id);
  assert.equal(published.sequence, beforeProposal.sequence + 1);
  assert.deepEqual(frozen(proposer), proposal, 'lost acceptance must leave the local freeze untouched');

  const repeated = await crashRequest(proposer, '/v1/head/advance', true);
  assert.equal(repeated.body.toString(), proposal.request_json);
  assert.equal((repeated.reply as { status: string }).status, 'alreadyAccepted');
  assert.deepEqual(frozen(proposer), proposal);
  assert.deepEqual(await remote.head(), published);

  const unexpected = join(proposer.published_worktree, 'unexpected-after-proposal.txt');
  writeFileSync(unexpected, 'preserve proposal obstruction\n');
  assert.equal(await probe(proposer, 'recovery-proposal-blocked'), true);
  assert.equal(readFileSync(unexpected, 'utf8'), 'preserve proposal obstruction\n');
  const remembered = frozen(proposer);
  assert.equal(remembered.state, 'accepted');
  assert.equal(remembered.request_json, proposal.request_json);
  assert.deepEqual(remembered.manifest, proposal.manifest);
  assert.equal(heads(proposer).find(head => head.kind === 'applied')?.revision,
    beforeProposal.revisionId);

  renameSync(unexpected, join(scratch, 'recovery-preserved-proposal'));
  assert.equal(await probe(proposer, 'history-sync'), true);
  assert.equal(lstatSync(proposalPath).ino, inode);
  assert.equal(readFileSync(proposalPath, 'utf8'), 'frozen local proposal\n');
  clean(proposer);

  const proposalDone = journal(proposer);
  assert.equal(await probe(proposer, 'import-idle'), true);
  assert.deepEqual(journal(proposer), proposalDone);
  assert.deepEqual(await remote.head(), published);
  assert.deepEqual(schema(proposer), proposalLedger);

  const stale = replica(saved, scratch, 'stale');
  assert.equal(await probe(stale, 'history-sync'), true);
  writeFileSync(join(stale.published_worktree, 'Recovery/offline.txt'), 'offline frozen branch\n');
  await crashRequest(stale, '/v1/head/advance');
  const staleProposal = frozen(stale);

  assert.equal(await probe({ ...publisher, merge_id: randomUUID() }, 'history-sync'), true);
  writeFileSync(join(root, 'Recovery/remote.txt'), 'remote concurrent branch\n');
  assert.equal(await probe({ ...publisher, merge_id: randomUUID() }, 'history-sync'), true);
  const concurrent = await remote.head();

  await crash(stale, 'recovery-stale');
  assert.deepEqual(frozen(stale), staleProposal);
  assert.deepEqual(await remote.head(), concurrent);

  assert.equal(await probe({ ...stale, merge_id: randomUUID() }, 'history-sync'), true);
  const merged = await remote.head();
  assert.equal(merged.sequence, concurrent.sequence + 1);
  assert.equal(readFileSync(join(stale.published_worktree, 'Recovery/offline.txt'), 'utf8'),
    'offline frozen branch\n');
  assert.equal(readFileSync(join(stale.published_worktree, 'Recovery/remote.txt'), 'utf8'),
    'remote concurrent branch\n');
  clean(stale);

  // The first idle pass authenticates the head this replica just published.
  assert.equal(await probe(stale, 'import-idle'), true);
  assert.equal(heads(stale).find(head => head.kind === 'observed')?.revision, merged.revisionId);
  const staleDone = journal(stale);
  assert.equal(await probe(stale, 'import-idle'), true);
  assert.deepEqual(journal(stale), staleDone);
  assert.deepEqual(await remote.head(), merged);
  assert.equal(await probe({ ...publisher, merge_id: randomUUID() }, 'history-sync'), true);
  assert.equal(readFileSync(join(root, 'Recovery/offline.txt'), 'utf8'), 'offline frozen branch\n');

  console.log('core-recovery: SIGKILL at edited-move extraction, install, apply commit/cleanup, frozen-frame ' +
    'upload, lost acceptance and stale-branch recovery; exact replay, local-data refusal, ' +
    'convergence and cleanup passed.');
}
