import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'bun:sqlite';
import { manifestPaths } from '../../packages/sync-core/src/history.ts';
import type { HttpRemote } from '../../packages/sync-core/src/remote.ts';

type Saved = { baseUrl: string; token: string; vaultId: string; deviceId: string; masterKey: string };
type Identity = { id: string; device: string; inode: string };

function identities(state: string): Map<string, Identity> {
  const database = new Database(join(state, 'local.sqlite'), { readonly: true });
  try {
    const query = database.query<Identity, []>(
      'SELECT entry_id AS id, device, inode FROM file_identity',
    );
    return new Map(query.all().map(row => [row.id, row]));
  } finally {
    database.close();
  }
}

export async function coreLayout(
  remote: HttpRemote, saved: Saved, master: Uint8Array, scratch: string,
  probe: (input: object, mode: string) => Promise<unknown>,
) {
  function replica(name: string) {
    const root = join(scratch, `layout-${name}`);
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
  const leftRoot = left.published_worktree;
  const rightRoot = right.published_worktree;
  const at = (path: string) => join(leftRoot, 'Layout', path);
  mkdirSync(at('red/nested'), { recursive: true, mode: 0o700 });
  mkdirSync(at('blue'), { mode: 0o700 });
  mkdirSync(at('mixed'), { mode: 0o700 });
  mkdirSync(at('outer/inner'), { recursive: true, mode: 0o700 });
  for (const [path, text] of [
    ['red/nested/keep.txt', 'nested child\n'], ['red/edit.txt', 'original\n'],
    ['blue/other.txt', 'other child\n'], ['one.txt', 'one\n'], ['two.txt', 'two\n'],
    ['mixed/child.txt', 'directory in a mixed-kind cycle\n'], ['plain.txt', 'file in a mixed-kind cycle\n'],
    ['chain-a.txt', 'chain a\n'], ['chain-b.txt', 'chain b\n'], ['chain-c.txt', 'chain c\n'],
    ['outer/parent.txt', 'parent identity\n'], ['outer/inner/child.txt', 'child identity\n'],
  ] as const) writeFileSync(at(path), text);
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  assert.equal(await probe(right, 'layout-pull'), true);
  const seededHead = await remote.head();
  assert(seededHead.revisionId);
  const seeded = await remote.manifest(seededHead.revisionId, master);
  const original = new Map([...manifestPaths(seeded.manifest)].map(([path, entry]) => [path, entry.id]));
  const beforeLeft = identities(left.journal_dir);
  const beforeRight = identities(right.journal_dir);

  // All swaps use explicit temporary names; no timers, watchers or filesystem scheduling assumptions.
  function swap(first: string, second: string) {
    renameSync(at(first), at('temporary'));
    renameSync(at(second), at(first));
    renameSync(at('temporary'), at(second));
  }
  swap('red', 'blue');
  swap('one.txt', 'two.txt');
  swap('mixed', 'plain.txt');
  renameSync(at('chain-c.txt'), at('chain-d.txt'));
  renameSync(at('chain-b.txt'), at('chain-c.txt'));
  renameSync(at('chain-a.txt'), at('chain-b.txt'));
  writeFileSync(at('chain-a.txt'), 'new entry reusing a vacated source\n');
  mkdirSync(at('red/new'), { mode: 0o700 });
  renameSync(at('blue/nested'), at('red/new/nested'));
  renameSync(at('blue/edit.txt'), at('red/edited.txt'));
  writeFileSync(at('red/edited.txt'), 'edited during a populated directory cycle\n');
  // Reverse an ancestor/descendant relationship while keeping both directory identities.
  renameSync(at('outer/inner'), at('saved-inner'));
  renameSync(at('outer'), at('saved-outer'));
  renameSync(at('saved-inner'), at('outer'));
  renameSync(at('saved-outer'), at('outer/under'));
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  const publishedHead = await remote.head();
  assert.equal(publishedHead.sequence, seededHead.sequence + 1);
  assert(publishedHead.revisionId);
  const published = await remote.manifest(publishedHead.revisionId, master);
  const paths = manifestPaths(published.manifest);
  const moves = new Map([
    ['red', 'blue'], ['blue', 'red'], ['red/nested', 'red/new/nested'],
    ['red/nested/keep.txt', 'red/new/nested/keep.txt'], ['red/edit.txt', 'red/edited.txt'],
    ['blue/other.txt', 'red/other.txt'], ['one.txt', 'two.txt'], ['two.txt', 'one.txt'],
    ['mixed', 'plain.txt'], ['mixed/child.txt', 'plain.txt/child.txt'], ['plain.txt', 'mixed'],
    ['chain-a.txt', 'chain-b.txt'], ['chain-b.txt', 'chain-c.txt'], ['chain-c.txt', 'chain-d.txt'],
    ['outer', 'outer/under'], ['outer/inner', 'outer'],
    ['outer/parent.txt', 'outer/under/parent.txt'], ['outer/inner/child.txt', 'outer/child.txt'],
  ]);
  for (const [from, to] of moves) {
    assert.equal(
      paths.get(`Layout/${to}`)?.id, original.get(`Layout/${from}`), `published identity: ${from}`,
    );
  }

  assert.notEqual(paths.get('Layout/chain-a.txt')?.id, original.get('Layout/chain-a.txt'));

  const unexpected = join(rightRoot, 'Layout', 'red', 'edited.txt');
  writeFileSync(unexpected, 'unexpected before acceptance\n');
  assert.equal(await probe(right, 'layout-blocked'), true);
  assert.equal(readFileSync(unexpected, 'utf8'), 'unexpected before acceptance\n');
  rmSync(unexpected);

  const edited = paths.get('Layout/red/edited.txt')!;
  assert(edited.chunks?.length === 1);
  const chunkPath = `/v1/objects/chunk/${edited.chunks[0]!.objectId}`;
  let blockedDownloads = 0;
  const interrupted = Bun.serve({
    hostname: '127.0.0.1', port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (request.method === 'GET' && path === chunkPath) {
        blockedDownloads++;
        return new Response('fixture download interruption', { status: 503 });
      }
      return fetch(`${saved.baseUrl}${path}`, { method: request.method, headers: request.headers });
    },
  });
  try {
    assert.equal(await probe({ ...right, base_url: interrupted.url.origin }, 'layout-interrupted'), true);
    assert.equal(blockedDownloads, 1);
  } finally {
    await interrupted.stop(true);
  }
  assert(!existsSync(unexpected), 'the moved edited file must still be staged, not installed');
  writeFileSync(unexpected, 'unexpected after extraction\n');
  assert.equal(await probe(right, 'layout-occupied'), true);
  assert.equal(readFileSync(unexpected, 'utf8'), 'unexpected after extraction\n');
  assert.deepEqual(await remote.head(), publishedHead);
  rmSync(unexpected);
  assert.equal(await probe(right, 'layout-pull'), true, 'a fresh process must replay the durable layout');
  assert.equal(await probe(right, 'layout-pull'), true);
  assert.equal(await probe({ ...left, merge_id: randomUUID() }, 'history-sync'), true);
  assert.deepEqual(await remote.head(), publishedHead, 'idle scans must not republish the directory moves');

  for (const [from, to] of moves) {
    const id = original.get(`Layout/${from}`)!;
    for (const [root, prior] of [[leftRoot, beforeLeft], [rightRoot, beforeRight]] as const) {
      const stamp = lstatSync(join(root, 'Layout', to), { bigint: true });
      // Only the receiver replaces the edited file; all other moves retain their original inode.
      if (root === rightRoot && from === 'red/edit.txt') continue;
      assert.equal(`${stamp.dev}`, prior.get(id)?.device);
      assert.equal(`${stamp.ino}`, prior.get(id)?.inode, `applied identity: ${from}`);
    }
  }
  for (const [path, entry] of paths) {
    if (!path.startsWith('Layout/') || entry.kind !== 'file') continue;
    for (const root of [leftRoot, rightRoot]) {
      const bytes = readFileSync(join(root, path));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), entry.sha256, path);
    }
  }
  console.log('core-layout: two-replica publication/application preserved populated directory, dependent ' +
    'and cycle identities; new parents, nested children, edits, preflight refusal, interrupted extraction ' +
    'and occupied-destination restart recovery passed.');
}
