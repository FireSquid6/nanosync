# Bounded initial-navigation header candidate from ad524c5 — stopped at build

Started clean at `ad524c5aaf31027afb5c7a276afbf61cf5c025d0`. `git merge --ff-only origin/blood-rewrite` returned already up to date. No fetch or remote freshness claim. Read both [browser blocker](server-browser-index-blocker.md) and [phase evidence](server-browser-phase-diagnostic.md), the ignored diagnostic generator/runner and generated fixtures, tracked parser/classifier and both handoff callers, exact small-index C/TS tests and [index evidence](server-egress-index-evidence.md), and Blood browser authority/asset handling. Used the explicitly requested private headless Chromium workflow, not a host desktop/profile.

## First blocker and disposition

**Stopped at `FAIL_BUILD`: queued native C fixture compilation under warnings-as-errors rejected the candidate test.** No correction, retry, header widening or integration followed. This is a build blocker, not a browser/classifier result. Compiler payloads are not reproduced here.

The exact safe transcript is:

```text
DIAGNOSTIC_OVERLAY_PREPARED
FAIL_BUILD
CLEANUP_NO_OWNED_PROCESSES
CLEANUP_OWNED_OUT_REMOVED
```

No native/ASan fixture executed. No Blood tests/check/lint/build, ABI comparison, namespace preflight, TypeScript, hygiene, browser launch/navigation, guarded main-document run, ingress/CLI/observer regression or asset check was reached. In particular, **no idle or held browser document pass, file release/exact EOF, or new ABI result exists**. The earlier evidence remains historical only. t41 independent verification is pending; no agent was launched or contacted.

Tracked production source and tests remain byte-for-byte at HEAD. Only this evidence and documentation links/checklist annotation are changed. No parity gate closes.

## Archived, unapproved candidate

Ignored archive: `.cache/server-browser-candidate-ad524c5/`.

- `transport-base.c`: proposed integration source; only exact `/admin` recognizes the 13 observed extra navigation header names. Host remains separately selected and authority-checked. A per-name bitset rejects repeated hints; bounded parsed values must be nonempty printable ASCII. Inert hints deliberately have no arbitrary browser-version/locale/semantic value restrictions. Connection supports only case-insensitive singleton `close` or `keep-alive`, not upgrade or arbitrary nominated fields.
- `transport.c`: the same candidate plus archived opt-in fixed parser/classifier diagnostics. No raw header names/values/errors are emitted by those probes. Diagnostic instrumentation was not proposed for production integration.
- `server-queued-test.c`: unvalidated candidate tests for the finite set, combined hints, duplicates/empty/control/non-ASCII/1023–1024-byte boundaries, Connection tokens, unknown/conditional/forwarding fields, unrelated paths and unchanged bookkeeping on existing plain-read paths. Existing routes already ignore unselected headers; the candidate does not change their acceptance. Both queued handoff sites are exercised with/without hints in the proposed test. This is the file whose compilation blocked the attempt.
- `prepare.py`, `server-queued-health.ts`, `server-large-read.ts`: reuse the ignored phase draft. Proposed flow launches cached Chromium and verifies actual idle Blood document before starting the prearmed held file, awaits its positive guard and old raw/capabilities/head/session/activity checks, then requires held main-frame document commit, exact 468-byte body, response completion and connection-close/length before browser close and explicit file release. Added fixed released-file/shutdown phases retain old exact file/EOF/cleanup assertions. **None of this flow ran.**
- `run.sh`: exact build/isolation/regression/ABI/cleanup commands, with clean `ad524c5` prerequisite. Commands after the build are planned gates, not executed evidence. It would rebuild production binaries without diagnostic instrumentation before ordinary regressions.
- `*-candidate.patch`: review-only diffs; not approved patches. `build.log` contains compiler-only diagnostics/source references, not live runtime credentials or browser state. `run-safe.log`, `owned-out.txt`, and `SHA256SUMS` record the attempt and archive integrity.

The proposed branch retains the actual immutable `0 < index size <= 4096` query, exact complete bodyless no-query GET, conservative Host, optional Origin/Cookie, absent/exact-zero length, no Authorization/CSRF/mutable fields and no other asset/API/route admission. Baseline Blood authority, no-store/security headers, ordinary asset size policy, ownership, deadlines and upgrade refusal are untouched. These are source-review observations, **not successful test results**.

## Exact invocation, toolchain and cleanup

From repository root:

```sh
bash -n .cache/server-browser-candidate-ad524c5/run.sh && \
 bash .cache/server-browser-candidate-ad524c5/run.sh \
 > .cache/server-browser-candidate-ad524c5/run-safe.log 2>&1
# exit 1, FAIL_BUILD; no retry
(cd .cache/server-browser-candidate-ad524c5 && sha256sum -c SHA256SUMS)
```

The runner used a fresh owned `/tmp/ns-browser-phase.*` directory (exact path retained in `owned-out.txt`) and copied the Blood workspace plus candidate files there. Build environment: `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`; pinned Blood `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood`, `nix develop --offline path:. --command bash`, no CPU/target override. Blood reported **0.0.23**, `304e45c1`, store vintage `ce5d0f30`; Clang **21.1.8**, target `x86_64-unknown-linux-gnu`. The C loop compiled preceding read/parse/ingress native/ASan fixtures, then stopped compiling `server-queued-test-native`, using:

```sh
clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs \
 -Wno-unused-command-line-argument interop/server-queued-test.c \
 -lcrypto -lllhttp -o "$OUT/server-queued-test-native"
```

No new preview/CLI binary was built, so no interpreter/dependency/import/digest/platform-floor claim is made. Cached Bun/Python/Chromium and bwrap executability checks passed; no browser invocation or version query ran. The unexecuted runtime wrapper retains real `--unshare-net --unshare-pid`, private tmp/HOME/sys/proc/dev, read-only host/checkout, only owned OUT writable, explicit loopback preflight, and outer hang guards rather than timing-based correctness assertions. Exact paths/commands are in `run.sh`.

EXIT cleanup probed `/proc/*/cmdline` for exact owned-path-prefix survivors, found none, removed the owned source/store/build/log/HOME directory and asserted absence. The removal was independently rechecked before documentation. No runtime namespace/browser/listener was created. Archive retains only candidate source, compiler diagnostics and safe orchestration metadata; no private bootstrap, credentials, cookies, database or live error logs were produced.

No dependencies, pins, defaults, downloads, host configuration, browser profile, public networking, release/mobile, agents, staging, commit, push or goals. No scripts/styles/dashboard/bootstrap responsiveness or natural-backpressure claim.

## Verified Chromium main document during held download

The coordinator verified the original archive hashes and found that the C build stopped on intentional adjacent test strings inside an array. In a fresh ignored copy `.cache/server-browser-candidate-t41-ad524c5/`, parenthesized the combined header block rather than disabling the warning. That run built and passed native read checks but stopped at the native parser fixture (exit 134; raw failure discarded). The candidate used two 32-bit bookkeeping fields where the original used one; that increased the private connection layout and was inconsistent with the fixed heap assertion. The raw failure does not independently attribute the first native stop. The next owned copy `.cache/server-browser-candidate-size-ad524c5/` stores the unselected flag and 13-header bitset in two 16-bit fields with a compile-time capacity assertion. The existing native heap formula passed unchanged. No HTTP, authority, deadline or queue behavior was relaxed in these corrections.

Only the finite 13 observed additional navigation hints are recognized for exact `/admin`. Each must be a nonempty printable ASCII singleton; `Connection` must be a singleton `close` or `keep-alive`. Other hints are inert to the existing Blood handler. Unknown, duplicate, non-ASCII, upgrade/semantic headers, non-GET/body/query/aliases, other routes and assets do not get this admission. The existing immutable size guard (positive and <=4 KiB), conservative Host, Origin/Cookie and no-store/security checks remain. The queued file still has sole ownership and scripts/styles/APIs are not admitted by this change.

The corrected diagnostic candidate passed before integration. The tracked source then used the same production classifier and native tests, with only the opt-in browser test phases retained (no native diagnostic instrumentation). `NS_TEST_INDEX_CHROMIUM` selects the actual cached browser binary and the bounded document case when using the existing guarded runtime. Both idle and held pages used direct navigation in fresh contexts in the same real private Blood preview. Browser launch and idle exact main-document body completed before the real queued-file guard. During the positive hold, Chromium committed the top-level document at 200 and completed the exact 468-byte body, verified main-frame/navigation identity, Content-Length, close, and no-store. `AFTER_HELD_ADMIN_BODY` preceded browser closure, `FILE_RELEASE` and complete unchanged 9,437,292-byte file/EOF. Clean SIGTERM, listener/lease/child/scratch teardown followed. Existing raw index and head/session/activity/health/capability behavior also passed. No wait for full page load or asset fetches was used.

### Reproduction and ABI

Use the archived `.cache/server-browser-candidate-size-ad524c5/verify-integrated-full.sh` (SHA-256 `cbfe085b3b04a85f1ca668af13d6a5aea1264a9f1512543f495c6cbbd8703885`) from the repository root. At integration its baseline assertion expects HEAD `ad524c5`; on a later checkout use the exact integrated sources and explicitly update that assertion, keeping the protected package/lock diff checks. It copies the Blood source to a fresh owned mode-0700 build workspace, uses the pinned offline shell, compiles the native/ASan, guard and observer fixtures as above, checks defined global transport symbols, runs 24 scoped native Blood tests/check/lint and builds ordinary preview plus CLI. The runner binds tracked sources read-only at runtime (no TS or C candidate overlay), checks kernel network/PID namespace identities, only lo and a real bidirectional loopback exchange, then runs strict TypeScript and the browser test with:

```sh
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" \
  NS_TEST_INDEX_CHROMIUM="$CHROMIUM" "$BUN" blood-client/interop/server-large-read.ts \
  "$OUT/server-preview"
```

`CHROMIUM`, `BUN` and `sandbox` use the exact pinned paths and isolation above. No dependency installs, public traffic or host profiles. The integrated run also passed all four standalone fixtures in native and ASan, the separate ingress test, ordinary guarded loopback, CLI large reads, the existing real-backpressure observer (not browser coverage), and the generated-assets check. The wrapper exited 0 with empty stderr and only safe result markers forwarded. Owned builds/store/tmp/HOME were removed, with no owned process survivors. Artifacts retained are inactive scripts, source, safe phase logs, hashes and ABI metadata only.

Integrated builds: Linux x86-64 dynamic ELF64 PIE, unchanged glibc 2.44-25 loader/runtime and dependency ABI listed above for the pinned platform. Preview SHA-256 `798dc25292c9e01759e13463abff97cb617d9aaced945b6362d7bd7720782adb`; CLI `64d709085eb30864a9ca0940c8b8a58a597625abd0b1f91b127b7d076f9353e2`; egress guard `794c6d2b40b26fa7b219b6e9a57382bf3529be4488ae2384df99a44a0e674fca`. No FFI, cap or port/deployment policy changes. This proves one cached Chromium initial main document on controlled readiness, **not** other browsers, natural-backpressure browser navigation, assets, the dashboard bootstrap, installed release or a closed checklist gate.
