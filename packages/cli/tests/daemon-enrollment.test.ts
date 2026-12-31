import { expect, spyOn, test } from 'bun:test';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDaemon } from '../src/daemon.ts';
import { daemonRequest } from '../src/daemon-rpc.ts';
import { main } from '../src/main.ts';
import { secureCreate } from '../src/security.ts';
import { enrollServer, pendingEnrollments, servers } from '../src/vault-client.ts';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'daemon-enrollment-'));
  const pending = { url: 'http://localhost:1234', token: 'A'.repeat(43), deviceId: randomUUID(),
    name: 'desktop', alias: 'home', fingerprint: Buffer.alloc(32, 1).toString('base64url'),
    serverId: randomUUID(), expiresAtMs: Number.MAX_SAFE_INTEGER };
  mkdirSync(join(root, 'pending'), { mode: 0o700 });
  const pendingPath = join(root, 'pending', createHash('sha256').update(pending.url).digest('hex') + '.json');
  secureCreate(pendingPath, JSON.stringify(pending));
  function approved() {
    mkdirSync(join(root, 'servers'), { mode: 0o700, recursive: true });
    secureCreate(join(root, 'servers', `${pending.serverId}.json`), JSON.stringify({ version: 1,
      serverId: pending.serverId, baseUrl: pending.url, deviceId: pending.deviceId, name: pending.alias, token: pending.token }));
  }
  return { root, pending, pendingPath, approved };
}

test('approval wait permits unrelated removal while duplicate enrollment stays serialized', async () => {
  const f = fixture();
  const unrelatedId = randomUUID();
  mkdirSync(join(f.root, 'servers'), { mode: 0o700 });
  secureCreate(join(f.root, 'servers', `${unrelatedId}.json`), JSON.stringify({ version: 1,
    serverId: unrelatedId, baseUrl: 'http://localhost:5678', deviceId: randomUUID(), name: 'other', token: 'B'.repeat(43) }));
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  const nativeFetch = globalThis.fetch;
  let submissions = 0;
  globalThis.fetch = capabilityFetch(async () => {
    submissions++;
    entered.resolve();
    await release.promise;
    return Response.json({ status: 'approved' });
  });
  const daemon = await startDaemon({ directory: f.root });
  const controller = new AbortController();
  const params = { url: f.pending.url, alias: 'home', deviceName: 'desktop', waitMs: Number.MAX_SAFE_INTEGER };
  const first = daemonRequest(f.root, 'connections.enroll', params, controller.signal);
  const outcomes = [first.catch(error => error)];
  try {
    await entered.promise;
    const queued = Promise.withResolvers<void>();
    outcomes.push(daemonRequest(f.root, 'connections.enroll', { ...params, url: `${params.url}/` }, undefined,
      event => { if (event.message === 'Waiting for an earlier enrollment…') queued.resolve(); }).catch(error => error));
    await queued.promise;
    expect(await daemonRequest(f.root, 'connections.remove', { server: unrelatedId })).toMatchObject({ removed: true });
    release.resolve();
    const results = await Promise.all(outcomes);
    expect(results).toEqual([expect.objectContaining({ status: 'approved', deviceId: f.pending.deviceId }),
      expect.objectContaining({ status: 'approved', deviceId: f.pending.deviceId })]);
    expect(submissions).toBe(1);
    expect(pendingEnrollments(f.root)).toEqual([]);
  } finally {
    controller.abort();
    release.resolve();
    await daemon.stop();
    await Promise.all(outcomes);
    globalThis.fetch = nativeFetch;
    rmSync(f.root, { recursive: true, force: true });
  }
});

const capabilities = { protocolVersions: [1], revisionFormatVersions: [1], objectFormatVersions: [1], objectTypes: ['manifest'],
  webAdministration: { enabled: false }, limits: { maximumObjectCiphertextBytes: 8192, maximumReferencesPerRevision: 1,
    maximumParents: 1, maximumPresenceQuery: 1, maximumPageSize: 1, maximumJsonMetadataBytes: 1024,
    maximumIdempotencyKeyLength: 32, chunkSizeBytes: 4194304 } };
function capabilityFetch(next: (input: string | URL | Request, init?: RequestInit) => Promise<Response>): typeof fetch {
  return ((input: string | URL | Request, init?: RequestInit) => new URL(String(input)).pathname === '/v1/capabilities'
    ? Promise.resolve(Response.json(capabilities)) : next(input, init)) as typeof fetch;
}

test('aborted enrollment cannot persist approval even when transport returns after cancellation', async () => {
  const f = fixture();
  const nativeFetch = globalThis.fetch;
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  const controller = new AbortController();
  const log = spyOn(console, 'log').mockImplementation(() => {});
  globalThis.fetch = capabilityFetch(async () => {
    entered.resolve();
    await release.promise;
    return Response.json({ status: 'approved' });
  });
  try {
    const result = enrollServer(f.root, f.pending.url, undefined, 'desktop', Number.MAX_SAFE_INTEGER,
      { alias: 'home', signal: controller.signal }).catch(error => error);
    await entered.promise;
    controller.abort();
    release.resolve();
    expect(await result).toMatchObject({ code: 'INTERRUPTED', exitCode: 130 });
    expect(servers(f.root)).toEqual([]);
    expect(pendingEnrollments(f.root)).toEqual([f.pending]);
  } finally {
    release.resolve();
    globalThis.fetch = nativeFetch;
    log.mockRestore();
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('same alias on different servers serializes even before login creates pending state', async () => {
  const f = fixture();
  unlinkSync(f.pendingPath);
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  const nativeFetch = globalThis.fetch;
  let logins = 0;
  globalThis.fetch = capabilityFetch(async (input) => {
    if (new URL(String(input)).pathname === '/v1/auth/password') {
      logins++;
      entered.resolve();
      await release.promise;
      return Response.json({ sessionToken: 'A'.repeat(43) });
    }
    return Response.json({ status: 'approved' });
  });
  const daemon = await startDaemon({ directory: f.root });
  const params = { url: f.pending.url, alias: 'home', deviceName: 'desktop', password: 'owner-password', waitMs: 0 };
  const first = daemonRequest(f.root, 'connections.enroll', params).catch(error => error);
  try {
    await entered.promise;
    const queued = Promise.withResolvers<void>();
    const second = daemonRequest(f.root, 'connections.enroll', { ...params, url: 'http://localhost:5678' }, undefined,
      event => { if (event.message === 'Waiting for an earlier enrollment…') queued.resolve(); }).catch(error => error);
    await queued.promise;
    release.resolve();
    expect(await first).toMatchObject({ status: 'approved' });
    expect(await second).toMatchObject({ code: 'CONFLICT' });
    expect(logins).toBe(1);
    expect(servers(f.root)).toHaveLength(1);
    expect(pendingEnrollments(f.root)).toEqual([]);
  } finally {
    release.resolve();
    await daemon.stop();
    await first;
    globalThis.fetch = nativeFetch;
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('shutdown drains active and queued enrollments without committing late approval', async () => {
  const f = fixture();
  const entered = Promise.withResolvers<void>(), aborted = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  const nativeFetch = globalThis.fetch;
  let submissions = 0;
  globalThis.fetch = capabilityFetch(async (_input, init) => {
    submissions++;
    init?.signal?.addEventListener('abort', () => aborted.resolve(), { once: true });
    entered.resolve();
    await release.promise;
    return Response.json({ status: 'approved' });
  });
  const daemon = await startDaemon({ directory: f.root });
  const params = { url: f.pending.url, alias: 'home', deviceName: 'desktop', waitMs: Number.MAX_SAFE_INTEGER };
  const first = daemonRequest(f.root, 'connections.enroll', params).catch(error => error);
  let second: Promise<unknown> | undefined;
  try {
    await entered.promise;
    const queued = Promise.withResolvers<void>();
    second = daemonRequest(f.root, 'connections.enroll', params, undefined,
      event => { if (event.message === 'Waiting for an earlier enrollment…') queued.resolve(); }).catch(error => error);
    await queued.promise;
    const stopping = daemon.stop();
    await aborted.promise;
    await expect(startDaemon({ directory: f.root })).rejects.toThrow('another live process');
    release.resolve();
    await stopping;
    expect(await first).toBeInstanceOf(Error);
    expect(await second).toBeInstanceOf(Error);
    expect(submissions).toBe(1);
    expect(servers(f.root)).toEqual([]);
    expect(pendingEnrollments(f.root)).toEqual([f.pending]);
    const restarted = await startDaemon({ directory: f.root });
    await restarted.stop();
  } finally {
    release.resolve();
    await daemon.stop();
    await Promise.all([first, second]);
    globalThis.fetch = nativeFetch;
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('CLI add reconciles approved credentials left beside pending enrollment after interrupted cleanup', async () => {
  const f = fixture();
  f.approved();
  const daemon = await startDaemon({ directory: f.root });
  const log = spyOn(console, 'log').mockImplementation(() => {});
  const fetchMock = spyOn(globalThis, 'fetch').mockImplementation(Object.assign(
    async () => { throw new Error('reconciliation must not contact the server'); },
    { preconnect: globalThis.fetch.preconnect },
  ));
  try {
    expect(await main(['client', 'connections', 'add', '--client-dir', f.root, '--url', f.pending.url,
      '--json', '--non-interactive'])).toBe(0);
    expect(existsSync(f.pendingPath)).toBe(false);
    expect(servers(f.root)).toHaveLength(1);
    expect(pendingEnrollments(f.root)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    fetchMock.mockRestore();
    log.mockRestore();
    await daemon.stop();
    rmSync(f.root, { recursive: true, force: true });
  }
});
