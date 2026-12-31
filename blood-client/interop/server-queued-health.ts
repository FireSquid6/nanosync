import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { login as deviceLogin } from '../../packages/cli/src/client.ts';
import { enroll } from '../../packages/cli/tests/support/legacy-fixture.ts';
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { Readable, Writable } from 'node:stream';
import type { EncryptedObject } from '../../packages/sync-core/src/index.ts';
import { adminAssets } from '../../packages/admin-ui/generated/assets.ts';
import { ApiError, request as frontendRequest } from '../../packages/admin-ui/src/api.ts';

// Raw request avoids fetch's automatic extra headers; completion requires socket EOF.
async function indexReply(url: string, headers = '', host = new URL(url).host, path = '/admin') {
  const address = new URL(url);
  return new Promise<Buffer>((resolve, reject) => {
    const peer = connect({ host: '127.0.0.1', port: Number(address.port) });
    const parts: Buffer[] = [];
    peer.once('error', reject);
    peer.once('connect', () => peer.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\n${headers}\r\n`));
    peer.on('data', bytes => { assert(Buffer.isBuffer(bytes)); parts.push(bytes); });
    peer.once('end', () => { peer.destroy(); resolve(Buffer.concat(parts)); });
  });
}

// Public response only; never include credentials in assertion payloads.
export async function publicHead(url: string, token: string, vault?: string) {
  const response = await fetch(new URL('/v1/head', url), { headers: {
    authorization: `Bearer ${token}`, ...(vault ? { 'x-nanosync-vault-id': vault } : {}),
  } });
  assert.equal(response.status, 200);
  return { body: await response.text(),
    contentType: response.headers.get('content-type'),
    cacheControl: response.headers.get('cache-control') };
}

// Disposable read fixtures only, with their own generated credentials/object.
export async function queuedHealth(
  binary: string, root: string, token: string, vault: string, object: EncryptedObject, guard: string,
  capabilities: unknown, observer = false, head?: Awaited<ReturnType<typeof publicHead>>,
  sessionPassword?: string,
) {
  assert(!sessionPassword || !observer, 'session coverage requires controlled readiness');
  const browserIndex = !!process.env.NS_TEST_INDEX_CHROMIUM && (observer || !!sessionPassword);
  const populated = process.env.NS_TEST_FRONTEND_GET === 'populated';
  const browserGet = process.env.NS_TEST_FRONTEND_GET === 'true' || populated;
  assert(!browserGet || (browserIndex && !!sessionPassword && !observer),
    'frontend GET coverage requires Chromium, owner login and controlled readiness');
  const expectedHead = head ? { ...head, cacheControl: 'no-store' } : undefined;
  const child = spawn(binary, ['--disposable-existing', root, '--port', '0',
    ...(sessionPassword || browserIndex ? ['--web-ui'] : [])], {
    env: { ...process.env, LD_PRELOAD: guard }, stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'],
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  const ready = Promise.withResolvers<string>();
  let phase = 'PREVIEW_READY';
  const mark = (next: string) => { phase = next; if (browserIndex) console.log(`BEFORE_${phase}`); };
  const done = () => { if (browserIndex) console.log(`AFTER_${phase}`); };
  let stdout = '', stderr = '';
  let browser: import('@playwright/test').Browser | undefined;
  let page: import('@playwright/test').Page | undefined;
  child.stdout!.on('data', bytes => {
    stdout += bytes.toString();
    if (stdout.endsWith('\n')) ready.resolve(stdout.trim());
  });
  child.stderr!.on('data', bytes => { stderr += bytes.toString(); });

  const barrier = Promise.withResolvers<void>();
  const pendingHealth = Promise.withResolvers<void>();
  const pendingCapabilities = Promise.withResolvers<void>();
  const pendingIndex = Promise.withResolvers<void>();
  let indexHeaders = 0;
  let pendingResponses = 0;
  (child.stdio[3] as Readable).on('data', bytes => {
    for (const event of bytes.toString()) {
      if (observer && event === 'P') {
        assert(++pendingResponses <= 2);
        if (pendingResponses === 1) pendingHealth.resolve();
        else pendingCapabilities.resolve();
      } else if (observer && browserIndex && event === 'I') {
        assert.equal(pendingResponses, 2);
        assert.equal(++indexHeaders, 1);
        pendingIndex.resolve();
        console.log('OBSERVER_INDEX_HEADER_PENDING_FILE');
      } else {
        assert.equal(event, observer ? 'B' : 'H');
        barrier.resolve();
      }
    }
  });
  const earlyExit = exited.then(() => { throw Error('queued fixture exited before barrier'); });
  let peer: ReturnType<typeof connect> | undefined;
  let reader: ReturnType<typeof spawn> | undefined;
  let readerExited: Promise<number | null> | undefined;
  try {
    const url = await Promise.race([ready.promise, earlyExit]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
    done();
    if (observer) console.log('observer preview ready on isolated loopback');
    const address = new URL(url);
    let cookie = '', csrf = '', loginCookie = '';
    const checkSession = async (includeHeaders: boolean) => {
      const response = await fetch(new URL('/admin/api/session', url), { headers: {
        cookie, ...(includeHeaders ? { origin: url, 'x-nanosync-csrf': csrf } : {}),
      } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
      const result = await response.json() as Record<string, unknown>;
      // Compare secrets only as booleans, so assertion failures cannot disclose them.
      assert(Object.keys(result).sort().join(',') === 'authenticated,csrfToken,protocolVersion');
      assert(result.protocolVersion === 1 && result.authenticated === true && result.csrfToken === csrf);
    };
    const readActivity = async (includeHeaders: boolean) => {
      const response = await fetch(new URL('/admin/api/activity', url), { headers: {
        cookie, ...(includeHeaders ? { origin: url, 'x-nanosync-csrf': csrf } : {}),
      } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
      return response.text();
    };
    let activity = '';
    const frontendPaths = ['session', 'activity'];
    const frontendReplies: Buffer[] = [];
    const frontendReply = async (path: string) => {
      const selectedHeaders = 'Content-Type: application/json\r\n' +
        `X-Nanosync-CSRF: ${path === 'session' ? 'login' : csrf}\r\n`;
      const reply = await indexReply(url, `Cookie: ${cookie}\r\n${selectedHeaders}`, address.host,
        `/admin/api/${path}`);
      const split = reply.indexOf('\r\n\r\n');
      assert(split > 0);
      const headers = reply.subarray(0, split).toString();
      const body = reply.subarray(split + 4).toString();
      const expected = path === 'session'
        ? `{"protocolVersion":1,"authenticated":true,"csrfToken":${JSON.stringify(csrf)}}`
        : activity;
      assert(body === expected, 'frontend public result differs; suppressed');

      const expectedHeaders = ['HTTP/1.1 200 Response', 'Content-Type: application/json; charset=utf-8',
        'X-Content-Type-Options: nosniff', 'Referrer-Policy: no-referrer',
        'Permissions-Policy: camera=(), microphone=(), geolocation=()',
        "Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; " +
          "connect-src 'self'; object-src 'none'; frame-ancestors 'none'; " +
          "base-uri 'none'; form-action 'self'",
        `Content-Length: ${Buffer.byteLength(body)}`, 'Connection: close', 'Cache-Control: no-store'];
      assert(headers === expectedHeaders.join('\r\n'), 'frontend full headers differ; suppressed');
      return reply;
    };
    const indexVariants = () => ['', `Origin: ${url}\r\nCookie: ${cookie}\r\n`];
    const indexReplies: Buffer[] = [];
    let foreignIndex: Buffer | undefined;
    let wrongHostIndex: Buffer | undefined;
    if (sessionPassword) {
      const login = await fetch(new URL('/admin/api/session', url), {
        method: 'POST', headers: { origin: url, 'content-type': 'application/json',
          'x-nanosync-csrf': 'login' }, body: JSON.stringify({ password: sessionPassword }),
      });
      assert.equal(login.status, 200);
      const result = await login.json() as Record<string, unknown>;
      assert(result.protocolVersion === 1 && result.authenticated === true);
      assert(typeof result.csrfToken === 'string' && result.csrfToken.length > 0);
      csrf = result.csrfToken as string;
      loginCookie = login.headers.get('set-cookie') ?? '';
      cookie = loginCookie.split(';')[0]!;
      assert(cookie.startsWith('nanosync_admin=') && cookie.length > 15);
      await checkSession(false);
      await checkSession(true);
      activity = await readActivity(false);
      assert(activity === '{"protocolVersion":1,"activity":[]}', 'expected empty bootstrap activity');
      assert(await readActivity(true) === activity, 'baseline activity variants differ; suppressed');
      if (!populated) {
        for (const path of frontendPaths) frontendReplies.push(await frontendReply(path));
      }
    }
    if (!observer) {
      const html = adminAssets['/admin']!.body;
      assert.equal(Buffer.byteLength(html), 468);
      assert(Buffer.byteLength(html) <= 4096);
      const variants = sessionPassword ? indexVariants() : [''];
      for (const headers of variants) {
        const reply = await indexReply(url, headers);
        const split = reply.indexOf('\r\n\r\n');
        assert(split > 0);
        const header = reply.subarray(0, split).toString();
        assert(header.startsWith(`HTTP/1.1 ${sessionPassword ? 200 : 404} Response\r\n`));
        assert(header.includes('Cache-Control: no-store\r\n') || header.endsWith('Cache-Control: no-store'));
        assert(header.includes('Connection: close\r\n'));
        if (sessionPassword) {
          assert(header.includes('Content-Type: text/html; charset=utf-8\r\n'));
          assert(header.includes(`Content-Length: ${Buffer.byteLength(html)}\r\n`));
          assert(header.includes('X-Content-Type-Options: nosniff\r\n'));
          assert(header.includes('Referrer-Policy: no-referrer\r\n'));
          assert(header.includes('Permissions-Policy: camera=(), microphone=(), geolocation=()\r\n'));
          assert(header.includes("Content-Security-Policy: default-src 'self'; script-src 'self'; " +
            "style-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; " +
            "base-uri 'none'; form-action 'self'\r\n"));
          assert(reply.subarray(split + 4).equals(Buffer.from(html)), 'embedded index differs; suppressed');
        }
        indexReplies.push(reply);
      }
      if (sessionPassword) {
        foreignIndex = await indexReply(url, 'Origin: http://foreign.invalid\r\n');
        wrongHostIndex = await indexReply(url, '', 'foreign.invalid');
        for (const reply of [foreignIndex, wrongHostIndex])
          assert(reply.toString().startsWith('HTTP/1.1 403 Response\r\n'));
        const authorization = await indexReply(url, 'Authorization: Bearer fixture\r\n');
        assert(authorization.toString().startsWith('HTTP/1.1 401 Response\r\n'));
      }
    }
    if (expectedHead) {
      assert.deepEqual(await publicHead(url, token), expectedHead);
      assert.deepEqual(await publicHead(url, token, vault), expectedHead);
    }
    const browserFrontend = async () => {
      assert(page && browserGet);
      for (const [index, path] of frontendPaths.entries()) {
        mark(`BROWSER_${path.toUpperCase()}_GET`);
        const target = new URL(`/admin/api/${path}`, url).href;
        const responseReady: Promise<import('@playwright/test').Response> =
          page.waitForResponse(response => response.url() === target);
        // Execute the current helper, not a separately maintained copy of its fetch options.
        const [response]: [import('@playwright/test').Response, void] = await Promise.all([responseReady,
          page.evaluate(async ({ source, path, token }) => {
            const request = eval(source) as typeof frontendRequest;
            await request(path, 'GET', undefined, token);
          }, { source: `(() => { ${ApiError.toString()}; return ${frontendRequest.toString()}; })()`,
            path, token: path === 'session' ? '' : csrf }),
        ]);
        assert(await response.finished() === null, 'browser response did not finish');
        const request = response.request();
        const sent = await request.allHeaders();
        assert(request.method() === 'GET' && request.postData() === null);
        assert(request.resourceType() === 'fetch' && request.frame() === page.mainFrame());
        assert(!request.redirectedFrom() && response.status() === 200);
        assert(sent.cookie === cookie && sent['content-type'] === 'application/json' &&
          sent['x-nanosync-csrf'] === (path === 'session' ? 'login' : csrf),
        'browser ambient cookie/helper headers differ; suppressed');
        assert(!sent.authorization && (!sent.origin || sent.origin === url));
        const baseline = frontendReplies[index]!;
        const split = baseline.indexOf('\r\n\r\n');
        const expectedHeaders = Object.fromEntries(baseline.subarray(0, split).toString()
          .split('\r\n').slice(1).map(line => {
            const colon = line.indexOf(':');
            return [line.slice(0, colon).toLowerCase(), line.slice(colon + 2)];
          }));
        assert(JSON.stringify(Object.entries(await response.allHeaders()).sort()) ===
          JSON.stringify(Object.entries(expectedHeaders).sort()),
        'browser full headers differ; suppressed');
        assert((await response.body()).equals(baseline.subarray(split + 4)),
          'browser complete public body differs; suppressed');
        done();
      }
    };
    if (browserIndex && browserGet) {
      mark('CHROMIUM_LAUNCH');
      const { chromium } = await import('@playwright/test');
      browser = await chromium.launch({ headless: true,
        executablePath: process.env.NS_TEST_INDEX_CHROMIUM });
      done();
      mark('IDLE_BROWSER_CONTEXT');
      const context = await browser.newContext({ serviceWorkers: 'block' });
      assert(loginCookie === `${cookie}; HttpOnly; SameSite=Strict; Path=/admin`,
        'unexpected actual login cookie attributes; suppressed');
      await context.addCookies([{ name: 'nanosync_admin', value: cookie.slice('nanosync_admin='.length),
        domain: address.hostname, path: '/admin', httpOnly: true, sameSite: 'Strict', secure: false }]);
      page = await context.newPage();
      // No frontend assets execute or reach the server; target fetches are never routed/mocked.
      const allowed = ['/admin', '/admin/api/session', '/admin/api/activity']
        .map(path => new URL(path, url).href);
      const targetDevice = populated ? randomUUID() : '';
      const approvalPath = `devices/${targetDevice}/approve`;
      if (populated) {
        mark('BROWSER_APPROVAL_PENDING_SETUP');
        assert(sessionPassword);
        const pending = await enroll(url, await deviceLogin(url, sessionPassword), targetDevice);
        assert(pending.status === 'pending', 'second enrollment must be pending');
        allowed.push(new URL(`/admin/api/${approvalPath}`, url).href);
        done();
        mark('IDLE_BROWSER_PAGE');
      }
      await page.route(target => !allowed.includes(target.href), route => route.abort());
      const response = await page.goto(new URL('/admin', url).href, { waitUntil: 'load' });
      assert(response && response.status() === 200);
      assert((await response.body()).equals(Buffer.from(adminAssets['/admin']!.body)));
      assert(await response.finished() === null);
      assert(await page.evaluate(() => document.readyState) === 'complete');
      assert(await page.evaluate(() => document.cookie) === '', 'cookie must remain HttpOnly');
      done();
      if (populated) {
        mark('BROWSER_OWNER_APPROVAL');
        let mutations = 0;
        page.on('request', request => {
          if (request.method() !== 'GET') mutations++;
        });
        const responseReady = page.waitForResponse(response =>
          response.url() === new URL(`/admin/api/${approvalPath}`, url).href);
        const [response, result] = await Promise.all([responseReady,
          page.evaluate(async ({ source, path, token }) => {
            const request = eval(source) as typeof frontendRequest;
            return request(path, 'POST', {}, token);
          }, { source: `(() => { ${ApiError.toString()}; return ${frontendRequest.toString()}; })()`,
            path: approvalPath, token: csrf }),
        ]);
        assert(await response.finished() === null && response.status() === 200);
        done();
        mark('BROWSER_APPROVAL_RESPONSE');
        assert(JSON.stringify(result) === JSON.stringify({ protocolVersion: 1, status: 'approve' }),
          'approval public result differs; suppressed');
        const request = response.request();
        const sent = await request.allHeaders();
        assert(request.method() === 'POST' && !request.redirectedFrom());
        assert(request.resourceType() === 'fetch' && request.frame() === page.mainFrame());
        assert(sent.cookie === cookie && sent.origin === url && sent['x-nanosync-csrf'] === csrf &&
          sent['content-type'] === 'application/json' && !sent.authorization,
        'approval authority headers differ; suppressed');
        assert(request.postData() === JSON.stringify({}));
        assert(mutations === 1, 'expected exactly one browser mutation');
        done();
        mark('BROWSER_APPROVAL_ACTIVITY');
        activity = await readActivity(false);
        const publicResult = JSON.parse(activity);
        assert(Object.keys(publicResult).sort().join(',') === 'activity,protocolVersion' &&
          publicResult.protocolVersion === 1 && Array.isArray(publicResult.activity) &&
          publicResult.activity.length === 1, 'expected exactly one new public audit row');
        const row = publicResult.activity[0];
        assert(Number.isSafeInteger(row.sequence) && row.sequence > 0 &&
          Number.isSafeInteger(row.occurredAtMs) && row.occurredAtMs > 0,
        'expected server-selected sequence and time');
        const expected = { protocolVersion: 1, activity: [{ sequence: row.sequence,
          action: 'enrollment.approved', occurredAtMs: row.occurredAtMs, origin: 'browser',
          actorId: null, targetId: targetDevice }] };
        assert(activity === JSON.stringify(expected), 'exact intended public audit projection differs; suppressed');
        assert(await readActivity(true) === activity, 'approval activity variants differ; suppressed');
        await checkSession(true);
        for (const path of frontendPaths) frontendReplies.push(await frontendReply(path));
        done();
        // Keep checking the same page through the held GETs; no second mutation is permitted.
        page.on('request', request => {
          assert(request.method() === 'GET', 'unexpected second browser mutation');
        });
      }
      await browserFrontend();
      mark('GUARD_PREARMED_FILE_START');
    }
    if (browserIndex && !browserGet) {
      mark('CHROMIUM_LAUNCH');
      const { chromium } = await import('@playwright/test');
      browser = await chromium.launch({ headless: true,
        executablePath: process.env.NS_TEST_INDEX_CHROMIUM, timeout: observer ? 0 : 30_000 });
      done();
      mark('IDLE_CONTEXT');
      const idle = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      if (observer) idle.setDefaultTimeout(0);
      const idlePage = await idle.newPage();
      done();
      mark('IDLE_ADMIN_COMMIT');
      const response = await idlePage.goto(new URL('/admin', url).href,
        { waitUntil: 'commit', timeout: observer ? 0 : 5000 });
      assert(response && response.status() === 200);
      console.log('IDLE_ADMIN_STATUS_200');
      assert(response.request().isNavigationRequest());
      assert(response.request().resourceType() === 'document');
      assert(response.request().frame() === idlePage.mainFrame());
      assert(response.headers()['cache-control'] === 'no-store');
      done();
      mark('IDLE_ADMIN_BODY');
      assert((await response.body()).equals(Buffer.from(adminAssets['/admin']!.body)));
      assert(await response.finished() === null);
      assert(response.headers()['connection'] === 'close');
      assert(response.headers()['content-length'] === '468');
      done();
      mark('IDLE_CONTEXT_CLOSE');
      await idle.close();
      done();
      mark('HELD_CONTEXT');
      const held = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      if (observer) held.setDefaultTimeout(0);
      page = await held.newPage();
      page.on('request', request => {
        if (request.isNavigationRequest() && request.frame() === page!.mainFrame())
          console.log('HELD_MAIN_REQUEST_OBSERVED');
      });
      done();
      mark(observer ? 'OBSERVER_FILE_START' : 'GUARD_PREARMED_FILE_START');
    }
    const body = Promise.withResolvers<Buffer>();
    const parts: Buffer[] = [];
    let fileDone = false;
    const request = `GET /v1/objects/${object.reference.objectType}/${object.reference.objectId} HTTP/1.1\r\n` +
      `Host: localhost\r\nAuthorization: Bearer ${token}\r\nX-Nanosync-Vault-Id: ${vault}\r\n\r\n`;
    if (observer) {
      assert(process.env.NS_TEST_EGRESS_PYTHON, 'observer requires the pinned offline Python');
      reader = spawn(process.env.NS_TEST_EGRESS_PYTHON,
        [fileURLToPath(new URL('./server-paused-reader.py', import.meta.url))],
        { stdio: ['pipe', 'pipe', 'pipe'] });
      readerExited = new Promise((resolve, reject) => {
        reader!.once('error', reject);
        reader!.once('close', resolve);
      });
      reader.stderr!.resume();
      reader.stdin!.write(JSON.stringify({ host: '127.0.0.1',
        port: Number(address.port), request }) + '\n');
    } else {
      peer = connect({ host: '127.0.0.1', port: Number(address.port) });
      peer.once('connect', () => { peer!.write(request); });
    }
    const input = observer ? reader!.stdout! : peer!;
    input.on('error', body.reject);
    let paused = false;
    let received = 0;
    input.on('data', bytes => {
      assert(Buffer.isBuffer(bytes));
      parts.push(bytes);
      received += bytes.length;
      if (!observer || paused) return;
      const prefix = Buffer.concat(parts);
      const split = prefix.indexOf('\r\n\r\n');
      if (split < 0 || prefix.length <= split + 4) return;
      const header = prefix.subarray(0, split).toString();
      assert(header.startsWith('HTTP/1.1 200 Response\r\n'));
      assert(header.includes(`Content-Length: ${object.frame.length}\r\n`));
      assert(header.includes('Accept-Ranges: bytes\r\n'));
      assert(header.includes(`X-Nanosync-Ciphertext-Sha256: ${object.reference.ciphertextChecksum}`));
      assert.deepEqual(prefix.subarray(split + 4),
        Buffer.from(object.frame.subarray(0, prefix.length - split - 4)));
      input.pause();
      paused = true;
      (child.stdio[4] as Writable).write('A');
      console.log('observer client received normal header/body prefix; reader paused; observer armed');
    });
    input.once('end', () => { fileDone = true; body.resolve(Buffer.concat(parts)); });

    if (browserIndex) { done(); mark(observer ? 'POSITIVE_KERNEL_POLL' : 'POSITIVE_GUARD'); }
    await Promise.race([barrier.promise, earlyExit]);
    if (browserIndex) {
      assert(!fileDone); done();
      mark(observer ? 'HELD_HEALTH_CAPABILITIES' : 'HELD_OLD_RAW_REGRESSIONS');
    }
    if (observer) assert(paused && input.isPaused() && !fileDone,
      'real nonwritable observation must follow client pause after verified header/body prefix');
    if (observer) console.log('observer reported real file-socket nonwritable poll');
    const pausedBytes = received;
    const health = await fetch(new URL('/v1/health', url));
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(await health.text(), '{"protocolVersion":1,"status":"ok"}');
    assert(!fileDone, 'file must remain pending until explicit reader/readiness release');

    if (observer) await Promise.race([pendingHealth.promise, earlyExit]);
    const capability = await fetch(new URL('/v1/capabilities', url));
    assert.equal(capability.status, 200);
    assert.equal(capability.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(capability.headers.get('cache-control'), 'no-store');
    assert.equal(capability.headers.get('connection'), 'close');
    const capabilityBody = await capability.text();
    assert.equal(Number(capability.headers.get('content-length')), Buffer.byteLength(capabilityBody));
    assert.deepEqual(JSON.parse(capabilityBody), capabilities);
    assert(!fileDone, 'capabilities must complete before explicit file release');

    if (expectedHead) {
      assert(!observer, 'head coverage uses the controlled readiness barrier only');
      assert.deepEqual(await publicHead(url, token), expectedHead);
      assert.deepEqual(await publicHead(url, token, vault), expectedHead);
      assert(!fileDone, 'head must complete before explicit file release');
      console.log('baseline-equivalent public head before/pending file; default and explicit vault');
    }

    if (sessionPassword) {
      await checkSession(false);
      await checkSession(true);
      assert(!fileDone, 'session must complete before explicit file release');
      console.log('normal owner login before pause; exact session result/no-store before and pending file');
      assert(await readActivity(false) === activity, 'pending activity differs; suppressed');
      assert(await readActivity(true) === activity, 'pending activity variants differ; suppressed');
      assert(!fileDone, 'activity must complete before explicit file release');
      console.log(populated
        ? 'exact populated activity/no-store before and pending file; cookie and Origin/CSRF variants'
        : 'exact empty activity/no-store before and pending file; cookie and Origin/CSRF variants');
      for (const [index, path] of frontendPaths.entries()) {
        assert((await frontendReply(path)).equals(frontendReplies[index]!),
          'frontend complete wire response differs; suppressed');
        assert(!fileDone, 'frontend headers/body/EOF must complete before explicit file release');
      }
      console.log((populated
        ? 'frontend exact Content-Type/CSRF session and populated activity: '
        : 'frontend exact Content-Type/CSRF session and empty activity: ') +
        'strict public results/full headers/EOF identical before and during verified file hold');
    }

    if (!observer) {
      const variants = sessionPassword ? indexVariants() : [''];
      for (const [index, headers] of variants.entries()) {
        const reply = await indexReply(url, headers);
        assert(reply.equals(indexReplies[index]!), 'pending index wire response differs; suppressed');
        assert(!fileDone, 'index headers/body/EOF must complete before explicit file release');
      }
      if (sessionPassword) {
        assert((await indexReply(url, 'Origin: http://foreign.invalid\r\n')).equals(foreignIndex!));
        assert((await indexReply(url, '', 'foreign.invalid')).equals(wrongHostIndex!));
        assert(!fileDone, 'browser rejections must complete while file held');
      }
      console.log(sessionPassword
        ? 'exact embedded 468-byte index/full headers/EOF before and pending file; ' +
          'Host/Origin rejection retained'
        : 'browser disabled: exact 404 before and pending file');
    }

    if (browserIndex && browserGet) {
      done();
      await browserFrontend();
      assert(!fileDone, 'browser GETs must finish before file release');
      console.log(populated ? 'BROWSER_SESSION_TRUE_POPULATED_ACTIVITY_COMPLETE_BEFORE_RELEASE'
        : 'BROWSER_SESSION_TRUE_EMPTY_ACTIVITY_COMPLETE_BEFORE_RELEASE');
      mark('CHROMIUM_CLOSE');
      await browser!.close(); browser = undefined;
      assert(!fileDone);
      done();
      mark('FILE_RELEASE');
    }
    if (browserIndex && !browserGet) {
      done();
      mark('HELD_ADMIN_COMMIT');
      assert(page && !fileDone);
      const response = await page.goto(new URL('/admin', url).href,
        { waitUntil: 'commit', timeout: observer ? 0 : 5000 });
      assert(response && response.status() === 200);
      console.log('HELD_ADMIN_STATUS_200');
      assert(response.request().isNavigationRequest());
      assert(response.request().resourceType() === 'document');
      assert(response.request().frame() === page.mainFrame());
      assert(response.headers()['cache-control'] === 'no-store');
      assert(!fileDone);
      done();
      mark('HELD_ADMIN_BODY');
      assert((await response.body()).equals(Buffer.from(adminAssets['/admin']!.body)));
      assert(await response.finished() === null);
      assert(response.headers()['connection'] === 'close');
      assert(response.headers()['content-length'] === '468');
      assert(!fileDone);
      if (observer) {
        await Promise.race([pendingIndex.promise, earlyExit]);
        assert(input.isPaused() && paused && !fileDone);
        assert.equal(received, pausedBytes);
        console.log('OBSERVER_EXACT_MAIN_DOCUMENT_COMPLETE_BEFORE_READER_RESUME');
      }
      done();
      mark('CHROMIUM_CLOSE');
      await browser!.close(); browser = undefined;
      assert(!fileDone);
      done();
      mark('FILE_RELEASE');
    }
    if (observer) {
      await Promise.race([pendingCapabilities.promise, earlyExit]);
      assert(input.isPaused());
      assert.equal(received, pausedBytes);
      reader!.stdin!.end('R\n');
      input.resume();
    } else (child.stdio[4] as Writable).write('R');
    if (observer) console.log('health and exact capabilities 200 (8 MiB limit) ' +
      'complete while reader paused/pending; reader resumed');
    const bytes = await Promise.race([body.promise, earlyExit]);
    if (observer) {
      assert.equal(await readerExited, 0);
      console.log('resumed reader reached EOF; owned Python reader reaped');
    }

    if (browserIndex) { done(); mark('RELEASED_FILE_EXACT_EOF'); }
    const split = bytes.indexOf('\r\n\r\n');
    assert(split > 0);
    const header = bytes.subarray(0, split).toString();
    assert(header.startsWith('HTTP/1.1 200 Response\r\n'));
    assert(header.includes(`Content-Length: ${object.frame.length}\r\n`));
    assert.deepEqual(bytes.subarray(split + 4), Buffer.from(object.frame));

    if (browserIndex) { done(); mark('NORMAL_SHUTDOWN'); }
    // Complete a normal barrier before SIGTERM; no signal/readiness race.
    const normal = await fetch(new URL('/v1/capabilities', url));
    assert.equal(normal.status, 200);
    await normal.arrayBuffer();
    child.kill('SIGTERM');
    if (observer) console.log('capabilities barrier complete; SIGTERM sent');
    assert.equal(await exited, 0);
    assert(stdout === `${url}\n`, 'unexpected preview stdout; suppressed');
    assert(stderr === '', 'unexpected preview diagnostics; suppressed');
    await new Promise<void>((resolve, reject) => {
      const probe = connect({ host: '127.0.0.1', port: Number(address.port) });
      probe.once('connect', () => { probe.destroy(); reject(Error('listener still reachable')); });
      probe.once('error', error => {
        if ((error as NodeJS.ErrnoException).code === 'ECONNREFUSED') resolve();
        else reject(Error('unexpected listener probe failure'));
      });
    });
    if (browserIndex) done();
    console.log(observer
      ? 'observer loopback: normal header/body prefix -> owned reader paused -> real poll nonwritable -> ' +
        'Blood health and exact capabilities 200 while paused/pending -> ' +
        `reader resumed -> exact ${object.frame.length}-byte ${object.reference.objectType}/EOF -> ` +
        'capabilities 200 -> SIGTERM 0/reaped/listener refused'
      : 'guarded real loopback: file header sent -> ' +
        'Blood health and exact capabilities 200 while file pending -> ' +
        `readiness released -> exact normal ${object.frame.length}-byte file/EOF -> SIGTERM 0`);
  } catch {
    if (browserIndex) console.log(`FAIL_${phase}`);
    throw Error('queued response check failed; payload suppressed');
  } finally {
    if (browser) {
      try { await browser.close(); console.log('CLEANUP_CHROMIUM_CLOSED'); }
      catch { console.log('CLEANUP_CHROMIUM_CLOSE_FAILED'); }
    }
    peer?.destroy();
    if (reader && reader.exitCode === null && reader.signalCode === null) reader.kill('SIGKILL');
    await readerExited;
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited;
    child.stdio[3]?.destroy();
    child.stdio[4]?.destroy();
  }
}
