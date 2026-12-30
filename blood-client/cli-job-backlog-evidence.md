# t41 — bounded scheduled-callback backlog policy at `03bc547`

Current continuation: [first real snapshot integration from `4307122`](#runtime-snapshot-integration-from-4307122).
The policy-only results below remain historical; the new section describes runtime wiring.

## Disposition

Production-independent first implementation slice; **ordinary serial runner unchanged**.
Clean isolated `/home/firesquid/worktrees/nanosync/parity-cli`, branch `parity-cli`:
`git fetch origin blood-rewrite` succeeded, `git merge --ff-only origin/blood-rewrite`
reported `Already up to date.` HEAD/origin both
`03bc547c78fb225842b4394c5e59ea0c0d7ce00c` before edits.
Parent `mac-mini/t41` independently reviews/verifies/integrates. No active goal
contract amendment, checklist closure or platform-gate pass is claimed.

## Policy and reporting boundary

`cli/jobs_backlog.blood` contains a private, owner-only state transition, not a
runner, worker or I/O adapter. Each selected job gets its own state:

- Offer only **actual callbacks** returned by `take_job_cron`. First becomes pending;
  further callbacks while pending increment `skipped`, retaining exactly one pending.
  Jobs do not share slots or counters. Running subprocess count is not this slot.
- After held I/O completes and its result is consumed, the owner takes one
  `JobCronBatch { pending, skipped, saturated }`. This is the **structured reporting
  boundary**: skipped counts surface alongside at most one admission candidate,
  then reset. There is no catch-up loop or replay of skipped callbacks.
- Counts are exact through `u64.MAX`; further increments retain MAX and set
  `saturated` (meaning **at least MAX**, not an exact total). Reporting resets both.
- Stop cancels any pending occurrence and counts it as skipped once. Repeated stop
  is idempotent; subsequent offers cannot produce a candidate or inflate counts.
  After held completion drains/discards, take the final batch even with no candidate
  so shutdown skips surface before child stop/reap/release.
- Reporting does **not** grant permission to start. The sole owner must discard
  any taken candidate on stop and call fresh `start_job` admission: exact approval,
  interruption, current lease heartbeat, approval again, interruption, then start.
  Admission rejection/failure remains its own error, not a skipped-counter increment.

These are per-report, in-memory counts of suppressed **observed callbacks** and
stop cancellations. They do not invent civil occurrences that the existing timer
already omits when owner service itself stalls, measure elapsed seconds, persist
across crashes, or promise report delivery after output failure. **No live CLI
message/JSON field was added**; an eventual integration must publish these batches
through diagnostics and preserve output-failure cleanup. It must separately verify
asynchronous admission, late/stale result rejection and real drain/join.

## Deterministic checks

Five new tests use the real `job_cron_timer`/`take_job_cron` implementations with
`std.sys.Clock.Test`; no real-time sleeps or elapsed-time deadlines:

- Five serviced recurring callbacks retain one and report four skipped once; a
  separately timed one-shot job is consumed independently while the first waits.
  Fresh later callback is admitted as a new candidate, not a catch-up burst.
- One-shot exhaustion and a delayed recurring service yield one callback each;
  unobserved ticks are explicitly not counted/reconstructed.
- Exact MAX, overflow saturation, report reset, stop cancellation/idempotence and
  offers after stop are checked directly.
- Existing `HeldRunnerSnapshot` explicit ticket/completion barrier and
  `JobRunnerIo.Scripted` from `jobs_run_tests` hold three real timer callbacks
  without admission. Wrong-ticket completion cannot unblock it; completion/result
  consumption yields one candidate and two skips. All six actual `start_job`
  admission boundaries cover pre/post approval failure, heartbeat failure,
  interruption before/after heartbeat, and accepted fake child ownership.
- Stop before/after modeled completion discards the result, reports three skips
  including cancellation, and has zero scripted starts. Accepted fake children
  are killed/reaped before release. Existing serial manual/file dispatch,
  synchronous heartbeat, read failure and output-failure tests remain passing.

The older local capacity-stop fixture remains explicitly historical; it is not
the approved policy or a production implementation. No actual synchronous read
is suspended by these barriers; no worker, concurrent service or transport is tested.

## Exact results and reproduction

Linux x86-64; Blood `0.0.23` (`304e45c1`, store `ce5d0f30`), existing pinned
project Nix shell, offline. Private retained OUT:
`/tmp/ns-parity-cli-03bc547-backlog.mgwVHl`.

| Gate | Exact final result | OUT log |
| --- | --- | --- |
| CLI tests, default engine | **69 passed**, 0 failed/skipped/refused | `final-test.log` |
| Backlog/owner/timer tests, native engine | **29 passed**, 0 failed/skipped/refused | `final-native.log` |
| CLI check | Exit **0** | `final-check.log` |
| CLI lint | Exit **0**, **0 findings** | `final-lint.log` |
| CLI build | Exit **0**, not executed/installed | `final-build.log` |
| Diff/index/runtime-source scope | Passed | `scope.log` |

From checkout root, choose a fresh OUT:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=$(mktemp -d /tmp/ns-parity-cli-03bc547-backlog.XXXXXX)
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
cd blood-client
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_backlog_tests.blood cli/jobs_run_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

An initial lint run correctly rejected unwired public exports and unmarked value
structs. Kept this slice private and marked value snapshots `Copy`; all final gates
above were rerun. No suppression or production wiring was added. Codehygiene does
not support Blood; its skill was read, Blood lint/manual small-diff review used.
Read CLI instructions, Blood guide/effects/testing, baseline/checklist, job docs,
prior serial/barrier/timing and arm64 evidence, ponytail and reporting instructions.

## Limits and cleanup

Only backlog code/tests, owner-seam tests, this evidence and the running
[Linux-agent handoff list](LINUX-AGENT-HANDOFF.md) changed. No native process/clock,
crypto, authentication, transport, server/daemon/mobile, tooling, pins, defaults,
other agents, staging, commit, push or goal changes. No new dependency installation.
No actual job, listener, CLI runtime, VM or background worker was launched.

Removed the private Blood store, unexecuted build and temporary OUT pointer;
only logs remain in OUT. No checkout `.blood`, node_modules or installed prefix
was created. No owned runtime remains. After parent review remove:
`rm -rf -- /tmp/ns-parity-cli-03bc547-backlog.mgwVHl`.

Not rerun: full workspace, TS differentials, command/PTY/installed-prefix matrix,
live I/O/jobs, native process/deadline tests, release/installers or other platforms.
Linux arm64 build **and** installed runtime remain blocked as linked in the handoff;
macOS remains separate. This slice is not evidence of live blocked-I/O behavior.

## Runtime snapshot integration from `4307122`

### Disposition and ownership

First **real production integration** of the approved backlog, limited to one
read-only main-loop filesystem snapshot. Isolated branch `parity-cli` started clean
at pushed `4307122`. `git fetch origin` succeeded; there is no remote `parity-cli`
branch, so that initial merge target was rejected without changes. The correct
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.`
No staging, commit, push, goal, delegation or unrelated runtime changes.
Parent `t41` reviews/verifies/integrates; no parity checklist closure is claimed.

`jobs_run.blood` now wires `LiveJobSnapshotWorker` and `LiveJobRunnerSnapshot`
into the actual `run_jobs_owner` loop. Startup approval/snapshot/claim stay serial
and still precede schedule arming. Only the later snapshot runs on a dedicated
`std.sys.Thread`. Its input is an owned root string; its output is exactly one
`Result<Map<str, str>, Failure>`, transferred by consuming the linear join handle.
There is no external completion queue, reusable ticket, cached permit, detached
work or second snapshot slot. Snapshot traversal/security and native code are unchanged.

While the worker is held, the owner only checks interruption, reaps existing
children, offers actual `take_job_cron` callbacks to per-job backlogs, and waits
using the existing timer-aware 25 ms cap. It cannot request HTTP, poll, approve,
heartbeat, admit or start from this wait transition. A failed spawn stops rather
than silently falling back to an owner-blocking read. Caller thread authority is
forwarded; the runner does not override a denied thread provider. `jobs.blood`
only forwards the added `Threads` requirement; `main` already holds it.

Every ordinary failure/stop path joins the owned thread **before** backlog
cancellation diagnostics and existing child stop/reap/lease release. Owner errors
are retained across join; worker failures are not successful empty snapshots.
Interruption is checked again after join before exposing the result. With no
external result-delivery API, stale/duplicate delivery is structurally unavailable.
The owner consumes/publishes the exact map once, performs existing file dispatch,
and then drains at most one cron candidate per job using unchanged `start_job`
checks: exact approval/binding, interruption, current-lease heartbeat, approval
again, interruption, native start. Manual-before-file ordering and the one-second
**post-work** poll cadence remain intact; coordinator/admission waits remain serial.

Skipped **observed callbacks** now use established `diagnostic` output, once per
batch/job. Exact counts, `at least MAX` saturation, and `including 1 canceled
pending callback` are distinct. Stop reports even without an admission candidate.
No missed civil ticks are inferred, persisted or replayed. Reporting failure cannot
prevent existing cleanup; as before, failed output cannot guarantee delivery.

### Pinned compiler/service verification

Blood **0.0.23**, compiler `304e45c1`, store `ce5d0f30`, existing offline pinned
Nix shell, Linux x86-64. Retained evidence OUT:
`/tmp/ns-parity-cli-t41-snapshot.Rdh1Yd`.

- `services.log`, `snapshot-mechanism.log`, `threads.log`, `thread-map.log`:
  inspected pinned declarations/implementations, not newer online API assumptions.
  `std.os.Libc`/`FdAtSys` are explicitly shareable thread-safe services; snapshot
  descriptor methods require only libc, open their own descriptors/cursors, and
  close them on structured exit. No owner descriptors/maps cross threads.
- `std.sys.Thread.spawn` promises a dedicated OS thread or a returned failure,
  with no pool-style inline fallback; `Thread.join` consumes/reaps its linear
  handle and returns the owned result. `PoolTasks` can run inline under resource
  exhaustion, so it was not used for this boundary.
- A temporary read-only native probe passed (`probe-check.log`, `probe-native.log`),
  then was removed. The compiler correctly refused a stateful provider forwarded
  into a dedicated thread (`thread-tests-6.log`, `worker_violation`). Final design
  instead keeps the factory owner-side; test state is explicitly moved through
  `HeldSnapshotRequest`/`Shared`, and released inside the worker. The production
  worker reaches only the existing read-only snapshot and stateless libc provider.
  No unsafe cast, FFI shim, runtime-internal thread API or suppression was added.

### Actual production transition tests

Nine additional deterministic tests exercise the real owner/snapshot/timer/backlog
transitions, not another copied runner. Dedicated native workers are genuinely
held by explicit shared-state barriers; only the owner advances `Clock.Test`.
There are no wall-clock sleeps, host clock changes, elapsed-time correctness
assertions, sockets/listeners, real job starts or native signal/process tests.

- Three actually serviced recurring callbacks retain one and report exactly two
  skips. Manual start precedes the held snapshot; no admission occurs inside it;
  one file create precedes one checked cron start after consumption.
- The next destructive poll occurs exactly at fake 4000 ms, one second after
  snapshot/file work completed at 3000 ms. A second separately joined snapshot
  with the same exact files produces **no second diff/file start**. Captured stderr
  checks all start/skip messages and single-report ordering exactly.
- A recurring timer and an independently exhausted one-shot retain separate
  pending candidates and counts during the real held worker. A later exact
  identical result yields no changes and no duplicate candidate.
- Stop before completion joins/discards without admission. The callback at the
  final advanced-but-unserviced tick is **not** counted. Stop immediately after
  completion also discards without file/cron admission and reports cancellation.
  Captured output distinguishes two versus three observed/canceled counts.
- Held read failure, owner reap failure, and thread denial fail closed, with
  existing child stop/reap/release order after drain. Fresh file admission rejects
  either approval check, heartbeat failure, and both interruption checks after
  the actual held result; accepted starts retain existing fake child ownership.
- Exact diagnostic text covers saturation and cancellation. Broken-pipe reporting
  cannot prevent child cleanup/release. Existing startup, serial trace/admission,
  output-after-accepted-start, historical barrier and timer tests still pass.

Historical `HeldRunnerSnapshot` tests remain labeled simulations. Their old capacity
fixture is not the production policy. The old synchronous-trace tests use a small
synchronous snapshot adapter; new held-worker tests use the **actual live snapshot
owner adapter** with only read-worker creation replaced by an explicit-barrier factory.
Native worker tests were repeated three additional times, without timing sleeps.

### Exact final gates and reproduction

| Gate | Final result | OUT log |
| --- | --- | --- |
| All CLI tests, default engine | **78 passed**, 0 failed/skipped/refused | `final-test.log` |
| Owner/backlog/timer tests, native | **38 passed**, 0 failed/skipped/refused | `final-native.log` |
| Owner tests, native, three repeats | **24 passed each**, 0 failed/skipped/refused | `repeat-native-{1,2,3}.log` |
| CLI check | Exit **0** | `final-check.log` |
| CLI lint | Exit **0**, **0 findings** | `final-lint.log` |
| CLI build | Exit **0**, binary not executed/installed | `final-build.log` |
| Whitespace/index/scope/cleanup | Passed | `scope.log`, `cleanup.log` |

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-snapshot.XXXXXX)
cd blood-client
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Blood lint/manual small-diff review used; codehygiene's skill was read but its
supported languages do not include Blood. Compiler-guided iteration corrected
service authority, companion privacy, explicit Vec types, multi-error retention
and one redundant scalar copy; no lint suppressions or dependency changes.

### Limits and cleanup

A blocked kernel filesystem call is not forcibly canceled: stop deliberately waits
for the snapshot to return and joins it. Thus a stuck filesystem can delay shutdown;
this slice does not promise a bounded drain timeout or make filesystem enumeration
an atomic point-in-time view. Snapshot identity/fresh approval checks are unchanged.
Timer service can still stall during serial coordinator/admission/file-dispatch
work; no broader async admission, HTTP/poll/lease/approval overlap is claimed.

Only CLI runner/caller/backlog comments/tests and evidence/handoff changed. No native
process/signal/security, dependency, pin, default, transport, server/daemon/mobile,
installer, host clock or other-platform changes. No real CLI job/runtime/listener
was launched; only owned compiler/test subprocesses and joined read-only test workers.
Removed the private Blood store, unexecuted binary and temporary OUT pointer;
retained logs only. No checkout `.blood` or installed prefix was created. Parent
may remove `/tmp/ns-parity-cli-t41-snapshot.Rdh1Yd` after review.

Not rerun: full workspace, TS differential/live I/O or jobs, native process/deadline,
command/PTY/installed-prefix/release matrix, Linux arm64 or macOS. Their existing
gates remain separate; this is not broader platform or full CLI parity closure.

## Periodic heartbeat feasibility at `03ce204` — blocked for t41

Started clean at `03ce204504eedc50481bb3413f1bc5bfc3ef0517`; no fetch,
merge, staging, commit, push, goal or other agent. Read Blood/ponytail skills,
CLI instructions, the snapshot implementation/tests and preceding snapshot/live
evidence. Installed Blood reports **0.0.23**, compiler **304e45c1**, store
**ce5d0f30**. This is a source-level feasibility result, not a worker/test pass.

**Stopped before implementation:** forwarding the existing shareable HTTP service
into a dedicated worker does not preserve arbitrary caller-installed cancellation
state. The current CLI-only API cannot capture that state, and this task prohibits
changing transport/provider defaults or cancellation. No alternate runner or
additional simulated HTTP proof was authored.

Exact checked-in evidence for independent verification:

- `cli/main.blood:143-146` supplies `nanosync_http_curl.Curl` to the CLI.
  `cli/jobs.blood:45-53` calls existing `post_json` with **5000 ms**, unchanged
  endpoint/body/auth/vault handling and failure mapping. `cli/jobs_run.blood`
  currently executes the periodic heartbeat and following destructive poll
  synchronously through `JobRunnerIo.request`.
- `http/http.blood:3-12` declares `Native` shareable, but explicitly documents
  **thread-local borrowed descriptors**. Its `cancel_fd` and `peer_fd` operations
  are setters only; there is no capture/getter or request-scoped cancellation
  input. `http-curl/curl.blood:11-16,23-25` forwards them to the C ABI.
- `http-curl/http.c:23-42` initializes each thread's `cancel_fd` and `peer_fd`
  separately to **-1**. The progress callback reads those thread-local slots.
  A newly spawned thread does not inherit the owner's configured slots merely
  because the Blood service is shareable.
- `http-curl/http.c:182` checks cancellation before request initialization;
  `:222-225` preserves the passed timeout, sets `NOSIGNAL`, and disables progress
  when both current-thread descriptors are negative. Moving a request from an
  owner with either descriptor installed to a fresh worker therefore changes
  both the initial cancellation check and ongoing progress cancellation.
- `daemon/worker.blood:34-35` explicitly installs/resets its known cancellation
  descriptor inside its worker. This is evidence of the existing required
  mechanism, not authorization to reuse/change daemon behavior. The CLI runner
  has no equivalent known descriptor input to transfer.

Important qualification: the ordinary standalone CLI entrypoint does **not** set
these HTTP descriptors; repository caller search finds no such setter in `cli/`.
For that particular default execution, both owner and fresh worker slots would
be disabled. This report does **not** claim that ordinary CLI invocation currently
loses an enabled cancellation descriptor. The unresolved requirement is unchanged
caller-supplied HTTP service/cancellation: public `run_jobs` and `job_command`
accept `nanosync_http.Native`, without a disabled-cancellation precondition.
Shareability proves availability across threads, not TLS-state inheritance.
Assuming disabled slots, resetting them, or substituting a provider would narrow
that existing contract rather than demonstrate preservation.

No runtime/test code changed. Existing one-operation snapshot ownership, stop/join,
approval/admission/lease behavior, counts and serial HTTP paths remain untouched.
No network, credentials, jobs, process-start fixture, compiler/test build or new
simulation ran. Documentation whitespace/scope/index checks only; previous test
counts above were **not rerun**. Parent `t41` independently verifies this blocker;
no parity checklist closure is claimed. Resumption requires resolving how the
existing HTTP cancellation context is preserved without violating the authorized
boundary, rather than silently treating shareable service authority as that proof.
