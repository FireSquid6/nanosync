import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { encryptChunk } from '../../packages/sync-core/src/index.ts';
import { manifestPaths } from '../../packages/sync-core/src/history.ts';
import type { HttpRemote } from '../../packages/sync-core/src/remote.ts';
import type { ManifestV1 } from '../../packages/sync-core/src/manifest.ts';

type Saved = { baseUrl: string; token: string; vaultId: string; deviceId: string; masterKey: string };

function journalState(directory: string) {
  const database = new Database(join(directory, 'local.sqlite'), { readonly: true });
  try {
    return ['heads', 'proposals', 'operations', 'entries', 'file_identity', 'conflicts']
      .map(table => database.query(`SELECT * FROM ${table} ORDER BY 1`).all());
  } finally {
    database.close();
  }
}

function files(root: string): [string, string][] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => {
      const path = join(entry.parentPath, entry.name);
      return [path.slice(root.length + 1), readFileSync(path).toString('hex')] as [string, string];
    }).sort(([left], [right]) => left.localeCompare(right));
}

export async function coreHistory(
  remote: HttpRemote, saved: Saved, master: Uint8Array, scratch: string,
  probe: (input: object, mode: string) => Promise<unknown>,
) {
  const priorHead = await remote.head();
  assert(priorHead.revisionId);
  const prior = await remote.manifest(priorHead.revisionId, master);
  const rootId = prior.manifest.entries.find(entry => entry.parentId === null)!.id;
  const objects = await Promise.all(['a\nb\nc\nd\ne\n', 'base\n', 'always preserve me\n'].map(async text => {
    const bytes = new TextEncoder().encode(text);
    const object = await encryptChunk(bytes, master, saved.vaultId);
    return { text, bytes, object };
  }));
  const names = ['history.txt', 'history-conflict.txt', 'history-preserve.txt'];
  const seeded: ManifestV1 = {
    ...prior.manifest, revisionId: randomUUID(), parents: [priorHead.revisionId],
    entries: [...prior.manifest.entries, ...objects.map(({ bytes, object }, index) => ({
      id: randomUUID(), parentId: rootId, name: names[index]!, kind: 'file' as const,
      size: bytes.length, executable: false, sha256: createHash('sha256').update(bytes).digest('hex'),
      chunks: [{ objectId: object.reference.objectId, length: bytes.length }],
    }))].sort((left, right) => left.id.localeCompare(right.id)),
  };
  const seedReply = await remote.publish(
    seeded, prior.revision.references.filter(ref => ref.objectType === 'chunk'),
    objects.map(({ object }) => object), master, priorHead.revisionId, '2026-01-05T00:00:00.000Z',
  );
  assert.equal(seedReply.status, 'accepted');
  const shared = await remote.head();
  assert.equal(shared.revisionId, seeded.revisionId);

  function replica(name: string) {
    const root = join(scratch, `history-${name}`);
    mkdirSync(root, { mode: 0o700 });
    return {
      base_url: saved.baseUrl, token: saved.token, vault_id: saved.vaultId, device_id: saved.deviceId,
      master_hex: saved.masterKey, journal_dir: `${root}-journal`, merge_id: randomUUID(),
      published_worktree: root, stale_worktree: root,
    };
  }
  const left = replica('left');
  const right = replica('right');
  assert.equal(await probe(left, 'history-sync'), true);
  assert.equal(await probe(right, 'history-sync'), true);
  const leftRoot = left.published_worktree, rightRoot = right.published_worktree;
  writeFileSync(join(rightRoot, 'history.txt'), 'a\nb\nc\nd\nE\n');
  writeFileSync(join(rightRoot, 'history-conflict.txt'), 'offline local\n');
  writeFileSync(join(rightRoot, 'offline-only.txt'), 'offline addition\n');

  writeFileSync(join(leftRoot, 'history.txt'), 'A\nb\nc\nd\ne\n');
  writeFileSync(join(leftRoot, 'history-conflict.txt'), 'remote edit then revert\n');
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  const firstHead = await remote.head();
  assert(firstHead.revisionId);
  const first = await remote.manifest(firstHead.revisionId, master);
  writeFileSync(join(leftRoot, 'history.txt'), 'A\nB\nc\nd\ne\n');
  writeFileSync(join(leftRoot, 'history-conflict.txt'), 'base\n');
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  const secondHead = await remote.head();
  assert(secondHead.revisionId);
  const second = await remote.manifest(secondHead.revisionId, master);

  // These prepared snapshots provide authentic merge parents and negative ancestry fixtures.
  async function prepare(
    manifest: ManifestV1, references: typeof prior.revision.references, parent: string,
  ) {
    const branch = { ...manifest, revisionId: randomUUID(), parents: [parent] };
    const reply = await remote.publish(
      branch, references.filter(ref => ref.objectType === 'chunk'), [], master,
      parent, '2026-01-05T00:00:00.000Z',
    );
    assert.equal(reply.status, 'staleHead');
    assert.equal((await remote.manifest(branch.revisionId, master)).sequence, null);
    return branch.revisionId;
  }
  const side = await prepare(first.manifest, first.revision.references, firstHead.revisionId);
  const seededRevision = await remote.manifest(seeded.revisionId, master);
  const fork = await prepare(seeded, seededRevision.revision.references, seeded.revisionId);
  let genesis = prior;
  while (genesis.manifest.parents.length) {
    genesis = await remote.manifest(genesis.manifest.parents[0]!, master);
  }
  const unrelated = await prepare(
    genesis.manifest, genesis.revision.references, genesis.manifest.revisionId,
  );
  const merge = {
    ...second.manifest, revisionId: randomUUID(), parents: [secondHead.revisionId, side].sort(),
  };
  const mergeReply = await remote.publish(
    merge, second.revision.references.filter(ref => ref.objectType === 'chunk'), [], master,
    secondHead.revisionId, '2026-01-05T00:00:00.000Z',
  );
  assert.equal(mergeReply.status, 'accepted');
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  writeFileSync(join(leftRoot, 'remote-only.txt'), 'remote addition after merge\n');
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  const remoteHead = await remote.head();
  assert.equal(remoteHead.sequence, shared.sequence + 4);
  assert.equal(await probe(right, 'history-observe'), true);
  assert.equal(await probe(right, 'history-freeze'), true);
  const frozenState = journalState(right.journal_dir);
  const frozenFiles = files(rightRoot);

  // Only sequence/head claims are altered. Envelopes, MACs, frames, and all other HTTP traffic
  // still come from the live TypeScript server, so a higher sequence is not an ancestry proof.
  for (const [revisionId, sequence] of [
    [unrelated, remoteHead.sequence + 1], [fork, remoteHead.sequence + 1],
    [fork, remoteHead.sequence], [shared.revisionId!, shared.sequence],
  ] as const) {
    let writes = 0;
    const proxy = Bun.serve({
      hostname: '127.0.0.1', port: 0,
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (request.method !== 'GET') writes++;
        if (path === '/v1/head') {
          return Response.json({ protocolVersion: 1, status: 'head', revisionId, sequence });
        }
        const response = await fetch(`${saved.baseUrl}${path}`, { headers: request.headers });
        if (path === `/v1/revisions/${revisionId}`) {
          const body = await response.json() as { sequence: number | null };
          return Response.json({ ...body, sequence });
        }
        return response;
      },
    });
    try {
      assert.equal(await probe({ ...right, base_url: proxy.url.origin }, 'history-refused'), true);
      assert.equal(writes, 0, 'invalid ancestry must be refused before publication');
      assert.deepEqual(journalState(right.journal_dir), frozenState);
      assert.deepEqual(files(rightRoot), frozenFiles);
      assert.deepEqual(await remote.head(), remoteHead);
    } finally {
      await proxy.stop(true);
    }
  }

  const unexpected = join(rightRoot, 'unexpected-after-freeze.txt');
  writeFileSync(unexpected, 'never overwrite this\n');
  assert.equal(await probe(right, 'history-blocked'), true);
  assert.equal(readFileSync(unexpected, 'utf8'), 'never overwrite this\n');
  assert.deepEqual(await remote.head(), remoteHead);
  rmSync(unexpected);
  writeFileSync(join(rightRoot, 'history.txt'), 'changed after freeze\n');
  assert.equal(await probe(right, 'history-blocked'), true);
  assert.equal(readFileSync(join(rightRoot, 'history.txt'), 'utf8'), 'changed after freeze\n');
  assert.deepEqual(await remote.head(), remoteHead);
  writeFileSync(join(rightRoot, 'history.txt'), 'a\nb\nc\nd\nE\n');

  assert.equal(await probe(right, 'history-prepare'), true);
  assert.equal(readFileSync(join(rightRoot, 'history.txt'), 'utf8'), 'a\nb\nc\nd\nE\n');
  const converged = await remote.head();
  assert(converged.revisionId);
  assert.equal(converged.sequence, remoteHead.sequence + 1, 'intermediate merges must remain unaccepted');
  const final = await remote.manifest(converged.revisionId, master);
  assert(final.manifest.parents.includes(remoteHead.revisionId!));
  assert(!final.manifest.parents.includes(right.merge_id), 'shared history must replay through prepared local merges');
  assert.equal(await probe(right, 'history-sync'), true,
    'restart must apply the accepted multi-step merge');
  assert.deepEqual(await remote.head(), converged);
  const paths = manifestPaths(final.manifest);
  const conflict = [...paths].filter(([, entry]) => entry.conflict?.sourceRevisionId === right.merge_id);
  assert.equal(conflict.length, 1, 'an intermediate edit/revert still conflicts with the offline edit');
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  assert.deepEqual(files(leftRoot), files(rightRoot));
  for (const root of [leftRoot, rightRoot]) {
    assert.equal(readFileSync(join(root, 'history.txt'), 'utf8'), 'A\nB\nc\nd\nE\n');
    assert.equal(readFileSync(join(root, 'history-conflict.txt'), 'utf8'), 'base\n');
    assert.equal(readFileSync(join(root, conflict[0]![0]), 'utf8'), 'offline local\n');
    assert.equal(readFileSync(join(root, 'history-preserve.txt'), 'utf8'), 'always preserve me\n');
    assert.equal(readFileSync(join(root, 'offline-only.txt'), 'utf8'), 'offline addition\n');
    assert.equal(readFileSync(join(root, 'remote-only.txt'), 'utf8'), 'remote addition after merge\n');
    for (const [path, entry] of paths) {
      if (entry.kind !== 'file' || path === 'Nested/wrong-digest.txt') continue;
      const digest = createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
      assert.equal(digest, entry.sha256);
    }
  }
  assert.equal(await probe(right, 'history-sync'), true);
  assert.deepEqual(await remote.head(), converged);
  console.log('core-history: two replicas converged across four revisions including a merge; ' +
    'edit/revert conflict, frozen and accepted restarts, file preservation, broken ancestry ' +
    'and durable observed-anchor refusal passed.');
}
