# t41 — installed GUI Quick Setup with a real private user manager

**Passed for the opt-in Nix-backed Linux x86-64 installed preview, not release
certification.** Base and `origin/blood-rewrite` were both
`f2c3281acd0f55dd14a6e938be1d94ef5fb11c8b`; initially clean isolated
`/home/firesquid/worktrees/nanosync/parity-desktop` on minibox-one.
Only the desktop VM proof harness and documentation change. No application fix,
focus work, CLI parity, goal/task changes, staging, commit, push or delegation.
Parent `mac-mini/t41` independently reviews and integrates.

## Isolation and actual runtime

`desktop/quick-setup-vm.nix` adapts the existing
[daemon service VM](daemon/README.md#service-verification): tmpfs guest root,
read-only store image with its dependency closure, **no network interface**, no
shared host directories, host certificates, credentials or SSH server. It starts
its own `user@1000.service`. Its verifier refuses execution without the guest
marker and UID/HOME checks. No host manager command is run. No host/global
service, configuration, account, package installation or desktop association is
changed. The only input/output transport is QEMU's private serial pipes.

ADM **0.1.0**, from the existing profile's
`/nix/store/mxgws986z1vsm71qdxa877412b0q8qfr-adm-0.1.0`, runs **inside** the guest.
Only its newly created `n-nanosync-quick-setup` workspace is used, 1280×900,
`/tmp/awi-1000/n-nanosync-quick-setup`. No human desktop or host ADM workspace is
used. This is a native Linux GUI, not a web/fixture frontend.

The installed entry runs through `gio launch` → extracted `bin/nanosync desktop`
→ packaged native companion, outside the checkout in
`/home/verifier/installed prefix`. ADM provides the isolated Wayland display;
the launched application uses the guest user's normal session:

```text
HOME=/home/verifier
XDG_CONFIG_HOME=/home/verifier/.config
XDG_RUNTIME_DIR=/run/user/1000
DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus
PATH=/home/verifier/installed prefix/bin:/run/current-system/sw/bin
```

The ADM-relative Wayland socket is converted to its absolute path before
restoring those session variables. This is not a fake bus, systemctl wrapper,
preinstalled service, manually linked unit or separately started daemon.
The installed desktop wrapper supplies its normal Nix native runtime paths.
There is no Bun/legacy executable in the guest application path.

Guest: **Linux 6.18.54**, NixOS, **systemd 261.3**, QEMU **11.1.1**, **TCG**
(`-machine accel=kvm:tcg -cpu max`). `/dev/kvm` exists but this terminal's user
cannot access it; no permissions/groups were changed. Nix's supported TCG fallback
was used. Software Vulkan: Mesa **26.2.3** lavapipe, wgpu-native **29.0.1.1**.
Build: Blood **0.0.23** `#304e45c1`, store vintage `#ce5d0f30`; UI/UI.app remain
upstream Blood `v0.0.23`, revision `f3fc22cb0beab5bef698feaf274a7d472deb61af`.
Native artifact: ELF64 x86-64 PIE, System V ABI 0, interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No compiler/dependency/ABI override or application source patch was used.

SHA-256:

| Artifact | SHA-256 |
| --- | --- |
| Installed CLI | `ead2a85ee6c32750fc8c01392290a29c993a6dad295fb07cdfb2c258cd3d2901` |
| Native GUI | `a6a6f7792ed271bfddf88f27db3f00541489b292602a874b31ce136d032108ac` |
| Preview archive | `dc0d975db26aba7c05ba0dc7bb1fdc5d87fdea5de0bda748b49a7ee80b250cbf` |

## Commands and harness

Local ignored artifacts, serial transcript, controller, screenshots and exact
argument/result records: **`.cache/desktop-quick-setup/`**. Build initially emitted
the archive/log under `blood-client/desktop/.blood/evidence/quick-setup-systemd/`,
then moved them here to keep the serial FIFO/runtime outside the desktop flake.

Build from `blood-client` (existing Nix profile paths restored, no install):

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
nix develop path:./desktop --command sh -ec '
  export VK_DRIVER_FILES="$NANOSYNC_DESKTOP_SOFTWARE_ICD"
  blood test nanosync_desktop
  blood check nanosync_desktop
  blood lint nanosync_desktop
  blood build nanosync_cli.main -o desktop/.blood/nanosync
  blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop
  bash desktop/package-test.sh desktop/.blood/nanosync desktop/.blood/nanosync-desktop
  bash desktop/package.sh desktop/.blood/nanosync desktop/.blood/nanosync-desktop \
    desktop/.blood/evidence/quick-setup-systemd/preview.tar.gz'
```

**24 passed: 5 executed, 19 cached**, zero failed/skipped/refused; check clean,
zero lint findings, both binaries built, package self-check passed. Its expected
archive-overwrite refusal prints `Need executable inputs and a new output path.`
No CLI matrix/full-workspace/legacy oracle rerun is claimed.

An opaque tarball does not carry Nix reference context. For the guest store image,
`runtime-paths.json` lists the existing `/nix/store/HASH-name` roots found in both
binaries' `readelf -d`/`readelf -l` output and the archive's companion wrapper.
The derivation declares these as inputs; it does **not** patch either payload or
supply libraries from host shared directories. All 24 roots existed. Recreate
that input from the root with:

```sh
python3 - <<'PY'
import json, re, subprocess, tarfile
from pathlib import Path
root = Path('.cache/desktop-quick-setup')
parts = []
for binary in ['nanosync', 'nanosync-desktop']:
    path = 'blood-client/desktop/.blood/' + binary
    for flag in ['-d', '-l']:
        parts.append(subprocess.check_output(['readelf', flag, path]).decode())
with tarfile.open(root / 'preview.tar.gz') as archive:
    parts.append(archive.extractfile('./lib/nanosync-desktop/nanosync-desktop').read().decode())
paths = sorted(set(re.findall(r'/nix/store/[a-z0-9]{32}-[^/\s:"\]\x00]+', '\n'.join(parts))))
assert all(Path(path).exists() for path in paths)
(root / 'runtime-paths.json').write_text(json.dumps(paths, indent=2) + '\n')
PY
```

Final guest build/launch, from the repository root:

```sh
evidence="$PWD/.cache/desktop-quick-setup"
nix build --impure --file blood-client/desktop/quick-setup-vm.nix \
  --argstr archive "$evidence/preview.tar.gz" \
  --argstr adm "$(dirname "$(dirname "$(readlink -f "$(command -v adm)")")")" \
  --arg runtimePaths "builtins.fromJSON (builtins.readFile $evidence/runtime-paths.json)" \
  --out-link "$evidence/result"
mkdir -p "$evidence/runtime"
mkfifo "$evidence/input"
# The actual run used setsid and retained the owned launcher PID in launcher.pid.
exec 9<>"$evidence/input"
TMPDIR="$evidence/runtime" USE_TMPDIR=1 QEMU_OPTS="-monitor none" \
  "$evidence/result/bin/run-nanosync-quick-setup-test-vm" \
  <&9 >"$evidence/console.log" 2>&1
```

Run the VM command in its own shell; send one JSON line at a time to `input` from
another shell and consume its `T41` records in `console.log`. The retained
`control.py` does this, synchronizing on serial events with inotify/select, and
decodes `png` chunks to files. No arbitrary sleeps or speed assertions. Each
record retains the actual command arguments, exit and stdout/stderr. A launch
PID alone is not GUI readiness. **The normal installed CLI intentionally discards
native GUI stdout**, so its `NANOSYNC_DESKTOP_IDLE` markers cannot synchronize this
entry. Screenshots/windows establish rendered GUI state; retained journal output
and an installed CLI RPC establish service readiness.

## Observed GUI input and actual manager/RPC state

Controller example: `python3 .cache/desktop-quick-setup/control.py
'{"action":"screen","name":"10-started"}'`. Guest-side ADM input is unchanged.
All ten captured PNGs were opened with the image-capable read tool, including the
initial empty desktop and intermediate working/stale frames; these are not
misrepresented as settled results.

| Step | Actual input / evidence | Result |
| --- | --- | --- |
| Before launch | `ready-result.json`, `systemctl --user show -p Version` | Actual user manager version 261.3. Unit absent; inactive/dead, PID 0; no client root. |
| Installed entry | `launch-result.json`, `03-offline-ready.png` | GUI shows the installed absolute CLI/client directory and daemon-unavailable guidance. No silent service start. Installed CLI status exits 2, `DAEMON_UNAVAILABLE`. |
| Open consent | ADM click `(81,168)`; `06-consent.png` | Explicit install/reload/enable/start consent, no lingering/system service changes, Cancel/Confirm, correctly quoted foreground alternative. Slow TCG rendering/automatic refresh caused earlier clicks to miss while busy. Two initial clicks and then five clicks at this same safe location were recorded; once open, that location is only the consent heading, not Confirm. |
| Cancel | One click `(52,313)`; `08-after-cancel.png`, `after-cancel.json` | Returned to offline dashboard. No unit, no service/PID, no journal start; installed CLI still returns `DAEMON_UNAVAILABLE`. `07` captured the prior frame, not completed cancellation. |
| Open again | Five clicks `(81,168)`; `09-reconsent.png` | Consent visible again, still no unit/service. Exact inputs retained, no hidden setup invocation. |
| Confirm | **One** click `(130,313)`; `confirm.json` | GUI's normal setup path creates the unit, reloads and enables/starts it. No controller enable/start command or foreground daemon is issued. |
| Real readiness | `service_ready-result.json`, `active-state.json` | Followed/retained user journal reports listening at `/home/verifier/.nanosync/daemon/control.sock`; installed CLI `--json --non-interactive --client-dir /home/verifier/.nanosync client status` exits **0**, `{"ok":true,"code":"OK","data":{"points":[]}}`. |
| GUI success | `10-started.png` | **“Daemon status is valid. Automatic startup requested; closing this window does not stop it.”** Empty healthy dashboard; setup panel closed. Not unit-creation/failure-guidance evidence. |

Actual user-manager state after GUI Confirm:

```text
ActiveState=active
SubState=running
FragmentPath=/home/verifier/.config/systemd/user/nanosync.service
UnitFileState=enabled
MainPID=1419
NRestarts=0
ExecMainStatus=0
```

`/proc/1419/exe` is the **installed CLI**, not a preview fixture or shim.
Its argv is `[/home/verifier/installed prefix/bin/nanosync, client, daemon,
--client-dir, /home/verifier/.nanosync]`; cgroup is
`/user.slice/user-1000.slice/user@1000.service/app.slice/nanosync.service`.
Real ownership record `.nanosync/daemon/.sync-owner` is `1419:34611`, matching the
manager PID. Unit ExecStart quotes the installed executable's space-containing
path; Restart=on-failure, UMask=0077 and TimeoutStopSec=infinity are intact.
The user journal reports **one** start/listening pair, no automatic restart.

Readiness is not inferred from `systemctl` success: inspected
`desktop/setup.blood:install_service` runs the installed CLI installer and real
systemctl, then calls `setup_rpc(cfg, "status", "{}", 500)` using the shared
`nanosync_cli.exchange` Unix RPC implementation. Only successful decoding as
`Status` returns; only then does `perform_setup(.Service)` issue the displayed
success notice. This GUI probe is shared CLI RPC code, **not a spawned CLI status
command**. The separate installed CLI status above independently verified the
same real listener before the success screenshot. No fake/invalid status server,
readiness bypass or startup-delay/fault injection was used.

## Teardown, checks and limits

`adm window close n-nanosync-quick-setup 5` closed native GUI PID **1012**.
The subreaper fixture awaited its **actual exit 0**, found no native process and
no windows. The manager still reported enabled/active/running PID **1419**, and
another installed CLI status RPC succeeded (`close-result.json`). Closing the app
therefore did not stop the newly enabled daemon.

Only then the verifier ran **guest**
`systemctl --user disable --now nanosync.service` (exit **0**), asserted
inactive/dead, disabled, ExecMainStatus=0, and removal of both `.sync-owner` and
`control.sock`. It removed the owned generated unit, reloaded the guest manager,
and recorded PID **0**, absent fragment/unit/socket, and installed CLI status
exit **2**, `DAEMON_UNAVAILABLE` (`finish-result.json`). Only an empty daemon
directory remained. There was no forced daemon kill in this successful run.

`adm destroy n-nanosync-quick-setup` returned `{"ok":true}`; workspace directory
absent, no native PIDs. Guest powered off directly after fixture completion.
Host QEMU PID **1110247** was absent under `/proc`; `cleanup.json` records both
sides. Runtime store image/temp directories and serial FIFO were removed after
verification; logs, archive, screenshots and build-result link remain as local
evidence. No human desktop, host manager, other workspace or external listener
was used.

Earlier harness attempts are explicitly **not passes**: inaccessible KVM;
serial-getty competing for the verifier TTY (disabled only in the guest);
opaque-archive missing dependency references (fixed in the VM closure); waiting
for stdout markers discarded by the normal launcher. The two blocked-marker
VMs were terminated through owned pidfds and their ephemeral guests discarded;
the other failed guests powered off. Their diagnostic logs/cleanup records are
retained. None reached a service-activation pass or changed host state.

Python AST/syntax checks, host-execution refusal self-check, Nix VM build and
`git diff --check` passed. Codehygiene **0.5.0** ran through a transient,
project-pinned Nix Python/NumPy environment, not a global install: it reports nine
nesting/layout/long-line findings in the serial dispatcher. No clean-hygiene
claim or unverified post-run refactor; parent may simplify that proof harness.
It advertised 0.8.0; nothing was updated.

Not tested here: login/reboot persistence, lingering, other distributions/systemd
versions, malformed/delayed status fault injection, portable dependency closure
export/GC retention, signing/licensing/normal release installer, other
GPU/display/accessibility/platform coverage, or any other parity slice.
The approved duplicate-window/manual-switch exception is unchanged. This closes
the installed-preview GUI/user-manager proof gap only, **not** the separate
installed-service login/reboot or supported-release/cutover gates.
