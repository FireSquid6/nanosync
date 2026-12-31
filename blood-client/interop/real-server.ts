import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { HttpRemote, encryptChunk, encodeManifest } from '../../packages/sync-core/src/index.ts';
import { runServer } from '../../packages/cli/src/server.ts';
import { daemonRequest } from '../../packages/cli/src/daemon-rpc.ts';
import { bootstrapWorkflow, credentials } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { coreImport } from './core-import.ts';
import { coreHistory } from './core-history.ts';
import { coreLayout } from './core-layout.ts';
import { coreHydration } from './core-hydration.ts';
import { coreRecovery } from './core-recovery.ts';

async function loopbackPort(): Promise<number> {
  const listener = createServer();
  await new Promise<void>((ready, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', ready);
  });
  const address = listener.address();
  await new Promise<void>((done, reject) => listener.close(error => error ? reject(error) : done()));
  assert(address && typeof address !== 'string');
  return address.port;
}

function spawnProbe(binary: string, input: object, ...args: string[]) {
  return Bun.spawn([resolve(binary), ...args], {
    stdin: new Blob([JSON.stringify(input)]), stdout: 'pipe', stderr: 'inherit',
    env: { ...process.env, NO_PROXY: '127.0.0.1' },
  });
}

async function killProbe(binary: string, input: object, mode: string, boundary?: Promise<void>) {
  const probe = spawnProbe(binary, input, mode);
  const ready = Promise.withResolvers<void>();
  const output = (async () => {
    let text = '';
    const decoder = new TextDecoder();
    for await (const bytes of probe.stdout) {
      text += decoder.decode(bytes, { stream: true });
      if (text === 'crash-ready\n') ready.resolve();
    }
    return text + decoder.decode();
  })();
  try {
    await Promise.race([
      boundary ?? ready.promise,
      probe.exited.then(status => { throw new Error(`${mode} exited before checkpoint: ${status}`); }),
    ]);
    probe.kill('SIGKILL');
    await probe.exited;
    assert.equal(probe.signalCode, 'SIGKILL', mode);
    assert.equal(await output, boundary ? '' : 'crash-ready\n');
  } finally {
    if (probe.exitCode === null && probe.signalCode === null) probe.kill('SIGKILL');
    await probe.exited;
    await output;
  }
}

async function runProbe(binary: string, input: object, ...args: string[]): Promise<unknown> {
  const probe = spawnProbe(binary, input, ...args);
  const [status, result] = await Promise.all([probe.exited, new Response(probe.stdout).text()]);
  if (args[0] === 'resume-crash') {
    assert.equal(probe.signalCode, 'SIGKILL');
  } else {
    assert.equal(status, 0, `${args[0] ?? 'exercise'} probe failed`);
  }
  return JSON.parse(result);
}

const binary = process.argv[2];
if (!binary) {
  throw new Error('usage: bun blood-client/interop/real-server.ts BLOOD_INTEROP_BINARY | BLOOD_CLI --cli-vault-delete-only');
}
if (process.argv[3] === '--cli-scheduler-only') {
  const { daemonRealScheduler } = await import('./daemon-real-scheduler.ts');
  await daemonRealScheduler(binary, loopbackPort);
} else if (process.argv[3] === '--cli-vault-delete-only') {
  const { cliVaultDelete } = await import('./cli-vault-delete.ts');
  await cliVaultDelete(binary, await loopbackPort());
} else {
const scratch = mkdtempSync(join(tmpdir(), 'nanosync-interop-'));
let server: Awaited<ReturnType<typeof runServer>> | undefined;
try {
  const serverDir = join(scratch, 'server');
  const clientDir = join(scratch, 'client');
  mkdirSync(serverDir, { mode: 0o700 });
  mkdirSync(clientDir, { mode: 0o700 });
  writeFileSync(join(serverDir, 'pepper.hex'), 'a'.repeat(64), { mode: 0o600 });
  server = await runServer({ directory: serverDir, port: await loopbackPort() });
  const bootstrapProof = join(serverDir, 'bootstrap.hex');
  let recoverySecret = '';
  await bootstrapWorkflow(clientDir, server.url, bootstrapProof, 'fixture owner password', async display => {
    recoverySecret = display;
  });

  const saved = credentials(clientDir);
  const legacy = new HttpRemote({ ...saved, fetch });
  const genesisHead = await legacy.head();
  const master = Buffer.from(saved.masterKey, 'hex');
  assert(genesisHead.revisionId);
  const genesis = await legacy.manifest(genesisHead.revisionId, master);
  const rootId = genesis.manifest.entries[0]!.id;
  const textId = randomUUID();
  async function textVersion(text: string) {
    const bytes = new TextEncoder().encode(text);
    const object = await encryptChunk(bytes, master, saved.vaultId);
    const entry = {
      id: textId, parentId: rootId, name: 'merge.txt', kind: 'file' as const,
      size: bytes.length, executable: false, sha256: createHash('sha256').update(bytes).digest('hex'),
      chunks: [{ objectId: object.reference.objectId, length: bytes.length }],
    };
    return { entry, object, bytes };
  }
  const originalText = await textVersion('a\nb\nc\n');
  const base = {
    ...genesis.manifest, revisionId: randomUUID(), parents: [genesisHead.revisionId],
    entries: [...genesis.manifest.entries, originalText.entry].sort((a, b) => a.id.localeCompare(b.id)),
  };
  const seeded = await legacy.publish(
    base, [], [originalText.object], master, genesisHead.revisionId, '2026-01-01T00:00:00.000Z',
  );
  assert.equal(seeded.status, 'accepted');
  const expectedHead = await legacy.head();
  const remoteText = await textVersion('a\nb\ny\n');
  const localText = await textVersion('x\nb\nc\n');
  const bytes = new TextEncoder().encode('nanosync Blood transport fixture');
  const source = join(scratch, 'source');
  mkdirSync(join(source, 'Nested'), { recursive: true, mode: 0o700 });
  writeFileSync(join(source, 'Nested', 'fixture.txt'), bytes, { mode: 0o700 });
  const object = await encryptChunk(bytes, master, saved.vaultId);
  assert(expectedHead.revisionId);
  const folder = {
    id: randomUUID(), parentId: rootId, name: 'Nested', kind: 'directory' as const,
  };
  const file = {
    id: randomUUID(), parentId: folder.id, name: 'fixture.txt',
    kind: 'file' as const, size: bytes.length, executable: true,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    chunks: [{ objectId: object.reference.objectId, length: bytes.length }],
  };
  const badFile = { ...file, id: randomUUID(), name: 'wrong-digest.txt', sha256: '0'.repeat(64) };
  const entries = [...genesis.manifest.entries, remoteText.entry, folder, file, badFile];
  entries.sort((a, b) => a.id.localeCompare(b.id));
  const parents = [expectedHead.revisionId];
  const manifest = { ...genesis.manifest, revisionId: randomUUID(), parents, entries };
  const manifestWire = new TextDecoder().decode(encodeManifest(manifest));
  const staleRevisionId = randomUUID();
  const staleWorktree = join(scratch, 'stale-worktree');
  mkdirSync(join(staleWorktree, 'Local-only'), { recursive: true, mode: 0o700 });
  writeFileSync(join(staleWorktree, localText.entry.name), localText.bytes, { mode: 0o600 });
  const fixture = {
    stale_worktree: staleWorktree,
    base_url: saved.baseUrl,
    token: saved.token,
    vault_id: saved.vaultId,
    source,
    expected_object_id: object.reference.objectId,
    expected_checksum: object.reference.ciphertextChecksum,
    manifest_wire: manifestWire,
    stale_revision_id: staleRevisionId,
    master_hex: saved.masterKey,
    root_id: rootId,
    merge_text_id: textId,
    journal_dir: join(scratch, 'replica'),
  };
  assert.deepEqual(await runProbe(binary, fixture), {
    head: expectedHead.revisionId,
    sequence: expectedHead.sequence,
    stored: true,
    replayed: true,
    downloaded: true,
    chunk_cache_repaired: true,
    file_staged: true,
    wrong_digest_rejected: true,
    revision_read: true,
    wrong_key_rejected: true,
    presence_verified: true,
    published_sequence: expectedHead.sequence + 1,
    stale_branch_retained: true,
  });
  const published = await legacy.head();
  assert.equal(published.revisionId, manifest.revisionId);
  assert.equal(published.sequence, expectedHead.sequence + 1);
  const stale = await legacy.manifest(staleRevisionId, master);
  const localOnly = {
    id: staleRevisionId, parentId: fixture.root_id, name: 'Local-only', kind: 'directory' as const,
  };
  const staleEntries = [...genesis.manifest.entries, localOnly, localText.entry];
  staleEntries.sort((a, b) => a.id.localeCompare(b.id));
  const expectedStale = {
    ...genesis.manifest, revisionId: staleRevisionId, parents, entries: staleEntries,
  };
  assert.deepEqual(stale.manifest, expectedStale);
  assert.equal(stale.sequence, null);
  const mergeId = randomUUID();
  const resumeInput = {
    base_url: saved.baseUrl,
    token: saved.token,
    vault_id: saved.vaultId,
    device_id: saved.deviceId,
    master_hex: saved.masterKey,
    journal_dir: fixture.journal_dir,
    merge_id: mergeId,
    stale_worktree: staleWorktree,
    published_worktree: source,
  };
  const recovered = await runProbe(binary, resumeInput, 'resume-crash');
  assert.deepEqual(recovered, {
    revision_id: published.revisionId,
    sequence: published.sequence,
    reconciliation_base: expectedHead.revisionId,
    reconciliation_local: staleRevisionId,
    reconciliation_remote: published.revisionId,
    file_install_confirmed: true,
    received_applied_sequence: published.sequence,
    merge_sequence: published.sequence + 1,
  });
  const merged = await legacy.manifest(mergeId, master);
  assert.deepEqual(await legacy.head(), { revisionId: mergeId, sequence: published.sequence + 1 });
  assert.deepEqual(merged.manifest.parents, [manifest.revisionId, staleRevisionId].sort());
  const mergedText = await textVersion('x\nb\ny\n');
  const mergedEntries = manifest.entries.map(entry => entry.id === textId ? mergedText.entry : entry);
  mergedEntries.push(localOnly);
  mergedEntries.sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(merged.manifest.entries, mergedEntries);
  const actual = await legacy.download(mergedText.object.reference, master, saved.vaultId);
  assert.deepEqual(actual, mergedText.bytes);
  const installedPath = join(staleWorktree, 'merge.txt');
  const displacedPath = join(fixture.journal_dir, 'stale-replica', 'merge.stage');
  assert.equal(readFileSync(installedPath, 'utf8'), 'x\nb\ny\n');
  assert.equal(readFileSync(displacedPath, 'utf8'), 'x\nb\nc\n');

  writeFileSync(displacedPath, 'x\nb\nz\n');
  assert.equal(await runProbe(binary, resumeInput, 'verify-replacement'), false);
  assert.equal(readFileSync(displacedPath, 'utf8'), 'x\nb\nz\n');
  assert.equal(readFileSync(installedPath, 'utf8'), 'x\nb\ny\n');

  writeFileSync(displacedPath, localText.bytes);
  assert.equal(await runProbe(binary, resumeInput, 'verify-replacement'), true);
  assert.equal(existsSync(displacedPath), false);
  assert.equal(readFileSync(join(fixture.journal_dir, 'received', 'merge.txt'), 'utf8'), 'x\nb\ny\n');
  assert.equal(await runProbe(binary, resumeInput, 'verify-replacement'), true);
  assert.equal(readFileSync(installedPath, 'utf8'), 'x\nb\ny\n');

  assert.deepEqual((await legacy.manifest(manifest.revisionId, master)).manifest, manifest);
  assert.deepEqual(await legacy.download(object.reference, master, saved.vaultId), bytes);
  const editId = randomUUID();
  const edited = await textVersion('first line\nmiddle line\nlast line\n');
  const receivedRoot = join(fixture.journal_dir, 'received');
  writeFileSync(join(receivedRoot, 'merge.txt'), edited.bytes);
  const addedBytes = new TextEncoder().encode('new nested Blood file\n');
  mkdirSync(join(receivedRoot, 'Added', 'Nested'), { recursive: true, mode: 0o700 });
  writeFileSync(join(receivedRoot, 'Added', 'Nested', 'new.txt'), addedBytes, { mode: 0o600 });

  const editInput = { ...resumeInput, merge_id: editId };
  assert.equal(await runProbe(binary, editInput, 'publish-edit'), true);
  assert.deepEqual(await legacy.head(), { revisionId: editId, sequence: published.sequence + 2 });

  const edit = await legacy.manifest(editId, master);
  assert.deepEqual(edit.manifest.parents, [mergeId]);
  assert.deepEqual(edit.manifest.entries.find(entry => entry.id === textId), edited.entry);
  assert.deepEqual(await legacy.download(edited.object.reference, master, saved.vaultId), edited.bytes);

  const added = edit.manifest.entries.find(entry => entry.parentId === rootId && entry.name === 'Added');
  assert(added?.kind === 'directory');
  const nested = edit.manifest.entries.find(entry => entry.parentId === added.id && entry.name === 'Nested');
  assert(nested?.kind === 'directory');
  const newFile = edit.manifest.entries.find(entry => entry.parentId === nested.id && entry.name === 'new.txt');
  assert(newFile?.kind === 'file');
  const addedObject = await encryptChunk(addedBytes, master, saved.vaultId);
  const addedChunk = { objectId: addedObject.reference.objectId, length: addedBytes.length };
  assert.deepEqual(newFile.chunks, [addedChunk]);
  assert.deepEqual(await legacy.download(addedObject.reference, master, saved.vaultId), addedBytes);
  assert.equal(await runProbe(binary, editInput, 'pull-edit'), true);
  assert.deepEqual(readFileSync(join(source, 'Added', 'Nested', 'new.txt')), Buffer.from(addedBytes));

  const deletionId = randomUUID();
  const deletionInput = { ...resumeInput, merge_id: deletionId };

  rmSync(join(receivedRoot, 'Nested', 'fixture.txt'));
  rmSync(join(receivedRoot, 'Added'), { recursive: true });
  rmdirSync(join(receivedRoot, 'Local-only'));
  assert.equal(await runProbe(binary, deletionInput, 'publish-edit'), true);
  const deletion = await legacy.manifest(deletionId, master);
  assert.deepEqual(deletion.manifest.parents, [editId]);
  for (const prior of [file, localOnly, added]) {
    const removed = deletion.manifest.entries.find(entry => entry.id === prior.id);
    assert(removed?.kind === 'tombstone');
    assert.equal(removed.deletedKind, prior.kind);
  }
  for (const prior of [nested, newFile]) {
    const removed = deletion.manifest.entries.find(entry => entry.id === prior.id);
    assert(removed?.kind === 'tombstone');
    assert.equal(removed.parentId, rootId);
    assert.equal(removed.name, `${prior.name} (deleted ${prior.id})`);
  }

  const reuseId = randomUUID();
  writeFileSync(join(receivedRoot, 'Nested', 'fixture.txt'), addedBytes, { mode: 0o600 });
  assert.equal(await runProbe(binary, { ...resumeInput, merge_id: reuseId }, 'publish-edit'), true);
  const reused = await legacy.manifest(reuseId, master);
  const archived = reused.manifest.entries.find(entry => entry.id === file.id);
  assert(archived?.kind === 'tombstone');
  assert.equal(archived.name, `fixture.txt (deleted ${file.id})`);
  const replacement = reused.manifest.entries.find(
    entry => entry.parentId === folder.id && entry.name === 'fixture.txt',
  );
  assert(replacement?.kind === 'file' && replacement.id !== file.id);
  assert.deepEqual(replacement.chunks, [addedChunk]);

  const reuseInput = { ...resumeInput, merge_id: reuseId };
  const unexpectedPath = join(source, 'Added', 'keep-local.txt');
  writeFileSync(unexpectedPath, 'unpublished local data');
  assert.equal(await runProbe(binary, reuseInput, 'pull-edit'), false);
  assert.equal(readFileSync(unexpectedPath, 'utf8'), 'unpublished local data');
  assert.deepEqual(readFileSync(join(source, 'Added', 'Nested', 'new.txt')), Buffer.from(addedBytes));
  assert.deepEqual(readFileSync(join(source, 'Nested', 'fixture.txt')), Buffer.from(bytes));
  rmSync(unexpectedPath);

  assert.equal(await runProbe(binary, reuseInput, 'pull-edit'), true);
  assert.equal(existsSync(join(source, 'Added')), false);
  assert.equal(existsSync(join(source, 'Local-only')), false);
  assert.deepEqual(readFileSync(join(source, 'Nested', 'fixture.txt')), Buffer.from(addedBytes));
  const moveInput = { ...resumeInput, merge_id: randomUUID() };
  const receiverOld = join(source, 'merge.txt');
  const receiverNew = join(source, 'Nested', 'renamed.txt');
  const priorInode = statSync(receiverOld).ino;
  renameSync(join(receivedRoot, 'merge.txt'), join(receivedRoot, 'Nested', 'renamed.txt'));
  assert.equal(await runProbe(binary, moveInput, 'publish-edit'), true);
  const moved = await legacy.manifest(moveInput.merge_id, master);
  const movedEntry = moved.manifest.entries.find(entry => entry.id === textId);
  assert.deepEqual(movedEntry, { ...edited.entry, parentId: folder.id, name: 'renamed.txt' });

  assert.equal(await runProbe(binary, moveInput, 'pull-edit'), true);
  assert.equal(existsSync(receiverOld), false);
  assert.equal(statSync(receiverNew).ino, priorInode);
  assert.deepEqual(readFileSync(receiverNew), Buffer.from(edited.bytes));
  const remoteEdit = { ...resumeInput, merge_id: randomUUID() };
  writeFileSync(receiverNew, 'remote first\nmiddle line\nlast line\n');
  const publisherPath = join(receivedRoot, 'Nested', 'renamed.txt');
  writeFileSync(publisherPath, 'first line\nmiddle line\nlocal last\n');
  assert.equal(await runProbe(binary, remoteEdit, 'source-edit'), true);
  const localEdit = { ...resumeInput, merge_id: randomUUID() };
  assert.equal(await runProbe(binary, localEdit, 'merge-edit'), true);

  const finalHead = await legacy.head();
  assert(finalHead.revisionId && finalHead.revisionId !== localEdit.merge_id);
  const finalRevision = await legacy.manifest(finalHead.revisionId, master);
  assert.deepEqual(finalRevision.manifest.parents, [remoteEdit.merge_id, localEdit.merge_id].sort());
  assert.equal(await runProbe(binary, { ...resumeInput, merge_id: finalHead.revisionId }, 'pull-edit'), true);
  const combined = 'remote first\nmiddle line\nlocal last\n';
  assert.equal(readFileSync(publisherPath, 'utf8'), combined);
  assert.equal(readFileSync(receiverNew, 'utf8'), combined);
  const editedMove = { ...resumeInput, merge_id: randomUUID() };
  const newPath = join(receivedRoot, 'moved-and-edited.txt');
  renameSync(publisherPath, newPath);
  const movedText = 'new content at the new path\n';
  writeFileSync(newPath, movedText);
  assert.equal(await runProbe(binary, editedMove, 'publish-edit'), true);
  assert.equal(await runProbe(binary, editedMove, 'pull-edit'), true);
  assert.equal(existsSync(receiverNew), false);
  assert.equal(readFileSync(join(source, 'moved-and-edited.txt'), 'utf8'), movedText);
  const movedRevision = await legacy.manifest(editedMove.merge_id, master);
  assert.equal(movedRevision.manifest.entries.find(entry => entry.id === textId)?.name, 'moved-and-edited.txt');
  const schedulerClient = join(fixture.journal_dir, 'scheduler-client');
  const connectionDir = join(schedulerClient, 'connections');
  const registrationDir = join(schedulerClient, 'servers');
  const keyDir = join(schedulerClient, 'keys');
  const boundRoot = join(scratch, 'bound-worktree');
  mkdirSync(schedulerClient, { mode: 0o700 });
  mkdirSync(connectionDir, { mode: 0o700 });
  mkdirSync(registrationDir, { mode: 0o700 });
  mkdirSync(keyDir, { mode: 0o700 });
  mkdirSync(boundRoot, { mode: 0o700 });
  const serverId = randomUUID();
  const binding = {
    version: 1, connectionId: saved.deviceId, root: boundRoot,
    serverId, deviceId: saved.deviceId, vaultId: saved.vaultId,
  };
  const registration = {
    version: 1, serverId, deviceId: saved.deviceId, name: 'fixture',
    baseUrl: saved.baseUrl, token: saved.token,
  };
  writeFileSync(join(connectionDir, `${binding.connectionId}.json`), JSON.stringify(binding), { mode: 0o600 });
  writeFileSync(join(registrationDir, `${serverId}.json`), JSON.stringify(registration), { mode: 0o600 });
  const keyRecord = { version: 1, serverId, vaultId: saved.vaultId, masterKey: saved.masterKey };
  const keyPath = join(keyDir, `${serverId}-${saved.vaultId}.json`);
  writeFileSync(keyPath, JSON.stringify(keyRecord), { mode: 0o600 });
  writeFileSync(join(boundRoot, '.nanosync'), JSON.stringify({ version: 1, connectionId: binding.connectionId }), { mode: 0o600 });
  writeFileSync(join(boundRoot, '.nanosyncignore'), '/Nested/wrong-digest.txt\n', { mode: 0o600 });
  assert.equal(await runProbe(binary, editedMove, 'schedule-edit'), true);
  assert.equal(readFileSync(join(boundRoot, 'moved-and-edited.txt'), 'utf8'), movedText);
  assert(!existsSync(join(schedulerClient, 'registry-lock', '.sync-owner')));
  assert(!existsSync(join(schedulerClient, 'replicas', binding.connectionId, '.sync-owner')));
  const daemonBinary = process.argv[3];
  if (daemonBinary) {
    const schedulePath = join(schedulerClient, 'sync-schedule.json');
    const schedule = { [binding.connectionId]: { paused: false, lastSuccess: null } };
    writeFileSync(schedulePath, JSON.stringify(schedule), { mode: 0o600 });
    const cliDaemon = process.argv[4] === '--cli-daemon';
    const daemonArgs = cliDaemon ? ['client', 'daemon', '--json', '--non-interactive'] : [];
    const daemon = Bun.spawn([resolve(daemonBinary), ...daemonArgs, '--client-dir', schedulerClient], {
      cwd: scratch, stdout: 'pipe', stderr: 'pipe',
    });
    const ready = (cliDaemon ? daemon.stderr : daemon.stdout).getReader();
    const result = new Response(cliDaemon ? daemon.stdout : daemon.stderr).text();
    try {
      const announcement = cliDaemon
        ? `Client daemon listening at ${join(schedulerClient, 'daemon', 'control.sock')}\n` : 'ready\n';
      let received = '';
      while (!received.endsWith('\n')) {
        const chunk = await ready.read();
        assert(!chunk.done, 'daemon exited before readiness');
        received += new TextDecoder().decode(chunk.value);
        assert(received.length <= announcement.length, 'unexpected daemon readiness output');
      }
      assert.equal(received, announcement);
      const status = await daemonRequest(schedulerClient, 'status', {});
      assert.equal(status.points.length, 1);
      const point = status.points[0]!;
      assert.equal(point.connectionId, binding.connectionId);
      assert.equal(point.error, null);
      // Readiness precedes the initial full pass; only a completed sync proves success.
      const paused = await daemonRequest(schedulerClient, 'points.pause', {
        connectionId: binding.connectionId,
      });
      assert.deepEqual(paused, { paused: true });
      await assert.rejects(daemonRequest(schedulerClient, 'sync', { path: scratch }), /No matching/);
      const manualBytes = 'published by the foreground daemon\n';
      writeFileSync(join(boundRoot, 'moved-and-edited.txt'), manualBytes);
      const synced = await daemonRequest(schedulerClient, 'sync', { path: join(boundRoot, 'Nested') });
      assert.notEqual(synced.revisionId, editedMove.merge_id);
      assert.deepEqual(await legacy.head(), { revisionId: synced.revisionId, sequence: synced.sequence });
      const current = await legacy.manifest(synced.revisionId, master);
      assert.equal(current.manifest.entries.find(entry => entry.id === textId && entry.kind === 'file')?.sha256,
        createHash('sha256').update(manualBytes).digest('hex'));
      const completed = (await daemonRequest(schedulerClient, 'status', {})).points
        .find(item => item.connectionId === binding.connectionId)!;
      assert.equal(completed.error, null);
      assert.equal(completed.running, false);
      assert.equal(completed.paused, true);
      assert.equal(typeof completed.lastSuccess, 'number');
      assert(Number.isSafeInteger(completed.lastSuccess) && completed.lastSuccess! >= 0);
      assert.deepEqual(JSON.parse(readFileSync(schedulePath, 'utf8'))[binding.connectionId],
        { paused: true, lastSuccess: completed.lastSuccess });
      // The bootstrap fixture creates an unnamed vault; name it for the vault-list check.
      const { ServerMetadataDatabase } = await import('../../packages/server-metadata/src/index.ts');
      const metadata = new ServerMetadataDatabase(join(serverDir, 'metadata.sqlite'));
      try {
        metadata.writeTransaction(tx => {
          tx.run('UPDATE server_state SET name=? WHERE vault_id=?', ['Fixture vault', saved.vaultId]);
        });
      } finally {
        metadata.close();
      }
      const vaultReply = await fetch(`${saved.baseUrl}/v1/vaults`, {
        headers: { Authorization: `Bearer ${saved.token}` },
      });
      assert.equal(vaultReply.status, 200);
      const { vaults } = await vaultReply.json() as { vaults: { vaultId: string; name: string }[] };
      const listed = vaults.map(({ vaultId, name }) => ({ vaultId, name, unlocked: true }));
      assert.equal(listed.length, 1);
      assert.deepEqual(await daemonRequest(schedulerClient, 'vaults.list', { server: 'fixture' }), { vaults: listed });
      rmSync(keyPath);
      const locked = await daemonRequest(schedulerClient, 'vaults.list', { server: serverId });
      assert.deepEqual(locked, { vaults: listed.map(vault => ({ ...vault, unlocked: false })) });
      const unlock = { server: serverId, vault: saved.vaultId, recoverySecret };
      await assert.rejects(daemonRequest(schedulerClient, 'vaults.unlock', {
        ...unlock, recoverySecret: 'invalid recovery secret',
      }), /Could not unlock vault/);
      assert.equal(existsSync(keyPath), false);
      assert.deepEqual(await daemonRequest(schedulerClient, 'vaults.unlock', unlock), { unlocked: true });
      assert.deepEqual(JSON.parse(readFileSync(keyPath, 'utf8')), keyRecord);
      const keyInode = statSync(keyPath).ino;
      assert.deepEqual(await daemonRequest(schedulerClient, 'vaults.unlock', unlock), { unlocked: true });
      assert.equal(statSync(keyPath).ino, keyInode);
      const connectRoot = join(scratch, 'new-binding');
      mkdirSync(connectRoot, { mode: 0o700 });
      const occupied = join(connectRoot, 'keep.txt');
      writeFileSync(occupied, 'keep');
      const connect = { server: serverId, vault: saved.vaultId, path: connectRoot };
      await assert.rejects(daemonRequest(schedulerClient, 'points.connect', connect), /confirmation required/);
      assert.equal(readFileSync(occupied, 'utf8'), 'keep');
      assert.equal(existsSync(join(connectRoot, '.nanosync')), false);
      rmSync(occupied);
      writeFileSync(join(connectRoot, '.nanosyncignore'), '/Nested/wrong-digest.txt\n', { mode: 0o600 });
      const connected = await daemonRequest(schedulerClient, 'points.connect', { ...connect, confirmNonempty: true });
      const marker = JSON.parse(readFileSync(join(connectRoot, '.nanosync'), 'utf8'));
      assert.deepEqual(marker, { version: 1, connectionId: connected.connectionId });
      const bindings = await daemonRequest(schedulerClient, 'points.list', {});
      assert.deepEqual(bindings.bindings.find(item => item.connectionId === connected.connectionId),
        { ...connected, serverAlias: 'fixture' });
      // Connect publishes the binding before background hydration completes.
      await daemonRequest(schedulerClient, 'points.pause', { connectionId: connected.connectionId });
      const hydrated = await daemonRequest(schedulerClient, 'sync', { path: connectRoot });
      assert.equal(hydrated.revisionId, synced.revisionId);
      assert.equal(hydrated.sequence, synced.sequence);
      assert.equal(readFileSync(join(connectRoot, 'moved-and-edited.txt'), 'utf8'), manualBytes);
      const differentKey = saved.masterKey === '00'.repeat(32) ? 'ff'.repeat(32) : '00'.repeat(32);
      const conflictingRecord = { ...keyRecord, masterKey: differentKey };
      writeFileSync(keyPath, JSON.stringify(conflictingRecord));
      await assert.rejects(daemonRequest(schedulerClient, 'vaults.unlock', unlock), /vault key differs/);
      assert.deepEqual(JSON.parse(readFileSync(keyPath, 'utf8')), conflictingRecord);
      daemon.kill('SIGTERM');
      assert.equal(await daemon.exited, 0);
      assert.equal(await result, cliDaemon ? '{"ok":true,"code":"OK","data":{"stopped":true}}\n' : '');
      assert.equal((await ready.read()).done, true);
      assert(!existsSync(join(schedulerClient, 'daemon', '.sync-owner')));
      assert(!existsSync(join(schedulerClient, 'daemon', 'control.sock')));
      const savedSchedule = JSON.parse(readFileSync(schedulePath, 'utf8'));
      assert.deepEqual(savedSchedule[binding.connectionId],
        { paused: true, lastSuccess: completed.lastSuccess });
    } finally {
      daemon.kill();
      await daemon.exited;
      ready.releaseLock();
    }
  }
  await coreImport(legacy, saved, master, scratch, (input, mode) => runProbe(binary, input, mode));
  await coreHistory(legacy, saved, master, scratch, (input, mode) => runProbe(binary, input, mode));
  await coreLayout(legacy, saved, master, scratch, (input, mode) => runProbe(binary, input, mode));
  await coreHydration(legacy, saved, master, scratch, (input, mode) => runProbe(binary, input, mode));
  await coreRecovery(legacy, saved, master, scratch,
    (input, mode) => runProbe(binary, input, mode),
    (input, mode, boundary) => killProbe(binary, input, mode, boundary));
  console.log('Blood replicas converged, including populated first sync and durable import recovery; unchanged heads skipped a full pass.');
} finally {
  try { await server?.stop(); } finally { rmSync(scratch, { recursive: true, force: true }); }
}
}
