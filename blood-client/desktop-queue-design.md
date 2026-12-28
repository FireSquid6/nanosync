# Active-pass Queue Sync: historical investigation at `5a7c5c7`

**Superseded by the coordinator/one-worker implementation described in
[desktop-queue-evidence.md](desktop-queue-evidence.md).** The reproduction and
proposal below remain historical evidence of the implementation before that change.

**Not implemented or certified.** The real native daemon cannot currently expose
an active pass to the desktop or coalesce control requests received during it.
This checkpoint changes documentation only. Second-launch focus is separate and
untouched. No scheduler, locking, status, persistence, cancellation, production
routing/defaults, dependency or goal changes were made.

## Reproduced, not inferred from desktop state tests

Owned ADM workspace: `n-nanosync-queue-investigation`, private directory
`/tmp/awi-1000/n-nanosync-queue-investigation`, 1280×900. Native binaries were rebuilt
from this checkout in the desktop Nix SDK. Real Blood owner/CLI commands initialized
a disposable Blood server, enrolled/approved a device and linked one populated
root. It was paused after a successful real sync; the control socket was 0600.
All native launches ran through ADM; no host display, services or user manager.

An external Python HTTP proxy forwarded to the **real Blood server**. A threading
event held one actual `/v1/head` response after receiving it from that server.
There were no daemon/server/UI test hooks, fake status or modified executables.
The barrier was released explicitly, not by a sleep or elapsed-time assertion.

While this actual full pass held both registry and replica ownership:

1. Wrote a real `status` RPC and two additional same-root `sync` RPCs to the private
   socket. The event-barrier snapshot recorded none of their replies completed.
2. Clicked desktop Refresh. Inspected screenshot `03-active-pass-refresh-blocked.png`
   shows **Working**, the prior **Paused** snapshot, and no Queue Sync action.
   This is stale displayed data during refresh, not a claimed current running state.
3. Released the HTTP response. The active request completed; the status reply was
   `running:false`, `paused:true`, error null. The two pending requests then ran
   separately. All three sync requests succeeded with the same revision/sequence.
4. Observed **three distinct full-pass registry leases at real HTTP entry**:
   the active pass plus two full passes, **not** one shared follow-up. The proxy
   retained read descriptors to observed owner files to prevent inode reuse from
   confusing that count. These are observations of existing ownership, not newly
   added counters or hooks. A paused, unchanged root excluded watcher/poll runs.
5. Inspected `04-after-release.png`: healthy paused status and **Sync Now**, not
   Queue Sync. Source plaintext was byte-identical. No enables or retries were
   used to manufacture a running state or coalesced result.

Ignored artifacts: `desktop/.blood/evidence/desktop-queue-investigation/`.
`held.json`, `result.json` and `finished-controller.json` retain ordered events,
actual replies, the lease count and preservation assertion. All four retained
screenshots (`01`–`04`) were opened with the image-capable read tool. Their contents
are disposable identifiers/paths, ordinary fixture filenames and public status.
This reproduces a missing capability; it is **not a passing once-only GUI test**.

The first proxy implementation omitted required object-response metadata headers,
causing a preparation sync to fail. Only the disposable proxy was fixed to forward
those headers. The exact owned daemon/server/proxy processes were stopped, and
**the same client/server state and journal were retained**. Restarting the real
services and explicitly syncing succeeded before this walkthrough. There was no
state reset, native error suppression or production change. The earlier failed
preparation is retained as `initial-proxy-failure.json`, not counted as a pass.

## Why a thread or a status-only patch is insufficient

| Boundary | Current dependency |
| --- | --- |
| `daemon/foreground.blood:31–69,74–115` | One foreground executor drains real I/O before accepting a control peer; explicit sync drains inline too. A proxy delay blocks acceptance, not just completion. |
| `daemon/bound_run.blood:8–54` | Dispatch takes a mutable scheduler, checks its token, runs I/O **under both registry and replica leases**, then applies/persists scheduler completion. It cannot simply be moved to a worker while borrowing the same scheduler. |
| `daemon/binding_status.blood:4–35`, `rpc_status.blood:137–151` | Status reacquires the registry and every replica owner before opening journals. Even after offloading I/O, an active worker owns those gates; acquisition fails Busy, including for the same process. Removing the checks or treating failure as zero would weaken guarantees. The global registry gate also blocks counts for other points. |
| `daemon/foreground_sync.blood:3–41` | A single `waiting` token and `ForegroundState.remote_error` assume inline draining. There is no retained peer/subscriber set or per-token error association. Accepting more peers without fan-out can lose replies or mix errors. |
| `desktop/client.blood:162–186` | Refresh reads connections, bindings, then status serially. A separate running-only status endpoint would not rescue refresh if earlier list calls remain blocked, nor provide safe selected-folder actions. |
| `daemon/foreground.c:13–18`, `http/http.c:25–29` | Enrollment peer cancellation is process-global in the foreground shim; HTTP cancellation descriptors are thread-local. A new I/O thread must explicitly install cancellation and must not inherit another caller's disconnect as shared-sync cancellation. |
| Binding mutation/removal | Disconnect, repair and connection removal assume synchronous active-work exclusion and hold registry/replica locks. Running them concurrently and allowing Busy to masquerade as completion is not draining. |

A mutex around today's entire dispatcher merely moves the stall. Sharing a
mutable scheduler during I/O introduces races. Releasing the registry early
requires a new binding/replica lease handoff design. Reading locked SQLite without
ownership, omitting counts so today's desktop silently defaults them to zero,
or replaying old counts without a freshness label are not safe substitutes.

**Scope blocker:** genuine control-loop/worker separation, token subscriptions,
shutdown joining and an honest conflict-status contract are required together.
This crosses the daemon adapter, RPC/CLI presentation and desktop decoder/view;
it is larger than a small desktop/status checkpoint. Existing pure scheduler
semantics already coalesce correctly and should not be rewritten to hide the host
gap. There is no missing tool or reason to relax a security/durability gate.

## Smallest safe next design (proposal, not implemented)

Keep one real I/O worker, **not** a pool of competing registry owners:

1. A coordinator exclusively owns `Scheduler`, `ScheduleStore.File`, watcher
   events, token validation and all completion persistence. Split bound I/O from
   `complete_head_dispatch` / `complete_run_dispatch`; move owned immutable work
   and typed completion records across maintained Blood thread/channel APIs.
   Workers never mutate the scheduler or save the schedule. Dispatch order and
   timestamps remain explicit; no mutex is held across I/O.
2. The worker retains **today's full registry + replica lease lifetime**, marker,
   registration/device, key, same-filesystem, database and ignore checks. Before
   releasing a lease it completes/drains local mutations exactly as today. Do not
   add parallel full passes that race the global registry owner.
3. Accept/read peers only through the current private listener, UID checks and
   bounded parser. Retain bounded owned peer subscriptions by `sync_now` token;
   fan out one Resolve/Reject to all subscribers. Disconnect unsubscribes only,
   never cancels shared work. Replace the one global explicit-sync remote error
   with per-operation sanitized protocol code/status, without server diagnostics.
   Handle subscriber/resource exhaustion explicitly; do not grow an unbounded
   waiter list. Preserve existing HTTP/RPC size and deadline limits.
4. Serve genuine scheduler status and validated read-only connection/binding
   listings without acquiring a worker-owned journal lease. Serialize/defer
   registry mutations until the worker has drained; retain all original locks
   during their transaction. Pause/resume still persist before acknowledgment;
   stop/uncertain persistence prohibits further dispatch.
5. **Make unavailable conflict observations explicit.** Recommended contract:
   during a worker-owned registry lease, return a distinct unavailable/refreshing
   conflict-count representation, not `0` or a silently current cached number.
   Idle counts still use all current locks. Update CLI output, desktop decoding,
   totals and labels together; preserve compatibility with older responses that
   omit the extension. The exact representation/backward-compatibility choice
   needs agreement before implementation. Today's `Point.openConflicts: u64 = 0`
   cannot represent this safely.
6. Expose a genuine `queued` scheduler observation for users and render it
   distinctly from `running`. Existing NDJSON progress framing can acknowledge
   actual manual-sync admission/queuing to CLI users **after** `sync_now`, without
   changing final result semantics. These must be useful production feedback,
   not test-only methods, clocks, counters or fake running modes. They also give
   deterministic public barriers for the integration tests below.
7. Shutdown stops admission, calls scheduler `stop`, rejects queued subscribers,
   requests HTTP cancellation on the worker's installed descriptor, and records
   cancellation acknowledgment **separately** from operation completion. Finish
   local filesystem/SQLite mutations and join the worker before releasing owner,
   socket or cancellation pipe. Enrollment's peer cancellation must remain local
   to enrollment. Preserve uncertain-publication journal bytes for exact replay.

Do not alter the scheduler's one queued token/manual-upgrade behavior, pause
rules, completion-based next poll, equal revision+sequence skip authority,
60-second recovery boundary, restart full scan, removal drain, stale-completion
checks, or save-before-memory/public-success ordering.

## Exact test plan for that design

Seams are the existing public scheduler, daemon RPC/native host, CLI result
stream and desktop state/native window. No tests against unlocked SQLite or
production test hooks; clocks/completions are supplied explicitly. Implement one
failing seam test then its smallest implementation, rather than all tests first.

1. **Coordinator/subscription test:** start a paused point; gate real work via a
   channel/event at the I/O boundary. After active admission, admit two manual
   requests, awaiting actual admission events. They share one queued token, not
   the active token; no final reply occurs at admission. Complete active then
   queued work explicitly. Both queued subscribers get one identical final
   result; exactly two I/O dispatches, no third. A disconnected subscriber does
   not cancel; wrong/duplicate token completion is rejected. Repeat with active
   failure and per-token sanitized remote failures to catch misattribution.
2. **Normal daemon RPC regression, not stepped interop:** use the external proxy
   against a real native Blood server and a paused, unchanged root. Gate an actual
   head response under the unchanged registry/replica leases. Await both queued
   admission events before release. Status and connection/binding lists must
   reply while held, with genuine running/queued state and explicitly unavailable
   conflict counts. Release; all results fan out, exactly two full-pass leases
   occur at real HTTP entry, source bytes and pause flag remain unchanged. Do not
   substitute publication counts: unchanged full passes do not publish.
3. **Own ADM:** after real readiness/IDLE, select the folder during the gated
   external pass. Inspect **Syncing / Queue Sync** screenshot; Cancel queues
   nothing. Reopen consent and Confirm once; await real public queued status
   (the GUI is the only queued submitter), then release. Inspect completion and
   persisted paused state. Assert active + exactly one full follow-up, no third;
   refresh/reopen sees the real daemon. Include unavailable-conflict rendering,
   old snapshots, no fabricated zero totals and stale-target rejection tests.
4. **Locking/mutation:** during the real gated pass, original owner records stay
   live and external owners fail to acquire them. A concurrent removal/repair/
   disconnect cannot mutate marker, binding, key or journal before completion;
   unforced/forced guards remain intact. Deferred commands execute only after
   drain, with ordered leases and existing rollback/uncertain-commit behavior.
5. **Durability and shutdown:** reuse controlled schedule-store refusal and
   uncertain-publication tests. No `lastSuccess`/Resolve before durable save;
   uncertain persistence stops dispatch and rejects new admission. Gate HTTP
   after real acceptance, SIGTERM, drain/join, restart and verify byte-identical
   replay without a second head advance. Reuse the **interop-only** local-apply
   FIFO/SQLite barrier: signal inside uncommitted local apply, assert leases stay
   held, release, verify commit and clean shutdown. No hook enters production.
6. **Baseline semantics:** retain all scheduler tests, particularly paused
   coalescing, manual upgrade, watcher/manual during head lookup, recovery
   boundaries, restart, failed full/head retry, removal and cancellation ordering.
   Keep the normal preview refusing `test.scheduler.step`. Retain private socket
   mode, same-UID enforcement, malformed/oversized request handling, ownership
   crash handoff and peer-disconnect enrollment tests. Cross-UID testing requires
   an appropriate isolated fixture; this ADM run does not claim it.

## Verification of the unchanged implementation

All Blood commands ran from `blood-client` with
`PATH=$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH` in
`nix develop path:./desktop --command sh -ec '…'`:

```sh
blood test --all-reaching
blood check
blood lint
blood build nanosync_cli.main -o desktop/.blood/nanosync-queue
blood build nanosync_daemon_preview.main -o desktop/.blood/nanosync-daemon-queue
blood build nanosync_server_preview.main -o desktop/.blood/nanosync-server-queue
blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop-queue
blood build nanosync_interop.main -o desktop/.blood/nanosync-interop-queue
```

Blood 0.0.23: **258 passed**, zero failed/skipped/refused (148 executed, 110
cached); clean check, **0 lint findings**, five native builds succeeded. These
existing tests do **not** prove active-pass desktop queuing. `gates.log` retains
the completed run. The live binaries were these same freshly built files.

The repository's pinned `nix develop .` Bun **1.4.2** shell ran:

```sh
bun test apps/desktop/src/view/dashboard.test.ts \
  apps/desktop/src/single-instance.test.ts apps/desktop/src/wait-daemon.test.ts \
  packages/cli/tests/desktop-launcher.test.ts packages/cli/tests/sync-scheduler.test.ts
bin=blood-client/desktop/.blood
bun blood-client/interop/daemon-scheduler.ts "$bin/nanosync-interop-queue" "$bin/nanosync-daemon-queue"
bun blood-client/interop/daemon-bindings.ts "$bin/nanosync-daemon-queue" "$bin/nanosync-queue"
bun blood-client/interop/daemon-bidirectional.ts "$bin/nanosync-queue" "$bin/nanosync-server-queue"
bun blood-client/interop/daemon-owner.ts "$bin/nanosync-interop-queue"
bun blood-client/interop/daemon-service.ts "$bin/nanosync-daemon-queue"
bun blood-client/interop/cli-client.ts "$bin/nanosync-queue" "$bin/nanosync-server-queue"
bun blood-client/interop/cli-matrix.ts "$bin/nanosync-queue"
```

**25 tests passed**; every listed fixture passed, including exact stepped
scheduler counts, normal observer, accepted-reply cancellation/replay, active
local-apply drain, guarded bindings/conflicts, ordinary and interrupted two-way
convergence, cross-runtime ownership, private IPC/crash handoff/graceful signals,
CLI enrollment/recovery/two replicas and **2,551 exact CLI matrix cases**. These
are not user-manager lifecycle or new concurrency certification. The legacy
single-instance focus test remains an oracle only, not native activation evidence.
`fixtures.log` retains the completed run.

An initial invocation misspelled two desktop test paths and selected only 18
existing tests; it is retained separately, not treated as the complete 25-test
run. No baseline test or default was changed to obtain a pass.

`git diff --check` passed. The three ignored Python evidence drivers passed syntax
checks and codehygiene 0.5.0 after line-wrapping/readability cleanup; no behavior
change was made for that cleanup and no live rerun is claimed for the formatting.
NumPy came transiently from the same upstream-pinned Nix input, not a global
install. The tool advertised 0.8.0; it was not updated. No Blood production
functions were changed; Blood is outside codehygiene's supported languages.

### Sanitization, cleanup and limits

Retained runtime artifacts were scanned against the actual owner password,
vault recovery key, registration token and cached master key (hex and raw bytes):
**zero matches** (`redaction.json`). No secret files, client/server private state,
SQLite snapshots/journals or browser profiles were copied out. Proxy-restart and
final shutdown used only recorded owned processes. Final GUI Quit, daemon and
server exits were **0**; the daemon socket was removed. Only this ADM workspace
was destroyed; `cleanup.json` confirms directory removal and all **14 recorded
owned PIDs gone**. No unrelated agent, display, service or workspace was stopped.

No staging, commit, push, delegation or goal edits. No second-launch changes or
new activation claims. No host-manager, other-platform, physical-GPU or release
certification. Once-only active-pass GUI follow-up remains **blocked**, not passed.
