# One Chromium main document during actual socket backpressure

Started clean at `044a06c56bddfe05c78570c2c7b45bbe9281bc86`. `git merge --ff-only origin/blood-rewrite` returned already up to date. No fetch/remote-freshness claim. One bounded observer-browser runtime invocation passed on a fresh pinned preview. **t41 independently rebuilt and reran the tracked fixture and confirmed the ordered kernel, index-header, exact document, file EOF and cleanup markers.** No parity gate closes.

## Scope and passed ordering

Read the existing passive observer, paused Python reader, large-read caller, controlled/browser fixture, current native navigation admission, preview documentation and prior controlled/browser/backpressure evidence. Changes reach only three test files plus this evidence, the preview README and checklist. No production source, dependencies, pins, defaults, authentication/authority rules or new allowlists.

`NS_TEST_EGRESS_OBSERVER` together with existing `NS_TEST_INDEX_CHROMIUM` selects the narrow test-only browser mode. The preview gets `--web-ui`; capabilities are compared against the **full** existing expected JSON, with only the already-supported optional `webAdministration: { enabled: true }` expectation. Observer mode supplies no session password/head expectation, performs no login/session/activity checks and makes no authenticated-browser assumption. Existing controlled cases retain their login/raw index/head/session/activity checks. Neither the controlled guard nor Python reader changed.

Passed, in order:

1. Cached pinned Chromium launches headlessly against the actual private Blood preview. An ordinary exact `/admin` navigation in a fresh idle context commits at 200 and completes the exact embedded 468-byte main document, with navigation/document/main-frame identity, no-store, Content-Length 468, connection-close and response-finished checks. The idle context closes; a fresh held-navigation context is created. No interception, synthetic request headers or asset blocking.
2. Existing normal 9,437,292-byte file download starts. The Python reader performs ordinary socket reads through a positive body prefix, then does **no further socket recv** until explicit `R\n` on stdin. TypeScript verifies normal 200/length/range/checksum headers and every prefix byte, pauses the pipe input and arms observation via child fd 4.
3. Existing `B` is emitted only after the real four-entry owner `poll`/`__poll_chk` returns with the identified file socket requesting POLLOUT but **zero revents**, following positive header/body sends and arming. This is actual kernel nonwritability, not a masked readiness result or forced EAGAIN.
4. Unchanged ordinary health 200/exact JSON and capabilities 200/full exact JSON (including the unchanged **8 MiB** advertisement), Content-Type/no-store/close/exact body length complete while the reader remains paused. Both original `P` markers are retained.
5. Chromium navigates normally to exact `/admin`. The observer emits exactly one additional `I` marker after a real successful **complete index-header send**: 200 Response, text/html charset, Content-Length 468 and header terminator. At that observation, the same identified file socket is still present requesting POLLOUT in the latest real four-entry owner poll, its original header has completed, and `body_sent < body_length`. This complements, rather than replaces, browser/client completion checks. It does not claim zero revents at the instant of the index send, nor continuous nonwritability.
6. The Chromium top-level navigation commits at 200 and completes the exact 468-byte embedded document, with the same navigation/document/main-frame, response-finished, no-store, close and length checks. TypeScript requires `I`, exactly two preceding `P` events, the reader still paused, unchanged received-byte count and no file EOF. Browser closes before the reader is released.
7. Only then does TypeScript send `R\n` and resume the pipe. The original exact full-file comparison, no-extra-body-bytes/EOF and Python exit 0/reaping pass. A normal capabilities barrier precedes SIGTERM; Blood exits 0/reaped with exact normal stdout and empty diagnostics. Listener probe is ECONNREFUSED; ownership lease is absent. Fixture scratch and owned build/store/HOME/logs are removed, with no owned process survivors.

The C observer still calls real `send`, `poll` and fortified `__poll_chk` with **unchanged arguments** and returns their real result/errno. It changes no timeout, capacity, revents, send flags, buffers, socket flags/data or readiness. The existing separate zero-time control-pipe poll remains outside the runtime poll array. The new header marker is observational only, carries no header values and cannot release the reader or file. A partial header send does not earn the marker.

No sleeps, elapsed-time/latency assertions or retries to pass. This observer-browser mode disables Playwright operation/launch/navigation timeouts, using only the finite **outer 90-second guard, TERM then KILL after 10 seconds** for hangs. Existing production absolute receive/write deadlines and controlled-mode browser timeout behavior remain unchanged.

## Safe passed transcript (selected fixed labels)

```text
BUILD_PASS
ISOLATED_KERNEL_NET_PID_TMP_SYS_PASS
TYPESCRIPT_PASS
QUEUED_NATIVE_PASS
QUEUED_ASAN_PASS
AFTER_IDLE_ADMIN_BODY
observer client received normal header/body prefix; reader paused; observer armed
AFTER_POSITIVE_KERNEL_POLL
observer reported real file-socket nonwritable poll
AFTER_HELD_HEALTH_CAPABILITIES
BEFORE_HELD_ADMIN_COMMIT
HELD_MAIN_REQUEST_OBSERVED
OBSERVER_INDEX_HEADER_PENDING_FILE
HELD_ADMIN_STATUS_200
AFTER_HELD_ADMIN_COMMIT
BEFORE_HELD_ADMIN_BODY
OBSERVER_EXACT_MAIN_DOCUMENT_COMPLETE_BEFORE_READER_RESUME
AFTER_HELD_ADMIN_BODY
AFTER_CHROMIUM_CLOSE
BEFORE_FILE_RELEASE
health and exact capabilities 200 (8 MiB limit) complete while reader paused/pending; reader resumed
resumed reader reached EOF; owned Python reader reaped
AFTER_RELEASED_FILE_EXACT_EOF
AFTER_NORMAL_SHUTDOWN
observer ownership lease released
owned scratch removed; fixture runtimes stopped/reaped
LIVE_EXIT_0
LIVE_STDERR_EMPTY
ASSETS_PASS
HYGIENE_RECORDED
BOUNDED_OBSERVER_BROWSER_PASS
CLEANUP_NO_OWNED_PROCESSES
CLEANUP_OWNED_OUT_REMOVED
```

## Exact reproduction and ABI

Inactive ignored archive `.cache/server-observer-browser-044a06c/` contains the exact runner, three tested fixture snapshots, compiler-only build log, ABI metadata, fixed phase transcript, hygiene JSON and checked `SHA256SUMS`. Runner SHA-256: `32ffa715f1e528972c24de499ee110b18e8bd9cb741214fd950b35ab7c1f8295`.

From repository root, the executed commands were:

```sh
bash -n .cache/server-observer-browser-044a06c/run.sh && \
 bash .cache/server-observer-browser-044a06c/run.sh \
 > .cache/server-observer-browser-044a06c/run-safe.log 2>&1
(cd .cache/server-observer-browser-044a06c && sha256sum -c SHA256SUMS)
```

The runner asserts exact HEAD and unchanged production/package/lock sources, copies `blood-client` to fresh mode-0700 `OUT=$(mktemp -d /tmp/ns-observer-browser.XXXXXX)`, and uses these cached tools (no downloads):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
CHROMIUM=/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium
```

Inside `OUT/source`, `nix develop --offline path:. --command bash` compiles `interop/server-queued-test.c` twice, with `clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument`, adding `-fsanitize=address -fno-omit-frame-pointer` for ASan, linking `-lcrypto -lllhttp`. It compiles the observer with `clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-egress-observer.c -ldl -o "$OUT/server-egress-observer.so"`, then `blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview"`. No CPU/target override.

Exact runtime wrapper and browser invocation (ROOT is repository root; OUT is owned scratch):

```sh
sandbox() {
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$ROOT" /usr/bin/timeout --signal=TERM --kill-after=10s 90s "$@"
}
sandbox /usr/bin/env NS_TEST_EGRESS_OBSERVER="$OUT/server-egress-observer.so" \
 NS_TEST_EGRESS_PYTHON="$PYTHON" NS_TEST_INDEX_CHROMIUM="$CHROMIUM" \
 "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
```

Preflight positively compares kernel network/PID namespace identities with the parent, asserts only `lo` in `/proc/net/dev`, empty private `/sys`, and a real bidirectional loopback exchange. Host/checkout are read-only, home is hidden, tmp/proc/dev/sys are private, only owned OUT is host-writable. Browser profile is disposable; no host display/profile or public networking. Credentials remain in fixture memory/private scratch/ordinary HTTP and Python stdin, never argv/env/logs. No raw browser output, cookies, response values or private state retained: only fixed labels escape the live stdout filter; raw stdout/stderr are discarded before OUT removal. Captured live-run stderr was empty.

Other passed gates: existing queued native and ASan fixtures, strict TypeScript on the two touched TS files (`--noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable`), unchanged `admin-assets.ts --check`, `git diff --check`, and unchanged production/package/lock guards. Scoped hygiene recorded no C findings; TS layout/density/duplication warnings concern retained fixture structure, not a reason to refactor the reused browser body. No hygiene-driven source changes.

Toolchain: Linux `7.0.0-48-generic` x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`); Clang **21.1.8**, `x86_64-unknown-linux-gnu`; Bun **1.4.2**; Python **3.14.7** pinned environment; Playwright **1.65.1**; Chromium **159.0.8154.107**; bubblewrap **0.11.1**. Preview is stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing dependencies: llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, glibc 2.44-25 and zlib 1.3.2 (with libc/libdl/libpthread/libm). Imports remain `send@GLIBC_2.2.5`, `poll@GLIBC_2.2.5`, `__poll_chk@GLIBC_2.16`; observer defines only `send`, `poll`, `__poll_chk`. No ABI or portable support-floor change is proposed.

SHA-256:

- Fresh preview: `f102f3d0c18582be60c798c5e4d18b21bd8049b029fe3628cb02ea7ac65418e6`.
- Tested observer: `81b8fa6d8bd2cd5c26fc1c5664b876111d41e98d38014d97a962c3166cb4bf77`.

EXIT cleanup probes `/proc/*/cmdline` for exact owned-path-prefix survivors, removes only owned OUT, and asserts absence. The executed OUT `/tmp/ns-observer-browser.QD0vcK` was independently rechecked absent after runner exit. No live binaries, Blood store, credentials, database, HOME, profiles or screenshots remain in the archive.

## Limits

One exact initial **main document**, not full page load, scripts/styles/assets, dashboard bootstrap, authenticated frontend, other browsers, general concurrency/load/availability, host/mobile or release verification. The positive nonwritable event precedes navigation; the index-header marker separately establishes the same file still queued with unsent bytes, not continuous nonwritability. Existing controlled/browser-disabled/ordinary observer modes are preserved in code but were not separately rerun in this bounded invocation. No broad Blood test/check/lint, CLI, ingress or other runtime regression rerun; their earlier evidence is not relabelled. No dependencies, pins, defaults, downloads, host configuration, release/mobile, agents, staging, commit, push or goals. Coordinator reruns used the same verified runner with only its archive path redirected to fresh owned scratch, after comparing the three tracked fixture files byte-for-byte to the archived snapshots. The first run completed the behavior/cleanup labels, but the outer verifier incorrectly required byte-identical binaries from the fresh scratch build. The corrected verification rebuilt and reran the tracked fixture and required exact ordered phase markers, unchanged x86-64 ELF64 PIE/loader ABI and reported both observed digests rather than requiring artifact identity. Preview digest `b9c0c5f97187b3f33536320b82874b71d13aa87aa1d6616ae75b888bb9a85605`; observer digest `da91ff819224c0c1d94fd3bd932d08513aea59c403f6341062c459afe87973f8`. No reason is attributed to digest differences. Native/ASan, TS, assets, live stderr empty and both owned scratch/artifact directories absent were confirmed. No fixture or runtime code changed between the coordinator runs.
