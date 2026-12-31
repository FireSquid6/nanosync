# One bounded browser/index diagnostic from 723ec87 — stopped

Started clean at `723ec879380f61d10719a3976ba81786b417def8`. `git merge --ff-only origin/blood-rewrite` reported already up to date; no fetch/freshness claim. Read [the previous blocker](server-browser-index-blocker.md), prior index/guard evidence, parser, classifier and both terminal handoffs, normal browser route/asset authority/no-store handling, and existing guarded fixture/callers. **t41 independently checked archived digests, runner syntax, exact safe phase markers, unchanged code and owned output absence. No live rerun, code integration or parity gate closure.**

## First live failure

**Stopped at `HELD_ADMIN_COMMIT`, live exit 1.** No retry or reconstructed header allowance. Fixed safe markers establish:

```text
BEFORE_CHROMIUM_LAUNCH
AFTER_CHROMIUM_LAUNCH
BEFORE_IDLE_CONTEXT
AFTER_IDLE_CONTEXT
BEFORE_IDLE_ADMIN_COMMIT
ADMIN_PARSED_COMPLETE_UNKNOWN_HEADERS
IDLE_ADMIN_STATUS_200
AFTER_IDLE_ADMIN_COMMIT
BEFORE_IDLE_ADMIN_BODY
AFTER_IDLE_ADMIN_BODY
BEFORE_IDLE_CONTEXT_CLOSE
AFTER_IDLE_CONTEXT_CLOSE
BEFORE_HELD_CONTEXT
AFTER_HELD_CONTEXT
BEFORE_GUARD_PREARMED_FILE_START
AFTER_GUARD_PREARMED_FILE_START
BEFORE_POSITIVE_GUARD
AFTER_POSITIVE_GUARD
BEFORE_HELD_OLD_RAW_REGRESSIONS
ADMIN_PARSED_COMPLETE_SELECTED_ONLY
ADMIN_CLASSIFIER_ADMITTED
exact embedded 468-byte index/full headers/EOF before and pending file; Host/Origin rejection retained
AFTER_HELD_OLD_RAW_REGRESSIONS
BEFORE_HELD_ADMIN_COMMIT
HELD_MAIN_REQUEST_OBSERVED
ADMIN_PARSED_COMPLETE_UNKNOWN_HEADERS
ADMIN_CLASSIFIER_DEFERRED_UNKNOWN_HEADERS
FAIL_HELD_ADMIN_COMMIT
CLEANUP_CHROMIUM_CLOSED
owned scratch removed; fixture runtimes stopped/reaped
LIVE_EXIT_1
CLEANUP_NO_OWNED_PROCESSES
CLEANUP_OWNED_OUT_REMOVED
```

The complete finite-label transcript, including repeated parser markers, is archived below. The failure catch does not inspect the Playwright exception, so **no timeout/error-type/root-cause inference beyond the observed phases and classifier result** is made. In particular this was not a launch, idle-body, or request-never-parsed failure. The held main request was observed by Playwright and completed native parsing with unselected headers; the unchanged classifier reported deferral with unknown headers present. This does not identify individual fields or rule out another blocker. **There was no held response status/commit success, held `response.body()` completion, explicit file release, successful resumed file/EOF, or graceful guarded SIGTERM result.** Those phases were not reached.

## What actually ran

- One normal disposable legacy bootstrap/enrollment and ordinary HTTP uploads, then lease handoff to fresh Blood preview `--disposable-existing … --port 0 --web-ui`. No direct credential/catalog writes. Same existing opaque 9,437,292-byte manifest provenance: framing/checksum only, not AEAD/decryption evidence.
- Existing normal owner login, baseline session/activity/head/index checks retained. Browser process launch awaited **before starting the held file**. Idle and held pages each use a fresh normal context, identical explicit **1280×720** viewport and the same Blood server/authority. Idle direct navigation used `waitUntil: 'commit'`; status 200, main-frame/navigation identity, no-store and exact complete embedded **468-byte** `response.body()` passed. Idle context closed before creating the held context; no synthetic HTTP server, interception, altered request headers or preflight-document substitution.
- Existing fd-3 guard listener registered before file request. Unchanged preload guard signals after the real file header send; intercepts `poll` and `__poll_chk`, withholds that file's readiness and asserts against held-file sends until explicit fd-4 `R`. Positive guard awaited and file not done. Existing health/capabilities/public head/session/activity/raw exact index and Host/Origin rejection checks completed while held. Then normal Chromium direct navigation attempted; stopped at the first failed phase.
- Four existing standalone C fixtures, native and ASan: **8/8 passed**, old tests unchanged. Scoped native Blood: **24 picked/executed/passed**, zero failed/skipped/refused. Preview entry check, scoped lint (zero findings), fresh preview build, overlay TypeScript and defined-global-symbol comparison passed before live. Private kernel net/PID namespace distinction, only loopback interface and empty private `/sys` asserted. Real bidirectional loopback exercised by the fixture itself.
- No fresh CLI build/runtime, observer runtime, separate ingress Python runtime, asset-generation check or full regression gate after failure. Native ingress fixture did pass. No claim that all old runtime regressions were rerun. Hygiene ran before live: generator clean; draft C nested ternary/dense lines and TS layout flagged; large-read copy also retains existing dense/duplicate blocks. Archived as executed, not polished or integrated after failure.

## Diagnostic-only scope

No tracked source/test file was changed, even temporarily. Owned copies overlay only:

1. `server-storage/transport.c`: fixed opt-in labels at completed exact `/admin` parsing and an admission-result wrapper. No header values, names, URL, cookies or error text printed. No struct/heap/FFI/scheduling/authority/policy change. Classifier wrapper calls the original classifier unchanged; deduplicates outcome labels per process.
2. `interop/server-queued-health.ts`: explicit opt-in phases, same cached Chromium/Playwright, actual idle/held navigation and body assertions, finite stderr-label filter and payload-suppressing failure catch/cleanup. Other child stderr is retained only privately for the existing boolean empty check, never inspected or published.
3. `interop/server-large-read.ts`: opt-in bounded dispatch after ordinary bootstrap/uploads, omitting unrelated large-boundary workflows. Normal fixture defaults remain untouched on disk and in HEAD.

No allowance candidate was needed to localize these phases. Exact `/admin` size/method/body/query guard, normal Blood Host/Origin/Authorization checks, no-store/security headers, and the existing deferred script/style/other API policy remain unchanged. The old explicitly scoped session/activity paths are not broadened. Full-page/bootstrap responsiveness is not claimed.

## Exact commands and retained draft

Repository root, cached tools only. The **as-executed** ignored archive is:

```text
.cache/server-browser-diagnostic-723ec87/
  prepare.py, run.sh
  transport.c, server-queued-health.ts, server-large-read.ts
  diagnostic.patch, SHA256SUMS
  safe-phases.log, abi.txt, build.log, hygiene.json, owned-out.txt
```

`diagnostic.patch` is review material, **not an integration recommendation**. It contains only repository source and diagnostics, no runtime credentials/state. `run.sh` records every exact build, test, namespace, runtime, ABI and cleanup command; requires clean HEAD `723ec87`. Reproduction must use that clean baseline with the ignored draft available, not apply the patch to production. Actual invocation:

```sh
bash -n .cache/server-browser-diagnostic-723ec87/run.sh && \
 bash .cache/server-browser-diagnostic-723ec87/run.sh
# exit 1: first live failure at HELD_ADMIN_COMMIT
(cd .cache/server-browser-diagnostic-723ec87 && sha256sum -c SHA256SUMS)
```

Draft generator SHA-256: `fe40e29920020658858cd6521c37be40e43b07dbcd4598d0cb9d8c61bcfd7f18`.
Runner SHA-256: `626640d64e1cfa207a8fda23140e4031456bf74560ff76f45105a5dfa09d48c0`.
Safe transcript SHA-256: `6c73c6ba722629992a3d6e0356623b6e292e893b4e2f5432b0d909ef6d2f81a9`.

Pinned executables used:

```sh
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
CHROMIUM=/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
# Build a copied Blood workspace via nix develop --offline path:. --command bash.
# Fresh --db "$OUT/store"; no CPU/target override. Runtime from repo paths,
# with only the two TS files bound read-only from the owned diagnostic draft.
```

Actual owned OUT: `/tmp/ns-browser-phase.VWzJ5z`, removed. Runtime bwrap uses `--unshare-net --unshare-pid --die-with-parent --new-session`, read-only `/` and checkout, masked `/home`, private tmpfs `/tmp` and `/sys`, private `/proc` and `/dev`, clear environment, disposable HOME under OUT, and only OUT writable outside private tmpfs. Outer `timeout --signal=TERM --kill-after=10s 90s` and each navigation's 5000-ms timeout are **hang guards, not elapsed-time correctness assertions**. No sleeps or clock substitutions. No adm/host display: user-requested headless kernel isolation instead.

## ABI and teardown

Linux `7.0.0-48-generic`, x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Clang **21.1.8**, Bun **1.4.2**, Playwright **1.65.1**, Chromium **159.0.8154.107**, bwrap **0.11.1**. Preview is stripped dynamic ELF64 x86-64 PIE, GNU/Linux **3.10.0** ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Linked glibc **2.44-25**, llhttp **9.4.3**, OpenSSL **3.5.8**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2**. Imports `poll@GLIBC_2.2.5`, `__poll_chk@GLIBC_2.16`, `send@GLIBC_2.2.5`; defined global native transport symbols identical to HEAD. Diagnostic builds are not a portability/platform-floor claim.

SHA-256 diagnostic preview: `94231f8ce0f1b78c00504e5621e0de2551d1dc10749dadb873027eda1409631c`.
Unchanged guard build: `260e05c0ae699d1ad72c7a020fc0d7ac361ab31dc1541d903820aa51228af502`.
ABI commands in runner: `uname -srmo`, tool versions, `file`, `readelf -l | grep interpreter`, `ldd`, `nm -D | grep -E 'poll|send'`, `sha256sum`.

Failure cleanup closed Chromium, destroyed the held client, killed/reaped the owned preview, closed guard pipes and removed/asserted fixture scratch. Namespace exit tears down browser descendants/listeners and private HOME/tmp state. A `/proc/*/cmdline` exact-owned-path-prefix probe asserted no owned survivors; OUT/source/store/binaries/HOME and both live stdout/stderr files were removed. OUT absence rechecked. Raw live errors were never read, searched or archived; no trace, stack, screenshot, cookie, URL or private database dump retained. Only safe labels and build/ABI/source review artifacts remain in ignored cache.

No dependencies/defaults/pins/downloads/host configuration/host browser/account/real profile/mobile/agents/staging/commits/push/goals. Tracked changes are this evidence, blocker link and checklist annotation only. **The coordinator verification is of the retained evidence and cleanup boundary, not a second Chromium run.**
