import assert from "node:assert/strict";
import {
  realpathSync, mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync, existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { TestHost } from "../android/engine/host.test-helper.ts";
import { Bridge } from "../android/engine/bridge.ts";
import { Journal } from "../android/engine/journal.ts";
import {
  OWNER_GENESIS_AUTHOR_ID, parsePersistedRevisionEnvelope, enrollmentVerificationCode,
} from "../../packages/protocol/src/index.ts";
import {
  generateRecoverySecret, generateVaultMasterKey, displayRecoverySecret,
  encryptManifest, wrapMasterKey, referenceSetMac,
} from "../../packages/sync-core/src/index.ts";
import {
  Argon2idPasswordHasher, AuthenticationService, OwnerOperations, ServerMaintenance, createServerHandler,
} from "../../packages/server-core/src/index.ts";
import {
  AuthenticationRepository, BootstrapRepository, MaintenanceRepository, ObjectCatalogRepository,
  RevisionRepository, ServerMetadataDatabase, VaultRepository,
} from "../../packages/server-metadata/src/index.ts";
import { LocalFilesystem } from "../../packages/server-object-storage/src/index.ts";

const device = process.env.IOS_SIMULATOR;
assert(device && /^[0-9A-F-]{36}$/i.test(device), "Set IOS_SIMULATOR to an explicit booted simulator UUID");
const output = mkdtempSync(join(realpathSync(tmpdir()), "ios-interop-"));
const bundle = `org.nanosync.fixture.x${randomUUID().replaceAll("-", "")}`;
const password = randomUUID();
const owner = { origin: "server-local", actorId: null } as const;
const database = new ServerMetadataDatabase(":memory:");
const filesystem = new LocalFilesystem(join(output, "objects"));
const operations = new OwnerOperations(database, filesystem);
const vaultId = randomUUID();
const master = generateVaultMasterKey();
const recovery = generateRecoverySecret();
const secondId = randomUUID();
const secondSecret = generateRecoverySecret();

async function start() {
  await filesystem.existsBatch([]);
  const bootstrap = new BootstrapRepository(database);
  const verifier = await new Argon2idPasswordHasher().hash(Buffer.from(password));
  bootstrap.initializeOwner(randomUUID(), verifier, Date.now());
  await createVault(vaultId, "Simulator", master, recovery);
  await createVault(secondId, "Other", generateVaultMasterKey(), secondSecret);

  const auth = new AuthenticationRepository(database);
  return createServerHandler({
    filesystem, bootstrap, owner: operations,
    catalog: new ObjectCatalogRepository(database),
    revisions: new RevisionRepository(database),
    vaults: new VaultRepository(database),
    maintenance: new ServerMaintenance(new MaintenanceRepository(database), filesystem),
    authentication: new AuthenticationService(auth, { pepper: randomBytes(32) }),
  });
}

async function createVault(vaultId: string, name: string, key: Uint8Array, secret: Uint8Array) {
  const genesis = { vaultId, revisionId: randomUUID(), parents: [], creatingDeviceId: OWNER_GENESIS_AUTHOR_ID };
  const encrypted = await encryptManifest({ ...genesis, version: 1,
    entries: [{ id: randomUUID(), parentId: null, name: "", kind: "directory" }] }, key);
  const revision = parsePersistedRevisionEnvelope({ ...genesis, protocolVersion: 1, revisionFormatVersion: 1,
    createdAt: new Date().toISOString(), encryptedManifestObjectId: encrypted.reference.objectId,
    references: [encrypted.reference], referenceSetMac: "0".repeat(64) });
  await operations.createVault(owner, { vaultId, name, recoveryWrap: await wrapMasterKey(key, secret, vaultId),
    genesisRevision: { ...revision, referenceSetMac: await referenceSetMac(revision, key) },
    frame: Buffer.from(encrypted.frame).toString("base64url") });
}

async function peer(origin: string) {
  const deviceId = randomUUID();
  async function post(path: string, data: object, token?: string) {
    const headers = new Headers({ "content-type": "application/json" });
    if (token) headers.set("authorization", `Bearer ${token}`);
    const body = JSON.stringify({ protocolVersion: 1, ...data });
    const response = await fetch(origin + path, { method: "POST", headers, body });
    assert(response.ok, `${path}: ${response.status}`);
    return await response.json() as { sessionToken: string };
  }
  const { sessionToken: token } = await post("/v1/auth/password", { password });
  await post("/v1/auth/enrollments", { deviceId, displayName: "peer", platform: "android", clientVersion: "1",
    fingerprint: randomBytes(32).toString("base64url") }, token);
  operations.decideEnrollment(owner, { protocolVersion: 1, deviceId, decision: "approve" });
  const root = join(output, "peer");
  const host = new TestHost(root, join(output, "private"), fetch, origin);
  const sync = () => host.run({ server: { baseUrl: origin, deviceId, token }, allowHttp: true,
    vault: { id: vaultId, vaultId, rootPath: root, masterKeyHex: Buffer.from(master).toString("hex") } });
  return { root, sync };
}

async function run(...cmd: string[]) {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "inherit" });
  const text = await new Response(proc.stdout).text();
  if (await proc.exited !== 0) {
    const errors = text.split("\n").filter(line => line.includes("error:") || line.includes("failed"));
    throw new Error(`${cmd[0]} failed: ${errors.join("\n") || text.slice(-3000)}`);
  }
  return text.trim();
}
const sim = (...args: string[]) => run("xcrun", "simctl", ...args);

function timings(trace: string, method: "listDirectory" | "digest") {
  return Array.from(trace.matchAll(new RegExp(`End ${method} (\\d+) us`, "g")), match => Number(match[1]));
}
const total = (times: number[]) => times.reduce((sum, time) => sum + time, 0);

async function exercise(peerOrigin: string, origin: string) {
  const home = await sim("get_app_container", device!, bundle, "data");
  const local = join(home, "Documents", "Fixture");
  const other = await peer(peerOrigin);
  async function step(action: string, args: object = {}, expectedError?: RegExp) {
    console.log(`iOS: ${action}`);
    const report = join(home, "Library/result.json");
    rmSync(report, { force: true });
    writeFileSync(join(home, "Library/fixture.json"), JSON.stringify({ action, ...args }), { mode: 0o600 });
    const trace = await sim("launch", "--console", device!, bundle, "--fixture");
    const result = JSON.parse(readFileSync(report, "utf8"));
    result.trace = trace;
    if (result.failure && expectedError) { assert.match(result.failure, expectedError); return result; }
    assert(!result.failure, result.failure);
    const problem = result.vaults[0]?.error;
    if (expectedError) assert.match(problem ?? "", expectedError);
    else assert(!problem, problem);
    return result;
  }

  await step("enroll", { origin: peerOrigin, password }, /HTTPS required/);
  const redirect = Bun.serve({ hostname: "127.0.0.1", port: 0,
    fetch: () => Response.redirect(peerOrigin + "/v1/auth/password", 307),
  });
  try {
    await step("enroll", { origin: redirect.url.origin, password, allowHTTP: true }, /redirect refused/);
  } finally { await redirect.stop(true); }
  if (origin !== peerOrigin) {
    await step("enroll", { origin, password }, /certificate|secure connection/i);
    await sim("keychain", device!, "add-root-cert", join(output, "localhost.pem"));
  }
  const credentials = { origin, password, allowHTTP: origin === peerOrigin };
  const pending = (await step("enroll", credentials)).servers[0];
  await step("enroll", credentials, /already added/);
  assert.equal(pending.status, "pending");
  const request = operations.pending(owner).find(item => item.deviceId === pending.id.toLowerCase())!;
  assert(request.fingerprint);
  const fingerprint = Buffer.from(pending.fingerprint, "base64");
  const code = pending.id + "-" + fingerprint.subarray(0, 8).toString("hex").toUpperCase();
  assert.equal(enrollmentVerificationCode(request.deviceId, request.fingerprint), code);
  operations.decideEnrollment(owner, { protocolVersion: 1, deviceId: request.deviceId, decision: "approve" });
  assert.equal((await step("approve")).servers[0].status, "approved");

  mkdirSync(local, { recursive: true });
  writeFileSync(join(local, "phone"), "local");
  writeFileSync(join(local, ".nanosyncignore"), "skip\n");
  writeFileSync(join(local, "skip"), "private");
  writeFileSync(join(other.root, "note"), "original");
  await other.sync();
  await step("connect", { vaultId, recovery: "wrong" }, /recovery|secret|invalid/i);
  await step("connect", { vaultId, recovery: await displayRecoverySecret(recovery) });
  assert((await step("sync")).vaults[0].lastSync);
  const pinned = (await step("pin")).vaults[0];
  const group = await sim("get_app_container", device!, bundle, `group.${bundle}`);
  const widgetFile = join(group, "Widget", "pinned-vault.json");
  const widget = () => JSON.parse(readFileSync(widgetFile, "utf8"));
  assert.deepEqual(widget(), {
    id: pinned.id, name: "Simulator", status: "Last sync OK", lastSuccess: pinned.lastSync,
  });
  assert.equal(readFileSync(join(local, "note"), "utf8"), "original");
  await other.sync();
  assert.equal(readFileSync(join(other.root, "phone"), "utf8"), "local");
  assert(!existsSync(join(other.root, "skip")));

  const idle = await step("idle");
  assert.equal(idle.trace.match(/Sync started/g)?.length, 2, "an unchanged head must skip WebKit until the scan deadline");
  await other.sync();
  assert.equal(readFileSync(join(other.root, "idle-check", "nested"), "utf8"), "local edit");
  rmSync(join(local, "idle-check"), { recursive: true });

  renameSync(join(local, "phone"), join(local, "renamed"));
  await step("pause");
  assert.equal(widget().status, "Paused");
  await other.sync();
  assert(existsSync(join(other.root, "phone")));
  const manual = (await step("once")).vaults[0];
  assert(manual.paused && manual.policy === "Wi-Fi only");
  await other.sync();
  assert.equal(readFileSync(join(other.root, "renamed"), "utf8"), "local");
  await step("wifi");

  writeFileSync(join(other.root, "note"), "remote change");
  writeFileSync(join(local, "note"), "local change");
  await other.sync();
  const conflict = (await step("resume")).vaults[0].conflicts;
  assert.equal(conflict.length, 1);
  const copies = ["note", conflict[0]].map(file => readFileSync(join(local, file), "utf8"));
  assert.deepEqual(copies.sort(), ["local change", "remote change"]);
  await other.sync();

  const second = { vaultId: secondId, recovery: await displayRecoverySecret(secondSecret) };
  await step("overlap", second, /overlaps/);
  await step("second", second);
  renameSync(local, local + "-moved");
  mkdirSync(local);
  const isolated = await step("sync", {}, /replaced/);
  assert(isolated.vaults[1].lastSync);
  rmSync(local, { recursive: true });
  renameSync(local + "-moved", local);

  symlinkSync("/", join(local, "unsafe"));
  await step("sync", {}, /unsafe/i);
  unlinkSync(join(local, "unsafe"));

  unlinkSync(join(other.root, "renamed"));
  mkdirSync(join(other.root, "sub"));
  const large = randomBytes(4194304 + 37);
  writeFileSync(join(other.root, "sub", "large"), large);
  await other.sync();

  const storage = join(home, "Library/Application Support", isolated.vaults[0].id);
  const unexpected = () => { throw new Error('read-only journal inspection'); };
  const journal = () => new Journal(new Bridge({
    sync(method) {
      assert.equal(method, 'journalRead');
      const snapshot = JSON.parse(readFileSync(join(storage, 'journal'), 'utf8'));
      const path = join(storage, 'journal.patch');
      const patch = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
      return JSON.stringify({ ok: true, value: { snapshot, patch } });
    },
    request: unexpected, event: unexpected, finish: unexpected, fail: unexpected,
  })).state;
  async function interrupt(method: string) {
    const applied = journal().heads.applied;
    console.log(`iOS: interrupt after ${method}`);
    writeFileSync(join(home, "Library/fixture.json"), JSON.stringify({ action: "sync" }));
    await run("env", `SIMCTL_CHILD_INTERRUPT_AFTER=${method}`,
      "xcrun", "simctl", "launch", "--console", device!, bundle, "--fixture");
    assert.deepEqual(journal().heads.applied, applied);
  }
  await interrupt("chunk");
  const intent = journal().applies[0];
  assert(intent && Object.values(intent.files).some(file => file.offset === 4194304));
  assert(!existsSync(join(local, "sub", "large")));
  await interrupt("stageCommit");
  assert(readFileSync(join(local, "sub", "large")).equals(large));
  await step("background");
  assert.equal(journal().applies.length, 0);
  assert(!existsSync(join(local, "renamed")));
  assert(readFileSync(join(local, "sub", "large")).equals(large));

  const upload = randomBytes(4194304 + 5);
  writeFileSync(join(local, "upload"), upload);
  await interrupt("publish");
  assert.equal(journal().proposal?.state, "prepared");
  await step("sync");
  assert.equal(journal().proposal, null);
  await other.sync();
  assert(readFileSync(join(other.root, "upload")).equals(upload));

  const noOp = await step("sync");
  const listings = timings(noOp.trace, "listDirectory");
  const digests = timings(noOp.trace, "digest");
  console.log(`iOS no-op: ${listings.length} directory listings (${total(listings)} µs), ` +
    `${digests.length} file hashes (${total(digests)} µs)`);
  assert.equal(listings.length, 3, "one listing per directory across the two vaults");
  assert.equal(digests.length, 4, "one digest per included file");

  if (process.env.IOS_DISPOSABLE_TLS === device) {
    await step("pause");
    console.log("iOS: XCUITest dashboard");
    await run("env", `TEST_RUNNER_NANOSYNC_FIXTURE=${bundle}`,
      `TEST_RUNNER_NANOSYNC_PINNED_VAULT=${pinned.id}`, `NANOSYNC_BUN=${process.execPath}`,
      "xcodebuild", "-project", "apps/ios/Nanosync.xcodeproj", "-scheme", "Nanosync",
      "-destination", `platform=iOS Simulator,id=${device}`, "-parallel-testing-enabled", "NO",
      "-derivedDataPath", join(output, "UI"), "test");
  }

  operations.markVaultDeleted(owner, vaultId);
  assert((await step("sync")).vaults[0].deleted);
  assert.equal(widget().status, "Removed on server");
  const disconnected = await step("disconnect");
  assert.equal(disconnected.servers.length, 0);
  assert.equal(disconnected.pinnedVaultID, undefined);
  assert(!existsSync(widgetFile));
  assert(!existsSync(storage));
  assert(readFileSync(join(local, "sub", "large")).equals(large));
  console.log("Simulator interoperability passed");
}

try {
  await run("bash", "apps/ios/build.sh", output,
    "SWIFT_ACTIVE_COMPILATION_CONDITIONS=DEBUG SIMULATOR_TEST", `NANOSYNC_BUNDLE_ID=${bundle}`);
  await sim("install", device, join(output, "Build/Products/Debug-iphonesimulator/Nanosync.app"));
  try {
    const fetch = await start();
    const options = { hostname: "127.0.0.1", port: 0, fetch };
    const server = Bun.serve(options);
    let secure: ReturnType<typeof Bun.serve> | undefined;
    try {
      if (process.env.IOS_DISPOSABLE_TLS === device) {
        const cert = join(output, "localhost.pem"), key = join(output, "localhost.key");
        await run("openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256",
          "-nodes", "-days", "1", "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
          "-addext", "extendedKeyUsage=serverAuth", "-keyout", key, "-out", cert);
        secure = Bun.serve({ ...options, tls: { cert: Bun.file(cert), key: Bun.file(key) } });
      }
      await exercise(server.url.origin, secure?.url.origin ?? server.url.origin);
    } finally { await secure?.stop(true); await server.stop(true); }
  } finally { await sim("uninstall", device, bundle); }
} finally {
  database.close();
  rmSync(output, { force: true, recursive: true });
}
