# Bounded GET range ordering at 36bd267 — independently verified

Started clean at `36bd267214a5dc9273c123b5fea718253a8a4d01`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. Read legacy `ObjectService.get`/`parseRange`, Blood download/parser, route authorization, disk/Reply ownership, scanner, existing read tests, large-read fixture and evidence. No agents/goals, staging, commit/push, pins/dependencies/defaults, production baseline packages, native ABI, scheduler/queue, host/mobile/release changes.

## Narrow change and parser comparison

Legacy parses against catalog length before opening storage. Blood previously read/verified/marked first in both buffered and file-backed branches. Both parsers support one ASCII-decimal closed/open/suffix range, clip the end, reject zero suffix, reversed/out-of-bounds starts and values above JS's safe-integer ceiling, and return 416/MALFORMED_REQUEST with catalog Content-Range. At the parser-only level, Blood's empty string means absent Range; legacy distinguishes an absent header from an empty header (the latter is 416). This did **not** describe the old real-HTTP behavior: native `header_end` rejected empty/OWS-only known headers before Blood decoding, yielding generic 400, not a full 200. See the subsequent [paired real-HTTP empty-Range correction](server-empty-range-evidence.md) for the bounded download-only fix and current results. Legacy's regex also has JavaScript `$` end-anchor semantics for a final newline in direct calls; that is not an accepted embedded-newline HTTP header case. Neither parser nor HTTP header grammar changed; no universal malformed-string equivalence claim.

`download` now parses **once for positive catalog lengths through 67,108,864 inclusive**, before `Disk.read` or `Native.read_open`, and passes the validated tuple into `download_existing`. Invalid supported ranges return an ordinary 416 Reply before any object open/read/hash or GET integrity marking. Missing catalog still returns 404 first; above the existing read ceiling still returns 503 first without marking. Nonpositive catalog values retain the old disk/length/digest failure path and late zero-length parsing, not an early integer conversion or new 416 policy. Valid schema rows cannot contain nonpositive lengths; no schema bypass was used to fabricate them.

All successful length/full-digest verification, range clipping, headers and selected-byte checks remain. Large reads still preverify before success and transfer the same owned fd through Reply to same-fd egress; `errdefer`, failed-write closure and transport borrowing remain unchanged. Invalid ranges no longer acquire an fd, so their former post-open explicit close is unnecessary. No legacy stream/digest change and no authorization bypass. This changes error precedence only for the requested positive in-cap case; it does not repair unavailable objects or lift any cap.

## Executed verification

- **24/24 default and 24/24 explicit native Blood tests pass** across read/server/maintenance/vault/admin/enrollment. New deterministic read tests use 109 and 8,388,609-byte catalogued fixtures: missing and same-length checksum-corrupt objects each return exact 416 JSON and catalog Content-Range for out-of-bounds, reversed, zero-suffix and malformed ranges, leaving integrity `verified` and checked-at NULL. Subsequent full and valid-range requests still return 503 and set missing/corrupt plus a non-NULL checked-at. No assertion depends on elapsed time or a timestamp changing. Missing-row 404 and invalid-range overcap 503 controls pass. Existing native fd/span/failed-write tests remain. The old corrupt+invalid expectation was intentionally changed to corrupt+valid, because the requested order now makes corrupt+invalid 416.
- **Both final real-kernel isolated loopback fixtures pass**, preview and ordinary CLI human/JSON. The old full/valid-range matrix and all its byte/header, health, cap, handoff, stream, exit, listener and cleanup assertions are retained. Sizes: 99, 8,388,608, 8,388,609, 9,437,292, 67,108,864 and 67,108,865. Legacy full/valid reads remain 200/206 at every size; Blood remains 200/206 through 64 MiB and 503/UNAVAILABLE above it.
- Before each old matrix, four new invalid requests assert exact public status/code/Content-Range. Legacy and Blood in-cap return **416 / MALFORMED_REQUEST / `bytes */length`**; Blood above cap returns **503 / UNAVAILABLE / no Content-Range**. Both runtimes additionally require **401 / UNAUTHORIZED / no Content-Range** without credentials and **404 / NOT_FOUND / no Content-Range** for an authorized absent row.
- The existing offline missing 8 MiB+1 and same-length corrupt 9 MiB mutations remain under the normal ownership lease, with no live mutation. A normal legacy restart and then Blood each receive the four invalid ranges and return 416 with catalog length. Blood then runs the unchanged full/all-valid-range 503 matrix, exact 69-byte UNAVAILABLE body and absent Content-Range. Legacy full corrupt streaming is not relabelled as digest verification. Runtime scanner warnings remain exactly the existing missing=1/corrupt=1 contract.
- **Catalog status/timestamp non-mutation is asserted in the deterministic native tests, not via a racy live-server snapshot:** the unchanged periodic scanner independently updates checked-at timestamps, including on already missing/corrupt rows. Runtime assertions cover the paired public requests; they do not claim the scanner is suspended. Buffered unavailable-object mutation coverage is native; small healthy and large healthy/unavailable paths run over real HTTP.
- Existing native C self-check passes unchanged, including owning verifier cleanup, known-byte/digest/length/ceiling, positioned full/range reads, same-fd borrowing, partial cursor/retry, deadline/cancellation/failure cases and scratch removal. C warning gates, Blood check/lint, fresh preview/CLI builds and strict TypeScript pass. Offline codehygiene has no final squiggles after two layout-only blank lines; installed 0.5.0 advertises 0.8.0, not updated.

Development-only refusals: the first native run required explicit tuple/list integer types; the next required owned clones of loop strings placed in Request. Both were fixed without policy changes; all final gates above pass. No sleeps, retries or wall-clock correctness bounds were added. Large opaque frames remain framing/checksum evidence, **not AEAD/decryption**.

## Exact commands, ABI and cleanup

From repository root. Actual private OUT: `/tmp/ns-range-order.YhbwuE`. Cached pinned tools only, fresh private Blood store, no target/CPU override. Commands redirected fixed-label logs into OUT; raw child streams remain in fixture memory and are neither printed nor saved. Runtime logs contain safe fixed stage/status/count labels only. Every fixture uses disposable credentials/state, owns/reaps its processes and asserts scratch/ownership removal. No real deployment or public-network access. The bwrap sandbox clears environment, hides home, mounts host/checkout read-only, isolates kernel network/PIDs and `/tmp`, and exposes only owned OUT writable. The outer timeout is a safety guard, not a correctness deadline.

```sh
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-range-order.XXXXXX)
chmod 700 "$OUT"
mkdir -m 700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/objects.blood server-storage/read_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/disk.c server-storage/transport.c)
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-read-test.c -lcrypto -lllhttp -o "$OUT/read-test")
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s \
  "$OUT/read-test"
# Same bwrap prefix, separately executed with each final executable/argument list:
# "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
# "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-large-read.ts
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/interop/server-large-read.ts" --json)
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/nanosync"; readelf -l "$OUT/server-preview" | grep interpreter; readelf -l "$OUT/nanosync" | grep interpreter; ldd "$OUT/server-preview"; ldd "$OUT/nanosync"; sha256sum "$OUT/server-preview" "$OUT/nanosync"; }
(cd blood-client && nix develop --offline path:. --command clang --version)
git diff --exit-code -- packages blood-client/flake.nix blood-client/flake.lock blood-client/server-storage/disk.c blood-client/server-storage/transport.c blood-client/cli blood-client/server-preview
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-range-order-current
```

Actual ABI: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Clang **21.1.8**. Preview and CLI: stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; glibc **2.44-25**, OpenSSL **3.5.8**, SQLite **3.53.3**, llhttp **9.4.3**, libunistring **1.4.2**, zlib **1.3.2**; CLI additionally curl **8.22.0** and its existing closure. SHA-256: preview **`ea6442a9344ccfb031a3ce7ac9e1aa3b6734825dda166eb7bd7e4e37e924c80e`**, CLI **`7703a02c4bcbb4ba8b9ed09ce723ad8cd3fad5bffbd8c67dffe5a180986b0ddb`**. No native symbol/signature/allowlist or ABI-support-floor change. Build/runtime logs and binaries removed with OUT after inspection; no credentials retained.

No new blocker observed. **Still limited:** 64 MiB read ceiling, 8 MiB advertised/upload cap, serial full-file preverification and cooperative immutable-file assumptions. No concurrency/load, broad standalone auth suite, browser/admin runtime, TLS/proxy, installed-service, platform/release or deployment parity claim; no checklist closes or baseline replacement. **t41 independently reran the documented commands with fresh owned scratch (excluding repeated hygiene and the child-specific scratch pointer removal): default/native Blood, C, strict TypeScript, matching binary digests, and both real runtime modes including the four authorization/catalog control passes and teardown.** Historical evidence follows.

---

# Ordinary CLI SERVING verification at 3839fdf — t41 independently verifies

Started clean at `3839fdf83063d7ef052a8a00f68a094396fe7f2a`, matching the locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. Read the existing large-read fixture/evidence and the ordinary `cli-offline.py --server-run` contract, including its completed capabilities-response barrier. This is one bounded ordinary CLI serving slice, not an installer or deployment result. **t41 independently rebuilt both CLI and preview and reran both runtime modes successfully.** No agents, goals, installs/dependencies, staging, commit or push.

Only `interop/server-large-read.ts`, this evidence and the server checklist annotation change. The fixture now accepts the explicit opt-in `BINARY --cli-server-run`. Without that flag the existing preview launcher remains the default. The shared `compare`, opaque construction, legacy ownership/bootstrap/enrollment/HTTP uploads, exact-byte assertions, cap comparison, offline missing/corrupt mutation under the normal lease, health, handoff and teardown assertions are unchanged. No server/transport/CLI production source, default, pin or toolchain changes. The implementing run used only CLI mode; the coordinator reran the default preview mode too. Shared changes are limited to argument validation and opt-in dispatch.

## Executed scope and observations

Fresh pinned offline `nanosync_cli.main` build in a fresh private build store, then a fresh namespace-private 0700 scratch directory. The fixture copies that ELF to `copied prefix with spaces/bin/nanosync` (0700), sets PATH to only that bin, sets `NANOSYNC_LEGACY_CLI=/absent/legacy-nanosync`, supplies only disposable HOME/XDG state and launches from `outside checkout`. This is a **copied prefix**, not a genuine installation, installer receipt, portable binary or service claim. The unchanged legacy provisioning/upload oracle still runs from imported source, not as a CLI fallback.

Fixed disjoint loopback ports inside the owned network/PID namespace: legacy **7337**, CLI human **7338**, CLI JSON **7339**. Legacy's known rejection of port 0 is preserved; an explicit ordinary CLI `server run --port 0 --json --non-interactive` check additionally returned exit 2, empty stdout, `OPERATION_FAILED` JSON and no ownership file. No reservation/rebind allocator or behavior workaround.

The ordinary human CLI takes the healthy-object handoff; JSON takes the subsequent missing/corrupt handoff, exactly where the preview already restarted. Both wait for the exact ordinary listening diagnostic, complete one `/v1/capabilities` response with **200**, consume/discard its body, and only later signal SIGTERM. There are no retry loops, sleeps, inner timing assertions or per-operation hang guards; only the outer timeout. Both ordinary launches also pass the existing health checks (200 / protocolVersion 1 / status ok).

| Object bytes | Legacy full / valid ranges | Ordinary Blood CLI full / valid ranges |
| ---: | --- | --- |
| 99 | 200 / 206, every byte equal | 200 / 206, every byte equal |
| 8,388,608 | 200 / 206, every byte equal | 200 / 206, every byte equal |
| 8,388,609 | 200 / 206, every byte equal | 200 / 206, every byte equal |
| 9,437,292 | 200 / 206, every byte equal | 200 / 206, every byte equal |
| 67,108,864 | 200 / 206, every byte equal | 200 / 206, every byte equal |
| 67,108,865 | 200 / 206, every byte equal | 503 / 503, exact UNAVAILABLE JSON |

The unchanged comparison covers full, `bytes=80-95`, final-byte open and suffix ranges, and a 20-byte 65,536-boundary crossing where applicable; every readable object also checks unsatisfiable 416/Content-Range. Content-Length/checksum/Accept-Ranges assertions retain their existing semantics, including legacy's absent wire Content-Length. The missing 8 MiB+1 and same-length corrupt 9 MiB fixtures each return 503/exact 69-byte UNAVAILABLE JSON for full and all valid ranges, without Content-Range. Opaque large frames remain **framing/checksum only, not AEAD/decryption evidence**.

Exact streams (literal `\n` denotes newline):

- Human stdout: `Starting server…\nServer listening at http://127.0.0.1:7338/\nServer stopped.\nStopped: true\n`; stderr empty.
- JSON stdout: `{"ok":true,"code":"OK","data":{"stopped":true}}\n`; no progress. Stderr begins exactly `Server listening at http://127.0.0.1:7339/\n`, followed only by the existing aggregate `Integrity failures: missing=1, corrupt=1\n`. As with the default preview, repeated identical scan warnings are allowed, not time-dependent warning-count assertions; this execution observed one.

Both children exit **0** on SIGTERM; stdout/stderr are drained and awaited. A post-exit connection probe requires **ECONNREFUSED**, not immediate rebinding (TIME_WAIT is allowed). Existing `.sync-owner` absence assertions pass after every handoff/stop. All fixture runtimes are stopped/reaped; owned server, disposable client, HOME/XDG and copied prefix are removed, with scratch absence asserted. Captured raw child streams stay in memory and are never printed/saved; fixture errors report only the fixed stage. No disposable credentials, object IDs, metadata or real private state are logged or placed in argv/environment. Only disposable test client state is used, inside the namespace.

Fresh CLI build, final ordinary-CLI runtime and strict TypeScript pass. An initial runtime also passed before tightening streaming UTF-8 decoding and separating warning validation from the exact readiness diagnostic; no product failure or behavioral workaround. Scoped offline codehygiene ran; layout-only phase spacing was applied. No Blood/native suites or broad CLI offline suite were rerun; no production or shared read assertions changed.

## Commands, ABI, cleanup and remaining blocks

From repository root; actual owned OUT was `/tmp/ns-cli-serving.BsyQlQ`. Existing cached pinned tools only; no target/CPU override. The sandbox hides home, clears inherited environment, mounts host/checkout read-only, owns network/PIDs and private `/tmp`, and exposes only owned OUT writable. The timeout is an outer safety guard, never a correctness deadline. No browser/TLS/service/public-network/real deployment testing.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-cli-serving.XXXXXX)
chmod 700 "$OUT"
mkdir -m 700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") > "$OUT/build.log" 2>&1
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s \
  "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run > "$OUT/runtime.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-large-read.ts
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/interop/server-large-read.ts" --json)
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/nanosync"; readelf -l "$OUT/nanosync" | grep interpreter; ldd "$OUT/nanosync"; sha256sum "$OUT/nanosync"; }
(cd blood-client && nix develop --offline path:. --command clang --version)
git diff --exit-code -- packages blood-client/cli blood-client/server-storage blood-client/server-preview blood-client/flake.nix blood-client/flake.lock blood-client/package.lock
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-cli-serving-current
```

Actual build/static/ABI/hygiene output was redirected to fixed-label files in OUT; runtime logs contain only fixture-safe status/byte-count labels, never raw child streams. OUT and its temporary path pointer were removed after inspection. ABI: Linux x86_64, Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Clang **21.1.8**, unchanged locked Nix inputs. CLI is stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Links include glibc **2.44-25**, OpenSSL **3.5.8**, SQLite **3.53.3**, llhttp **9.4.3**, curl **8.22.0**, libunistring **1.4.2**, zlib **1.3.2** and the existing curl dependency closure. CLI SHA-256 **`36f3a6d44fc61ea917d1c250a9a43a30e921c22321fc1486d7b14d242248e6ec`**. No ABI/export/allowlist change or portable/support-floor claim. Codehygiene 0.5.0 advertises 0.8.0; no update/install.

No new runtime blocker was observed. **Still blocked/not established:** 64 MiB+1 reads remain refused, upload/advertised cap remains 8 MiB, and the legacy 64 GiB transfer contract is not met. Serial preverification/serving, synchronous disk latency, general concurrency/load, browser/admin frontend, TLS/proxy, service lifecycle, genuine installer/release, supported-platform ABI and real deployment parity remain outside this slice. No checklist checkbox closes; no default replacement is authorized.

---

# Bounded existing-object GET slice from 9614658

## Current implementation and verification (t41 review pending)

Started clean at `96146589e7fe258f7f98b976a5ba06c940b57722`, matching the locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. Read Blood/Ponytail/codehygiene, the historical evidence below, Reply/write/serve/download/scanner call sites and oversized `server-admin.ts` assertion. No agents, goals, staging, commit/push, dependency/pin/default/toolchain/host/service/mobile/public-network changes. **t41 independently rebuilt the preview and C self-check, reran the isolated comparisons, and ran all 23 native tests in the read, server, maintenance, vault, admin and enrollment files.** All broad parity boxes remain open.

### Narrow production change

Only catalog-authorized **existing-object GET**, strictly above **8,388,608** through **67,108,864 bytes inclusive**, takes the file-backed path. Above that temporary 64 MiB read ceiling, 503 occurs before opening/scanning/range parsing, without marking the object unavailable merely for its size. Upload, framing, request/body/JSON limits, capability advertisement and the small buffered GET path are unchanged. This is not 64 GiB support or a negotiated client download-cap change.

`disk.c` factors its existing private descriptor-relative inspector into `object_open`/`inspect_file`. Parent directories retain the existing private no-follow validation; the leaf uses `openat(O_RDONLY | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW)`, owned regular 0600/nlink-1 checks, exact initial stat size, bounded **65,536-byte** reads through EOF and OpenSSL SHA-256. The inspector checks descriptor dev/inode/size/mtime/ctime stability and private stat again after hashing. The new bounded opener closes on every preflight error; otherwise it returns ownership of **that descriptor**, not a key to reopen. Blood compares the complete digest against the authorized catalog checksum **before range parsing or successful headers**. No additional frame-header validation is claimed for GET; the scanner still does that, as before. Hashing here is functional integrity verification only, not cryptanalysis.

`Reply` is now linear, with a private optional fd represented by -1 or an owned nonnegative descriptor, total length and selected `[start,end)`. The existing small body representation and wire headers remain. `download_existing` installs error cleanup immediately after acquiring the descriptor, closes explicitly on 416, and transfers ownership on success. `write_reply` consumes the reply and defers `Reply.close` for success, failed header/body writes, cancellation and structured errors. The serial serve loop retains its connection-close cleanup; after a failed partial transfer it never appends an error JSON. Existing tests that used to discard Reply now explicitly close it; a test-only `reply_failed` consumes unexpected successful replies too. No route/authentication/catalog rewrite was needed.

The transport borrows the retained fd, rechecks private regular identity/length before sending headers and uses bounded positioned `pread` from the same fd. Offsets are ordered/bounded by the selected total and native ceiling; the native build asserts 64-bit `off_t`. The old send loop is factored into `send_before`; existing buffered calls retain their previous deadline behavior. **One 10-second write deadline spans file-response headers and every chunk**, using the existing poll/nonblocking partial-send/EINTR/EAGAIN/MSG_NOSIGNAL and shutdown cancellation. The native borrowing function does not close the file; the linear Blood owner always does. No whole-object allocation/fallback occurs in the new production read path.

Missing and detected length/digest corruption retain 503/UNAVAILABLE and missing/corrupt catalog marking. Unexpected disk failures still fail visibly (Storage/500); no new success or repair marking is introduced. Existing authorization, selected-vault lookup, checksum/type/version headers, closed/open/suffix range rules and 416 Content-Range remain. Sound GET does not itself repair an earlier integrity mark, as before.

**Limits:** serial full-file preverification can block serving, even for a tiny range; the 64 MiB ceiling bounds bytes, not disk latency. Write deadlines/cancellation do not make synchronous regular-file verification cancellable or deadline-bounded. The private immutable/cooperative-writer contract remains necessary. Same-fd identity/stat checks do not promise safety against arbitrary concurrent same-UID in-place modification. No load/concurrency, hostile mutation, power-loss, transport security, portable release or installed-service claim.

### Executed checks and observations

The updated isolated `interop/server-large-read.ts` still bootstraps/logs in/enrolls normally and uploads only through the ordinary legacy HTTP route. No direct catalog/credential writes. Large frames retain the explicitly labelled **opaque framing/checksum, not AEAD/decryption** provenance below. It adds independently generated opaque objects at exact byte boundaries. Full bodies and every selected byte are compared to the source, not merely checksums or counts. The fixture itself holds/copies reference buffers; that is not a server whole-buffer fallback.

| Object bytes | Legacy full / range | Blood full / range | Result |
| ---: | --- | --- | --- |
| 99 control | 200 / 206 | 200 / 206 | every byte equal |
| 8,388,608 | 200 / 206 | 200 / 206 | buffered boundary, every byte equal |
| 8,388,609 | 200 / 206 | 200 / 206 | first file-backed byte, every byte equal |
| 9,437,292 | 200 / 206 | 200 / 206 | original 9 MiB opaque frame, every byte equal |
| 67,108,864 | 200 / 206 | 200 / 206 | inclusive read ceiling, every byte equal |
| 67,108,865 | 200 / 206 | 503 / 503 | exact 69-byte UNAVAILABLE JSON |

Each readable object additionally checks `bytes=80-95`, final-byte open range, final-byte suffix, a 20-byte span crossing 65,536 (where applicable), and an unsatisfiable range returning 416 with `Content-Range: bytes */length`. Blood wire Content-Length equals full/selected bytes (9,437,292 and 16 for the original case); legacy Bun omits it, as historically documented. Accept-Ranges, checksum and content-range checks remain. Capability comparison still differs only in the advertised 8 MiB maximum.

After normal preview shutdown, the fixture acquires the normal legacy ownership lease, removes its own 8 MiB+1 fixture file and changes the last byte of its own 9 MiB fixture file without changing its length, then releases before restarting Blood. No live file mutation or owner bypass. Full and all valid ranges for both return exact 503 JSON with no success/range headers. Startup reports only the expected aggregate missing=1/corrupt=1 warning. Normal and warning-path stops return SIGTERM exit 0, URL-only stdout and expected/empty stderr; ownership is released. Finally all fixture runtimes are awaited/drained and owned scratch is removed/asserted absent.

Focused Blood/default and explicit native runs: **12/12 passed** (`read_tests`, `server_tests`, `maintenance_tests`, `vault_tests`). New read tests cover digest verification even before an invalid range, missing/corrupt marks, ceiling refusal without mark change, file-backed empty body/span, 416 reply, explicit fd closure and failed-write closure. Failed write uses a regular descriptor (immediate send failure, no real-time wait). Existing auth/admin/enrollment tests changed only for linear cleanup; they were statically checked, and t41 additionally included admin and enrollment in the 23-test native rerun. The standalone auth file was not rerun. `server-admin.ts` old oversized 503 assertion now checks 200 and exact large bytes; strict TypeScript passes for both fixtures, but the broad browser/admin fixture was not run.

`interop/server-read-test.c` is a standalone native self-check on private synthetic sparse zero files at 8 MiB+1, 9,437,292 and 64 MiB. Known full SHA-256 values are compared; positioned full/cross-chunk/final-byte reads pass even though verification left the fd at EOF. It checks small/over-ceiling refusal, missing and size mismatch, unchanged descriptor count on opener failures, span rejection before any bytes, an already-expired deadline, explicit cancellation and a closed socket peer. Reader children synchronize through sockets/EOF and are waited; no sleeps/wall-clock correctness bounds. Transport is verified to borrow, and explicit owner closure restores descriptor counts. These are benign functional failures, not an offensive/security fixture. Its scratch directory is removed/asserted by successful rmdir.

Warning gates, check/lint and both preview/CLI builds pass. Scoped codehygiene ran offline; meaningful changes only wrap long lines and separate test phases. Remaining touched-fixture duplicate-block warnings concern adjacent distinct setup/encryption operations, not duplicate logic; untouched legacy-file warnings are out of scope. Codehygiene 0.5.0 advertises 0.8.0; no install/update.

### Exact commands, ABI and teardown

Repository root; actual owned output root `/tmp/ns-server-read-impl.m4nFjF`. Pinned cached offline tools, no target/CPU override. For reruns create a fresh OUT; never reuse the evidence directory as deployment state. The sandbox hides home, makes host/checkout read-only, clears environment, supplies private network/PID namespaces and `/tmp`, and exposes only owned OUT writable. Real HTTP stays on namespace loopback. Timeout is a safety guard, not a correctness assertion.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-read-impl.XXXXXX)
mkdir -m 700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main server-storage/admin_tests.blood server-storage/enrollment_tests.blood server-storage/vault_tests.blood server-storage/read_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/objects.blood server-storage/storage.blood server-storage/request.blood server-storage/read_tests.blood server-storage/server_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood server-storage/vault_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/disk.c server-storage/transport.c)
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-read-test.c -lcrypto -lllhttp -o "$OUT/read-test")
# Execute separately with each suffix (both executed successfully):
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s \
  "$OUT/read-test"
# Same bwrap prefix, replacing its final executable/arguments with:
# "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-large-read.ts blood-client/interop/server-admin.ts
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/disk.c" "$PWD/server-storage/transport.c" "$PWD/interop/server-read-test.c" "$PWD/interop/server-large-read.ts" "$PWD/interop/server-admin.ts" --json)
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/nanosync"; readelf -l "$OUT/server-preview" | grep interpreter; ldd "$OUT/server-preview"; sha256sum "$OUT/server-preview" "$OUT/nanosync"; }
(cd blood-client && nix develop --offline path:. --command clang --version)
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-server-read-impl-current
```

Actual commands redirected fixed-label logs inside OUT. During development the first ownership run correctly refused undeclared native symbols until the two-symbol allowlist was updated; subsequent static checks exposed old Reply-discarding tests, now cleaned up. An initial synthetic test tried updating immutable catalog columns; it now deletes/inserts isolated test rows instead, without weakening schema/triggers. The standalone include-based C self-check needed an explicit feature-macro undef before including transport; production compilation is unchanged. Strict TS required ArrayBuffer body materialization and an explicit Response annotation in the boundary upload loop. These were development failures, not passing results; final runs above pass.

New internal ABI allowlist entries only: `int64_t nanosync_server_read_open(void*, const char*, uint64_t expected, unsigned char*, uint64_t capacity)` returns negative errno or an **owned fd**, with capacity exactly 112 (80 header + 32 digest); `int32_t nanosync_server_file_reply(int32_t socket, int32_t borrowed_file, uint64_t total, uint64_t start, uint64_t end, const unsigned char* header, uint64_t header_length)` borrows the fd. Blood slices expand to pointer/length. Existing inspector/read/reply ABIs are unchanged; scanner inspection still closes its own fd.

ABI: Linux x86_64, Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix Clang **21.1.8**, unchanged nixpkgs pin. Preview and CLI are stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; preview links glibc **2.44-25**, OpenSSL **3.5.8**, SQLite **3.53.3**, llhttp **9.4.3**, libunistring **1.4.2**, zlib **1.3.2**. SHA-256: preview `dd004d5ef6511b3035d69aebd874cb48410bc710369a11c1c7ac6d26a17d3b72`; CLI `36f3a6d44fc61ea917d1c250a9a43a30e921c22321fc1486d7b14d242248e6ec`. No support-floor/portable ABI claim.

No Blood upload, 64 GiB read, actual large legacy decryptability, concurrency/load, installed/release parity, broad browser/admin runtime, mobile or public-network claim. No checklist gate is closed.

---

# Historical server large-object read gap at 2cc91e1

The following records the pre-implementation comparison; current behavior is above.

## Scope and provenance

Started clean at `2cc91e17ac68aab4cd2cb7894b576aa2a4c219ac`; locally recorded `origin/blood-rewrite` matched and `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. **t41 independently rebuilt the preview and reran the fixture and strict TypeScript successfully.** Only this evidence and `interop/server-large-read.ts` are added. No production, dependencies, pins, tooling, host/service, public-network, upload/default/distribution changes; no agents, goals, staging, commit or push. No parity checklist is closed or relabelled.

Read preview caps/limits, all of `interop/server-storage.ts`, the `server-admin.ts` oversized maintenance case, legacy `ObjectService.get`/`LocalFilesystem`, and Blood download, scanner, disk, reply and transport seams. The two legacy source files have no diff from `fe20891`; current source therefore also describes that baseline. The broad storage/admin fixtures include negative/security cases outside this task and **were not run**.

The new fixture reuses their small runtime lifetime/bootstrap patterns, not their broad test scenarios. It provisions a new private disposable server, then uses the existing `bootstrapWorkflow`: independent bootstrap proof, real password login/session, first-device enrollment, and persisted enrolled-client credentials. Subsequent PUT/GET requests use that ordinary enrolled bearer and selected-vault header. There are no direct catalog/credential SQL writes, owner approvals, auth overrides or metadata dumps. `credentials()` reads only the fixture's normal client registration; no deployment/private-state inspection beyond that supported client path and object/ownership existence/stat assertions. No real secrets are used. Disposable credentials remain only in memory and normal transient private deployment/client files, never argv, environment, output or retained evidence. Errors suppress exception payloads; raw server output is drained but never printed or saved.

**Large frame provenance is deliberately limited:** client `encryptRandomized` accepts at most 4,194,304 plaintext bytes and `HttpRemote.upload` accepts at most 4,194,412 frame bytes, despite the legacy server's larger cap. Do not call this a normal decryptable large client manifest. Reuse exactly the explicitly labelled `server-admin.ts` opaque-frame construction: encrypt the one-byte manifest seed `[7]`, copy its frame into `9 * 1024 * 1024 + 108` zero-initialized bytes, set the two big-endian length fields at offsets 64/72 to `frame.length - 108`, and compute the full SHA-256 checksum. This is valid server framing/identity/length/checksum material, **not AEAD/decryption or semantic manifest evidence**. It is not a malformed-request case: ordinary authorized legacy HTTP PUT returns **201 / stored**, using unchanged protocol/format/checksum/idempotency headers. The normal legacy storage writer publishes the object and catalog; no manual object publication or catalog insertion occurs. It is never published as a revision/head. The small control is a genuine encrypted three-byte chunk `[1,2,3]`, uploaded by unchanged `HttpRemote.upload`.

Both published files are asserted owned by effective UID, regular, mode exactly 0600, nlink 1 and exact frame size. The layout is the legacy singleton `objects/objects/v1/{type}/{prefix}/{id}` inside the disposable server. No object file contents, metadata DB, tokens, keys or identifiers are dumped to artifacts. The source frame stays in memory for equality checks.

## Exact caps and observed read results

- Legacy default server/storage maximum ciphertext: **68,719,476,736 bytes (64 GiB)**. Blood advertised maximum: **8,388,608 bytes (8 MiB)**; all other capabilities compare equal.
- Both advertise JSON metadata **8,388,608**, chunk plaintext **4,194,304**, references/revision **20,000**, parents **2**, presence **1,000**, page **1,000**, idempotency key length **128**, protocol/revision/object format version **1**, and chunk/manifest/revision-private types. Browser administration disabled.
- Blood `OBJECT_LIMIT` and native request `BODY_LIMIT` are 8,388,608. `Disk.read` allocates that buffer; native read refuses a larger file. This task changes none of them.
- Blood preview remains serial HTTP/1.1, connection-close, bounded headers and 10-second transport deadlines, loopback-only here, without TLS.

One final passing execution checked the same stored object/session across a stopped legacy -> Blood handoff, with **ordinary GET** and **`Range: bytes=80-95`** (16 bytes). No cap negotiation is bypassed in `HttpRemote`: raw authorized HTTP is necessary to observe the server's large-object GET response rather than a client-local limit failure.

| Runtime / object | Request | Status | Actual body bytes | Wire Content-Length | Content-Range | Body check |
| --- | --- | ---: | ---: | --- | --- | --- |
| Legacy / large manifest frame | full | 200 | 9,437,292 | absent | absent | exact whole-frame equality |
| Legacy / same frame | bytes=80-95 | 206 | 16 | absent | bytes 80-95/9437292 | exact slice equality |
| Blood / same frame | full | 503 | 69 | 69 | absent | exact UNAVAILABLE JSON |
| Blood / same frame | bytes=80-95 | 503 | 69 | 69 | absent | exact UNAVAILABLE JSON |
| Legacy / 99-byte chunk control | full | 200 | 99 | absent | absent | exact whole-frame equality |
| Legacy / same control | bytes=80-95 | 206 | 16 | absent | bytes 80-95/99 | exact slice equality |
| Blood / same control | full | 200 | 99 | 99 | absent | exact whole-frame equality |
| Blood / same control | bytes=80-95 | 206 | 16 | 16 | bytes 80-95/99 | exact slice equality |

The exact error body is `{"protocolVersion":1,"code":"UNAVAILABLE","message":"Request failed"}`. Success also checks Accept-Ranges and the catalog checksum response header. Legacy `ObjectService.get` sets Content-Length, but pinned Bun's streaming response omits it on the wire (the existing `remote.ts` documents Bun's chunked streaming behavior). Actual decoded response byte counts and every byte are checked independently; no invented wire Content-Length claim. No large Blood ciphertext is emitted, even for the small valid range.

Both runtime health endpoints return **200 / protocolVersion 1 / status ok**. Legacy stops normally before Blood takes the compatible ownership lease. Blood prints exactly one loopback URL, terminates on SIGTERM with exit **0**, and has empty stderr. `.sync-owner` is absent after each stop. Finally all fixture-owned runtime work is awaited, scratch is removed and absence asserted. The successful final log ends:

```text
healthy legacy/Blood handoff; ordinary legacy uploads; Blood SIGTERM exit 0; ownership released
owned scratch removed; fixture runtimes stopped/reaped
```

## Source-level gap and guards preserved today

- Blood `objects.blood:download` queries the authorized selected-vault catalog row, then returns **503 before disk read or range parsing** when catalog length exceeds `OBJECT_LIMIT`. Thus a valid 16-byte range does not make a large frame readable. This cap refusal does not mark a sound object corrupt/missing.
- For in-bound reads, `Disk.read` uses real `disk.c`: descriptor-relative validated private parent directories, `openat` with `O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK`, `private_stat` requiring owned regular mode-0600 nlink-1 file, exact size/accounted read and EOF, and descriptor closure. Blood checks catalog length and **full-frame SHA-256 before constructing any successful response**, including ranges. Missing/corrupt marking and failure behavior remain unchanged. It does not currently parse/validate the full frame header again in `download`; that additional check belongs to the scanner. Do not overstate this guard.
- `byte_range` preserves one closed/open-ended/suffix byte range, inclusive wire end / exclusive internal end, end clipping, JS-safe integer limits and 416 with `Content-Range: bytes */length`. Only the ordinary closed range above was executed here; other semantics were source-read, not newly runtime-tested.
- Legacy `ObjectService.get` parses a range against catalog length, uses `LocalFilesystem.open`, rechecks vault availability and actual file size, then streams a 200/206 response. `LocalFilesystem` validates paths, opens no-follow, validates the descriptor, and streams bounded **65,536-byte** positioned reads from that same handle, closing on end/cancel/error. It **does not hash the whole file before GET**; its upload hashes before immutable publication. Matching legacy output must not justify deleting Blood's stronger pre-response digest guard.
- Existing `server-admin.ts:maintenanceObjects` uses directly stored/cataloged opaque frame provenance and expects verified integrity aggregates plus a large full GET 503. It does not compare legacy full/range reads. The new fixture adds precisely that ordinary HTTP-written/read comparison, not a replacement label for the earlier test.
- `disk.c:nanosync_server_inspect` already reads/hash-checks with a **65,536-byte stack buffer**, capturing **80 header bytes + 32 digest bytes = 112 bytes**. `maintenance.blood:inspect_catalog` checks actual/catalog length, full checksum, parsed frame identity/type/vault/complete length and version. It handles large objects independently of the download cap, but **closes the file before returning**. Reopening by key after that inspection would not be the same verified descriptor.
- `Reply` currently owns `Vec<u8>`; `write_reply` emits headers with `reply.body.len()` and then the full body through `Native.reply`. `nanosync_server_reply` already loops over partial sends/EINTR/EAGAIN using poll, MSG_DONTWAIT/MSG_NOSIGNAL and one 10-second deadline **per call**. It is a bounded-send primitive, not a retained-file streaming API.

### Smallest proposed read-only streaming seam (not implemented)

Retain one private verified object descriptor across full verification and response. Factor the existing descriptor-opening/private checks and chunked inspector so an internal owned handle can be returned **only after** full catalog length/checksum/header validation, without path reopen. Keep storage lease/authorized vault lifetime, no-follow directory/file rules, regular ownership/mode/link validation and immutable cooperative-writer assumptions. Close exactly once on all preflight failures, EOF, send failures, shutdown and cancellation. This is not protection against arbitrary concurrent same-UID file mutation; such mutation remains outside the private immutable storage contract.

Use a narrow file-backed reply alternative beside the current small buffered reply, holding that handle plus total size and selected `[start,end)` span. Validate the existing range rules and prepare all success/error headers **before any response bytes**. Hash the entire object even for a tiny range; never stream unverified bytes while hashing, never verify one open then send another. Preserve pre-header missing/corrupt 503 handling and 416 headers, catalog/vault checks and current checksum/type/version headers. After verification, seek/pread the same descriptor and send only the selected span using the existing 64 KiB buffer/verifier machinery and transport send loop, with checked lengths/offsets and bounded allocation independent of total object size. An I/O failure after headers must close the connection, not append JSON or claim a complete response.

Carry **one response deadline across headers and all chunks**: calling today's `Native.reply` independently per chunk would reset the deadline and silently broaden existing transport behavior. Prefer factoring its existing send loop into an internal deadline-aware primitive, not introducing another transport stack. Existing C ABI today is `int64_t read(void*, const char*, unsigned char*, uint64_t)`, `int64_t inspect(void*, const char*, uint64_t, unsigned char*, uint64_t)` (capacity exactly 112), and `int32_t reply(int32_t, const unsigned char*, uint64_t)`; Blood slices expand to pointer/length. None returns a verified retained descriptor today. Any later minimal internal handle ABI needs explicit ownership/error cleanup tests, not an 8 MiB constant increase. Keep upload/request/JSON/chunk caps, formats, dependencies, discovery/defaults and existing small replies unchanged in this design slice; any future advertised download-limit semantics need separate review. Serial full-file verification remains a latency/availability limit, not solved by bounded memory.

## Commands, ABI and cleanup

Repository root, cached pinned offline tooling only, no CPU/target override. Actual owned output root: `/tmp/ns-server-large-read.XOaah4`; removed after inspection. Runtime roots are created beneath namespace-private `/tmp`, never a real deployment. Sandbox clears inherited environment, hides home, mounts checkout/host read-only, isolates network/PIDs and supplies disposable `/tmp`; only the owned build/output root is additionally writable. Network namespace contains only real loopback runtime traffic. Timeout is a safety guard, not test timing or a boundary selector. No sleeps or wall-clock correctness assertions.

```sh
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
git diff fe20891 -- packages/server-core/src/object-service.ts packages/server-object-storage/src/index.ts
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-large-read.XXXXXX)
export OUT
mkdir -m 700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build.log" 2>&1
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s \
  "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/runtime.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-large-read.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/interop/server-large-read.ts" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview"; readelf -l "$OUT/server-preview" | grep interpreter; ldd "$OUT/server-preview"; sha256sum "$OUT/server-preview"; } > "$OUT/abi.txt" 2>&1
(cd blood-client && nix develop --offline path:. --command clang --version) > "$OUT/clang.txt" 2>&1
git diff --exit-code -- packages blood-client/server-storage blood-client/server-preview blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-server-large-read-current
```

Final runtime, strict TypeScript, fresh preview build and scoped hygiene all pass; hygiene has no squiggles. Codehygiene 0.5.0 advertises 0.8.0; no install/update. No Blood source changed, so no new Blood check/lint/test claims or broader suites.

Fixture-development corrections, not product results: initial legacy startup failed because `runServer` rejects port 0; the initial successful run used the existing loopback-port allocator. For the independent rerun t41 switched to a fixed loopback port inside the fresh namespace to avoid a reservation/rebind race. Next startup needed the normal private pepper provisioning and URL normalization. Attempted large `encryptRandomized` exposed its documented 4 MiB bound; switched to explicitly labelled existing opaque-frame provenance and ordinary legacy HTTP upload. A first 80-143 range clipped against the 99-byte control; final common range is 80-95. TypeScript required the existing branded checksum parser. Every failed attempt removed its scratch/stopped runtimes; the final table is solely the corrected passing run. Failed runtime logs contain only a fixed stage label, not exception/state payloads. Hygiene edits only wrapped dense lines.

ABI: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix Clang **21.1.8**, unchanged flake nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`. Preview: stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Links glibc **2.44-25** (including libm/dl/pthread), OpenSSL **3.5.8**, SQLite **3.53.3**, llhttp **9.4.3**, libunistring **1.4.2**, zlib **1.3.2**. Preview SHA-256 `a4f8f85dc814e3ad05071185930e961930534ed6d61a743ac4448a70f7afc66a`. No ABI/export/allowlist change, portable/support-floor or installed-service claim.

No malformed/security-attack cases, cryptanalysis, hostile mutation, external-root object access, production secrets, broad harness, browser/mobile/CLI launch, uploads to Blood, large decryptability, power-loss durability, distribution parity or streaming implementation is claimed. **The current 8 MiB download gap remains open.**
