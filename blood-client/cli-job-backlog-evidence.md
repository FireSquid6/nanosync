# t41 — bounded scheduled-callback backlog policy at `03bc547`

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
