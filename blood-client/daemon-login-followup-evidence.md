# Bounded two-login daemon proof at clean `49ffa02`

**One guest invocation passed**, on minibox-one in
`/home/firesquid/worktrees/nanosync/parity-cli`, starting clean at `49ffa02`.
This follows the [pre-login enable blocker](daemon-login-evidence.md), not a
rerun of its unsupported offline-enable command. **t41 independently ran the integrated closure and verified the two-login pass and cleanup.**
No supported-release/distribution, reboot, lingering or all-gates claim.

## Isolation and source scope

Read the earlier evidence, `.cache/daemon-login-vm/draft/`, retained result
`/nix/store/7d3s97ckmmchw2ipg9r2213xwgbldqbf-nixos-vm`, and existing installed
service fixture. Reused the **identical cached preview binary**, pinned nixpkgs
GitHub revision `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, cached QEMU/Nix/Python
and normal disposable guest login pieces. No binary rebuild, install, download,
lockfile/dependency change, agent, goal, staging, commit or push.

The new opt-in `interop/daemon-login-vm.{nix,py}` was drafted under the ignored
`.cache/daemon-login-two-vm/draft/` and integrated **only after passing**.
The sole change to `interop/daemon-service-vm.py` is a `__main__` guard for safe
helper reuse; its original command entry point and lifecycle assertions are
unchanged. No production source or default behavior changed.

NixOS guest: tmpfs root/home/state; copied read-only EROFS closure image, **not**
a host store mount; no host shares/disks/certificates, NIC, SSH server, real
credentials or user data. Guest Nix is disabled. Only console output returns to
the host. Empty launcher `xchg`/virtiofs temporary directories are not exported;
there is no virtiofs daemon/export in the generated launch command. QEMU uses
`-nic none -machine accel=kvm:tcg -cpu max`; KVM access was denied and the run
used **TCG**, without changing permissions or using a namespace workaround.
No host systemd/PAM/profile/security/service operation was performed.

The guest retains ordinary NixOS agetty autologin for disposable UID-1000
`verifier`, its normal `login` PAM stack and logind. No PAM/security bypass or
fake runtime/bus was added. Its guest-only login shell executes the verifier.
The normal serial getty template is conditioned on the controller's marker and
has `Restart=no`; other tty gettys are conditioned off. The root controller
only observes state, opens that gate, starts **test getty twice**, and powers
off on completion/failure. It never starts a user manager or daemon, enables
linger, synthesizes session metadata, hand-links a unit, or reboots.

## Observed sequence

1. Before the first login: `user@1000.service` inactive, `MainPID=0`, no
   `/run/user/1000`, no linger file; serial getty reports `Restart=no`.
2. First genuine tty login: session **1**, leader **681**, user-manager PID
   **725**. `loginctl show-session` reports UID 1000, verifier, `Service=login`,
   `TTY=ttyS0`, `Type=tty`, `Class=user`, `Remote=no`, `Active=yes`. The leader
   is in the verifier's real process ancestry. The manager is UID 1000,
   `systemd --user`, in `user@1000.service`; `Linger=no`.
3. Normal `--make-systemd` generates a UID-1000 mode-0600 unit, leaves client
   state absent and no enable symlink. Normal user-bus `daemon-reload` shows
   disabled/inactive. **Only** `systemctl --user enable nanosync.service` is
   executed: enabled, still inactive, `MainPID=0`, no owner/socket/client state.
   The printed `enable --now` suggestion is output only, never executed.
   The fixture then creates the empty private client root and exits the login.
4. First **explicit logout barrier**, before second getty start: retained/followed
   journal events drive current IPC queries, not sleeps/polling intervals or
   elapsed assertions. Serial getty, `session-1.scope`, `user@1000.service` and
   `user-runtime-dir@1000.service` are all inactive; manager `MainPID=0`;
   `/proc/725` and `/proc/681` absent; `loginctl list-sessions --json=short` is
   `[]`; `/run/user/1000` absent (including the user bus), no linger file,
   daemon socket or owner. The journal records session removal and natural
   manager/runtime teardown. The controller can observe inactive state before
   draining the corresponding buffered `Stopped` record; both are retained.
   No immediate getty respawn can bridge the two sessions.
5. Second genuine tty login, same boot: session **3**, leader **837**, new
   manager PID **842**, with the same PAM/tty/ancestry/UID/cgroup/no-linger
   assertions. First manager/leader remain absent; the same generated unit
   inode **236** is enabled. Without any daemon `start`, `restart`, `--now`,
   direct manager start or foreground substitute, the enabled default-target
   unit automatically starts daemon PID **853**, UID 1000, exact installed
   executable and `user@1000.service/app.slice/nanosync.service` cgroup.
   Journal `ready` PID = unit `MainPID` = owner PID **853**;
   owner is **`853:10249`**, invocation
   **`ac862bc678474e2d91a1c10756a2980a`**, `NRestarts=0`.
   Actual Unix-socket `POST /rpc` status returns HTTP 200 and exactly
   `{"ok":true,"result":{"points":[]}}`. Private directory/file/socket modes
   are checked through the unchanged readiness helper.
6. Explicit guest-user `stop`: inactive, `ExecMainStatus=0`, `Result=success`,
   process 853 absent, owner/socket removed. Normal `disable`: disabled;
   generated unit removed, reload `MainPID=0`, empty client/executable removed.
   Second login exits. The same barrier proves session **3**, leader **837**,
   manager **842**, runtime/bus, linger and daemon IPC absent, with no sessions.
   Only then: **`DAEMON_LOGIN_VM_PASS`**, guest `reboot: Power down` (poweroff,
   not a reboot test).

The fixture neither overrides logind's user-stop policy nor measures its delay;
it waits for actual event-driven teardown. Journal/kernel wall-clock text is
incidental evidence, never a readiness/timeout assertion. Guest readiness and
both logout barriers contain no sleeps. The sole 600-second host wait is an
outer hang guard, not a performance condition; it did **not** fire.

## Exact commands and retained artifacts

All commands from repository root; no mutable tool installation. Prior binary
build/toolchain provenance is in the earlier evidence. Preparation copied its
binary and cleanup controller to a **new** evidence directory:

```sh
mkdir -m 700 .cache/daemon-login-two-vm
mkdir -m 700 .cache/daemon-login-two-vm/draft
cp .cache/daemon-login-vm/daemon-preview .cache/daemon-login-two-vm/daemon-preview
cp .cache/daemon-login-vm/run.py .cache/daemon-login-two-vm/run.py
file .cache/daemon-login-two-vm/daemon-preview
readelf -h -l -d -n .cache/daemon-login-two-vm/daemon-preview \
  > .cache/daemon-login-two-vm/abi.txt
/nix/var/nix/profiles/default/bin/nix build --offline --no-write-lock-file --impure \
  --file .cache/daemon-login-two-vm/draft/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-login-two-vm/daemon-preview" \
  --out-link .cache/daemon-login-two-vm/result \
  > .cache/daemon-login-two-vm/nix-build.log 2>&1
```

Before **any guest invocation**, inspecting that initial generated unit found
that an instance definition would replace rather than augment the getty
service. Corrected the draft to configure the normal `getty@`/`serial-getty@`
**templates**, retaining the normal NixOS ExecStart/PAM login command. Repeated
only the offline build above, with log `nix-build-preflight.log`. No failed
guest run, guest workaround or repeated guest attempt occurred.

```sh
python3 .cache/daemon-login-two-vm/run.py
```

This is the unchanged prior controller: mode-0700 runtime, fresh process group,
stdin DEVNULL, console log, exact clean environment
`PATH=/usr/bin:/bin`, `HOME=<absolute evidence directory>`,
`TMPDIR=<evidence directory>/runtime`, `USE_TMPDIR=1`,
`QEMU_OPTS=-monitor none`. It awaits the launcher, in `finally` kills any owned
remaining group, awaits it, scans `/proc/*/stat` for that group, removes runtime,
and writes `cleanup.json`. It requires exit 0 **and** the pass marker. Nothing
outside its own process group/runtime is targeted.

After integration, built the repository source without launching another VM:

```sh
/nix/var/nix/profiles/default/bin/nix build --offline --no-write-lock-file --impure \
  --file blood-client/interop/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-login-two-vm/daemon-preview" \
  --out-link .cache/daemon-login-two-vm/integrated-result \
  > .cache/daemon-login-two-vm/nix-build-integrated.log 2>&1
test "$(readlink -f .cache/daemon-login-two-vm/result)" = \
     "$(readlink -f .cache/daemon-login-two-vm/integrated-result)"
python3 .cache/daemon-login-two-vm/verify.py > .cache/daemon-login-two-vm/verification.json
git diff --check
```

**Both result links resolve to the exact executed closure**
`/nix/store/jq72gq2m3wkprmzqapvw7a858i3y0yjx-nixos-vm`.
Guest Python/helper bytes are identical to the executed draft. The local
`verify.py` checks AST/import safety, both phases' refusal at the missing guest
marker on the host **before any command**, ordered evidence, only one normal
enable and exactly two starts (both test getty), no executed `--now`, binary
hash, closure identity and current process/runtime cleanup. It passes. The
original installed fixture's direct-script entry point is unchanged; its
complete guest lifecycle was not rerun.

## ABI, cleanup and remaining limits

Rechecked binary SHA-256:
`f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.
Stripped ELF64 little-endian x86-64 PIE, System V ABI 0; GNU/Linux ABI note
3.10.0, ISA note x86-64-baseline. Interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
NEEDED: `libllhttp.so.9.4`, `libsqlite3.so`, `libcurl.so.4`, `libcrypto.so.3`,
`libunistring.so.5`, `libc.so.6`. Exact RUNPATH is retained in `abi.txt`, unchanged
from earlier evidence: libunistring 1.4.2, OpenSSL 3.5.8, SQLite 3.53.3,
curl 8.22.0, llhttp 9.4.3, glibc 2.44-25 and GCC 16.2.0, plus the checkout's
`blood-client/outputs/out/lib` (not provided to the guest). No ABI patch/override.
Nix 2.35.6, QEMU 11.1.1, NixOS 26.11pre-git (stateVersion 26.05), Linux
6.18.54, systemd 261.3 and Python 3.14.7, as in the pinned prior closure.
These notes do not certify minimum CPU/OS support or a portable artifact.

Cleanup: launcher/QEMU PID **1947604**, exit **0**, no hang guard;
`remaining_process_group=[]`, `runtime_absent=true`, `launcher_absent=true`.
Rechecked launcher absent and no matching process group under `/proc`.
Guest assertions removed daemon IPC before logout; both real session/user
manager/runtime/bus barriers passed before poweroff. Guest tmpfs and remaining
account state disappeared with the reaped QEMU. Retained binary, closure links,
source drafts, build/console/ABI/hygiene logs, `cleanup.json`, `verification.json`,
`sha256.txt`, `run.py` and `verify.py` are evidence, not installed profiles.

Offline codehygiene ran on the new guest Python using the pinned project shell:

```sh
/nix/var/nix/profiles/default/bin/nix develop --offline --no-write-lock-file \
  path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene \
  blood-client/interop/daemon-login-vm.py --json \
  > .cache/daemon-login-two-vm/codehygiene.json \
  2> .cache/daemon-login-two-vm/codehygiene.stderr
```

Exit 0, 23 layout/duplicate-assertion findings; **not** a clean-hygiene claim.
Kept the exact passed source rather than post-run behavioral refactoring or
abstracting distinct first/second-phase checks. The preview checker reports
0.8.0 available (installed 0.5.0); no update/install attempted.

No full Blood test/check/lint matrix or original lifecycle rerun, desktop test,
network, installed-release certification, other distro/systemd version,
lingering or reboot test. All broad checklist gates stay open. t41 checked the retained artifacts and reran the identical integrated closure in a fresh owned directory. The first coordinator launch hit Herdr exec’s 60-second transport timeout; its exact owned QEMU process group was terminated and checked absent. One independent launch with `hc exec --timeout 600` returned exit 0 with both logout barriers, second-login autostart, `DAEMON_LOGIN_VM_PASS`, and no surviving process group or runtime directory.
