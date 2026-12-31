# Activity-only read during one queued file from 107c5d1

Historical scope: Content-Type was deliberately excluded in this slice. The later [exact frontend-header follow-up from `b4e3796`](server-egress-frontend-json-evidence.md) changes only that admission for session/activity; the earlier empty-activity run remains non-frontend controlled-readiness evidence.

Started clean at `107c5d14e593d7d9b21758350e20b071af3e18c0`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. No agents, goals, staging, commit or push. **t41 independently rebuilt and reran the ASan lifecycle guard and corrected paused-file activity fixture.**

## Stop and narrowed decision

Read `packages/admin-ui/src/state/bootstrap.ts`: `loadAdminData` issues devices, vaults and activity GETs through `Promise.all`, after normal session bootstrap. The original three-route slice stopped before edits: `owner.blood:device_list` selects/accumulates every device and matching pending enrollment; `vaults.blood:vault_list` selects/accumulates every live vault. Neither has a result limit. Those routes remain deferred; no result caps, pagination or assumptions of bounded storage were added.

The follow-up explicitly narrowed admission to **only exact no-query bodyless GET `/admin/api/activity`**, alongside existing session/head/health/capabilities. Its public projection returns at most 100 rows, but **SQLite query time remains serial and is not hard-bounded**: filtering/ordering may examine more than 100 rows and ordinary SQL/replies can block the owner. This is not a hard time/byte/memory bound on the full Blood reply, fairness, latency, availability or broad UI responsiveness claim.

## Caller/authority inspection

Inspected `server-storage/{server,request,browser,storage,owner,vaults}.blood`, the SQLite Blood/C wrappers, classifier and both terminal-handoff callers, corrected guarded C/TS helpers, existing large-read workflow and [last session/fortified-barrier evidence](server-egress-session-evidence.md). Production changes reach only `transport.c:ingress_plain_read`.

- `serve_owned` opens metadata/private disk/pepper, reclaims staging and establishes browser origin before serving. Existing owner loop runs one Blood handler at a time. Its `ingress_writing == 0` guards still defer periodic scan/deletion cleanup throughout queued output. No thread, SQL concurrency, owner-loop or maintenance changes.
- Native handoff -> `decode_request` -> `handle` -> `route` -> `browser_route(..., now())` remains ordinary. `/admin` dispatch precedes bearer authorization. Native admission supplies no identity or response.
- Existing enabled-origin, trusted-peer/Host, absent Authorization, optional Origin equality and mutation/CSRF rules remain authoritative in Blood. `browser_expire` ages only volatile sessions using the same 30-minute idle/12-hour absolute limits. `browser_session` parses exactly one cookie and finds an existing session; CSRF equality remains mutation-only. The selected session receives the same in-memory touch. No auth/session code changes.
- For exact activity GET, empty search -> `activity_limit("")` -> default 100 -> `recent_activity(database, 100)`. It prepares the existing SELECT of sequence/event type/time/origin/actor/target, filters the six existing approved public action types, orders descending sequence and binds `LIMIT ?`. `query` prepares/binds; `step` calls SQLite step; text/integer/nullable accessors copy existing columns; deferred `finish` finalizes. Wrappers add no audit, expiry cleanup or write hook. No SQL transaction/write, password/lockout, token creation, disk asset/file, device/vault mutation or bearer/download-authority change is reachable on this exact branch. This decision concerns the normal existing schema, not arbitrary modified schema/extensions.
- `browser_result` -> `json_reply`; `handle` appends existing browser security headers; ordinary `write_reply` supplies existing `Cache-Control: no-store`. No C response implementation or route change.

## Exact transport fence and retained limits

Activity reuses the session predicate and its gates: complete exact GET, zero parsed body, nonempty Cookie, parser-required Host; optional Origin/CSRF and absent or exact `Content-Length: 0`. All selected fields/peer must be ASCII. Other selected fields remain absent, including Authorization, vault, Content-Type, versions, checksum, idempotency, Range, bootstrap proof, Transfer-Encoding and Expect. Queries (including bare `?`), slash/method/body/partial variants and all other admin work/assets remain deferred. Unknown-header/framing/duplicate/empty selected-header behavior is unchanged.

The frontend helper still always supplies Content-Type; its actual requests remain deferred. **No triple Promise.all fixture, actual browser/proxy/load test or UI responsiveness evidence.** Only normal fixture HTTP without Content-Type is tested. All login/logout/mutations, devices/vaults and other metadata/auth paths remain deferred while writing.

Both handoff sites, exported ABI, fd ownership/cleansing, two receive slots, at most three accepted sockets plus the transferred file, 4 KiB header copy/64 KiB cursor, 16,889,240-byte native heap ceiling (<=17 MiB; existing exclusions/16 KiB scratch), 8 MiB body/upload and 64 MiB existing-file read limits, absolute 10-second receive/write deadlines and one-second owner ticks remain unchanged. Retained completions can occupy both slots. Independent supported local metadata writers and future-request revocation remain unchanged; no global lock/in-flight revocation policy.

## Results and fixture limits

- Reused the corrected fixture-only guard unchanged: both `poll` and fortified `__poll_chk`, positive event after actual verified file-header send, withheld file readiness, assertion forbidding held-file sends until explicit pipe release. No sleeps, timing assertions, production clock/deadline changes or retries-to-pass.
- Existing disposable legacy bootstrap/enrollment/upload and preview `--web-ui` startup; normal owner POST login **before** file request. No real user state. Password/cookie/CSRF stay in memory/normal private HTTP, not argv/env/logs. New activity comparisons are boolean assertions and suppress raw response bodies even on failure.
- No approved public activity row was present in the existing bootstrap workflow: coverage is explicitly **empty**, exact `{"protocolVersion":1,"activity":[]}`. No synthetic SQL insertion, extra owner mutation or fixture expansion to populate it. Cookie-only and Cookie+Origin/CSRF variants both return 200, exact body and JSON content type/no-store before pause and after the positive barrier, before file EOF/release. Activity requests are sequential, not a frontend concurrency claim.
- Existing session, default/explicit-vault head, exact health/capability checks remain and pass while held. Explicit release yields all **9,437,292 bytes** byte-identically through EOF, followed by normal capability barrier, SIGTERM 0/reaping, exact URL-only stdout/empty stderr, listener refusal and released `.sync-owner`; owned scratch removed/asserted absent.
- Four C fixtures pass C11 warnings-as-errors, native and ASan, no sanitizer diagnostics. Minimal shared synthetic classifier matrix now includes activity header gates; both pre-parsed and recv-completion handoffs retain queued file plus deferred completion. Exact query/path/method/body/missing-cookie deferral and devices/vaults exclusion checked. These are classification checks, not auth/abuse attempts. Existing ownership/deadline/cancel/error/cleansing/public tests retained. After whitespace/wrapped-literal cleanup, queued fixture rebuilt and rerun native/ASan successfully.
- **23/23** scoped native Blood tests, none skipped/refused; preview/CLI entry checks, scoped lint (zero), fresh builds and TS check pass. Existing ingress recv/body/decode/shutdown test and preview/ordinary CLI large-read full/range/control/ceiling/missing/corrupt/416/human/JSON/teardown regressions pass.
- Separate unchanged observer regression passes health/capabilities under real socket nonwritability; **not activity/session/head natural-backpressure evidence**. Generated opaque frames are not AEAD/decryption evidence.
- Offline codehygiene finds no transport/TS issues; wrapped the new long C literal and normalized shared-loop indentation. Remaining C flags are untouched public-fixture cleanup duplication and existing lifecycle nesting/layout; no unrelated refactor. Installed 0.5.0 advertises 0.8.0, no update/install.

## Exact commands and pinned offline ABI

Repository root. Actual owned OUT `/tmp/ns-server-activity.jMRpxA`; build/test store and private HOME disposable. Commands below reproduce final checks (build/runtime grouping and private log redirection do not change the gates). No CPU/target overrides.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-activity.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
git show 107c5d1:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
    for variant in native asan; do
      flags=""
      if [ "$variant" = asan ]; then flags="-fsanitize=address -fno-omit-frame-pointer"; fi
      clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture-$variant"
    done
  done
  for guard in server-ingress-recv server-queued-health server-egress-observer; do
    clang -std=c11 -Wall -Wextra -Werror -shared -fPIC "interop/$guard.c" -ldl -o "$1/$guard.so"
  done
  for version in before after; do
    source="$1/transport-before.c"
    if [ "$version" = after ]; then source=server-storage/transport.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT")
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # Empty: unchanged exported transport ABI.
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
  for variant in native asan; do sandbox "$OUT/$fixture-$variant"; done
done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/server-ingress-recv.so"
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/guarded.log" 2>&1
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run > "$OUT/cli.log" 2>&1
sandbox /usr/bin/env NS_TEST_EGRESS_OBSERVER="$OUT/server-egress-observer.so" NS_TEST_EGRESS_PYTHON="$PYTHON" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/observer.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/server-storage/transport.c blood-client/interop/server-queued-test.c blood-client/interop/server-queued-health.ts --json
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
ldd "$OUT/server-preview"
nm -D "$OUT/server-preview" | grep -E "poll|send"
objdump -d "$OUT/server-preview" | grep -B3 -A1 "__poll_chk@plt"
sha256sum "$OUT/server-preview" "$OUT/nanosync"
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8, Bun 1.4.2, Python 3.14.7. Stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. Exported transport symbol comparison identical. Preview imports both `poll@GLIBC_2.2.5` and `__poll_chk@GLIBC_2.16`; disassembly confirms the four-fd ingress fortified call with 32-byte capacity. Guard is unchanged from corrected session evidence. SHA-256:

- Preview: `1ca2ce59b8b142d7ec3e4a05c3d9bc5a06555e60f6538a5a7876ebba76b1832c`
- CLI: `b33d020ef858dbbb42cf404884a201845dd5b35efb4dc40800823224ea49c0d4`

Timeouts are safety guards, not timing/pass assertions. Namespace fixtures clear environment/hide home, leave checkout/host read-only and only owned OUT host-writable. Existing finally paths close sockets/pipes, stop/reap owned children and assert scratch/lease removal. Owned OUT/store/builds/logs/HOME and `/tmp/ns-server-activity-path` removed after checks. No credentials, cookies/tokens, database dumps or raw activity data published. No dependencies/pins/ABI/caps, auth/session/authority, host/mobile/public-network changes. Source remains unstaged/uncommitted for t41.
