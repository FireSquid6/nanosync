# Installed Blood desktop preview — base `0655aa1`

**Partial desktop parity, not completion/cutover. Existing-window activation is
still blocked by the approved upstream UI.** This run adds an opt-in Nix-backed
native archive and verifies its installed entry against the real Blood daemon.
Existing setup/sync/queue/lifecycle evidence is preserved, not relabeled as rerun.

## Scope and changes

Worktree: `/home/firesquid/worktrees/nanosync/parity-desktop` on minibox-one,
starting at pushed `0655aa1`. No Blood application code, dependency pin, native
cache, legacy/default packaging/routing, service implementation, or goal state
changed. No staging, commits, pushes or delegation.

- `desktop/package.sh`: takes built Blood CLI/native desktop and a new archive
  path. Emits `bin/nanosync`, `lib/nanosync-desktop/{nanosync-desktop,native}`,
  `share/applications/nanosync-blood.desktop` and a limitations notice. The
  companion wrapper supplies the project shell's native library/font/helper
  paths; the desktop entry invokes the real installed CLI's `desktop` command.
- `desktop/package-test.sh`: exact native payload comparisons, installed layout,
  paths with spaces, wrapper syntax, overwrite refusal, and missing companion
  (JSON stderr `DESKTOP_NOT_INSTALLED`, exit **2**, no stdout or client creation).
- `desktop/README.md`: opt-in packaging/install instructions and limitations.
  The checklist only gains this evidence link; no unchecked gate is marked done.

This is an actual extracted, launched native artifact, **not a portable release**.
Its Nix store references must remain available; a tarball is not a GC root.
There is no system/global installer, desktop-entry registration, bundled file
manager, dependency-closure export, signing or distribution/license certification.
Default release scripts still use their existing route.

## Activation: first investigation and concrete blocker

The initial commands, before packaging or runtime work, were:

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
cd blood-client
blood --version
blood pkg info ui
blood pkg info ui.app
blood map --sig 'ui.app.Runner*' 'ui.Window*'
```

Blood **0.0.23** (`#304e45c1`, store vintage `#ce5d0f30`). Both dependencies still
resolve to upstream `https://github.com/anomalyco/blood.git`, tag `v0.0.23`,
revision `f3fc22cb0bea`:

- ui: `2d8c5fc9a8c72a319e504cd822a4dd6c45770d2f3694f727d7c91d4114fbfb63`;
- ui.app: `477c6b5bb9afb53cc66b83e156c159160a6330dd7b17dea0114ee75511226115`.

Re-inspected those cached packages' public Runner/Window signatures,
`host/abi.blood`, `ui_host_abi.h` and `linux/wayland_linux.c`. No supported
existing-window activation/token API or native `wl_surface`/`wl_display`
accessor exists. The host handle is opaque. `WINDOW_ACTIVATING` is an open/show
surface-mode flag, not an existing-window Wayland activation operation.
`reg_global` at line 894 does not bind `xdg_activation_v1`;
`create_toplevel` at line 996 assigns the title-derived app ID;
`wayland_set_visible` at line 1245 maps/unmaps/recreates the toplevel role, not
activates it. A GApplication transport alone cannot activate this private foreign
surface. No pin/fork, private struct access, hide/show, compositor focus command,
urgency substitute, replacement window or fake activation marker was introduced.

Exact runtime failure through the **installed desktop entry**: a separately
launched foreground Zenity window remained focused after another `gio launch`.
There was one nanosync window, still unfocused. `launcher.log` reports:

```text
Desktop
Launched: true
Desktop already open for this client directory and display. Native window activation is unavailable; use the existing window.
```

`Launched: true` is the existing detached CLI spawn result, **not activation**.
See `activation-windows.json` and inspected `17-activation-blocked.png`.
GIO/ADM process launches here are not a real gesture-aware desktop-shell launcher;
no authentic-token activation success is claimed. The supported upstream dependency
needed remains an operation consuming the launcher token on its own existing
native window/surface, plus stable application identity. The prior
[protocol investigation](desktop-lifecycle-evidence.md) remains applicable.

## Build and package checks actually run

From `blood-client`, with PATH as above:

```sh
nix develop path:./desktop --command sh -ec '
  blood guide > desktop/.blood/evidence/desktop-parity/blood-guide.txt
  export VK_DRIVER_FILES="$NANOSYNC_DESKTOP_SOFTWARE_ICD"
  blood test nanosync_desktop
  blood check nanosync_desktop
  blood lint nanosync_desktop
  blood build nanosync_cli.main -o desktop/.blood/nanosync
  blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop'
nix develop path:./desktop --command bash desktop/package-test.sh \
  desktop/.blood/nanosync desktop/.blood/nanosync-desktop
nix develop path:./desktop --command bash desktop/package.sh \
  desktop/.blood/nanosync desktop/.blood/nanosync-desktop \
  desktop/.blood/evidence/desktop-parity/preview.tar.gz
bash -n desktop/package.sh desktop/package-test.sh
git diff --check
```

`build.log`: **24 executed/passed**, zero failed/skipped/refused; clean check,
**0 lint findings**, both builds succeeded. `package-test.log`: final package
self-check passed, including its expected refusal to overwrite an existing archive.
The first self-check incorrectly expected missing-companion exit 5; actual CLI
exit is 2. Only the new test expectation was corrected, then the test passed
and passed again after runtime teardown. No production exit contract changed.
No full-workspace/CLI-matrix/legacy oracle rerun is claimed.

## Owned installed-app walkthrough

Created only ADM **`n-nanosync-parity-desktop`**, 1280×900, directory
`/tmp/awi-1000/n-nanosync-parity-desktop`. Commands:

```sh
adm --version                         # 0.1.0
adm create --name nanosync-parity-desktop --width 1280 --height 900
adm exec n-nanosync-parity-desktop nix develop \
  path:/home/firesquid/worktrees/nanosync/parity-desktop/blood-client/desktop \
  --command python3 \
  /home/firesquid/worktrees/nanosync/parity-desktop/blood-client/desktop/.blood/evidence/desktop-parity/probe.py
```

The ignored evidence driver extracts `preview.tar.gz` under private HOME into
`parity state/installed prefix`, changes working directory to `parity state`,
and runs `gio launch .../share/applications/nanosync-blood.desktop`. Before each
launch it removes `LD_LIBRARY_PATH` and `FONTCONFIG_FILE`, and supplies a PATH
containing this installed CLI, native helper directories and `/usr/bin:/bin`,
not the user Nix profile's legacy executable/Bun. The companion wrapper restores
its packaged native runtime paths. The GUI displays that installed absolute CLI
and the explicit default client directory `PRIVATE_HOME/.nanosync`.

All app/service/owner/helper operations ran in the private ADM environment.
The real installed CLI initialized disposable `parity state/server state`, created
`parity vault`, then served only **127.0.0.1:41763**. A free loopback port was
selected before launch (a bind race would fail readiness, not manufacture success).
The separately owned real daemon used `PRIVATE_HOME/.nanosync/daemon/control.sock`.
Owner/recovery material stayed in private 0600 files; native secret dialogs were
typed by the controller without exposing values in tool arguments or screenshots.
Approval used the installed owner CLI, not direct database/state edits.

Controller calls use, from the worktree root:

```sh
python3 blood-client/desktop/.blood/evidence/desktop-parity/control.py '{"action":"bootstrap"}'
python3 blood-client/desktop/.blood/evidence/desktop-parity/control.py '{"action":"daemon"}'
python3 blood-client/desktop/.blood/evidence/desktop-parity/control.py '{"action":"launch"}'
python3 blood-client/desktop/.blood/evidence/desktop-parity/control.py '{"action":"status"}'
```

These drivers retain the exact CLI argument vectors and ADM interactions; they
are local evidence helpers, not runtime/package dependencies. Service readiness
used actual listening output, GUI readiness used actual discovered windows and
inspected rendered controls/status, and operations used real CLI replies and
process waits. No sleeps or wall-clock speed assertions were used. ADM launch
PIDs, spawn success and screenshots of a working spinner were not counted as
completed operations.

| Installed workflow | Actual observation / retained evidence |
| --- | --- |
| Offline / Quick Setup | App did not start a daemon silently. Cancel left no unit. Confirm created only the private generated unit; absent private user manager produced the explicit foreground-command guidance, not readiness. `01`–`03`, `private-unit.txt`. Successful systemd enable/start/login is **not** passed. |
| Enrollment | Hidden owner dialog, exact pending device/code, owner approval, Resume registered the device without another password dialog. `05`–`08`, `approval.json`. |
| Vault link/unlock | Selected real locked vault, entered an existing root containing spaces, explicitly opted in to existing files, supplied recovery key in hidden native dialog. Link enabled sync; `keep.txt` remained exact. `09`–`10`, `linked-status.json`. |
| Dashboard | Real server/vault/folder, Watching/Paused labels, UTC last success and persistent conflict count matched daemon replies. `10`–`15`, `18`–`21`. |
| Pause / Sync Now / Resume | Pause Cancel retained enabled state, Confirm paused. Sync Cancel retained lastSuccess; Confirm advanced it while staying paused. Resume returned to enabled/Watching. `pause-cancel.json`, `paused.json`, `sync-cancel.json`, `sync-confirm.json`, `resumed.json`. |
| Real conflicts | CLI fixture prepared a second replica and divergent binary edits while paused, without editing daemon state. GUI Sync Now created one real conflict copy; dashboard showed `Open conflicts: 1` and the no-winner guidance. `conflict.py`, `conflict-status.json`, `21-conflict.png`. |
| Disconnect | Cancel retained both bindings. Ordinary Confirm removed the selected first binding without force; original `keep.txt` and **both** divergent binary versions remained. Second binding was retained. `22`–`23`, `disconnect-cancel.json`, `disconnected.json`, `preserved-payloads.json`. |
| Open Folder | Initially no handler: truthful visible failure, no mutation (`16`). After a real private Thunar registration, Open Folder rendered the actual selected second folder, with `diverge.bin` and `keep.txt` visible (`24-open-folder-real.png`), not merely opener exit zero. |
| Close / reopen / Quit | Normal native window close: actual exit **0**, no windows, daemon still reachable. Installed entry reopen reread the real healthy binding. Rendered Quit: actual exit **0**, no windows, daemon still reachable. `close-exit.json`, `after-close*`, `18-reopened.png`, `reopened-quit.json`, `after-quit*`. |
| Missing companion | Temporarily renamed only the owned installed companion; actual installed CLI returned exit **2**, empty stdout, JSON `DESKTOP_NOT_INSTALLED`. Restored it and the entry launched again. `missing.json`. No PATH/legacy fallback. |

### Real file manager, no global dependency installation

The starting ADM environment had no usable directory handler. Thunar was obtained
only through a transient extension of this project's shell and its same pinned
nixpkgs, not a global installation or changed flake:

```sh
nix develop --impure --expr '
let project = builtins.getFlake "path:/home/firesquid/worktrees/nanosync/parity-desktop/blood-client/desktop";
    pkgs = project.inputs.nixpkgs.legacyPackages.x86_64-linux;
in pkgs.mkShell {
  inputsFrom = [ project.devShells.x86_64-linux.default ];
  packages = [ pkgs.thunar ];
}' --command sh -ec 'command -v Thunar; test -f /nix/store/ih3h98hd0his52qyvmm8036021a1g9z4-thunar-4.20.10/share/applications/thunar.desktop'
```

`file-manager.py` copied its real desktop entry into **only** ADM's private
`XDG_DATA_HOME/applications`, resolving its Exec to the actual Nix binary, then
used `gio mime inode/directory thunar.desktop`. Nothing touched user associations.
No fake folder opener or marker was accepted as file-manager success.

## Driver limitations, verification and teardown

The first probe version captured GIO output pipes that the detached GUI inherited,
so its launch-response wait blocked. After normal close, restarted only that owned
probe with file-backed launch logs. This was test-driver plumbing, not an app fix.

For the last additional Quit, the first click immediately after closing tiled
Thunar missed during relayout. `25-final-before-quit.png` confirms a healthy live
window, not a blank/hung app. A second click on its rendered Quit removed the
window/process. The control client had timed out; its probe parent then hit
BrokenPipe while returning the wait result. Thus **no exit code is retained for
this last extra Quit**; the earlier independent reopened Quit has actual exit 0.
A separate installed CLI subsequently verified the real daemon still reachable
with the remaining paused/error-null binding (`final-status.json`). No historical
blank-window root cause is claimed fixed.

`finish.py`, launched through ADM, asserted exact original files and preservation
of both conflicting binary versions after disconnect, recorded installed binary/
archive SHA-256 values, and scanned then-retained artifacts against the actual
owner password, recovery text, registration token and encoded/raw cached master
key: **zero matches** (`redaction.json`). No private state/key/journal was copied
out. The subsequently retained app log contains only environment/public fixture
results and driver diagnostics; its destroyed-workspace ADM token is redacted.
All **26 screenshots** were opened with the image-capable read tool.

Only known owned daemon **996794** and loopback server **996790** received SIGTERM
through pidfds; waited for actual process exit and asserted daemon socket removal.
Their original Popen parent had exited, so final service exit codes are explicitly
**unavailable**, not asserted zero (`shutdown.json`). Then:

```sh
adm destroy n-nanosync-parity-desktop
```

Succeeded. Workspace directory removed; **all 25 recorded owned PIDs absent** in
`cleanup.json`, including ADM runtime, both probes, services, native windows,
Zenity, Thunar and accessibility helpers. No human desktop/process/service was
changed, stopped or inspected. No other ADM workspace was used/destroyed.

`bash -n`, final package self-check, Python driver syntax checks and
`git diff --check` passed. Codehygiene does not support the new shell files.
For the ignored Python drivers, the first hygiene invocation lacked NumPy; a
transient project-shell extension supplied it. Codehygiene **0.5.0** then flagged
long lines/statement walls; these executed evidence drivers were retained without
a clean-hygiene claim. It advertised 0.8.0; no tool was updated.

Remaining: supported existing-window activation; authentic gesture/token launch;
active-pass **Queue Sync** was **not rerun** here (retain
[existing real barrier evidence](desktop-queue-evidence.md)); successful private
systemd/login persistence; portable/signed/redistributable release/GC closure;
other compositor/display/GPU/accessibility/platform coverage. No full parity gate
or installed-release certification is claimed.

Local ignored artifacts and exact evidence drivers:
`blood-client/desktop/.blood/evidence/desktop-parity/`.
