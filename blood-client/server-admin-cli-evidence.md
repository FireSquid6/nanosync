# Copied-CLI full administration attempt at `aa8e5c2` — blocked

Started clean at `aa8e5c2`. **One attempt only; stopped at the first blocker. Experimental test-only launcher reverted; only this evidence and its checklist link remain.** No production/default, dependency/pin, agent, goal, mobile, commit or push changes. t41 integrates; no independent verification claim.

Read [preview administration verification](server-admin-verification-evidence.md), `interop/server-admin.ts`, normal CLI large-read launcher/evidence, and pinned Chromium runners (`server-queued-health.ts`). Used the existing full bundled-assets admin fixture, not the asset-aborting/index-only runner. No browser arguments, mocked assets or live preview/admin fallback were added. The fixture's existing lost-response POST replay seam was retained.

## Result and fixed stop phase

- Fresh pinned offline preview **and** CLI builds, once each: pass. One focused strict TypeScript check of the experimental fixture: pass.
- Chromium launched using the same explicit Nix executable as prior preview evidence.
- First copied normal CLI run, browser administration disabled: completed existing disabled-route assertions, bootstrap/password login/first enrollment, head read, authenticated maintenance/refusal checks, then SIGTERM **exit 0**, exact JSON streams, listener **ECONNREFUSED**, and absent `.sync-owner`.
- Existing offline preview `--disposable-owner` diagnostics then passed, including baseline aggregate comparison.
- **Second normal CLI launch with `--web-ui` exited before the exact readiness diagnostic.** Stop phase: `BUNDLED_BROWSER_ADMIN`, transient launcher source line 66 (the child-exited-before-readiness branch). No root-cause or exit-code inference: raw child streams were discarded. No retry, alternative port, readiness relaxation, production fix or browser fallback.
- Consequently **real browser owner login, bundled asset comparison, creation/replay, approval/denial/revocation, activity, subsequent restarts, jobs and 9 MiB maintenance did not run**. This is not a full installed-CLI suite pass. No successful enabled-mode readiness or streams claim.

Only these runtime labels escaped the memory-capturing wrapper:

```text
COPIED_CLI_EXACT_STOPS_1
SERVER_ADMIN_BLOCKED_BUNDLED_BROWSER_ADMIN
SERVER_ADMIN_SOURCE_LINE_66
FIXTURE_BLOCKED
```

Build/check labels were `PREVIEW_BUILD_PASS`, `CLI_BUILD_PASS`, `STRICT_TS_PASS`. Runtime namespace command exited **1**, not timeout. The fixture caught the failure and awaited the failed start's kill/reap path; its finally path closes Chromium and removes/asserts scratch absence. Individual finally steps were not separately labelled, so their completion is not independently evidenced. Kernel namespace teardown removed remaining private PIDs/listeners/tmp regardless. Owned build/store/log root `/tmp/ns-cli-admin.r1bYsO` and its pointer were subsequently removed with absence checks. No screenshot, profile, database, credential, raw child stream or browser trace was retained.

## Attempted launcher contract (not retained)

Experimental ABI: `bun interop/server-admin.ts PREVIEW [--cli-server-run CLI]`. The no-option preview dispatcher remained unchanged. The opt-in copied the fresh CLI ELF to `copied prefix with spaces/bin/nanosync`, chmod 0700, and used only that bin as PATH, `NANOSYNC_LEGACY_CLI=/absent/legacy-nanosync`, disposable HOME/all five XDG paths and cwd `outside checkout`, all beneath namespace-private scratch. No Bun executable was available to the CLI through PATH; imported baseline helpers were test oracles, never a live server fallback. This was a **copied prefix, not an installer/portable/service certification**.

Every live launch used this argv (second launch appends `--web-ui`):

```text
COPIED_CLI server run --server-dir ROOT --host 127.0.0.1 --port 7340 --non-interactive --json [--web-ui]
```

Ready stderr required `Server listening at http://127.0.0.1:7340/\n`; a completed 200 capabilities/body barrier preceded any signal. Successful disabled-mode stop stdout was exactly `{"ok":true,"code":"OK","data":{"stopped":true}}\n`, stderr exactly the ready line, no progress/extra output. Stop additionally checked refusal of a new connection and ownership release. The later, unreached missing/corrupt maintenance phase would allow only repeated exact aggregate warnings, as in the existing large-read contract; it was not exercised.

**Preview-only:** `--disposable-init ROOT` created disposable uninitialized layout/proof for the unchanged bootstrap workflow; `--disposable-owner ROOT` performed offline local maintenance and live-ownership refusal checks. Neither served the live runtime. At final HEAD, the opt-in experiment is absent and `server-admin.ts` remains the original **preview-only** fixture; its historical full browser pass is not relabelled as CLI evidence.

## Commands and isolation

Repository root, existing cached tools only, no target/CPU override. Actual build/check commands:

```sh
OUT=$(mktemp -d /tmp/ns-cli-admin.XXXXXX)
chmod 700 "$OUT"
printf '%s\n' "$OUT" > /tmp/ns-cli-admin-current
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") >"$OUT/preview-build.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") >"$OUT/cli-build.log" 2>&1
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-admin.ts >"$OUT/ts.log" 2>&1
```

Exact runtime command below refers to the **transient reverted** fixture; it is an attempt record, not a currently supported invocation. Host/checkout read-only, cleared environment, hidden host home, isolated kernel network/PIDs and private tmpfs, runtime cwd/HOME/XDG outside checkout. Outer timeout is a safety guard, not a correctness deadline. Only private loopback used.

```sh
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --clearenv --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
 --setenv XDG_CONFIG_HOME /tmp/home/config --setenv XDG_STATE_HOME /tmp/home/state \
 --setenv XDG_CACHE_HOME /tmp/home/cache --setenv XDG_DATA_HOME /tmp/home/data --setenv XDG_RUNTIME_DIR /tmp/home/runtime \
 --setenv PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH /nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium \
 --chdir /tmp /usr/bin/timeout --signal=TERM --kill-after=10s 300s \
 "$BUN" -e '
const child=Bun.spawn([process.execPath,process.argv[1],process.argv[2],"--cli-server-run",process.argv[3]],{stdin:"ignore",stdout:"pipe",stderr:"pipe"});
const [code,out,err]=await Promise.all([child.exited,new Response(child.stdout).text(),new Response(child.stderr).text()]);
const labels=[
["server-admin jobs: unchanged local approval/argv/group/timeout runner passed","FIXTURE_JOBS_PASS"],
["server-admin maintenance: baseline-equal reports, read-only GC, missing/corrupt repair, streaming 9MiB integrity and unchanged ledger passed","FIXTURE_MAINTENANCE_9MIB_PASS"],
["server-admin: authenticated maintenance, opt-in byte-exact assets, real browser encrypted receipt/replay, approval/denial/revocation, rename/confirmed deletion/activity, session separation/logout/restart, bounded isolated volatile jobs passed","FIXTURE_COMPLETE_PASS"]];
for(const [text,label] of labels)if(out.split("\n").includes(text))console.log(label);
const stops=out.split("\n").filter(line=>line==="COPIED_CLI_EXACT_STREAMS_STOP_RELEASE_PASS").length;
console.log("COPIED_CLI_EXACT_STOPS_"+stops);
for(const line of err.split("\n"))if(/^SERVER_ADMIN_(BLOCKED_[A-Z_]+|SOURCE_LINE_[0-9]+)$/.test(line))console.log(line);
console.log(code===0?"FIXTURE_EXIT_0":"FIXTURE_BLOCKED");
process.exit(code===0?0:1);
' "$PWD/blood-client/interop/server-admin.ts" "$OUT/server-preview" "$OUT/nanosync" > "$OUT/runtime-safe.log" 2>&1
```

ABI inspection: `uname -srmo`, `getconf GNU_LIBC_VERSION`, absolute pinned `blood --version`, `bun --version`, `chromium --version`, `file`, `readelf -l`, `ldd`, `sha256sum` on both fresh executables. Linux **7.0.0-48-generic x86_64**, host glibc **2.43**; Blood **0.0.23** (`304e45c1`, vintage `ce5d0f30`), Bun **1.4.2**, Chromium **159.0.8154.107**. Both stripped dynamic ELF64 PIE, SYSV, GNU/Linux **3.10.0** note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Common libraries: glibc **2.44-25**, llhttp **9.4.3**, OpenSSL **3.5.8**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2**. CLI also curl **8.22.0** with its existing closure. No ABI/export or supported-platform floor change.

SHA-256:

- Preview: `0cc7d4822e3f49c3a36e912c88f86736fa8d9dac2595bde28a8023c2ed57df1e`
- CLI: `d3e3fd2436956e7d8a07624d0e4b20138574c7b955e9d194d3ac7af162860a00`

Cleanup/final checks:

```sh
git restore -- blood-client/interop/server-admin.ts
git diff --exit-code -- blood-client/interop/server-admin.ts
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-cli-admin-current
test ! -e /tmp/ns-cli-admin-current
git diff --check
git diff --cached --exit-code
```

No broad matrices, native suites, hygiene/refactor pass after the blocker, preview runtime rerun, full enabled browser workflow, sustained operation, TLS/proxy/public deployment/cloud, service, installer or release claims. No checklist gate closes. At this initial stop, fixed-port restart refusal was **observed only**, not diagnosed. The separately authorized focused follow-up below preserves this attempt record.

## Focused TIME_WAIT follow-up

**Proved the same-port restart failure mechanism with the actual native listener and normal copied CLI; no Chromium rerun.** Read all listener callers and ownership/serve ordering. Only production change: `transport.c` sets `SO_REUSEADDR=1` on each new listener socket **before bind**; the existing errno/close/address-fallback path also handles option failure. No `SO_REUSEPORT`, ownership, protocol, bootstrap, ABI signature or readiness change. The coordinator reviewed the change and independently rebuilt and reran only the fixed native test in private net/PID/tmp. The active-listener refusal, exact owned TIME_WAIT tuple and same-port restart labels matched with empty stderr and scratch removed. This does not verify an immediate old-to-new bind while sockets from the old listener remain in TIME_WAIT.

Two focused fixtures are retained:

- `interop/server-restart-test.c` includes actual transport/assets, fixed namespace port **7341**. Tests the production listener, exact completed HTTP response/server-active close, synchronized FIN/EOF on both endpoints, and positively matches the fixture's complete server/client tuple with state **06 (TIME_WAIT)** in namespace-local `/proc/net/tcp`. Active listener still returns **-EADDRINUSE**. Before change, second bind returns **-EADDRINUSE**; after change, same-port restart succeeds. It also checks the actual listener's `SO_REUSEADDR` value, 0 before / 1 after. No sleep, retry or elapsed-time assertion.
- `interop/server-restart.py` runs freshly built CLI copied to a spaced 0700 prefix with CLI-only PATH, absent legacy fallback, private cwd/HOME/all XDG directories outside checkout. Uses **normal `server init --password-file`**, not preview/bootstrap fixtures. First normal `server run` uses **7340**. It confirms a complete 200 capabilities response with exact Content-Length, `Connection: close`, server EOF, disabled administration and the exact fixture-owned server/client TIME_WAIT tuple in `/proc/net/tcp`. Then normal SIGTERM stop checks exact JSON stdout, empty remaining stderr and ownership absence. A separate invocation of the **production native listener**, not a synthetic socket implementation, supplies the bind errno on that same port. The probe first confirms active-listener refusal; a second CLI also confirms live-owner refusal. Before change: post-stop probe returns **-EADDRINUSE**, second ordinary CLI `--web-ui` start returns exit **2 / OPERATION_FAILED**, empty stdout and no leftover owner. After change: post-stop probe binds successfully, second ordinary CLI `--web-ui` reaches exact ready stderr, completes a capabilities **200 / enabled=true**, then stops with exit 0/exact JSON and ownership release. Scratch absence checked in both runs.

The old CLI digest exactly matches the preceding admin attempt. This establishes an independently reproduced kernel bind failure, **not retrospective recovery of the original discarded error stream**. Bootstrap is not implicated in this minimal normal-init reproduction. No failed enabled startup is hidden behind preview/Bun fallback.

Safe results (each runtime exited 0):

| Check | Before | After |
| --- | --- | --- |
| Native active-listener refusal | `ACTIVE_LISTENER_EADDRINUSE_PASS` | same |
| Native owned server tuple | `OWNED_SERVER_TUPLE_TIME_WAIT_PASS` | same |
| Native second bind | `RESTART_ERRNO_EADDRINUSE_PASS` | `SAME_PORT_RESTART_PASS` |
| CLI live owner + native active-listener refusal | `ACTIVE_OWNER_AND_LISTENER_REFUSAL_PASS` | same |
| Complete response/server EOF | `COMPLETED_CAPABILITIES_200_SERVER_EOF_PASS` | same |
| CLI exact owned TIME_WAIT tuple | `CLI_OWNED_SERVER_TUPLE_TIME_WAIT_PASS` | same |
| Post-stop production bind probe | `BIND_ERRNO_EADDRINUSE` | `BIND_OK` |
| Second CLI launch | `CLI_SECOND_SAME_PORT_START_REFUSED_PASS` | `CLI_SECOND_SAME_PORT_ENABLED_READY_PASS` |
| Exact JSON stop + ownership release | 1 pass | 2 passes |
| Scratch cleanup | `CLI_RESTART_SCRATCH_REMOVED_PASS` | same |

Ready stderr: `Server listening at http://127.0.0.1:7340/\n`. Stop stdout: `{"ok":true,"code":"OK","data":{"stopped":true}}\n`. No other stream content allowed on successful normal runs. Python captures/discards raw child output; only safe labels escape. No credentials or raw socket table rows retained.

### Focused commands, ABI and cleanup

Actual OUT `/tmp/ns-restart.66yYjo`; pinned offline tools and fresh private compiler store. Native old and CLI old each ran once before the production edit; native new and CLI new each ran once after it, in **separate fresh kernel network/PID namespaces**. Layout-only test blank lines and unused-import cleanup followed, plus Python syntax check; no semantic test change or broad rerun. An initial standalone link needed the real generated assets linked; generated JS trigraph warnings required `-fno-trigraphs -Wno-trigraphs` for this C11 include-based self-check. Those were build-setup refusals, not runtime retries or asset modifications.

```sh
OUT=$(mktemp -d /tmp/ns-restart.XXXXXX)
chmod 700 "$OUT"
printf '%s\n' "$OUT" > /tmp/ns-restart-current
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
# Before the production edit:
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument interop/server-restart-test.c -lcrypto -lllhttp -o "$OUT/restart-old")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/cli-old")
# After the production edit, same commands with outputs restart-new / cli-new.
# Each native runtime used this prefix, old adding --expect-blocked, new no option:
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --clearenv --setenv PATH /usr/bin:/bin --chdir /tmp \
 /usr/bin/timeout --signal=TERM --kill-after=5s 30s "$OUT/restart-old" --expect-blocked
# Each copied-CLI runtime used this prefix; new substitutes cli-new/restart-new and omits --expect-blocked:
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --clearenv --setenv HOME /tmp/home --setenv PATH /usr/bin:/bin --chdir /tmp \
 /usr/bin/timeout --signal=TERM --kill-after=5s 60s \
 /nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 \
 "$PWD/blood-client/interop/server-restart.py" "$OUT/cli-old" "$OUT/restart-old" --expect-blocked
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/transport.c" "$PWD/interop/server-restart-test.c" "$PWD/interop/server-restart.py" --json)
```

Actual build/static logs and safe runtime labels were redirected to owned OUT. Read-only host/checkout, cleared environment, hidden host home, private tmpfs, kernel network/PID isolation retained. Only owned processes stopped/reaped; namespace exit removed TIME_WAIT state, remaining PIDs and private state. Outer timeouts were guards only. Offline hygiene ran twice; layout blank lines addressed test statement-wall findings. Remaining initializer-alignment warning is idiomatic C; transport warnings concern untouched lines. Installed hygiene **0.5.0** advertises **0.8.0**, no update/install.

ABI inspection commands: `uname -srmo`, pinned `blood --version`, `file` on old/new CLI, `readelf -l` and `ldd` on new CLI, `sha256sum` on both. Linux **7.0.0-48-generic x86_64**, Blood **0.0.23** (`304e45c1`, vintage `ce5d0f30`), Clang **21.1.8**, pinned Python **3.14.7**. Both CLI ELFs remain stripped dynamic x86-64 PIE, GNU/Linux **3.10.0** note, same glibc **2.44-25** interpreter and dependency versions as above. No portability/platform-floor claim.

- Old CLI SHA-256: `d3e3fd2436956e7d8a07624d0e4b20138574c7b955e9d194d3ac7af162860a00`
- New CLI SHA-256: `1c39771f60c9ead9f578dcf49eda629989146f7d481bc1e729320eda30bc8565`

Final checks/cleanup: `git diff --check`, empty-index check, unchanged original `server-admin.ts`, owned OUT/pointer removal with absence checks. No broad/native Blood suites, preview rebuild, Chromium suite, agents/goals, staging, commits or push.

**Next checkpoint: real enabled dashboard using the bundled assets in normal copied-CLI mode.** Only enabled readiness/capabilities are proved here, not browser owner workflows, provisioning/enrollment/activity/restart through the full suite. No TLS/proxy/cloud/deployment/service/release gate closes. Linux loopback restart semantics only; cross-platform and wildcard/mixed-address interactions remain untested.

## Enabled copied-CLI attempt from clean `94c6060` — blocked

One fresh offline preview build, one fresh offline CLI build, focused strict TS checks before runtime and after the preview-only cleanup preservation below, **one** full existing Chromium fixture invocation. No production/assets/dependency changes, agents, goals, mobile, commits or push. t41 integrates. Opt-in test compatibility is retained for inspection, not claimed verified end-to-end.

- [x] Pinned offline preview/CLI builds and strict TS pass.
- [x] Disabled copied CLI: exact readiness, completed capabilities 200/body, bootstrap/enrollment/maintenance assertions and exact SIGTERM stop JSON/stderr, exit 0, listener `ECONNREFUSED`, absent `.sync-owner`.
- [x] Enabled copied CLI: exact readiness plus capabilities `enabled=true`; **every** bundled asset byte/header comparison passes. Real full Chromium workflow runs without asset shortcuts; existing jobs assertions pass.
- [ ] Full fixture: first safe classification **`SERVER_ADMIN_BLOCKED_RESTARTS_CLEANUP_LOCKOUT` / `SERVER_ADMIN_CODE_ERR_ASSERTION`**. Exit 1, not timeout. Stopped without retry, debug rerun, port change, fallback or production fix. The bounded phase covers logout/restart/deletion cleanup/lockout assertions; no exact failing assertion or root cause is inferred from discarded streams. No enabled-mode exact-stop or subsequent-restart success label was emitted.
- [x] Fixture scratch absence positively labelled. Chromium close is awaited by the finally path; private network/PID/tmp namespace exited. No runtime database, cookie, password, secret, screenshot/profile, raw child stream or trace retained. Secondary stderr was captured/discarded, not diagnosed.
- [ ] Full maintenance/9 MiB phase and independent verification remain open. No parity gate closes. No no-option runtime rerun, hygiene or other suites after the blocker. One static-only cleanup-branch correction preserves the exact original no-option finally sequence; strict TS rechecked, no runtime retried.

Exact safe runtime output:

```text
COPIED_CLI_READY_BARRIER_PASS
COPIED_CLI_EXACT_STREAMS_STOP_RELEASE_PASS
COPIED_CLI_READY_BARRIER_PASS
BUNDLED_ASSETS_EXACT_PASS
FIXTURE_JOBS_PASS
SERVER_ADMIN_BLOCKED_RESTARTS_CLEANUP_LOCKOUT
SERVER_ADMIN_CODE_ERR_ASSERTION
SERVER_ADMIN_SCRATCH_REMOVED_PASS
FIXTURE_STDERR_DISCARDED
FIXTURE_BLOCKED
```

### Retained contract and t41 handoff

ABI: `bun interop/server-admin.ts PREVIEW [--cli-server-run CLI]`. No-option preview dispatcher/argv, assertions and original finally sequence remain. Opt-in finally cleanup is nested to remove scratch even if stop assertions fail. After the blocker, the no-option finally branch was explicitly restored without changing the exercised CLI branch; strict TS passed again. No runtime retry or diagnosis. Preview is invoked only for disposable initialization and the existing offline/local oracle, never as a live server in opt-in mode. Normal copied CLI always uses fixed **7340**, including every later requested restart. Its only PATH entry is the spaced copied bin directory; absent legacy fallback, disposable HOME/all five XDG directories and cwd outside checkout. No live Bun/preview fallback. Existing baseline job subprocesses still use explicit Bun as their benign test runner, not as a server.

Live argv: `COPIED_CLI server run --server-dir ROOT --host 127.0.0.1 --port 7340 --non-interactive --json [--web-ui]`. Exact readiness stderr is `Server listening at http://127.0.0.1:7340/\n`; exact stop stdout is `{"ok":true,"code":"OK","data":{"stopped":true}}\n`. Only the existing missing/corrupt maintenance phase permits repeated exact `Integrity failures: missing=1, corrupt=1` warning lines. That phase was not reached. Phase literals and error codes are preclassified, bounded and explicitly whitelisted; arbitrary errors/streams are not printed. Runtime capture accepts only fixed complete output labels.

Owned **0700** `/tmp/ns-cli-admin-next.BNFK0i` remains intentionally for t41: fresh `server-preview`, `nanosync`, compiler store/build logs, strict TS log, `abi.log`, `runtime-safe.log`, safe `namespace.log`, final `server-admin.ts.snapshot`, runtime-attempted `server-admin.ts.attempted`, `capture.ts`, executable `run.sh`. Pointer `/tmp/ns-cli-admin-next-current`. The runner checks fixture/snapshot equality before launch. Do not count the retained failed run as independent verification. No child namespace is intentionally kept alive.

### Exact commands and ABI

Repository root; no CPU/target override, pin update or download. All build/check logs captured under owned OUT; only fixed pass/failure labels printed.

```sh
OUT=$(mktemp -d /tmp/ns-cli-admin-next.XXXXXX) # actual /tmp/ns-cli-admin-next.BNFK0i
chmod 700 "$OUT"
printf '%s\n' "$OUT" > /tmp/ns-cli-admin-next-current
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") >"$OUT/preview-build.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") >"$OUT/cli-build.log" 2>&1
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-admin.ts >"$OUT/ts.log" 2>&1
cp blood-client/interop/server-admin.ts "$OUT/server-admin.ts.snapshot"
chmod 700 "$OUT/run.sh"
"$OUT/run.sh" >"$OUT/runtime-safe.log" 2>&1 # once; exit 1
# After static-only no-option finally preservation; no runtime retry:
cp "$OUT/server-admin.ts.snapshot" "$OUT/server-admin.ts.attempted"
cp blood-client/interop/server-admin.ts "$OUT/server-admin.ts.snapshot"
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-admin.ts >"$OUT/ts-final.log" 2>&1
```

`run.sh`/`capture.ts` retained above contain the exact invocation and complete fixed-label whitelist. Runtime namespace command inside the runner:

```sh
REPO=/home/firesquid/worktrees/nanosync/parity-cli
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$REPO" "$REPO" --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --clearenv --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
 --setenv XDG_CONFIG_HOME /tmp/home/config --setenv XDG_STATE_HOME /tmp/home/state \
 --setenv XDG_CACHE_HOME /tmp/home/cache --setenv XDG_DATA_HOME /tmp/home/data --setenv XDG_RUNTIME_DIR /tmp/home/runtime \
 --setenv PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH /nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium \
 --chdir /tmp /usr/bin/timeout --signal=TERM --kill-after=10s 300s \
 "$BUN" "$OUT/capture.ts" "$REPO/blood-client/interop/server-admin.ts" "$OUT/server-preview" "$OUT/nanosync"
```

Headless Chromium is the existing pinned explicit executable with no extra args; user-requested bwrap isolation, not a human desktop/adm session. Outer timeout is a guard only. Read-only host/checkout/build artifacts, hidden home, cleared environment, private loopback/PIDs/tmp; namespace teardown removes remaining listeners/processes/state.

Static ABI metadata after stop (no further test): `uname -srmo`, `getconf GNU_LIBC_VERSION`, absolute pinned `blood --version`, `bun --version`, `chromium --version`, `file`, `readelf -l`, `ldd`, `sha256sum` on both ELFs/snapshot, captured in `abi.log`. Linux **7.0.0-48-generic x86_64**, host glibc **2.43**, Blood **0.0.23** (`304e45c1`, vintage `ce5d0f30`), Bun **1.4.2**, Chromium **159.0.8154.107**. Both stripped dynamic ELF64 x86-64 PIE, SYSV, GNU/Linux **3.10.0** note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing glibc **2.44-25**, llhttp **9.4.3**, OpenSSL **3.5.8**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2**; CLI curl **8.22.0** closure. No ABI/platform-floor claim.

SHA-256:

- Preview: `79ed3580f325d53780dad4598ebaaf78d4d541858f1b07901c47a91ee8ab0b08`
- CLI: `1c39771f60c9ead9f578dcf49eda629989146f7d481bc1e729320eda30bc8565`
- Runtime-attempted fixture: `11d82f0b975b565ed88f90c3b4b7496f41062377cbbe48369a1dd055c6fed312`
- Final fixture snapshot: `2c9ddf89f0cc6e0ba8c6e2d3478186891471a6dc9206aad64eaf12e6fb0a0011`

`git diff --check` and empty-index check pass. **Deferred cleanup, only after t41's single verification** (not executed):

```sh
rm -rf -- /tmp/ns-cli-admin-next.BNFK0i
rm -f -- /tmp/ns-cli-admin-next-current
test ! -e /tmp/ns-cli-admin-next.BNFK0i
test ! -e /tmp/ns-cli-admin-next-current
```

The initial attempt did not establish full success. See the coordinator follow-up below.

## Copied CLI full browser fixture pass

The coordinator reused the retained pinned ELFs and the same isolated runner. One diagnostic reproduction added only a bounded numeric fixture coordinate and matched the prior failure at the exact stop-stderr assertion. The fixture deliberately inserts an unsafe symlink to keep deletion cleanup pending across a restart. The test now allows only the exact `Vault deletion cleanup failed; will retry` diagnostic while that symlink is present; it still demands the exact other streams and keeps the existing pending/completed cleanup, untouched outside file, and warning checks. No runtime or broader allowance changed.

After this fixture correction, the strict TS command above and one full isolated `$OUT/run.sh` passed on fixture SHA-256 `45e6032e6f743afda075b303df84139e5dd0b0f406aa4f47538695cc570da87c`. The same complete label whitelist accepts the additional `EXPECTED_VAULT_CLEANUP_WARNING_PASS` and bounded numeric `SERVER_ADMIN_SOURCE_LINE_` labels. The full run reported seven `COPIED_CLI_READY_BARRIER_PASS` and seven `COPIED_CLI_EXACT_STREAMS_STOP_RELEASE_PASS`, two expected cleanup-warning matches, exact bundled assets, jobs, 9 MiB maintenance, fixture completion, scratch absence, empty fixture stderr and exit 0. The unchanged full browser assertions covered owner login/session separation/logout, encrypted vault receipt/replay, enrollment approval/denial/revocation, rename, confirmed deletion/activity, pending-to-complete cleanup and restart-persistent lockout. See the ABI and runtime command above; no rebuild was required for the test-only correction.

The local ignored archive `.cache/server-admin-cli-94c6060/` retains only the runner, capture helper, ABI metadata and safe labels; recreate the documented owned OUT for another run. Owned OUT, pointer and fixture/browser scratch were removed. The no-option preview and broader suites were not rerun. This is copied-CLI loopback runtime evidence, not an installer, portable/service, public TLS/proxy/cloud, sustained-operation or release pass.
