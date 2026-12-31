# Bounded DAEMON scheduler verification

Separate bounded follow-up: [standalone paused attached-removal fixture at clean `16a01e0`](daemon-attached-removal-evidence.md) passes with reconstructed local records and ordinary paired CLI daemons; one coordinator replay passed, no active-removal claim. Scheduler fixture unchanged.

Latest scheduler-fixture attempt: [attached two-root removal preflight stop at clean `260334f`](#attached-two-root-removal-preflight-stop-at-clean-260334f); no build or runtime result, unverified candidate removed. Earlier follow-up: [preflight-stopped ordering/diagnostic candidate at clean `20ad667`](#orderingdiagnostic-follow-up-at-clean-20ad667--preflight-stop); tracked fixture unchanged, no new runtime result. Earlier attempt: [blocked single unattached registration removal at clean `950c2b7`](#blocked-single-unattached-registration-removal-at-clean-950c2b7); no new runtime result is established. Latest passing slice: [paired ordinary legacy/Blood held listings at clean `78940e3`](#paired-ordinary-legacyblood-held-listings-at-clean-78940e3). The [normal full-sync failure](#normal-full-sync-failure-at-clean-8fa4508) recorded by `d546156` and earlier clean `395d7d4` verification below remain separate historical evidence.

## Result and scope

Started clean at `395d7d4b1f0a1397f391ffd42d6eb26d22de58b4`, equal to locally recorded `origin/blood-rewrite`. `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. This is one independent pre-mobile verification slice; **t41 independently rebuilt both identical binaries and reran the fixture**: exit 0, exact stdout, empty stderr, no extra children and namespace/owned build teardown. The implementing run separately checked the exact scheduler scratch prefix.

Fresh pinned offline builds of `nanosync_interop.main` and `nanosync_daemon_preview.main` passed. Eleven individually selected existing scheduler tests passed. The unchanged `interop/daemon-scheduler.ts` ran **once**, exited **0**, matched its entire fixed stdout including final LF, and emitted **zero stderr lines**. No retry, expectation patch, new fixture case, source/dependency/pin/default change, agents, staging, commit, push or goal operation.

| Observed check | Result |
| --- | --- |
| Actual capture/report wrapper synthetic subprocess failure test before runtime | Passed; synthetic exit 7 and validated numeric source coordinate; private sentinel/path absent from report |
| Fresh pinned offline builds and both ELF ABI checks | Passed |
| Focused existing scheduler tests, individually selected below | 11 command exits 0; zero-match is a Blood failure, not silently accepted |
| Distinct network/PID namespaces, private tmpfs `/tmp`, empty `/sys` | Passed |
| `socket.if_nameindex()` contains only `lo`; real bind/listen/connect/accept and bidirectional send/receive | Passed; no interface configuration |
| Unchanged scheduler fixture | Exit 0, exact fixed stdout, empty stderr |
| Fixture scratch and extra namespace processes after child return/stream EOF | Absent |
| Namespace wrapper | Exit 0 |
| Owned build/store root removal and post-return exact owned argv check | Passed |

Observed expected stdout, compared byte-for-byte rather than forwarding child output:

```text
daemon-scheduler: exact full-pass counts 1/1/2/3/4/5/6/7/8/9 passed; idle/local/remote/retry/recovery/pause/manual/restart, real preview observer, accepted-reply cancellation, byte-identical replay and unsafe-mutation drain verified
```

## What the existing assertions establish

Read the [daemon scheduler/lastSuccess contract](daemon/README.md#behavior-and-security), [fixture instructions](daemon/README.md#checks), [Client daemon checklist](FULL-PARITY-CHECKLIST.md#client-daemon), complete unchanged scheduler fixture, selected Blood tests, and scheduler completion implementation.

**Stepped real interop host, not the ordinary preview:** `interop/main.blood` exposes `scheduler-host`, with client-directory JSON on stdin. Its authenticated `test.scheduler.step {now}` RPC pumps the real observer, runs the scheduler at explicit timestamps and drains real passes. Counts measure actual sync entry, including failure. The fixture uses a disposable real TypeScript `runServer`, normal enrollment/binding/replica state, and a fixture-owned loopback proxy; it is not a fake remote or merely a queued-action count. Explicit time is limited to this interop host.

- `interop/daemon-scheduler.ts:166–174`: initial full pass `(full=1, head=0)` is idle. At 5,000 and 10,000, head counts become 1 and 2 while full count stays 1, even with the replica lease held externally. The **entire persisted schedule remains byte-identical**. This is live evidence that head-only skips do not rewrite persisted `lastSuccess`; unit tests below additionally assert the status timestamp explicitly.
- `:176–228`: paused explicit sync runs; resume and a local observer event force full passes. A fixture-only failed exchange produces the fixed sanitized status error; there is no retry before 15,002, then a real retry succeeds. At 75,002 the full recovery pass runs. Remote publication and the resulting local file bytes are checked; one apply-notification follow-up occurs, then an idle head-only skip. Failed head status becomes error and the following equal-head check returns idle. Restart starts a full pass despite persisted success (`:230–234`).
- The stepped fixture checks retry/error/count behavior, but **does not directly compare the previous timestamp immediately after an ordinary failed full sync**. The selected persistence-failure unit test explicitly preserves a prior success timestamp. `scheduler.blood:273–307` also shows `last_success` changes only after successful persistence, not in `failed`; this is static support, not a new live assertion or complete failed-sync timestamp matrix.

**Normal preview calls are separate:** `:236–249` launches `daemon-preview --client-dir ...`, confirms it rejects the step RPC, and uses normal explicit sync plus a real publication event as the observer barrier. A subsequent actual coalesced sync result drains work and the proposal table is empty. No sleeps or wall-clock completion assertions.

**Only existing defensive interruption/drain cases:** `:251–284` holds the reply after the real server accepts publication, SIGTERMs the ordinary preview, and checks retained journal request bytes/local file, released ownership, exact replay through a restarted stepped host, no second head advance, cleared proposal and matching applied head. `:286–319` uses the existing interop-only mutation checkpoint/FIFO: the installed file is still in an uncommitted apply, running status is true and conflict count unavailable, queued sync is acknowledged, SIGTERM rejects queued work while replica/registry leases remain, then gate release drains the apply and clears unfinished apply operations. No new interruption, environment alteration, exploit or negative case was introduced.

**Earlier optional daemon gap is not silently filled retroactively:** `interop/real-server.ts:393–486` only enters its daemon block when a second binary argument is supplied. An interop-only invocation cannot prove those daemon RPC assertions. This run did **not** invoke `real-server.ts`, and does not relabel earlier interop-only results as daemon passes; it independently exercises the existing dedicated scheduler fixture, including the ordinary-preview sections above.

## Exact focused tests

Each row was one existing test selection, in this order, from `blood-client`; all exited 0. No assertions were added. The file argument is prefixed with `daemon/` and `-k` receives the full exact title below.

| # | File | Exact test title |
| --- | --- | --- |
| 1 | `scheduler_tests.blood` | unchanged head skips persistence until changed head or recovery boundary |
| 2 | `scheduler_tests.blood` | failed full scan clears skip authority while failed head retains it |
| 3 | `scheduler_tests.blood` | paused manual requests coalesce and watcher hints cannot downgrade them |
| 4 | `scheduler_tests.blood` | pause drops automatic follow-up but preserves upgraded manual follow-up |
| 5 | `scheduler_tests.blood` | watcher and manual during unchanged head force one full follow-up |
| 6 | `scheduler_tests.blood` | restart never authorizes head skip from persisted success |
| 7 | `scheduler_tests.blood` | persistence refusal is transactional and a failed success write forces retry |
| 8 | `scheduler_tests.blood` | failure isolates points and starts queued retry without leaking error text |
| 9 | `edge_tests.blood` | head revision change with unchanged sequence forces scan and recovery is due exactly at sixty seconds |
| 10 | `edge_tests.blood` | full result counters survive unchanged head resolution without rewriting success time |
| 11 | `edge_tests.blood` | queued retry starts after persistence failure and succeeds without retained skip authority |

Tests 1 and 10 explicitly retain success time 100 after equal-head completion. Test 9 distinguishes revision change with equal sequence and the exact 60-second recovery boundary. Test 11 explicitly retains prior success time 100 after a refused success write, then drains the queued retry. Test 7 covers a refused first success write retaining null. These deterministic cases are not installed/normal-entry daemon certification.

## Commands, pins and ABI

Repository root: `/home/firesquid/worktrees/nanosync/parity-cli`. `$OUT` denotes the fresh mode-0700 `mkdtemp(prefix='ns-daemon-verification-')` root, never printed; `$WRAPPER=/tmp/nanosync-daemon-verification.py` was the owned scratch Python capture wrapper. Its executed source SHA-256 was `57c1be6c94f8ac1709d54fc318f1980ee681d12e71320b3cb545c8a0bb2ddfe4`. It was removed after recording evidence; no raw logs or private runtime state are retained.

```sh
git status --short
git rev-parse HEAD
git rev-parse origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
NIX=/nix/var/nix/profiles/default/bin/nix
"$PYTHON" "$WRAPPER" --selftest 2>/dev/null
"$PYTHON" "$WRAPPER" --run 2>/dev/null
```

The wrapper set build PATH to `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin`, `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`, with no CPU/target override. It checked exact Bun `1.4.2\n`, Blood 0.0.23 and Clang 21.1.8. Unchanged flake/lock: GitHub NixOS/nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, quickjs-ng/quickjs `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`.

Exact build argv, cwd `blood-client` (all streams captured in memory and discarded):

```sh
"$NIX" develop --offline --no-write-lock-file path:. --command bash -ec \
  'blood --version | grep -q "0.0.23"; clang --version | grep -q "21.1.8"; blood --db "$1/store" build nanosync_interop.main -o "$1/interop"; blood --db "$1/store" build nanosync_daemon_preview.main -o "$1/daemon-preview"' \
  bash "$OUT"
# Once per exact file/title row above, same cwd and environment:
"$NIX" develop --offline --no-write-lock-file path:. --command \
  blood --db "$OUT/store" test "daemon/$FILE" -k "$TITLE"
```

For **each** binary, `/usr/bin/readelf -h`, `/usr/bin/readelf -l`, and `/usr/bin/ldd` were captured, checked and discarded. Checked Linux x86_64, ELF64 dynamic PIE, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`, linked glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3 and llhttp 9.4.3. Not portable/support-floor certification.

- Interop SHA-256: `39b7558777f12dfa88a022e519e2b95dcc6723db52cac29e7ceaf2d8f24dd412`.
- Daemon preview SHA-256: `f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.

Exact single sandbox argv; host namespace IDs came from `readlink('/proc/self/ns/net')` and `readlink('/proc/self/ns/pid')` in memory:

```sh
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --ro-bind "$OUT" "$OUT" --ro-bind "$WRAPPER" "$WRAPPER" \
  --tmpfs /sys --proc /proc --dev /dev --clearenv \
  --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 300s \
  "$PYTHON" "$WRAPPER" --runtime "$OUT" "$HOST_NET_NS" "$HOST_PID_NS"
# Sole fixture invocation inside the wrapper, after successful kernel preflight:
"$BUN" blood-client/interop/daemon-scheduler.ts "$OUT/interop" "$OUT/daemon-preview"
```

The repo and OUT were read-only mounted **at their original paths**. `/sys` was an empty private tmpfs, not inherited or used to infer interface state. No interface/capability/host changes, public application network, user service or personal client state. Timeout was an outer hang guard, not a timing assertion, and did not fire.

The actual wrapper's pre-runtime synthetic subprocess/report check verified exit 7, exact anchored fixture stack-frame extraction with bounded numeric row/column, out-of-range/prefixed frame rejection, independent exit/stdout/stderr/scratch/process checks and secret/path non-disclosure. A failure would stop without another test, reporting only fixed stage/validated numeric fixture coordinate or `unknown`. Runtime streams were kept only in memory; stdout was compared to the fixed constant and stderr only counted/validated, never forwarded or saved. No benign-warning allowlist. Namespace-wrapper stderr was discarded. Codehygiene 0.5.0 ran offline on the scratch wrapper; dense fixed strings/argv and nested socket-check layout produced 14 findings, retained for audit clarity, not a clean-hygiene claim. It advertised 0.8.0; no update performed.

## Teardown and remaining gates

The fixture's `launch.stop()` explicitly awaits exit 0, empty child stderr, exact readiness/mutation output, and absent daemon owner/socket. Its existing replay/drain assertions separately check replica ownership and completed apply state. These are actual passed assertions, not inferred from the banner. The final `finally` resolves the held reply, stops the proxy, awaits server stop and removes fixture scratch; wrapper exit 0 plus post-return scratch absence confirms completion. The wrapper also checked no extra `/proc/[0-9]*` entries after child return. No separate listener-refusal probe or universal registry-lock absence assertion was added or claimed.

Bwrap returned 0; private namespace resources ended. Outer `finally` removed the owned build/store root and asserted absence. A post-return host check matched complete argv entries for the owned wrapper/fixture without printing command lines/PIDs and found none; the owned build prefix was absent. The scratch wrapper was then unlinked and absence checked. `git diff --check` passed; only this evidence and its checklist link changed, unstaged.

**All Client daemon, CLI, Server and release gates remain open; no task closure.** This is a Nix-backed Linux foreground/scheduler fixture slice, not installed service/login/reboot, disjoint-removal responsiveness, supported distribution/release, full failed-sync timestamp matrix, full parity, mobile or cutover approval.

## Normal full-sync failure at clean 8fa4508

Started with empty `git status --short` at `8fa4508bca5b562af601e89ec425244255174130`, equal to the locally recorded `origin/blood-rewrite`; no fetch or remote-freshness claim. Only `interop/daemon-scheduler.ts`, this evidence and the Client daemon checklist changed. No runtime, dependency, pin, default or host-setting changes. No agents, staging, commit, push or goals. **t41's independent verification is separate and is not claimed by this implementing run.**

### Added live assertions

The fixture retains every previous assertion and the entire previous stdout line. After the existing mutation-drain host has stopped, it launches the **ordinary daemon preview**, without any scheduler test RPC in this new section:

1. Await readiness and the persisted `points.pause` acknowledgment. Pause alone does not drain; await a successful ordinary explicit `sync` afterward. Check paused, not running, not queued, null error and non-null `status.lastSuccess`. This is a real success in the current normal-preview instance, not merely loaded stepped history.
2. Capture the entire schedule as bytes and assert its selected entry is exactly `{paused: true, lastSuccess: <that successful status value>}`. Require the existing `failHeads` seam to be unarmed before selection.
3. Arm exactly one existing proxy `/v1/head` 503. Issue exactly one ordinary explicit full `sync`. Require exactly `Sync admitted.` (not queued), then await the actual rejected final RPC: fixed generic message, `OPERATION_FAILED`, exit 2. The existing diagnostic-only 503 body is not a valid protocol error envelope, so the existing HTTP decoder produces `UnexpectedResponse`, not a validated remote-code exit 5. No error body or private output is reported.
4. Require the failure budget to be exhausted and the consumed-failure counter delta to equal one. Require paused, not running, not queued, the fixed safe status error, **the identical prior non-null `status.lastSuccess`**, and **byte-identical entire persisted schedule**, including pause.
5. Require absent replica and registry ownership. Await ordinary preview SIGTERM/exit 0, exact readiness output and empty stderr through the existing `stop()`, which asserts absent daemon ownership and socket. A real Unix-socket connection must then fail with `ENOENT`. Recheck exactly one consumed failure and unchanged schedule after shutdown. Existing `finally` stops proxy/server and removes fixture scratch.

At the arming point, pause excludes automatic hints/polls, the completed successful manual RPC plus drained status excludes an older operation, and the admitted manual request is the sole remaining work. Static contract inspection (`daemon/coordinator.blood`, `rpc_status.blood`, `scheduler.blood`, `bound_run.blood`, `http/http.blood`, and TypeScript `daemonRequest`) confirms manual sync forces a full pass even while paused and final replies follow worker completion. This is not a failed unrelated head poll relabeled as full-sync failure. The counter records actual proxy 503 consumption, not a scheduling intent. There are no sleeps, fake time, elapsed-time comparisons, local edits or remote publications in this added section. Old stepped cases remain stepped evidence. Optional reopen was not added.

### Execution and exact commands

Fresh pinned offline builds passed, with the **same two binary SHA-256 values and ABI/library checks recorded above**. This slice did not rerun the eleven separately selected Blood unit tests; it ran the extended real fixture, including all old assertions. Wrapper source SHA-256: `031a3ca65c9fb8125fc5b370794565face634ad441463c6248d1977eb88c5ed1`. `$WRAPPER=/tmp/nanosync-daemon-real-failure.py`; `$OUT` was a fresh mode-0700 `mkdtemp(prefix='ns-daemon-real-failure-')`, never printed. Root, Python, Bun, Nix, build PATH, offline environment, flake revisions, target and ABI checks are exactly those above.

```sh
git status --short
git log -1 --oneline
git rev-parse origin/blood-rewrite
# From the repository root; streams captured in memory, never forwarded:
"$PYTHON" "$WRAPPER" 2>/dev/null
# Wrapper build argv, cwd blood-client, BLOOD_OFFLINE=1 BLOOD_DAEMON=0:
"$NIX" develop --offline --no-write-lock-file path:. --command bash -ec \
  'blood --version | grep -q "0.0.23"; clang --version | grep -q "21.1.8"; blood --db "$1/store" build nanosync_interop.main -o "$1/interop"; blood --db "$1/store" build nanosync_daemon_preview.main -o "$1/daemon-preview"' \
  bash "$OUT"
# For each binary: captured readelf -h, readelf -l, ldd and SHA-256 checks as above.
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --ro-bind "$OUT" "$OUT" --ro-bind "$WRAPPER" "$WRAPPER" \
  --tmpfs /sys --proc /proc --dev /dev --clearenv \
  --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 300s \
  "$PYTHON" "$WRAPPER" --runtime "$OUT" "$HOST_NET_NS" "$HOST_PID_NS"
# Inside runtime, only after the kernel preflight:
"$BUN" blood-client/interop/daemon-scheduler.ts "$OUT/interop" "$OUT/daemon-preview"
```

The wrapper first self-tested captured subprocess exit 7 with a private sentinel and required a fixed `unknown` report. It checked distinct kernel net/PID namespaces, only `lo` via `socket.if_nameindex()`, empty `/sys`, actual loopback bind/listen/connect/accept and bidirectional bytes, without interface configuration. Fixture stdout was compared byte-for-byte including final LF against these two fixed lines; stderr had to be empty:

```text
daemon-scheduler: normal paused full-sync failure retained success and schedule
daemon-scheduler: exact full-pass counts 1/1/2/3/4/5/6/7/8/9 passed; idle/local/remote/retry/recovery/pause/manual/restart, real preview observer, accepted-reply cancellation, byte-identical replay and unsafe-mutation drain verified
```

There were **three wrapper invocations**, not a first-attempt clean pass. The first returned fixed `sandbox unknown` because nested safe diagnostics were not propagated. With fixed-label propagation added, the second explicitly reached `namespace-teardown` after exact fixture stdout and empty stderr passed, then failed an incorrect scratch-wrapper assumption that only PID 1 and the Python wrapper remained. The corrected wrapper permits only its actual `/proc` parent chain (bwrap/timeout ancestors and itself), still rejecting every extra process. No fixture expectation was weakened. The final invocation, including the added post-stop socket refusal probe, returned only `DAEMON_REAL_FAILURE_PASS`: complete fixture exit 0, exact stdout, empty stderr, no scheduler scratch, no extra namespace processes, namespace wrapper exit 0, owned build/store removal and no host process with the exact owned binary/fixture argv entries. The timeout was only a hang guard and did not fire. No child output, credential, database dump or private path was retained or published.

Offline codehygiene ran on the touched TypeScript file: exit 0; six `cramped_layout` findings on the adjacent post-failure assertions were retained as one readable invariant group, not a clean-hygiene claim. Its update notice advertised 0.8.0; no update performed. `git diff --check` passed. The scratch wrapper was removed after recording its hash.

**Remaining limits:** this closes only one bounded live failed-full-sync timestamp comparison in a paused, single-point normal preview. No reopen/retry matrix, installed-service/login/reboot, release/platform certification, mobile, public networking or full-parity claim. All checklist gates remain open; t41 independently rebuilt identical interop/preview binaries and reran the entire extended fixture: both exact labels, exit 0, empty stderr, and no leftover scheduler scratch or children.

## Ordinary paused reopen at clean ec81dfa

Started with clean `parity-cli` at `ec81dfa769e51a15077ea649b615e8b75779d05b`. `git fetch origin` succeeded; freshly fetched `origin/blood-rewrite` equals HEAD, and `git merge --ff-only origin/blood-rewrite` reported already up to date. An initial mistaken ff-only check against `origin/main` refused divergence without changing HEAD or files; no merge/rebase/reset was performed. Read the failure section recorded by `d546156`, the complete scheduler fixture and the scheduler persistence/status contract before editing.

Only `interop/daemon-scheduler.ts` and this evidence changed. This adds one fresh ordinary preview process **after the existing actual failed full sync and ordinary stop**, reopening the exact same disposable persisted client directory. Existing assertions and both output labels remain unchanged. No runtime behavior, dependencies, pins, defaults, historical assertions, checklist gates, goals, delegation, staging, commit or push changed. No installation, reboot, mobile, personal data or user service was used. **t41's independent review/verification is not claimed by this implementing run.**

### Assertions and observed error semantics

The existing case still establishes a real successful ordinary full sync with non-null `lastSuccess`, persisted pause, then exactly one admitted ordinary full sync failing at the proxy's real server-head 503; the immediate failed status retains that success and byte-identical schedule. Its generic `OPERATION_FAILED` / exit 2 remains correct for the diagnostic-only, invalid-protocol-envelope 503 body, not validated remote-code exit 5.

After the existing stop/exit/readiness/stderr/owner/socket checks and real socket `ENOENT` probe, `launch(false)` starts a fresh ordinary preview with the same `client` path. New assertions require a different process PID, a real private Unix socket (mode 0600), and the normal owner record matching the new PID and a positive start-time field. A successful normal authenticated `status` RPC requires paused, not running, not queued, status `paused`, **null error**, the exact prior non-null `lastSuccess`, and the entire persisted schedule byte-for-byte equal to the pre-failure buffer. No manual sync, resume, test RPC or stepped time is used during reopen.

This is **transient error clearance on process reconstruction**, not recovery through another successful sync: `daemon/README.md` specifies only pause and lastSuccess in persisted schedule; `Scheduler.add` restores those saved fields into a new `Point`, whose error flag defaults false, while `Scheduler.status` exposes only the current flag. The live reopen observed exactly that null error. No expectation that the previous error survives restart, no new runtime behavior and no retroactive historical assertion are introduced.

Replica/registry owner absence is asserted after reopen and after its ordinary stop. The existing stop helper requires exit 0, exact `ready\n`, empty stderr, absent daemon owner and absent socket; another real socket connection must reject with `ENOENT`. Final assertions recheck byte-identical schedule, exhausted failure budget and exactly one consumed 503 **relative to this case's baseline, through final shutdown**. Earlier intentional stepped failures are preserved and are not miscounted as part of this one-503 slice.

### Actual execution, digests and teardown

One wrapper invocation and one complete extended fixture invocation passed, without retries or expectation patches. Fresh builds used a fresh mode-0700 `mkdtemp` build/store root, pinned Bun 1.4.2, Blood 0.0.23, Clang 21.1.8, `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`, and `nix develop --offline --no-write-lock-file path:.`; no CPU/target overrides. Unchanged flake/package locks and GitHub revisions are those recorded above. Build exit 0. Both fresh binaries matched the prior exact SHA-256 values:

- Interop: `39b7558777f12dfa88a022e519e2b95dcc6723db52cac29e7ceaf2d8f24dd412`.
- Ordinary daemon preview: `f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.
- Executed extended fixture source: `285d6606c22a5353c65590591d7562eb81b6c26f1d5894a53e63ba5be28a7e35`.
- Executed scratch wrapper source: `a8e7feb0c05d64b60b574446dc371926f9f203b8ad895c3ce0c805633fcd9203`.

Each binary's captured `readelf -h`, `readelf -l` and `ldd` exited 0 with empty stderr: Linux x86_64 ELF64 dynamic PIE, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`, glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3. This is not a portability/support-floor claim.

Actual bwrap kernel preflight required distinct net/PID namespace identities, only `lo` from `socket.if_nameindex()`, empty private `/sys`, and real loopback bind/listen/connect/accept with bidirectional bytes. Private tmpfs `/tmp`, hidden `/home` and read-only repository/build/wrapper mounts excluded personal client state; no interface configuration or public network. The complete fixture exited 0, stdout matched the following fixed bytes including final LF, and stderr was empty. Child streams remained captured in memory and were never forwarded or saved:

```text
daemon-scheduler: normal paused full-sync failure retained success and schedule
daemon-scheduler: normal paused reopen retained success and schedule; transient error cleared
daemon-scheduler: exact full-pass counts 1/1/2/3/4/5/6/7/8/9 passed; idle/local/remote/retry/recovery/pause/manual/restart, real preview observer, accepted-reply cancellation, byte-identical replay and unsafe-mutation drain verified
```

After child return/stream EOF, no `/tmp/ns-scheduler-*` remained and `/proc` contained only the wrapper and its actual ancestor chain. Bwrap/timeout exited 0 with exact internal success label and empty stderr; the 300-second timeout was only a hang guard and did not fire. Fixture `finally` stopped proxy/server and removed disposable data. Outer `finally` removed the owned fresh build/store directory, asserted its absence, and checked host `/proc` for exact owned binary/fixture argv entries without exposing PIDs or command lines: none remained. The sole public wrapper result was `DAEMON_PAUSED_REOPEN_PASS`, exit 0. No raw output, credentials, database dumps or private runtime paths were retained. Scratch wrapper removal and final `git diff --check` are recorded below.

### Exact reproducible commands

Run from `/home/firesquid/worktrees/nanosync/parity-cli`; save the complete Python block below verbatim as `/tmp/nanosync-daemon-paused-reopen.py` (trailing LF). It is the actual executed wrapper, not a substitute verification recipe. The wrapper defines the exact build and bwrap argv, captures/suppresses all child streams, validates fixed output, and emits only a fixed stage on failure. Stop on its first failure, without retries. Offline here describes the pinned build; the **runtime fixture** additionally has actual kernel network isolation.

```sh
git status --short
git fetch origin
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
sha256sum /tmp/nanosync-daemon-paused-reopen.py blood-client/interop/daemon-scheduler.ts
"$PYTHON" /tmp/nanosync-daemon-paused-reopen.py 2>/dev/null
# After success, offline readability check (only new line-range findings reviewed):
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/daemon-scheduler.ts --json
git diff --check
git diff --exit-code -- flake.nix flake.lock blood-client/flake.nix blood-client/flake.lock blood-client/package.lock
```

<!-- paused-reopen-wrapper-source -->
```python
import hashlib
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile

ROOT = '/home/firesquid/worktrees/nanosync/parity-cli'
PYTHON = '/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3'
BUN = '/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun'
NIX = '/nix/var/nix/profiles/default/bin/nix'
WRAPPER = str(Path(__file__).resolve())
EXPECTED = (
    'daemon-scheduler: normal paused full-sync failure retained success and schedule\n'
    'daemon-scheduler: normal paused reopen retained success and schedule; transient error cleared\n'
    'daemon-scheduler: exact full-pass counts 1/1/2/3/4/5/6/7/8/9 passed; idle/local/remote/retry/recovery/pause/manual/restart, real preview observer, accepted-reply cancellation, byte-identical replay and unsafe-mutation drain verified\n'
).encode()
stage = 'initialization'


def capture(args, **kwargs):
    return subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kwargs)


def require(condition):
    if not condition:
        raise RuntimeError('check failed')


def no_owned_processes(entries):
    for command in Path('/proc').glob('[0-9]*/cmdline'):
        try:
            argv = command.read_bytes().split(b'\0')
        except FileNotFoundError:
            continue
        require(not any(entry.encode() in argv for entry in entries))


def runtime(out, host_net, host_pid):
    global stage
    stage = 'namespace-preflight'
    require(os.readlink('/proc/self/ns/net') != host_net)
    require(os.readlink('/proc/self/ns/pid') != host_pid)
    require([name for _, name in socket.if_nameindex()] == ['lo'])
    require(not list(Path('/sys').iterdir()))
    Path('/tmp/home').mkdir(mode=0o700)
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        listener.listen(1)
        with socket.create_connection(listener.getsockname()) as client:
            connection, _ = listener.accept()
            with connection:
                client.sendall(b'a')
                require(connection.recv(1) == b'a')
                connection.sendall(b'b')
                require(client.recv(1) == b'b')
    stage = 'fixture-exit'
    result = capture([BUN, 'blood-client/interop/daemon-scheduler.ts', out + '/interop', out + '/daemon-preview'], cwd=ROOT)
    require(result.returncode == 0)
    stage = 'fixture-stdout'
    require(result.stdout == EXPECTED)
    stage = 'fixture-stderr'
    require(result.stderr == b'')
    stage = 'fixture-scratch'
    require(not list(Path('/tmp').glob('ns-scheduler-*')))
    stage = 'namespace-teardown'
    ancestors = set()
    pid = os.getpid()
    while pid:
        ancestors.add(pid)
        status = Path(f'/proc/{pid}/status').read_text()
        pid = int(re.search(r'^PPid:\s+(\d+)$', status, re.M)[1])
    require({int(path.name) for path in Path('/proc').iterdir() if path.name.isdigit()} <= ancestors)
    print('DAEMON_PAUSED_REOPEN_RUNTIME_PASS')


def host():
    global stage
    out = tempfile.mkdtemp(prefix='ns-daemon-paused-reopen-')
    binaries = [out + '/interop', out + '/daemon-preview']
    try:
        stage = 'pinned-bun'
        result = capture([BUN, '--version'])
        require(result.returncode == 0 and result.stdout == b'1.4.2\n' and result.stderr == b'')
        environment = dict(os.environ, BLOOD_OFFLINE='1', BLOOD_DAEMON='0', PATH='/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin')
        stage = 'offline-build'
        result = capture([NIX, 'develop', '--offline', '--no-write-lock-file', 'path:.', '--command', 'bash', '-ec', 'blood --version | grep -q "0.0.23"; clang --version | grep -q "21.1.8"; blood --db "$1/store" build nanosync_interop.main -o "$1/interop"; blood --db "$1/store" build nanosync_daemon_preview.main -o "$1/daemon-preview"', 'bash', out], cwd=ROOT + '/blood-client', env=environment)
        require(result.returncode == 0)
        stage = 'digest-abi'
        digests = ['39b7558777f12dfa88a022e519e2b95dcc6723db52cac29e7ceaf2d8f24dd412', 'f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223']
        for binary, digest in zip(binaries, digests):
            require(hashlib.sha256(Path(binary).read_bytes()).hexdigest() == digest)
            for command, fragments in [
                (['/usr/bin/readelf', '-h', binary], [b'ELF64', b'DYN', b'Advanced Micro Devices X86-64']),
                (['/usr/bin/readelf', '-l', binary], [b'/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2']),
                (['/usr/bin/ldd', binary], [b'glibc-2.44-25', b'openssl-3.5.8', b'sqlite-3.53.3', b'llhttp-9.4.3']),
            ]:
                result = capture(command)
                require(result.returncode == 0 and result.stderr == b'')
                require(all(fragment in result.stdout for fragment in fragments))
        stage = 'sandbox'
        result = capture(['/usr/bin/bwrap', '--unshare-net', '--unshare-pid', '--die-with-parent', '--new-session', '--ro-bind', '/', '/', '--tmpfs', '/home', '--ro-bind', ROOT, ROOT, '--tmpfs', '/tmp', '--ro-bind', out, out, '--ro-bind', WRAPPER, WRAPPER, '--tmpfs', '/sys', '--proc', '/proc', '--dev', '/dev', '--clearenv', '--setenv', 'HOME', '/tmp/home', '--setenv', 'TMPDIR', '/tmp', '--setenv', 'PATH', '/usr/bin:/bin', '--chdir', ROOT, '/usr/bin/timeout', '--signal=TERM', '--kill-after=10s', '300s', PYTHON, WRAPPER, '--runtime', out, os.readlink('/proc/self/ns/net'), os.readlink('/proc/self/ns/pid')])
        if result.returncode != 0:
            labels = {'namespace-preflight', 'fixture-exit', 'fixture-stdout', 'fixture-stderr', 'fixture-scratch', 'namespace-teardown'}
            for label in labels:
                if result.stdout == f'DAEMON_PAUSED_REOPEN_BLOCKED {label}\n'.encode():
                    stage = label
            require(False)
        require(result.stdout == b'DAEMON_PAUSED_REOPEN_RUNTIME_PASS\n' and result.stderr == b'')
    finally:
        shutil.rmtree(out)
        require(not Path(out).exists())
        no_owned_processes(binaries + ['blood-client/interop/daemon-scheduler.ts'])
    print('DAEMON_PAUSED_REOPEN_PASS')


try:
    if len(sys.argv) > 1 and sys.argv[1] == '--runtime':
        runtime(*sys.argv[2:])
    else:
        host()
except Exception:
    print('DAEMON_PAUSED_REOPEN_BLOCKED ' + stage)
    sys.exit(1)
```
<!-- /paused-reopen-wrapper-source -->

Offline codehygiene exited 0; its new-range layout/duplicate-block/long-label findings were retained to preserve the prior checks and keep this bounded reopen invariant group explicit, not a clean-hygiene claim. The scratch wrapper's offline check also exited 0 with nine dense-line findings on explicit argv/constants, retained for exact reproduction. It advertised 0.8.0; no update or installation was performed. No separately selected Blood unit tests were rerun. No installed/release parity, retry matrix or other gate is claimed. t41 verified both source digests, extracted the embedded wrapper to a fresh owned directory, and independently ran it: fresh builds, exact `DAEMON_PAUSED_REOPEN_PASS`, exit 0, empty wrapper stderr and cleanup all passed.

Post-run Python checks required the embedded source bytes to equal the executed wrapper and its recorded SHA-256, scanned host `/proc/[0-9]*/cmdline` for exact wrapper/fixture argv entries (none), then unlinked the owned wrapper and required absence. These returned only `EVIDENCE_WRAPPER_EXACT_MATCH`, `WRAPPER_CODEHYGIENE_EXIT 0`, the fixed finding counts and `OWNED_WRAPPER_REMOVED_NO_EXACT_ARGV_REMAINS`. Initial documentation `git diff --check` found one extra blank line at EOF; it was removed before the final clean check. Final diff is confined to this evidence and 33 added fixture lines, with no prior fixture assertion deleted.

## Ordinary held-publication listings at clean e383a5c

Started clean at `e383a5c`, fetched origin, and `git merge --ff-only origin/blood-rewrite` reported already up to date at that same revision. An initial FF-only merge against the unrelated `origin/main` refused without changes; no merge/rebase/reset followed. Only the test fixture, this evidence and its checklist link change. No production code, dependencies, pins, defaults, host configuration, agents, installs, staging, commit, push or goals. Unrelated reboot evidence was not changed or exercised. t41 independently rebuilt and reran the final fixture; see below.

### Exact scope and assertions

Read `daemon/README.md` registry/responsiveness limits, baseline `packages/cli/src/daemon.ts`, RPC definitions and binding/status serializers, and existing scheduler/queue/owner evidence. The owner fixture already compares exact **idle** legacy/Blood listings, but has no shared active-publication harness; the queue fixture only checks lengths. No second active legacy harness was added. This is **Blood real foreground listing evidence only**, not full baseline comparison, registry-mutation/disjoint-removal parity, service/install or release certification. All checklist gates remain open.

`interop/daemon-scheduler.ts` adds no mutation and retains every prior cancellation/replay/drain/failure/reopen check:

1. After the existing completed ordinary-preview sync, read both listings using ordinary v1 POST `/rpc` requests over its private Unix socket. Capture the **entire** response until HTTP end, require HTTP 200 and exactly one LF-terminated JSON envelope, and deep-compare the whole envelope (including top-level keys) against `{ok: true, result: expected}`. No field selection or length-only test can hide extras. The ordinary socket authenticates the same UID in the native listener; the existing client/socket mode checks remain.
2. Exact `points.list` result is `{bindings: [{version: 1, connectionId: id, root, serverId, vaultId: saved.vaultId, deviceId: saved.deviceId, serverAlias: 'scheduler'}]}`. Exact `connections.list` result is `{connections: [{serverId, alias: 'scheduler', url: proxy.url.origin, deviceId: saved.deviceId, status: 'approved'}], pending: []}`. IDs, path and URL are the existing synthetic fixture values, never printed. This tests one registered point/approved server and an empty pending list, not pending-enrollment variants.
3. Reuse the existing `advanced`/`held` promise barrier after upstream acceptance, before its reply reaches the ordinary preview. Require the real remote head sequence to exceed the drained baseline; retain both registry and replica owner records matching the actual preview PID/start-time format. Real `status` must report this point `running: true`, `openConflicts: null` both before and after both complete listing replies, which must equal the drained envelopes exactly. Owner records must remain byte-identical. The reply stays held throughout; no step/test RPC or mutation is introduced in this block.
4. Each complete listing wire string must omit the actual token, hex master key, base64/base64url key; its bytes must omit both raw key and decoded token. Whole-envelope equality additionally forbids credential fields, extra NDJSON/event frames or any other unexpected field/value. Assertion diagnostics and child streams stay inside the capture wrapper; no responses/credentials are forwarded or retained.
5. Only after those validations, run the unchanged SIGTERM with the publication reply still held: clean preview exit, frozen proposal retention, local-file retention and ownership release. Then resolve the held reply and keep the original stepped byte-identical replay/no-second-advance assertions. The later **ordinary preview**, after its existing paused successful sync, must return identical complete listing envelopes again. These deterministic listings—not dynamic timestamps/status—are compared across the drained before/after states. There is no new stepped call in the listing checks.

### Actual one-run execution

One fresh build and one complete extended fixture invocation passed, with no retry or expectation patch. Same pinned offline build environment, exact Nix build argv, unchanged GitHub lock revisions, ABI/interpreter/library checks and no target/CPU overrides as the preceding paused-reopen wrapper. Both fresh binaries matched:

- Interop `39b7558777f12dfa88a022e519e2b95dcc6723db52cac29e7ceaf2d8f24dd412`.
- Daemon preview `f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.
- Extended fixture `91d4c8979ea444f267306438b5be54a0eb845d74a5a6a10025f22091787381b3`.
- Executed owned wrapper `4699613b437a114dae75c77be863ee1c300ebda723f0ce4cfb4ac4f5e9696ca2`.

The wrapper is the complete embedded `paused-reopen-wrapper-source` above with **only** the three substitutions below. This reuses its exact fresh store/build, digest/ABI, real namespace preflight, private read-only mounts, timeout-only hang guard, stream capture, scratch/process checks and teardown rather than retaining another large harness. From the repository root, the actual extraction/execution commands were:

```sh
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
"$PYTHON" - <<'PY'
from pathlib import Path
source = Path('blood-client/daemon-scheduler-verification-evidence.md').read_text().split('<!-- paused-reopen-wrapper-source -->\n```python\n', 1)[1].split('\n```', 1)[0] + '\n'
source = source.replace('DAEMON_PAUSED_REOPEN', 'DAEMON_HELD_LISTINGS').replace('ns-daemon-paused-reopen-', 'ns-daemon-held-listings-')
source = source.replace("EXPECTED = (\n", "EXPECTED = (\n    'daemon-scheduler: normal held accepted-publication listings exact and credential-free; drained replies unchanged\\n'\n")
path = Path('/tmp/nanosync-daemon-held-listings.py')
with path.open('x') as target:
    target.write(source)
print('OWNED_WRAPPER_CREATED')
PY
"$PYTHON" /tmp/nanosync-daemon-held-listings.py 2>/dev/null
```

The extraction returned `OWNED_WRAPPER_CREATED`; wrapper execution returned only `DAEMON_HELD_LISTINGS_PASS`, exit 0. Outer wrapper stderr was discarded, not independently certified empty. Build exit 0; bwrap/runtime exit 0. The **fixture** exit was 0, its stderr exactly empty, and its entire stdout matched these bytes including final LF:

```text
daemon-scheduler: normal held accepted-publication listings exact and credential-free; drained replies unchanged
daemon-scheduler: normal paused full-sync failure retained success and schedule
daemon-scheduler: normal paused reopen retained success and schedule; transient error cleared
daemon-scheduler: exact full-pass counts 1/1/2/3/4/5/6/7/8/9 passed; idle/local/remote/retry/recovery/pause/manual/restart, real preview observer, accepted-reply cancellation, byte-identical replay and unsafe-mutation drain verified
```

Actual kernel preflight checked distinct net/PID namespaces, only loopback, empty private `/sys`, and real loopback bidirectional socket traffic. Runtime used the exact preceding bwrap argv with this owned wrapper and fresh build root: kernel `--unshare-net --unshare-pid`, private tmpfs `/tmp`, hidden `/home`, empty `/sys`, private `/proc` and `/dev`, read-only repository/build/wrapper, clear environment. No sleeps, latency assertions or interface configuration; the 300-second hang guard did not fire. Offline refers to pinned builds; runtime additionally had kernel network isolation.

The fixture awaited each preview exit 0, exact readiness/drain output, empty stderr, removed daemon ownership/socket; retained proposal replay and drained apply checks passed. Final ordinary socket connections rejected with `ENOENT`, and replica/registry ownership absence remained checked. `finally` released the hold, stopped proxy/server and removed scratch. The wrapper required no scheduler scratch and no processes beyond its actual ancestor chain in the PID namespace, then removed its fresh build/store root and checked no exact owned binary/fixture argv remained on the host.

Offline codehygiene exited 0 for fixture and wrapper. The only new-range fixture finding was the long fixed success banner; retained to keep exact output explicit. Ten wrapper dense-line findings on explicit constants/argv were retained for reproducibility, not a clean-hygiene claim. Other fixture findings were outside added ranges; no unrelated cleanup. No separately selected Blood unit tests were rerun.

Post-run Python reconstructed those three wrapper substitutions and required byte equality with the executed wrapper, checked both recorded source digests, scanned host `/proc/[0-9]*/cmdline` for exact wrapper/fixture argv entries (none), required no `/tmp/ns-daemon-held-listings-*` build root, then unlinked only the owned wrapper and required absence. Results were exactly `EVIDENCE_WRAPPER_FIXTURE_EXACT_MATCH` and `OWNED_WRAPPER_BUILD_REMOVED_NO_EXACT_ARGV_REMAINS`, exit 0. `git diff --check` and `git diff --exit-code -- flake.nix flake.lock blood-client/flake.nix blood-client/flake.lock blood-client/package.lock` passed. Before integration, t41 made the new JSON parsing and envelope assertions fail with fixed labels rather than dumping an unexpected response, without relaxing the whole-envelope comparison. Final fixture SHA-256: `51f40388389cba2566747aa4a0f419e798f90344055f63f55585c778a733094f`. t41 reconstructed the same wrapper (matching its digest) in a fresh owned directory and ran it with captured streams: exact `DAEMON_HELD_LISTINGS_PASS`, exit 0, empty wrapper stderr, identical binary digests, full fixture and teardown passed. The coordinator wrapper directory was removed and checked absent.

## Paired ordinary legacy/Blood held listings at clean 78940e3

Started with an empty `git status --short` at `78940e30477182ac1dfe0c8a837bbaa4650265ea`. `git fetch origin` succeeded; fetched `origin/blood-rewrite` equals HEAD, and `git merge --ff-only origin/blood-rewrite` reported already up to date. Only the existing scheduler fixture, this evidence and its checklist paragraph change. **t41 independently verified both source digests and the unchanged legacy baseline, then rebuilt and reran the final fixture in a fresh owned directory. Exact `DAEMON_PAIRED_LISTINGS_PASS`, exit 0, empty wrapper stderr, and cleanup passed.** No agents, goals, staging, commit, push, runtime/default/safety changes or new engine/harness.

### Baseline, exact entry point and compatible state

`git diff --quiet fe20891 HEAD -- packages bun.lock package.json` passed. Git objects at both revisions are identical:

| Scope | Git object at both `fe20891` and `78940e3` |
| --- | --- |
| Entire `packages/` tree | `c34d9663cd398e355bde3df97835ed7d4dde8f85` |
| `bun.lock` | `659b4f5a14f8a4549631e779982b5712797e0715` |
| `package.json` | `a8dc7a90db1f3bdaa2411e12c23bcfc8973bec0b` |

Inspection of untouched `packages/cli/src/main.ts` establishes that **`daemon run` is not its command**. The exact ordinary foreground argv is:

```sh
"$BUN" packages/cli/src/main.ts client daemon --client-dir "$CLIENT" --json --non-interactive
```

`$CLIENT` is the existing disposable fixture directory, never printed. No service flag, wrapper entry point, direct `startDaemon` call, environment override or runtime change is used. JSON mode sends its ordinary readiness message to stderr, not stdout. The reused launcher awaits exactly `Client daemon listening at <socket>\n` in captured stderr. Normal SIGTERM must exit 0, with exactly that sole stderr line and stdout exactly `{"ok":true,"code":"OK","data":{"stopped":true}}\n`; streams are not forwarded. Existing Blood launch modes retain all old exit/readiness/drain/stderr assertions.

Read the legacy binding/marker discovery, server/key records, scheduler persistence, `SyncRunner` and `ClientLocal` schema checks alongside Blood replica schema/ledger and daemon contracts. Both use the same seven exact replica migrations and legacy-format identity, ownership, binding and pause state. Live handoff then succeeds without migration shims, copying/replacing the binding, resetting the replica or changing scheduler defaults. This is one disposable compatible state, not universal migration certification.

### Event barriers and exact paired result

The prior Blood held-publication block remains an ordinary preview case followed by its original cancellation and stepped replay. It now retains its actual two listing envelopes and explicitly checks that neither the sync promise nor the proxy hold promise has settled before/after the complete replies. All previous running/null-conflict, owner-record, frozen-proposal, cancellation, replay, mutation-drain, failure and reopen assertions remain in their original semantic scopes. This does **not** relabel Blood's existing cancellation as a successful released RPC.

After the final ordinary Blood preview has exited, its socket really rejects with `ENOENT`, replica/registry owners are absent and the entire schedule still equals the saved paused bytes. Only then does ordinary legacy launch on that exact client directory, marker, binding, worktree, keys, server/proxy and replica. Its normal status must be paused and not running; persisted schedule must still equal the saved bytes. Its complete drained listings must equal the actual held Blood envelopes.

Legacy has **no `Sync admitted.` event**. `SyncRunner.syncOnce()` emits the existing `Connecting to server and checking sync state...` then `Scanning local files for changes...` only when real work enters the runner; the fixture uses those exact first two progress events as the admission evidence, not an invented Blood event. Saved pause excludes automatic watcher/poll work, so the new synthetic `legacy held publication\n` edit and single ordinary manual `sync` own this pass. No step/test RPC, pause/resume, registry mutation or fake clock runs while legacy is alive.

A newly armed `advanced`/`held` barrier in the **same proxy** holds the response only after forwarding `/v1/head/advance` upstream and reading its entire actual response. A direct real-server `head` query must observe sequence advancement beyond the legacy pre-edit head. A race rejects early final success, sync failure or daemon exit rather than silently waiting on a nonexistent admission/publication event. Before and after **both complete** list replies, ordinary legacy status must remain paused/running and both the actual sync promise and the proxy release promise must remain unresolved. No latency/deadline assertion or sleep is used.

The same existing wire validator reads HTTP through `end`, requires HTTP 200, one LF-terminated NDJSON envelope, and exact whole-envelope equality with the existing public results:

- `points.list`: `{ok: true, result: {bindings: [{version: 1, connectionId: id, root, serverId, vaultId, deviceId, serverAlias: 'scheduler'}]}}`.
- `connections.list`: `{ok: true, result: {connections: [{serverId, alias: 'scheduler', url: proxyOrigin, deviceId, status: 'approved'}], pending: []}}`.

These use the **same actual synthetic IDs/path/URL** across both processes, not normalized substitutes or length-only comparisons. Whole envelopes match each other and the existing exact expected objects. Each raw complete listing string/byte buffer is independently checked for actual token, hex/base64/base64url master key, raw master key and decoded token absence. Unexpected response JSON/envelopes and legacy streams fail with fixed discard labels, not raw wire/credential/error dumps. Legacy status is checked only for its supported paused/running fields; Blood-only `queued`/`openConflicts` are not imposed on legacy.

Only after the held comparisons does the fixture resolve the new gate, await the actual **successful final legacy sync RPC**, require its revision/sequence to equal the independently observed accepted head and its last progress event to be `Sync complete.`. It checks not running, the new local bytes, empty proposal journal and absent replica/registry owners. Then ordinary SIGTERM/exit/output/daemon-owner/socket checks pass, a real socket connection rejects `ENOENT`, and persisted pause remains true. A new success may update `lastSuccess`; this case deliberately does not demand the old schedule bytes after successful legacy sync.

### Execution, ABI, safe output and cleanup

Two complete wrapper invocations passed, each with fresh pinned offline interop/preview builds and one complete fixture invocation. The first live run passed. An additional strict TypeScript check then exposed existing baseline diagnostics plus one new untyped query-row access. Only the new zero-proposal assertion was expressed as exact row-array equality instead; no runtime expectation was relaxed. The final source was rebuilt/rerun successfully. There was no failed live capture, layout/event/ABI blocker, sleep, timing retry or expectation patch.

Pinned tools, build argv, offline environment and both binary ABI/library checks are exactly the embedded paused-reopen wrapper above: Bun **1.4.2**, Blood **0.0.23**, Clang **21.1.8**, `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`, `nix develop --offline --no-write-lock-file path:.`, fresh mode-0700 build/store root, no CPU/target override. Flake and package locks remain unchanged; upstream GitHub revisions are those recorded above. Build exits 0. Each fresh binary again matches:

- Interop SHA-256: `39b7558777f12dfa88a022e519e2b95dcc6723db52cac29e7ceaf2d8f24dd412`.
- Ordinary Blood preview SHA-256: `f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.
- Final extended fixture SHA-256: `4bc7948189b8c6adb86a0e7cdda406e259b766a6051241c2b80f0c94eef01564`.
- Executed reused wrapper SHA-256: `0bc8936bef0c4f674e37d67630afc81b88372f9d9b5789ce568ad6342f6b6659`.
- Pinned Bun SHA-256: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.

Captured `readelf -h/-l` and `ldd` verify both Blood binaries as Linux x86_64 ELF64 dynamic PIE with interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`, glibc **2.44-25**, OpenSSL **3.5.8**, SQLite **3.53.3**, llhttp **9.4.3**. Separate captured checks verify pinned Bun as x86_64 ELF64 **EXEC**, with that same interpreter and glibc. No ABI error or missing dependency; not portability/support-floor certification.

The reused bwrap invocation has distinct kernel net/PID namespaces, private tmpfs `/tmp`, hidden `/home`, read-only repo/build/wrapper at original paths, empty `/sys`, private `/proc`/`/dev`, clear environment and only the pinned Bun launch. Preflight checks only `lo` and real bidirectional loopback traffic without interface configuration. The 300-second timeout is an outer hang guard only and did not fire. Offline builds and kernel-isolated runtime are separate guarantees.

Each full fixture exited 0, stderr was exactly empty, and stdout matched these **five fixed lines byte-for-byte including final LF**, without forwarding captured child output:

```text
daemon-scheduler: paired ordinary legacy/Blood held accepted-publication listings exact and credential-free; legacy released sync succeeded
daemon-scheduler: normal held accepted-publication listings exact and credential-free; drained replies unchanged
daemon-scheduler: normal paused full-sync failure retained success and schedule
daemon-scheduler: normal paused reopen retained success and schedule; transient error cleared
daemon-scheduler: exact full-pass counts 1/1/2/3/4/5/6/7/8/9 passed; idle/local/remote/retry/recovery/pause/manual/restart, real preview observer, accepted-reply cancellation, byte-identical replay and unsafe-mutation drain verified
```

Each outer invocation captured wrapper stdout/stderr and required exact `DAEMON_PAIRED_LISTINGS_PASS\n`, exit 0 and empty stderr, publishing only `DAEMON_PAIRED_LISTINGS_PASS`. No raw streams, client state or logs are retained. Fixture `finally` released any hold, stopped proxy/server and removed scratch; the wrapper required no `ns-scheduler-*` scratch and no namespace processes beyond its actual ancestor chain. After bwrap returned, it removed its owned build/store root, required absence and checked no exact owned binary/fixture argv remained on the host. Final wrapper removal and exact evidence/source checks are recorded below.

Strict TypeScript does **not** pass cleanly: a compiler-API comparison against `git show 78940e3:blood-client/interop/daemon-scheduler.ts`, using the same strict options and imported sources, required the sorted diagnostic code/message multiset to be identical: **nine pre-existing diagnostics**, no added diagnostic. They concern the pre-existing Blood-specific status extension and untyped SQLite result fields. No legacy type/runtime or old assertion was altered to hide them. Offline codehygiene exited 0 on fixture and wrapper; new dense output/argv and adjacent invariant-group layout findings were retained rather than refactoring historical test scopes. It advertised 0.8.0; no update/install. Separately selected Blood unit tests were not rerun.

### Exact wrapper reconstruction and invocation

Reuse the complete embedded `paused-reopen-wrapper-source` above, not a second harness. The following is the actual extraction/transformation (the coordinate addition exposes only a bounded validated numeric source location on failure):

```sh
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
"$PYTHON" - <<'PY'
from pathlib import Path
source = Path('blood-client/daemon-scheduler-verification-evidence.md').read_text().split('<!-- paused-reopen-wrapper-source -->\n```python\n', 1)[1].split('\n```', 1)[0] + '\n'
source = source.replace('DAEMON_PAUSED_REOPEN', 'DAEMON_PAIRED_LISTINGS').replace('ns-daemon-paused-reopen-', 'ns-daemon-paired-listings-')
source = source.replace('EXPECTED = (\n', "EXPECTED = (\n    'daemon-scheduler: paired ordinary legacy/Blood held accepted-publication listings exact and credential-free; legacy released sync succeeded\\n'\n    'daemon-scheduler: normal held accepted-publication listings exact and credential-free; drained replies unchanged\\n'")
# A failed fixture reports only a validated numeric source coordinate, never child output.
source = source.replace("    require(result.returncode == 0)\n    stage = 'fixture-stdout'", "    if result.returncode != 0:\n        frames = re.findall(rb'(?m)^\\s+at [^\\n]*blood-client/interop/daemon-scheduler\\.ts:([0-9]{1,4}):([0-9]{1,4})\\)?$', result.stderr)\n        if frames:\n            row, column = map(int, frames[0])\n            if 1 <= row <= len(Path(ROOT + '/blood-client/interop/daemon-scheduler.ts').read_text().splitlines()) and 1 <= column <= 1000:\n                stage = f'fixture-exit:{row}:{column}'\n        require(False)\n    stage = 'fixture-stdout'")
source = source.replace("            require(False)\n        require(result.stdout", "            coordinate = re.fullmatch(rb'DAEMON_PAIRED_LISTINGS_BLOCKED (fixture-exit:[0-9]{1,4}:[0-9]{1,4})\\n', result.stdout)\n            if coordinate:\n                stage = coordinate[1].decode()\n            require(False)\n        require(result.stdout")
path = Path('/tmp/nanosync-daemon-paired-listings.py')
with path.open('x') as target:
    target.write(source)
compile(source, str(path), 'exec')
print('OWNED_WRAPPER_CREATED')
PY
"$PYTHON" - <<'PY'
import re, subprocess
result = subprocess.run(['/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3', '/tmp/nanosync-daemon-paired-listings.py'], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
if result.stdout == b'DAEMON_PAIRED_LISTINGS_PASS\n' and result.returncode == 0 and not result.stderr:
    print('DAEMON_PAIRED_LISTINGS_PASS')
else:
    match = re.fullmatch(rb'DAEMON_PAIRED_LISTINGS_BLOCKED ([a-z-]+(?::[0-9]{1,4}:[0-9]{1,4})?)\n', result.stdout)
    print(result.stdout.decode().strip() if match else 'DAEMON_PAIRED_LISTINGS_BLOCKED outer-capture')
    raise SystemExit(1)
PY
```

Post-run checks executed the reconstruction prefix from this new evidence section and required byte equality with the actual executed wrapper plus both recorded wrapper/final-fixture SHA-256 values: `EVIDENCE_WRAPPER_FIXTURE_EXACT_MATCH`. They required no owned `ns-daemon-paired-listings-*` build root and no host `/proc` argv entry exactly matching the wrapper, fixture or ordinary legacy entry point; only the owned wrapper was unlinked and absence asserted: `OWNED_WRAPPER_BUILD_REMOVED_NO_EXACT_ARGV_REMAINS`. Both checks exited 0. `git diff --check` and unchanged-package/lock/pin diff checks passed. Final modified paths are only `interop/daemon-scheduler.ts`, this evidence and `FULL-PARITY-CHECKLIST.md`, unstaged.

All CLI, Client daemon, Server and release checklist gates remain open. This is a bounded single-binding, approved-connection/empty-pending-list foreground parity slice only. No mutation-RPC/disjoint-removal responsiveness, service/login/reboot, supported release/platform, mobile, full parity or cutover certification; no host settings or personal state touched.

## Blocked single unattached registration removal at clean 950c2b7

**STOPPED, not a parity result.** Started with clean `parity-cli` at `950c2b7756c013ba875ffbfaa3f66b6922b5cacf`; `git fetch origin` succeeded and fetched `origin/blood-rewrite` equaled HEAD. `git merge --ff-only origin/blood-rewrite` reported already up to date. `git diff --quiet fe20891 HEAD -- packages bun.lock package.json` passed. Production, host settings, pins, defaults and baseline packages remain untouched. No agents, staging, commit, push or goals. **t41 verified the failed draft digest and runtime artifact absence; no rerun.**

### Intended candidate scope (not observed passes)

Read the ordinary legacy dispatch and registry removal in `packages/cli/src/daemon.ts`, `connections.ts`, `sync-scheduler.ts`, the Blood coordinator sync admission/deferred-control path, `connection_remove.blood`, registry listing decoder, RPC types, and the existing scheduler/queue/owner fixtures. Legacy serializes mutations but `schedule.remove([])` waits for no attached operation; its ordinary runner holds a replica lease, not the global registry lease. Blood defers registry controls while its single worker is active; a waiting control causes sync to return exactly `DAEMON_BUSY` / `A control operation is waiting for synchronization to drain` before binding lookup. Neither static observation establishes the requested live comparison.

The candidate changes only `interop/daemon-scheduler.ts`:

- Reuses the existing synthetic private registration format from `daemon-owner.ts`, with a distinct fixed server/device identity, loopback port 1 and synthetic token; no key or binding is created for it. Seeds exclusively while daemons are stopped, with exclusive creation. One disposable record is selected per daemon; the same record is recreated only after ordinary Blood stops for the ordinary legacy handoff.
- Requires one active binding with a different server identity and zero bindings for the selected record. Checks exact full listing envelopes including the added public summary. Existing whole-envelope/credential exclusions remain.
- Adds an independent ordinary paused Blood manual publication after prior failure/reopen coverage. Preserves the earlier held-listing cancellation, frozen proposal, exact replay and apply-drain sections. Awaits the proxy's real upstream acceptance barrier; attempts removal without `force`, then creates the nonbinding-path sync probe only after the removal peer's connect and complete-write callbacks. The intended positive deferral proof is the exact control-waiting error, not an unsettled promise or elapsed time. A drained probe must instead give the exact no-binding error. No sync of the active root is submitted by the probe.
- Intended held snapshots cover complete servers/keys/connections/pending file bytes, marker, note, schedule, proposal request, ownership and remote head; intended release awaits actual successful sync and removal, verifies only the selected registration file disappears from protected files, exact listings, applied head, empty proposals and ownership release. The existing ordinary legacy held case is extended to await actual removal and changed listings before release, then actual sync success and retained active point. Its handoff schedule expectation is captured after the new successful Blood pass, not the older pre-failure timestamp.

These are **unverified assertions**, not evidence that seeding, admission ordering, removal, release or paired effects succeeded. Before integration, t41 archived the exact failed draft in the ignored `.cache/daemon-disjoint-remove-950c2b7/daemon-scheduler.ts`, verified its recorded digest, and restored the tracked fixture to `950c2b7`. Only documentation is integrated. Do not interpret its fixed success banner as observed output.

### First failed run and reporting limitation

One fresh offline build and one complete fixture invocation were attempted. No retry, expectation patch, safety-guard change or production edit followed. The only returned wrapper output was:

```text
DAEMON_DISJOINT_REMOVE_BLOCKED fixture-exit
```

Outer command exit was 1. This stage establishes that pinned builds, binary digest/ABI checks and actual kernel namespace preflight passed, but the complete fixture subprocess returned nonzero. It does **not** establish which assertion failed or that the new section was reached. Child diagnostics were captured in memory and discarded. The wrapper was mistakenly derived from the older paused-reopen wrapper without the later paired-listings validated source-coordinate extraction; consequently even a safe numeric failure location is unavailable. That diagnostic gap prevents a more concrete root-cause claim. Stop here rather than rerunning to discover it or claiming a deferral barrier on incomplete evidence. No raw credentials, state, responses or private paths were published or retained.

Exact source digests at the attempted run:

- Fixture: `c2f506fe062f1e01982645ed07fde41eb4a5f58a87260f9f8d0bfc957087ea8a`.
- Wrapper: `d0f39444e314313cd81785e47547ccd3f30887882f1304768924c1ee237205a4`.
- Fresh interop: `39b7558777f12dfa88a022e519e2b95dcc6723db52cac29e7ceaf2d8f24dd412`.
- Fresh ordinary preview: `f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.

Build cwd was `/home/firesquid/worktrees/nanosync/parity-cli/blood-client`, using the exact pinned Bun/Python/Nix/Blood paths, GitHub lock revisions, fresh mode-0700 store/build root, offline `nix develop --offline --no-write-lock-file path:.` argv, Blood 0.0.23, Clang 21.1.8, and no target/CPU overrides in the embedded `paused-reopen-wrapper-source` above. Its two fresh digests and each captured `readelf -h`, `readelf -l`, `ldd` passed the unchanged ELF64 x86-64 dynamic PIE, exact Nix glibc interpreter and glibc/OpenSSL/SQLite/llhttp checks. This is not a release ABI claim.

The actual wrapper was reconstructed from that embedded source with only the following replacements, using exclusive creation at `/tmp/nanosync-daemon-disjoint-remove.py`:

```python
source = source.replace('DAEMON_PAUSED_REOPEN', 'DAEMON_DISJOINT_REMOVE').replace('ns-daemon-paused-reopen-', 'ns-daemon-disjoint-remove-')
source = source.replace('EXPECTED = (\n', "EXPECTED = (\n    'daemon-scheduler: one unattached registration removal deferred by Blood busy barrier, completed by legacy while held; both released syncs succeeded\\n'\n    'daemon-scheduler: paired ordinary legacy/Blood held accepted-publication listings exact and credential-free; legacy released sync succeeded\\n'\n    'daemon-scheduler: normal held accepted-publication listings exact and credential-free; drained replies unchanged\\n'\n")
```

Actual invocation, from the repository root:

```sh
/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 /tmp/nanosync-daemon-disjoint-remove.py 2>/dev/null
```

The wrapper used the exact embedded bwrap argv: actual `--unshare-net --unshare-pid`, hidden `/home`, private tmpfs `/tmp` and `/sys`, private proc/dev, clear environment and read-only original-path repo/build/wrapper mounts. Preflight passed distinct kernel net/PID identities, only `lo`, empty `/sys` and real loopback bidirectional traffic, without interface configuration. The 300-second timeout was an outer hang guard, not a test assertion. The sole fixture argv was pinned Bun plus `blood-client/interop/daemon-scheduler.ts`, fresh interop and fresh preview paths. Expected output was six fixed lines (the three inserted above, then the original paused-failure, paused-reopen and full-count lines); **neither complete stdout nor empty stderr passed verification**, since execution stopped at subprocess exit.

### Cleanup and remaining blocker

The namespace wrapper returned and its private namespace resources ended. The host wrapper's `finally` removed the owned fresh store/build root and checked its absence and exact binary/fixture argv nonexistence. A separate post-return check again required no `/tmp/ns-daemon-disjoint-remove-*` root and no exact owned wrapper/fixture argv in host `/proc`; returned `OWNED_BUILD_ABSENT_NO_EXACT_ARGV_REMAINS`. The fixture has its existing hold-release/child/proxy/server/scratch `finally`, but the wrapper's successful-runtime scratch/extra-process assertions were **not reached**, so no passing inner cleanup assertion is claimed. The owned wrapper was removed after digest/reconstruction checks; no raw logs retained.

`git diff --check` passed before documentation. No follow-up fixture, unit-test, typecheck or readability run was attempted after the stop. First available blocker is a nonzero complete-fixture exit with no retained safe failure coordinate; the failing assertion/root cause remains unknown. All checklist gates remain open; no broad disjoint-attached batch, semantics decision, installed service, release, mobile or approval is included.

### Diagnostic rerun of the unchanged draft at `cd19708`

The coordinator verified the archived fixture SHA-256 above and reran it once without modifying the tracked fixture or the draft. Reconstructed the paired-listings wrapper (verified its recorded `0bc8936b…` digest), then applied these changes before running it from a fresh private directory under `/tmp`:

1. Replace `DAEMON_PAIRED_LISTINGS` with `DAEMON_DISJOINT_DIAGNOSTIC` and `ns-daemon-paired-listings-` with `ns-daemon-disjoint-diagnostic-`. Prepend the disjoint-removal success banner above to its five expected lines.
2. After the wrapper's `--ro-bind WRAPPER WRAPPER`, add `--ro-bind "$PWD/.cache/daemon-disjoint-remove-950c2b7/daemon-scheduler.ts" "$PWD/blood-client/interop/daemon-scheduler.ts"` inside the isolated runtime only. This overlays the archived source at the original module-resolution path without editing either file. Build commands, toolchain, expected binary digests and kernel namespace preflight are unchanged. Executed wrapper SHA-256: `725bb0d2d359088ace68585765026e966b8bf8e046568c85e2d093d181658b05`.
3. Invoke the wrapper with the same pinned Python, capture both streams, and accept only a fixed status label plus bounded numeric coordinates; require wrapper stderr empty. The result was `DAEMON_DISJOINT_DIAGNOSTIC_BLOCKED fixture-exit:314:7`, exit 1. The coordinate maps to the shared exact listing-envelope equality assertion in the archived draft, after reading and parsing a complete JSON line. The shared assertion has multiple callers, so the coordinate alone does not establish which listing, phase, or field differed or whether removal was reached.

A concrete fixture hypothesis to check next: the draft appends alias `disposable unattached` after `scheduler` in the expected array, whereas Blood's `daemon/rpc_connections.blood` sorts registrations by name. Legacy obtains registration order from `readdirSync` in `packages/cli/src/vault-client.ts`. This is a source-level inconsistency with that expected array, not a runtime attribution or a proposed product sorting change. Keep exact envelope validation and add fixed method/phase diagnostics before testing a corrected expectation.

The fresh wrapper directory and all `ns-daemon-disjoint-diagnostic-*` build roots were absent after exit, and the tracked fixture remained unchanged. No raw listing, credential, or child output was retained. No passing removal or inner fixture teardown is claimed.

## Ordering/diagnostic follow-up at clean `20ad667` — preflight stop

**NOT RUN / NOT INTEGRATED.** Started clean at `20ad667e2e6380fb5313628a6332744fc2c72cca`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` returned already up to date. No fetch or remote-freshness claim. Verified the archived `950c2b7` draft SHA-256 `c2f506fe062f1e01982645ed07fde41eb4a5f58a87260f9f8d0bfc957087ea8a` before copying it to ignored `.cache/daemon-disjoint-followup-20ad667/daemon-scheduler.ts`. No runtime, packages, locks, pins, defaults, host/service/mobile/release settings, agents, staging, commit/push or goals changed. **t41 checked the filename-order source, all four archive digests, unchanged tracked fixture and absence of owned build roots. No runtime rerun.**

### Source-defined order, not a product sorting change

The earlier hypothesis needs a correction: `daemon/rpc_connections.blood:37` sorts **directory-entry filenames**, not the decoded registration alias. `packages/cli/src/vault-client.ts:19` maps `readdirSync` without an explicit sort, and ordinary `daemon.ts` maps those records to public summaries. Source does not guarantee insertion order or a portable legacy directory order. Changing the alias alone therefore cannot establish the desired expectation.

The archived candidate uses valid synthetic alias `z-disposable-unattached`, lexically after `scheduler`, and retains the distinct fixed server/device IDs and exclusive noncolliding seed guards. For each listing it first requires the exact complete registry filename inventory to match the expected known public summaries. It then constructs the **expected** connections array in sorted filename order for Blood or the actual read-only `readdirSync` order for legacy, according to the respective implementation. It does not derive expectations from replies, sort responses, accept a set/length-only comparison, or discard fields. Complete HTTP status, LF/body framing, exact envelope/list content, credential exclusions and protected-file diffs remain. The paired active-binding comparison removes only the already-exactly-validated disposable server **by identity**, not a presumed last position. This is not a new runtime order guarantee.

The candidate retains the entire old fixture, positive exact Blood `DAEMON_BUSY` probe after removal write/connect, real accepted-publication gates, actual successful sync/removal awaits, legacy removal and exact changed lists **before** gate release, paused/saved state, proposal/owner/head checks, ordinary exits and cleanup. These remain **unverified candidate assertions**, not new evidence.

Fixed phase/method labels now cover every listing caller and removal publication/submission/probe/release boundaries. A top-level catch emits only `DAEMON_DISJOINT_PHASE <fixed-phase>:<fixed-method>` and sets failure status, then runs the existing `finally`. The planned wrapper accepts only an exact finite allowlist of those labels; synthetic allowlisted/unknown/trailing-data self-checks are embedded. It never forwards or writes captured child streams, raw errors, envelopes, credentials or scratch paths. The wrapper was prepared but **never executed**, so its self-check execution, sandbox/runtime phase diagnostics and teardown are not claimed as passing.

### Exact preflight outcome — stop, no live retry

Pinned Bun syntax transformation passed (`CANDIDATE_SYNTAX_PASS`). The first nonzero preflight was **`preflight-codehygiene`**, exit 1: offline codehygiene 0.5.0 reported dense-line/layout/duplicate-block findings in the inherited large fixture and wrapper, including new expected-array and identity-filter lines. No formatting/refactor retry was made. It advertised 0.8.0; nothing was updated or installed.

A subsequent read-only strict compiler-API comparison also exited 1, localized as **`preflight-typescript:TS2345:526`** in the archived follow-up candidate. Exact options are root `tsconfig.json` plus `lib = [lib.esnext.d.ts, lib.dom.d.ts, lib.dom.iterable.d.ts]` and `types = [bun]`, using the same original fixture path/import resolution for both sources through a compiler-host read override. The tracked fixture has 11 diagnostics under these options; the draft has those same 11 plus TS2345 at `expectedListings['connections.list'].connections.push(disposableSummary)`: the disposable summary's `serverId: string` is not assignable to the UUID-shaped template-literal type inferred from `randomUUID()` in the existing expected array. That push is inherited from the failed draft, not introduced by this ordering edit. This is a failed preflight comparison, **not** the earlier runtime listing failure's attribution. The 11-count here is not the earlier differently configured nine-diagnostic result.

No follow-up edit, repeated check, fresh Blood build, bwrap preflight or complete fixture invocation followed. No runtime failure phase, Blood busy result, held removal, sync result, six-line stdout, empty stderr or inner cleanup pass is claimed. Tracked fixture remains byte-identical to HEAD; candidate integration and integrated/draft identity validation are deliberately **not applicable**, since a complete pass was not obtained.

### Commands, planned ABI boundary, digests and cleanup

All commands below ran from `/home/firesquid/worktrees/nanosync/parity-cli`; scripts are inactive ignored review artifacts, not new installed tools:

```sh
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
DRAFT=.cache/daemon-disjoint-followup-20ad667
# prepare.py extracts the embedded paused-reopen wrapper, not another runtime harness.
"$PYTHON" "$DRAFT/prepare.py"
"$BUN" -e 'const source = await Bun.file(".cache/daemon-disjoint-followup-20ad667/daemon-scheduler.ts").text(); new Bun.Transpiler({loader:"ts"}).transformSync(source); console.log("CANDIDATE_SYNTAX_PASS")'
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene "$DRAFT/daemon-scheduler.ts" "$DRAFT/wrapper.py" --check --no-color
"$BUN" "$DRAFT/typecheck.ts"
# NOT EXECUTED; would build fresh offline and invoke the complete old+new fixture once:
# "$PYTHON" "$DRAFT/wrapper.py"
```

`prepare.py` preserves all embedded fresh mode-0700 build/store, digest/ABI, timeout-only hang guard, kernel net/PID/tmp/proc/sys/home/environment isolation and cleanup checks. It changes only the fixed status/prefix to `DAEMON_DISJOINT_FOLLOWUP` / `ns-daemon-disjoint-followup-`, prepends the same three disjoint/paired/normal held-listing success lines recorded above, adds the exact finite phase/method extractor, and adds a read-only bind of the archived candidate onto `ROOT/blood-client/interop/daemon-scheduler.ts` after the wrapper bind. This keeps the original module-resolution path without modifying the tracked file. No child streams are retained by the prepared wrapper. The planned six-line success contract is unchanged from the failed draft.

The **unexecuted** build argv/ABI contract remains the embedded wrapper's `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`, `nix develop --offline --no-write-lock-file path:. --command bash -ec ...`, Blood 0.0.23 / Clang 21.1.8, fresh `blood --db "$1/store" build nanosync_interop.main -o "$1/interop"` and `... nanosync_daemon_preview.main -o "$1/daemon-preview"`, with no CPU/target override. Its expected interop/preview digests remain `39b7558777f12dfa88a022e519e2b95dcc6723db52cac29e7ceaf2d8f24dd412` / `f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`. Planned `readelf -h/-l` and `ldd` checks still require ELF64 x86-64 dynamic PIE, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`, glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3 and llhttp 9.4.3. **No fresh ABI/build verification occurred in this follow-up.** Pinned Bun bytes still hash to `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`; no release/portability claim.

Retained local SHA-256 review manifest:

| Artifact under `.cache/daemon-disjoint-followup-20ad667/` | SHA-256 |
| --- | --- |
| `daemon-scheduler.ts` (unintegrated candidate) | `f3a55831a4ad3672f6c5d590631608275e3381e190e2bcb3896cf4d01b538e48` |
| `prepare.py` (exclusive wrapper reconstruction) | `77a3c11ebe4b49bd7e30794dd6f32a2d250d3d532deffab9d081cdd6dc46d443` |
| `wrapper.py` (not executed) | `9551341c366906802e39ae605b8e8b1de800e2f26c9e7315efd4743034328e96` |
| `typecheck.ts` | `8e6529d8b4fe1fefab62c54bba7577ae11706f333878f54b322ad0cc250ad210` |

Tracked `interop/daemon-scheduler.ts` and `git show HEAD:blood-client/interop/daemon-scheduler.ts` both hash to `4bc7948189b8c6adb86a0e7cdda406e259b766a6051241c2b80f0c94eef01564`. Original archive digest is unchanged. No runtime/build roots, daemon/server/proxy/listeners/leases, runtime scratch, VM or child streams were created or retained; no `ns-daemon-disjoint-followup-*` build root exists. Only inactive candidate/reconstruction/typecheck scripts remain in the mode-0700 ignored directory for t41. After review it can be removed with `rm -rf -- .cache/daemon-disjoint-followup-20ad667`, leaving the original archive untouched. Final source/lock/pin scope and `git diff --check` are checked separately; no fixture or preflight retry.

Only this evidence and the checklist were integrated from the preflight attempt. No runtime result applies to that attempt.

## Verified single unattached removal at clean 72ff837

Both ordinary daemons used the same disposable active binding, with a separate synthetic registration that had no attached replica, key, or pending work. Blood returned the exact control-waiting `DAEMON_BUSY` error on a nonbinding-path sync probe after the removal request was submitted. The same probe before/after drain returned the exact no-binding failure. While the real upstream-accepted publication reply stayed held, registry/key/binding/pending files, schedule, proposal, owner records and remote head remained unchanged. After release, Blood returned the accepted sync revision/sequence and removed only the unrelated registration. Legacy removed its equivalent registration and returned the updated listing **before** reply release, while the original binding was still running and the proposal and replica owner remained unchanged. After release, legacy also returned the accepted sync revision/sequence. Both applied heads and empty proposal journals matched; the active binding and other protected files survived, pause remained set, and shutdown/ownership/socket cleanup passed. The removal response says local only; no remote revocation or attached-batch behavior was exercised.

### Preparation, exact invocation and cleanup

From the same Linux checkout and pinned tools described above, copied the three archived sources from `.cache/daemon-disjoint-followup-20ad667/` to fresh mode-0700 `.cache/daemon-disjoint-run-72ff837/`, checking the archived digests. Added only `as const` to the disposable `serverId` literal (no emitted runtime change) and changed the old archive directory reference to the new one in `wrapper.py` and `typecheck.ts`. No expectation, guard or production behavior changed relative to the ordering draft. Strict diagnostics returned exactly `STRICT_TYPESCRIPT_IDENTICAL_BASELINE 11`; this is not a clean TypeScript or codehygiene claim. Prior readability findings remain recorded; codehygiene was not rerun.

```sh
DRAFT=.cache/daemon-disjoint-run-72ff837
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
"$BUN" "$DRAFT/typecheck.ts"
"$PYTHON" "$DRAFT/wrapper.py"
```

Both commands were run with stdout/stderr captured, allowing only the fixed status lines. Fixture SHA-256 `1bcf2b4122fd99e9e4093d8bb663f5ed8cb484b5086ca073fc0865c18b4d08f2`; draft wrapper `15bf6031fe35222878594b625a67428b8eab2cfe07e346517799d7754ca07dfa`; typecheck `7cd340933803e127f96b2e25c190143bafcc063a8b813b88b180c8063ae2d081`. After the overlay run passed, copied the candidate byte-for-byte to `interop/daemon-scheduler.ts` and reran with the same wrapper minus the candidate overlay bind, saved in a fresh owned directory (wrapper digest `990add380d28154ad48283845b152ce13b6714042bf052c724aaedd453f0ade3`). A first attempt to launch the integration command hit a Python quoting syntax error before any operation; the corrected command ran the one integrated fixture invocation.

Each actual run rebuilt both pinned offline Blood targets, checked the two exact binary digests and x86-64 ELF64 Nix glibc ABI above, and validated the fixed-label extractor self-checks. Both passed the kernel loopback/PID/tmp namespace preflight and complete six-line fixture oracle: the three banners documented in the initial draft wrapper and the existing paused failure, paused reopen and exact count banners. Each returned only `DAEMON_DISJOINT_FOLLOWUP_PASS`, exit 0 and empty wrapper stderr; fixture stderr was empty. Wrapper assertions verified exact expected output, no scheduler scratch or extra namespace processes, removal of the fresh build/store root and no surviving exact owned binary/fixture argv on the host. The temporary tracked-source wrapper directory was removed and its absence checked. No raw child output or usable fixture state retained. `git diff --check` passed.

This confirms a responsiveness difference for **one unrelated unattached registration** in the tested foreground workflow. No behavior change or user approval of the difference; attached/disjoint batches, removal failure/rollback during active sync, installed service/reboot and release support remain open.

## Attached two-root removal preflight stop at clean 260334f

**BLOCKED before build/runtime.** Started at clean `260334f` in `parity-cli`.
No fetch, merge, agents, goals, staging, commits, push, installation, mobile or
host/service changes. Read the complete scheduler fixture, existing unattached
removal result and registry/replica lease-split blocker, Blood
`connection_remove.blood` and public serializer, and legacy removal, scheduler,
RPC and binding code. The existing lease authority blocker was not changed or
worked around.

Static existing behavior agrees for this proposed paused/drained case:
nonforce removal of an attached registration returns `CONNECTION_IN_USE`,
`Vaults remain attached; disconnect them or explicitly use --force`, exit 2.
Forced removal takes registry and all attached replica ownership before cleanup;
it preserves plaintext and saved keys, removes markers/bindings and the known
journal/cache files, and retains replica directories. The success result is
`{serverId, removed: true, remotelyRevoked: false}`. These are source observations,
**not newly observed RPC results**. Blood status additionally exposes `queued`
and `openConflicts`; the legacy status serializer does not.

Prepared a test-only `--attached-removal` branch in the existing topology, leaving
the no-option fixture intact. Intended to run ordinary legacy then ordinary
Blood against two disjoint roots on the same selected real enrolled server,
with acknowledged pause followed by completed explicit full sync for each.
The registered/keyed control explicitly copied the fixture's enrolled credentials
under another local registration ID; it was not claimed to be another remote
device enrollment. Planned assertions covered whole public refusal/success/list/
status envelopes, unchanged records after refusal, empty proposals and released
owners, baseline forced cleanup, identical plaintext bytes/modes, retained keys
and control registration, and a successful control vault listing after removal.
No held lease, active removal or additional restart case was included.

The first captured strict comparison did not return its expected fixed success
oracle. One diagnostic-only invocation of the same checker confirmed comparison
failure (exit 1); no candidate fix or runtime retry followed. The checker used
installed TypeScript, repository strict options plus ESNext/DOM/Bun libraries,
and compared sorted `(filename, code, message)` diagnostic multisets for
`git show HEAD:blood-client/interop/daemon-scheduler.ts` versus the candidate.
Captured diagnostics were discarded, not forwarded or retained. No safe source
coordinate or individual diagnostic was recovered; the exact type error is
unlocated. This is **not** a clean strict-TypeScript claim or a claim that the
candidate ran.

Discarded candidate SHA-256:
`86a84cc6fd48d1bbe72b16dffa70dab9ffc48585475fa89cd5260485c72cbe8a`.
Discarded checker SHA-256:
`02bf3ba5e13cb031ab58336e380d3cd1265945a7da8938a6b9ef83f9aa0a91fd`.
Restored the tracked fixture exactly to HEAD and removed the owned ignored
checker directory. Only this evidence and the checklist note remain changed.

**Not reached:** pinned offline build, fresh ELF/library ABI checks, real bwrap
network/PID/private-tmp preflight, focused runtime, readability gate and t41
replay. No runner/binary, build/store, daemon, server, proxy, lease, socket or
runtime scratch was created, so there is no runtime-cleanup pass to claim or
replay artifact to retain. No broad suites were run. The previously verified
unattached-removal result remains separate. All parity/release gates stay open;
attached idle/paused multi-point removal is still unverified.
