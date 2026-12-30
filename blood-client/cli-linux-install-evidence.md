# Linux x86-64 Blood CLI: installed artifact evidence

## t41 current result — guest-owned artifact inputs at 6271f2e

**Complete unchanged installer fixture passed in a fresh networkless guest.**
This supersedes the partial-run verdict immediately below, not its observations
or retained evidence. Same bounded slice and baseline
`6271f2ead61cdc31f32e52bad4dd8daa2b174d0b`; parent independently verifies.
No portable/release/GC/cross-source-version claim or milestone/checklist closure.

### Guest-only correction, unchanged guards

Follow-up instruction from `mac-mini/t41`: immutable VM payload paths should not
change the fixture's ordinary-owned-file symlink case into a Nix-target case.
Reading `cli-install.py:181-191` confirmed it separately checks unknown and
Nix-looking PATH refusals, then symlinks the destination to its `second` argument
and expects `Refusing symlink`. Neither this fixture nor the installer changed.

In `cli-installed-vm.py` only, added a private `TemporaryDirectory` (0700 by Python's
`mkdtemp`) outside `/nix/store`, copied `first` and `second` with `shutil.copyfile`,
asserted each SHA-256 equals the immutable input, then passed these owned ordinary
files to unchanged `fixture.exercise`. Its symlink target remains the real,
byte-identical optimized ELF, not a mock or patched artifact. Input hashes/paths
are logged; context cleanup and absence are asserted. Original copied-prefix smoke,
loader checks, guest isolation and prior pinned guest diffutils addition remain.
No relocation of libraries, installer guard bypass, changed expectation, host
setting, dependency pin, credentials, runtime/default or installer change.

### Complete observed results

Fresh result: `/nix/store/1640zd6h51nzd6wd62vim3x0w1kqdsbf-nixos-vm`.
Same immutable payload and captured **21-path application closure**, all contained
in **447 guest store paths** along with the **29-path tool closure**. Same pinned
Linux 6.18.54 / QEMU 11.1.1 TCG and no-host-store/networkless isolation assertions
as the partial run. Dry-run and build were offline: nine generated VM/config
outputs, no missing tools fetched or built, no host install/update/network use.

| Complete check | Observed/asserted result |
| --- | --- |
| Copied-prefix runtime | Seven exact CLI checks: unsupported `--version` exit 2, exact root/client help and four noninteractive human/JSON errors; no fallback PATH/source checkout |
| Linked closure | `ldd` and interpreter `--list` exit 0, identical resolved dependency sets, no missing libraries; all inside captured closure |
| First install / owned rerun / distinct-build update | Synthetic v0.0.1 dev bytes, same-tag rerun, then v0.0.2 optimized bytes; exact receipts 0600 and destination 0755 after each success |
| Runtime after each success, including final adoption | **24** exact help/error exit/stdout/stderr checks; no enrollment/network/live work |
| Downgrade / invalid checksum | Exact refusals, installed bytes and receipt unchanged |
| Tampered destination / malformed receipt / receipt with missing destination | Exact refusals even with supplied adoption/no-verify flags; protected bytes/absence preserved |
| Unknown PATH / Nix-looking PATH | Both dedicated expectations and preservation assertions passed unchanged |
| Destination symlink | Exact `Refusing symlink path: .../home/.local/bin/nanosync`; destination remains a symlink and ordinary optimized target bytes unchanged |
| Receipt-less manual file | Default refusal; explicit adoption succeeds with unknown-previous-version warning; exact optimized bytes and receipt; final six runtime checks passed |
| Offline retrieval allowlist/counts | Unchanged curl shim only; first ELF requested twice, second three times; final assertions passed |
| Installer hygiene/state | No residual lock/stage paths after every call, no client config or `.nanosync` state |

**13 installer invocations: four successes, nine expected refusals.**
**46 subprocess records:** seven copied CLI, two loader inspections, twenty-four
installed CLI, thirteen installer. **52 decoded JSON records** total. Full success
markers were emitted, not inferred from shutdown:

```text
PASS: first install, owned rerun, distinct-build update, 24 installed help/error checks; downgrade/checksum/tamper/receipt/PATH/Nix-path/symlink/manual-adoption guards
CLEANED: /tmp/ns-cli-install with spaces-5ty7ig2q
CLEANED INPUTS: /tmp/ns-cli-inputs-ricniavn
T41 PASS: copied-prefix version/help/errors/noninteractive and linked closure; unchanged offline installer fixture; owned guest files removed
```

### Exact inputs, hashes, commands and cleanup

New private evidence: **`/tmp/ns-parity-cli-t41-staged.g7PfMn`**. Prior partial
artifacts `/tmp/ns-parity-cli-t41-diffutils.Dp9Cx1` and original artifacts
`/tmp/ns-parity-cli-t41-vm.u1yqPa` were not overwritten. Reused byte-identical
ELFs and manifests validated below: dev SHA-256
`811561ab15eb7deea38bd26c220ec2ae4bdbd0b9c00eedea17fb37159a9461d4`
(11467760 bytes), optimized
`4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa`
(5376352 bytes). Guest staging records confirm both hashes. ABI remains the
retained Blood 0.0.23 build's ELF64 LSB x86-64 PIE/System V, GNU/Linux 3.10.0
note, x86-64-baseline property, dev unstripped / optimized stripped. Interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No new compiler run, CPU/glibc certification or source-version upgrade.

| Current evidence | SHA-256 |
| --- | --- |
| guest Python fixture | `338194724f4374221b9c747489348449ac8ff7d4daa58d1da2ea8adc2f45be40` |
| unchanged installer fixture | `45dc9919cb176920e573d2e0a0deba530604b1726e09b91860b76ec80aca88da` |
| unchanged installer | `ac49b2681e4bc4e22156852b9f795c907f59c601a8bdc57e7207fd038f3bbd64` |
| launcher.sh | `669e9fc693bdeb73247e4e2a2c85706caa2394d709d5357f185c492c5d706750` |
| guest-store-paths.txt | `7ad70f20df6e96ad4b0571baff7ce1da33465a083f7aa4014d55a493e52a652d` |
| console.log | `5ed8fbab7706558177b575cb2b11c40eb069587e19618bc52a688f14b1260a21` |

`closure.json`, `runtime-paths.json`, controller and unchanged input hashes are
identical to the partial-run table. `current-hashes.txt` records current paths;
copied `input-hashes.txt` deliberately retains prior-run paths as provenance.
Retained exact fixture snapshots, both ABI logs/ELFs, tool preflight, dry-run/build
logs, controller/launcher, console, `guest-records.json`, `summary.json`, cleanup,
host-refusal and hygiene outputs allow independent review.

Exact build/run commands after the guest-only correction, from checkout root:

```sh
export PATH=/nix/var/nix/profiles/default/bin:$PATH
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-staged.XXXXXX)
# Actual OUT: /tmp/ns-parity-cli-t41-staged.g7PfMn
OLD=/tmp/ns-parity-cli-t41-diffutils.Dp9Cx1
cp "$OLD"/{nanosync-dev,nanosync-release,closure.json,runtime-paths.json,abi-dev.log,abi-release.log,run-vm.py,tool-paths.json,tool-preflight.json,input-hashes.txt} "$OUT/"
timeout 180 nix build --offline --impure --dry-run --file blood-client/interop/cli-installed-vm.nix --argstr first "$OUT/nanosync-dev" --argstr second "$OUT/nanosync-release" --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result" > "$OUT/vm-dry-run.log" 2>&1
timeout 180 nix build --offline --impure --file blood-client/interop/cli-installed-vm.nix --argstr first "$OUT/nanosync-dev" --argstr second "$OUT/nanosync-release" --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result" > "$OUT/vm-build.log" 2>&1
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
# Exit 0, with T41 PASS and both guest cleanup markers.
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-installed-vm.py --json > "$OUT/codehygiene.json" 2> "$OUT/codehygiene.stderr"
python3 blood-client/interop/cli-installed-vm.py /absent /absent > "$OUT/host-refusal.log" 2>&1
# Expected exit 1 at missing guest sentinel; no guest work on host.
git diff --check
git diff --cached --exit-code
git diff --exit-code HEAD -- build .github packages blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock blood-client/interop/cli-install.py
```

Syntax (`ast.parse`), host refusal, diff/unchanged-scope checks passed. Offline
codehygiene 0.5.0: no squiggles; advertised 0.8.0, no update installed. The staging
loop is exercised by the full VM run with per-copy digest assertions and final
removal assertion; no additional test dependency or generalized launcher added.

Guest installer tree `/tmp/ns-cli-install with spaces-5ty7ig2q` and staged inputs
`/tmp/ns-cli-inputs-ricniavn` removed with absence assertions; copied CLI, prefix
and outside-source work directory removed before `T41 PASS`. Controller exit 0;
QEMU PID **1400742** reaped, exit 0, no timeout; process absent, owned
`runtime-pfx73n2l` removed and absence rechecked. No surviving owned QEMU/fixture
process or runtime directory, no persistent disk/image. Only inactive evidence
and local result link remain, not a supported installed package or GC policy.
No agents, goals, staging, commit or push. Scope remains the guest Nix/Python
fixture and this evidence. After parent collection, remove only this run's owned
artifact directory:

```sh
rm -rf -- /tmp/ns-parity-cli-t41-staged.g7PfMn
```

Unverified: portable/supported release, GC retention, actual cross-source-version
migration/rollback, other targets, PTY/full CLI/live workflows and broader
milestone/default changes. The two build tags are synthetic transport tags for
dev/optimized artifacts of the same source, not released source versions.

## t41 follow-up — cached guest diffutils at 6271f2e

**`cmp` prerequisite repaired; complete unchanged installer harness still blocked.**
Stopped at its symlink diagnostic assertion, without bypassing either installer
provenance guard. No `T41 PASS`, complete installer pass, or checklist closure.
Parent independently verifies and integrates.

Started with a clean worktree at
`6271f2ead61cdc31f32e52bad4dd8daa2b174d0b`, also the locally recorded
`origin/blood-rewrite`. No fetch/update was performed in this offline follow-up;
`origin/HEAD` is a different branch, not the CLI baseline. No agents, goals,
staging, commit or push. Only the guest service PATH in
`interop/cli-installed-vm.nix` and this evidence changed. Guest Python,
`interop/cli-install.py`, installer, runtime, pins, host settings and credentials
are unchanged. No durable host launcher added: the existing retained controller
was sufficient for this bounded run.

### Offline preflight and exact change

Nix was absent from the initial shell PATH, but the existing
`/nix/var/nix/profiles/default/bin/nix` was available; used it without installing
anything. Pinned Nixpkgs remains
`c59305bab2065cfecc4944690d9eedbb56f3a9fa`. Evaluated these existing outputs offline:

```text
bash:      /nix/store/1mv3qz005gkbalxfghk4y3s8ayv4d2dl-bash-interactive-5.3p15
coreutils: /nix/store/2gfxiwls9hbgwdwcy43mprchwsq36mg6-coreutils-9.11
diffutils: /nix/store/1jhkxfbnx35m08gv5fyamp6ai5qhbjdh-diffutils-3.12
python:    /nix/store/lb41b0anx1f98y9y5s9mdv97gjgsq740-python3-3.14.7
```

Asserted all existing fixture tools (`bash uname sha256sum mkdir mktemp chmod mv
rm cmp readlink`) and Python exist at those pinned paths. Queried their requisites
with `nix-store --query --requisites`; **all 29 paths already present**. The final
guest's `real_tools` record confirms actual resolution, including pinned `cmp`.
Only change: `path = [ pkgs.coreutils pkgs.bash pkgs.diffutils ];` in the disposable
guest service, not host/runtime PATH. Offline VM dry-run needed **nine generated
service/configuration/closure/launcher derivations**, no missing tool build or
fetch; actual offline build succeeded. No host install, Nix update, missing-tool
build, privilege change or network operation.

### Fresh guest observations and exact remaining blocker

Fresh owned runtime/image; same Linux 6.18.54 / QEMU 11.1.1 TCG setup described
below. Asserted loopback-only interfaces, no host home, no 9p/virtiofs, read-only
store image; launcher has `-nic none`, no host-store mount, shares, persistent disk,
SSH or Nix daemon. **447 enumerated guest store paths** contain all 21 application
closure paths and all 29 preflight tool paths. Diffutils was already in the
captured guest OS closure; this change exposes it only to the test service.

| Check reached | Result |
| --- | --- |
| Copied optimized ELF, outside-source CWD, prefix-only runtime PATH | Exact SHA-256; unsupported `--version` exit 2 (not a version success); exact root/client help and four human/JSON noninteractive error checks passed |
| Pinned `ldd` and interpreter `--list` | Both exit 0, no missing library, identical resolved dependency sets within captured closure; absent checkout RUNPATH not needed for these commands |
| First install, synthetic v0.0.1 | Exact dev bytes, 0755 binary, exact destination/tag/SHA receipt 0600; six runtime checks passed |
| Owned same-tag rerun | Exact bytes/receipt retained; six runtime checks passed |
| Distinct-build update, synthetic v0.0.2 | Exact optimized bytes and new receipt; six runtime checks passed |
| Downgrade / checksum negative | Exact expected refusals; binary and receipt preserved |
| Modified destination / malformed receipt / missing destination | Exact expected refusals, protected bytes or absence preserved |
| Unknown PATH / Nix-looking PATH | Exact expected refusals, destination/receipt/alternate executable preserved |
| Destination symlink | Installer exit 1, **different valid provenance refusal than fixture expects**; assertion stopped the run |
| Receipt-less manual refusal / explicit adoption / final retrieval counts / final six runtime checks | **Not reached** |

The unchanged fixture passes `payload/second` as its second input. Inside this VM
that is `/nix/store/zam0d9wm9d173azkv1rnawwac3sn8scm-nanosync-cli-installed-verification/second`.
At `cli-install.py:190` it symlinks the destination to that real optimized ELF,
then expects `Refusing symlink`. Actual installer command:

```text
/nix/store/1mv3qz005gkbalxfghk4y3s8ayv4d2dl-bash-interactive-5.3p15/bin/bash /nix/store/zam0d9wm9d173azkv1rnawwac3sn8scm-nanosync-cli-installed-verification/build/install.sh --adopt-existing
exit 1; stdout empty
stderr: nanosync installer: Package-managed nanosync detected. Update it using Nix or Homebrew.
```

`build/install.sh:118-121` classifies a `readlink` target under `/nix/*` before
`safe_path "$destination"` at line 136 can report `Refusing symlink`. Failure is
`cli-install.py:132`, `assert contains.encode() in result.stdout + result.stderr`.
This is an exact harness/input-provenance mismatch, not missing `cmp`, an accepted
symlink, or an installer success. Stopped affected work; no retry, relocation of
inputs, weakened expected diagnostic, or guard change. The symlink/target
preservation assertion after that call was **not reached**.

Totals: **38 recorded subprocess invocations**: seven copied CLI checks, two
loader inspections, eighteen installed CLI checks and eleven installer calls
(three successes, seven expected refusals, one refusal with unexpected diagnostic).
Not the historical complete 13-installer/24-runtime-check pass.

### Artifact identity, ABI and retained evidence

Private evidence: **`/tmp/ns-parity-cli-t41-diffutils.Dp9Cx1`**. Copied retained
inputs from `/tmp/ns-parity-cli-t41-vm.u1yqPa`, not rebuilt: both hashes match the
previous slice; `4012474..6271f2e` changes only the prior VM fixture/evidence, no
runtime/build input changes. Full ABI logs are copies of the prior inspection and
retain the original artifact path in their headers. Blood 0.0.23 provenance is the
prior build's, not a new compiler run. ELF64 little-endian x86-64 PIE/System V,
GNU/Linux ABI note 3.10.0, GNU property x86-64-baseline; dev unstripped, optimized
stripped. Both retain interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`
and Nix-backed RUNPATH/NEEDED dependencies detailed below. No CPU/glibc support
certification, portable/release/GC or cross-source-version claim.

| Input / evidence | Bytes where relevant | SHA-256 |
| --- | ---: | --- |
| dev ELF | 11467760 | `811561ab15eb7deea38bd26c220ec2ae4bdbd0b9c00eedea17fb37159a9461d4` |
| optimized ELF | 5376352 | `4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa` |
| unchanged installer | — | `ac49b2681e4bc4e22156852b9f795c907f59c601a8bdc57e7207fd038f3bbd64` |
| unchanged installer fixture | — | `45dc9919cb176920e573d2e0a0deba530604b1726e09b91860b76ec80aca88da` |
| help oracle | — | `32dd6bccae4c9c735e1bc80d097670e64de4f3dd9d905e1eef102ae8e897a403` |
| closure.json | — | `f678889e27c4ba38163532820461ab5129344902f153f0820888612c2a359eb4` |
| runtime-paths.json | — | `5e4cd7b575643b79bc2e021404d30757caf69d35cebc5150b812d8807fe3fc8c` |
| unchanged run-vm.py controller | — | `10be6e3dbec98f7092f35284d64effc31c9991d03c4aa75f5a8d4fa93414be80` |
| launcher.sh | — | `41f9129b1e4857759498ec78d3267f524ba22a7e06a9431e412be196bde58144` |
| guest-store-paths.txt | — | `83962af0ca73ae96841805cac37d2557de7a345703c7b79820cb8f56d7b2ae84` |
| console.log | — | `a7b97bae8df116cceec58e026fc7edbb4aeb93c6b78378a7677c2721b16f0592` |

VM result: `/nix/store/4hryk9g7ya3mjw4kqjmssmzb9xdicyxv-nixos-vm`.
Retained `tool-{paths,preflight}.json`, `input-{hashes.txt,source-validation.log}`,
`vm-{dry-run,build}.log`, `controller.log`, `guest-records.json` (42 JSON records),
`summary.json`, exact launcher/controller, binaries/ABI/closure, `host-refusal.log`
and `cleanup.json` support parent verification.

### Exact commands and cleanup

From checkout root, after the offline cache preflight and the one-line guest PATH
change. All Nix commands used the existing profile, never a host installation:

```sh
export PATH=/nix/var/nix/profiles/default/bin:$PATH
nix eval --offline --impure --raw --expr 'let pkgs = (builtins.getFlake (toString ./blood-client)).inputs.nixpkgs.legacyPackages.x86_64-linux; in pkgs.diffutils.outPath'
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-diffutils.XXXXXX)
# Actual OUT: /tmp/ns-parity-cli-t41-diffutils.Dp9Cx1
nix eval --offline --impure --json --expr 'let p = (builtins.getFlake (toString ./blood-client)).inputs.nixpkgs.legacyPackages.x86_64-linux; in { coreutils = p.coreutils.outPath; bash = p.bash.outPath; diffutils = p.diffutils.outPath; python = p.python3.outPath; }' > "$OUT/tool-paths.json"
# Python preflight asserted each named bin/tool exists, then queried these four
# output roots with nix-store --query --requisites and asserted all 29 exist.
OLD=/tmp/ns-parity-cli-t41-vm.u1yqPa
cp "$OLD"/{nanosync-dev,nanosync-release,closure.json,runtime-paths.json,abi-dev.log,abi-release.log,run-vm.py} "$OUT/"
git diff --exit-code 4012474 HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock build/install.sh blood-client/interop/cli-install.py blood-client/interop/cli-help.json > "$OUT/input-source-validation.log"
sha256sum "$OUT"/nanosync-* build/install.sh blood-client/interop/cli-install.py blood-client/interop/cli-help.json "$OUT"/{closure.json,runtime-paths.json,run-vm.py} > "$OUT/input-hashes.txt"
timeout 180 nix build --offline --impure --dry-run --file blood-client/interop/cli-installed-vm.nix --argstr first "$OUT/nanosync-dev" --argstr second "$OUT/nanosync-release" --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result" > "$OUT/vm-dry-run.log" 2>&1
timeout 180 nix build --offline --impure --file blood-client/interop/cli-installed-vm.nix --argstr first "$OUT/nanosync-dev" --argstr second "$OUT/nanosync-release" --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result" > "$OUT/vm-build.log" 2>&1
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
# Exit 1, correctly: no T41 PASS marker. Do not count QEMU exit 0 as success.
python3 blood-client/interop/cli-installed-vm.py /absent /absent > "$OUT/host-refusal.log" 2>&1
# Exit 1 at absent guest sentinel, before any host-side guest work.
git diff --check
git diff --cached --exit-code
```

Controller owns a new process session, stdin `/dev/null`, private serial output,
`TMPDIR=<owned runtime> USE_TMPDIR=1 QEMU_OPTS='-monitor none'`; same retained
600-second safety cap and service 300-second cap, no elapsed-time correctness test.
`cleanup.json`: QEMU PID **1399009**, exit **0**, no timeout, process absent;
`runtime-4qjeb9us` removed and absence independently asserted. No surviving owned
QEMU/fixture process in final process inspection. Guest `TemporaryDirectory` and
copied-prefix `finally` unwound without secondary exception, but their final
success-only cleanup assertions/markers were **not reached**; all guest filesystem
state was subsequently destroyed with its ephemeral image/runtime. Installer
lock/stage absence assertions passed after each completed prior invocation; no
claim about the unexecuted symlink postconditions. Retained inactive evidence and
result link only; no persistent guest disk. The small discovery pointer
`/tmp/ns-parity-cli-t41-followup-path` was removed after use.

Both Python fixtures parse with `ast.parse`; host-execution refusal and
`git diff --check` pass. No Python logic changed; no new hygiene/full CLI/Blood
suite claim. Installer/runtime/pins/guest Python remain unchanged; index empty.
After parent collection, remove only the owned follow-up evidence directory:

```sh
rm -rf -- /tmp/ns-parity-cli-t41-diffutils.Dp9Cx1
```

**Still open:** complete unchanged guest installer harness (symlink expectation),
manual-adoption tail, portable/supported release, GC retention, cross-version
migration, other targets/full CLI/live workflows. Historical complete host fixture
results below are not a substitute for this blocked guest run.

## t41 — networkless copied-prefix smoke at 4012474

**Copied-prefix smoke and loader/closure checks succeeded; optional installer
rerun blocked. No complete harness/installer pass and no checklist gate closed.**
This supersedes neither the historical installer results below nor their limits.

Started clean in `/home/firesquid/worktrees/nanosync/parity-cli` on minibox-one.
`git fetch origin blood-rewrite` followed by `git merge --ff-only
origin/blood-rewrite` reported **Already up to date**. HEAD, FETCH_HEAD and
`origin/blood-rewrite` were `4012474b600d1057fe6c164da21a5d4ad18663ae`.
There is no `origin/parity-cli` ref. No agents, goals, staging, commits or pushes.
Only this evidence and the CLI-only `interop/cli-installed-vm.{nix,py}` are changed;
no runtime, installer, dependency pin, release asset or default changes.
Parent verifies and integrates.

### Isolation, scope and observations

Reused only pinned VM tooling patterns from `desktop/quick-setup-vm.nix`:
Nixpkgs GitHub revision `c59305bab2065cfecc4944690d9eedbb56f3a9fa`,
NixOS Linux **6.18.54**, QEMU **11.1.1**, TCG fallback (`-machine accel=kvm:tcg
-cpu max`). `/dev/kvm` is not accessible to this user; no access change attempted.
Offline dry-run needed only 17 generated payload/configuration/initrd/launcher
derivations, not new tool builds/downloads. Subsequent build succeeded offline.
No tool installation, privileged host action, authorization change, host service
operation, public runtime network, real secret, physical device or other milestone.
The requested Git fetch was the only public network operation.

The guest has **`-nic none`**, tmpfs root, no persistent disk, SSH or Nix daemon,
no host certificates and `sharedDirectories = {}` / `mountHostNixStore = false`.
The launcher makes an EROFS store image from **447 explicitly enumerated paths**
(`guest-store-paths.txt`), including guest OS/test tooling and the selected CLI
payload plus dependencies. This is a captured closure, **not a host-store mount**.
No checkout tree is included: the payload contains only two ELF files, closure
manifest, unchanged installer/fixture and checked-in help oracle. Guest UID 1000
asserted only loopback exists, no 9p/virtiofs mounts, absent `/home/firesquid`, and
read-only `/nix/store`; full mountinfo is retained in the serial JSON records.

The real optimized ELF was copied, without patching, to the guest-owned
`/home/verifier/installed prefix/bin/nanosync`, mode 0755. CWD was
`/home/verifier/outside source`; runtime PATH contained **only that prefix**.
HOME/XDG were disposable; stdin `/dev/null`; absent legacy executable; no Bun,
shell, Python or HTTP client available through the application's PATH. Test
Python/installer tools remain separate guest closure inputs, not CLI fallback.

| Actual guest invocation/check | Observation |
| --- | --- |
| `nanosync --version` | **Unsupported**: exit 2, human stdout `Error [INVALID_INPUT]: error: unknown option '--version'` plus help hint, empty stderr. This is observed rejection, **not a successful version command**. |
| `nanosync --help` | Exit 0, exact baseline root help, empty stderr. |
| `nanosync client --help --json` | Exit 0, exact baseline client help (still text), empty stderr. |
| `nanosync --t41-invalid --non-interactive [--json]` | Exit 2, exact `INVALID_INPUT`; human stdout/help hint, JSON stderr with empty stdout. |
| `nanosync client connections add --non-interactive [--json]` | Exit 2, exact `INPUT_REQUIRED` for missing URL; human stdout or JSON stderr. No prompt/enrollment/network. |
| Pinned glibc `ldd` and actual ELF interpreter `--list` | Both exit 0, no missing libraries; identical **resolved** file sets after normalizing the loader's `lib`/`lib64` symlink aliases. Every reported path exists and resolves within the 21-path captured application closure. Kernel vDSO is not a store file. |
| Source dependence | ELF RUNPATH still contains the build checkout's `blood-client/outputs/out/lib`, but that path is absent in the guest. These commands and loader resolution succeeded without it; no RUNPATH cleanup or portable-packaging claim. |
| State/cleanup | No client config or `.nanosync` state before installer attempt. Guest `finally` removed the copied ELF/prefix/work directory before poweroff; host removed the entire ephemeral guest image/runtime tree. |

These are **7 real CLI invocations plus 2 dependency inspection invocations** in
the final guest, not a full CLI matrix, PTY/prompt test or live business workflow.

### Exact blocker and unsuccessful attempts

The dev build was also small/cached, so the harness attempted the **unchanged**
`interop/cli-install.py` inside the guest, using the selected unchanged
`build/install.sh`. It stopped in its tool preflight **before any installer
invocation** with:

```text
AssertionError: Missing required tool: cmp
```

The service's explicitly supplied tool PATH has pinned coreutils and Bash, not
`cmp` (a diffutils tool). This establishes absence on the fixture's guest PATH,
**not** absence from the entire host cache. Immediately stopped affected installer
work: no tool added, no PATH fix, no retry, no installer pass at this revision.
Call this **copied-prefix smoke**, not standalone installer verification. The
fixture's temporary tree was context-cleaned on failure. The overall guest fixture
exited with an assertion; it did **not** emit `T41 PASS`. Guest shutdown/QEMU exit
0 alone does not establish test success.

Earlier failures are retained, not counted as passes:

- Initial build ran from checkout root rather than `blood-client`; Blood rejected
  missing workspace/package. Corrected CWD, same offline shell; both builds passed.
- First guest reached the CLI/dependency checks but the harness compared literal
  `ldd`/loader paths, incorrectly treating `lib` and `lib64` loader aliases as
  different dependencies. Normalized resolved paths in the harness only. First
  guest powered off and its runtime tree was removed. Logs:
  `console-loader-alias-failure.log`, `cleanup-loader-alias-failure.json`.
- Local controller initially could not overwrite the read-only copied launcher
  evidence file. Renamed the owned prior evidence files, then launched; no guest
  ran for this controller error and no permission change was made.

### Artifacts, ABI and captured roots

All local evidence is retained for parent review in the private owned directory
**`/tmp/ns-parity-cli-t41-vm.u1yqPa`**. It includes both ELFs, compiler/build logs,
`abi-{dev,release}.log`, `runtime-paths.json`, `closure.json`,
`guest-store-paths.txt`, exact `launcher.sh`, `run-vm.py`, `console.log`, decoded
`guest-records.json`, cleanup records and hygiene output.

Blood **0.0.23** (`#304e45c1`, store vintage `#ce5d0f30`); same current source
revision for both builds. No explicit CPU/target override. Both ELF64 LSB x86-64
PIEs, System V ABI, GNU/Linux ABI note **3.10.0**, GNU property
`x86-64-baseline`; optimized stripped, dev unstripped. These notes do not certify
older CPUs/glibc. Both require this actual interpreter:

```text
/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2
```

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Current optimized copied ELF | 5376352 | `4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa` |
| Current dev ELF (installer not reached) | 11467760 | `811561ab15eb7deea38bd26c220ec2ae4bdbd0b9c00eedea17fb37159a9461d4` |
| Unchanged installer | — | `ac49b2681e4bc4e22156852b9f795c907f59c601a8bdc57e7207fd038f3bbd64` |
| Unchanged installer fixture | — | `45dc9919cb176920e573d2e0a0deba530604b1726e09b91860b76ec80aca88da` |

Eight application roots captured from both ELFs' interpreter/RUNPATH metadata
(all prefixed `/nix/store/`):

```text
36alc2mwna4nzf6djdj2hvh4w4r3cai5-curl-8.22.0
9x0m6s73sg89fv5awb95vsac2mbns8n0-sqlite-3.53.3
cxd8d2vg70c3pa31v2473hphaa1v0j44-openssl-3.5.8
dsamg7ahj9fxvxa2rpmlszpkavzf308r-llhttp-9.4.3
h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25
j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib
jp8ql2fnd61xhvb4vsfp0bqwrzf16qrp-libunistring-1.4.2
q2mkz6ca1alqfqf750dygvakmq8kjrwz-gcc-16.2.0-libgcc
```

`nix-store --query --requisites` captured **21 store paths**, all present in the
guest. Includes transitive curl TLS/HTTP/IDN/SSH/Kerberos/compression dependencies;
full identities in `closure.json`, actual file paths in `guest-records.json`.
Metadata roots are conservative: the GCC roots are not proof those libraries were
actually linked by these commands. Direct NEEDED entries: llhttp, pthread,
crypto, sqlite3, curl, unistring, libc. Final VM result:
`/nix/store/jz87cl8gb4p4hi0731bp1a4ic1mpwi7j-nixos-vm`; selected payload:
`/nix/store/zam0d9wm9d173azkv1rnawwac3sn8scm-nanosync-cli-installed-verification`.

### Exact commands / reproduction

From checkout root; select a new private OUT for reproduction. No networkless
installer pass should be expected from the retained harness: its missing `cmp`
prerequisite is intentionally not repaired during this bounded task.

```sh
git status --porcelain=v1
timeout 30 git fetch origin blood-rewrite
git merge --ff-only origin/blood-rewrite
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-vm.XXXXXX)
blood --version > "$OUT/compiler.log" 2>&1
(cd blood-client && timeout 240 nix develop --offline path:. --command blood build nanosync_cli.main -o "$OUT/nanosync-release") > "$OUT/build-release-cwd.log" 2>&1
(cd blood-client && timeout 180 nix develop --offline path:. --command blood build nanosync_cli.main --dev -o "$OUT/nanosync-dev") > "$OUT/build-dev.log" 2>&1
```

Capture the exact application roots and requisites before building the image:

```sh
python3 - "$OUT" <<'PY'
import json, re, subprocess, sys
from pathlib import Path
out = Path(sys.argv[1])
parts = []
for name in ['dev', 'release']:
    binary = out / f'nanosync-{name}'
    records = [subprocess.check_output(['file', str(binary)]).decode()]
    for flag in ['-d', '-l', '-n']:
        records.append(subprocess.check_output(['readelf', flag, str(binary)]).decode())
    (out / f'abi-{name}.log').write_text('\n'.join(records))
    parts.extend(records)
roots = sorted(set(re.findall(r'/nix/store/[a-z0-9]{32}-[^/\s:"\]\x00]+', '\n'.join(parts))))
assert roots and all(Path(root).is_dir() for root in roots)
closure = subprocess.check_output(['nix-store', '--query', '--requisites', *roots]).decode().splitlines()
interpreter = re.search(r'Requesting program interpreter: ([^\]]+)', '\n'.join(parts)).group(1)
(out / 'runtime-paths.json').write_text(json.dumps(roots, indent=2) + '\n')
(out / 'closure.json').write_text(json.dumps({'roots': roots, 'closure': sorted(closure), 'interpreter': interpreter}, indent=2) + '\n')
PY

# Ran once with --dry-run, then without; repeat only if cached tooling is present.
timeout 180 nix build --offline --impure --file blood-client/interop/cli-installed-vm.nix \
  --argstr first "$OUT/nanosync-dev" --argstr second "$OUT/nanosync-release" \
  --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" \
  --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result"

# Actual final controller, retained locally; owns its process group and temp tree.
python3 /tmp/ns-parity-cli-t41-vm.u1yqPa/run-vm.py
```

The retained controller records the exact generated launcher and store-image path
list, launches with `TMPDIR=<owned temporary directory> USE_TMPDIR=1
QEMU_OPTS='-monitor none'`, stdin `/dev/null`, private serial log and new process
session. It waits/reaps with a 600-second safety cap (kill only its own process
group on timeout), removes its runtime/image tree and requires both QEMU exit 0
**and** the fixture's pass marker. Guest service has a 300-second cap and powers
off after success/failure. No time-based correctness assertion or sleeps.

Final controller exit **1** correctly reports no complete guest pass, while
`cleanup.json` records QEMU PID **1397061**, exit **0**, no timeout, PID absent,
runtime `/tmp/ns-parity-cli-t41-vm.u1yqPa/runtime-7q3xyka0` removed. Earlier guest
PID **1395687** also reaped and runtime removed. No surviving owned QEMU/fixture
process; no persistent guest image. Inactive ELFs/logs and the local result link
remain for parent verification, not a supported installed package/GC policy.

Python syntax and host-execution refusal checks passed. Codehygiene **0.5.0**
through the cached project Nix shell reports **no squiggles** for the new Python
fixture; it advertised 0.8.0, not installed. `git diff --check` and unchanged
runtime/installer/pin checks passed; index remains empty. No Blood runtime source
changed, so no new Blood unit/full-workspace or full CLI regression claim.

After parent review, remove only the owned evidence directory:

```sh
rm -rf -- /tmp/ns-parity-cli-t41-vm.u1yqPa
```

**Not established:** successful `--version`, current guest installer/update pass,
portable or supported release, source-version migration/rollback, GC retention,
login/reboot/service compatibility, non-x86-64 targets, signatures/licensing,
PTY/prompts/full CLI matrix or live synchronization/jobs. Existing CLI standalone
install/update and release/cutover gates remain open. Captured Nix-backed
copied-prefix dependency resolution is the only packaging gap narrowed here.

## Historical t41 — offline installer preview at 0500d93

Started clean at `0500d93ab41c7664a43d826c598c29a6c332d516` in
`/home/firesquid/worktrees/nanosync/parity-cli` on minibox-one. Fetched origin;
`origin/parity-cli` does not exist. `git merge --ff-only origin/blood-rewrite`
reported **Already up to date**, with both refs at the requested `0500d93`.

**Passed a bounded, real-artifact installer preview, not portable-release parity.**
The unchanged `build/install.sh` installed, reinstalled and replaced real Blood
executables from an outside-checkout working directory. A second real build was
practical: `--dev` and default optimized builds of the **same source revision**.
The fixture's `v0.0.1` / `v0.0.2` are synthetic transport/receipt tags, not published
versions or claims about the executable's version. This is distinct-build replacement,
**not a two-source-version migration**, public download, or supported-release upgrade.

Only additions: `interop/cli-install.py`, this note, and a checklist evidence link.
No installer, package/release workflow, build default, runtime source, pin, goal,
index, commit or remote push changed. No other agents were launched. Parent verifies
and integrates; no checklist gate is closed.

## What the fixture actually does

Modeled on `build/test-install.sh`, but the downloaded assets here are real ELF
executables, never inert scripts or arbitrary files described as a built update.
Its only substitute is **curl release metadata/asset retrieval**: an exact allowlist
maps the normal HTTPS release URLs to disposable local assets. It cannot delegate
to real curl or any network client; unexpected URLs fail. `uname`, Bash, filesystem
commands and `sha256sum` are real pinned Nix tools. Python's genuine SHA-256 creates
the sidecars; the unchanged installer computes SHA-256 with real `sha256sum`, compares
the exact sidecar bytes and writes/rechecks its real ownership receipts. Execution
is the installed native CLI, not a mocked result or legacy fallback.

Each run owns/removes a fresh temporary tree (including paths with spaces), HOME,
all XDG locations, TMPDIR, assets, receipts, tools, and outside-checkout CWD. The
installer PATH contains only its real tools plus the offline curl shim. Runtime
PATH contains **only the installed CLI**, with absent legacy CLI and no Bun, shell,
Python or external HTTP client. The tested native commands stop at help or missing
input; they do not connect, enroll, create accounts, run jobs, or launch a daemon,
server, desktop/mobile application, service or listener. No existing client state,
global installation, signing, borrowed executable or host setting was used.

This is offline by construction, not an OS-level network-sandbox certification.
An optional `unshare -Urn true` check failed writing `uid_map` (`Operation not permitted`);
no sysctl, host option or privilege workaround was attempted. The passing fixture
needs neither namespaces nor network access. Only the initial requested Git fetch
used the network; all Nix build/test invocations used `--offline`.

## Results

Final log: `/tmp/ns-parity-cli-t41-install.AzSrr1/installer.log`.

| Check | Observed/asserted result |
| --- | --- |
| First install, default `~/.local/bin` | Synthetic latest v0.0.1 installs the exact dev ELF; mode 0755; exact destination/tag/SHA receipt mode 0600 |
| Same-tag owned rerun | Succeeds with installer-owned destination active on PATH; exact dev ELF and receipt retained |
| Distinct-build update | Latest advances to synthetic v0.0.2; exact optimized ELF replaces dev ELF; receipt changes to its real hash |
| Installed runtime, after each success | 24 exact exit/stdout/stderr assertions across first install, rerun, update and manual adoption |
| Help | Root `--help` and `client --help --json` match checked-in baseline help byte-for-byte, exit 0, empty stderr; JSON flag does not turn help into JSON |
| Errors | Unknown option and missing enrollment URL, each human/JSON/noninteractive, exit 2; exact human stdout or JSON stderr (including root invalid-input help hint) |
| Downgrade | v0.0.2 → v0.0.1 refused; old ELF and receipt unchanged |
| Checksum negative control | All-zero sidecar against real optimized ELF refused as SHA-256 mismatch; installed ELF and receipt unchanged |
| Modified owned destination | Appended test bytes refused even with `--adopt-existing --no-verify`; not executed or offered as an update; exact tampered bytes retained, receipt unchanged |
| Malformed receipt / missing destination | Extra receipt line and receipt-with-missing-binary both refused even with adoption; protected bytes preserved |
| Unknown PATH / Nix-looking PATH | Real copied CLI in unknown-bin or disposable `.nix-profile/bin` refused; destination, receipt and alternate executable preserved |
| Destination symlink | Symlink to the real optimized build refused even with adoption; symlink and target retained |
| Receipt-less manual file | Refused by default; explicit adoption succeeds with unknown-previous-version warning, exact optimized ELF and new receipt; help/errors rerun |
| Cleanup | No residual installer lock/stage directories; disposable root removed even on assertion failure; no client config created |

**13 real installer invocations: four successes and nine expected refusals.**
The Nix-path check proves the installer's path classification, not ownership of an
actual Nix package. Foreign-user ownership and package-manager database detection
were not manufactured or claimed. This fixture does not replace the broader existing
installer fault-injection suite.

One initial test expectation missed the existing extra human invalid-input help hint;
`installer-expectation-failure.log` preserves that unsuccessful harness run. Added
the exact expected hint without changing the CLI. The final run passed. The preceding
passing run before the receipt guards is `installer-before-receipt-guards.log`.
Codehygiene's second/final pass reports **no squiggles** after small line-layout and
explicit optional-environment improvements; tool preview 0.5.0 advertises 0.8.0,
no update installed. No Blood source changed, so no new Blood unit/check/lint pass
or full CLI/PTY/business-workflow matrix is claimed.

## Artifacts, ABI and exact commands

Blood **0.0.23** (`#304e45c1`, store vintage `#ce5d0f30`), using the existing locked
`blood-client` Nix dev shell; no dependency install was needed. No explicit target
or CPU override; `BLOOD_CPU` / `BLOOD_TARGET` were unset. Both are ELF64 little-endian
x86-64 PIEs, dynamically linked, Linux GNU ABI note 3.10.0. The optimized binary is
stripped; dev is unstripped. ELF GNU property says `x86-64-baseline`; that metadata
alone is **not proof** of the compiler's complete instruction-set requirements or
certification on older CPUs/glibc. No cross-target build was substituted.

Both request interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`ldd` resolves Nix glibc, llhttp, OpenSSL, SQLite, curl, libunistring and transitive
libraries; full interpreter/NEEDED/RUNPATH/notes/ldd are in `artifacts.log`.
**These extracted executables are Nix-backed previews, not portable assets.**
They require existing store paths and are not Nix GC roots. The production release
workflow still builds Bun CLI assets via `build/binary.sh`; no Blood release route,
GC closure, public checksum/signature, dependency licensing or cutover is established.

| Build / fixture role | Bytes | SHA-256 |
| --- | ---: | --- |
| `nanosync-dev` / first v0.0.1 | 11377192 | `b871f1844f612bab5dd97438dcf7faec73f0006f7cd52bbe4c09a352e1e320b8` |
| `nanosync-release` / replacement v0.0.2 | 5331296 | `ac588c613e7ef5effbe8ae02d15b27e3478f7d34e3b7cd123e5492db37fd8abf` |

From checkout root (choose a new private OUT on reproduction):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-install.XXXXXX)
blood --version
(cd blood-client && nix develop --offline path:. --command blood build nanosync_cli.main -o "$OUT/nanosync-release") > "$OUT/build-release.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood build nanosync_cli.main --dev -o "$OUT/nanosync-dev") > "$OUT/build-dev.log" 2>&1
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-install.py "$OUT/nanosync-dev" "$OUT/nanosync-release" > "$OUT/installer.log" 2>&1
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-install.py --json
file "$OUT"/nanosync-{dev,release}
sha256sum "$OUT"/nanosync-{dev,release} blood-client/{flake.nix,flake.lock,package.lock} build/install.sh
readelf -l "$OUT/nanosync-release"
readelf -n "$OUT/nanosync-release"
readelf -d "$OUT/nanosync-release"
ldd "$OUT/nanosync-release"
git diff --quiet 0500d93 -- build .github packages blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --check
git diff --cached --exit-code
```

## Cleanup / remaining scope

Final passing disposable root
`/tmp/nix-shell.oROFBv/ns-cli-install with spaces-36tov0da` was removed and its absence
asserted. Earlier fixture roots were also removed by `TemporaryDirectory`. All
subprocesses are synchronous/reaped; their 60-second timeout is a hang safety cap,
not a performance assertion. Process inspection found no surviving fixture/native
child. No node_modules was created; no preexisting directory or unrelated temp file
was removed. Build caches remain in the existing Blood store; inactive build binaries
and logs remain only in the private OUT for t41's independent verification.

After collecting evidence, remove **only** this owned artifact directory:

```sh
rm -rf -- /tmp/ns-parity-cli-t41-install.AzSrr1
```

Remaining: portable/supported-release packaging and installed runtime, real source
version migration/rollback and existing-state recovery, non-Linux-x64 targets,
public retrieval/TLS/signatures, package-manager/foreign-user ownership, full CLI
matrix/PTY/prompt presentation, GC/dependency closure and release licensing. No
server/daemon/mobile, job execution or existing-state upgrade was performed. The
all-target standalone install/update and release/cutover checklist gates remain open.
