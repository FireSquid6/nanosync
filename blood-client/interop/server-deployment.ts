import assert from 'node:assert/strict';
import { randomBytes, randomUUID, X509Certificate } from 'node:crypto';
import {
  chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  readlinkSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { request as httpsRequest } from 'node:https';
import { join, resolve } from 'node:path';
import { checkServerIdentity } from 'node:tls';
import { adminAssets } from '../../packages/admin-ui/generated/assets.ts';

import { decodeRecoverySecret, decryptObject, encryptChunk, unwrapMasterKey } from '../../packages/sync-core/src/index.ts';
import { relayObject } from './server-deployment-relay.ts';

// Test-only six-request proxy, optionally one exact chunk route; not a deployment proxy.
let stage = 'arguments';
let scratch: string | undefined;
let child: Bun.Subprocess<'ignore', 'pipe', 'pipe'> | undefined;
let proxy: ReturnType<typeof Bun.serve> | undefined;
let reservation: Bun.TCPSocketListener<undefined> | undefined;
let succeeded = false;

function check(condition: unknown, label: string): asserts condition {
  stage = label;
  assert(condition);
}
function socketRows(file: string) {
  return readFileSync(file, 'utf8').trim().split('\n').slice(1);
}
function listeners() {
  return ['/proc/net/tcp', '/proc/net/tcp6'].flatMap(file => socketRows(file)
    .map(row => row.trim().split(/\s+/))
    .filter(columns => columns[3] === '0A')
    .map(columns => columns[1]!)).sort();
}

try {
  const chunkMode = process.argv[6] === '--ordinary-chunk';
  check(Bun.version === '1.4.2' && (process.argv.length === 6
    || (chunkMode && process.argv.length === 7)), 'pinned_bun_arguments');
  const binary = resolve(process.argv[2]!);
  const openssl = resolve(process.argv[3]!);
  check(readlinkSync('/proc/self/ns/net') !== process.argv[4], 'new_network_namespace');
  check(readlinkSync('/proc/self/ns/pid') !== process.argv[5], 'new_pid_namespace');
  const interfaces = readFileSync('/proc/net/dev', 'utf8').trim().split('\n').slice(2)
    .map(line => line.split(':')[0]!.trim());
  check(JSON.stringify(interfaces) === '["lo"]', 'private_loopback_only');
  for (const file of ['/proc/net/tcp', '/proc/net/tcp6', '/proc/net/udp', '/proc/net/udp6']) {
    check(socketRows(file).length === 0, 'initial_socket_tables_empty');
  }
  proxy = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response('ready') });
  check(await (await fetch(proxy.url)).text() === 'ready', 'completed_loopback_request');
  await proxy.stop(true);
  proxy = undefined;
  console.log('PRIVATE_NAMESPACE_LOOPBACK_PASS');

  process.umask(0o077);
  scratch = mkdtempSync('/tmp/ns-server-deployment-');
  const bin = join(scratch, 'bin');
  mkdirSync(bin, { mode: 0o700 });
  const cli = join(bin, 'nanosync');
  copyFileSync(binary, cli);
  chmodSync(cli, 0o700);
  const root = join(scratch, 'server');
  const passwordFile = join(scratch, 'password');
  const password = randomBytes(32).toString('base64url');
  writeFileSync(passwordFile, password + '\n', { mode: 0o600 });
  const env = { PATH: bin, HOME: scratch, TMPDIR: scratch, TERM: 'dumb' };
  const init = Bun.spawn([cli, 'server', 'init', '--server-dir', root,
    '--password-file', passwordFile, '--json', '--non-interactive'], {
    env, cwd: scratch, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  stage = 'normal_password_file_init';
  const [initCode, initOut, initErr] = await Promise.all([
    init.exited, new Response(init.stdout).text(), new Response(init.stderr).text(),
  ]);
  check(initCode === 0 && JSON.parse(initOut).data.initialized === true
    && !initOut.includes(password) && !initErr.includes(password), 'normal_password_file_init');
  unlinkSync(passwordFile);

  async function owner(args: string[]) {
    const operation = Bun.spawn([cli, 'server', ...args, '--server-dir', root,
      '--json', '--non-interactive'], {
      env, cwd: scratch!, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    });
    const [code, out, err] = await Promise.all([operation.exited,
      new Response(operation.stdout).text(), new Response(operation.stderr).text()]);
    check(code === 0 && !out.includes(password) && !err.includes(password), 'normal_owner_cli');
    const result = JSON.parse(out);
    check(result.ok === true && result.code === 'OK', 'normal_owner_result');
    return result.data;
  }
  const recoveryFile = join(scratch, 'recovery');
  let vaultId = '';
  if (chunkMode) {
    stage = 'normal_cli_vault_creation';
    vaultId = (await owner(['vaults', 'create', '--name', 'TLS chunk fixture',
      '--recovery-output', recoveryFile])).vaultId;
  }

  function certificate(args: string[]) {
    stage = 'local_certificate_generation';
    const result = Bun.spawnSync([openssl, ...args], {
      env, cwd: scratch!, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    });
    check(result.exitCode === 0, 'local_certificate_generation');
  }
  certificate(['req', '-x509', '-newkey', 'rsa:2048', '-noenc', '-days', '1',
    '-subj', '/CN=Disposable nanosync fixture CA', '-keyout', 'ca.key', '-out', 'ca.pem',
    '-addext', 'basicConstraints=critical,CA:TRUE',
    '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
  certificate(['req', '-new', '-newkey', 'rsa:2048', '-noenc', '-subj', '/CN=localhost',
    '-keyout', 'leaf.key', '-out', 'leaf.csr']);
  writeFileSync(join(scratch, 'leaf.ext'), 'basicConstraints=critical,CA:FALSE\n'
    + 'keyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n'
    + 'subjectAltName=DNS:localhost\n', { mode: 0o600 });
  certificate(['x509', '-req', '-in', 'leaf.csr', '-CA', 'ca.pem', '-CAkey', 'ca.key',
    '-set_serial', '2', '-days', '1', '-extfile', 'leaf.ext', '-out', 'leaf.pem']);
  const ca = readFileSync(join(scratch, 'ca.pem'));
  const leaf = readFileSync(join(scratch, 'leaf.pem'));
  check(new X509Certificate(ca).ca && new X509Certificate(leaf).checkHost('localhost') === 'localhost',
    'ca_and_localhost_san');

  reservation = Bun.listen({ hostname: '127.0.0.1', port: 0, socket: { data() {} } });
  const backendPort = reservation.port!;
  const backend = `http://127.0.0.1:${backendPort}`;
  let origin = '';
  let forwarded = 0;
  let proxyFailure = false;
  let objectPath: string | undefined;
  let objectsForwarded = 0;
  proxy = Bun.serve({ hostname: '127.0.0.1', port: 0,
    tls: { cert: leaf, key: readFileSync(join(scratch, 'leaf.key')) },
    async fetch(incoming) {
      try {
        const url = new URL(incoming.url);
        assert.equal(url.origin, origin);
        assert.equal(incoming.headers.get('host'), new URL(origin).host);
        const objectRoute = chunkMode && objectPath !== undefined && url.pathname === objectPath;
        const setupRoute = chunkMode && ['/v1/auth/password', '/v1/auth/enrollments',
          '/v1/auth/enrollments/status', '/v1/recovery-wrap'].includes(url.pathname);
        assert(objectRoute || setupRoute
          || ['/v1/capabilities', '/admin', '/admin/api/session'].includes(url.pathname));
        assert.equal(url.search, '');
        assert(![...incoming.headers.keys()].some(name =>
          name === 'forwarded' || name.startsWith('x-forwarded-')));
        const headers = new Headers({ host: new URL(origin).host });
        const names = ['origin', 'x-nanosync-csrf', 'content-type', 'cookie'];
        if (chunkMode) names.push('authorization', 'x-nanosync-vault-id', 'content-length',
          'x-nanosync-protocol-version', 'x-nanosync-object-format-version',
          'x-nanosync-ciphertext-sha256', 'idempotency-key');
        for (const name of names) {
          const value = incoming.headers.get(name);
          if (value !== null) headers.set(name, value);
        }
        if (objectRoute) {
          assert(['GET', 'PUT'].includes(incoming.method));
          const response = await relayObject(incoming, backend + objectPath, headers);
          objectsForwarded++;
          return response;
        }
        const body = await incoming.arrayBuffer();
        assert(body.byteLength <= 4096);
        const response = await fetch(backend + url.pathname, {
          method: incoming.method, headers, redirect: 'error',
          body: body.byteLength ? body : undefined,
        });
        forwarded++;
        return new Response(await response.arrayBuffer(), {
          status: response.status, headers: response.headers,
        });
      } catch {
        proxyFailure = true;
        return new Response(null, { status: 502 });
      }
    },
  });
  const tlsPort = proxy.port!;
  origin = `https://localhost:${tlsPort}`;
  reservation.stop();
  reservation = undefined;

  const ready = Promise.withResolvers<void>();
  child = Bun.spawn([cli, 'server', 'run', '--server-dir', root, '--web-ui',
    '--external-origin', origin, '--trusted-proxy', '127.0.0.1',
    '--host', '127.0.0.1', '--port', String(backendPort), '--json', '--non-interactive'], {
    env, cwd: scratch, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
  });
  const output = new Response(child.stdout).text();
  const errors = (async () => {
    let text = '';
    for await (const bytes of child!.stderr) {
      text += new TextDecoder().decode(bytes);
      assert(text.length <= 16384);
      if (text.includes(`Server listening at ${backend}/\n`)) ready.resolve();
    }
    return text;
  })();
  stage = 'normal_cli_listening_barrier';
  await Promise.race([ready.promise, child.exited.then(() => { throw Error('early exit'); })]);
  check(existsSync(join(root, '.sync-owner')), 'live_storage_ownership');
  const expectedListeners = [backendPort, tlsPort]
    .map(port => `0100007F:${port.toString(16).toUpperCase().padStart(4, '0')}`).sort();
  check(JSON.stringify(listeners()) === JSON.stringify(expectedListeners), 'only_two_private_listeners');

  function request(path: string, method = 'GET', headers: Record<string, string> = {},
    body?: string | Uint8Array, limit = 262144) {
    return new Promise<{ status: number; headers: import('node:http').IncomingHttpHeaders;
      body: string; bytes: Buffer }>(
      (resolveResponse, reject) => {
        const request = httpsRequest({ hostname: '127.0.0.1', port: tlsPort, servername: 'localhost',
          path, method, ca, rejectUnauthorized: true, agent: false,
          checkServerIdentity(hostname, cert) {
            assert.equal(hostname, 'localhost');
            return checkServerIdentity(hostname, cert);
          },
          headers: { host: new URL(origin).host, connection: 'close', ...headers },
        }, response => {
          const socket = response.socket as import('node:tls').TLSSocket;
          check(socket.authorized && socket.remoteAddress === '127.0.0.1'
            && socket.remotePort === tlsPort, 'verified_local_tls_peer');
          const chunks: Buffer[] = [];
          let length = 0;
          response.on('data', (bytes: Buffer) => {
            length += bytes.length;
            if (length > limit) response.destroy(Error('response bound'));
            else chunks.push(bytes);
          });
          response.on('error', reject);
          response.on('end', () => {
            const bytes = Buffer.concat(chunks);
            resolveResponse({ status: response.statusCode!, headers: response.headers,
              body: bytes.toString(), bytes });
          });
        });
        request.on('error', reject);
        request.end(body);
      });
  }
  stage = 'https_capabilities_request';
  const capabilities = await request('/v1/capabilities');
  const advertised = JSON.parse(capabilities.body).webAdministration;
  check(capabilities.status === 200 && advertised.enabled === true
    && advertised.url === origin + '/admin', 'completed_https_capabilities_barrier');
  stage = 'https_admin_html_request';
  const html = await request('/admin');
  check(html.status === 200 && html.body === adminAssets['/admin']!.body
    && html.headers['cache-control'] === 'no-store'
    && html.headers['content-type']?.startsWith('text/html'), 'embedded_admin_html_no_store');
  console.log('HTTPS_CAPABILITY_AND_ADMIN_PASS');

  stage = 'normal_owner_login_request';
  const login = await request('/admin/api/session', 'POST', { origin,
    'x-nanosync-csrf': 'login', 'content-type': 'application/json' }, JSON.stringify({ password }));
  const cookies = login.headers['set-cookie'];
  check(login.status === 200 && cookies?.length === 1
    && login.headers['cache-control'] === 'no-store', 'normal_login_no_store');

  const cookie = cookies[0]!;
  check(cookie.startsWith('nanosync_admin='), 'admin_cookie_name');
  for (const attribute of ['Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/admin']) {
    check(cookie.split('; ').includes(attribute), 'secure_session_cookie_attributes');
  }
  check(!/expires=|max-age=/i.test(cookie), 'session_cookie_not_persistent');

  const loginResult = JSON.parse(login.body);
  const auth = { origin, cookie: cookie.split(';')[0]!,
    'x-nanosync-csrf': loginResult.csrfToken as string };
  check(loginResult.authenticated === true, 'login_authenticated');
  check(typeof auth['x-nanosync-csrf'] === 'string'
    && auth['x-nanosync-csrf'].length > 0, 'login_csrf_token');

  stage = 'normal_session_inspection_request';
  const session = await request('/admin/api/session', 'GET', auth);
  check(session.status === 200 && session.headers['cache-control'] === 'no-store'
    && JSON.parse(session.body).authenticated === true
    && JSON.parse(session.body).csrfToken === auth['x-nanosync-csrf'], 'session_no_store');

  stage = 'normal_logout_request';
  const logout = await request('/admin/api/session', 'DELETE', auth);
  check(logout.status === 200 && logout.headers['cache-control'] === 'no-store'
    && JSON.parse(logout.body).authenticated === false
    && logout.headers['set-cookie']?.[0]?.includes('Max-Age=0')
    && logout.headers['set-cookie'][0].includes('; Secure'), 'logout_no_store_cookie_clear');

  stage = 'logged_out_session_request';
  const loggedOut = await request('/admin/api/session', 'GET', auth);
  check(loggedOut.status === 401, 'logout_invalidates_session');
  check(loggedOut.headers['cache-control'] === 'no-store', 'logged_out_no_store');
  check(!proxyFailure && forwarded === 6, 'six_normal_requests_forwarded');
  console.log('HTTPS_OWNER_SESSION_LOGOUT_PASS');

  if (chunkMode) {
    async function api(path: string, expected: number, token?: string, body?: unknown,
      extra: Record<string, string> = {}) {
      const response = await request(path, body === undefined ? 'GET' : 'POST', {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...extra,
      }, body === undefined ? undefined : JSON.stringify(body));
      check(response.status === expected && response.headers['cache-control'] === 'no-store',
        'normal_authenticated_api');
      return JSON.parse(response.body);
    }
    stage = 'normal_https_password_login';
    const token = (await api('/v1/auth/password', 200, undefined,
      { protocolVersion: 1, password })).sessionToken as string;
    check(typeof token === 'string' && token.length > 0, 'normal_device_token');
    const deviceId = randomUUID();
    stage = 'normal_https_pending_enrollment';
    check((await api('/v1/auth/enrollments', 202, token, { protocolVersion: 1, deviceId,
      displayName: 'TLS chunk fixture', platform: 'linux', clientVersion: '1',
      fingerprint: randomBytes(32).toString('base64url') })).status === 'pending', 'pending_device');
    stage = 'normal_cli_owner_approval';
    await owner(['devices', 'approve', '--device-id', deviceId]);
    check((await api('/v1/auth/enrollments/status', 200, token)).status === 'approved',
      'approved_device');
    stage = 'normal_https_recovery_wrap';
    const wrap = await api('/v1/recovery-wrap', 200, token, undefined,
      { 'x-nanosync-vault-id': vaultId });
    const recovery = await decodeRecoverySecret(readFileSync(recoveryFile, 'utf8').trim());
    unlinkSync(recoveryFile);
    const master = await unwrapMasterKey(wrap.recoveryWrap, recovery, vaultId);
    recovery.fill(0);
    try {
      const plaintext = new Uint8Array(4 * 1024 * 1024);
      for (let index = 0; index < plaintext.length; index++) plaintext[index] = index % 251;
      const object = await encryptChunk(plaintext, master, vaultId);
      check(object.frame.length === 4_194_400, 'ordinary_chunk_frame_length');
      objectPath = `/v1/objects/chunk/${object.reference.objectId}`;
      const authorization = { authorization: `Bearer ${token}`, 'x-nanosync-vault-id': vaultId };
      stage = 'https_ordinary_chunk_upload';
      const upload = await request(objectPath, 'PUT', { ...authorization,
        'content-length': String(object.frame.length), 'x-nanosync-protocol-version': '1',
        'x-nanosync-object-format-version': '1',
        'x-nanosync-ciphertext-sha256': object.reference.ciphertextChecksum,
        'idempotency-key': randomBytes(32).toString('hex'),
      }, object.frame);
      check(upload.status === 201 && upload.body === '{"protocolVersion":1,"status":"stored"}'
        && upload.headers['cache-control'] === 'no-store', 'ordinary_chunk_stored');
      stage = 'https_ordinary_chunk_download';
      const download = await request(objectPath, 'GET', authorization, undefined, object.frame.length);
      check(download.status === 200 && download.headers['content-type'] === 'application/octet-stream'
        && download.headers['x-nanosync-protocol-version'] === '1'
        && download.headers['x-nanosync-object-format-version'] === '1'
        && download.headers['x-nanosync-object-type'] === 'chunk'
        && download.headers['x-nanosync-ciphertext-sha256'] === object.reference.ciphertextChecksum
        && download.headers['cache-control'] === 'no-store'
        && (download.headers['content-length'] === undefined
          || download.headers['content-length'] === String(object.frame.length)), 'ordinary_chunk_headers');
      check(download.bytes.equals(Buffer.from(object.frame)), 'ordinary_chunk_exact_frame_eof');
      check(Buffer.from(await decryptObject(download.bytes, master, vaultId, object.reference))
        .equals(Buffer.from(plaintext)), 'ordinary_chunk_authenticated_plaintext_equality');
      check(!proxyFailure && Number(forwarded) === 10 && objectsForwarded === 2,
        'bounded_setup_and_two_object_requests');
      console.log('HTTPS_ORDINARY_CHUNK_EXACT_DECRYPTED_PASS');
    } finally { master.fill(0); }
  }

  stage = 'normal_sigterm_shutdown';
  child.kill('SIGTERM');
  check(await child.exited === 0, 'server_exit_zero');
  const [out, err] = await Promise.all([output, errors]);
  check(JSON.stringify(JSON.parse(out)) === JSON.stringify({ ok: true, code: 'OK', data: { stopped: true } })
    && !out.includes(password) && !err.includes(password), 'normal_stopped_result_no_password');
  check(!existsSync(join(root, '.sync-owner')), 'storage_ownership_released');
  check(listeners().length === 1, 'backend_listener_closed');
  await proxy.stop(true);
  proxy = undefined;
  check(listeners().length === 0, 'all_listeners_closed');
  console.log('CLOSED_SHUTDOWN_PASS');
  succeeded = true;
} catch {
  console.log(`SMOKE_BLOCKED_${stage}`);
} finally {
  if (child?.exitCode === null) { child.kill('SIGKILL'); await child.exited; }
  reservation?.stop();
  await proxy?.stop(true);
  if (scratch) {
    rmSync(scratch, { recursive: true, force: true });
    check(!existsSync(scratch), 'private_scratch_removed');
  }
  console.log('PRIVATE_STATE_REMOVED');
}
process.exit(succeeded ? 0 : 1);
