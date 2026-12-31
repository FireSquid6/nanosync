# Bounded daemon installed LOGIN attempt at `d546156` — blocked before login

Historical blocked attempt below. The separate [bounded two-login follow-up at
clean `49ffa02`](daemon-login-followup-evidence.md) passed in one disposable
guest; t41 verification is pending and all broad gates remain open.

**Not a login/autostart pass.** Started clean at
`d546156` on minibox-one in `/home/firesquid/worktrees/nanosync/parity-cli`.
One initial attempt and exactly one corrected attempt, then stopped at the
pre-login enable blocker below. No application source, defaults, dependencies,
lockfiles, host profiles/services/PAM, credentials, signing, staging, commit,
push, goals or agents changed. t41 checked the two exit/cleanup records and confirmed the owned launchers and runtime directory were absent. No additional guest run or checklist closure.

## Scope and isolation

Read the existing `interop/daemon-service-vm.{nix,py}` and daemon README's
KVM/systemd lifecycle proof, plus the desktop README and
[owned guest GUI/user-manager evidence](desktop-quick-setup-evidence.md).
The older fixture directly requires `user@1000.service`; it cannot establish
login activation. The new **opt-in** `interop/daemon-login-vm.nix` reuses its
Python command, PID/owner/RPC readiness and graceful-stop helpers, but does not
require or start a user manager. The ordinary service fixture retains its
original default entry point; command failures now also print captured stderr.

The login fixture is experimental and currently fails during preparation.
Its intended, **unexecuted** later path is standard serial agetty autologin →
NixOS `login` PAM/logind → login shell → verifier; session metadata, session
leader ancestry, UID-1000 `systemd --user`, service cgroup, PID/owner and actual
status RPC assertions precede explicit guest stop/disable/removal. Neither a
foreground daemon nor direct `user@` start nor lingering substitutes for login.
These assertions are code, **not observed results**.

Guest configuration: tmpfs root/home/state, disposable UID-1000 `verifier`,
read-only EROFS closure image, no host directory/store mounts, certificates,
SSH server, network interface or credentials. The image copies only its Nix
closure; it is not a host store share. The generated launcher has `-nic none`,
no 9p/virtiofs exports, and no host disk. Its empty `xchg` directory is not
exported. Nix itself is disabled in the guest. All guest writable data is
throwaway; only console output crosses back to the host.

This host UID cannot read/write `/dev/kvm` (root:kvm 0660). No access change
was attempted. As in the existing desktop proof, the supported QEMU
`-machine accel=kvm:tcg -cpu max` fallback ran **TCG**, not KVM. Host user/mount
namespace limitations were not worked around. No desktop launch/testing was
needed. No public network, downloads, SDK/settings changes or global install.
Nix builds used the existing daemon and cached inputs with `--offline` and
`--no-write-lock-file`.

## Actual toolchain and binary

- Nix **2.35.6**; Blood **0.0.23** `#304e45c1`, store vintage `#ce5d0f30`.
- Existing cached compiler: Clang **21.1.8**, target `x86_64-unknown-linux-gnu`.
- Locked nixpkgs GitHub revision: `c59305bab2065cfecc4944690d9eedbb56f3a9fa`;
  source `/nix/store/fd5qgysvbfx27wj651swlr899w6jnbwd-source`.
- Guest: NixOS **26.11pre-git** (stateVersion **26.05**), Linux **6.18.54**,
  systemd **261.3**, Python **3.14.7**. QEMU **11.1.1** from
  `/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1`.
- Fresh unmodified preview SHA-256:
  `f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.
- `file`/`readelf`: stripped ELF64 little-endian x86-64 PIE, System V ABI **0**,
  GNU/Linux **3.10.0** note; interpreter
  `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
  This is not a minimum supported CPU/OS or portable-release claim.
- NEEDED: `libllhttp.so.9.4`, `libsqlite3.so`, `libcurl.so.4`, `libcrypto.so.3`,
  `libunistring.so.5`, `libc.so.6`. RUNPATH roots: pinned libunistring **1.4.2**,
  OpenSSL **3.5.8**, SQLite **3.53.3**, curl **8.22.0**, llhttp **9.4.3**,
  glibc **2.44-25**, GCC **16.2.0** lib/libgcc, plus the build checkout's
  `blood-client/outputs/out/lib` (not mounted or supplied to the guest).
  No ABI/CPU/compiler override or binary patch.

## Commands and local evidence

Ignored local directory: **`.cache/daemon-login-vm/`**. Contains fresh binary,
`build.log`, `nix-build.log`, `nix-build-corrected.log`, both console logs,
both cleanup JSON records, `run.py`, hygiene output and final build-result link.
Final VM result: `/nix/store/7d3s97ckmmchw2ipg9r2213xwgbldqbf-nixos-vm`. The failed draft Nix and Python fixture sources are archived in `.cache/daemon-login-vm/draft/` on minibox-one, not integrated. The executed commands below refer to the draft at its original checkout paths.

Exact build commands, repository root:

```sh
export PATH=/nix/var/nix/profiles/default/bin:/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:$PATH
mkdir -p .cache/daemon-login-vm
(cd blood-client && nix develop --offline --no-write-lock-file path:. \
  --command blood build nanosync_daemon_preview.main \
  -o ../.cache/daemon-login-vm/daemon-preview) \
  >.cache/daemon-login-vm/build.log 2>&1
nix build --offline --no-write-lock-file --impure \
  --file blood-client/interop/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-login-vm/daemon-preview" \
  --out-link .cache/daemon-login-vm/result \
  >.cache/daemon-login-vm/nix-build.log 2>&1
python3 .cache/daemon-login-vm/run.py
```

After the first failed run, retained logs were renamed to
`attempt-1-console.log` and `attempt-1-cleanup.json`. Per t41's bounded request,
only the optional syntax check was deferred until the real login phase,
command-error stderr was exposed, guest PREPARE failure gained `OnFailure`
poweroff, and the unused tty1 gained a guest-only condition. Repeated the same
Nix build with log `nix-build-corrected.log`, then the same controller **once**.
No third VM run or enable workaround was attempted.

The controller launches only this VM with `start_new_session=True`, stdin
`DEVNULL`, stdout/stderr to `console.log`, and the exact clean environment:

```python
env = {"PATH": "/usr/bin:/bin", "HOME": str(root),
       "TMPDIR": str(root / "runtime"), "USE_TMPDIR": "1",
       "QEMU_OPTS": "-monitor none"}
```

`root` is the absolute `.cache/daemon-login-vm` directory. Its mode-0700
`runtime` contains the copied closure image and all launcher temporary files.
`process.wait(timeout=600)` is an **outer hang guard**, not a speed assertion.
In `finally`, the controller kills only its own remaining process group if any,
awaits the launcher, checks `/proc/*/stat` for that process group, removes the
runtime directory, and writes `cleanup.json`. A normal QEMU exit is insufficient:
the controller separately requires `DAEMON_LOGIN_VM_PASS`. Neither run had it.
There are no sleeps or elapsed-time assertions; the unexecuted login readiness
uses retained/followed journal records and actual RPC, not polling delays.

## Observed results and exact blocker

Both offline VM builds and the fresh Blood binary build succeeded. In both
guests, the preparation system service ran as private UID **1000**, without a
PAM session/user manager. `systemctl show user@1000.service` returned
`MainPID=0`, `ActiveState=inactive`; no `/run/user/1000/bus` or linger file.
The real preview `--make-systemd` returned **0**, generated an owned mode-0600
unit under `/home/verifier/.config/systemd/user`, and left the client root
absent and no `default.target.wants/nanosync.service` link. Generated unit:
`Type=simple`, `Restart=on-failure`, `RestartSec=5`, `UMask=0077`,
`TimeoutStopSec=infinity`, `WantedBy=default.target`; executable/client
space/percent/dollar/quote/backslash escaping retained. Printed enable/start
guidance is **not execution**.

1. **Initial attempt:** the extra pre-login
   `systemd-analyze --user verify /home/verifier/.config/systemd/user/nanosync.service`
   exited **1**, before enable. The old command helper did not expose stderr,
   so no deeper cause is asserted. PREPARE failure blocked serial-getty; the
   outer hang guard killed and reaped owned launcher/QEMU PID **1940499**.
2. **Single corrected attempt:** printed `INSTALL_ONLY`, then the exact command
   `systemctl --user --no-reload enable nanosync.service` exited **1**:

   ```text
   Failed to connect to user scope bus via local transport: $DBUS_SESSION_BUS_ADDRESS and $XDG_RUNTIME_DIR not defined (consider using --machine=<user>@.host --user to connect to bus of other user)
   ```

   **Precise blocker:** this invocation is not an offline enable operation on
   the pinned systemd **261.3** without session runtime/bus. `--no-reload` alone
   was insufficient. No fake runtime/bus, hand-linked enable, service start,
   direct manager start, lingering or host-machine access was substituted.
   PREPARE failed, serial-getty dependency failed, and guest `OnFailure`
   powered off (`reboot: Power down`). No serial verifier/login ran.

Thus only **install-only generation before a user manager** is observed here.
Offline enable, real PAM/logind session metadata, session-started manager,
automatic enabled-unit start, matching manager/owner/status RPC and explicit
logged-in stop/disable are **not verified**. No daemon was started by the fixture;
no stop/disable success is claimed for this attempt.

## Teardown and checks

- Initial cleanup: `hang_guard=true`, launcher absent, process group empty,
  runtime absent; no pass.
- Corrected cleanup: launcher/QEMU PID **1943635**, exit **0**, no hang guard,
  launcher absent, process group empty, runtime absent; no pass. Guest tmpfs,
  generated unit, any guest sockets and account state disappeared with QEMU.
  The retained symlink/binary/logs are evidence only, not installed profiles.
- Rechecked both launcher PIDs absent under `/proc` and both cleanup records.
  No host manager command or physical system/user profile/service was used.
- Python AST parsing, import-without-execution and host-execution refusal for
  both login phases passed. Both refuse at the missing guest marker before
  installation/control operations. `git diff --check` passed.
- Codehygiene ran offline in the pinned project Nix Python/NumPy shell:
  `nix develop --offline --no-write-lock-file path:./blood-client --command python3
  /home/firesquid/.pi/agent/skills/codehygiene
  blood-client/interop/daemon-service-vm.py --json`.
  Exit **0**, six layout findings in added assertions; no clean-hygiene claim
  or post-run behavioral refactor. No full Blood test/check/lint matrix rerun:
  production Blood source is unchanged.

**Stop here.** No reboot, lingering, installed CLI/GUI release, supported distro,
production deployment, minimum CPU/ABI or cutover claim. The existing standalone
lifecycle and GUI Quick Setup passes remain separate; all installed-login/reboot
and release gates stay open. A separate next fixture can enable the unit from one genuine guest login with a live user bus, log out without lingering, then check automatic start at a second login. This avoids unsupported offline enable without changing host configuration; it has not been run.
