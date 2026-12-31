# Desktop activation and reopened Quit — base `53bde35`

**Activation remains blocked by the pinned UI API, not passed as duplicate
prevention. Reopened Quit passed on the rebuilt native stack; the historical
blank live window was not reproduced and its cause is not claimed fixed.**

Scope: one desktop regression and documentation. No production runtime,
singleton guard, daemon, defaults, dependency locks, services or goal files were
changed. No staging, commit, push, delegation, legacy runtime or global install.
The [Queue Sync evidence](desktop-queue-evidence.md) remains the active-pass
certification; this run investigates its recorded Quit limitation.

## Supported activation: concrete dependency boundary

`blood pkg info ui` and `ui.app` still resolve to upstream
`https://github.com/anomalyco/blood.git`, tag `v0.0.23`, revision `f3fc22cb0bea`:

- ui digest `2d8c5fc9a8c72a319e504cd822a4dd6c45770d2f3694f727d7c91d4114fbfb63`;
- ui.app digest `477c6b5bb9afb53cc66b83e156c159160a6330dd7b17dea0114ee75511226115`.

The public Runner/Window signatures, `pkg/ui/host/abi.blood`,
[`ui_host_abi.h`](https://github.com/anomalyco/blood/blob/f3fc22cb0bea/pkg/ui/ui_host_abi.h),
and native Linux implementation were inspected, not patched in the package cache.
`Runner.window_handle` returns an opaque host handle, not a `wl_surface` or
`wl_display`. No supported activation-token consumption/request API or native
Wayland-object accessor exists. In
[`linux/wayland_linux.c`](https://github.com/anomalyco/blood/blob/f3fc22cb0bea/pkg/ui/linux/wayland_linux.c#L894),
`reg_global` binds xdg-shell, seats and other interfaces but not
`xdg_activation_v1`. `create_toplevel` sets an app ID derived from the window
title, not a desktop-entry/application identity supplied by this application.
`wayland_set_visible` maps/unmaps/recreates the role; visibility is not activation.
The native surface lives inside the private `LinuxShell` implementation.

The standard APIs do provide a route, but cannot operate on this window through
its current supported interface:

1. [XDG activation protocol](https://gitlab.freedesktop.org/wayland/wayland-protocols/-/blob/main/staging/xdg-activation/xdg-activation-v1.xml)
   (also inspected from the Wayland GitHub mirror): `activate(token, surface)`
   requires the **target's actual `wl_surface`**. A helper on a separate Wayland
   connection cannot substitute a title, app ID or the Blood host integer.
   Tokens come from the initiating client/launcher, commonly using its real
   input/focus serial, seat and requesting surface. They may be ineffective and
   the compositor retains focus-stealing policy. The receiver should consume and
   unset `XDG_ACTIVATION_TOKEN`, not copy it into unrelated child processes.
2. [Desktop Entry D-Bus activation](https://specifications.freedesktop.org/desktop-entry-spec/latest/dbus.html)
   transports an `activation-token` in `org.freedesktop.Application.Activate`'s
   `platform_data`. Receiving that method is **not** itself window activation.
3. Maintained [GApplication](https://docs.gtk.org/gio/class.Application.html)
   supplies registration, uniqueness and application activation signaling, not
   graphical focus for an arbitrary foreign window. GTK's
   [Window.present](https://docs.gtk.org/gtk4/method.Window.present.html) and GDK's
   [Toplevel.set_startup_id](https://docs.gtk.org/gdk4/method.Toplevel.set_startup_id.html)
   operate on GTK/GDK-owned windows/surfaces; they cannot wrap this private
   pkg/ui Wayland surface through a supported API.

### What could actually be exercised in ADM

Owned Sway advertises **`xdg_activation_v1` version 1**, global 44. Maintained
`wayland-info` **1.3.0**, obtained transiently from the desktop shell's same pinned
GitHub nixpkgs revision `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, exited 0.
No package was installed globally or added to production plumbing.

The final desktop's `WAYLAND_DEBUG=client` trace independently shows that
advertisement, with **no bind and no activate request** for that interface.
The actual second launch had neither `XDG_ACTIVATION_TOKEN` nor
`DESKTOP_STARTUP_ID`; ADM exec is a process launch, not a gesture-aware desktop
launcher. No token/serial was forged and no compositor focus command was used.
An authentic-token-to-nanosync activation test **cannot be exercised through the
pinned UI API**, even though the compositor supports the protocol. This is not a
claim that Wayland generally prevents application activation.

With a real foreground Zenity window, the rebuilt companion exited **3**, emitted
the existing explicit activation-unavailable diagnostic, emitted no READY, and
left Zenity focused. The original nanosync window remained the only nanosync
window, unfocused. `04-activation-unavailable.png`, `windows-activation.json` and
`duplicate-final.json` record this **failing activation checkpoint**. The private
same-client/display singleton is unchanged; its security regressions still pass.

### Viable next options, not implemented workarounds

- Prefer an upstream maintained pkg/ui release with a public token-consuming
  activation operation on its **own existing native surface**, plus stable app-ID
  support. Pin a verified upstream GitHub revision, then use maintained
  GApplication/GIO transport for launch requests scoped to the existing canonical
  client-directory/display identity. Preserve the private ownership guard and
  distinguish request acceptance from actual compositor focus. Test with a real
  gesture-aware launcher and forwarded authentic token. Adding GApplication alone
  before the UI can consume the token would not solve this blocker.
- If upstream cannot provide that integration, a Blood-native GTK4/GtkApplication
  frontend is a supported maintained toolkit route, but is a larger frontend
  change, not minimal package plumbing. It does not require the old desktop
  runtime. It still must respect per-client/display ownership and compositor
  activation policy.

Neither option was approximated with private-struct access, vendored cache
patches, a fake activation marker, PID signaling, foreign-toplevel/compositor
focus commands, hide/show tricks or replacement windows.

## Reopened Quit investigation and regression

`Msg.Quit` already emits only `ui.Cmds.quit()`. The inspected upstream
`ui.app/runner.blood` routes session Quit into `quit_flag`, returns false from
`Runner.next`, and `Runner.close` closes its native windows. The desktop's defer
closes the runner before joining any remaining bounded CLI worker; the private
instance lock covers both. No daemon-stop action is issued.

Added `desktop/sync_tests.blood` regression exercises the actual pinned runner,
not only the command sink: two independent offscreen opens, an immediately due
Quit dispatched through `Runner.next` and the real desktop `update`/`draw`, false
next/exit flag, explicit native close, zero retained windows, and unchanged
binding/pause/action state. It intentionally declares no production polling
intervals; there are no sleeps, elapsed-time bounds or slow-CI timer races.
It requires the SDK's native offscreen Vulkan renderer, not a physical display.

The owned live baseline binary also exited normally on close → reopen → Quit.
For the final fresh build, normal close exited 0; reopening the same client and
display reread the same actual paused/healthy binding. Clicking Quit exited **0**
and `adm windows` returned **[]**. A second final reopen, folder selection and
Quit repeated that result. After each exit, the probe waited on the actual GUI
process, queried the real still-running daemon and asserted source bytes and
paused/error-null status. No compositor close was used to finish either final
Quit. `05-final-reopened.png`, `06-final-quit.png`,
`07-final-again-selected.png` and the `final-*-quit.json`/window records are retained.
The uniform dark screenshot after Quit is the **empty workspace**, corroborated
by process exit and zero windows, not assumed to be a blank live application.

This verifies these final-build checkpoints, not an intermittent root-cause fix.
The earlier reported live blank window remains historical evidence. No
speculative application state machine, forced process exit or upstream runtime
patch was added to hide a failure that could not be reproduced.

## Final commands and checks

From `blood-client`, with
`PATH=$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH`:

```sh
nix develop path:./desktop --command sh -ec '
  export VK_DRIVER_FILES="$NANOSYNC_DESKTOP_SOFTWARE_ICD"
  blood test --all-reaching
  blood check
  blood lint
  blood build nanosync_cli.main -o desktop/.blood/nanosync-lifecycle
  blood build nanosync_daemon_preview.main -o desktop/.blood/nanosync-daemon-lifecycle
  blood build nanosync_server_preview.main -o desktop/.blood/nanosync-server-lifecycle
  blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop-lifecycle
  blood build nanosync_interop.main -o desktop/.blood/nanosync-interop-lifecycle'
```

Blood **0.0.23**. An initial new native test without an ICD failed to obtain a
Vulkan adapter; that is retained in `test.log`, not counted as a passing run.
The explicit SDK software ICD subsequently passed. Final `gates-final.log`:
**262 passed**, zero failed/skipped/refused (150 executed, 112 cached), clean
check, **0 lint findings**, all five native builds succeeded. The final rerun
followed removal of production polling timers from the new regression, so slow
render initialization cannot start unrelated polling work in that test.
`live-binaries.sha256` verified all five rebuilt binaries byte-identical to those
selected for live/fixture verification.

The root `nix develop .` pinned **Bun 1.4.2**, used only as test oracle, passed:

- Five baseline desktop dashboard/single-instance/readiness and CLI
  launcher/scheduler files: **25 tests**. The old activation test remains a
  baseline oracle, not evidence of native focus.
- `interop/daemon-queue.ts` with final CLI/server: actual full-pass barriers,
  responsive status/null conflict observations, one coalesced follow-up,
  per-token errors, cancellation and drain/restart.
- `interop/daemon-bindings.ts` with final daemon/CLI: mutation guards, first sync,
  preservation, conflict counts/resolution/restart and durable cleanup.
- `interop/cli-client.ts` with final CLI/server: hidden PTY prompts,
  enrollment/recovery, two-replica sync and safety/service guards with
  legacy/helper executables absent.
- `interop/cli-matrix.ts`: **2,551 exact cases**, legacy absent.

Actual complete fixture exit was 0; see `fixtures.log`. Python probe/control
syntax checks passed. Codehygiene 0.5.0 found no issue in the controller and one
nested JSON-comprehension warning in the disposable probe's bounded owned-process
status response; that straightforward expression was retained, not a claimed
clean gate. Blood is unsupported by codehygiene. It advertised 0.8.0; no tool was
updated. NumPy for this offline check came from a transient environment using
the same pinned upstream nixpkgs, not a global dependency. `git diff --check`
passed.

## Isolation, sanitization and exact cleanup

Only ADM workspace **`n-nanosync-desktop-lifecycle`**, private directory
`/tmp/awi-1000/n-nanosync-desktop-lifecycle`, was created/used, at 1280×900.
Every native GUI/helper, real server/daemon and owner/CLI operation launched
through its private HOME/XDG/Wayland/D-Bus environment. The baseline and final
walkthroughs each used fresh disposable enrolled/approved server/vault/client
state, one real paused/synced folder and a 0600 daemon socket. No failed state was
reset to manufacture a pass. No human display, user manager or production files
were involved.

Readiness used native server/listener lines, GUI READY and completed IDLE,
actual window discovery, condition-variable log notifications, actual process
wait/exit and public status replies. No sleeps or wall-clock performance
assertions selected checkpoints. All **seven retained screenshots** were opened
with the image-capable read tool and contain only disposable identifiers/paths
and public status. Retained logs/API/protocol summaries and evidence drivers are
under ignored **`desktop/.blood/evidence/desktop-lifecycle/`**. They were scanned
against both stacks' actual passwords, recovery keys, registration tokens and
cached master keys, including raw decoded master-key bytes: **zero matches**
(`redaction.json`). No private state, secret files, key records or journals were
copied out.

After the successful GUI exits and final independent status reply, each known
owned daemon and server received SIGTERM through its owned `Popen` handle and
was waited to exit **0**. Both private daemon sockets disappeared. Only
`adm destroy n-nanosync-desktop-lifecycle` was called. The workspace directory
was removed and all **22 recorded owned PIDs** were checked gone, including both
probe controllers, service/GUI launches, foreground helper and ADM runtime
processes (`baseline-shutdown.json`, `shutdown.json`, `cleanup.json`). All Herdr
terminals launched for tests/gates/fixtures/hygiene were collected and removed.
Evidence and remaining blocker were reported to `t1s3` with `hc send`.

No successful authentic-token activation, installed release, other compositor,
physical GPU, screen-reader, systemd-manager lifecycle, native-dialog close,
macOS/Windows/mobile or full desktop cutover certification is claimed. This
narrow run does not repeat every earlier conflict/Queue Sync/post-close transfer
walkthrough; those retain their separately documented evidence. The historical
blank-window cause remains undiagnosed rather than silently declared fixed.
