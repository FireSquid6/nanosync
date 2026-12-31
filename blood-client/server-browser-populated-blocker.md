# Populated browser GET attempt from 8c17ca5 — stopped, not verified

Started clean at `8c17ca51849d89f8e45fcafbcd847b65e212e57a`, equal to locally recorded `origin/blood-rewrite`. `git merge --ff-only origin/blood-rewrite` returned already up to date. No fetch or remote-freshness claim. No agents, goals, staging, commit, push or candidate integration. Independent t41 verification is **not performed or claimed here**.

## Scope and first blocker

Read the historical browser-GET and activity evidence, both guarded TS fixtures, unchanged readiness guard, normal browser rename/session/activity handlers, vault rename/audit implementation, frontend request helper and existing admin fixture. Historical evidence remains unchanged.

Only test fixtures change: existing `NS_TEST_FRONTEND_GET=true` retains its empty assertions; opt-in `populated` attempts one normal frontend-helper POST rename after ordinary owner password login and before the held file. It uses the actual HttpOnly ambient cookie, browser Origin and real CSRF, not manual SQL or a destructive operation. The proposed comparator starts from exact empty public activity, then requires exactly one complete `vault.renamed` public projection with the same fixture UUID, browser origin, null actor and server-selected positive safe-integer sequence/time. It freezes the whole serialized result for idle/held comparison. GET checks additionally compare the helper's entire returned parsed result, not only Playwright response bytes. This is an **unverified test candidate**, not populated evidence.

The single runner invocation passed fresh build, strict TS, namespace preflight, all four native/ASan C fixtures and the unchanged empty-mode baseline. The populated attempt then emitted:

```text
MODE_populated
AFTER_PREVIEW_READY
BEFORE_CHROMIUM_LAUNCH
AFTER_CHROMIUM_LAUNCH
BEFORE_IDLE_BROWSER_CONTEXT
AFTER_IDLE_BROWSER_CONTEXT
BEFORE_BROWSER_OWNER_RENAME
FAIL_BROWSER_OWNER_RENAME
CLEANUP_CHROMIUM_CLOSED
owned scratch removed; fixture runtimes stopped/reaped
LIVE_EXIT_1
LIVE_STDERR_NONEMPTY
FAIL_LIVE_BROWSER_GET_populated
CLEANUP_NO_OWNED_PROCESSES
CLEANUP_OWNED_OUT_REMOVED
```

Stopped at that first runtime blocker. No retry, repair-to-pass or further integration. The phase covers the POST and its response/public comparator checks; payload-suppressed diagnostics do **not** establish which assertion failed or whether the rename committed. No successful populated row, populated idle GET, held-file barrier, file drain or normal shutdown is claimed for this attempt. There was one POST call site/invocation, no second mutation attempt. Failed children were forcibly stopped/reaped in cleanup, not claimed as normal shutdown. No raw error, credential, cookie, CSRF, response value or database retained. This intentionally limits diagnosis.

The baseline `true` run in the same invocation did complete both actual Chromium helper GET pairs with ambient cookie, strict complete results/headers/no-store, raw EOF baselines, positive controlled readiness barrier, exact file/EOF, normal shutdown and ownership cleanup. Its fixed label remains `BROWSER_SESSION_TRUE_EMPTY_ACTIVITY_COMPLETE_BEFORE_RELEASE`. This does not relabel or expand historical results.

## Exact reproduction and isolation

Repository-root commands actually run:

```sh
bash -n .cache/server-browser-populated-8c17ca5/run.sh
bash .cache/server-browser-populated-8c17ca5/run.sh > .cache/server-browser-populated-8c17ca5/run-safe.log 2>&1
```

Runner SHA-256: `d9e56a2e883212808578da975b6776dc1d829f64f679fc12576c6df053914607`.

The inactive ignored archive contains the exact runner, fixture snapshots, compiler-only build log, ABI metadata and fixed safe phase transcripts. The runner is the prior browser-GET runner with exact HEAD/archive/owned-prefix changes and sequential `true` then `populated` mode selection; it stops immediately on failure. Its later assets/hygiene/final gates were **not reached**. No new Blood source/check/lint/CLI/full-suite claim.

Cached pinned paths, no downloads or external requests:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
CHROMIUM=/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium
# In owned OUT/source, copied from blood-client:
nix develop --offline path:. --command bash # runner supplies the exact build script
# Each server-{read,parse,ingress,queued}-test.c, native and ASan:
clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs \
 -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$OUT/$fixture-$variant"
# flags empty, or -fsanitize=address -fno-omit-frame-pointer
clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-queued-health.c -ldl -o "$OUT/server-queued-health.so"
blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview"
```

Runtime wrapper and checked invocations:

```sh
sandbox() {
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$ROOT" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
sandbox "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext \
 --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun \
 --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable blood-client/interop/server-queued-health.ts \
 blood-client/interop/server-large-read.ts
# Once each, stopping on first failure; native/ASan also use sandbox:
for mode in true populated; do
 sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" \
  NS_TEST_FRONTEND_GET="$mode" NS_TEST_INDEX_CHROMIUM="$CHROMIUM" \
  "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
done
```

The runner redirects runtime output into private OUT and exports only anchored fixed labels. Kernel preflight actually verified distinct net/PID namespaces, only loopback, private empty sysfs, actual tmpfs `/tmp`, and bidirectional isolated loopback traffic. Home is hidden, host/checkout read-only, only owned OUT host-writable. Chromium uses fresh nonpersistent context, blocked service workers, exact same-origin document/API allowlist with all other resources aborted; no full frontend assets or UI execution. Headless kernel-isolated Chromium follows the explicitly requested existing workflow, not a human profile or desktop launch. Timeouts are hang guards, not pass/latency criteria; no sleeps.

Linux `7.0.0-48-generic` x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`); Clang 21.1.8 `x86_64-unknown-linux-gnu`; Bun 1.4.2; Playwright 1.65.1; Chromium 159.0.8154.107; bubblewrap 0.11.1. Preview: stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. Imports unchanged: `poll@GLIBC_2.2.5`, `__poll_chk@GLIBC_2.16`, `send@GLIBC_2.2.5`; guard defines those interceptors. No product/FFI/ABI source change. Digests:

- Preview: `d6e1ed65dafdef178235c98a4e3a4deac51c7a694362dc42c945236745b3471b`
- Guard: `5159d6c669024605535cc55f764767904d6287673f0dd771a7693d563919167b`

Owned `/tmp/ns-browser-populated.3WOSv8` (build copy/store/binaries/private home/runtime logs) was removed and separately confirmed absent. Fixture finally paths closed Chromium/sockets/pipes, stopped/reaped owned children and removed state; wrapper found no exact owned-prefix surviving process. Namespace teardown contains browser descendants. Source diff check passed, index remains empty. No product/dependency/default/pin/host/profile/mobile/release changes. No full UI/page/assets/dashboard, natural-backpressure, availability/support or parity-gate claim. Independent verification remains for t41; this failed candidate must not be treated as integrated or verified.

## Verified one real owner-approval activity row

The coordinator checked the archived source/runner digests and absence of its runtime. Source review found a fixture mismatch: legacy bootstrap inserts a singleton without a name, but `rename_vault` updates only `name IS NOT NULL` rows. The suppressed failure did not independently establish the original POST status or whether it reached that rule. No rename contract or production code changed.

The corrected populated case uses the normal password-session and enrollment helpers for a synthetic device, requiring `pending`. After ordinary owner login, Chromium makes exactly one same-origin POST to `devices/<fixture ID>/approve` via the existing frontend helper, ambient HttpOnly cookie and real CSRF. The expected approval response was observed. There are no manual audit writes or subsequent browser mutations. The fixture requires exactly one complete `enrollment.approved` public event for that target device, browser origin, null actor, and server-selected positive safe-integer sequence/time. It compares the full response against this validated baseline, not just the row count.

Both final modes passed: the unchanged empty-activity case, and the populated case with actual Chromium session/activity frontend GETs and exact headers, no-store and full body before and during the positive verified-file controlled hold. Both browser responses completed before release; the held 9,437,292-byte file then transferred exactly through EOF. Normal shutdown, lease/listener/process cleanup and scratch removal passed. Unrelated document resources were aborted by the existing test isolation; the approval and the two GET endpoints were not intercepted. No dashboard/bootstrap or natural-backpressure claim.

Reused the archived `run.sh` above at `8c17ca5`, with only its `ARCHIVE` path redirected to fresh owned scratch. The first corrected pass and final pass both succeeded; the final fixture leaves the helper's parsed session result inside the browser evaluation instead of returning a duplicate through the evaluation bridge, while retaining the strict body comparison. Both modes passed strict TS, fresh offline preview, native/ASan fixtures, private kernel net/PID/tmp, asset validation and empty live stderr. Both owned workspaces and temporary wrappers were removed. No dependencies, defaults or product files changed.

Integrated fixture SHA-256: `server-queued-health.ts` `dd55faa75eca1508bf540c0a3def5157d74bddaabbf6bab0a041c18bcdf99d52`; `server-large-read.ts` `1307f50cc4947e8f057b31672aedde8e0c62b2cfe2a87c0be85d2ee945d47cb3`. Final build used the same x86-64 ELF64 PIE/loader ABI described above; preview `89611642f09f5a80cdb4c9c8da3966ebe66edbebb29f650cccb5f90312c1cb8c`, guard `15473714a4d70babea373bc777dd0c10ec133bf13b6ddc163c8b9b554a77a491`. Final source snapshots, fixed safe transcript and ABI metadata are in the ignored archive under `approval-integrated-*`. One-row controlled evidence only; no load, installed-release or parity gate closure.
