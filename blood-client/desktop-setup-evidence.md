# Native Blood desktop setup evidence — `6b030fe`

Opt-in implementation of **desktop-setup only**, using the existing native Blood
window and real Blood CLI/daemon/server. Production defaults, legacy UI/runtime,
server/daemon behavior, wire/disk formats and sync algorithms are unchanged.
Dashboard/sync-specific parity is not certified by this work.

## Changes

- `desktop/{main,client,setup,setup_state,setup_tests}.blood`: setup consent,
  enrollment/resume/fresh, public advertised-admin discovery, native secret/folder
  dialogs, recovery/unlock/link, guarded disconnect/removal, sanitized errors and
  explicit readiness/idle signals. Existing dashboard controls remain.
- `cli/{rpc,client,main}.blood`: separate the existing per-handle RPC functions
  from signal/prompt/job services into shareable `Rpc`; optional typed `.Silent`
  events for desktop workers. CLI defaults remain `.Terminal`; its command tree,
  parameter names, result envelopes and normal diagnostics are unchanged. No C
  implementation or new RPC method was introduced.
- `desktop/flake.{nix,lock}`, workspace/member manifests and parent `package.lock`:
  project-local native helpers/client link dependencies; desktop joins the common
  workspace so it can reuse the CLI package. UI dependencies retain the upstream
  Blood GitHub revision `f3fc22cb0beab5bef698feaf274a7d472deb61af`; QuickJS-NG is
  pinned upstream at `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. The obsolete
  standalone desktop lock was removed. No global installation/default changed.

## Gates

Blood **0.0.23**, Linux x86-64. Commands were run, not inferred from launch PIDs:

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
cd blood-client/desktop
nix develop path:. --command sh -ec '
  blood test nanosync_desktop
  blood check nanosync_desktop
  blood lint nanosync_desktop
  blood build nanosync_desktop.main -o .blood/nanosync-desktop'

cd ..
nix develop path:./desktop --command sh -ec '
  blood test --all-reaching
  blood check
  blood lint
  blood build nanosync_cli.main -o desktop/.blood/nanosync
  blood build nanosync_server_preview.main -o desktop/.blood/nanosync-server-preview
  blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop'
```

- Desktop: **14 passed**, clean check, **0 lint findings**, native build passed.
  Logs: `/tmp/ns-desktop-setup-gates-final.log` and the complete-workspace gate.
- Complete workspace: **248 passed**, 0 failed/skipped/refused, clean check,
  **0 lint findings**; all three binaries built. Exact final log:
  `/tmp/ns-desktop-all-gates-final.log`. The final post-review rerun, including
  normalized directory coverage and rebuilt desktop, is
  `/tmp/ns-desktop-workspace-complete-final.log` (248 passed; clean check/lint).
- Full workspace now contains native UI tests and **requires the desktop SDK
  shell**. An intentional run from the core-only shell passed 234 headless tests
  but refused the 14 UI tests at Blood's SDK-header confinement boundary; this was
  not counted as a pass. Use the command above. Core-only CLI builds continue to
  use the headless shell.
- The existing pinned-Bun `interop/cli-client.ts` suite passed real enrollment,
  lost-response/interruption recovery, hidden PTYs, two replicas, safety guards,
  service installation and no legacy/helper executable runtime. Log:
  `/tmp/ns-desktop-client-interop.log`. An initial invocation used ambient Bun
  1.3.3 and was correctly refused; the successful run explicitly used
  `/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`.
- Final headless-shell CLI build passed: `/tmp/ns-desktop-headless-build.log`.
  The client/PTY fixture passed again using that executable:
  `/tmp/ns-desktop-client-interop-final.log`.
- Full CLI matrix passed **2,551 exact baseline cases** (help/flags/errors; runtime
  PATH contains only the Blood CLI and no legacy executable):
  `/tmp/ns-desktop-cli-matrix-final.log`. Both fixtures explicitly used pinned
  Bun 1.4.2 as a test oracle, not an application runtime.
- `git diff --check` passed. Codehygiene does not support `.blood`; no supported
  production-language files were changed, so no codehygiene-clean claim is made.

## Isolated real-service walkthrough

Created **only** ADM workspace `n-nanosync-desktop-setup` (1280×900). Its HOME,
XDG config/data/runtime directories, Wayland display and session D-Bus were
private under `/tmp/awi-1000/n-nanosync-desktop-setup`. Every native application,
server, daemon and owner/CLI operation in this walkthrough launched through
`adm exec` in that workspace. No human display or existing services were used.
Software Vulkan came from the pinned desktop shell.

The disposable server was initialized with the real CLI using a mode-0600 owner
password file. Vaults/recovery outputs were provisioned by the real CLI before
serving. The walkthrough initially used server-preview on an explicitly printed
loopback ephemeral port, later the real CLI's opt-in server/web UI on loopback
with an explicit advertised origin. Device approval/denial/revocation used only
that disposable deployment's real CLI.

Waited for server listening lines, daemon `Client daemon listening at ...`, native
`NANOSYNC_DESKTOP_READY`, completed `NANOSYNC_DESKTOP_IDLE` markers and explicit
native-dialog windows before inputs. Process exit files and filesystem assertions
confirmed completion/results. File watchers waited for content; no sleeps or
wall-clock performance assertions selected workflow boundaries. Each screenshot
below was opened with the image-capable read tool, not merely written.

### Confirmed behavior and inspected screenshots

Artifacts are local/ignored, outside the destroyed workspace:
`blood-client/desktop/.blood/evidence/desktop-setup/`.

| Workflow | Confirmed behavior | Screenshots |
| --- | --- | --- |
| Daemon down / Quick Setup | No silent start; Cancel created neither client state nor unit. Explicit confirmation installed only the private unit; absent private user manager produced actionable foreground command and no readiness claim. | `01-offline`, `02-setup-consent`, `03-setup-no-manager` |
| Enrollment cancellation / error / secrecy | Hidden native dialog; Cancel left no enrollment/binding. Wrong owner password showed sanitized access-denied error. Actual password was masked, not shown in GUI/logs. | `05-secret-dialog`, `06-enroll-cancel`, `07-enroll-error`, `08-masked-secret` |
| Pending / fresh / resume | Exact code/device shown; denial visible. Fresh confirmation warned about identity replacement; Cancel retained ID, confirmed fresh changed it. Pending Resume retained ID without a password dialog; owner approval + Resume registered the device. | `09-pending`, `10-denied`, `11-fresh-consent`, `12-approved` |
| Native picker / nonempty guard | Picker Cancel kept the manually entered path. Actual picker selected the existing folder. No nonempty opt-in meant no unlock/link; explicit opt-in allowed existing files to participate. | `16-picker-selected`, `18-picker-directory`, `19-picker-success`, `15-nonempty-error` |
| Recovery / linking | Recovery Cancel made no binding and preserved the existing file; wrong key made no binding. Correct key linked and enabled the folder. Final build repeated wrong-key/success against a second locked vault with operation-specific visible error. | `20-recovery-cancel`, `22-linked-first`, `41-final-vault-list`, `42-final-recovery-error`, `43-final-recovery-linked` |
| Cached key / overlap / two replicas | Reopen preserved the first binding/key. Nested root rejected before creating its marker. A second nonoverlapping replica of the same vault linked without another secret prompt; both contained the exact original file. | `23-reopened-preserved`, `24-final-link-form`, `25-overlap-error`, `26-two-replicas` |
| Daemon failure / retry | Stopped only the owned daemon, showed unavailable errors/no stale actions, restarted it, then Retry restored both bindings. Existing files remained unchanged. | `27-daemon-down-preserved`, `28-daemon-recovered` |
| Disconnect guards | Cancel retained both bindings and unsynced file. A paused replica with a new unsynced file refused ordinary disconnect; explicit force removed its binding while preserving original and unsynced plaintext. | `30-disconnect-consent`, `31-unsynced-refusal`, `32-disconnected-preserved` |
| Registration removal | Cancel retained registration/binding; ordinary remove refused a linked folder. Explicit force removed local registration/binding, kept both folders/files, and did not revoke the remote approved device (verified separately through the owner CLI). | `33-remove-consent`, `34-remove-refusal`, `35-removed-preserved` |
| Durable enrollment after conflict | Re-enrollment with the same active device display name was refused by the server; pending identity/code survived. After deliberately revoking the old disposable device, Resume reused that request, then approval completed it. No reset or state deletion was used. | `38-resumable-conflict`, `39-advertised-admin` |
| External administration | Real capabilities supplied the advertised admin link; button appeared only after eligible discovery. Opener accepted launch; a private Chrome profile was created under ADM XDG config, but no browser window appeared. This is not browser-rendering evidence. | `39-advertised-admin`, `40-external-open-result` |
| Ordinary clean offboarding / quit | Clean disconnect and registration removal also worked without force; original/unsynced files and all test folders remained. After GUI Quit, real CLI status still reached the daemon. | `45-clean-offboarding`, `status-after-quit.out` |

Screenshots contain disposable identifiers/paths and public owner-comparison
codes, not owner passwords, recovery keys or enrollment bearer tokens. Retained
stdout/stderr/apps/compositor logs were scanned against the actual owner password
and both actual recovery outputs; none occurred. No client-state snapshots or
browser profiles were copied out. The original `keep.txt` contents in both
replicas and the paused replica's unsynced file were asserted byte-for-byte before
workspace destruction.

### Cleanup

`adm destroy n-nanosync-desktop-setup` completed; its directory no longer exists.
Every PID recorded by `adm processes` immediately before destruction was checked
and was gone. Disposable services/state/secrets/browser profile were destroyed
with that workspace. No other ADM workspace or human service was stopped.
Short-lived Herdr terminals used only for checks were collected and removed;
no agents were delegated. No staging, commits, pushes or goal updates occurred.

## Limits / nonclaims

- No private systemd user manager was available in ADM: successful real
  enable/start/readiness and login persistence were **not** certified. Unit
  safety and no-manager foreground fallback were exercised; readiness never
  relies on systemctl success alone.
- The opener returning zero did not produce a visible browser window. Wording
  now says **launch requested**, not page opened. No browser-rendering or admin
  browser workflow claim is made. A preview restart on its former port also
  refused startup; the subsequent explicit CLI loopback listener was used.
- Pending denial/fresh was exercised live; expiry shares the same tested state
  branch but was not forced by advancing a real clock. No time-dependent test
  or real-time sleep was added.
- Native dialogs can be cancelled before secrets/paths are submitted. Submitted
  daemon mutations cannot be cancelled/rolled back from this UI; cached unlock
  keys can remain after a later link failure. No complete heap/swap/core-dump
  zeroization is promised. A main-window close can wait on an open native dialog.
- Public capability lookup is bounded per pending request; failures hide only
  the optional administration action. Very long single-line paths/messages can
  clip. No screen-reader or physical GPU validation.
- No installed-prefix/release certification, second-launch activation, mobile,
  macOS/Windows, tray, notifications, Open Folder or comprehensive dashboard/sync
  parity. Linux ADM/Sway is not native mobile or compositor/hardware certification.
