# Experimental native Blood desktop

Opt-in Linux native `pkg/ui` client, not a production/default replacement for
`apps/desktop`. Setup uses the real Blood CLI and its existing daemon contracts;
there is no Bun/Electrobun/legacy client runtime. Synchronization and state storage
remain daemon-owned. Dashboard/sync/lifecycle evidence and remaining parity gaps
are recorded separately; this is not a cutover certification.

## Build and run

Requires Blood **0.0.23** and its matching std-store. This is now a member of
`blood-client/workspace.blood`; the **parent** `package.lock` pins the upstream UI
and client dependencies. The local Nix shell supplies native headers/libraries,
wgpu-native **29.0.1.1**, Zenity, xdg-utils, GLib's `gio` launcher and systemctl. It changes no global
packages, production services or release defaults.

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
cd blood-client/desktop
nix develop "path:$PWD"
# The native offscreen runner regression needs Vulkan; software is sufficient.
VK_DRIVER_FILES="$NANOSYNC_DESKTOP_SOFTWARE_ICD" blood test nanosync_desktop
blood check nanosync_desktop
blood lint nanosync_desktop
blood build nanosync_desktop.main -o .blood/nanosync-desktop
blood build nanosync_cli.main -o .blood/nanosync

export NANOSYNC_CLI_PATH="$PWD/.blood/nanosync"
export NANOSYNC_CLIENT_DIRECTORY=/absolute/private/client-state
.blood/nanosync-desktop
```

The CLI path is mandatory, absolute, and never resolved through PATH. When set,
the client directory must also be absolute. The launcher already supplies an
explicit resolved directory. An unset directory retains read/control CLI-default
behavior, but **setup is unavailable** until an explicit directory is selected.
Invalid configuration displays an error without launching commands.

Trust the configured CLI and native runtime helpers: they run as your user.
Opening/closing the app never starts/stops a daemon. Start the same CLI's
`client daemon --client-dir DIRECTORY` separately, or explicitly consent to Quick
Setup. Native helper programs (`zenity`, `systemctl`, `xdg-open`, `gio`) use the
runtime PATH supplied by the desktop environment/development shell. Open Folder
also requires a file manager registered for `inode/directory` in that session.

### Native graphics

A Wayland/X11 session, compatible Vulkan driver/loader and fonts are required.
Keep the Nix shell active. For software rendering, including isolated ADM:

```sh
VK_DRIVER_FILES="$NANOSYNC_DESKTOP_SOFTWARE_ICD" .blood/nanosync-desktop
```

This is not a standalone release artifact. An incompatible Vulkan stack can abort
inside upstream wgpu. Blood 0.0.23's confinement needs compiler-local SDK headers;
the shell copies the pinned SDK into its compiler tree. Its wrapper permits GNU
assembly only for the UI's allowlisted native translation units. Do not reuse it
as an untrusted-package compiler. No upstream/compiler sources are modified.

## Opt-in installed Linux preview

Build both native binaries above, then, **inside this desktop Nix shell**:

```sh
bash package-test.sh .blood/nanosync .blood/nanosync-desktop
bash package.sh .blood/nanosync .blood/nanosync-desktop /absolute/new-preview.tar.gz
```

Extract the archive into a private installation prefix (spaces are supported),
put its `bin` directory on PATH, and launch
`share/applications/nanosync-blood.desktop` using the desktop's launcher or
`gio launch`. The entry runs `nanosync desktop`; the installed CLI resolves
`../lib/nanosync-desktop/nanosync-desktop`, sets its own absolute CLI path and
explicit resolved client directory, and never falls back to the legacy runtime.
For another client directory, run `PREFIX/bin/nanosync desktop --client-dir DIRECTORY`.
A CLI-only prefix reports `DESKTOP_NOT_INSTALLED` (JSON stderr, exit 2).

The companion wrapper supplies the shell's Nix library/font/helper paths at
runtime; opening the installed app does not require keeping the shell active.
**This archive is Nix-backed, not portable or release-certified**: its referenced
Nix store paths must remain present (the tarball itself is not a GC root). It does
not bundle a file manager, install a service, register a global desktop entry, or
change default builds/installers. Open Folder requires an `inode/directory` handler
in the user's session. Under the approved existing-window activation exception,
a same-directory/display launch refuses the duplicate with a diagnostic; it does
**not** focus the existing window. Switch to that window manually. See the
[installed workflow evidence](../desktop-installed-evidence.md) for exact runtime
checks and remaining limits; earlier evidence below remains valid for its scope.

## Setup workflows

- **Quick Setup:** explicit install/enable/start consent; Cancel issues nothing.
  Reuses `client daemon --make-systemd`, which refuses customized units. Then
  runs `systemctl --user daemon-reload` and `enable --now nanosync.service`.
  Readiness requires a decoded daemon status, retried with bounded probes—not a
  successful systemctl exit. Failure shows the exact quoted foreground command.
  A partial install/start is not rolled back or silently stopped. No lingering,
  system-wide service or privileged setup is requested.
- **Enrollment:** URL, alias and device name; confirmation opens a hidden native
  owner-password dialog. Cancel there sends no enrollment request. Pending cards
  show the exact device and verification code. Resume uses the saved identity
  without asking for a password. Denied/expired requests offer deliberate fresh
  enrollment, with URL/alias pinned and identity-replacement warning.
- **External administration:** discovers only public `/v1/capabilities` metadata;
  never forwards enrollment credentials. A button appears only for an enabled,
  advertised, canonical HTTP(S) `/admin` URL without credentials/query/fragment.
  The worker revalidates before requesting the system browser. No server page is
  loaded inside the application. Opener exit zero means launch **requested**,
  not proof a browser rendered the page.
- **Vault linking:** lists actual remote vault names/IDs and local unlocked state.
  Choose an existing absolute folder directly or through the native directory
  picker. Picker Cancel preserves the previous path. A locked vault requests its
  recovery key, **not** the owner password, in a hidden dialog. Cancel/wrong key
  does not link a folder. A nonempty folder needs its separate explicit opt-in;
  both desktop preflight and the daemon retain the confirmation boundary.
  Successful links enable automatic synchronization. Multiple nonoverlapping
  replicas are supported; overlap rejection remains daemon-owned.
- **Disconnect/remove:** separate confirmation, force unchecked each time. Ordinary
  refusal is visible. Force explicitly acknowledges discarded pending sync state;
  it never grants file deletion or remote revocation. Local files/remote data
  remain, including unsynced plaintext. Removing a local registration does not
  revoke the server's device credential.

One worker/action at a time; the window stays responsive. Form Cancel is available
before submission and native dialogs have their own Cancel. After submitting a
daemon mutation there is no pretend rollback or in-flight cancellation. Refresh
invalidates forms/confirmation, rereads all sections after operations (including
failure), and removes stale actionable data on failure. Retry connection recovers
from daemon downtime without resetting state.

## Dashboard, sync and lifecycle

- Folders are grouped by registered server, with an explicit missing-registration
  section rather than dropping orphaned bindings. Summary counts show paused,
  failed and conflict-bearing points separately. Counts distinguish observed conflicts
  from unavailable observations, and in-flight UI operations label older data as a
  previous snapshot. Scheduler labels include Syncing, follow-up queued, Sync queued,
  Needs attention, Paused and Watching; last success is an explicit UTC timestamp
  (or Not synced yet), never advanced by a dashboard read.
- Status refreshes every five seconds while idle, including recovery from daemon
  downtime. It never interrupts a setup form or sync confirmation, overlaps a
  worker, or discards the last operation notice. Manual Refresh clears forms and
  notices and retries immediately. Failed sections lose their stale action targets;
  unavailable information is not presented as an empty successful snapshot.
- **Sync Now / Queue Sync, Pause and Resume** require explicit confirmation.
  Cancel issues no command. Sync Now works while paused without enabling automatic
  sync; an already-running point can queue a full follow-up using the daemon's
  coalescing contract through the live coordinator. Pause lets active work drain and
  drops only an automatic queued follow-up, never manual work. The desktop does not stop the daemon.
- **Conflicts** use the daemon's persistent `openConflicts` count, not just a
  per-pass counter or arbitrary error text. Active observations use explicit null /
  unavailable, not stale counts or fabricated zeros. Omitted counts from older
  daemons still decode, also as unavailable. A successful explicit pass can report
  auto-merged files and newly created conflict copies. Review both versions in
  the folder, preserve the wanted contents, remove resolved copies and sync.
  There is no automatic winner selection or GUI conflict editor.
- **Open Folder** validates the selected saved absolute root again at execution,
  refuses missing paths, files and symbolic links, and uses `gio open` with an
  argument vector. GLib launches the registered file manager without waiting for
  its window lifetime (`xdg-open` can wait on the fallback application's process).
  Nonzero/timeout results are failures; zero means launch requested, not proof
  that a window rendered. Files and scheduler settings are not changed.
- **Close / Quit / reopen:** closing the window exits the native runner and lets
  an in-flight worker finish its bounded CLI operation; it never stops a separate
  daemon. Reopening rereads the actual daemon, not a persisted GUI snapshot.
  The existing CLI companion resolver forwards the explicit client directory.
  A private native file lock now refuses another window for the same canonical
  client directory and display (companion exit 3 with an explicit diagnostic).
  It requires a canonical, owned 0700 `XDG_RUNTIME_DIR`; unsafe ownership state
  fails closed with exit 2. The owned 0600 sentinel stays in that runtime directory;
  it is never unlinked/replaced, and the kernel releases its lock on process exit.
  Different directories/displays are independent. No activation IPC is added.
  **Approved existing-window activation exception:** the user accepted manual
  switching ("yeah that’s fine. Keep working" in response to "already open; switch
  to it yourself"). The duplicate diagnostic directs you to use the existing
  window; it does **not** focus it, including through the installed desktop entry.
  Activation remains technically unavailable in the pinned native UI, which
  exposes neither XDG token activation nor the native Wayland surface required
  by that protocol. GApplication uniqueness alone cannot focus that foreign window.
  The [activation API investigation and options](../desktop-lifecycle-evidence.md)
  records that limitation, not an outstanding requirement to replace the frontend.
  The detached CLI's `launched:true` means spawned, not activated.

## Secrets and integration boundary

Secrets never enter dashboard fields/state, argv, environment variables, temporary
secret files, screenshots or application logs. Native dialog stdout goes directly
to the worker's existing daemon RPC. Dialog separators are removed without
trimming meaningful secret/path whitespace. Errors use known codes and operation
context, never arbitrary daemon stderr/messages. RPC progress events are consumed
but suppressed through the CLI's shareable, per-handle `Rpc` service. Ordinary CLI
event/exit/stream behavior is unchanged. The dashboard subprocess decoder validates
sync-progress NDJSON frames before interpreting a final error envelope, without
showing the progress diagnostics.

Secret strings/process-capture buffers are transient allocations: this does **not**
promise complete heap/swap/core-dump zeroization. The daemon intentionally persists
its existing enrollment credentials and successfully unlocked vault keys. An
unlock can succeed before a later link fails; its cached key is not rolled back.

Existing dashboard reads/Sync/Pause/Resume still use argument vectors with
`--json --non-interactive` and explicit directory. New setup RPCs reuse
`connections.enroll/remove`, `vaults.list/unlock`, `points.connect/disconnect` and
`status`, with the existing parameter names. No shell interpolation, new RPC
methods, direct client-state edits, schema changes or automatic force/yes flags
are introduced. GUI stdout emits only `NANOSYNC_DESKTOP_READY` and
`NANOSYNC_DESKTOP_IDLE` lifecycle markers, never request/response data.

## Verification and limits

See [desktop setup evidence](../desktop-setup-evidence.md) for commands, inspected
screenshots, real-service behavior and cleanup. See [desktop sync evidence](../desktop-sync-evidence.md)
for the dashboard/control/lifecycle run and its follow-up on `16a5bef`: duplicate
refusal, the then-open activation/Queue Sync gaps, and successful automatic post-close
transfer in both directions against the final native stack. Later disposition and
Queue Sync evidence below supersede those open-gap labels, not the observations.
The unit tests cover consent, cancellation, one-shot submission,
pending/fresh identity selection, force/nonempty
opt-ins, stale state, secret-safe errors and administration-link eligibility.

Linux x86-64/ADM software Vulkan is the tested target. Successful installed-GUI
Quick Setup with a real private systemd user manager is now verified in a
[networkless disposable VM](../desktop-quick-setup-evidence.md). Login persistence,
browser rendering, physical GPU, screen-reader, macOS/Windows/mobile and
installed-release certification are not claimed. Tray and
notifications remain unimplemented. Existing-window activation is the approved
exception above: duplicate windows are refused, not focused. The follow-up verified
automatic post-close transfer in both directions with the independent `16a5bef`
daemon fix, but does
not certify full desktop parity. [Active-pass Queue Sync evidence](../desktop-queue-evidence.md)
now includes a real native daemon/server barrier, live Queue Sync, Cancel/Confirm,
exactly one coalesced follow-up and explicit unavailable conflict rendering. That
run also records a historical reopened-window Quit limitation. The
[lifecycle follow-up on `53bde35`](../desktop-lifecycle-evidence.md) verifies normal
close and two reopened Quit exits on rebuilt binaries, zero remaining windows and
a still-reachable real daemon, plus an offscreen runner regression. The earlier
blank live window was not reproduced; its cause is not claimed fixed. The
[installed walkthrough](../desktop-installed-evidence.md) separately verifies
native installed-entry enrollment/approval/resume, link/unlock, real conflicts,
Sync Now/pause/resume, Open Folder in a real file manager, file-preserving
disconnect, and close/reopen/Quit with the real daemon still reachable. Active-pass
Queue Sync retains its separate barrier proof; it was not rerun in that walkthrough.
Duplicate refusal is verified and accepted, never counted as focus success.

### Remaining release gates

Successful **GUI-triggered Quick Setup** enable/start/readiness with a real user
systemd manager is verified for the Nix-backed installed preview in a
[disposable Linux VM](../desktop-quick-setup-evidence.md): Cancel left no unit;
Confirm started the installed CLI under the actual user manager; real status RPC
and the rendered success notice established readiness; GUI exit left it running;
explicit stop/disable removed ownership/socket before guest teardown. The earlier
ADM run's no-manager failure evidence remains valid for that environment.
Installed daemon login/reboot and supported-release verification remain open in
the [full parity checklist](../FULL-PARITY-CHECKLIST.md#client-daemon).

The Nix-backed extracted archive verifies the opt-in companion seam, paths with
spaces, missing-companion failure and no legacy runtime fallback. It does **not**
close the checklist's **Release and cutover** installed-artifact gate. Portable
runtime/dependency closure and GC retention, normal installer/launcher integration,
signing/distribution and licensing, supported display/GPU/accessibility coverage,
and existing-state upgrade/rollback still require release evidence. No default
packaging route or cutover approval changes. Earlier evidence reports' open-focus
labels predate the approved exception; their runtime observations remain valid.

Very long single lines can clip. Native dialogs have no artificial user-input
deadline; closing the main window while a dialog is open can leave the process
waiting for that dialog.
The retained `fixture-cli.py` is only an opt-in old dashboard test double, never
setup runtime or evidence for real-daemon interoperability.
