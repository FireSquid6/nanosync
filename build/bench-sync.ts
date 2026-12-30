import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { parseArgs } from 'node:util';
import { TestHost } from '../apps/android/engine/host.test-helper.ts';
import { initializeServerOwner, approveLocalDevice, runServer } from '../packages/cli/src/server.ts';
import { provisionLocalVault } from '../packages/cli/src/local-provision.ts';
import { enrollServer, pendingEnrollments, servers, unlockVault, key } from '../packages/cli/src/vault-client.ts';

const { values } = parseArgs({ options: {
  files: { type: 'string', default: '100' },
  edits: { type: 'string', default: '1' },
  readers: { type: 'string', default: '1' },
  mib: { type: 'string', default: '0' },
} });

function amount(name: keyof typeof values, min: number, max: number) {
  const value = Number(values[name]);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`--${name} must be ${min}..${max}`);
  }
  return value;
}

const files = amount('files', 1, 10_000);
const edits = amount('edits', 1, 1000);
const readerCount = amount('readers', 1, 16);
const mib = amount('mib', 0, 1024);

async function freePort() {
  const socket = createServer();
  await new Promise<void>((resolve, reject) => socket.on('error', reject).listen(0, '127.0.0.1', resolve));
  const { port } = socket.address() as { port: number };
  await new Promise<void>(resolve => socket.close(() => resolve()));
  return port;
}

const root = mkdtempSync(join(realpathSync(tmpdir()), 'nanosync-bench-'));
const directory = join(root, 'server');
const password = randomUUID();

async function client(name: string, baseUrl: string, vaultId: string, recovery: string) {
  const home = join(root, name);
  await enrollServer(home, baseUrl, password, name, 0);
  approveLocalDevice(directory, pendingEnrollments(home)[0]!.deviceId);
  await enrollServer(home, baseUrl, undefined, name, 0);
  const registration = servers(home)[0]!;
  await unlockVault(home, registration, vaultId, recovery);

  const rootPath = join(home, 'files');
  const host = new TestHost(rootPath, join(home, 'journal'), fetch, baseUrl);
  host.incrementalJournal = true;
  const masterKeyHex = Buffer.from(key(home, registration.serverId, vaultId)!).toString('hex');
  const context = {
    server: { baseUrl, token: registration.token, deviceId: registration.deviceId },
    vault: { id: randomUUID(), vaultId, rootPath, masterKeyHex, effectiveMobileAllowed: false },
    allowHttp: true,
  };

  async function sync() {
    const metrics = {
      requests: 0, manifests: 0, digests: 0, listings: 0, nativeCopies: 0, journalWrites: 0,
    };
    host.failure = (method, args) => {
      // Don't retain gigabytes of Base64 request bodies in the test host's call history.
      host.calls.length = host.events.length = 0;
      if (method === 'http') {
        metrics.requests++;
        if (args.method === 'GET' && args.path.startsWith('/v1/objects/manifest/')) metrics.manifests++;
      }
      if (method === 'stageWrite' && args.sourceId) metrics.nativeCopies++;
      if (method === 'digest') metrics.digests++;
      if (method === 'listDirectory') metrics.listings++;
      if (method === 'journalSnapshot' || method === 'journalPatch') metrics.journalWrites++;
    };
    const { revisionId, sequence } = await host.run(context);
    return { revisionId, sequence, ...metrics };
  }
  return { rootPath, sync };
}

type Client = Awaited<ReturnType<typeof client>>;
async function measure(scenario: string, clients: Client[]) {
  const cpu = process.cpuUsage(), start = performance.now();
  const results = await Promise.all(clients.map(device => device.sync()));
  const elapsedMs = Math.round(performance.now() - start), used = process.cpuUsage(cpu);
  const revision = results[0]!.revisionId;
  if (!revision || results.some(result => result.revisionId !== revision)) {
    throw new Error('clients diverged');
  }
  const cpuMs = Math.round((used.user + used.system) / 1000);
  const stats = results.map(({ revisionId, ...counters }) => counters);
  console.log(JSON.stringify({ scenario, files, mib, elapsedMs, cpuMs, clients: stats }));
  return revision;
}

let server: Awaited<ReturnType<typeof runServer>> | undefined;
try {
  mkdirSync(directory, { mode: 0o700 });
  writeFileSync(join(directory, 'pepper.hex'), randomBytes(32).toString('hex'), { mode: 0o600 });
  await initializeServerOwner(directory, password);
  let recovery = '';
  const { vaultId } = await provisionLocalVault(directory, 'Benchmark', async text => { recovery = text; });
  server = await runServer({ directory, port: await freePort(), scanIntervalMs: 3600000 });

  const writer = await client('writer', server.url, vaultId, recovery);
  const readers: Client[] = [];
  for (let index = 0; index < readerCount; index++) {
    readers.push(await client(`reader-${index}`, server.url, vaultId, recovery));
  }
  for (let index = 0; index < files; index++) {
    writeFileSync(join(writer.rootPath, String(index)), `content ${index}`);
  }
  for (let index = 0; index < mib; index++) {
    appendFileSync(join(writer.rootPath, 'large'), randomBytes(1024 * 1024));
  }

  const initial = await measure('import', [writer]);
  if (await measure('unchanged', [writer]) !== initial) throw new Error('idle client published a revision');
  if (await measure('download', readers) !== initial) throw new Error('initial download diverged');

  let latest = initial;
  for (let index = 0; index < edits; index++) {
    writeFileSync(join(writer.rootPath, '0'), `changed ${index}`);
    const next = await measure('edit', [writer]);
    if (next === latest) throw new Error('missing edit');
    latest = next;
  }
  if (await measure('catch-up', readers) !== latest) throw new Error('edit did not converge');
} finally {
  await server?.stop();
  rmSync(root, { recursive: true, force: true });
}
