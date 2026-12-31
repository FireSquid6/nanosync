# Bounded daemon REBOOT preparation at clean `b90ee0a` — blocked before guest launch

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
