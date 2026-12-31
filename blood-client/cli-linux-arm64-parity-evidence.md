# t41 — Linux arm64 CLI runtime blocked by missing cached tooling

## Scope and result

Checked `/home/firesquid/worktrees/nanosync/parity-cli` at
`eb10915369ea7a642009f02e1a4cc6261c572649`, equal to the existing local
`origin/blood-rewrite` ref. No fetch was performed. **Blocked before a full CLI
build or installed-prefix runtime attempt.** This is a tooling availability
finding, not a source-build failure or an arm64 parity pass. Parent `mac-mini/t41`
independently reviews/integrates; no checklist gate is closed.

The current machine is **Linux x86_64**. Existing cached QEMU **11.1.1** is
`qemu-host-cpu-only`, exposing only `qemu-system-x86_64` and `qemu-system-i386`.
All seven cached NixOS VM launchers invoke that x86-64 executable. The checked-in
[service VM](interop/daemon-service-vm.nix) and
[Quick Setup VM](desktop/quick-setup-vm.nix) explicitly select `x86_64-linux`.
Neither guest was launched: those service/GUI fixtures are out of this slice and
cannot establish Linux arm64 runtime evidence.

A bounded `/nix/store` search (maximum depth 3) found no
`qemu-system-aarch64`, `qemu-aarch64`, `qemu-aarch64-static`,
`ld-linux-aarch64.so.1`, `aarch64-linux-gnu-gcc`, or `*linux-arm64*.tar*`.
The initial PATH lookup also found no arm64 QEMU/cross compiler or `virsh`.
This does not inventory arbitrary user disks, remote hosts, or unapproved guests.
No authorized usable arm64 Linux guest was established from the existing project
tooling. User-mode QEMU alone would not satisfy the requested full Linux guest
runtime boundary in any event.

## Pinned tools and cache evidence

| Verification category | Observed result |
| --- | --- |
| Existing Blood executable | `blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)`, exit 0; `file -L` identifies Linux x86-64 ELF, not arm64 |
| Nix | 2.35.6; invoked by absolute path because Nix/Blood were absent from initial PATH |
| Locked project native shell | Offline evaluation and entry succeeded, exit 0; Clang 21.1.8, target `x86_64-unknown-linux-gnu` |
| Project inputs | nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`; QuickJS-NG regexp `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`; lock unchanged |
| Arm shell metadata | `devShells.aarch64-linux.default.drvPath` evaluates offline to `/nix/store/8525bcb8gpxnmbzd2abg9ayvq1pa4j4x-nix-shell.drv`; evaluation is not realization or execution |
| Full CLI arm64 build / cross-link | **Not attempted**: runtime prerequisite absent; no partial substitute build |
| Installed prefix outside checkout | **Not reached**; no executable or prefix created |
| arm64 help/errors/ordinary offline smoke | **Not run**; no Bun, legacy CLI, or other-provider substitution |
| CLI check/test/lint | Not rerun: documentation-only slice, no changed Blood/C functions |
| Documentation | `git diff --check` and checklist-link/file-scope checks passed |

Offline evaluation of the *same pinned nixpkgs* produced these missing output
paths (`test -e` false for each):

```text
/nix/store/7yilgp2sawl51a36g2si9nnwfrliplxz-qemu-11.1.1
/nix/store/qc4ll70qbigwg9n5nnarzp80y7bbhw9x-aarch64-unknown-linux-gnu-gcc-wrapper-16.2.0
/nix/store/s80jln3252cv55qav2xp358kfa555vl3-glibc-aarch64-unknown-linux-gnu-2.44-25
/nix/store/2yshw3bjpj09zi9izxgj56r2md03b8sn-glibc-aarch64-unknown-linux-gnu-2.44-25-dev
```

These are selected cross-toolchain/sysroot candidates, not an exhaustive list of
all possible sysroots or proof GCC would replace Blood's required Clang. The
working host Clang does not supply these missing arm64 headers/libraries or a
full guest. Target-native curl/llhttp/SQLite/OpenSSL/libunistring/regexp closures
were not built or certified. No cached arm64 Blood release archive was found by
the bounded search; a native in-guest build would also need its compiler and
standard store.

An **offline, substitution-disabled dry run**, not an installation, for the pinned
full QEMU returned 0 and reported **2,829 derivations would be built**. Dry-run
success means a plan was computed, not that QEMU is available. No realization,
download, guest provisioning or alternative tool installation was attempted.
Missing full-system arm64 QEMU plus an authorized arm64 Linux guest is already a
hard stop under the no-new-installation constraint. Approval/provisioning would
be needed before continuing; merely cross-linking a CLI would not close it.

## Exact commands and retained evidence

Run directory: `/tmp/ns-cli-linux-arm64-eb10915.YlZED9rK` (mode 0700).
`probe.sh` retains the exact inventory/evaluation commands and `probe.log` their
traced output. Initial setup and substantive commands, from the worktree root:

```sh
umask 077
OUT=$(mktemp -d /tmp/ns-cli-linux-arm64-eb10915.XXXXXXXX)
mkdir "$OUT/home" "$OUT/tmp"
export HOME="$OUT/home" XDG_CACHE_HOME="$OUT/home/.cache" TMPDIR="$OUT/tmp"
export BLOOD_DAEMON=0 BLOOD_OFFLINE=1 BLOOD_CACHE_DIR="$OUT/cache" BLOOD_DB="$OUT/db"
NIX=/nix/var/nix/profiles/default/bin/nix
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
uname -sm
git rev-parse HEAD origin/blood-rewrite
"$NIX" --version
"$BLOOD" --version
file -L "$BLOOD"
/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64 --version
find /nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin -maxdepth 1 -name 'qemu*' -printf '%f\n'
find /nix/store -maxdepth 3 \( -name qemu-system-aarch64 -o -name qemu-aarch64 -o -name qemu-aarch64-static -o -name ld-linux-aarch64.so.1 -o -name aarch64-linux-gnu-gcc -o -name '*linux-arm64*.tar*' \) -print
for guest in /nix/store/*-nixos-vm; do
  test -d "$guest/bin" || continue
  grep -nE 'qemu-system|qemu-kvm|kernel=|bzImage|Image' "$guest"/bin/*
done
"$NIX" eval --offline --no-write-lock-file --raw \
  "path:$PWD/blood-client#devShells.x86_64-linux.default.drvPath"
"$NIX" eval --offline --no-write-lock-file --impure --json --expr \
  'let f = builtins.getFlake "path:/home/firesquid/worktrees/nanosync/parity-cli/blood-client"; p = f.inputs.nixpkgs.legacyPackages.x86_64-linux; c = p.pkgsCross.aarch64-multiplatform; in { qemuAll = p.qemu.outPath; crossCC = c.stdenv.cc.outPath; crossLibc = c.glibc.outPath; crossLibcDev = c.glibc.dev.outPath; armShell = f.devShells.aarch64-linux.default.drvPath; }' \
  > "$OUT/candidates.json"
# Each candidate output above was checked with test -e (all four missing).
"$NIX" develop path:./blood-client --offline --no-write-lock-file \
  --option substitute false --max-jobs 0 --command sh -ec \
  'printf "BLOOD_CC=%s\n" "$BLOOD_CC"; "$BLOOD_CC" --version' \
  > "$OUT/native-shell.log" 2>&1
"$NIX" build --offline --no-write-lock-file --option substitute false \
  --dry-run --no-link --impure --expr \
  'let f = builtins.getFlake "path:/home/firesquid/worktrees/nanosync/parity-cli/blood-client"; in f.inputs.nixpkgs.legacyPackages.x86_64-linux.qemu' \
  > "$OUT/qemu-dry-run.log" 2>&1
```

The retained files are `probe.sh`, `probe.log`, `blood-version.log`,
`candidates.json`, `cache-presence.log`, `native-shell.log`, `qemu-dry-run.log`
and the coordination CLI manual. Nix emitted a missing legacy channels-path
warning during impure evaluation; locked-flake evaluation nevertheless succeeded.
No channels were configured or installed.

## Boundaries, cleanup and handoff

Read Blood/ponytail skills, CLI instructions, build/readme/lock, baseline/checklist,
prior Linux/macOS CLI reports, and existing VM declarations. Loaded Herdr messaging
instructions solely to report to the existing parent, not to start another agent.
No application command, server/daemon/mobile/desktop work, network listener,
control/secret path, existing client state, installer/default/release change,
stage/commit/push or goal change occurred. Only this report and its checklist link
are changed; no smoke helper is needed without a runnable arm64 binary.

Removed disposable HOME/XDG, tmp, Blood DB/cache paths and the temporary run-path
pointer. No VM or background test process was started, so no owned runtime remains.
Nix offline evaluation may retain ordinary derivation/evaluation metadata in its
store; no package output was installed and no result symlink/profile was created.
Logs above remain for parent inspection, not as a runtime dependency. After review:

```sh
rm -rf -- /tmp/ns-cli-linux-arm64-eb10915.YlZED9rK
```

Existing [Linux x86-64 evidence](cli-linux-parity-evidence.md) remains separate;
Linux arm64 build, ABI/linkage, installed-prefix execution, help/error/PTY parity,
standalone install/update and release certification all remain unverified.
