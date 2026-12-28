# Native Blood desktop sync evidence — base `58fbb31`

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
