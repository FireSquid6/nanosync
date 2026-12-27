# Pure Blood sync scheduler

Port of `packages/cli/src/sync-scheduler.ts` at `fe20891`, for Blood **0.0.23**.
This package contains the scheduler, Linux schedule-file adapter, and sync dispatch. `daemon-preview/` is an opt-in foreground host, not the production daemon.

## Adapter contract

1. Read the schedule securely and construct `Scheduler.new(json, poll_ms, head_enabled)`.
   Use `"{}"` when absent. The legacy default poll interval is 5,000 ms; the
   minimum is 100 ms. `add(id, enabled, now)` defaults existing/unspecified points
   to paused when the caller passes `false`; saved settings take precedence.
2. Provide `ScheduleStore.File(client_root)` to persistence-changing operations while holding
   the ownership lock in `client_root/daemon`. The legacy `sync-schedule.json` is in
   `client_root`, not the daemon subdirectory. The scheduler commits its in-memory snapshot only after
   `save(text)` confirms durability. On `PersistenceUncertain`, stop dispatching and
   reload or exit; the file may already contain the candidate snapshot.
3. Supply explicit epoch milliseconds (safe nonnegative JS integers). Call `tick`
   from host timers and `changed` from the observer. No timers or sleeps live here.
4. Drain `take_actions()` in order after each command or completion.
   `dispatch_bound_head` reads the saved binding and registration for a head-only HTTP request without opening the replica, worktree, or vault key. `dispatch_bound_run` opens the bound replica using the saved registration, vault key, marker, and ignore rules. It holds the registry and replica locks for the full synchronous pass and requires the worktree and staging area to share a filesystem. The host must arrange execution off the control
   loop and hold the replica ownership lock.
   Completions after stop/removal begins are still required; duplicates/wrong-phase
   completions are rejected. Tokens are scoped to one scheduler instance.
5. `sync_now` returns a subscription token. Concurrent requests share exactly one
   queued follow-up token, distinct from the active token. Fan out `Resolve` or
   `Reject` to subscribers; automatic requests need no subscriber. Full results
   retain optional auto-merge/conflict counts, including on unchanged-head skips.
6. `begin_remove(ids)` validates the entire deduplicated batch before marking any
   point unavailable, rejects queued work, and drains active work without cancellation.
   On `RemoveReady`, perform the external disconnect transaction, then call
   `remove_done(success)`. A failed transaction or persistence write restores point
   availability. Successful removal deletes schedule entries in one save. During
   concurrent shutdown, acknowledge pending cancellations before committing removal.
7. `stop()` rejects queued work and emits `Cancel` for each active operation.
   Acknowledge each cancellation attempt with `cancel_done` **and** separately
   complete/fail its active operation. Even without cancellation support, acknowledge
   the no-op attempt and let active work drain. Only then is `Stopped` emitted;
   cancellation failure is aggregated as a boolean. Saved pause flags are unchanged.

## Behavior and security

Only a successfully persisted full pass in this scheduler instance authorizes idle
head checks. Equal revision **and** sequence skip full scans without saving or
advancing `lastSuccess`. A changed head or a 60,000 ms recovery deadline forces a
full pass. Manual/watcher requests always force full passes, including their
coalesced follow-up after a head lookup. Beginning a full pass clears skip authority;
run/persistence failure therefore forces another full pass. A failed head lookup
retains the prior full result, matching the TypeScript scheduler. Pause does not
cancel active work, but drops an automatic queued request, not a manual one.

The only persisted shape is `{ "id": { "paused": false, "lastSuccess": null } }`.
Loading/saving is bounded to 1,000,000 UTF-8 bytes; timestamps must be safe,
nonnegative integers. Unknown fields, wrong types, duplicate decoded keys, and
prototype-related/empty IDs are refused. IDs are JSON-escaped using the standard
library. Runtime status never exposes runner/server error text: it uses the same
generic synchronization-failed message as TypeScript. Error completion events are
also sanitized. `schedule_file.blood` reads and atomically replaces the legacy `sync-schedule.json` in a canonical 0700 directory. It requires owner-only 0600 files and rejects symlinks and hardlinks. The caller must hold the daemon ownership lock across writes. If publication succeeds but durability cannot be confirmed (`CommitUnknown`), the host must reload the state or stop rather than retry from stale memory.

`control_socket.blood` binds `control.sock` in the private daemon directory, sets mode 0600, and checks Linux peer ownership before handing off an accepted connection. `with_owned_control_listener` holds the legacy-format `.sync-owner` record until the listener shuts down. Under that lock, it removes an old private socket only after a nonblocking connection is refused and the socket identity is rechecked. It refuses occupied ownership records rather than reclaiming them; stale-owner recovery is still outstanding. `rpc_http.blood` uses the pinned llhttp library to read one bounded HTTP request from an authenticated peer before decoding JSON RPC. The default 10-second deadline covers the entire request, not each read. The host must close the connection after replying. `serve_scheduler_request` serves the legacy status, pause, resume, `points.list`, `connections.list`, `vaults.list`, `vaults.unlock`, and `points.connect` RPCs over that connection. Connection summaries include pending enrollment status and verification codes without returning credentials. Vault listing reports whether each remote vault has a valid local key. Unlock uses the server's recovery wrap and installs the key without replacing an existing record. `points.list` resolves aliases only for referenced registrations and never returns credentials. Pause and resume persist before replying. The host must drain queued actions and stop dispatching on uncertain persistence. Other RPC methods are not wired yet.

## Explicit gaps / differences

- The file-backed scheduler is tested across reloads. The real-server fixture exercises one full pass, one unchanged-head skip, and one explicit full pass. The optional foreground-host check verifies startup sync, status and pause over IPC, explicit publishing from a paused worktree, and graceful SIGTERM cleanup. Background service setup, worker cancellation, filesystem watchers, and conflict-count reporting are outstanding. `Cancel` is a request, not proof
  that work has stopped; the adapter must report both acknowledgment and completion.
- Only one removal batch may be outstanding (`Busy` otherwise); TypeScript permits
  concurrent removal of disjoint batches. Normal scheduling of other points remains
  independent. Same-batch atomic validation, draining, rollback, and deletion are covered.
- Subscribers get typed sanitized rejection reasons rather than original exceptions;
  cancellation aggregation reports failure presence, not an exception list. The
  adapter can retain private diagnostic exceptions separately, never in public status.
- Persistence loading intentionally rejects duplicate/dangerous/empty IDs more
  strictly than the legacy loader. Safe schedules retain their exact legacy shape.
- Commands expose typed errors/status/actions rather than promises or legacy JSON
  status envelopes. The future adapter must map them and own clocks/subscriptions.

## Foreground preview

```sh
(cd blood-client && nix develop path:. --command blood build nanosync_daemon_preview.main -o /tmp/nanosync-daemon-preview)
/tmp/nanosync-daemon-preview --client-dir /absolute/path/to/disposable-client-state
```

The preview serves a subset of the legacy RPCs and runs one sync at a time. Explicit `sync` finds the nearest bound worktree and waits for a full pass, even when automatic sync is paused. Connect requires confirmation for nonempty worktrees and writes the saved binding before its marker. The preview can start syncing a new empty worktree, but does not yet import existing files on first sync or repair orphaned bindings. A pending RPC or full pass can delay shutdown. Do not run it in place of the installed daemon. Pass the preview binary as the second binary argument to `interop/real-server.ts` to check it against the live fixture.

## Checks

After building `nanosync_interop.main`, run `bun blood-client/interop/daemon-owner.ts PATH_TO_INTEROP_BINARY` from the repository root. This checks ownership exclusion in both directions against the TypeScript daemon and compares status from both listeners using the same saved binding and pause history.

```sh
cd blood-client/daemon
blood test
blood check
blood lint
```

The 24 scheduler and codec tests use explicit timestamps and explicit completion events;
no real clock, network, filesystem, or sleep is involved. They cover skip/change/
recovery decisions, retries, persisted restart behavior, pause/resume/manual and
watcher coalescing, independent points, atomic removal/refusal, shutdown cancellation
ordering, stale completions, persistence failures, exact shape, escaping, malformed
input, unsafe numbers, and size limits.
