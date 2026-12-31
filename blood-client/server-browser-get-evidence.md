# Actual Chromium session/activity GETs during one guarded verified file

Started clean at `9c7a55cc49b4bd4bce9c675ce4b1e60c2fce2486`. `git merge --ff-only origin/blood-rewrite` returned already up to date against the locally recorded ref; no fetch/remote-freshness claim. **t41 independently checked both tracked fixture snapshots and reran the exact runner with only its archive directory changed to fresh owned scratch. Fixed labels matched, including both completed browser GETs before release, exact file/EOF, shutdown and cleanup; captured runner stderr was empty. Fresh rebuilt preview/guard digests were `a6e97e6e77ddad99db5503ae2525257a44c1d67944e3b7cd28f68b023164f0b8` and `3bd771a43d8241cdd0e10dc921d9797d0552273409891d736ab17a60e19c9730`, with the same observed ABI. Byte-identical builds are not claimed.** No agents contacted/launched, goals, staging, commit or push.

## Bounded test-only change

Read [frontend JSON evidence](server-egress-frontend-json-evidence.md), the existing guarded/observer Chromium main-document fixture, its ordinary owner login, the large-read callers, controlled readiness guard and current `packages/admin-ui/src/api.ts`. Only the two TypeScript fixtures and documentation change. No production source, dependencies, pins, defaults, host profiles/configuration, mobile or release changes.

`NS_TEST_FRONTEND_GET=true` together with existing `NS_TEST_INDEX_CHROMIUM` and `NS_TEST_EGRESS_GUARD` selects the new opt-in. Other values and observer/read-hold/CLI combinations are rejected before disposable state creation. Existing normal, browser-disabled, raw guarded, main-document Chromium and observer modes remain available, with their old paths retained. They were not separately rerun in this bounded slice; the selected mode does run the existing enabled raw health/capabilities/head/session/activity/index/Host-Origin regressions.

- The baseline fixture provisions only private disposable state using its existing bootstrap/enrollment workflow and uploads its ordinary 9,437,292-byte verified object. This setup is not a browser bootstrap claim.
- The guarded preview uses its normal `--web-ui` configuration. **Normal real owner password POST login completes before any file hold.** The test verifies the actual Set-Cookie attributes and installs that returned cookie, not a synthetic session, into its own nonpersistent Chromium context with HttpOnly, SameSite=Strict and Path=/admin. `document.cookie` is empty. No credentials are supplied in argv/env.
- Cached pinned Playwright/Chromium launch in the isolated runtime. Before navigation, **page-only URL routing aborts every resource except the exact same-origin `/admin` document and the two exact target API URLs**. Neither target GET is routed/intercepted/mocked. Service workers are blocked in this fresh context. Real embedded document bytes and completion/load readiness are checked while idle. JS/CSS/favicon and other page resources cannot reach the listener and consume either of its two receive slots; embedded frontend scripts do not execute. No network-idle timer/sleep or human/host browser is used. This is deliberately not full UI execution.
- Browser evaluation executes the **current imported frontend `request` and `ApiError` functions**, serialized by the pinned Bun, rather than a copied fetch implementation. Default bodyless same-origin GET behavior supplies `Content-Type: application/json` and `X-Nanosync-CSRF: login` for session; activity receives the real login CSRF. The cookie is ambient, never a JS Cookie header. These exact request headers, no body, GET method, fetch resource/main-frame identity, no redirect and absence of Authorization are checked without printing values.
- Idle browser requests complete first. Then the unchanged guard positively reports its real verified-file-header send and withholds all further file sends/readiness until explicit pipe release. Both `poll` and fortified `__poll_chk` are covered. This is **controlled readiness**, not natural kernel backpressure.
- After that positive marker, the **same page/context/browser** repeats session then activity, sequentially. Full browser response bodies must equal the strict raw pre-hold baselines: exact protocol version, **authenticated true and the real CSRF** for session; exact `{"protocolVersion":1,"activity":[]}` for activity. No populated activity claim. `response.finished()` must succeed, the helper must consume/parse the whole body, and complete response bytes must match. Entire normalized header sets must exactly equal the raw baselines: 200, JSON UTF-8, exact Content-Length, close, no-store, nosniff, referrer/permissions policy and the entire CSP, no extra headers. Header ordering/casing is not a browser wire-byte claim; raw checks separately retain exact wire/EOF equality.
- Both target fetches finish while file EOF is still absent, before Chromium closes and before the explicit release. Release then requires exact original **9,437,292 bytes**, no extra bytes and socket EOF. The normal capabilities barrier, SIGTERM exit 0/reaping, URL-only preview stdout/empty diagnostics, listener refusal, lease release and fixture scratch removal all pass.

No CDP tracing, screenshots, videos, HAR, persistent profiles, response values or runtime credentials are retained/exposed. In-memory comparison failures use fixed messages; the outer fixture suppresses exception payloads. Only fixed phase labels escape disposable runtime logs. No devices/vaults, dashboard bootstrap, proxy, load/availability, natural-backpressure API, host/mobile/release or parity-gate claim.

## Verification and order

Fresh pinned preview build, all four existing C fixtures in native **and ASan** with warnings-as-errors, strict TypeScript and generated-assets compatibility pass. Production/asset/dependency/pin source remains identical to HEAD. No Blood source changed; no new Blood test/check/lint or CLI build/full regression claim.

The first wrapper built successfully and passed isolation, then stopped at static TypeScript inference of a Playwright response tuple, **before any Chromium runtime**. Explicit response/tuple types corrected it. One subsequent bounded actual Chromium GET run passed; no runtime retry-to-pass. No repeated build-sandbox attempt: both builds used the standard cached offline host dev shell, with runtime gates isolated separately.

Selected fixed labels, in order (both GET pairs are actual browser requests):

```text
AFTER_CHROMIUM_LAUNCH
AFTER_IDLE_BROWSER_CONTEXT
AFTER_BROWSER_SESSION_GET
AFTER_BROWSER_ACTIVITY_GET
AFTER_GUARD_PREARMED_FILE_START
BEFORE_POSITIVE_GUARD
AFTER_POSITIVE_GUARD
AFTER_HELD_OLD_RAW_REGRESSIONS
AFTER_BROWSER_SESSION_GET
AFTER_BROWSER_ACTIVITY_GET
BROWSER_SESSION_TRUE_EMPTY_ACTIVITY_COMPLETE_BEFORE_RELEASE
AFTER_CHROMIUM_CLOSE
BEFORE_FILE_RELEASE
AFTER_FILE_RELEASE
AFTER_RELEASED_FILE_EXACT_EOF
AFTER_NORMAL_SHUTDOWN
owned scratch removed; fixture runtimes stopped/reaped
LIVE_EXIT_0
LIVE_STDERR_EMPTY
BOUNDED_BROWSER_GET_PASS
CLEANUP_NO_OWNED_PROCESSES
CLEANUP_OWNED_OUT_REMOVED
```

## Exact commands, ABI and cleanup

Repository-root commands, using the inactive ignored archive `.cache/server-browser-get-9c7a55c/`:

```sh
bash -n .cache/server-browser-get-9c7a55c/run.sh
bash .cache/server-browser-get-9c7a55c/run.sh > .cache/server-browser-get-9c7a55c/run-safe.log 2>&1
```

Runner SHA-256: `7c9a2df58b22af76225ba4da515585db0e2e43383ed8e35064bac52a4cbfe5d4`. It asserts exact HEAD and unchanged production/dependency paths, copies `blood-client` to owned mode-0700 `OUT/source`, uses a disposable `--db "$OUT/store"`, and builds in that copy with `nix develop --offline path:. --command bash`. No CPU/target overrides/downloads. Exact cached tools:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
CHROMIUM=/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium
# In OUT/source, for each server-{read,parse,ingress,queued}-test.c, native and ASan:
clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs \
 -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$OUT/$fixture-$variant"
# flags empty, or: -fsanitize=address -fno-omit-frame-pointer
clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-queued-health.c -ldl -o "$OUT/server-queued-health.so"
blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview"
```

Exact runtime wrapper and principal invocations (native/ASan also use `sandbox`):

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
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" \
 NS_TEST_FRONTEND_GET=true NS_TEST_INDEX_CHROMIUM="$CHROMIUM" \
 "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/admin-assets.ts --check
```

The runner redirects raw runtime stdout/stderr to owned OUT, forwards only anchored fixed labels, checks empty stderr and removes those logs. Its kernel preflight verifies net/PID namespace identities differ from parent, `/proc/net/dev` has only `lo`, private `/sys` is empty, `/tmp` actually has a tmpfs mount, and actual bidirectional private loopback traffic works. Real home is hidden; host/checkout are read-only; only owned OUT is host-writable. Outer timeouts are hang guards, not latency/pass criteria. No sleeps/clock changes.

Linux `7.0.0-48-generic` x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8 `x86_64-unknown-linux-gnu`, Bun 1.4.2, Playwright 1.65.1, Chromium 159.0.8154.107, bubblewrap 0.11.1. Preview is stripped dynamic ELF64 PIE with GNU/Linux 3.10.0 ABI note and unchanged interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. Imports remain `poll@GLIBC_2.2.5`, `__poll_chk@GLIBC_2.16`, `send@GLIBC_2.2.5`; the unchanged guard defines those three interceptors. No production/FFI/ABI change. SHA-256:

- Preview: `97563cfee87839870a02aa269b65d2f015bca237f2dfff8faa4a54a79cd1df86`
- Guard: `f39681ee48a0948169a324c7e21ae5f02f4b2872aca2ab6b9312a5f0b387b999`

Final OUT `/tmp/ns-browser-get.pob3sr` and first static-failure OUT `/tmp/ns-browser-get.1VEEw5` were removed. Fixture finally paths close Chromium, destroy sockets/pipes, kill/reap only owned unfinished children and remove private state; normal paths verify listener refusal and lease release. Kernel PID namespace teardown additionally contains Chromium descendants. Wrapper EXIT probes `/proc/*/cmdline` for exact owned-path-prefix survivors before removing only owned OUT and asserting absence. Only inactive runner/source snapshots, compiler-only build log, ABI metadata, fixed safe transcripts and hygiene output remain in the archive, not binaries/stores/HOME/databases/runtime payloads.

Hygiene on the two TS fixtures reports layout flags in assertion-heavy fixture code and a new long stage label, plus retained existing layout/duplicate flags; no behavior-changing refactor for the model's layout preferences. Installed hygiene 0.5.0 advertises 0.8.0; no update/install. Existing frontend-header and main-document evidence remains historical and narrower than this real-fetch result. No checklist gate closes.
