# Scoped HTTPS deployment smoke at `26d1064`

## Result and starting state

**PASS: one fresh offline-built generic CLI, copied outside the checkout, serving through a small same-machine HTTPS fixture in a fresh private network/PID namespace.** Six normal HTTPS requests passed: capabilities, embedded admin HTML, owner login, session inspection, logout, and logged-out session inspection. CLI SIGTERM exit 0, stopped result, storage-ownership release, closed listeners and private-state removal passed. **t41 independently rebuilt the generic CLI and reran all five completion checks in a fresh namespace.** No agents were contacted or launched.

Started with a clean worktree/index at `26d1064edf323adfa9325f36197b00d6e369bcf6`, equal to locally recorded `origin/blood-rewrite`. `git merge --ff-only origin/blood-rewrite` returned `Already up to date.` No fetch or remote-freshness claim. Only `interop/server-deployment.ts`, this evidence and its checklist link change; no runtime/default/dependency/pin changes, staging, commit, push or goals.

Read `docs/clients-and-operations.md` (including the documented reverse-proxy contract), `docs/security.md`, `blood-client/README.md`, CLI server launch source, existing CLI server evidence, browser administration verification evidence and existing fixture launch/TLS code. There is no `blood-client/security/README.md`; security and README were read at the paths above.

## Bounded fixture and realized checks

`interop/server-deployment.ts` reuses cached Bun **1.4.2**, standard Node-compatible HTTPS/TLS verification, cached OpenSSL and the existing generated admin asset map. It adds no dependencies, browser, frontend service or production proxy. Its exact SHA-256 at execution was `f15fb22b726183057781f3574cb824c57df92b76d7df43107b61ff26e37925a5`.

- Asserted network/PID namespace identities differ from the parent. Namespace-local `/proc/net/dev` contains only `lo`; TCP/TCP6/UDP/UDP6 socket tables initially contain no entries. Completed a private-loopback bind/HTTP connect/response, then closed that listener. No interface, route, capability or host settings changes.
- Private tmpfs scratch, umask 077, copied mode-0700 `bin/nanosync`, private HOME/tmp and cwd outside checkout. CLI environment contains only private HOME/TMPDIR/PATH and `TERM=dumb`; PATH contains only the copied CLI. No inherited passwords, proxy variables, legacy executable or Bun helper in CLI PATH.
- Normal `server init --server-dir DIR --password-file FILE --json --non-interactive`, using a newly generated synthetic password in a mode-0600 file under private scratch. Init exit 0/result checked; password file then removed. No vault, enrollment, real account or recovery material created.
- Generated a separate one-day disposable local CA and signed one-day leaf with **DNS:localhost SAN**, serverAuth, and CA:FALSE, using ordinary OpenSSL CLI integration. Keys and certificates exist only in private tmpfs. Verifier supplies this CA explicitly in each HTTPS request with `rejectUnauthorized: true`, SNI `localhost`, and the standard `checkServerIdentity` called for `localhost`. No verification bypass, host trust installation or global CA environment. Actual TLS peer authorization and loopback address/port checked. Certificate generation/validation only, no cryptographic research or attack testing.
- Bun TLS listener bound to `127.0.0.1:0`; its owned port determines `https://localhost:PORT`. The tiny six-request fixture forwards only the documented paths, preserving external **Host**, browser **Origin**, custom **X-Nanosync-CSRF**, content type and in-memory cookie. It sends no Forwarded/X-Forwarded-* headers, follows no redirects, buffers only these small requests/responses, preserves upstream response/cache headers and has no request logging. This is not an upload/streaming or production proxy implementation.
- Normal copied CLI `server run --server-dir DIR --web-ui --external-origin https://localhost:PORT --trusted-proxy 127.0.0.1 --host 127.0.0.1 --port BACKEND_PORT --json --non-interactive`. Backend port is reserved/released in the private namespace. No host service or external network used.
- Awaited CLI's normal listening line or early process exit, checked live `.sync-owner`, and observed exactly **two IPv4 loopback listening sockets**, backend and TLS fixture. Then a completed verified HTTPS **200 capabilities** response established application readiness and advertised exactly `{enabled:true,url:"https://localhost:PORT/admin"}`.
- HTTPS `/admin`: HTTP 200, exact embedded HTML from the unchanged generated asset map, text/html and **Cache-Control: no-store**. No browser/JS execution or separate asset-fetch claim.
- One normal password login with matching HTTPS Origin and login CSRF header: HTTP 200, authenticated result and nonempty CSRF token. Cookie is `nanosync_admin`, **Secure, HttpOnly, SameSite=Strict, Path=/admin**, with no Expires/Max-Age. Normal session inspection returns the same CSRF token. Login and session are **no-store**.
- Normal authenticated logout with matching Origin/CSRF/cookie: HTTP 200, authenticated false, Secure cookie clear with Max-Age=0, no-store. Subsequent session inspection using the old in-memory cookie returns **401/no-store**. Exactly six requests forwarded without fixture error. No login-failure, spoofing, exploitation or additional security matrix.
- SIGTERM awaited exit **0**, normal JSON `{ok:true,code:"OK",data:{stopped:true}}`, absent `.sync-owner`, backend listener closed, awaited TLS listener stop and zero remaining listeners. Private scratch removed with an absence assertion; namespace exit additionally destroys remaining namespace PIDs/tmpfs. Owned host build/store and locator removed with absence assertions.

Only fixed labels escaped the runtime wrapper; child stdout/stderr stayed in memory. No password, cookie, CSRF token, private key, certificate, request headers/body, server database or raw runtime log was retained or emitted. Build log was private and removed. No real accounts/certificates/network, public deployment or host trust changes.

```text
PRIVATE_NAMESPACE_LOOPBACK_PASS
HTTPS_CAPABILITY_AND_ADMIN_PASS
HTTPS_OWNER_SESSION_LOGOUT_PASS
CLOSED_SHUTDOWN_PASS
PRIVATE_STATE_REMOVED
FIXTURE_EXIT_0
NAMESPACE_EXIT_0
TEARDOWN_OWNED_BUILD_AND_LOCATOR_REMOVED
```

## Versions and ABI

| Component | Observed |
| --- | --- |
| Host | Linux `7.0.0-48-generic`, x86_64 GNU/Linux; host glibc **2.43** |
| Blood | **0.0.23**, `304e45c1`, store vintage `ce5d0f30`; `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood` |
| Cached shell | Clang **21.1.8**, OpenSSL **3.5.8**; unchanged project flake/lock |
| Verifier / TLS listener | Bun **1.4.2**, `/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun` |
| Isolation | bubblewrap **0.11.1**; standard unshare-net/unshare-pid, no capability additions |
| Inspection tool | Host GNU readelf **2.46** |
| Fresh generic CLI | **5,454,176 bytes**, stripped ELF64 little-endian x86-64 dynamic PIE, SYSV, GNU/Linux ABI note **3.10.0**, GNU property **x86-64-baseline**; direct GLIBC version requirements through **2.42** |
| CLI interpreter | `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2` |
| CLI SHA-256 | `2e9fac89434bd50a324618979df0f53adb0189c97678cf62f4bca19a18da50ed` |

Host `ldd` resolved CLI dependencies within the Nix store: glibc **2.44-25** (m/pthread/c/dl/resolv), llhttp **9.4.3**, OpenSSL **3.5.8** (crypto/ssl), SQLite **3.53.3**, curl **8.22.0**, libunistring **1.4.2**, zlib **1.3.2**, nghttp3 **1.17.0**, ngtcp2 **1.23.0** (including crypto_ossl), nghttp2 **1.70.0**, libidn2 **2.3.8**, libssh2 **1.11.1**, libpsl **0.21.5**, krb5 **1.22.2** (gssapi/krb5/k5crypto/krb5support), zstd **1.5.7**, brotli **1.2.0** (dec/common), keyutils **1.6.3**. No portable/static artifact, general CPU/libc floor or other-platform compatibility claim. `BLOOD_CPU=generic` is the documented per-command setting, not a default/pin/precompiled-dependency policy change.

## Exact build and runtime commands

From repository root. Actual owned OUT was `/tmp/ns-server-https.J0Yok9`. Build exited 0; its owned output/store directory was exposed read-only at runtime, and the ELF was copied into private tmpfs before execution. Older retained generic artifacts were located but not selected or executed.

```sh
set -eu
OUT=$(mktemp -d /tmp/ns-server-https.XXXXXX)
chmod 700 "$OUT"
printf '%s\n' "$OUT" > /tmp/ns-server-https-current
chmod 600 /tmp/ns-server-https-current
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
if /usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /bin/bash -ec '
  cd blood-client
  BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic nix develop --offline path:. \
    --command blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync-generic"
  ' bash "$OUT" >"$OUT/build.log" 2>&1; then
  printf 'GENERIC_BUILD_PASS\n'
else
  printf 'GENERIC_BUILD_BLOCKED\n'; exit 1
fi
sha256sum "$OUT/nanosync-generic"
file "$OUT/nanosync-generic"
readelf -l "$OUT/nanosync-generic" | grep interpreter
ldd "$OUT/nanosync-generic"
rm "$OUT/build.log"
```

Actual runtime invocation below exited 0. The 120-second timeout/10-second kill guard bounds a hung run; it is not an elapsed-time correctness assertion or readiness sleep. All readiness/shutdown checks use observable events and completed responses.

```sh
set -eu
OUT=/tmp/ns-server-https.J0Yok9
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
 --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --clearenv --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
 --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s \
 /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun -e '
const child=Bun.spawn([process.execPath,"blood-client/interop/server-deployment.ts",...process.argv.slice(1)],{stdin:"ignore",stdout:"pipe",stderr:"pipe"});
const [code,out,err]=await Promise.all([child.exited,new Response(child.stdout).text(),new Response(child.stderr).text()]);
const labels=["PRIVATE_NAMESPACE_LOOPBACK_PASS","HTTPS_CAPABILITY_AND_ADMIN_PASS","HTTPS_OWNER_SESSION_LOGOUT_PASS","CLOSED_SHUTDOWN_PASS","PRIVATE_STATE_REMOVED"];
for(const line of out.split("\n"))if(labels.includes(line)||/^SMOKE_BLOCKED_[a-z_]+$/.test(line))console.log(line);
if(err.length)console.log("FIXTURE_DIAGNOSTIC_CAPTURED_NOT_EMITTED");
console.log(code===0?"FIXTURE_EXIT_0":"FIXTURE_EXIT_NONZERO");process.exit(code===0?0:1);
' "$OUT/nanosync-generic" \
 /nix/store/8yv4f7k9phr5nri7z1sb3pm4f40q5wlb-openssl-3.5.8-bin/bin/openssl \
 "$(readlink /proc/self/ns/net)" "$(readlink /proc/self/ns/pid)"
printf 'NAMESPACE_EXIT_0\n'
```

Inspection and teardown executed after success:

```sh
stat -c 'CLI_BYTES_%s' "$OUT/nanosync-generic"
readelf -n "$OUT/nanosync-generic" | grep -E 'ABI:|ISA|x86|Linux'
readelf --version | head -1
readelf --version-info "$OUT/nanosync-generic" | grep -oE 'GLIBC_[0-9.]+' | sort -Vu | tail -1
sha256sum blood-client/interop/server-deployment.ts "$OUT/nanosync-generic"
rm -rf -- "$OUT"
rm -- /tmp/ns-server-https-current
test ! -e "$OUT" && test ! -e /tmp/ns-server-https-current && printf 'TEARDOWN_OWNED_BUILD_AND_LOCATOR_REMOVED\n'
```

Strict focused TypeScript check and codehygiene passed before execution. Initial new-fixture syntax/overload-type issues were corrected before any server run; cookie assertions were spaced/simplified without weakening attributes. Codehygiene 0.5.0 reports no squiggles and advertises 0.8.0; nothing updated.

```sh
node_modules/.bin/tsc --noEmit --strict --noUncheckedIndexedAccess --target ESNext \
 --module ESNext --moduleResolution bundler --allowImportingTsExtensions \
 --skipLibCheck --types bun blood-client/interop/server-deployment.ts
/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 \
 /home/firesquid/.pi/agent/skills/codehygiene \
 blood-client/interop/server-deployment.ts --check --no-color
```

`git diff --check`, evidence-link existence and empty-index checks pass. No product/native/full-workspace/browser suite rerun.

## Historical preflight — superseded, not a networking blocker

The initial namespace preflight exited 1 before creating any listener or private credential state. Its network/PID identity assertions passed, but it then asserted `readdirSync('/sys/class/net')` was exactly `['lo']`. The inherited read-only `/sys` mount listed host interface names. The initial stop incorrectly treated that mount view as failure to establish namespace isolation; it is **not the network namespace's interface inventory** and is not evidence of usable host interfaces or a Nanosync failure.

Coordinator t41 subsequently reported successful `socket.if_nameindex()==[(1,"lo")]` under the same safe bwrap setup and directed continuation with the namespace kernel API or namespace-local proc plus completed loopback request. No extra privilege/network methods were added. The corrected standalone preflight passed once, followed by the fixture's same checks passing in its fresh namespace. This historical diagnostic is superseded, not an open deployment blocker.

Both preflights used the same command shape below; the initial version imported `readdirSync` and used the `/sys/class/net` assertion instead of the `/proc/net/dev` inventory. No credentials or raw diagnostic file retained.

```sh
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --tmpfs /tmp --proc /proc --dev /dev \
 --clearenv --setenv PATH /usr/bin:/bin \
 /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun -e '
import assert from "node:assert/strict"; import {readFileSync,readlinkSync} from "node:fs";
assert.notEqual(readlinkSync("/proc/self/ns/net"), process.argv[1]); assert.notEqual(readlinkSync("/proc/self/ns/pid"), process.argv[2]);
const interfaces=readFileSync("/proc/net/dev","utf8").trim().split("\n").slice(2).map(line=>line.split(":")[0].trim()); assert.deepEqual(interfaces,["lo"]);
for(const file of ["/proc/net/tcp","/proc/net/tcp6","/proc/net/udp","/proc/net/udp6"]) assert.equal(readFileSync(file,"utf8").trim().split("\n").length,1);
const listener=Bun.serve({hostname:"127.0.0.1",port:0,fetch:()=>new Response("ready")});
assert.equal(await (await fetch(listener.url)).text(),"ready"); await listener.stop(true); console.log("PRIVATE_NAMESPACE_LOOPBACK_PASS");
' "$(readlink /proc/self/ns/net)" "$(readlink /proc/self/ns/pid)"
```

## Limits / remaining gates

This is one bounded same-machine copied Blood CLI **deployment compatibility smoke**, not a supported production proxy/browser/release, genuine installer/service deployment, remote-proxy or old/new-client matrix, sustained/concurrent/slow-client test, upload/scale test, public deployment or certification. It checks normal HTTPS/session integration, not general TLS policy or security review. All checklist gates remain open; no default-server replacement authorized. Independent t41 rerun is still required.
