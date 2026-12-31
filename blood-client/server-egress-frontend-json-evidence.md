# Exact frontend GET headers during one guarded verified file

Follow-up from `9c7a55c`: [actual Chromium session/activity GETs with the current frontend helper](server-browser-get-evidence.md). That test-only slice adds controlled-readiness, real ambient-cookie fetch evidence with page resources aborted; this document remains the historical raw-HTTP result.

Started clean at `b4e37960babc5832814c79fd4f3f2f6f2fe08f4e`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` returned already up to date. No fetch/remote-freshness claim. **t41 independently rebuilt and reran the complete documented suite, matching the fixed output exactly with empty runner stderr and owned scratch removed.** No agents launched/contacted, goals, staging, commit or push.

## Bounded decision

Read the current `packages/admin-ui/src/api.ts`, bootstrap callers, `transport.c:ingress_plain_read` and both handoff callers, Blood browser route, current queued/session/activity/index/browser evidence, guarded fixtures and preview README. The helper always sends `Content-Type: application/json` and `X-Nanosync-CSRF: token || "login"`, even for bodyless GETs. Session bootstrap uses `login`; activity uses the authenticated session token. Browser ambient Cookie is still necessary.

Production change is exactly two lines in `server-storage/transport.c`: allow the exact parsed Content-Type value `application/json` only when the existing `browser_read` predicate already selects exact `/admin/api/session` or `/admin/api/activity`. Existing absence remains allowed. Both existing handoffs reuse this predicate unchanged. No header parser, native response, Blood router, frontend, asset or auth change.

All previous fences remain: complete GET, no query/alias, zero parsed body, nonempty Cookie, required Host, optional Origin/CSRF, absent or exact `Content-Length: 0`, ASCII selected fields/peer, other selected headers absent. Other media types, media parameters, case variants, nonzero bodies, missing Cookie, queries, other routes/index and mutations gain no admission. Existing duplicate/empty-header/framing/pipelining behavior is unchanged. No general admission of frontend APIs.

Normal Blood remains authoritative: enabled browser configuration, Host/trusted peer, absent Authorization, optional Origin equality, cookie/session lookup, mutation-only CSRF equality, browser idle/absolute expiry and volatile touch, ordinary security headers and no-store. A GET with `X-Nanosync-CSRF: login` does not bypass any existing GET rule. Session remains memory-only; activity remains the existing SELECT-only public projection with default 100-row cap. SQL time and ordinary reply/verification work remain serial and not hard-bounded. Devices/vaults remain deferred; no results, SQL, limits or pagination changed.

Two slots, queued-file ownership, 4 KiB header/64 KiB cursor, compile-time native heap ceiling, 8 MiB body/upload and 64 MiB existing-file read ceilings, absolute deadlines, ticks, maintenance deferral, supported independent local metadata writers and future-request revocation semantics are untouched. No timing/default/dependency/pin/host/mobile/release changes.

## Native and actual private HTTP checks

- Four existing C fixtures pass C11 warnings-as-errors, native and ASan, without sanitizer diagnostics. New synthetic classifier checks explicitly require `REQUEST_COMPLETE` for exact accepts and genuine excludes: wrong content type/media parameters/case/list, missing Cookie, bare/parameter queries, other routes/index. The nonzero-body case positively asserts complete parsing and an actual one-byte body before exclusion. Public health/capabilities with Content-Type alone, and authorized head with Content-Type, stay excluded. Synthetic credentials test classification, not authentication.
- Existing lifecycle loop additionally accepts both session/activity with exact Content-Type and CSRF at **both** preparsed and recv-completion handoffs, with queued file plus deferred completion still owned. Cookie-only and optional Origin/CSRF/zero-length variants and old index/head/capabilities/health/ownership/deadline/error/cleanup assertions remain.
- The unchanged large-read workflow bootstraps/enrolls through the real baseline into disposable private state. The guarded child uses its normal `--web-ui` configuration and actual password POST login **before** the file begins. Password/cookie/CSRF never enter argv/env/logs; comparisons involving response secrets are boolean assertions with fixed messages.
- Reuse the existing corrected `poll`/`__poll_chk` readiness guard unchanged. Its positive marker follows actual fully verified file-header send; it forbids any held-file send until explicit pipe release. This is **controlled readiness**, not natural kernel backpressure evidence for these two API calls.
- Raw private loopback requests supply only Host, ambient-equivalent Cookie, and the helper's exact two selected headers: `Content-Type: application/json` plus `X-Nanosync-CSRF: login` for session, or the real login CSRF for activity. No GET body or added Origin. These are actual HTTP requests, not mocked fetches or a claim that browser JS executed. The existing raw index socket helper merely gains an optional path; its default path/old request bytes stay unchanged.
- Before file start, each reply must reach socket EOF and exactly match the entire approved body: protocol version/authenticated/real CSRF for session, and exact `{"protocolVersion":1,"activity":[]}` for activity. Coverage is explicitly **empty activity**, not populated rows. Headers must exactly match status 200, JSON content type, all existing security headers including full CSP, exact Content-Length, close and no-store, with no extra fields.
- After the positive marker, repeat the same requests sequentially. Require the same strict results/full headers/EOF and byte-identical **entire wire replies** versus pre-hold baselines, with file EOF still absent. No partial projections, omitted headers or token-bearing diagnostics. Existing cookie-only/Origin-CSRF session/activity, default/explicit-vault head, raw 468-byte index/Host-Origin controls, exact capabilities/health and browser-disabled checks remain intact.
- Only then release the file. The existing exact **9,437,292 bytes**/no-extra-bytes/EOF, normal capabilities barrier, SIGTERM exit 0/reaping, stdout/empty diagnostic checks, listener refusal, lease release and scratch removal pass.

Final gate suite: **24/24 native Blood regressions**, none skipped/refused; preview/CLI entry check, scoped lint (zero), fresh builds; strict TS, generated-assets check, isolated real ingress and complete ordinary preview/CLI large-read regressions; complete guarded modes including enabled and disabled browser; unchanged observer health/capabilities natural-backpressure regression. No optional Chromium invocation. No failure/retry-to-pass: the first full suite passed; after expanding genuine query/public/head exclusions and readability-only TS edits, the final full suite passed again.

Hygiene: no production C findings. New TS long-line warning was resolved; remaining new layout flags concern the short multiline request setup following surrounding style. Retained Chromium fixture layout and existing C magic-index/lifecycle warnings were not refactored. Installed hygiene 0.5.0 advertises 0.8.0; no update/install.

## Exact commands, ABI and cleanup

Inactive ignored archive `.cache/server-frontend-json-b4e3796/` retains the exact runner, final three code snapshots, compiler-only build log, ABI metadata, fixed safe gate transcript and hygiene output. No runtime bodies, secrets, databases, binaries, stores or HOME remain there. Runner SHA-256: `f8996f6769273f842d538e2ddc8073d494ab748eee1e8ed0e4d2421e5ec8911f`.

Executed from repository root:

```sh
bash -n .cache/server-frontend-json-b4e3796/run.sh
bash .cache/server-frontend-json-b4e3796/run.sh > .cache/server-frontend-json-b4e3796/run-safe.log 2>&1
```

The runner asserts exact HEAD, copies the current `blood-client` workspace to mode-0700 owned `OUT/source`, uses disposable `--db "$OUT/store"`, and sets only these cached tools (no CPU/target overrides or downloads):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
```

Inside `OUT/source`, `nix develop --offline path:. --command bash` runs:

```sh
# For each server-{read,parse,ingress,queued}-test.c, native and ASan:
clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs \
 -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$OUT/$fixture-$variant"
# flags empty, or: -fsanitize=address -fno-omit-frame-pointer
# For each server-{ingress-recv,queued-health,egress-observer}.c:
clang -std=c11 -Wall -Wextra -Werror -shared -fPIC "interop/$guard.c" -ldl -o "$OUT/$guard.so"
# Before/after transport objects: same shell, -Iserver-storage, nm -g --defined-only;
# compare symbol kind/name, excluding object addresses: identical exported ABI.
blood --db "$OUT/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main
blood --db "$OUT/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood
blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview"
blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Exact runtime isolation and invocations (standalone native/ASan fixtures also run through `sandbox`):

```sh
sandbox() {
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$ROOT" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/server-ingress-recv.so"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
sandbox /usr/bin/env NS_TEST_EGRESS_OBSERVER="$OUT/server-egress-observer.so" NS_TEST_EGRESS_PYTHON="$PYTHON" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts
sandbox "$BUN" blood-client/interop/admin-assets.ts --check
```

Network/PID namespace identities differ from parent; private `/sys` empty, `/proc/net/dev` contains only `lo`, actual bidirectional loopback preflight passes. Host/checkout read-only, real home hidden, private tmp/proc/dev/sys, only owned OUT host-writable. Runtime logs remain private and are deleted; only fixed success markers escape. Timeouts are outer hang guards, not pass/latency assertions. No sleeps, mocked production clocks or deadline changes.

Linux `7.0.0-48-generic` x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8 target `x86_64-unknown-linux-gnu`, Bun 1.4.2, Python 3.14.7, bubblewrap 0.11.1. Stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. Imports remain `poll@GLIBC_2.2.5`, `__poll_chk@GLIBC_2.16`, `send@GLIBC_2.2.5`. No support-floor/ABI change. Final SHA-256:

- Preview: `1e3780f2ec4e5987f193527405ed0d414bfbea71c8ad252c44b6d23f10cfe1c2`
- CLI: `08408e03398939500d4e03a9e5d9732eb05e33a59bed1d417b117fe7cf16c3f2`
- Unchanged-source controlled guard: `3ded8ef93bf430bf011dbb1ace0462a77f5e4784cc95e6fe96f32e94470ffd7f`

Final OUT `/tmp/ns-frontend-json.BOKw11` and first successful run OUT `/tmp/ns-frontend-json.AD2iXD` were removed. EXIT trap probes exact owned-path-prefix `/proc/*/cmdline` survivors, then removes only owned OUT and asserts absence; final absence independently rechecked. Fixture finally paths stop/reap owned children and remove private state/leases. No active binaries, processes or listeners intentionally retained.

## Historical distinction and limits

The earlier [session](server-egress-session-evidence.md) and [activity](server-egress-activity-evidence.md) slices deliberately excluded Content-Type: their frontend-deferral statements describe those revisions, not this follow-up. The [index observer-browser result](server-observer-browser-evidence.md) remains one main document under actual kernel backpressure; it is not authenticated API/browser-fetch evidence. This slice adds only actual raw HTTP with the frontend helper's exact header pair under the corrected controlled hold, not Chromium fetch, deferred JS/styles/navigation, dashboard bootstrap, Promise.all devices/vaults/activity, full frontend responsiveness, load/availability, populated activity, host/mobile or release verification. No parity gate closes. t41 checked the three fixture/source snapshots byte-for-byte and reran the archived script, changing only its archive directory to fresh owned scratch. The rebuild passed the observed ELF64 PIE/loader ABI checks; its preview, CLI and guard digests were `2c2e053e400c27e5d18d6ade7944d0b1e5de9e4b444a234cd178ec095c141952`, `423282de003279a8c73dafba360d6d5cc4fab1c482452b74f66e122f16dfdbfa`, and `8104381f0a30a1bc0ff89a9048ba2e957068361e014f37108edc2bd784ef8c50`. No byte-identical rebuild or cause for digest differences is asserted.
