# Ordinary browser-session inspection during one queued file from 3dcdfeb

Historical scope: Content-Type was deliberately excluded in this slice. The later [exact frontend-header follow-up from `b4e3796`](server-egress-frontend-json-evidence.md) changes only that admission for session/activity; it does not turn this earlier run into frontend or browser evidence.

Started clean at `3dcdfeb2623238207b97539f9db54993dad56419`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. No agents, goals, staging, commit or push. **t41 independently rebuilt the corrected guard, preview and ASan fixture, and reran the exact session/head/large-read checks.**

## Exact memory-only decision

Inspected `server-storage/{server,request,browser,storage}.blood`, both ingress handoff sites, parser/classifier and queued ownership, preview configuration, `packages/admin-ui/src/api.ts` and the existing controlled fixture before editing. Production changes reach only `transport.c:ingress_plain_read`; no Blood route, check, database, disk, schema, bearer or response implementation changes.

- `serve_owned` establishes private storage/metadata/pepper, listener and browser configuration before ingress. Preview `--web-ui` uses the printed exact loopback origin, no trusted proxy and no advertised external URL. This existing opt-in is unchanged.
- `decode_request` copies/decodes fields and the exact body only. The classifier requires ASCII selected fields/peer so it does not newly advance a UTF-8 decoding failure while writing.
- `handle -> route -> browser_route(..., now())` selects `/admin` before sync authorization. For exact GET `/admin/api/session`, the route checks enabled origin, existing trusted-peer/Host rule, rejects Authorization, checks any supplied Origin against configured origin, and retains the mutation/CSRF rules unchanged. Native transport does not evaluate these rules or supply identity.
- `browser_expire` filters only `state.browser.sessions` using existing 30-minute idle/12-hour absolute limits. `browser_session` requires exactly one normal `nanosync_admin` cookie and matches an existing volatile session; CSRF equality remains mutation-only. An authenticated GET updates only that session's in-memory `touched` value. Aging may remove other expired **browser** sessions; it does not alter bearer credentials or download authority.
- GET returns the existing exact `protocolVersion: 1`, `authenticated: true`, matching `csrfToken` JSON. The POST password/login branch is not entered. No password verifier, SQLite prepare/step/finalize, disk/native asset access, audit, device/vault/session metadata write, token creation, lockout change or SQL transaction is reachable on this exact GET. The function's broader effect declaration does not mean those other branches run.
- `handle` appends existing browser security headers; `json_reply`/ordinary `write_reply` construct/send the existing reply with `Cache-Control: no-store`. The wall clock and ordinary socket response are unchanged; no hidden common auth/expiry/audit database hook runs.

## Narrow transport fence and ordering

Only exact complete ordinary **bodyless GET `/admin/api/session`** with a nonempty Cookie field joins the existing health/capabilities/head admission. Cookie content is still authenticated solely by Blood. Host is still parser-required. Optional Origin and existing `X-Nanosync-CSRF` are admitted; absent or exact `Content-Length: 0` remains allowed. All other selected fields must be absent, including Authorization, vault, Content-Type, protocol/object versions, checksum, idempotency key, Range, bootstrap proof, Transfer-Encoding and Expect. All selected fields/peer must be ASCII. Exact comparisons exclude any query (including bare `?`), trailing slash, other path or method. Existing ordinary unknown-header handling, duplicate/empty selected-header refusal, framing, upgrade and pipelining rules are unchanged.

The browser JS helper always sends **Content-Type: application/json**, even for GET, and always sends CSRF (`token || "login"`). Optional CSRF fits the permitted subset; Content-Type deliberately does not. No frontend changes or claim that its current requests bypass deferral. The fixture deliberately makes normal bodyless HTTP session GETs without Content-Type, with Cookie alone and with Origin/CSRF. This is **not actual browser/frontend testing**.

One owner still runs one Blood handler at a time while one previously authorized and fully verified file remains queued. All admin mutations (including login/logout), other admin APIs/assets, other work, partial/error completions and in-process scan/deletion maintenance remain deferred. Head still runs fresh unchanged credential/live-vault authorization; public health/capabilities restrictions are unchanged. No new authority ordering, in-flight revocation/cancellation, global writer lock or cross-process policy. Independent supported local metadata writers remain possible as before.

Both handoff callers, ABI, fd ownership, two receive slots, at most three accepted sockets, single 4 KiB header/64 KiB cursor, 16,889,240-byte native heap formula (<=17 MiB, existing exclusions/16 KiB scratch), 8 MiB body/upload limit, 64 MiB existing-file ceiling, absolute 10-second receive/file-write deadlines and one-second ticks are unchanged. Ordinary replies/verification/storage can still block the owner; retained completions can occupy both slots. No availability, general concurrency, fairness, latency, support-floor or same-UID protection claim.

## Fixture correction and final checks

The existing controlled guard intercepted `poll` only. Initial extended runs intermittently reached complete file EOF before explicit release; this was **not** accepted as passing evidence. Adding a held-descriptor send assertion failed deterministically. `nm -D` and disassembly of the pinned preview showed both `poll@GLIBC_2.2.5` and **`__poll_chk@GLIBC_2.16`**, with the four-fd ingress poll calling the fortified ABI directly. The existing observer helper already accounts for that ABI. The controlled helper now shares its unchanged readiness withholding through both entry points, asserts checked capacity, and asserts no held-file send before explicit release. It still sends no HTTP/data, changes no auth/response and blocks no owner thread. No sleep, artificial production clock/deadline, retry-to-pass or timing assertion was added. Temporary public-status/phase/byte-count diagnostics were removed.

Earlier poll-only controlled evidence on this fortified binary did not positively establish continued withholding; treat those historical controlled claims as superseded by this corrected run. Separate observer-mode natural-backpressure evidence is unaffected.

Final results:

- Four existing C fixtures compile C11 with warnings as errors and pass natively and under ASan, no sanitizer diagnostics. Queued fixture covers cookie-only and optional Origin/CSRF/exact zero length at both preparsed and recv-completion handoffs while retaining the queued file and a deferred completion. Benign synthetic representations check selected-header, ASCII, exact path/method, body/partial and missing-cookie deferral; these are classification tests, not auth attempts. Existing head/public/ownership/deadline/cancel/error/cleansing tests remain.
- Existing large-read workflow bootstraps/enrolls normally in private disposable state using its existing synthetic owner password. Controlled child starts normally with `--web-ui`; owner POST login happens **before** requesting the file. Password, cookie and CSRF remain only in fixture memory/normal HTTP, never argv/env/logs. Session assertions compare secret values only as booleans and never emit response JSON or credentials.
- Before pause and after the positive verified-header barrier, both approved session GET variants return status 200, exact approved fields and matching login CSRF, content type and no-store. Head with default/explicit vault remains baseline-body/content-type equivalent with Blood no-store; health remains exact; capabilities remain exact with the normal **enabled** webAdministration flag and unchanged limits/no advertised URL. All finish while file EOF is absent and before release. The corrected C guard independently forbids held-file sends before release.
- Explicit release then yields all **9,437,292 file bytes** byte-identically through EOF, normal capabilities barrier, SIGTERM exit 0/reaping, listener refusal and storage lease release. Final complete gate suite passes; three additional corrected controlled runs pass without diagnostic/timing aids. Repetition is supplemental, not the synchronization mechanism.
- 23/23 native Blood regressions pass, none skipped/refused; entry check, scoped lint (zero findings), fresh preview/CLI builds and focused TS check pass. Existing real ingress receive/body/decode/shutdown test, preview and ordinary CLI large-read full/range/control/ceiling/missing/corrupt/416/human/JSON/shutdown regressions pass.
- Separate observer regression still demonstrates only **health/capabilities**, not session/head, during real socket nonwritability, with exact drain/EOF/shutdown/listener/lease cleanup. No session natural-backpressure or security-abuse/revocation experiment.
- Scoped offline codehygiene: no findings in changed transport, controlled C helper or TS. Shared head/session handoff loop removed duplicated new test logic. Remaining queued-C findings concern unchanged public-fixture cleanup and existing nesting/layout; no unrelated refactor. Installed 0.5.0 advertises 0.8.0; no update.

## Exact commands, pinned offline gates and ABI

Repository root; actual owned OUT `/tmp/ns-server-session.nkOlUb`. No CPU/target overrides. Build/test stores and private HOME are disposable; socket fixtures use isolated network/PID/tmp namespaces and no real user state. Commands below reproduce the final checks (temporary build/runtime shell files only grouped these commands).

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-session.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
git show 3dcdfeb:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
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
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # Empty: exported transport ABI unchanged.
nm -D "$OUT/server-preview" | grep -E "poll|send"
objdump -d "$OUT/server-preview" | grep -B3 -A1 "__poll_chk@plt"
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
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
sandbox /usr/bin/env NS_TEST_EGRESS_OBSERVER="$OUT/server-egress-observer.so" NS_TEST_EGRESS_PYTHON="$PYTHON" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/server-storage/transport.c blood-client/interop/server-queued-test.c blood-client/interop/server-queued-health.c blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts --json
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
ldd "$OUT/server-preview"
sha256sum "$OUT/server-preview" "$OUT/nanosync"
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8, Bun 1.4.2, Python 3.14.7. Stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. Exported transport symbol comparison identical; controlled helper alone additionally interposes the existing fortified poll ABI. SHA-256:

- Preview: `cf42122ee610b47b462e9892ffccbb332bb9f1e41c5714633e9055ded5b5af6d`
- CLI: `4821afeab39c39cde370a75e1386e7bb2bb8889dc72e9ea34e3751c9c4ce149e`

Timeouts are safety guards, not pass/latency assertions. Sandbox clears environment/hides home, leaves checkout/host read-only and only owned OUT host-writable. Existing finally paths reap owned children and close sockets/pipes; scratch/leases are checked removed. No credentials, cookie/CSRF values, database dumps, argv/environment dumps or raw runtime diagnostics are published. Owned OUT/store/builds/logs/HOME, temporary diagnostic files/scripts and `/tmp/ns-server-session-path` were removed after inspection. Changes are transport plus existing fixture/evidence/README/checklist only; no dependency, toolchain, pin, default, host, mobile, public-network or baseline package changes. Source remains unstaged/uncommitted for parent verification.
