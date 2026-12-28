import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync,
  renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { ClientLocal, type HydrationIntent } from '../../packages/client-local/src/index.ts';
import { manifestPaths, planRestore, restoreReferences } from '../../packages/sync-core/src/history.ts';
import type { HttpRemote } from '../../packages/sync-core/src/remote.ts';

type Saved = { baseUrl: string; token: string; vaultId: string; deviceId: string; masterKey: string };

export async function coreHydration(
  remote: HttpRemote, saved: Saved, master: Uint8Array, scratch: string,
  probe: (input: object, mode: string) => Promise<unknown>,
) {
  const root = join(scratch, 'hydration-worktree');
  mkdirSync(root, { mode: 0o700 });
  const fixture = {
    base_url: saved.baseUrl, token: saved.token, vault_id: saved.vaultId, device_id: saved.deviceId,
    master_hex: saved.masterKey, journal_dir: `${root}-journal`, merge_id: randomUUID(),
    published_worktree: root, stale_worktree: root, target_path: 'Hydration/file.txt', historical_id: '',
  };
  const path = join(root, fixture.target_path);
  const original = 'historical executable bytes\n';
  const edited = 'newer executable content\n';
  const run = async (mode: string, overrides: object = {}) => {
    assert.equal(await probe({ ...fixture, merge_id: randomUUID(), ...overrides }, mode), true, mode);
  };
  function local<T>(action: (state: ClientLocal) => T): T {
    const state = new ClientLocal(fixture.journal_dir, saved.vaultId, saved.deviceId);
    try { return action(state); } finally { state.close(); }
  }
  function database<T>(action: (state: Database) => T): T {
    const state = new Database(join(fixture.journal_dir, 'local.sqlite'));
    try { return action(state); } finally { state.close(); }
  }
  const entry = () => local(state => state.entries().find(item => item.path === fixture.target_path)!);
  function assertHydration(hydration: 'evicted' | 'downloaded', intent?: string) {
    assert.equal(entry().hydration, hydration);
    assert.equal(local(state => state.pendingHydration()?.id), intent);
    const identity = database(state => state.query<{ device: string; inode: string }, [string]>(
      'SELECT device,inode FROM file_identity WHERE entry_id=?',
    ).get(entry().id));
    if (hydration === 'evicted') assert.equal(identity, null);
    else {
      const stat = lstatSync(path);
      assert.deepEqual(identity, { device: String(stat.dev), inode: String(stat.ino) });
    }
  }
  function legacyIntent(direction: 'evict' | 'download'): HydrationIntent {
    return local(state => {
      const current = state.entries().find(item => item.path === fixture.target_path)!;
      const anchor = lstatSync(root), file = direction === 'evict' ? lstatSync(path) : null;
      const intent: HydrationIntent = {
        id: randomUUID(), entryId: current.id, revision: current.revision!,
        sequence: state.head('applied').sequence,
        direction, rootDevice: String(anchor.dev), rootInode: String(anchor.ino),
        fileDevice: file ? String(file.dev) : null,
        fileInode: file ? String(file.ino) : null,
      };
      state.beginHydration(intent);
      return intent;
    });
  }
  const stagePath = (intent: HydrationIntent) => join(root, `.nanosync-hydrate-${intent.id}`);
  function flushCache() {
    const chunks = join(fixture.journal_dir, 'chunks');
    for (const name of readdirSync(chunks)) rmSync(join(chunks, name));
    database(state => state.exec('DELETE FROM chunks'));
  }

  // Initialize using the original TypeScript ledger, then let Blood populate and publish it.
  local(state => assert.equal(state.pragmas().version, 7));
  await run('history-sync');
  mkdirSync(join(root, 'Hydration'), { mode: 0o700 });
  writeFileSync(path, original, { mode: 0o700 });
  writeFileSync(join(root, 'Hydration/empty.txt'), '', { mode: 0o600 });
  await run('history-sync');
  const historicalHead = await remote.head();
  assert(historicalHead.revisionId);
  const historical = await remote.manifest(historicalHead.revisionId, master);
  const historicalFile = manifestPaths(historical.manifest).get(fixture.target_path)!;
  const historicalEmpty = manifestPaths(historical.manifest).get('Hydration/empty.txt')!;

  const evictionId = randomUUID();
  await run('hydration-begin-evict', { merge_id: evictionId });
  writeFileSync(path, 'edited after durable eviction intent\n');
  await run('hydration-refused');
  assert.equal(readFileSync(path, 'utf8'), 'edited after durable eviction intent\n');
  assert.equal(local(state => state.pendingHydration()?.id), evictionId);
  writeFileSync(path, original);
  unlinkSync(path); // Simulate a process exit after unlink but before the SQLite transaction.
  await run('history-sync');
  assertHydration('evicted');
  assert.equal(existsSync(path), false);
  assert.deepEqual(await remote.head(), historicalHead);
  await run('hydration-evict-refused');
  writeFileSync(path, 'occupied before download');
  await run('hydration-download-refused');
  assert.equal(readFileSync(path, 'utf8'), 'occupied before download');
  unlinkSync(path);

  const partial = legacyIntent('download');
  writeFileSync(stagePath(partial), 'partial', { mode: 0o600 });
  await run('hydration-recover');
  assertHydration('downloaded');
  assert.equal(readFileSync(path, 'utf8'), original);
  assert.equal(lstatSync(path).mode & 0o777, 0o700);
  assert.equal(existsSync(stagePath(partial)), false);
  assert(database(state => state.query('SELECT * FROM suppression WHERE operation_id=?').get(partial.id)));

  // Missing remote ciphertext must block eviction before intent or unlink, even with a warm cache.
  const missingProxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/v1/objects/presence') {
      const body = await request.json() as { objectType: string; objectIds: string[] };
      return Response.json({ protocolVersion: 1, objectType: body.objectType,
        objects: body.objectIds.map(objectId => ({ objectId, present: false })) });
    }
    return fetch(new URL(url.pathname + url.search, saved.baseUrl), request);
  } });
  const pendingEviction = randomUUID();
  try {
    await run('hydration-evict-refused', { base_url: missingProxy.url.origin });
    assertHydration('downloaded');
    await run('hydration-begin-evict', { merge_id: pendingEviction });
    await run('hydration-refused', { base_url: missingProxy.url.origin });
  } finally { await missingProxy.stop(true); }
  assertHydration('downloaded', pendingEviction);
  assert.equal(readFileSync(path, 'utf8'), original);
  await run('hydration-recover');
  assertHydration('evicted');
  flushCache();
  let raced = false;
  const racingProxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
    const url = new URL(request.url);
    if (!raced && request.method === 'GET' && url.pathname.includes(historicalFile.chunks![0]!.objectId)) {
      raced = true;
      writeFileSync(path, 'racing user file\n', { flag: 'wx', mode: 0o600 });
    }
    return fetch(new URL(url.pathname + url.search, saved.baseUrl), request);
  } });
  try { await run('hydration-download-refused', { base_url: racingProxy.url.origin }); }
  finally { await racingProxy.stop(true); }
  assert.equal(raced, true);
  assert.equal(readFileSync(path, 'utf8'), 'racing user file\n');
  const interrupted = local(state => state.pendingHydration()!);
  assert(interrupted);
  assert.equal(readFileSync(stagePath(interrupted), 'utf8'), original);
  await run('hydration-refused');
  unlinkSync(path);
  await run('hydration-recover');
  assertHydration('downloaded');

  await run('hydration-evict');
  const linked = legacyIntent('download');
  writeFileSync(stagePath(linked), original, { mode: 0o700 });
  linkSync(stagePath(linked), path);
  const linkedInode = lstatSync(path).ino;
  await run('history-sync');
  assertHydration('downloaded');
  assert.equal(lstatSync(path).ino, linkedInode);
  assert.equal(lstatSync(path).nlink, 1);
  assert.equal(existsSync(stagePath(linked)), false);

  await run('hydration-evict');
  const movedRoot = legacyIntent('download');
  renameSync(root, `${root}-moved`);
  mkdirSync(root, { mode: 0o700 });
  await run('hydration-refused');
  assert.equal(existsSync(stagePath(movedRoot)), false);
  rmSync(root, { recursive: true });
  renameSync(`${root}-moved`, root);
  const sentinel = join(scratch, 'hydration-sentinel');
  writeFileSync(sentinel, 'do not follow or delete', { mode: 0o600 });
  symlinkSync(sentinel, stagePath(movedRoot));
  await run('hydration-refused');
  assert.equal(readFileSync(sentinel, 'utf8'), 'do not follow or delete');
  unlinkSync(stagePath(movedRoot));
  writeFileSync(path, original, { mode: 0o700 }); // Legacy crash after stage cleanup, before finishHydration.
  await run('hydration-recover');
  assertHydration('downloaded');
  assert.deepEqual(await remote.head(), historicalHead);

  // Resume an old-head eviction first, then pull its authenticated newer descendant without materializing it.
  legacyIntent('evict');
  const next = { ...historical.manifest, revisionId: randomUUID(), parents: [historicalHead.revisionId] };
  const nextReply = await remote.publish(
    next, historical.revision.references.filter(ref => ref.objectType === 'chunk'), [],
    master, historicalHead.revisionId, '2026-01-06T00:00:00.000Z',
  );
  assert.equal(nextReply.status, 'accepted');
  await run('history-sync');
  assertHydration('evicted');
  assert.equal(existsSync(path), false);
  await run('hydration-download');
  await run('hydration-evict', { target_path: 'Hydration/empty.txt' });
  await run('hydration-download', { target_path: 'Hydration/empty.txt' });
  assert.equal(readFileSync(join(root, 'Hydration/empty.txt'), 'utf8'), '');

  writeFileSync(path, edited);
  await run('history-sync');
  const beforeRestore = await remote.head();
  const restoreId = randomUUID();
  await run('restore-file-freeze', { merge_id: restoreId, historical_id: historicalHead.revisionId });
  const frozen = local(state => state.proposal()!);
  assert.equal(frozen.request.proposedRevision.revisionId, restoreId);
  assert.deepEqual(local(state => state.restoreProposal()), {
    revision: restoreId, baseRevision: beforeRestore.revisionId,
  });
  const manifestReference = frozen.request.proposedRevision.references.find(ref =>
    ref.objectId === frozen.request.proposedRevision.encryptedManifestObjectId)!;
  await remote.upload(
    { reference: manifestReference, frame: frozen.encryptedManifestFrame },
    saved.vaultId, frozen.request.idempotencyKey,
  );
  assert.equal((await remote.advance(frozen.request)).status, 'accepted'); // Lost response: local journal remains prepared.
  assert.equal(local(state => state.proposal()!.state), 'prepared');
  const replayed: string[] = [];
  const replayProxy = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
    const url = new URL(request.url);
    const body = request.method === 'POST' ? await request.text() : undefined;
    if (url.pathname === '/v1/head/advance') replayed.push(body!);
    return fetch(new URL(url.pathname + url.search, saved.baseUrl), {
      method: request.method, headers: request.headers, body,
    });
  } });
  try { await run('history-sync', { base_url: replayProxy.url.origin }); }
  finally { await replayProxy.stop(true); }
  assert.deepEqual(replayed, [JSON.stringify(frozen.request)]);
  assert.deepEqual(await remote.head(), { revisionId: restoreId, sequence: beforeRestore.sequence + 1 });
  assert.equal(readFileSync(path, 'utf8'), original);
  assert.equal(entry().id, historicalFile.id);
  assert.equal(local(state => state.restoreProposal()), null);
  await run('import-idle');

  // Whole-tree restore uses the same durable apply journal. Abort its final DB update after filesystem mutation.
  writeFileSync(path, edited);
  unlinkSync(join(root, 'Hydration/empty.txt'));
  writeFileSync(join(root, 'Hydration/new.txt'), 'remove this new live entry\n', { mode: 0o600 });
  await run('history-sync');
  const treeBase = await remote.head();
  const treeId = randomUUID();
  await run('restore-tree-freeze', { historical_id: historicalHead.revisionId, merge_id: treeId });
  await run('restore-apply-interrupted');
  assert.equal(local(state => state.head('applied').revisionId), treeBase.revisionId);
  assert.equal(local(state => state.restoreProposal()!.revision), treeId);
  assert.equal(local(state => state.proposal()!.state), 'accepted');
  assert.equal(readFileSync(path, 'utf8'), original);

  await run('history-sync');
  assert.equal(readFileSync(path, 'utf8'), original);
  assert.equal(readFileSync(join(root, 'Hydration/empty.txt'), 'utf8'), '');
  assert.equal(existsSync(join(root, 'Hydration/new.txt')), false);
  const treeHead = await remote.head();
  assert.deepEqual(treeHead, { revisionId: treeId, sequence: treeBase.sequence + 1 });
  const tree = await remote.manifest(treeId, master);
  const restoredEmpty = manifestPaths(tree.manifest).get('Hydration/empty.txt')!;
  assert.notEqual(restoredEmpty.id, historicalEmpty.id);
  assert.equal(tree.manifest.entries.find(item => item.id === historicalEmpty.id)?.kind, 'tombstone');
  assert.equal(local(state => state.restoreProposal()), null);
  await run('import-idle');

  async function freezeLegacy(current: Awaited<ReturnType<HttpRemote['manifest']>>) {
    const base = current.manifest.revisionId;
    const planned = planRestore(
      current.manifest, historical.manifest, fixture.target_path, randomUUID(), saved.deviceId, base,
    );
    const references = await restoreReferences(planned, [
      { manifest: current.manifest, envelope: current.revision },
      { manifest: historical.manifest, envelope: historical.revision },
    ], master);
    const stopped = new Error('fixture stops after legacy freeze');
    await assert.rejects(remote.publish(
      planned, references, [], master, base, '2026-01-06T00:00:00.000Z', (request, frame) => {
        local(state => state.freezeRestoreProposal(request, frame, base));
        throw stopped;
      },
    ), error => error === stopped);
    return planned.revisionId;
  }

  // Both accepted and stale TypeScript-frozen restores must retain their restore classification.
  writeFileSync(path, edited);
  await run('history-sync');
  const legacyBase = await remote.head();
  assert(legacyBase.revisionId);
  const legacyId = await freezeLegacy(await remote.manifest(legacyBase.revisionId, master));
  await run('history-sync');
  assert.equal(readFileSync(path, 'utf8'), original);
  assert.deepEqual(await remote.head(), { revisionId: legacyId, sequence: legacyBase.sequence + 1 });
  assert.equal(local(state => state.restoreProposal()), null);

  const legacyRestored = await remote.manifest(legacyId, master);
  await freezeLegacy(legacyRestored);
  const ahead = { ...legacyRestored.manifest, revisionId: randomUUID(), parents: [legacyId] };
  const aheadReply = await remote.publish(
    ahead, legacyRestored.revision.references.filter(ref => ref.objectType === 'chunk'), [],
    master, legacyId, '2026-01-06T00:00:00.000Z',
  );
  assert.equal(aheadReply.status, 'accepted');
  await run('restore-stale');
  assert.equal(local(state => state.restoreProposal()), null);
  assert.equal(local(state => state.proposal()), null);
  assert.equal(readFileSync(path, 'utf8'), original);
  await run('history-sync');
  assert.equal((await remote.head()).revisionId, ahead.revisionId);
  assert.equal(local(state => state.pragmas().version), 7);
  console.log('core-hydration: legacy intents/stages, durable eviction, no-clobber downloads, ' +
    'exact restore replay, stale refusal and interrupted apply passed');
}
