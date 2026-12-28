# Native Blood desktop sync evidence — base `58fbb31`

**Lifecycle continuation on `53bde35`:** [activation API and reopened Quit evidence](desktop-lifecycle-evidence.md)
records rebuilt close/reopen/Quit verification, the unreproduced historical blank
window, and the concrete pinned-UI blocker to standard Wayland activation.
Duplicate refusal is still not activation.

**Continuation on `16a5bef`:** see [the follow-up below](#follow-up-on-16a5bef).
Duplicate windows are now refused (not activated), and automatic post-close sync
passed in both directions on the final native stack. Activation and live Queue
Sync remain explicit gaps. [The investigation at `5a7c5c7`](desktop-queue-design.md)
reproduces blocked active-pass status and noncoalesced live RPC requests, and
records the required concurrency/status design and exact tests. It changes no
production code or second-launch behavior. The original walkthrough below
remains historical.

**Partial parity, not desktop cutover certification.** Implements desktop-sync
only: grouped dashboard/status, conflict presentation, explicit sync/pause/resume,
Open Folder and status/lifecycle recovery. Two remaining live gaps are recorded
below, not counted as passing checkpoints. No setup flow, daemon/server/sync
algorithm, wire/disk schema, release output or production default was replaced.
No legacy fallback, staging, commit, push, delegation or goal update was used.

Read against `parity-baseline.md`, `fe20891` desktop UI/native/docs/tests and the
existing [desktop setup evidence](desktop-setup-evidence.md). That earlier work's
setup certification and limits are not extended to real user-service login,
browser rendering, native dialogs during close, other platforms or releases.

## Change boundary

- `desktop/{main,client}.blood`: server-grouped folders (including explicit
  unavailable-registration handling), scheduler/paused/failure/conflict counts,
  UTC last success, persistent conflict counts and safe per-pass merge summaries.
  Guarded five-second polling does not interrupt setup/consent or overlap workers;
  manual Refresh retries immediately and failed sections lose stale targets.
- Sync/Queue Sync, Pause and Resume retain explicit confirmation and daemon-owned
  work. Manual sync remains available while paused; an externally running point
  can queue follow-up work. No GUI rollback, implicit enable, force or daemon start.
- `desktop/setup.blood`: only the new Open Folder action and checked launcher
  helpers. Rechecks a saved absolute root, refuses files/symlinks/missing roots,
  and calls GLib `gio open` using arguments, not shell text. A nonzero/timeout
  result is a failure; zero says launch requested, not window rendered.
- `desktop/flake.nix`: adds GLib's maintained launcher to the existing project
  SDK shell. Same upstream GitHub-pinned nixpkgs; no global install or new input.
- `desktop/{client_tests,sync_tests}.blood` and README: deterministic coverage of
  polling/consent/stale state, once-only queued sync, optional conflict counters,
  UTC bounds, secret-safe summaries, folder validation/arguments/opener failure,
  and Quit issuing only a window effect. Existing setup tests remain intact.

## Final gates

Blood **0.0.23**, Linux x86-64; all Blood commands used the **desktop Nix SDK**:

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
cd blood-client
nix develop path:./desktop --command sh -ec '
  blood test --all-reaching
  blood check
  blood lint
  blood build nanosync_cli.main -o desktop/.blood/nanosync-final
  blood build nanosync_daemon_preview.main -o desktop/.blood/nanosync-daemon-preview
  blood build nanosync_server_preview.main -o desktop/.blood/nanosync-server-final
  blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop-final'
```

- **253 passed**, zero failed/skipped/refused; clean check; **0 lint findings**;
  all four native binaries built. Includes **19 desktop tests** (previously 14).
  Final log: `/tmp/ns-desktop-sync-final-gates.log`.
- Pinned Bun **1.4.2**, used only as test oracle, not desktop/service runtime:
  **25 baseline desktop/launcher/scheduler tests**, `interop/daemon-bindings.ts`,
  `interop/cli-client.ts` (including hidden PTYs, enrollment/recovery, two replicas,
  removal/file-preservation/service guards) and **2,551 exact CLI matrix cases**
  all passed. Native CLI fixtures ran with legacy/helper executables absent.
  Log: `/tmp/ns-desktop-sync-fixtures.log`.
- `git diff --check` passed. No supported production-language functions were
  changed for codehygiene (`.blood`/Nix are unsupported); no hygiene-clean claim.

The first shell-only gate launch lacked Nix in Herdr's server PATH; it was rerun
with the explicit PATH above. Initial development tests exposed type/ownership
errors, and the first lint advised Copy on the summary struct; these were fixed
before the final complete gate. None of those runs is counted as a final pass.

## Owned ADM walkthrough

Only workspace **`n-nanosync-desktop-sync`** was created/used, with private HOME,
XDG directories, Wayland display and D-Bus, resized to 1280×900. Initial creation
with custom geometry failed before returning a workspace; normal create + resize
succeeded. All native applications, CLI/owner commands, real daemon and real
server ran through `adm exec` inside this workspace. No human display or units,
existing user service, production state or legacy runtime was used.

The real Blood CLI initialized a disposable server and vault using private owner
password/recovery files, enrolled/approved one device, and linked two real folders.
The native Blood server preview served an explicitly printed loopback port. The
CLI daemon owned the real private `daemon/control.sock` (verified mode **0600**).
Both folders started this walkthrough paused after real successful syncs.

Readiness used server listening lines, daemon `Client daemon listening at ...`,
GUI `NANOSYNC_DESKTOP_READY` / completed `NANOSYNC_DESKTOP_IDLE`, actual native
windows, CLI exit records and filesystem events/content assertions. No sleeps or
wall-clock performance assertions selected workflow boundaries. Every retained
screenshot was opened with the image-capable read tool.

Local ignored artifacts: **`desktop/.blood/evidence/desktop-sync/`**. They include
sanitized logs, assertion summaries, screenshots and the disposable probe driver.

| Checkpoint | Real observation / inspected screenshot |
| --- | --- |
| Baseline | Actual registered server, two grouped roots, paused states, UTC last successes, zero failures/conflicts; `01-baseline`, `02-selected`. |
| Explicit sync / Cancel | Cancel preserved local concurrent edit and issued no sync. Confirmed Sync Now on the paused first root created exactly one conflict; paused remained true. `03-sync-consent`, `04-conflict`. |
| Conflict presentation | Status reported `openConflicts:1`; canonical file contained `remote choice`, preserved conflict copy contained `local choice`, both asserted byte-for-byte. No winner was chosen by the GUI. Reopen retained the count; `09-final-reopened`. |
| Conflict resolution | Deliberately removed the conflict copy, then confirmed Sync Now in the final GUI. Real status changed 1→0 and paused stayed true; `11-final-resolve-consent`, `12-final-resolved`. |
| Open Folder | Initial xdg-open fallback returned zero without a window, then could wait on Thunar's lifetime. Final implementation uses gio. With a real pinned-Nix Thunar and a private `inode/directory` association, GUI Open Folder produced the actual `first - Thunar` window and correct root/file view; `10-final-open-folder`. No mocked opener. |
| Resume / Pause | Resume Cancel retained paused=true. Confirm changed real IPC status to false/Watching; Pause confirmation changed it back to true. Last success was retained through pause and daemon restart; `13`–`16`. |
| Daemon down / recovery | Stopped only the owned daemon. Automatic status refresh showed unavailable errors and removed stale actions, rather than successful empty state. Explicit restart/readiness and Refresh restored the same two paused bindings/files; `17`, `18`. |
| Scheduler failure / retry | Stopped only the owned server, then GUI Resume produced Needs attention for the enabled point while the other stayed paused. Restarted the same disposable server/port; confirmed GUI Sync Now cleared the error without enabling the other point; `19`–`21`. |
| External changes | Resumed the second root with real CLI. Automatic GUI refresh showed both Watching without manual Refresh; `22-both-watching`. |
| Normal close | ADM normal window-close exited final GUI with code 0; no windows remained. A newly written first-root file automatically appeared byte-identically in the second root with no GUI and before any explicit retry; `23-closed`, `lifecycle.json`. **Reverse direction failed; see below.** |
| CLI reopen | Copied final binaries into a disposable prefix. CLI-only invocation returned `DESKTOP_NOT_INSTALLED`, exit 2. After adding the native companion, real CLI launch from outside the checkout selected that prefix/explicit client directory and reread the actual daemon, including the second point's real error; `24-launcher-reopened`. This is a copied-prefix seam test, not release packaging certification. |
| Second launch | Same-directory/display invocation created **two windows**, not activation of one; `25-second-launch-gap`, `second-launch-windows.json`. This baseline checkpoint is **not passed**. |
| Quit | Closed the extra owned window; clicked Quit on the remaining window. Both GUI PIDs were gone; real CLI status still reached the daemon with both bindings. `status-after-quit.out`, `lifecycle.json`. |

Thunar was obtained transiently from the same pinned upstream nixpkgs revision;
its MIME association existed only in ADM's disposable XDG directories. It was
not installed globally or added as a production dependency. An early Bun-based
log watcher hit a socket-directory watcher error; the walkthrough used explicit
Python inotify synchronization instead. Coordinate changes from Thunar's tiling
also required cancelling an accidentally opened disconnect form; no disconnect
or force was submitted.

## Gaps / nonclaims

1. **Second-launch activation is unimplemented.** The pinned native UI exposes no
   supported activation API. No compositor-specific focus shim, fake activation
   marker or new cross-process ownership protocol was added in this minimal
   desktop scope. Reopen after normal close works; singleton parity does not.
2. **Post-close reverse transfer failed in the real daemon too.** First→second
   automatically transferred the new file. Writing a different new file on the
   second root then produced its generic scheduler error; explicit real CLI sync
   also returned `OPERATION_FAILED`. Source plaintext remained intact, the first
   root remained healthy, and the reopened GUI showed the actual error. Cause is
   undiagnosed, not attributed to the UI, and no sync-core/server/daemon changes
   or state resets were made to hide it. Full bidirectional lifecycle convergence
   is **not certified**. The blocked filesystem wait was not called a passing run.
   **Follow-up after `2692438`:** [daemon reverse-sync evidence](daemon-reverse-sync-evidence.md)
   diagnoses and fixes the journaled-apply/new-local-file boundary with a deterministic
   real Blood regression. It does not retroactively certify this GUI walkthrough.
3. Queue-during-active is covered by desktop state tests and existing deterministic
   Blood scheduler tests, plus baseline scheduler fixtures, **not** a synchronized
   live GUI Queue Sync walkthrough. No artificial slow server/test-only UI mode.
4. No actual systemd activation/login, external admin browser rendering, physical
   GPU, screen-reader, other compositor/platform/mobile or release certification.
   Main-window close during a native setup dialog retains the earlier documented
   wait-on-dialog limit; setup was not redesigned in this task.

## Sanitization and cleanup

Screenshots show only disposable identifiers/paths and ordinary fixture filenames.
Retained text logs were scanned against the actual password, recovery key,
registration bearer token and cached master key: **zero matches**. No secret files,
client-state snapshots, journals or browser profiles were copied out.
`redaction.json` records the scan. Plaintext preservation and the successful
post-close direction were asserted before destruction; the reverse file was kept
on its source, not discarded to force convergence.

Owned daemon and restarted server exited **0** under explicit graceful signals;
the daemon socket disappeared. Only `adm destroy n-nanosync-desktop-sync` was
called. Its directory was removed and all **14 recorded owned PIDs** were checked
gone (`cleanup.json`). The blocked disposable driver and private accessibility
services were removed with ADM. All Herdr terminals launched for gates/fixtures
were collected and removed. No unrelated workspace, display, service or agent was
stopped. Evidence/gaps were reported to `t1s3` with `hc send`.

## Follow-up on `16a5bef`

Still **partial parity**, not desktop-sync cutover certification. The independent
reverse-transfer fix is already in `16a5bef`; this continuation changes no daemon,
server, replica, CLI, production defaults, schemas, goal files or dependencies.
No staging, commits, pushes, delegation, user units or human display were used.

### Minimal duplicate-window guard; activation is not claimed

- `desktop/instance.blood` and the entry boundary in `desktop/main.blood` use the
  maintained native `std.os` directory/descriptor/flock APIs. No new C shim,
  compositor command, PID signaling protocol or activation socket is introduced.
- Identity is a BLAKE3 digest of an unambiguous JSON pair: canonical existing
  client directory (normalized absolute path if absent) and display. Wayland
  display names become normalized absolute socket paths under `XDG_RUNTIME_DIR`;
  X11 uses the display string. Directory aliases of an existing root coalesce.
- Require a canonical, real, same-UID 0700 runtime directory. Open the sentinel
  relative to its directory descriptor, nonblocking and no-follow; require an
  empty same-UID 0600 regular file with one link. Recheck file/directory inode
  identities after the nonblocking exclusive lock. Never remove/replace it.
  The lock covers runner/worker shutdown and is released by descriptor/process
  lifetime, not a PID record or a stale-file deletion heuristic.
- Contention exits **3** before opening a window and explicitly says activation
  is unavailable. Unsafe ownership state exits **2**, not an unlocked fallback.
  Different client directories/displays remain independent. An unsafe/missing
  `XDG_RUNTIME_DIR` therefore cannot open this desktop.
- Two deterministic Blood tests cover contention, scope separation, normalized
  paths, existing-directory aliases, release/reopen on the same inode, private
  modes, unsafe runtime paths, symlinks, hardlinks, directories and nonempty files.

`blood pkg info ui` / `ui.app` identify the upstream GitHub Blood v0.0.23
`f3fc22cb0bea` packages (ui digest `2d8c5fc9…`, app digest `477c6b5b…`). Inspected
public `Runner`/`Window` APIs and native `linux/{shell,wayland}_linux.c` provide no
supported existing-window activation/token/surface API. `set_visible` only changes
mapping, not activation. Private UI internals/cache sources were not patched, and
hide/show/recreate tricks were not used. `native-api.txt` records the inspected
public signatures.

**Live activation gap:** after opening a disposable Zenity foreground window,
launching the copied-prefix native companion again left that foreground window
focused. The existing nanosync window remained the sole nanosync window. Retained
`03-activation-gap.png` and `windows-activation-gap.json` show this; it is not
counted as baseline activation. The detached CLI still returns `launched:true`
when spawning a companion that subsequently refuses contention; that envelope is
not an activation acknowledgment and was not changed in this desktop-only scope.

### Final SDK gates and affected fixtures

All Blood commands ran from `blood-client` in `nix develop path:./desktop` with
`PATH=$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH`:

```sh
blood test --all-reaching
blood check
blood lint
blood build nanosync_cli.main -o desktop/.blood/nanosync-followup
blood build nanosync_daemon_preview.main -o desktop/.blood/nanosync-daemon-followup
blood build nanosync_server_preview.main -o desktop/.blood/nanosync-server-followup
blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop-followup
blood build nanosync_interop.main -o desktop/.blood/nanosync-interop-followup
```

**258 passed**, zero failed/skipped/refused (148 executed, 110 cached); clean check,
**0 lint findings**, all five builds succeeded. Final gate log:
`/tmp/ns-desktop-followup-final-gates.log`, copied as `gates.log` in the artifact
directory. The final rerun followed test-only hardening to use exclusively owned
scratch paths and explicit permissions, independent of host paths/umask. All four
runtime binaries were byte-identical to those exercised live (`live-binaries.sha256`).
Earlier iteration runs exposed test type/linear-lifetime errors and a catch-all
lint; those were corrected before the full passing gates.

From the repository root, the pinned `nix develop .` Bun **1.4.2** environment ran:

- The five desktop dashboard/single-instance/readiness and CLI launcher/scheduler
  test files: **25 passed**. The legacy activation test is an oracle, not proof of
  native activation.
- `interop/daemon-bindings.ts` with final daemon/CLI binaries: passed.
- `interop/cli-client.ts` with final CLI/server: passed, including hidden PTY
  prompts, enrollment/recovery, two replicas and preservation/service guards.
- `interop/cli-matrix.ts`: **2,551 exact cases** passed with legacy/helper
  executables absent.
- `interop/daemon-bidirectional.ts`: both ordinary and interrupted forward/reverse
  scenarios passed, including injected additions, preserved source inode,
  convergence, clear journals and stable idle checks.

Log: `/tmp/ns-desktop-followup-fixtures-final.log` (retained as `fixtures.log`).
The first fixture attempt accidentally selected profile Bun 1.3.3 and failed its
readiness test; it was stopped, not counted, and the complete suite above reran
successfully in the pinned project shell. No baseline code/test was altered.

`git diff --check` passed. Blood files are unsupported by codehygiene; the three
local Python evidence drivers passed syntax checks and codehygiene 0.5.0 with no
squiggles (NumPy supplied transiently through the same pinned upstream Nix input).
It advertised 0.8.0; nothing was globally installed or updated.

### New owned ADM walkthrough

Only **`n-nanosync-desktop-followup`**, directory
`/tmp/awi-1000/n-nanosync-desktop-followup`, was created/used and resized to
1280×900. All native launches, owner/CLI calls and real disposable Blood services
ran through `adm exec`, in its private HOME/XDG/Wayland/D-Bus environment. The
server selected an ephemeral loopback port. Real CLI initialization, vault
creation, device enrollment/approval and two-root binding/sync populated the
state. The actual daemon control socket was verified **0600**, unchanged.

Ignored local artifacts: **`desktop/.blood/evidence/desktop-sync-followup/`**.
All **seven** retained screenshots were opened with the image-capable read tool.
Readiness used native listening/READY/IDLE lines, real windows, process exits and
inotify/content barriers. No sleeps or timing/performance assertions were used.

| Check | Observed final-stack result / retained evidence |
| --- | --- |
| Baseline | Real server and two paused roots, UTC success values, no errors/conflicts; `01-baseline.png`. |
| Duplicate refusal | Two concurrently started companions both exited 3 without READY; original GUI PID/window stayed the only nanosync window. Copied-prefix CLI launch from outside the checkout also refused the duplicate. Sentinel was 0600, one link. `duplicates.json`, `windows-after-duplicates.json`, `02-no-duplicate.png`. |
| Activation limitation | Foreground Zenity kept focus after copied-prefix CLI second launch; no new nanosync window. `03-activation-gap.png`, `windows-activation-gap.json`. |
| Resume / external state | Confirmed GUI Resume changed the first actual point to enabled while the second stayed paused. Real CLI then enabled both; GUI Refresh showed both Watching with no failures. `04-resume-consent.png`, `05-both-watching.png`. |
| Normal close / both directions | Normal window-close exited final GUI 0; windows were empty. With **no GUI and no explicit sync/retry**, wrote `normal-close-first-to-second.txt` on first, awaited identical bytes on second, then wrote `normal-close-second-to-first.txt` on second and awaited identical bytes on first. Both sources remained byte-identical; real status ended enabled/idle/error-null for both. `normal-close-result.json`, `windows-after-normal-close.json`, `06-normal-closed.png`. |
| Reopen / Quit | Same final desktop reopened successfully on the same client/display, rereading both healthy Watching points. Clicked Quit; native process exited 0, windows became empty and real CLI still reached both enabled/healthy points. `07-reopened.png`, `reopened.exit`, `windows-after-quit.json`, `after-quit-status.out`. |

The normal-close control call exceeded the **outer shell tool's 60-second
operational timeout**, not a test assertion. The independent inotify driver
continued, saved the successful two-direction assertion/status record, then hit
BrokenPipe while replying to the disconnected controller and exited. The result
was inspected on disk, not inferred from a launch or timeout. No files, state or
services were reset and no manual sync was issued to force convergence. A fresh
ADM launch of the same final desktop then performed the documented reopen/Quit.
`apps.log` retains the controller failure; bounded convergence latency is not
claimed. This run supersedes only the prior post-close reverse-transfer gap,
not the original walkthrough's other untested platforms/workflows.

### Live Queue Sync remains unverified for an architectural reason

The final native foreground host has one synchronous worker:
`daemon/foreground.blood:foreground` drains `drive_foreground_actions` before
accepting a control peer, and `serve_foreground_peer` invokes
`run_foreground_sync` synchronously. That function drains actions before replying.
A `status` request sent during a real pass therefore waits behind it; it cannot
supply this GUI a live `running:true` snapshot. A slower/gated server would block
status too, not expose a genuine Queue Sync control. No fake status, artificial
production UI mode, new daemon hooks, private-IPC relaxation or scheduler changes
were added to manufacture that screenshot. Existing deterministic native desktop
and scheduler tests plus baseline scheduler fixtures pass; **live GUI Queue Sync
is not certified**, and concurrent daemon dispatch is outside this change.

**Investigation at `5a7c5c7`:** [active-pass Queue Sync design/evidence](desktop-queue-design.md)
uses a new owned ADM workspace and the rebuilt real native stack behind an
external HTTP event barrier. Status waited until the active pass ended and then
reported `running:false`; two sync requests written during that pass produced
two separate full passes, not one shared follow-up. The inspected GUI showed
Working with its prior paused snapshot, not Queue Sync. Status also takes the
registry/replica leases held by a pass, so merely adding a thread is insufficient.
The safe coordinator/worker, subscriber/drain and explicit conflict-freshness
changes exceed this scoped checkpoint. No guarantees were weakened; once-only
live GUI follow-up remains blocked, not passed.

### Sanitization and cleanup

Only disposable identifiers/paths and fixture filenames appear in inspected
screenshots. Retained runtime text artifacts were checked against the actual owner
password, recovery key, registration token and cached master key: **zero matches**
after sanitization (`redaction.json`). No secret files, private client/server
state, SQLite journals or browser profiles were retained.

After Quit, only the two known owned services received SIGTERM through their
exact Linux pidfds; both terminated and the private daemon socket disappeared
(`shutdown.json`). Because their original probe parent had exited after the
controller disconnect, service exit codes were unavailable and are **not**
claimed to be 0. The daemon remained reachable before that explicit shutdown.
Only this owned ADM workspace was destroyed; `cleanup.json` records workspace
removal and checks that every recorded owned PID is gone. All Herdr terminals
started for gates/fixtures/hygiene were collected and removed. Evidence and
remaining gaps were reported to `t1s3` with `hc send`.
