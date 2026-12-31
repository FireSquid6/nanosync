# Ordinary authenticated head during one queued file from 7084479

Started clean at `708447986972e7aa72bea0fc2074698f1be93e96`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. Read the [authority stop/clarification](server-queued-egress-blocker.md), [queued ownership/scheduling evidence](server-queued-egress-evidence.md), [public capabilities evidence](server-egress-capabilities-evidence.md), classifier and both handoff callers, actual Blood decode/auth/vault/head/reply path, SQLite wrappers and preview/CLI serving callers. **t41 independently rebuilt the ASan lifecycle test, preview and readiness helper and reran the controlled head/large-read comparison.** No agents, goals, staging, commit or push.

> Controlled-fixture correction: the earlier poll-only helper did not intercept the pinned preview's fortified `__poll_chk` ingress call. Its continued-withholding claim is superseded by the [corrected controlled session/head run](server-egress-session-evidence.md#fixture-correction-and-final-checks). The authority inspection and separate observer-only health/capabilities limits below remain applicable.

## Read-only authority decision

For a regular initialized existing database, the admitted path is:

- `server.blood:serve_owned` already owns the database, pepper, state and disk before ingress. `decode_request` (`request.blood`) copies fields/body only; no auth/session/database operation. Exact ASCII fields prevent a new UTF-8 decode-error bypass.
- `handle` -> `route` (`server.blood:3,25,57-58`) -> `authorize` -> method check -> `head`. The exact path does not enter browser, bootstrap, auth-route, jobs, administration, object download/upload or head-advance branches. `handle` only adds browser headers on `/admin` paths. There is no common audit/session/expiry hook.
- `auth.blood:token_digest` validates the normal Bearer representation and computes the existing peppered HMAC, with existing secret cleanup. `credential:27` selects active devices and compares stored digests using the existing constant-time comparison; all candidates are checked and the statement is finalized. No last-used, audit, expiry, session or credential write.
- `authorize:50` calls `credential` every time, selects the explicit vault or the credential's normal default, validates its UUID, and calls `require_vault`. No cached/new principal or special authorization result.
- `storage.blood:require_vault:143` SELECTs the deletion tombstone and server-state row. Deleted/missing vault errors and existing account-wide live-vault policy are unchanged; both statements are finalized.
- `revisions.blood:head:5` SELECTs `current_head_revision_id,current_sequence`, finalizes the statement, and constructs the existing public JSON. It neither initializes nor repairs state.
- `storage.blood:query/step/text/integer/nullable` and `sqlite/sqlite.{blood,c}` prepare/bind/step/read/finalize these SELECTs, with no hidden SQL hook. `json_reply` and ordinary `write_reply` only construct/send the response. No transaction is retained across network output.

`open_metadata`'s WAL/settings/schema work, staging reclamation and initial maintenance happen before the queued interval, not per head request. This decision is not for arbitrary modified databases/extensions/schema or database initialization/upgrade. Independent supported owner metadata transactions (`setup.blood:owner_request`) remain possible as before: the historical authority stop does not justify a new global lock or in-flight revocation policy. Future requests run fresh active-credential/live-vault checks; an already-authorized file is not reauthorized/canceled by head. No authority mutation or revocation experiment was added.

## Production change and exact fences

Only `server-storage/transport.c:ingress_plain_read` changes in production; Blood auth/router/SQL and both existing `ingress_next` handoff sites are unmodified. The classifier admits exact complete `GET /v1/head` only with a nonempty Authorization field and zero body. In addition to that header it permits optional `X-Nanosync-Vault-Id`, Host, and absent or exact `Content-Length: 0`. All admitted selected fields/peer must be ASCII. Every other selected header must remain absent (content type, protocol/object versions, checksum, idempotency key, Range, Transfer-Encoding, Expect, bootstrap proof, Origin, Cookie, CSRF). Method/path comparisons are exact: query, trailing-slash and other variants do not match. Unknown ordinary headers retain the existing parser behavior; duplicate/empty selected headers, upgrades, pipelining and framing retain existing parser refusal.

Transport classification is **not authentication**: it neither validates a token against the DB nor grants an identity. The real Blood route still decides all normal credential/vault failures, with unchanged responses, for an admitted head candidate. Missing Authorization stays deferred. Other paths, parser refusals/error completions, partial requests and scan/deletion maintenance stay deferred as before. Existing public health/capabilities restrictions are unchanged, including refusing their authenticated/vault/special-header variants.

One owner runs one handler at a time. Only the already-verified file's native output remains queued while the owner runs a head SELECT and ordinary synchronous reply. No thread/SQL concurrency, new queue, native head response, auth bypass or cross-process coordination. ABI symbol comparison is identical before/after (no added/removed/changed exported signatures). Two receive slots, one 4 KiB header copy, one 64 KiB file cursor, at most three accepted sockets plus the transferred file, 16,889,240-byte native heap ceiling (plus existing exclusions/16 KiB scratch), 8 MiB body/upload limit, 64 MiB existing-file read ceiling, receive/write absolute 10-second deadlines and one-second owner ticks remain unchanged. Deferred deadlines do not reset; file verification/fd ownership/cleanup are unchanged.

SELECT/busy waits, disk verification/pread and ordinary writes can still block the owner; deadlines resume enforcement when control returns. Two retained non-admitted completions can occupy both slots. This is not universal handler concurrency, fairness/load, availability, new support-floor, arbitrary same-UID mutation protection or SQL/cross-process exclusion evidence.

## Deterministic checks and honest limits

- Four existing C fixtures pass natively and under ASan, C11 warnings as errors, no sanitizer diagnostics. Queued fixture now checks ordinary head admission with Authorization alone and with explicit vault/exact zero length, at **both** terminal-handoff sites (preparsed and recv completion), while the queued file and a deferred completion remain owned. Synthetic C credentials exercise classification only, not auth. Existing public disposition matrices, fake-clock deadlines, short progress, exact bytes, error deferral, fd ownership and cleanup assertions remain intact. No new malformed/auth-abuse scenarios.
- Existing ordinary large-read fixture bootstraps/enrolls a genuine generated token through its normal workflow on a disposable baseline DB; no credential inserted by hand. It captures baseline public head with default and explicit vault. The preview is then started normally on that initialized DB, using that enrolled token through normal HTTP GET, with no test-only auth path.
- The unchanged readiness interposer reports **after the actual verified file header send**, withholds only file-socket POLLOUT and waits for explicit pipe release. It sends no HTTP/data and blocks no owner thread. Before queuing and again after that positive pending barrier, default/explicit-vault head returns status 200, byte-identical baseline public JSON and identical content type. Blood's existing `Cache-Control: no-store` is asserted. File EOF must not have occurred before release; after release the entire 9,437,292-byte frame is byte-equal through EOF. Existing health and exact capabilities checks still complete while pending, followed by a normal capabilities barrier, SIGTERM 0/reaping, listener refusal and lease release.
- First real fixture attempt exposed an overstrong header comparison: baseline omits Cache-Control, whereas Blood already sends no-store. A temporary public-response-only diagnostic confirmed identical JSON/content type; removed it and made that existing transport-header difference explicit in the test. No production header behavior changed. Final preview/CLI regressions pass.
- Fresh independent observer-mode regression still proves **health/capabilities**, not head, during actual socket backpressure, followed by exact drain, shutdown/reaping/listener/lease cleanup. Head coverage is the controlled-readiness case only. No natural-backpressure head/load or revocation claim.
- 23/23 existing native Blood regressions pass (none skipped/refused); preview/CLI entry check, scoped lint (zero findings), fresh preview and CLI builds, focused TypeScript check pass. Existing ingress partial-request/second-health/body-decode/shutdown regression passes. Preview and ordinary CLI large-read full/range/control/ceiling/missing/corrupt/416, exact human/JSON streams and shutdown regressions pass.
- Two scoped offline codehygiene passes: no findings in changed production/TS; split two new long C lines. Existing disposition-matrix layout/nesting findings remain outside the new logic. Installed preview 0.5.0 advertises 0.8.0; no update/dependency change.

## Exact reproduction commands / ABI

Repository root; pinned cached tools, no CPU/target override. Actual owned OUT: `/tmp/ns-server-head.JSsrC5`. Build/native Blood regressions use an explicit disposable store and existing self-cleaning synthetic TempDir/in-memory fixtures; real socket fixtures run only in the isolated namespaces below. No real state/settings used.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-head.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
git show HEAD:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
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
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # Empty.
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
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/server-storage/transport.c blood-client/interop/server-queued-test.c blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts --json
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

Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8, Bun 1.4.2, Python 3.14.7. Both builds stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. No portable/support-floor claim. SHA-256:

- Preview: `fc8dfa427bba52942e13dcf789cf5aa5f57b7d099ba1e1900d8783c3f5ba068c`
- CLI: `28ec3b2b093abf60678763906db179877714ceeae80e1cff95dffd0b3f6b9e07`

Timeouts are safety guards only, not pass/latency assertions. Socket fixtures clear the environment, hide home, keep host/checkout read-only, and use disposable network/PID/tmp namespaces with only owned OUT host-writable. Credentials stay in fixture memory/private scratch/normal HTTP (reader stdin in observer mode), never argv/env/logs. Children/sockets/pipes are reaped/closed by existing finally paths; scratch is removed. OUT/store/binaries/logs/HOME and the owned `/tmp/ns-server-head-path` marker were removed after inspection. Production changes are transport-only, accompanied solely by existing fixture and README/checklist/evidence changes. No dependencies/toolchain/pins/defaults/host/mobile/public-network changes or deployment claims. Source remains unstaged/uncommitted for parent review.
