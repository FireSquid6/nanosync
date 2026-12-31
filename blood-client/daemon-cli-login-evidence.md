# Normal CLI two-login evidence

The [bounded normal CLI follow-up at clean `0388209`](#bounded-normal-cli-follow-up-at-clean-0388209) passed one guest invocation. The earlier build attempts below are historical; their zero-VM statements apply only to those attempts.

## Installed-entry attempt at clean `4907df4` — build blocked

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

## Bounded normal CLI follow-up at clean `0388209`

**The implementing guest invocation passed**, starting with a clean tracked tree at
`0388209ecb2cb6033bfa7e9800da93738764182e`, identical to the locally recorded
`origin/blood-rewrite` (no fetch/remote-freshness claim). Reused exactly
`.cache/daemon-cli-login-private-tmp-4907df4/nanosync`, SHA-256
`4b7b39b5693d8bc34917386103ad8256cebe3f75e0ad49b291e3b509e8bf4215`;
**no rebuild or ABI modification**. t41 independently reran the byte-identical integrated closure in a fresh owned directory. The same runner used a 540-second inner guard under the 600-second Herdr guard. Both logout barriers, enable-only marker, exact live CLI argv, second-login autostart, real status RPC, graceful output and pass marker were confirmed. Launcher PID 2232787 exited 0, no guard fired, the owned process group was empty, and both launcher and runtime were absent. Temporary runner and console were removed; no preview-mode rerun.

### Scope and offline preflight

Only `interop/daemon-login-vm.{nix,py}` and the reused service helper changed.
The Nix argument `normalCli ? false` opts into normal human CLI mode; omitting
it retains preview invocation/readiness. `ready()` keeps its default `ready`
announcement and existing RPC/private-mode/ownership assertions. No production
runtime, default, dependency, lockfile, package pin, host account/service/PAM,
mobile or installed release changes. No agents launched, goals, staging,
commit or push. Existing failed drafts were not used.

Drafted in mode-0700 ignored `.cache/daemon-cli-login-0388209/draft/`, copying
only passing tracked fixtures. The draft Nix uses an absolute checkout flake
path solely to resolve the same existing pinned nixpkgs input from scratch;
the integrated file retains its original relative flake lookup. No shared pin
was changed to a local checkout.

Before building, dry-ran both the new normal CLI path and the prior unmodified
preview base with their respective exact binaries, offline/no lock writes.
New path: **11 local configuration/copy/closure derivations, 176 cached boundary
derivations, zero missing boundary outputs, no fetch list**. Prior base: zero
pending derivations, already cached. Inspected builders, complete build commands,
source existence, no output hashes/URLs/fetchers, cached boundary outputs and
proposed launcher. Only configuration text/symlinks, binary copy and closure
metadata were admitted; no package compilation or uncertified fetcher.

One prelaunch refinement made the entire guest prefix mode 0700 and consumed
normal stop output from the existing journal stream rather than a potentially
racing journal snapshot. Repeated the new-path dry-run: **10 local configuration
and closure derivations, 172 cached boundaries, zero missing outputs/fetches**;
reviewed the same builder classes and updated Python source before rebuilding.
Neither preflight closure was booted. This is offline/cached-boundary review,
not kernel network isolation of the host evaluator/builders.

The inspected launcher retains `-nic none`, no virtiofs daemon/export, host
store/share/certificate mounts or persistent disk. Its copied EROFS store image
is read-only in the guest; root/home/state are disposable tmpfs. Normal NixOS
agetty autologin uses the real `login` PAM/logind stack for guest-only verifier.
No user-manager/daemon start, fake session/bus or linger is introduced. The
root controller starts only the test getty twice and powers off. KVM permission
was denied; normal `kvm:tcg` fallback ran TCG, without permissions changes.

### Observed guest sequence

1. Initially manager inactive, PID 0, no runtime directory or linger. First tty
   PAM/logind session **1**, login leader **693**, manager **744**, UID 1000,
   Service=login, TTY=ttyS0, Type=tty, Class=user, Remote=no, Active=yes;
   leader ancestry and systemd-user UID/argv/cgroup checked.
2. Copied exact CLI into `/home/verifier/private %$/bin/nanosync`, under a new
   private prefix, executable mode 0700. Ran ordinary human CLI
   `nanosync client daemon --client-dir ... --make-systemd` through that copy.
   Generated UID-1000 mode-0600 unit, no client state or enable link. Asserted
   its sole ExecStart line exactly (including CLI tokens and systemd escaping):

   ```text
   ExecStart="/home/verifier/private %%$/bin/nanosync" client daemon "--client-dir" "/home/verifier/client %%$$\"\\'"
   ```

   Reload: disabled/inactive. Normal `enable` only: enabled, inactive, MainPID=0,
   no owner/socket/client. The printed `enable --now` advice was never executed.
   Created only the empty private client root, then returned from the login.
3. Natural first logout barrier: getty/session/user-manager/runtime-dir units
   inactive, manager PID 0, leader/manager processes absent, no sessions for
   UID 1000, `/run/user/1000` (and bus) absent, no linger or daemon IPC. Only
   then was the second test getty started. Journal-driven state checks, no
   sleeps, direct manager stop/start or elapsed-time assertion.
4. Second genuine tty login: session **3**, leader **839**, manager **844**;
   distinct session/manager and prior processes absent, same generated unit
   inode **232**, enabled. Automatically started daemon **855** without any
   explicit daemon start/restart/`--now`. Exact proc argv:
   executable `/home/verifier/private %$/bin/nanosync`, `client`, `daemon`,
   `--client-dir`, client path containing space, percent, dollar, double quote,
   backslash and apostrophe. Exact proc exe/UID/cgroup checked. Human journal
   announcement exactly `Client daemon listening at <client>/daemon/control.sock`,
   **not preview `ready`**; journal PID = MainPID = owner PID **855**,
   owner **855:10453**, invocation **8f8d5cf3c73a4390804c1266827b84c4**,
   NRestarts=0. Existing helper checks private modes and real socket HTTP status
   RPC: 200, exactly `{"ok":true,"result":{"points":[]}}`.
5. Graceful explicit user stop: inactive, ExecMainStatus=0, Result=success,
   process/owner/socket absent. Same PID's journal stream then yields exactly
   `Client daemon`, `Stopped: true`. Disable reports disabled; removed generated
   unit, reload PID 0, removed client/copy/private prefix. Second natural logout
   barrier proves session/leader/manager/runtime/bus/IPC absent and no linger.
   Then `DAEMON_LOGIN_VM_PASS`, followed by `reboot: Power down` (not a reboot).

### Exact commands and integration

From repository root, `umask 077`; the retained `check-dry-run.py` is the prior
closure checker minimally extended for named normal/prior logs and zero-pending
cached plans. Full derivation JSON/reviews and both prelaunch logs are retained.

```sh
mkdir -m700 .cache/daemon-cli-login-0388209
mkdir -m700 .cache/daemon-cli-login-0388209/draft
cp blood-client/interop/daemon-{login-vm.nix,login-vm.py,service-vm.py} \
  .cache/daemon-cli-login-0388209/draft/
cp .cache/daemon-login-two-vm/run.py .cache/daemon-cli-login-0388209/
cp .cache/daemon-reboot-scratch-vm/check-dry-run.py .cache/daemon-cli-login-0388209/
file .cache/daemon-cli-login-private-tmp-4907df4/nanosync
readelf -h -l -d -n .cache/daemon-cli-login-private-tmp-4907df4/nanosync \
  > .cache/daemon-cli-login-0388209/abi.txt
mkdir .cache/daemon-cli-login-0388209/{normal,prior}
/nix/var/nix/profiles/default/bin/nix build --dry-run --offline \
  --no-write-lock-file --impure \
  --file .cache/daemon-cli-login-0388209/draft/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-cli-login-private-tmp-4907df4/nanosync" \
  --arg normalCli true > .cache/daemon-cli-login-0388209/normal/nix-dry-run.log 2>&1
python3 .cache/daemon-cli-login-0388209/check-dry-run.py normal
/nix/var/nix/profiles/default/bin/nix build --dry-run --offline \
  --no-write-lock-file --impure --file blood-client/interop/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-login-two-vm/daemon-preview" \
  > .cache/daemon-cli-login-0388209/prior/nix-dry-run.log 2>&1
python3 .cache/daemon-cli-login-0388209/check-dry-run.py prior
```

Draft build command (repeated after prelaunch refinement with log
`nix-build-final.log`):

```sh
hc exec --timeout 600 --cwd "$PWD" bash -ec '
/nix/var/nix/profiles/default/bin/nix build --offline --no-write-lock-file --impure \
  --file .cache/daemon-cli-login-0388209/draft/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-cli-login-private-tmp-4907df4/nanosync" \
  --arg normalCli true --out-link .cache/daemon-cli-login-0388209/result \
  > .cache/daemon-cli-login-0388209/nix-build.log 2>&1'
```

Logs: `nix-build.log`, then `nix-build-final.log` after the reviewed prelaunch
refinement; initial/final dry-run logs retained under `normal/`. Before launch,
checked guest guards refuse both phases on the host before any command and
verified closure's copied binary digest matches the supplied CLI.

```sh
hc exec --timeout 600 --cwd "$PWD" python3 .cache/daemon-cli-login-0388209/run.py
```

Runner byte-identical to the prior owned runner: fresh process group, stdin
DEVNULL, mode-0700 runtime, exact minimal environment PATH=/usr/bin:/bin,
HOME=<evidence root>, TMPDIR=<root>/runtime, USE_TMPDIR=1,
QEMU_OPTS=-monitor none. Inner 600-second wait plus Herdr 600-second outer
transport guard; neither fired. Its finally kills/reaps only its owned group,
checks `/proc` group membership, removes runtime and records cleanup.

**Only after that pass**, integrated exact guest Python/helper bytes and Nix
option into tracked fixtures. Built integrated source without another launch:

```sh
hc exec --timeout 600 --cwd "$PWD" bash -ec '
/nix/var/nix/profiles/default/bin/nix build --offline --no-write-lock-file --impure \
  --file blood-client/interop/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-cli-login-private-tmp-4907df4/nanosync" \
  --arg normalCli true --out-link .cache/daemon-cli-login-0388209/integrated-result \
  > .cache/daemon-cli-login-0388209/nix-build-integrated.log 2>&1
test "$(readlink -f .cache/daemon-cli-login-0388209/result)" = \
     "$(readlink -f .cache/daemon-cli-login-0388209/integrated-result)"'
python3 .cache/daemon-cli-login-0388209/verify.py \
  > .cache/daemon-cli-login-0388209/verification.json
git diff --check
```

Executed and integrated closure are identical:
`/nix/store/bxq96qwlmyhq5mcbnyn8kysby2sp9fh2-nixos-vm`.
Selfcheck passes AST/import safety, host guard refusal, exact source equality,
ordered guest markers, one enable, exactly two starts (both getty), no executed
`--now`, binary hash, closure identity and current process/runtime absence.

### ABI, cleanup and limits

Exact ELF/readelf output retained in `abi.txt`: Linux x86-64 ELF64 little-endian
PIE, System V ABI 0, x86-64-baseline ISA note, GNU/Linux ABI 3.10.0;
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
NEEDED: libm.so.6, libllhttp.so.9.4, libpthread.so.0, libcrypto.so.3,
libsqlite3.so, libcurl.so.4, libunistring.so.5, libc.so.6.
Exact RUNPATH retained unchanged, including checkout
`/home/firesquid/worktrees/nanosync/parity-cli/outputs/out/lib`
(not shared into guest); Nix dependencies
remain the cached llhttp 9.4.3, SQLite 3.53.3, curl 8.22.0, OpenSSL 3.5.8,
libunistring 1.4.2, glibc 2.44-25/GCC 16.2.0 paths. Generic optimized build
provenance is the prerequisite above, not a rebuild. Same pinned NixOS
26.11pre-git, Linux 6.18.54, systemd 261.3, Python 3.14.7, QEMU 11.1.1.

Launcher/QEMU PID **2231222**, exit **0**, no guard timeout,
remaining_process_group=[], runtime_absent=true, launcher_absent=true.
Rechecked current `/proc` and runtime absence. Guest tmpfs/account state vanishes
with reaped QEMU; both guest logout and IPC barriers passed before poweroff.
`sha256.txt` records console, inspected launcher, ABI, runner and integrated
fixture digests:

| Artifact | SHA-256 |
| --- | --- |
| console.log | `a0d07b2feeb13ffa8c854e111ede4dbb7fa5bd3de7e33ec0e96af686ac7c06be` |
| launcher.sh | `eba401efb51910758119fb53aa6a9660f9bf8150e635e0099fc7de60759fa67e` |
| abi.txt | `ef8e3309e8220fbcf40ca3cad49c6f544e2a3799637829286af7e3893e97d4fa` |
| run.py | `99d822a035748de2abbf9bab13a8223318b17753f5971cd4b42e3e08218bcf1d` |
| daemon-login-vm.nix | `798d36b2374a795727e2f606c175b4b6b4fd6702c29f5799c85d29d3f6fe89b7` |
| daemon-login-vm.py | `b16cd98e6dbd1e7e98768b60958b3148d00d129713d869ca0eb2e7432f593663` |
| daemon-service-vm.py | `12709a38f513ebca521525658bd04f156c0951ffe7675f42d258d46f240a6aa7` |

Retained scripts/binary/closure links are inert evidence,
not installed services or profiles.

Offline hygiene command (exit 0):

```sh
/nix/var/nix/profiles/default/bin/nix develop --offline --no-write-lock-file \
  path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene \
  blood-client/interop/daemon-login-vm.py blood-client/interop/daemon-service-vm.py \
  --json > .cache/daemon-cli-login-0388209/codehygiene.json \
  2> .cache/daemon-cli-login-0388209/codehygiene.stderr
```

Four layout/density/duplicate-assertion findings in login Python, none in helper;
kept exact passed bytes rather than post-pass refactoring. Preview tool reports
0.8.0 available (installed 0.5.0); no installation/update. No full Blood matrix,
original preview guest rerun, supported installed-release/distro certification,
minimum ABI portability, reboot, linger, desktop/mobile or broader parity claim.
Broad checklist gate remains open.
