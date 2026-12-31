# Exact small embedded index during one queued file from f57550b

Follow-up from `45abc15`: [real-browser measurement and first integration blocker](server-browser-index-blocker.md). Header names were measured with cached Chromium; the guarded browser document proof failed. Candidate code/tests were discarded; no browser allowance is integrated.

Started clean at `f57550b9e4b1a0cd9de003927291ea5cf7b4dde1`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` returned already up to date. No remote-fetch freshness claim. No agents, goals, staging, commit or push. **t41 independently reran the documented commands in fresh owned scratch, omitting the repeated hygiene invocation. Native/ASan, Blood, TS/assets/ABI, ingress, controlled-index and normal CLI checks passed; the observer-only backpressure regression also passed with no index coverage claim. Both binary digests matched, captured runner stderr was empty, and owned scratch was removed.**

## Scope and authority

Read `transport.c` including parser, classifier and both terminal handoff sites; queued native tests; `browser_route`/`browser_asset`, request/reply and server owner paths; admin boundary tests; generated asset source/map and generator; existing guarded and observer fixtures, activity/session/backpressure evidence, and browser/proxy/no-store rules in `docs/security.md` and `docs/clients-and-operations.md`. Changes reach native header bookkeeping/classification, standalone C fixture linkage, queued C/TS tests and documentation only. No Blood route, browser asset policy, authentication, database, disk, queue ownership or owner-loop changes.

The actual embedded `/admin` is **468 bytes**, HTML kind 1. Production admission queries the existing immutable asset's actual length without allocating/copying it and requires `0 < size <= 4096`. The native test pins current size/kind and tests failure/zero/1/4096/4097 with a test-only length override. Runtime checks exact HTML against the unchanged baseline generated asset map. There is **no new cap on ordinary handlers**: `browser_asset` retains its 8 MiB guard and all ordinary route aliases/assets. Growth beyond 4 KiB only disables queued index admission. The first commentary's 497-byte estimate was incorrect; measured/tests use 468.

Only exact complete no-query bodyless `GET /admin` joins existing health/capabilities/head/session/activity admission. Host must be conservative ASCII DNS-style labels (alphanumeric, interior hyphens, optional numeric port 1..65535); IPv6 literals, underscores and trailing-dot representations defer. Optional ASCII Origin/Cookie and absent or exact `Content-Length: 0` are permitted. No Authorization, CSRF, content type, vault, Range, versions, checksum, proof, mutation or other selected fields. Any additional unselected header, including Accept, Connection or User-Agent, defers **this index branch only**. A private boolean records unselected headers without changing parser acceptance or the old routes' admission. Selected duplicates/empty fields, malformed parsing, partial requests, body/pipelining, query/slash/alias/assets and all other routes remain deferred. No arbitrary asset bypass. Both terminal handoff callers remain unchanged.

Normal decode -> handle -> route -> `browser_route(..., now())` -> `browser_asset` -> normal reply runs on the same serial Blood owner. Browser enabled-origin, actual-peer trusted-proxy/Host rule, session aging, absent Authorization and optional-Origin equality remain unchanged; index does not require a logged-in session and supplied Cookie does not grant authority. No mutation/CSRF weakening. Generic browser headers and normal no-store/connection-close reply remain unchanged. Existing absolute deadlines, receive slots, file/header/buffer caps, fd/cleansing ownership, deferred maintenance and future-request revocation stay unchanged. Private bookkeeping fits existing padding: tested native heap formula remains **16,889,256 bytes**, <=17 MiB, plus the existing 16 KiB read scratch and historical exclusions. Defined global transport symbols are identical before/after; no public FFI or package-link change.

## Runtime evidence and limits

New index coverage is **controlled guarded readiness**, not natural socket backpressure or a browser/dashboard responsiveness result. The existing observer mode explicitly excludes normal-login browser/head coverage and its positive pending-response markers cover health/capabilities only; kept it unchanged rather than expanding that observer's contract. The corrected existing guard covers `poll` and fortified `__poll_chk`, positively signals after real verified file headers, withholds file readiness and asserts no held-file sends before explicit release. No sleeps, elapsed-time assertions or clock/deadline changes. The observer-only natural-backpressure regression also passes, but establishes nothing new for `/admin`.

- Normal private preview `--web-ui`, ordinary disposable owner login **before** pause. Raw index HTTP deliberately avoids fetch's automatic extra headers. Bare Host and Host+normal Origin/Cookie variants each return exact baseline generated 468-byte HTML, text/html UTF-8, length, connection-close, no-store, nosniff, referrer/permissions/CSP headers and EOF before pause. During the positively held verified 9,437,292-byte file, the **entire raw response** matches its pre-pause counterpart byte-for-byte through EOF before release.
- Foreign Origin and wrong Host return identical 403 wire replies before/during hold. Baseline Authorization returns 401; Authorization remains deliberately deferred while held, checked by native classification rather than waiting for an impossible concurrent response. Separate browser-disabled preview returns identical 404 through EOF before/during its own one-file hold. No proxy configuration or auth-policy expansion.
- Existing exact session/no-store, empty bounded activity/no-store, default/explicit-vault head, health and capabilities checks pass while held. Release yields byte-identical complete file/EOF; ordinary capability barrier, SIGTERM 0, exact URL-only stdout/empty stderr, child reaping, listener refusal, lease release and scratch removal remain checked. Browser-off control also resumes its exact file and tears down normally.
- Four standalone C fixtures pass native and ASan without sanitizer diagnostics. Real embedded assets are linked into those fixtures; the queued fixture wraps only the size query for boundary tests. Both pre-parsed and recv-completion handoffs admit `/admin` with/without optional headers while retaining another deferred completion and the file. New conservative classifier cases join all existing ownership/error/deadline/cancel/cleanup tests.
- **24/24 scoped native Blood tests**, zero skipped/refused; preview/CLI entry check, scoped zero-finding lint, fresh pinned preview/CLI builds, focused TS check, generated asset `--check` and diff whitespace check pass. Existing real ingress/body/decode/shutdown fixture and ordinary preview/CLI full/range/control/ceiling/missing/corrupt/416/human/JSON regressions pass.
- Kernel preflight passed distinct net/PID namespaces, only `lo`, empty private `/sys` and real bidirectional loopback traffic. Every native/runtime command below uses bwrap kernel network/PID isolation, private tmp/home/proc/dev, read-only checkout/host, only owned OUT host-writable; no interface configuration or public traffic.
- No real browser/frontend/proxy, broad admin availability/load/latency, sustained backpressure, deployment, release, mobile or parity-gate claim. Real browsers' extra headers intentionally defer. Devices/vaults, JS/CSS, alias documents and login/mutation still defer. No full dashboard bootstrap claim.

## Exact commands

Repository root, cached pinned tools only, no CPU/target override. Actual disposable OUT was `/tmp/ns-server-index.rXhyxU`; removed after verification. Recreate with fresh OUT for reruns, not deployment state.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-index.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
git show f57550b:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  blood --version; clang --version
  for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
    for variant in native asan; do
      flags=""
      if [ "$variant" = asan ]; then flags="-fsanitize=address -fno-omit-frame-pointer"; fi
      clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs \
        -Wno-unused-command-line-argument $flags "interop/$fixture.c" \
        -lcrypto -lllhttp -o "$1/$fixture-$variant"
    done
  done
  for guard in server-ingress-recv server-queued-health server-egress-observer; do
    clang -std=c11 -Wall -Wextra -Werror -shared -fPIC "interop/$guard.c" -ldl -o "$1/$guard.so"
  done
  for version in before after; do
    source="$1/transport-before.c"
    if [ "$version" = after ]; then source=server-storage/transport.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument \
      -Iserver-storage -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT")
diff -u "$OUT/symbols-before" "$OUT/symbols-after"
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s "$@"
}
sandbox "$PYTHON" -c '
import os, socket, sys
assert os.readlink("/proc/self/ns/net") != sys.argv[1]
assert os.readlink("/proc/self/ns/pid") != sys.argv[2]
assert socket.if_nameindex() == [(1, "lo")]
assert not os.listdir("/sys")
with socket.socket() as listener:
 listener.bind(("127.0.0.1",0)); listener.listen()
 with socket.create_connection(listener.getsockname()) as client:
  with listener.accept()[0] as server:
   client.sendall(b"a"); assert server.recv(1)==b"a"
   server.sendall(b"b"); assert client.recv(1)==b"b"
print("isolated kernel loopback/PID preflight passed")
' "$(readlink /proc/self/ns/net)" "$(readlink /proc/self/ns/pid)"
for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
  for variant in native asan; do sandbox "$OUT/$fixture-$variant"; done
done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/server-ingress-recv.so"
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/guarded.log" 2>&1
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run > "$OUT/cli.log" 2>&1
sandbox /usr/bin/env NS_TEST_EGRESS_OBSERVER="$OUT/server-egress-observer.so" NS_TEST_EGRESS_PYTHON="$PYTHON" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/observer.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts
"$BUN" blood-client/interop/admin-assets.ts --check
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/server-storage/transport.c blood-client/interop/server-queued-test.c blood-client/interop/server-queued-health.ts --json
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
ldd "$OUT/server-preview"
nm -D "$OUT/server-preview" | grep -E "poll|send"
sha256sum "$OUT/server-preview" "$OUT/nanosync"
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

Build setup initially rejected existing generated JS trigraph sequences under strict C11 warnings-as-errors; final standalone fixture commands explicitly disable conversion and its warning, leaving generated bytes/source untouched. Initial runtime/native gates passed, then TS rejected the raw helper's inferred string-or-Buffer callback; explicit Buffer assertion fixed it. Final verification reran native/ASan and all three runtime modes successfully, then TS/assets/ABI/hygiene checks. Hygiene found no transport/new index logic issues; wrapped one new TS banner, retained existing C lifecycle duplication/nesting/layout. Installed hygiene 0.5.0 advertises 0.8.0; no update/install.

Linux x86_64, Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8, Bun 1.4.2, Python 3.14.7. Both binaries: stripped dynamic ELF64 x86-64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. Preview imports `poll@GLIBC_2.2.5`, `__poll_chk@GLIBC_2.16`, `send@GLIBC_2.2.5`; existing guard unchanged. SHA-256:

- Preview: `da3026236f4b2fa2c4d9a6480fcbc6facb37e10f71729fe64a4c69886bdac2ad`
- CLI: `d42780bcc84ad8f259493854e2a4de01e88c43834eb00a666e247c6a485ad743`

Outer timeouts are hang guards, not correctness timing assertions. Finally paths stop/reap owned children, close pipes/sockets and remove/assert scratch; post-run exact owned binary argv probe found no survivors. Owned OUT/store/builds/logs/HOME and temporary path file removed. No cookies, passwords, tokens, raw private state or database dumps retained/published. Dependencies/defaults/pins/host/mobile/release policy untouched; all parity checklist gates remain open. Source left unstaged for t41.
