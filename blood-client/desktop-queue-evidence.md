# Active-pass Queue Sync: coordinator + one owned worker

Implemented after pushed `262e7c9`, using `fe20891`'s daemon/scheduler semantics as
baseline. The earlier [investigation/design](desktop-queue-design.md) is historical,
not the current runtime. No activation, installed defaults, on-disk schemas or goal state
were changed. No staging, commit, push or delegation.

## Runtime and invariants

- `daemon/coordinator.blood` exclusively owns the scheduler, durable schedule store,
  observer and control peers. `worker.blood` owns one dedicated
  `std.sys.Thread.spawn` thread. Owned work, typed completions and a maintained
  `Poller`/`Waker` cross bounded channels (one work slot, two completion slots).
  No mutable scheduler, database, statement, key or directory handle crosses that
  boundary. Clock/revision preparation remains coordinator-owned.
- Dedicated OS-thread spawn fails closed and preserves its owned argument for
  cleanup. The public-host regression with `Threads.Denied` verifies ownership and
  socket release. A draft used `PoolTasks`, but its documented inline fallback
  under carrier/allocation exhaustion is unsuitable for a persistent receiving
  worker; that draft is not the final implementation.
- Bound I/O was separated from scheduler completion without shortening either
  registry or replica lease, changing identity/key/ignore/filesystem checks, or
  interrupting filesystem/SQLite mutations. Only the coordinator applies validated
  completions and saves the schedule before final subscriber success.
- Every sync subscriber retains its actual scheduler token. Multiple requests
  during an active pass share the single follow-up token, not the active token.
  There are at most 64 retained subscriptions/deferred controls; exhaustion returns
  `DAEMON_BUSY`. Admission streams `Sync admitted.` or `Sync queued.` through the
  existing NDJSON framing; neither means completion. A disconnected peer only
  unsubscribes. Remote failure code/status is associated with its operation token;
  private server diagnostics are never forwarded.
- Read-only connection/binding listings retain their existing validated private
  reads. Active status never opens a worker-owned journal. Registry-changing and
  other blocking control operations defer FIFO until drain, retaining their old
  transaction locks and guards. While controls wait, new sync/resume admission and
  automatic hints/polls cannot keep extending the drain indefinitely; callers get
  explicit backpressure, not a false mutation acknowledgment.
- Stop closes admission, rejects queued/deferred peers and signals the worker's
  installed thread-local HTTP cancellation descriptor. Cancellation acknowledgment
  is separate from completion and is not reported for executing work until the
  typed worker completion confirms drain. Channels close before join on all
  structured exits, including uncertain persistence/control errors. Join precedes
  listener/daemon owner and cancellation-pipe release. Enrollment retains its
  separate peer-local cancellation behavior.
- Existing paused coalescing/manual upgrade, equal revision+sequence authority,
  completion-based polls, 60-second recovery boundary, restart scans, removal
  guards, stale-token checks and uncertain-publication replay remain in place.
  The ordinary executable still refuses `test.scheduler.step`; the old controlled
  inline path remains interop-only. The local-apply FIFO fixture now exercises the
  ordinary threaded host, not that stepped path.

## Status/consumer compatibility

`queued` is additive. Host `running` names only the executing worker, never work
waiting behind it. During worker dispatch `openConflicts` is explicitly **null**
for every point: the global registry lease makes journal observations unavailable.
Idle observations still acquire all original locks. Counts are not cached as if
current and unavailable observations never become a zero total.

The native desktop accepts numeric, null and older omitted counts. Omission now
renders unavailable rather than assuming zero; old responses still decode.
Snapshot labels distinguish previous UI data while an operation is pending.
The CLI human renderer names unavailable counts explicitly. CLI sync progress
retains its existing JSON stderr framing; the desktop validates those NDJSON
progress frames before consuming a final error envelope, without displaying their
diagnostics. Fixtures parse the final envelope rather than assuming stderr has
only one JSON document.

**Compatibility concern:** older strict consumers requiring a numeric
`openConflicts` must update for active-pass null. Older JavaScript consumers that
coerce null to zero must not treat that as a current observation. The updated
Blood desktop handles both contracts; no out-of-scope legacy consumer rewrite is
claimed. Deferred-control backpressure can also return `DAEMON_BUSY` where the old
inline host simply left requests waiting in the socket backlog.

## Individually audited foreign services

The first actual worker builds correctly refused non-shareable foreign bindings.
Clock/signal functions were moved out of the worker, not blanket-annotated. After
explicit authorization from `t1s3`, only these four bindings were marked shareable:

| Binding | Audit and retained restriction |
| --- | --- |
| `nanosync_sync.NativeCrypto` | All shim calls inspected. One-shot EVP/MAC/KDF/cipher contexts and output buffers are call-local; incremental SHA contexts remain owned/confined. No concurrent mutation/free of a context, provider configuration or cleanup is introduced. Thread-enabled OpenSSL is now a compile-time requirement. [OpenSSL thread guidance](https://docs.openssl.org/3.0/man7/openssl-threads/) explicitly distinguishes independent contexts from unsafe shared-object mutation. |
| `nanosync_sqlite.Native` | All shim and direct SQLite operations inspected. Connections/statements open, execute and close on their owning thread, never in work/completion channels. No `sqlite3_config` single-thread reconfiguration exists in this program. `open` now refuses a `sqlite3_threadsafe()==0` library. [SQLite threading contract](https://www.sqlite.org/threadsafe.html) permits independent connections in multithread mode; the pinned SDK reports serialized support (`1`). |
| `nanosync_sync.UnicodeNames` | The shim owns its normalization allocation and caller output. `u8_tolower` uses NULL language and normalization arguments. GNU libunistring 1.4.2 `u8-tolower.c`, `u-casemap.h` and `u-normalize-internal.h` were inspected: call-local state and immutable lookup tables, no locale mutation. [Manual](https://www.gnu.org/software/libunistring/manual/libunistring.html), [matching source archive](https://ftp.gnu.org/gnu/libunistring/libunistring-1.4.2.tar.xz). |
| `nanosync_replica.NativeInstall` | Both functions are stateless `linkat`/`renameat2` wrappers using thread-local errno. Anchored directories and the complete replica/registry leases remain caller-owned. No shared file-offset or global mutable shim state. [POSIX thread safety](https://pubs.opengroup.org/onlinepubs/9799919799/functions/V2_chap02.html), Linux syscall wrapper inspected. |

SDK evidence: OpenSSL **3.5.8**, threads enabled; SQLite **3.53.3**,
`threadsafe=1`. The GNU archive SHA-256 is
`5b46e74377ed7409c5b75e7a96f95377b095623b689d8522620927964a41499c`.
`native-audit.log` retains the actual compile/run check. This is a concurrency
boundary audit, not cryptographic assurance or certification of other builds.

## Deterministic real-daemon regressions

`interop/daemon-queue.ts` uses the real native CLI/daemon and native server with an
external HTTP proxy. An explicit promise/event holds an actual server head reply;
there are no production hooks, fake running states, sleeps or elapsed-time
assertions. Existing HTTP/parser/deadline bounds are unchanged.

Verified on the final dedicated-thread binaries, including `BLOOD_THREADS=1`:

1. Two manual requests acknowledge real queued admission while an active full pass
   holds both ownership leases. Status/listings reply, with actual running/queued,
   persisted paused state and null conflict observations.
2. A disconnected subscriber does not cancel shared work. Sixty-four retained
   subscriptions are bounded; the next receives `DAEMON_BUSY`.
3. After explicit release all retained coalesced subscribers receive one identical
   final result. Observed **two distinct registry and two replica lease inodes**
   at real HTTP entry: active + exactly one full follow-up, not three passes.
   Read descriptors prevent inode reuse from faking that count.
4. Active remote failure is sanitized and does not poison the queued operation's
   successful result. Controlled schedule-file refusal rejects both active and
   queued completion without advancing last success or changing schedule bytes.
5. SIGTERM rejects queued peers, cancels active HTTP, drains/joins, removes the
   socket/owners, then restarts and syncs with the pause setting preserved.
6. A deferred disconnect leaves the live marker and replica lease intact; further
   manual admission receives backpressure. After actual drain the unforced
   transaction completes and source bytes remain unchanged.

The affected scheduler fixture retains exact stepped counts and now uses a real
sync completion rather than status as an implicit drain fence. Its **ordinary
threaded** local-apply test signals inside an uncommitted SQLite apply, waits for
public queued rejection to acknowledge shutdown, verifies both leases remain,
then explicitly releases the FIFO and observes commit/clean exit. Accepted-reply
cancellation retains byte-identical proposal replay without a second head advance.

## Final SDK gates and affected fixtures

With `PATH=$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH`, from
`blood-client` in `nix develop path:./desktop --command sh -ec '…'`:

```sh
blood test --all-reaching
blood check
blood lint
blood build nanosync_cli.main -o desktop/.blood/nanosync-worker
blood build nanosync_daemon_preview.main -o desktop/.blood/nanosync-daemon-worker
blood build nanosync_server_preview.main -o desktop/.blood/nanosync-server-worker
blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop-worker
blood build nanosync_interop.main -o desktop/.blood/nanosync-interop-worker
```

Blood 0.0.23 (`#304e45c1`, std vintage `#ce5d0f30`): **261 passed**, zero failed /
skipped / refused (239 executed, 22 cached); clean check, **0 lint findings**,
all five builds succeeded (`dedicated-final-gates.log`).

The root `nix develop .` pinned Bun **1.4.2** shell passed:

- Standalone TypeScript check of the new `interop/daemon-queue.ts`.
- The same five baseline desktop/launcher/scheduler test files listed in the
  historical design: **25 tests**.
- `daemon-queue`, `daemon-scheduler`, `daemon-bindings`, `daemon-bidirectional`,
  `daemon-owner`, `daemon-service`, `daemon-enrollment`, `cli-client`, `cli-matrix`.
  All passed; the matrix compared **2,551 exact cases**. See
  `dedicated-final-fixtures.log` for actual invocation results.

A broader ad-hoc TypeScript check also reaches existing scheduler-fixture typing
and `packages/server-metadata/src/auth-repository.ts` binding errors. Those are
not claimed clean and out-of-scope production TypeScript was not changed.
Codehygiene 0.5.0 inspected supported touched C/new TypeScript: C was clean;
fixture statement grouping/line wrapping improved, while the intentional
pre-attached promise-rejection handlers remain (the original promises are still
awaited and asserted). Blood is unsupported by that tool. It advertised 0.8.0;
no tool update was installed. `git diff --check` passed.

## Owned ADM, final dedicated-thread binaries

Owned workspace `n-nanosync-queue-worker`, private directory
`/tmp/awi-1000/n-nanosync-queue-worker`, 1280×900, software Vulkan. All native
launches went through ADM, never the human display or a user manager. Disposable
state was initialized/enrolled/approved/linked by the real Blood commands.

The final `01-final-baseline.png` through `06-final-reopened.png` were all opened
with the image-capable read tool. They show:

- a real paused selected folder, then **Syncing / Queue Sync** during the held
  pass, with explicitly unavailable conflict observations;
- actual consent; Cancel queues nothing according to live daemon status;
- one Confirm from the GUI as the **only** queued submitter; public status
  confirms admission while the UI explicitly labels its data a previous snapshot;
- after release, **Sync completed**, healthy Paused, zero conflicts from an idle
  locked observation, and source preservation;
- close/reopen against the same live daemon without adding a pass.

`adm-final-verified-reopen.json` records exactly two passes/four distinct full
leases, not publication counts. `final-binaries.sha256` identifies the built
binaries used. Final native window-close, daemon and server exits were **0**;
the socket was removed. The workspace was destroyed and **all 11 recorded owned
PIDs were gone** (`final-cleanup.json`). Actual owner password, recovery key,
registration token and cached master key (including raw hex-decoded bytes) were
scanned against retained artifacts: **zero matches**. No private state, journals
or secret files were copied out. Screenshots contain only disposable paths,
identifiers and public status.

### Retained failures and limits

Earlier draft evidence is not presented as final passing output. One initial ADM
controller waited on `gui.err` instead of the actual stdout IDLE marker; the
unchanged HTTP timeout correctly failed the held request. That run queued no GUI
follow-up. Its same private client/server state was preserved for recovery, not
reset. The later final dedicated-thread walkthrough used fresh disposable state
and correct event barriers and passed on its first attempt.

**Follow-up on `53bde35`:** [activation and Quit investigation](desktop-lifecycle-evidence.md)
verifies two rebuilt reopened Quit exits without compositor close. The earlier
blank window was not reproduced and its cause is not claimed fixed; activation
remains blocked by the pinned UI's missing surface/token API.

An earlier reopened GUI's **Quit button** left a blank live window until explicit
ADM compositor close, which then exited 0. No activation/lifecycle workaround was
added to production. The final run verifies native window close/reopen; it does
not erase that Quit limitation or claim full lifecycle parity. The earlier
workspace's 18 recorded owned PIDs were also checked gone; see `pool-run/`.

Initial fixture failures exposed the old status-as-drain assumption and strict
pre-extension status/stderr expectations. They were fixed at the public fixture
barriers/contracts, not by relaxing production ownership or durability. The
local-apply fixture now waits for actual public shutdown acknowledgment before
releasing its FIFO, rather than assuming signal delivery was already handled.

No cross-UID fixture, live systemd-manager lifecycle, physical GPU, installed
release, macOS/Windows/mobile or full desktop parity certification is claimed.
Private same-UID socket enforcement, ownership/crash handoff and bounded malformed
RPC behavior were retained and exercised by the affected fixtures. Second-launch
activation and all unrelated defaults remain untouched.
