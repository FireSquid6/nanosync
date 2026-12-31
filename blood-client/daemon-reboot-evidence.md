# Bounded daemon REBOOT attempts — no reboot pass

The [single scratch-home alternative after `c00dd93`](#scratch-home-alternative-after-clean-c00dd93) passed its offline small-closure prerequisite and reached an ordinary guest reboot request, but stalled during shutdown. No second boot/login was observed; owned QEMU/disk cleanup passed. Docs only; t41 checked the retained console and cleanup.

The [diagnostic preparation at `7d4d109`](#diagnostic-preparation-at-clean-7d4d109--blocked-before-launch) stopped before launch on an erroneous output-identity evaluation command. No build, disk, guest, shutdown phase or second boot resulted; no retry. Independent t41 verification of this preparation is **pending**, not claimed.

## Earlier writable-root preparation at clean `b90ee0a` — blocked before guest launch

**No reboot pass; docs only.** On minibox-one in
`/home/firesquid/worktrees/nanosync/parity-cli`, the separate writable-root
candidate missed the **small cached closure prerequisite**. Its first offline
build reported **598 derivations**, including bootstrap tools and uncached
source archives, rather than just a few VM configuration derivations. Stopped
without retry, alternative storage, another pin/release, cold-launch substitute,
or integration of the unverified fixture. **t41 independently checked the retained build-log digest, absence of guest result/runtime/disk, and unchanged fixture diff.**

The passing [two-login fixture and evidence](daemon-login-followup-evidence.md)
remain unchanged. No production source, existing fixture, dependency, lockfile,
default, host service/PAM/profile, staging, commit, push, goal or agent changed.
No guest ran, so no installed/login/reboot, lingering, supported-distribution,
release, mobile or full-parity gate closes.

## Read and bounded candidate

Read `interop/daemon-login-vm.{nix,py}`, its follow-up and earlier blocked
login evidence, and `interop/daemon-service-vm.py`. Reused the identical cached
preview, existing PAM/login verifier and logout-barrier design. Drafts live
**only** in ignored mode-0700 `.cache/daemon-reboot-vm/draft/`; they are not
passing tests or supported launch instructions.

Read the pinned nixpkgs module at
`/nix/store/fd5qgysvbfx27wj651swlr899w6jnbwd-source/nixos/modules/virtualisation/qemu-vm.nix`:

- Lines 120–165: the launcher creates an absent root image, using `qemu-img`,
  `mkfs.ext4` and conversion to qcow2 when using the default filesystem without
  a bootloader. It is not necessary to attach an existing host filesystem.
- `virtualisation.diskImage` (line 473): `null` is tmpfs/nonpersistent; a
  non-null image supplies persistent root. Root defaults to the `nixos` label.
  Lines 1362–1440 attach that image and mount root as ext4.
- `useNixStoreImage` (line 878): the launcher builds the copied closure image
  just before launch. It is not a host store mount or a cached VM disk.
- `directBoot.enable` (line 910): direct kernel/initrd boot is the default
  without a bootloader; the documentation warns that reboot into a *different*
  on-disk system configuration will not work correctly. This candidate would
  retain the same configuration. That documentation is **not an observed
  normal-reboot result**. No bootloader or full-system image build was attempted.

The candidate requests a 256 MiB virtual ext4 root, 1536 MiB guest RAM, two
cores, the existing copied store image, no host directory/store/cert shares,
`-nic none`, no SSH or guest Nix. It retains the disposable verifier account's
ordinary agetty → login PAM/logind path and guest-only controller. The disk
setting references an explicit `NANOSYNC_REBOOT_DISK` supplied by a future
owned launcher, not a host disk. **No host runner was completed or executed.**

Intended, **unexecuted** sequence: first genuine login generates the unit via
the normal daemon entry and enables only through the actual logged-in user
bus, proving enabled/inactive/no PID/owner/socket; first logout barrier proves
session/manager/runtime gone and no linger. Persist unit identity/content,
enable link and boot phase; flush; guarded root controller requests ordinary
`systemctl reboot`, never two cold starts or forced poweroff. On the next
boot, compare kernel `boot_id` (not cross-boot PID/session inequality), verify
persistent unit state, permit a real login and reuse PID/owner/status RPC
readiness, explicit stop/disable and final logout barrier. No part of this
sequence was observed here; drafts are unverified.

## Exact preparation and first blocker

The checkout was clean at `b90ee0a`; local branch/reflog were inspected. No
remote fetch was performed, so remote freshness beyond the requested starting
commit was not independently established.

Commands from repository root:

```sh
/nix/var/nix/profiles/default/bin/nix flake metadata --offline \
  --no-write-lock-file --json path:./blood-client \
  > /tmp/nanosync-reboot-flake-metadata.json
mkdir -m 700 .cache/daemon-reboot-vm
mkdir -m 700 .cache/daemon-reboot-vm/draft
cp blood-client/interop/daemon-login-vm.py \
  blood-client/interop/daemon-service-vm.py .cache/daemon-reboot-vm/draft/
cp .cache/daemon-login-two-vm/daemon-preview .cache/daemon-reboot-vm/
mv /tmp/nanosync-reboot-flake-metadata.json .cache/daemon-reboot-vm/flake-metadata.json
sha256sum .cache/daemon-reboot-vm/daemon-preview
readelf -h -l -d -n .cache/daemon-reboot-vm/daemon-preview \
  > .cache/daemon-reboot-vm/abi.txt
```

Wrote the separate Nix/controller drafts and changed only the scratch copy of
the shared login verifier to distinguish cross-boot identity and restrict
readiness journal records to the current boot. Then invoked **once**:

```sh
/nix/var/nix/profiles/default/bin/nix build --offline --no-write-lock-file \
  --impure --file .cache/daemon-reboot-vm/draft/daemon-reboot-vm.nix \
  --argstr binary "$PWD/.cache/daemon-reboot-vm/daemon-preview" \
  --out-link .cache/daemon-reboot-vm/result \
  > .cache/daemon-reboot-vm/nix-build.log 2>&1
```

Used the direct command tool with an explicit **600-second** timeout, not
Herdr's default 60-second exec timeout. It timed out, without a completed build
exit status or result link. The shell's subsequent status/log-printing commands
did not return. No VM invocation followed.

The retained log begins `these 598 derivations will be built:`. It includes
`stage0-posix`, `hex0-seed`, Mes/TinyCC bootstrap derivations and source
archives for e2fsprogs 1.47.4, util-linux 2.42.3, compiler/libc tools and others.
Its tail records actual starts of small configuration builds **and source
archive derivations**. This is the first blocker, not a daemon, PAM, enable,
reboot or disk-corruption failure. No attempt was made to complete that build
or substitute another filesystem/toolchain after discovering it.

**Execution limitation:** a dry-run should have preceded this build.
`--offline` alone did not prevent Nix from starting uncached source-fetch
builders. No successful external transfer is established by the retained log,
but this attempt cannot certify zero public-network attempts. No download,
install, pin change or network workaround was intentionally added; do not
mistake the build flag for enforced network isolation. The guest's proposed
`-nic none` does not constrain host builders.

## ABI and disk/process lifecycle

Binary SHA-256 remains
`f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.
`abi.txt` retains the exact header/program/dynamic/note output: ELF64
little-endian x86-64 PIE, System V ABI 0, GNU/Linux ABI note 3.10.0,
x86-64-baseline; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
NEEDED: `libllhttp.so.9.4`, `libsqlite3.so`, `libcurl.so.4`, `libcrypto.so.3`,
`libunistring.so.5`, `libc.so.6`. Exact RUNPATH is unchanged from the
[two-login evidence](daemon-login-followup-evidence.md#abi-cleanup-and-remaining-limits),
including the checkout output/lib path (not to be supplied to the guest).
No rebuild, patch, CPU override or portability/minimum-OS claim.

Flake metadata confirms GitHub nixpkgs revision
`c59305bab2065cfecc4944690d9eedbb56f3a9fa`, unchanged lockfile. Proposed guest
versions are those of the existing pinned fixture, **not newly booted versions**.

Disk lifecycle here is exactly **no allocation → no attachment → no disk to
remove**: result link absent; no runtime directory, store image, raw image or
qcow2 beneath the owned scratch. No QEMU, session, user manager, daemon, guest
credentials, host share or persistent boot phase was created. No poweroff or
reboot command ran on either guest or host. No process required a manual kill.
Post-timeout `/proc` inspection found no matching Nix build or QEMU process,
and no children of the existing host Nix daemon (PID 11101); that host daemon
was not stopped or modified. Existing Nix store metadata/small configuration
outputs are not profiles/installations and were not garbage-collected.

Retained local evidence: `draft/`, cached binary, `abi.txt`, `flake-metadata.json`,
`nix-build.log`, and `cleanup.json`. The latter records zero VM invocations,
absent result/runtime/disks, process checks and hashes of the unchanged passing
fixtures. Build log SHA-256:
`03c56f829583ef638fd73525d08e12155ab0971f9ef92672a44f0cdcf4f1848c`.
No guest teardown success is claimed in place of a run that never happened.

Only documentation/checklist changes are integrated. `git diff --check` and
unchanged-fixture comparisons are the final checks; no full matrix, repeat
login fixture, draft guest runtime test, reboot certification or t41 rerun.

## Scratch-home alternative after clean `c00dd93`

**One guest invocation; one ordinary reboot request; no completed reboot or pass.**
Read the earlier blocker above, both login evidence files, passing
`interop/daemon-login-vm.{nix,py}`, service helpers, owned runner, and the pinned
`qemu-vm.nix` mechanisms. `git fetch origin` succeeded. Origin has no
`parity-cli` branch (the attempted ff-only merge of that name was refused);
`git merge --ff-only origin/blood-rewrite` reported `Already up to date` at
`c00dd93`. The checkout was clean before preparation. No branch switch, merge
commit, agent, goal, staging, commit or push. **t41 independently checked the console and cleanup hashes, the first-login/logout/reboot markers, absence of second-boot and pass markers, and absence of the owned QEMU PID/runtime. No guest rerun.**

### Offline prerequisite, before any actual build

Fresh mode-0700 ignored directory `.cache/daemon-reboot-scratch-vm/` retains
all drafts and logs. Reused the identical cached binary; no Blood build.
The draft retains `virtualisation.diskImage = null`, tmpfs root, copied
read-only EROFS store closure, no host directory/store/cert sharing, no guest
Nix/SSH, and `-nic none`. The only extra drive is a raw scratch filesystem
with virtio serial `ns-reboot-7f09b2`; only `/home` (verifier home and private
root-owned phase namespace) is persistent. No persistent-root filesystem,
bootloader, on-disk boot chain, host mount, loop device or privileged operation.
Cached ext4 kernel module loading and cached guest util-linux supply mounting;
there is no `fileSystems` ext4 declaration pulling in root/initrd fsck tools.

The **first command was a dry-run**, not an offline build:

```sh
hc exec --timeout 600 --cwd /home/firesquid/worktrees/nanosync/parity-cli \
  bash -c '/nix/var/nix/profiles/default/bin/nix build --dry-run --offline \
    --no-write-lock-file --impure \
    --file .cache/daemon-reboot-scratch-vm/draft/daemon-reboot-vm.nix \
    --argstr binary "$PWD/.cache/daemon-reboot-scratch-vm/daemon-preview" \
    --out-link .cache/daemon-reboot-scratch-vm/result \
    > .cache/daemon-reboot-scratch-vm/nix-dry-run.log 2>&1'
python3 .cache/daemon-reboot-scratch-vm/check-dry-run.py
```

Exit 0: **19 derivations**, no fetch list. Inspected their exact derivation
JSON/build commands, builder/source existence, and every required boundary
output: **197 cached boundary derivations, zero missing outputs**. Only local
text/config/unit/system/closure/launcher assembly and initrd repacking with
cached make-initrd-ng/cpio/zstd. No uncached archive, source fetcher,
compiler/toolchain/bootstrap or package compilation. This is the small local
alternative to the historical 598-derivation root candidate, not another pin.
The review checks pending outputs are not fixed-output fetch derivations.

Then ran the same `hc exec`/Nix command **without `--dry-run`**, logging to
`nix-build.log`: exit 0. Before any guest launch, added explicit creation of
`/home` in the guest controller so mounting does not depend on activation
having created the empty mountpoint. Archived those first logs as `initial-*`;
repeated dry-run and derivation inspection: **10 local configuration/closure
assembly derivations, 174 cached boundary derivations, zero missing outputs**.
Then repeated only the offline build, exit 0. No guest ran between these two
builds; no disk existed during either prerequisite/build. Final executed closure:
`/nix/store/dlrnjpcnfmh957i90il7gvp5841qma3l-nixos-vm`.
`initial-pending-derivations.json`, `pending-derivations.json`, both review JSONs
and build/dry-run logs retain the exact plans. Offline local builder inspection,
not `--offline` alone, is the basis for admitting these builds; no host network
namespace isolation is claimed. No fetcher/build bootstrap ran. The authorized
Git fetch is separate from the networkless guest/application verification.

### Disk/path/fd guards and single execution

Existing host `/usr/sbin/mkfs.ext4` resolves to `mke2fs`, version **1.47.2**;
no tool install. The owned runner's root is the exact absolute evidence path,
UID-owned mode 0700, with fresh mode-0700 `runtime` created without `exist_ok`.
An `O_DIRECTORY|O_NOFOLLOW` directory fd is checked against its path. The
**new** `scratch-7f09b2.ext4` is opened relative to that fd with
`O_RDWR|O_CREAT|O_EXCL|O_NOFOLLOW`, mode 0600, then sized to **134217728 bytes**.
The second guard checks regular-file type, UID, single link, private mode,
size, fd/path device+inode equality and exact `/proc/self/fd` resolution before
formatting, before launch and on boot observation. Existing paths, symlinks,
hardlinks, devices and mismatched/private-path identities cannot be formatted.
The actual mkfs argument is the inherited owned **file fd**, never a device:

```text
/usr/sbin/mkfs.ext4 -q -L nsrb7f09b2 -E lazy_itable_init=0,lazy_journal_init=0 /proc/self/fd/4
```

No `-F`, host mount or host sharing. Guest guard requires its marker/PID1/UID,
tmpfs root, read-only EROFS lower store, loopback only, no 9p/virtiofs/linger.
Before mounting, the unique by-id and by-label symlinks must resolve to the
same guest block device, with matching sysfs serial and probed ext4 type/label.
The actual guest-only mount was `/dev/vdb` → `/home`, `ext4,nosuid,nodev`.
Only a fresh `lost+found` is admitted when creating the root-owned 0700
`/home/.ns-reboot-7f09b2` namespace and single-link 0600 marker. Phase state
stays under that private namespace, not the host or guest root filesystem.

```sh
python3 .cache/daemon-reboot-scratch-vm/selfcheck.py
hc exec --timeout 600 --cwd /home/firesquid/worktrees/nanosync/parity-cli \
  bash -c 'python3 .cache/daemon-reboot-scratch-vm/run.py \
    > .cache/daemon-reboot-scratch-vm/run.log 2>&1; \
    result=$?; printf "runner_exit=%s\n" "$result"; exit "$result"'
```

Self-check passed AST/import safety, no sleeps, exclusive/no-follow refusal of
existing/symlink paths, private regular/single-link checks, and host refusal at
the missing guest marker. The single runner returned **1**, not a pass.
It preserves the prior runner's fresh process group, DEVNULL stdin, clean
`PATH=/usr/bin:/bin`, private `HOME`/`TMPDIR`, `USE_TMPDIR=1`,
`QEMU_OPTS=-monitor none`, plus only `NANOSYNC_REBOOT_SCRATCH=/proc/self/fd/4`.
Its **540-second** process wait is solely a hang guard, below Herdr's explicit
**600-second** exec timeout. Journal events and process/RPC checks, not sleeps
or elapsed-time assertions, remain the guest synchronization mechanism.

At `FIRST_BOOT`, host observation verified exact cached QEMU executable
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/.qemu-system-x86_64-wrapped`,
UID 1000, owned process group and scratch-fd identities. QEMU PID **2054347**
held fds **4** and **10** to the exact scratch inode **4912485**, device
**64512**, UID 1000, mode 0600. Argv retains `-nic none`, only copied-store and
scratch drives, no export or `-no-reboot`. KVM denial led to the unchanged
`accel=kvm:tcg -cpu max` fallback: **TCG**, with no permission/settings change.

### Observed boundary and cleanup — stop, no retry

First boot ID: **`570172bb-3b1b-4c0b-93f1-e4017a9fe076`**. Genuine PAM/logind
tty login: session **1**, leader **698**, user-manager **731**; all existing
tty/session/ancestry/UID/cgroup/no-linger checks passed. Normal installation
created the private unit; normal user-bus `enable` alone left it enabled,
inactive, `MainPID=0`, without client/owner/socket before the verifier created
its empty private client directory. Unit inode **20**, SHA-256
`a347ed0c0879c1db8cc24355afc717dbc7c673c80bdaa1a1a4abc787b306bf69`;
enable target `/home/verifier/.config/systemd/user/nanosync.service`.
No daemon `start`, `--now`, foreground substitute, fake bus or direct manager
start occurred.

The first real logout barrier passed: getty/session/user-manager/runtime units
inactive; manager PID 0; prior leader/manager absent; no UID-1000 sessions,
`/run/user/1000`, linger or daemon IPC. The controller wrote/flushed/fsynced
root-owned phase state, called `os.sync()`, printed
`NORMAL_GUEST_REBOOT_REQUEST`, and ordinary **`systemctl reboot` returned 0**.
Guest shutdown **unmounted `/home`**, reported failed unmount of `/nix/store`,
then finished `Generate shutdown ramfs` and unmounted `/nix/.ro-store`.
**That is the end of the retained console.** No kernel restart completion,
second boot ID, second PAM login, preserved-unit comparison, autostart/status
RPC, explicit daemon stop/disable or final guest poweroff was observed.
The console does not establish the cause of the shutdown stall; failed store
unmount alone is not a proven root cause. No persistence/reboot success claim.

The 540-second hang guard fired; the runner killed only owned process group
**2054347**, reaped its launcher/QEMU, joined its console reader and verified
`remaining_process_group=[]`, `launcher_absent=true`. It rechecked the owned
disk fd, closed it and removed its private runtime including both scratch and
copied-store images: `runtime_absent=true`, `disk_absent=true`. Independent
post-run `/proc`/path checks confirmed absence. This is **host-owned forced
teardown**, not successful guest shutdown or guest daemon cleanup. No retry,
second launch, boot-chain fix, changed expectation, workaround or source
integration followed. `interop` fixtures and both flake files remain byte-for-byte
at `c00dd93`; drafts/runner are retained only as **failed local evidence**.

Console SHA-256: `5668b10efa5f8bd9066288b1dc540eb7fc2d4a576247e818764452e84e3a5444`.
Cleanup SHA-256: `467d9a0338e63761a9a549f62b9f2006650ef5015d5425e641fd638185140283`.
`verification.json` retains these, build/dry-run/runner hashes, baseline fixture
hash comparisons and post-cleanup assertions. No source was refactored after
failure; no hygiene or full test-matrix pass is claimed.

### Unchanged ABI and remaining limits

Rechecked cached binary SHA-256
`f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`
and retained exact `readelf -h -l -d -n` in `abi.txt`: ELF64 little-endian
x86-64 PIE, System V ABI 0, GNU/Linux ABI note 3.10.0, x86-64-baseline.
Interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
NEEDED `libllhttp.so.9.4`, `libsqlite3.so`, `libcurl.so.4`, `libcrypto.so.3`,
`libunistring.so.5`, `libc.so.6`. RUNPATH is unchanged from the linked two-login
proof, including the unused checkout output/lib entry (not supplied to guest).
No rebuild, patch, CPU/ABI override or portability/minimum-OS claim.
Same GitHub nixpkgs revision `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, Nix
2.35.6, QEMU 11.1.1, guest Linux 6.18.54, systemd 261.3, Python 3.14.7 and
NixOS 26.11pre-git/stateVersion 26.05; lockfile unchanged.

No host service/profile/PAM/security modification, public application network,
real credential, host store/share/certificate exposure, tool installation,
dependency/pin/default/production/mobile change or guest-fixture integration.
No repeat login/lifecycle/full-matrix test, supported-release/distribution,
lingering, reboot or all-gates claim. **All broad checklist gates stay open.**

## Diagnostic preparation at clean `7d4d109` — blocked before launch

**Zero guest invocations; no diagnostic reboot result.** Started with a clean
tracked tree at `7d4d109b0987fd342b4fd5f355773be3d78ca479`, identical to the
locally recorded `origin/blood-rewrite`. No fetch or ff-only merge was performed;
no new remote-freshness claim. Read the scratch-home evidence, ignored Nix,
controller, shared login verifier, disk runner/checks and exact cached launcher,
and the [normal CLI two-login PASS](daemon-cli-login-evidence.md#bounded-normal-cli-follow-up-at-clean-0388209).
The older scratch-home design uses the **preview**, not that normal CLI binary.
Neither previous proof nor its fixtures/evidence was changed.

### Proposed diagnostic-only delta, not executed

Prepared only ignored `.cache/daemon-reboot-diagnostic-7d4d109/` (UID-owned,
mode 0700). Reused the original scratch-home `draft/` by a relative symlink,
and copied its guarded runner/selfcheck. The only proposed guest delta is the
existing launcher's `QEMU_KERNEL_PARAMS` append point:

```text
systemd.log_level=debug systemd.log_color=0
```

Read the cached systemd 261.3 manual, specifically `systemd(1)` kernel-command-line
log controls, and `systemd-shutdown(8)`, from
`/nix/store/5a4cfg1jccaagjxkdbfr5gvmah0476ls-systemd-261.3-man/share/man/`.
No debug shell, kernel-wide `debug`, reboot override, service/target policy,
timeout, mount/integrity bypass or shutdown hook was added. Kept the existing
log target: changing it to console could remove journal events consumed by the
original logout barrier. No claim that these parameters reach a particular
shutdown phase without an observed run.

The unexecuted runner draft discards raw console lines instead of retaining or
printing debug dumps, maps exact fixed shutdown messages to an allowlist, and
retains only a changed-boot-ID count rather than boot IDs. It keeps the existing
540-second inner wait below Herdr's 600-second guard and owned-group teardown.
The generic inherited selfcheck passed AST/import safety, no sleeps,
exclusive/no-follow refusal, regular/private/single-link checks and host guard
refusal. **The new phase filter was not separately tested or runtime validated**;
this draft is not a certified runner or a supported run recipe.

Static inspection only: original tmpfs root, copied read-only EROFS lower
store, no host store/directories/certificates, `-nic none`, same PAM/getty and
journal-driven logout protocol. Same 128 MiB exclusively created regular-file
scratch guard, `/proc/self/fd` formatting/attachment, virtio serial and ext4 label,
guest-only `/home` mount and root-private phase state; same fsync/sync followed
by ordinary `systemctl reboot`. No normal/forced reboot was invoked. Nothing
was allocated, formatted, mounted or attached, so these are retained design
properties, **not new runtime observations**.

### Exact preflight and first blocker

From repository root, with `umask 077`:

```sh
mkdir -m700 .cache/daemon-reboot-diagnostic-7d4d109
cp .cache/daemon-reboot-scratch-vm/{run.py,selfcheck.py} \
  .cache/daemon-reboot-diagnostic-7d4d109/
hc exec --timeout 600 --cwd "$PWD" bash -ec '
/nix/var/nix/profiles/default/bin/nix build --dry-run --offline \
  --no-write-lock-file --impure \
  --file .cache/daemon-reboot-scratch-vm/draft/daemon-reboot-vm.nix \
  --argstr binary "$PWD/.cache/daemon-reboot-scratch-vm/daemon-preview" \
  --out-link .cache/daemon-reboot-diagnostic-7d4d109/result \
  > .cache/daemon-reboot-diagnostic-7d4d109/nix-dry-run.log 2>&1'
```

Exit 0; the log contains only the existing missing Nix channels-path warning,
**no pending-derivation or fetch list**. No actual build command followed; no
fetcher, package compilation, download, install, pin or lockfile change.
The diagnostic append would be runtime-only, requiring no new closure pieces.

After editing only the ignored runner draft, created the relative `draft`
symlink and a `result` symlink to the prior cached
`/nix/store/dlrnjpcnfmh957i90il7gvp5841qma3l-nixos-vm`. The next prerequisite
was intended to verify that current evaluation selected that exact output:

```sh
/nix/var/nix/profiles/default/bin/nix eval --raw --offline \
  --no-write-lock-file --impure \
  --file .cache/daemon-reboot-scratch-vm/draft/daemon-reboot-vm.nix \
  --argstr binary "$PWD/.cache/daemon-reboot-scratch-vm/daemon-preview" \
  --apply 'x: x.outPath' \
  > .cache/daemon-reboot-diagnostic-7d4d109/evaluated-output.txt
```

**Failed**, leaving empty output: `expected a set but found a function`, at
`x: x.outPath`; the reported function is the draft file's line-2 argument
lambda. This is an **incorrect preflight command**, not an observed missing
closure, guest/mount/daemon failure or explanation for the earlier shutdown
stall. Stopped here: no corrected command, retry, alternative build or VM run.
The surrounding preparation shell was not fail-fast; it continued only the
already-listed launcher copy, ABI read and import/guard selfcheck, not a build
or guest invocation. `output-identity-error.txt` records the observed stderr
retrospectively, not as a redirected execution log.

### ABI, unchanged launcher and cleanup boundary

Copied and inspected exact launcher
`/nix/store/1qjazj92zn1d2mc5j94rrha4ap3lply9-run-nixos-vm` into `launcher.sh`.
It retains only copied-store/scratch drives, direct cached kernel/initrd,
`-nic none`, `accel=kvm:tcg -cpu max`, no host exports, no `-no-reboot`;
its generated virtiofs heading does not start any daemon. No launch occurred,
so no accelerator or guest-version observation is claimed for this slice.
The manually linked prior output was **not** certified by the failed evaluator.

```sh
readelf -h -l -d -n .cache/daemon-reboot-scratch-vm/daemon-preview \
  > .cache/daemon-reboot-diagnostic-7d4d109/abi.txt
sha256sum .cache/daemon-reboot-scratch-vm/daemon-preview
python3 .cache/daemon-reboot-diagnostic-7d4d109/selfcheck.py \
  > .cache/daemon-reboot-diagnostic-7d4d109/selfcheck.log
```

Preview digest remains
`f556789fe4d97cca3fe230d66d689dfb6a8e1733cb55beb5136c94c91df03223`.
`abi.txt` is byte-identical to the prior scratch-home record: ELF64 x86-64 PIE,
System V ABI 0, Linux ABI 3.10.0, x86-64-baseline; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
NEEDED: `libllhttp.so.9.4`, `libsqlite3.so`, `libcurl.so.4`, `libcrypto.so.3`,
`libunistring.so.5`, `libc.so.6`. Exact unchanged RUNPATH retained in `abi.txt`,
including the unused checkout `blood-client/outputs/out/lib` entry; not exported.
No binary rebuild, patch, ABI/CPU override or portability claim.

Cleanup boundary: **no runtime directory, mkfs log, console, allocated disk,
launcher PID or QEMU owned by this slice**. No kill/forced teardown was needed
or performed. The selfcheck's temporary directory was removed. No guest
halt/shutdown/reset phase or boot ID was observed (observed change count zero,
not evidence of a successful same-boot run). No raw guest debug dump exists.
`preflight-verification.json` records zero builds/guests/disks, absent artifacts,
ABI/launcher/draft/log hashes, byte-identical tracked prerequisites, and exact
prior scratch console/cleanup digest matches. `git diff --check` passed.

`hc get t41` returned local `not_found`; no verifier or other agent was launched
or messaged. The coordinator checked the retained dry-run and fixed the command before the diagnostic invocation below. Only documentation was integrated; earlier proofs remain intact.

## One diagnostic guest run of the exact cached closure

From the repository root, the corrected identity check called the Nix fixture with its argument rather than applying `.outPath` to the argument function. It exited 0 and returned the exact prior `/nix/store/dlrnjpcnfmh957i90il7gvp5841qma3l-nixos-vm`; the retained output symlink and binary digest matched. No VM derivation was built and no cache/package fetcher ran. A typo in the first coordinator shell/Python command caused a syntax error before any command or guest work; the corrected preflight and runtime below ran once.

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
DRAFT=$PWD/.cache/daemon-reboot-scratch-vm/draft/daemon-reboot-vm.nix
BINARY=$PWD/.cache/daemon-reboot-scratch-vm/daemon-preview
"$NIX" eval --raw --offline --no-write-lock-file --impure \
  --expr "(import $DRAFT { binary = \"$BINARY\"; }).outPath"
hc exec --timeout 600 --cwd "$PWD" /usr/bin/python3 \
  .cache/daemon-reboot-diagnostic-7d4d109/run.py
```

Before launch, synthetic fixed-phase tests covered ANSI UI unmount, timed PID-1 shutdown, timed kernel restart and rejection of an unrelated line or extra text. The archived runner (SHA-256 `0572bf3d0ee5c19070ad79d8f85c601f73bae8212fead8561cc76611769508b2`) executed without modification. The actual QEMU host argv at the first boot observation confirmed `-nic none`, no `-no-reboot`, the diagnostic parameters appended to the kernel command line and fds to the guarded 128 MiB private scratch file. Same preview digest, ABI and copied-store configuration as above. The raw serial/debug stream was discarded in the runner; the retained `console.log` holds only these labels, in order:

```text
NORMAL_GUEST_REBOOT_REQUEST
SHUTDOWN_RAMFS_GENERATED
HOME_UNMOUNTED
STORE_UNMOUNT_FAILED
RO_STORE_UNMOUNTED
```

No allowlisted PID-1 late shutdown/reboot or kernel restart line was observed, and there was one first-boot observation, zero changed boot IDs, no second login or pass marker. The filter is deliberately incomplete: absence of a label is not proof that the corresponding code never ran. This corroborates a shutdown stall near the previous boundary; it does not establish that the failed `/nix/store` unmount caused it. No workaround, daemon change, forced guest reboot or second guest launch followed.

The 540-second inner hang guard fired before the Herdr 600-second outer guard, killed only owned QEMU group **2234872**, reaped it and removed the private runtime, scratch disk and copied-store image. The runner returned 1; no capture errors, surviving process group, launcher or runtime remained. Cleanup SHA-256 `666cdfd91370fc984f5dc133e0e8c367a02abe17481b1469fdc3f255da1d6bb3`; fixed labels SHA-256 `523d237c36eaf708b1f6a2b0f23c32f7801fbf38699ed9ba11b9f0fb8d648395`. This was owned host cleanup after an incomplete shutdown, not graceful guest shutdown. Reboot, normal CLI across reboot, supported distro and release gates remain open.
