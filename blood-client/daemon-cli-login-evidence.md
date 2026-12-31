# Installed-entry two-login attempt at clean `4907df4` — build blocked

**Stopped at the first concrete blocker; zero VM invocations.** This is not a
new daemon/login result. The passing [two-login preview proof](daemon-login-followup-evidence.md)
and all three tracked VM fixtures remain byte-identical to HEAD. No CLI mode or
runtime source was integrated. t41 verified the retained log/cleanup and completed the subsequent isolated build prerequisite below. Zero VM invocations across all attempts.

## Scope and prerequisite review

Started clean at `4907df4` in `/home/firesquid/worktrees/nanosync/parity-cli`.
`git merge --ff-only origin/blood-rewrite` reported already up to date against
the locally recorded origin ref; no fetch or remote-freshness claim. Read
`interop/daemon-login-vm.{nix,py}`, `interop/daemon-service-vm.py`, the earlier
same-boot two-login evidence and guarded QEMU runner, `cli/main.blood`,
`cli/output.blood`, `daemon/service.blood`, and the prior offline build/VM
closure-review scripts.

The requested boundary was a fresh optimized generic standalone CLI, copied into
a private guest prefix, generating its unit with ordinary
`nanosync client daemon --client-dir ... --make-systemd`. Existing source uses
normal `client daemon` in ExecStart; its human announcement is
`Client daemon listening at <client>/daemon/control.sock`, with final human
`Client daemon` / `Stopped: true` output after foreground returns. These are
**source observations only**, not observed service output. No literal preview
`ready`, legacy fallback, distribution installer or release artifact was used.
The intended runtime retained first-login enable-only/inactive, natural complete
session/manager teardown, second real PAM/logind login autostart, exact unit/PID/
exe/argv/ownership/status RPC, graceful exit/stop-disable and final logout barriers.
None of those new installed-entry assertions ran.

Private ignored evidence directory: `.cache/daemon-cli-login-4907df4/`, mode 0700.
Copied the passing fixture sources into `draft/` without edits and copied the
existing `run.py` (600-second owned-process-group guard); it was **not invoked**.
The copied closure checker was narrowly adapted for a named log and a singular
derivation plan. No tool/dependency installation, pin/default/host service/PAM/
security/mobile changes, agents, goals, staging, commit or push.

## Exact preparation and failed build

Commands from repository root, using `umask 077`:

```sh
mkdir .cache/daemon-cli-login-4907df4
mkdir .cache/daemon-cli-login-4907df4/draft
cp blood-client/interop/daemon-{login-vm.nix,login-vm.py,service-vm.py} \
  .cache/daemon-cli-login-4907df4/draft/
cp .cache/daemon-login-two-vm/run.py .cache/daemon-cli-login-4907df4/run.py
cp .cache/daemon-reboot-scratch-vm/check-dry-run.py \
  .cache/daemon-cli-login-4907df4/check-dry-run.py
/nix/var/nix/profiles/default/bin/nix build --dry-run --offline \
  --no-write-lock-file path:./blood-client#devShells.x86_64-linux.default \
  > .cache/daemon-cli-login-4907df4/shell-dry-run.log 2>&1
python3 .cache/daemon-cli-login-4907df4/check-dry-run.py shell
bash .cache/daemon-cli-login-4907df4/build.sh
```

Shell dry-run exit 0: **one local `nix-shell` derivation**, ten cached boundary
derivations, zero missing boundary outputs and no fetch list. Inspected its
builder, sources, output hashes and complete build phase: only exporting the
shell environment into `$out`; all compiler/native libraries already cached.
No source fetcher or package compilation was admitted. Nix 2.35.6; unchanged
GitHub-pinned project shell. This is prerequisite inspection, not a VM closure
review: the latter was never reached, and no VM build was attempted.

The retained `build.sh` contains the exact build environment and command:

```sh
OUT=$(realpath .cache/daemon-cli-login-4907df4)
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
trap 'rm -rf "$OUT/store" "$OUT/pkg-cache"' EXIT
nix develop --offline --no-write-lock-file path:./blood-client --command \
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --bind "$OUT" "$OUT" --tmpfs /tmp --proc /proc --dev /dev \
 bash -ec '
  blood --version
  clang --version
  test "$(readlink /proc/self/ns/net)" != "$2"
  cd blood-client
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
 ' bash "$OUT" "$(readlink /proc/self/ns/net)" > "$OUT/build.log" 2>&1
```

Tool timeout **600 seconds**; returned exit **1**, not a timeout. Complete log:

```text
blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)
mktemp: failed to create file via template ‘/tmp/nix-shell.HHWnwD/cc-params.XXXXXX’: No such file or directory
```

The compiler wrapper inherited Nix shell `TMPDIR=/tmp/nix-shell.HHWnwD`, but
bwrap replaced `/tmp` with an empty tmpfs. Its `clang --version` wrapper could
not create its response file there. Blood compilation, the namespace comparison
assertion and ABI inspection were not reached. No binary, private installed
prefix, generated unit, runtime or VM closure/result was produced. No retry,
TMPDIR correction, host-access expansion or alternate build method followed.
This is a build-wrapper failure, not a compiler, daemon, PAM or service failure.
The compiler-side namespace had network unshared; host Nix preparation was
cached-boundary/offline-reviewed, not kernel-network-isolated. No fetcher,
network command, uncached source, download or license/install action ran.

## ABI, cleanup and t41 handoff

No fresh artifact exists: there is **no new digest/ELF/interpreter/RUNPATH or
runtime ABI claim**. The generic optimized build command was selected (no
`--dev`), but never compiled. Historical preview ABI is not substituted.
No guest means no guest login, logout, service stop or poweroff proof; guest
`-nic none`, copied store/no shares and exact generated launcher inspection
remain unexecuted requirements.

The build EXIT trap removed only the owned `store` and `pkg-cache`. Inspected
the exact host Nix shell temporary directory: UID-owned mode 0700 and empty;
removed it with `rmdir /tmp/nix-shell.HHWnwD`, then checked absence. Host `/proc`
scan found no process with the exact owned build script, runner or binary argv.
`cleanup.json` records zero VM invocations, no owned processes, absent binary,
store/package cache/runtime/result/console/ABI files and removed shell temp.
No QEMU process group or guest disk was created; no host service/PAM operation
or human desktop interaction occurred. Retained inactive scratch scripts,
unchanged fixture copies and text logs/reviews are evidence only.

Build log SHA-256:
`c35261d768fc6204ffb157e9c54918535dca10541ed53e5ec6175720d96349e4`.
Passing fixture hashes, independently comparable with `git show HEAD:<path>`:

| Fixture | SHA-256 |
| --- | --- |
| `interop/daemon-login-vm.nix` | `7c4c8fe23d822ea3fcdba1123af9c6a8b888b3ca2a8b266c2ece9f3a6254e73f` |
| `interop/daemon-login-vm.py` | `cb3c105f4d1b7db333a0fa7b37259d48f630a5ec9e2c66d089eeded300b56c9e` |
| `interop/daemon-service-vm.py` | `3a0b0c1b64a82cf2e3c833205f105305da85ed47f9f106bc7d55fc26952e73d7` |

Final checks: unchanged tracked fixtures and all draft copies; `git diff --check`;
empty staged diff. No tests/check/lint/hygiene or original preview rerun was
needed for these documentation-only changes. t41 can inspect the retained
commands, shell review, failure log and cleanup record without rerunning the
failed build. No installed-entry, supported-distribution/release, reboot,
lingering or broader parity gate closes.

## Coordinator build prerequisite — passed, no VM launch

Verified the original log digest (`c35261d7…`), cleanup record and unchanged tracked fixture diff. A fresh mode-0700 scratch copy of the same build script added `--setenv TMPDIR /tmp` after `--tmpfs /tmp`. Clang's version check then passed, but Blood rejected the validation attempt's `BLOOD_PKG_CACHE` inside the checkout. This was a concrete cache-path guard, not a daemon or compiler regression. The build returned 2; the owned compiler store/cache were absent after the trap. Kept the sanitized diagnostic class, not a runtime result.

Then used a fresh `mktemp -d /tmp/ns-cli-login-build.XXXXXX` for `OUT`, retaining the corrected private `TMPDIR`. The only other launcher change was ordering `--tmpfs /tmp --bind "$OUT" "$OUT" --setenv TMPDIR /tmp` so the owned external scratch stays visible inside the private namespace. The same pinned offline Nix-shell invocation and copied package cache, `BLOOD_CPU=generic`, `BLOOD_OFFLINE=1`, `BLOOD_DAEMON=0`, and private Blood `--db` build command ran unchanged. Compiler-side network/PID namespace isolation stayed enabled; this is not host Nix evaluator network isolation.

The generic optimized CLI built with exit 0 and captured launcher stdout/stderr empty. `file` and `readelf -h -l -d -n` produced Linux x86-64 ELF64 with the baseline ISA note and Nix glibc 2.44-25 interpreter. Exact CLI SHA-256: `4b7b39b5693d8bc34917386103ad8256cebe3f75e0ad49b291e3b509e8bf4215`, matching the already verified generic build at `8b26b8a`. The successful script, ABI and inactive binary are retained at `.cache/daemon-cli-login-private-tmp-4907df4/{success-build.sh,success-abi.txt,nanosync}` for the next offline VM-closure check. The build store, copied cache and external scratch were removed and checked absent. The runtime fixture copies/production source remain unchanged. No VM derivation, launch, service generation, login or cleanup result is claimed here.
