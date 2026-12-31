# Bounded DAEMON scheduler verification

Latest slice: [normal full-sync failure at clean `8fa4508`](#normal-full-sync-failure-at-clean-8fa4508). The earlier clean `395d7d4` verification below remains separate historical evidence.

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
