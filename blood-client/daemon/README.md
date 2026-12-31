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
generic synchronization-failed message as TypeScript. Explicit sync replies retain a validated remote protocol code/status and exit 5 (including `VAULT_DELETED`), without retaining the remote diagnostic message. Error completion events are
also sanitized. `schedule_file.blood` reads and atomically replaces the legacy `sync-schedule.json` in a canonical 0700 directory. It requires owner-only 0600 files and rejects symlinks and hardlinks. The caller must hold the daemon ownership lock across writes. If publication succeeds but durability cannot be confirmed (`CommitUnknown`), the host must reload the state or stop rather than retry from stale memory.

`control_socket.blood` binds `control.sock` in the private daemon directory, sets mode 0600, and checks Linux peer ownership before handing off an accepted connection. `with_owned_control_listener` holds the legacy-format `.sync-owner` record until the listener shuts down. Under that lock, it removes an old private socket only after a nonblocking connection is refused and the socket identity is rechecked. It reclaims ownership only for an absent PID or a readable same-UID Linux process with a different start time. Malformed records, foreign owners, uncertain `/proc` access, unsafe permissions and ambiguous hardlinks fail closed. An interrupted two-link publication is recoverable only when exactly one correctly named staging file shares the verified inode. File identity is checked before opening, after reading and before removal; release never removes a replacement inode. Blood and TypeScript use the same gate, including replica/registry ownership. `rpc_http.blood` uses the pinned llhttp library to read one bounded HTTP request from an authenticated peer before decoding JSON RPC. The default 10-second deadline covers the entire request, not each read. The host must close the connection after replying. `serve_scheduler_request` serves the legacy status, pause, resume, `points.list`, `connections.list`, `connections.enroll`, `connections.remove`, `vaults.list`, `vaults.unlock`, `points.connect`, `points.disconnect`, and the opt-in `points.repair` RPCs over that connection. Connection summaries include pending enrollment status and verification codes without returning credentials. Vault listing reports whether each remote vault has a valid local key. Unlock uses the server's recovery wrap and installs the key without replacing an existing record. `points.list` resolves aliases only for referenced registrations and never returns credentials. Pause and resume persist before replying. The host must drain queued actions and stop dispatching on uncertain persistence. The foreground host handles explicit `sync` separately.

## Enrollment and local removal

`connections.enroll` uses the baseline `pending/<sha256(canonical URL)>.json` and `servers/<server UUID>.json` formats. It durably saves the password-session token, immutable device/server IDs, fingerprint, original display name, alias and 24-hour expiry **before** enrollment submission. Resume resubmits the same body, including after a lost reply or runtime handoff. Passwords are never persisted. Pending/denied/expired replies and connection listings omit credentials and fingerprints; listings retain the baseline verification code. Approval publishes the private registration before deleting the pending request. A matching registration left by an interrupted completion is retained byte-for-byte; identity conflicts fail closed. Denied/expired requests stay terminal until explicit `fresh`; fresh cannot replace pending/approved requests. Aliases remain local and unique.

Bare loopback authorities default to HTTP; other bare addresses default to HTTPS. URL credentials, queries, fragments and non-loopback HTTP are refused. HTTPS uses certificate and hostname verification; authentication never follows redirects. Each exchange is bounded to ten seconds (or the remaining wait/expiry budget). `waitMs: 0` submits once; temporary transport/429/5xx failures retain a resumable pending request. Positive waits retry/poll within the budget. Capability negotiation refuses unsupported protocols without changing the saved identity. Protocol HTTP failures retain validated error codes and status-only messages, never server diagnostics. SIGTERM/SIGINT stop polling with the baseline interruption exit code 130 without deleting the request. Shutdown cancels HTTP transfers through a thread-local libcurl cancellation descriptor. Enrollment streams approval instructions, verification codes and validated advertised administration links before waiting. Peer disconnect cancels that enrollment's HTTP/poll wait (including initial login), releases the registry gate and retains any already persisted identity; it never cancels a shared sync pass or erases a resumable request.

Removal holds the registry lock and all attached replica locks in UUID order before changing any binding. Without `force`, attached vaults return `CONNECTION_IN_USE`. Force never bypasses ownership, copied/mismatched/unsafe marker checks, or private-state checks; it permits missing roots and explicitly discards attached journal/cache state. User files and saved vault keys remain. The credential is forgotten locally, not remotely revoked. Successful removal clears schedule entries before replying; uncertain publication stops the preview. Existing unrelated registrations are untouched.

## Explicit gaps / differences

- The ordinary foreground host uses one coordinator and one I/O worker, not parallel registry owners. Status/listing, pause/resume and manual-sync admission remain responsive during a pass. Registry mutations and other blocking control operations defer until drain (the [paired foreground test](../daemon-scheduler-verification-evidence.md#verified-single-unattached-removal-at-clean-72ff837) shows legacy removing one unrelated unattached registration before drain, while Blood waits); waiting controls temporarily close new sync/resume admission and suspend automatic hints/polls so they cannot starve. The host retains at most 64 pending peers (subscriptions plus deferred controls), then explicitly returns `DAEMON_BUSY`. There is no automatic service activation. `Cancel` is a request, not proof that work stopped: completion, cancellation acknowledgment and worker join precede ownership release.
- Only one removal batch may be outstanding (`Busy` otherwise); TypeScript permits
  concurrent removal of disjoint batches. Normal scheduling of other points remains
  independent. Same-batch atomic validation, draining, rollback, and deletion are covered.
- Subscribers get typed sanitized rejection reasons rather than original exceptions;
  cancellation aggregation reports failure presence, not an exception list. The
  adapter can retain private diagnostic exceptions separately, never in public status.
- Persistence loading intentionally rejects duplicate/dangerous/empty IDs more
  strictly than the legacy loader. Safe schedules retain their exact legacy shape.
- Commands expose typed errors/status/actions rather than promises or legacy JSON
  status envelopes. The coordinator maps them and exclusively owns clocks, persistence and bounded peer subscriptions.

See [active-pass Queue Sync evidence](../desktop-queue-evidence.md) for the real-server event-barrier regression, native-service thread-safety audit, compatibility details and inspected ADM run. `sync` streams an actual admitted/queued progress event, then exactly one durable final result to each retained subscriber; disconnect only unsubscribes.

## Opt-in paused attached-removal fixture

`interop/daemon-attached-removal.ts --reconstructed-local-seed COPIED_NORMAL_CLI CHECKOUT`
(via pinned Bun) checks ordinary legacy/Blood CLI daemons against disposable locally reconstructed records, paused before startup. No server/auth or enrollment/hydration; not active removal. Run only with private net/PID/tmp isolation as documented in [the focused evidence and retained replay runner](../daemon-attached-removal-evidence.md). It checks exact refusal/result/list/status, selected two-root cleanup and preservation of plaintext, keys and an unrelated attached point. No default suite or scheduler fixture changes.

## Foreground preview

```sh
(cd blood-client && nix develop path:. --command blood build nanosync_daemon_preview.main -o /tmp/nanosync-daemon-preview)
/tmp/nanosync-daemon-preview --client-dir /absolute/path/to/disposable-client-state
```

The preview serves a subset of the legacy RPCs and runs one sync at a time. Explicit `sync` finds the nearest bound worktree and waits for a full pass, even when automatic sync is paused. Connect requires confirmation for nonempty worktrees and writes the saved binding before its marker. First sync imports populated worktrees without overwriting local-only or conflicting files. Explicit copy/move repair is available; a saved record without any marker still requires restoring that marker from backup. The upstream Blood `watch` library (GitHub revision locked in `package.lock`) recursively observes each bound root, including ignore-file edits, directory additions and overflow. Events are hints: each affected unpaused point gets one full request per batch; the existing 60-second recovery deadline covers missed or unavailable watches. Binding connect/repair/disconnect/removal refresh the subscriptions. A failed watcher pump stops the preview rather than pretending observation is healthy.

SIGTERM/SIGINT wake shutdown and cancel only HTTP transfers, including head checks. Local filesystem/SQLite mutations are not interrupted by cancellation; signal handlers use `SA_RESTART`. An uncertain remote publication keeps its frozen proposal, and recovery replays its exact bytes/idempotency key. The worker must return (including finishing its current local mutation) and join before the socket and daemon ownership are released. It retains both registry and replica leases throughout each full pass. Shared explicit sync is not cancelled on peer disconnect. Pending bounded socket I/O or a local mutation can still delay shutdown. Do not run it in place of the installed daemon. Pass the preview binary as the second binary argument to `interop/real-server.ts` to check it against the live fixture.

## Opt-in user-systemd installation

The Blood CLI exposes this host as `client daemon` (creating a missing private client root) and supports `client daemon --make-systemd`; its unit invokes the same installed CLI with `client daemon`. The standalone preview executable still supports installation without starting or enabling anything:

```sh
XDG_CONFIG_HOME=/absolute/disposable/config /absolute/nanosync-daemon-preview \
  --client-dir /absolute/disposable/client --make-systemd
```

`service.blood` publishes a private `systemd/user/nanosync.service` with the absolute preview executable and explicit client directory, `UMask=0077`, `Restart=on-failure`, and separately escaped systemd arguments (including `%`, `$`, quotes and backslashes in the client path). The executable word expands `%` specifiers but not environment variables: literal `$` is preserved rather than doubled. Systemd rejects executable paths containing quotes, apostrophes or backslashes, so installation refuses those paths before creating anything. Without absolute `XDG_CONFIG_HOME`, it uses `$HOME/.config`. No state directory is initialized by installation. Existing identical units retain their inode and timestamps; different/customized, symlinked, hardlinked or unsafe units are never overwritten. The existing TypeScript unit is therefore not silently replaced. Production routing, packaging and defaults are unchanged.

Installation prints manual reload/enable guidance, never calls `systemctl`, and is not a readiness claim. An operator must review the unit and stop the previous runtime before explicitly activating it. Use `systemctl --user stop nanosync.service` for shutdown and `systemctl --user restart nanosync.service` for restart only after that deliberate installation. `TimeoutStopSec=infinity` prevents systemd's default stop deadline from killing an in-progress local mutation: SIGTERM drains/cancels through the existing foreground lifecycle before releasing locks and socket. A stuck local mutation can consequently delay stop indefinitely. After a hard crash, verified stale ownership and a refused private socket permit the next start; live or ambiguous ownership still blocks it.

### Service verification

```sh
bun=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
"$bun" blood-client/interop/daemon-service.ts /tmp/nanosync-daemon-preview
```

The fixture uses disposable state only. Readiness lines, process exit and real RPC replies synchronize live exclusion, SIGTERM/SIGINT shutdown, restart, Blood/TypeScript crash handoff in both directions, interrupted publication recovery, private modes, malformed/ambiguous ownership refusal and install/customization/symlink behavior. It never invokes a user manager. The scheduler fixture below separately verifies draining an active local mutation.

`interop/daemon-service-vm.nix` additionally exercises the **generated installed unit under a real systemd user manager** in a disposable x86-64 NixOS/KVM guest, using the nixpkgs revision in `blood-client/flake.lock`. From the repository root:

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
mkdir -p .cache/daemon-service-vm/runtime
(cd blood-client && nix develop path:. --command blood build nanosync_daemon_preview.main -o ../.cache/daemon-service-vm/daemon-preview)
nix build --impure --file blood-client/interop/daemon-service-vm.nix \
  --argstr binary "$PWD/.cache/daemon-service-vm/daemon-preview" \
  --out-link .cache/daemon-service-vm/result
set -o pipefail
TMPDIR="$PWD/.cache/daemon-service-vm/runtime" USE_TMPDIR=1 QEMU_OPTS="-monitor none" \
  .cache/daemon-service-vm/result/bin/run-nanosync-service-test-vm </dev/null \
  | tee .cache/daemon-service-vm/console.log
grep -q DAEMON_SERVICE_VM_PASS .cache/daemon-service-vm/console.log
```

The guest has a tmpfs root, a read-only store image containing its closure, no shared host directories, no network interface, no host certificates and no credentials. It starts its own UID-1000 user manager; the Python fixture refuses execution without a guest marker. Only guest units are installed or activated. No global installation, sudo or host manager access is needed. User/mount namespace creation on the verification host still returns `EPERM`; KVM API/version and VM creation succeeded, and cached QEMU 11.1.1 initialized both KVM and TCG. The full guest test used KVM, Linux 6.18.54 and systemd 261.3 against the preview built at `185243b`.

The fixture creates an empty 0700 client root only after checking install-only behavior. Verified: installation leaves the unit disabled/inactive and does not create client state; explicit enable/start serves a real status RPC; stop exits successfully and removes ownership/socket; start and graceful restart regain readiness; SIGKILL causes exactly one automatic restart with a new owner and a working RPC. A separately awaited foreground SIGKILL leaves the owner record and refused socket intact, then the installed service recovers both. Executable spaces/`%`/`$` and client-path spaces/`%`/`$`/quotes/backslash are exercised during actual execution. Readiness consumes retained/followed journal records and matches the daemon PID to the manager and owner, followed by RPC; foreground readiness and process exit synchronize stale-state assertions. There are no sleeps or elapsed-time assertions. After stop/disable, `DAEMON_SERVICE_VM_PASS` is printed and the disposable guest powers off directly (guest OS shutdown itself is not under test).

The separate [installed GUI Quick Setup proof](../desktop-quick-setup-evidence.md) combines guest ADM with a real private user manager: consent/Cancel, GUI-triggered enable/start, real installed CLI status RPC, rendered readiness, GUI exit without daemon stop, and explicit stop/disable/cleanup. It uses the normal extracted desktop entry, not this standalone daemon fixture.

A separate opt-in [LOGIN attempt at `d546156`](../daemon-login-evidence.md) built a networkless guest offline and verified install-only generation before a user manager, but **stopped before login**: pinned systemd 261.3 rejected `systemctl --user --no-reload enable` without a runtime/bus. The single corrected guest powered off on preparation failure; no login/autostart pass or gate closure is claimed. The blocked fixture draft is retained only with the guest evidence, not as a passing repository test.

The opt-in `interop/daemon-login-vm.{nix,py}` now separately covers **two consecutive genuine PAM/logind tty logins in one disposable networkless guest** ([bounded follow-up at clean `49ffa02`](../daemon-login-followup-evidence.md), exact offline commands/ABI/cleanup there; independently rerun by t41). First login generates the unit and enables it normally through its real user bus, without `--now`/start, proving enabled/inactive. A guest-only controller prevents getty respawn and waits on journal-driven session/user-manager/runtime/process/IPC teardown with no linger before starting the second test getty. Second login creates a distinct session/manager and automatically starts the enabled unit; exact daemon/unit/owner PID and status RPC match, then explicit stop/disable and another full logout barrier precede poweroff. The coordinator reran the identical integrated VM closure. The original installed lifecycle fixture is unchanged except for an import-safe main guard used to reuse readiness/stop assertions.

A separate [bounded REBOOT preparation at clean `b90ee0a`](../daemon-reboot-evidence.md) stopped before guest launch at the small-cached-closure prerequisite: the writable-root candidate reported 598 derivations and its first offline build hit the 600-second guard. No guest/disk/reboot ran; only documentation is integrated, and the passing no-reboot fixture remains unchanged. `--offline` alone did not establish host-builder network isolation; exact commands, ABI and absent-disk/process checks are recorded there. t41 checked the retained log and absence of guest output/runtime/disk; no gate closes.

The single [scratch-home REBOOT alternative after clean `c00dd93`](../daemon-reboot-evidence.md#scratch-home-alternative-after-clean-c00dd93) passed offline dry-run review (19 local configuration/image derivations, cached boundary outputs only) before building. It retained tmpfs root/copied read-only store and added only a fresh exclusively created, fd/path-guarded 128 MiB ext4 regular-file disk, mounted guest-only for verifier home/private phase state. One guest reached genuine first-login install/enable-only/inactive, the full logout barrier, synchronized state and ordinary `systemctl reboot` (exit 0), then stalled during shutdown without a second boot ID/login. The 540-second hang guard killed/reaped only its owned QEMU group; runtime/store/scratch images were removed and absence rechecked. No reboot/autostart/status/stop-disable pass, retry, workaround or fixture integration; docs only; t41 checked the retained console and owned runtime/process absence. Exact commands, ABI, unique label/device/namespace guards, observed shutdown boundary and cleanup hashes are in the evidence. All broad gates remain open.

The same login fixture now has an explicit normal human CLI variant: append `--arg normalCli true` and supply the normal `nanosync` binary rather than the preview. The [bounded CLI follow-up at clean `0388209`](../daemon-cli-login-evidence.md#bounded-normal-cli-follow-up-at-clean-0388209) passed one guest using the exact verified generic binary without rebuilding. It generates through a copied private prefix with `client daemon --make-systemd`, checks exact escaped ExecStart and live CLI argv, waits for the real `Client daemon listening at ...` journal announcement and status RPC, and verifies graceful human success output, stop/disable and both full logout barriers. Executed/integrated closures match; omitting the option retains preview invocation and `ready` behavior. t41 independently reran the same integrated normal CLI closure and verified cleanup; exact commands, digest and ABI are in the evidence.

The standalone lifecycle and GUI proofs do not establish login persistence by themselves. The narrow two-login proof does not establish reboot behavior, lingering, supported login distributions/releases, production packaging, other systemd versions or other platforms; broad checklist gates stay open. Active-local-mutation draining is covered separately by the scheduler fixture below. Offline `systemd-analyze --user verify` remains a syntax-only check, not the basis for the VM lifecycle evidence.

## Binding mutation and local status

`points.disconnect {path, force?}` discovers the nearest original marker. An unforced disconnect refuses a missing root, pending proposals/hydration/restores, unfinished operations/transfers, unapplied acceptance, and unscanned content, executable-mode, addition or deletion changes. Without a journal, any entry except the marker requires force. The read-only dirty check reuses the replica scanner and full-content verifier, not a network sync. Force explicitly discards journal/cache state and permits an exactly matched missing saved root; it never bypasses registry/replica ownership, canonical owned-root validation, copied markers, or private marker checks. Both forms leave user files, registration, vault key, and remote data untouched.

`points.repair {path, mode: "move"|"copy", confirmNonempty?}` is an opt-in Blood extension. Move requires the old saved root to be absent and retains its connection ID, journal and pause/history settings. Copy always requires `confirmNonempty: true`, creates a distinct connection/journal, and leaves the source binding untouched. Both reject overlapping/private/nested roots, unsafe or unknown markers and active replica/registry ownership. Records are published before replacing copy markers; uncertain binding/schedule publication stops the preview rather than acknowledging success from stale memory.

The preview CLI exposes repair without a legacy fallback:

```sh
nanosync client vaults repair --path /moved/root --mode move --client-dir /private/state
nanosync client vaults repair --path /copied/root --mode copy --confirm-nonempty --client-dir /private/state
```

Status retains existing fields and adds `queued` plus nullable `openConflicts` per point. Only the actually executing worker reports `running`; admitted work waiting for the sole worker reports queued instead. During worker dispatch, all journal conflict counts are explicitly `null` (unavailable), never cached or invented as zero. When drained, counts use the existing registry/replica locks; they never scan the worktree or fetch a head and work with missing roots and an offline server. Only typed ownership `Busy` during acquisition becomes unavailable: replica contention makes only that point's count `null`, while registry contention makes all counts `null` without reading bindings. Unsafe ownership and persistence/I/O/SQLite failures still refuse status; release failures are not treated as contention. Strict older consumers requiring a numeric count must accept unavailable `null`; omission from older daemons remains accepted by the updated desktop as unavailable. See the [bounded external-lease status check](../daemon-attached-removal-evidence.md#bounded-status-compatibility-from-clean-b94cd8b). Authenticated applied manifests reconcile conflict creation, tombstone resolution and historical restoration in the same transaction as inventory/Applied. An unchanged full pass also backfills earlier Blood journals. Per-pass `conflictCopies` and `autoMergedFiles` are emitted only when nonzero, count locally accepted merges (not downloaded existing conflicts), and are not repeated by later idle full passes. Schedule persistence remains the exact baseline pause/last-success shape.

## Checks

After building `nanosync_interop.main`, run `bun blood-client/interop/daemon-owner.ts PATH_TO_INTEROP_BINARY` from the repository root. This checks ownership exclusion in both directions against the TypeScript daemon and compares status from both listeners using the same saved binding and pause history.

The enrollment fixture requires the pinned Bun **1.4.2** and development-shell OpenSSL. From the repository root, after building the daemon and server preview binaries:

```sh
bun=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
nix develop path:./blood-client --command "$bun" blood-client/interop/daemon-enrollment.ts /tmp/nanosync-daemon-preview /tmp/nanosync-server-preview
```

The binding fixture uses the same pinned Bun and disposable TypeScript server:

```sh
nix develop path:./blood-client --command "$bun" blood-client/interop/daemon-bindings.ts /tmp/nanosync-daemon-preview /tmp/nanosync-blood-cli
```

It exercises nonempty connect/first sync, guarded and forced disconnect, file preservation, missing/replaced/copied roots, independent copy and journal-preserving move repair, lock/private-marker guards, real merge counters, offline local conflict counts, resolution/restart, CLI move repair, and durable schedule cleanup.

The scheduler fixture uses both a live, explicitly stepped interop host and the normal daemon preview against a disposable real server:

```sh
nix develop path:./blood-client --command "$bun" blood-client/interop/daemon-scheduler.ts /tmp/nanosync-interop /tmp/nanosync-daemon-preview
```

`nanosync_interop.main scheduler-host` alone enables `test.scheduler.step {now}` on the same private authenticated socket. The ordinary preview refuses that method. Stepping pumps the real recursive observer, runs the existing scheduler at the supplied timestamp and drains real passes. Counters increment at actual `sync_replica` entry (including failed passes), not on a queued `Run`. No sleeps or elapsed-time assertions are used. The fixture proves unchanged idle heads skip work even under replica-lock contention; local/remote changes, explicit paused sync, resume, retries, the exact recovery boundary and restart trigger work. It also exercises the normal preview observer and cancels a publication after real-server acceptance but before delivery of its reply, checking retained journal bytes, released ownership and byte-identical replay without a second advance. An interop-only TEMP trigger/FIFO barrier then sends SIGTERM after filesystem installation but inside the uncommitted verified apply: registry/replica locks remain held until the gate is released, the callback confirms the signal was handled, and the local apply transaction commits and cleans up before shutdown.

The enrollment fixture exercises live pending/approved/denied enrollment, explicit wait/status, restart/resume, lost-reply byte-identical replay through the legacy daemon, legacy-to-Blood pending-state completion, both server runtimes, private file modes/hardlink refusal, TLS/redirect rejection, capability refusal/resume, synchronized shutdown interruption, alias/identity conflicts, deterministic saved expiry, and guarded local-only removal (including multi-replica contention and a missing root). Unit tests use explicit expiry boundaries and simulate a crash between registration publication and pending deletion without sleeping.

```sh
cd blood-client/daemon
blood test
blood check
blood lint
```

The scheduler and codec tests use explicit timestamps and explicit completion events;
no real clock, network, filesystem, or sleep is involved. They cover skip/change/
recovery decisions, retries, persisted restart behavior, pause/resume/manual and
watcher coalescing, independent points, atomic removal/refusal, shutdown cancellation
ordering, stale completions, persistence failures, exact shape, escaping, malformed
input, unsafe numbers, and size limits.
