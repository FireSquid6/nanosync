import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { manifestPaths } from '../../packages/sync-core/src/history.ts';
import type { HttpRemote } from '../../packages/sync-core/src/remote.ts';

export async function coreImport(
  remote: HttpRemote,
  saved: { baseUrl: string; token: string; vaultId: string; deviceId: string; masterKey: string },
  master: Uint8Array,
  scratch: string,
  probe: (input: object, mode: string) => Promise<unknown>,
) {
  const priorHead = await remote.head();
  assert(priorHead.revisionId && priorHead.sequence > 2);
  const prior = await remote.manifest(priorHead.revisionId, master);
  const remotePaths = manifestPaths(prior.manifest);
  const remoteText = remotePaths.get('moved-and-edited.txt');
  assert(remoteText?.kind === 'file');
  const localText = 'independent first-sync local content\n';
  const nestedText = 'first-sync local-only nested content\n';

  for (const recovery of [false, true]) {
    const name = recovery ? 'import-recovery' : 'import-direct';
    const root = join(scratch, name);
    mkdirSync(join(root, 'Import-only'), { recursive: true, mode: 0o700 });
    writeFileSync(join(root, 'Import-only', 'local.txt'), nestedText, { mode: 0o600 });
    writeFileSync(join(root, 'moved-and-edited.txt'), localText, { mode: 0o600 });
    const typeConflict = 'local file at a remote directory path\n';
    writeFileSync(join(root, 'Nested'), typeConflict, { mode: 0o600 });
    const input = {
      base_url: saved.baseUrl, token: saved.token, vault_id: saved.vaultId,
      device_id: saved.deviceId, master_hex: saved.masterKey,
      journal_dir: join(scratch, `${name}-journal`), merge_id: randomUUID(),
      published_worktree: root, stale_worktree: root,
    };
    const before = await remote.head();
    const rollback = { ...input, journal_dir: `${input.journal_dir}-rollback`, merge_id: randomUUID() };
    assert.equal(await probe(rollback, 'import-rollback'), true);
    assert.deepEqual(await remote.head(), before);
    if (recovery) {
      assert.equal(await probe(input, 'import-freeze'), true);
      assert.deepEqual(await remote.head(), before);
      const frozen = await remote.manifest(input.merge_id, master);
      assert.equal(frozen.sequence, null);
      const unexpected = join(root, 'unexpected.txt');
      writeFileSync(unexpected, 'never overwrite this');
      assert.equal(await probe(input, 'import-blocked'), true);
      assert.equal(readFileSync(unexpected, 'utf8'), 'never overwrite this');
      assert.equal(readFileSync(join(root, 'moved-and-edited.txt'), 'utf8'), localText);
      assert.deepEqual(await remote.head(), before);
      rmSync(unexpected);
      writeFileSync(join(root, 'moved-and-edited.txt'), 'changed after freeze\n');
      assert.equal(await probe(input, 'import-blocked'), true);
      assert.equal(readFileSync(join(root, 'moved-and-edited.txt'), 'utf8'), 'changed after freeze\n');
      assert.deepEqual(await remote.head(), before);
      writeFileSync(join(root, 'moved-and-edited.txt'), localText);
    }
    assert.equal(await probe(input, 'import-edit'), true);
    const head = await remote.head();
    assert(head.revisionId);
    assert.equal(head.sequence, before.sequence + 1);
    const merged = await remote.manifest(head.revisionId, master);
    assert.deepEqual(merged.manifest.parents, [before.revisionId, input.merge_id].sort());
    const paths = manifestPaths(merged.manifest);
    const previous = await remote.manifest(before.revisionId!, master);
    assert.deepEqual(paths.get('moved-and-edited.txt'), remoteText);

    for (const text of [localText, typeConflict]) {
      const digest = createHash('sha256').update(text).digest('hex');
      const copies = [...paths].filter(([, entry]) => entry.kind === 'file' && entry.sha256 === digest);
      assert.equal(copies.length, recovery ? 2 : 1);
      for (const [path] of copies) assert.equal(readFileSync(join(root, path), 'utf8'), text);
    }
    assert.equal(readFileSync(join(root, 'Import-only', 'local.txt'), 'utf8'), nestedText);

    for (const [path, entry] of manifestPaths(previous.manifest)) {
      if (entry.kind !== 'file' || path === 'Nested/wrong-digest.txt') continue;
      const actual = paths.get(path);
      assert.deepEqual(actual, entry);
      assert.equal(entry.chunks?.length, 1);
      const objectId = entry.chunks![0]!.objectId;
      const reference = merged.revision.references.find(ref => ref.objectId === objectId);
      assert(reference);
      const downloaded = await remote.download(reference, master, saved.vaultId);
      assert.deepEqual(readFileSync(join(root, path)), Buffer.from(downloaded));
    }

    const stable = await remote.head();
    assert.equal(await probe(input, 'import-idle'), true);
    assert.deepEqual(await remote.head(), stable);
  }
}
