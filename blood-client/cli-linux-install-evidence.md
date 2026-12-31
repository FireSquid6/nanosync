# Linux x86-64 Blood CLI: installed artifact evidence

## Actual normal install and local workflow at `29371bc`

**PASS: one fresh owned networkless TCG `qemu64-v1` guest, one unchanged normal
installer invocation, then three calls to that exact genuinely installed ELF:
local synthetic server init, one vault create, and public vault view.** All four
children exit **0**, exact validated stdout, empty stderr. No copied-prefix CLI
execution, installer matrix rerun, job, application listener or server run.
Implementing-agent evidence only; **t41 independently verifies** before acceptance.

Started clean at `29371bc6ea281bea9fd22feeb05a4ea4dd3d9cc2`. `git fetch origin`
and `git merge --ff-only origin/blood-rewrite` succeeded, **Already up to date**;
HEAD and refreshed branch ref equal that revision. Read the generic full installer
and separate copied-prefix init/create/view evidence above/below, plus tracked
`interop/cli-install.py` and `interop/cli-installed-vm.{nix,py}`.

### Fresh current-source optimized generic ELF

Retained generic-installer `hashes.txt` passed, but its protected-source snapshot
fails for current CLI `cli/jobs_cron.blood` (and other changed tracked files).
**Rejected the stale ELF; neither retained ELF was executed or included in the new
payload.** The previous copied-prefix workflow scratch is absent. After t41's
clarification, reused only the small existing launcher and tracked VM/fixture
structure, with a scratch guest workflow addition; no broad harness or product
change. Both new payload ELF slots contain the same fresh optimized build; the
old two-build matrix fixture is not called.

Private nonsecret OUT: **`/tmp/ns-cli-actual-installed.25yuyT0t`**, mode **0700**;
locator `/tmp/ns-cli-actual-installed-current`. Snapshot of every tracked file
except this document passes after build, before launch and after collection.
Pinned Blood **0.0.23 (#304e45c1, store vintage #ce5d0f30)**, cached project Nix
shell/pins, supported per-command **`BLOOD_CPU=generic`**, ordinary optimized build:
no `--dev`, explicit target, optimization, LTO, linker or default changes.

```sh
OUT=/tmp/ns-cli-actual-installed.25yuyT0t
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /bin/bash -c '
  set -eu
  blood --version
  cd blood-client
  BLOOD_CPU=generic nix develop --offline path:. --command \
    blood build nanosync_cli.main -o "$1/nanosync-generic"
  ' bash "$OUT" > "$OUT/build.log" 2>&1
```

Exit **0**; **5,409,120 bytes**, SHA-256
**`8839ec4633a2522c0a39933b7346003f9c1cfb4c362426fd09663288ef94a836`**.
Fresh cached readelf `-h -l -d -n -V` and host interpreter `--list` inventories
are retained. ELF64 little-endian x86-64 dynamic PIE, Linux ABI note **3.10.0**,
GNU property **x86-64-baseline**, direct GLIBC versions through **2.42**, plus
OPENSSL_3.0.0/CURL_OPENSSL_4. PT_INTERP remains
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
NEEDED: libm, llhttp 9.4, pthread, crypto 3, sqlite3, curl 4, unistring 5, libc.
Exact RUNPATH in `abi-generic.log` retains the absent-in-guest checkout output-lib
path and existing Nix library directories. Host loader resolves entirely within
the captured **21-path Nix application closure**. No guest linker subprocess or
new compatibility inference; not static/portable. Earlier documented generic
compiler/precompiled-dependency policy limits still apply.

### Small scratch fixture and one actual launch

OUT `setup.py` derives `guest.nix` from tracked VM definition, changing only
absolute source references, guest Python entry and service hang cap 300→600.
`workflow.py` preserves guest sentinel/UID/network/share/read-only-store gates,
uses the unchanged tracked file-only curl retrieval implementation, and performs
only the requested install/workflow. `run-vm.py` and `exec-qemu.py` are byte-copies
from retained generic qemu64 launcher evidence; their single scratch CPU override
remains **`-machine accel=tcg -cpu qemu64-v1`**. No runtime/installer/test-default
or toolchain edits.

Setup first rejected an overbroad substring count; corrected to the exact Nix
expression before dry run. Preflight then rejected an ambiguous sentinel/payload
suffix and a launcher-root calculation (`/nix`, not a store path); corrected
only scratch selectors before boot. No guest retry or relaxed guest assertion.
Final AST parsing and host invocation refusal pass without host CLI execution.
Offline VM dry run lists **10 local harness/payload/configuration/launcher
builds**, no missing tools/downloads; one realization and one boot:

```sh
python3 "$OUT/setup.py"
# Both --dry-run and actual build used this networkless wrapper and arguments:
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /nix/var/nix/profiles/default/bin/nix build \
  --offline --impure --file "$OUT/guest.nix" \
  --argstr first "$OUT/nanosync-generic" --argstr second "$OUT/nanosync-generic" \
  --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" \
  --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result" \
  > "$OUT/vm-build.log" 2>&1
python3 "$OUT/preflight.py"
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
python3 "$OUT/verify-results.py" > "$OUT/verification.log" 2>&1
(cd "$OUT" && sha256sum -c hashes.txt)
```

VM `/nix/store/c1d00px9vix61214icnyiksiafaf1a31-nixos-vm`, payload
`/nix/store/r92w06sy4g8h392xppjaychnfq6rv6fp-nanosync-cli-installed-verification`.
All **447 guest store paths**, VM, launcher, QEMU, Blood and readelf store outputs
pass `nix-store --verify-path`. Payload installer/Python fixture match checkout;
both payload ELFs match the fresh build; actual service's store-resident Python
matches OUT `workflow.py` byte-for-byte.

Complete final expanded argv is in **`qemu-argv.json`**, shell-quoted in
**`actual-argv.sh.txt`**: pinned QEMU **11.1.1**
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64`,
**`-machine accel=tcg -cpu qemu64-v1 -nic none -m 2048 -smp 2`**, nographic,
monitor none, existing q35/smm/virtio devices, one CPU option, no masks/fallback.
Kernel system `/nix/store/mpyrziwpnc5c89jb082gn6xd3a7h5csr-nixos-system-nanosync-cli-installed-test-26.11pre-git`,
Linux **6.18.54**, initrd
`/nix/store/pv9n2zjvxd5c6z3p6asf5rwd9brlf56c-initrd-linux-6.18.54/initrd`.
Actual two guest CPU flag lists agree:

```text
fpu de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx lm rep_good nopl xtopology cpuid extd_apicid pni cx16 hypervisor lahf_lm cmp_legacy svm 3dnowprefetch vmmcall
```

**AVX/AVX2/SSSE3/SSE4.1/SSE4.2 absent**, observed rather than inferred.
Guest Python **3.14.7**, UID **1000**, loopback only, host home absent, no
9p/virtiofs, `/nix/store` read-only EROFS `/dev/vda`. No host shares or persistent
disk. Controller uses bwrap `--unshare-net --die-with-parent --new-session`,
stdin `/dev/null`, owned runtime CWD/TMPDIR, `USE_TMPDIR=1`,
`QEMU_OPTS='-monitor none'`. Host visibility for image construction is not a
share into the guest.

### Genuine install, exact public results and privacy

Guest scratch **`/tmp/ns-cli-actual-installed-8rq3t3rb`**, umask **077**;
HOME/all XDG/TMPDIR/TMP/TEMP are private owned scratch children. CWD `work` is
outside checkout. Fresh `prefix/nanosync` is absent before install. Installer
PATH is `prefix:tools`; tools contain only required utility symlinks and the
file-only curl wrapper. Guest-owned local synthetic **v0.0.2** assets serve
latest resolution, the fresh ELF and exact checksum. Three retrievals are exact
allowlisted strings, **not public network requests**.

One direct invocation of unchanged normal `build/install.sh` through cached Bash,
**no installer flags**; latest selected by fixture only. Exact stdout:

```text
Installed nanosync v0.0.2 to /tmp/ns-cli-actual-installed-8rq3t3rb/prefix/nanosync
Restart any running nanosync client/server manually to use the new executable. No processes or sync state were changed.
```

Exact three-line receipt contains installed absolute path, `v0.0.2`, and fresh
SHA-256 above, each LF-terminated. Receipt filename is SHA-256 of destination+LF:
`24d4a124f64ff218b95def9787d140859547f00bd4ea9066c8a80d044b51b72f.receipt`.
Receipt owned/single-link regular **0600**; installed ELF owned/single-link regular
**0755**, digest exact. No leftover installer locks/stages. Receipt public text
and executable digest are inspected/emitted before workflow and checked again
afterward; collector never opens private application state.

With `ROOT=/tmp/ns-cli-actual-installed-8rq3t3rb`, exactly these direct CLI argv
run, PATH **only prefix**, `NANOSYNC_LEGACY_CLI=/absent/legacy`:

```sh
"$ROOT/prefix/nanosync" server --server-dir "$ROOT/server" --non-interactive --json init --password-file "$ROOT/synthetic-password"
"$ROOT/prefix/nanosync" server --server-dir "$ROOT/server" --non-interactive --json vaults create --name actual-installed-scratch --recovery-output "$ROOT/private-recovery"
"$ROOT/prefix/nanosync" server --server-dir "$ROOT/server" --non-interactive --json vaults view
```

Init returns exact compact success JSON with `initialized:true` and the synthetic
server directory, LF. Create returns public data
`{"vaultId":"057bdf68-9d50-4c67-abfc-b1874c4962f5","name":"actual-installed-scratch"}`;
view returns one vault with **that same canonical UUID/name**, `sequence:1`.
All exact complete envelopes/argv/status/streams retained in `guest-records.json`.

Password is generated/written only in guest to a fresh regular **0600** file,
never in argv/environment/logs, unlinked immediately after successful init.
Recovery path starts absent; after create and view lstat confirms owned single-link
regular **0600**. **No collector reads/hashes password, recovery or DB/private
bytes**; recovery contents never opened. Captured child streams remain in memory
until exact public-field validation; failure/timeout uses constant safe diagnostics
without dumping streams or exceptions. No secret/private application state is
retained. Empty TCP/UDP tables checked before and after; no application listener.

### Teardown, retained evidence and limits

Guest temporary directory removed/absence asserted before final **T41 PASS**;
existing harness oneshot powers off. Controller child **1731848** exit **0**,
waited/reaped, `/proc/1731848` absent, no timeout. Entire owned
`runtime-qyi2lq1n` including image removed/absence asserted; zero runtime
directories or scoped owned QEMU survivors. OUT result symlink removed. Only
nonsecret inert scripts/logs, build artifact and inactive Nix outputs remain.
Prior evidence untouched. Hang caps are guards, not timing tests; no sleeps,
second guest, retry or alternative artifact execution.

| Retained record | SHA-256 |
| --- | --- |
| `workflow.py` | `900f54652c84bf6abc22de76434b577795ce10b305e536c5dd54b71f29117fc3` |
| `guest.nix` | `29f72757dae17134d49dab6053761566d7474b1875e70661aa48716d0ec41b54` |
| `console.log` | `2e377b897088f1691b0fb57cc4df9d851fd59be3a7e9bbcefcca7f65a9c1bf82` |
| `qemu-argv.json` | `aeb3a27e904ad9f617d3715819aa58d92a104d3a902610ed64502c4bf5593398` |
| `guest-records.json` | `e8c2542abb50429d1a67ec71f049ed42776467015dc4d3c7cfc20ad33467e6a3` |
| `final-verification.json` | `012a9621504a04cf4d07375c2f7eef088d96588bfdae7c59fef5b1b97f3bbf28` |
| `hashes.txt` | `8e3223d58d981ab1fa23ca7d60a419df0724fcbe68f6601af88680b8baf6c438` |

Scratch AST/host refusal and exact collector assertions pass. Offline
codehygiene **0.5.0** reports layout/long-line warnings in scratch scripts;
not a clean hygiene claim. Available 0.8.0 not installed. No product Blood
check/lint suite rerun because product source is unchanged. Only this evidence
document changes; no agents/goals, staging/commit/push, downloads/tools,
installer/runtime/default/toolchain/host changes. No portable/public release,
CPU floor, cross-version state migration, production readiness or broader
milestone claim. **t41 verification pending.** After collection, remove only:

```sh
rm -rf -- /tmp/ns-cli-actual-installed.25yuyT0t
rm -- /tmp/ns-cli-actual-installed-current
```

## Bounded generic-artifact guest-only local workflow at `1f1abed`

**PASS: exactly one fresh networkless TCG `qemu64-v1` guest, three ordinary
copied-prefix CLI calls: local init, one vault create, public vault view.** All
exit **0**, exact compact public JSON plus LF, empty stderr. **Zero installer
calls**: preceding installer checks were not rerun or claimed. CLI installed
artifact evidence only; **t41 independently verifies** before acceptance.

Started clean at `1f1abed7e615f904c06b652da669366323c9a1ee`; `git fetch origin`
and `git merge --ff-only origin/blood-rewrite` returned **Already up to date**, both
refs identical. Consulted the preceding networkless generic qemu64 proof,
`interop/cli-offline.py` init/vault/report fixtures, password-file and vault-create
sections of `cli-linux-parity-evidence.md`, and
`cli-server-report-progress-evidence.md`. Used **view**, not reports/maintenance,
for the single public confirmation; no report suite rerun or DB query.

### Unchanged artifact, closure and ABI

Retained `/tmp/ns-cli-generic-installer.jM6cJX22/hashes.txt` passed before and
after execution, as did its protected-source manifest against this checkout.
Payload `/nix/store/n7bd4n6yis6pvb9nyi771gpkg0x97qyy-nanosync-cli-installed-verification`
`second` and `closure.json` compare byte-for-byte with retained inputs.

| Reused input | Bytes | SHA-256 |
| --- | ---: | --- |
| Generic optimized CLI | 5409120 | `abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a` |
| Captured application closure manifest | — | `f678889e27c4ba38163532820461ab5129344902f153f0820888612c2a359eb4` |

No CLI compilation, new tools, dependencies, fallback or Bun. ABI is the
**hash-verified retained inventory**, not a new readelf/linker test: stripped
ELF64 little-endian x86-64 dynamic PIE, Linux ABI note **3.10.0**, GNU property
**x86-64-baseline**, direct GLIBC versions through **2.42**. PT_INTERP:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Unchanged RUNPATH/NEEDED inventory in OUT `abi-generic.log`; still requires the
captured **21-path Nix application closure**, not a portable executable.

### Temporary fixture and exact commands

Private nonsecret OUT: **`/tmp/ns-cli-generic-workflow.X6RRQ7zY`** (0700).
Only this evidence document changes in the checkout. OUT `setup.py`, `guest.nix`,
`workflow.py`, `run-vm.py`, `exec-qemu.py`, `verify-results.py` preserve the exact
scratch fixture/controller/collector. Nix configuration reuses the preceding
VM definition and immutable payload; replaces only the guest verification Python
entry and raises its safety cap to 600 seconds. The existing harness oneshot
powers off afterward; **no application service/listener is launched**.

Offline dry run listed **nine harness/configuration/closure/launcher derivations**,
no missing tool or download. Two offline realization calls preceded the one
boot (final fixture adds before/after empty TCP/UDP socket-table assertions).
Final VM `/nix/store/qcnx92d1bq8723b57mvkyhyxdq9shs09-nixos-vm` contains **447**
guest store paths; all, plus VM and QEMU, passed `nix-store --verify-path`.
`closure-delta.json` records harness-only store changes. Actual store-resident
fixture equals OUT `workflow.py`; kernel target and initrd equal the proven run.

Actual outer commands, from checkout root:

```sh
OUT=/tmp/ns-cli-generic-workflow.X6RRQ7zY
NIX=/nix/var/nix/profiles/default/bin/nix
python3 "$OUT/setup.py"
"$NIX" build --offline --impure --dry-run --file "$OUT/guest.nix" \
  --arg first null --arg second null --arg runtimePaths '[]' \
  --arg closureManifest null --out-link "$OUT/result" > "$OUT/vm-dry-run.log" 2>&1
# Same realization command twice before boot; logs vm-build.log / vm-build-final.log.
"$NIX" build --offline --impure --file "$OUT/guest.nix" \
  --arg first null --arg second null --arg runtimePaths '[]' \
  --arg closureManifest null --out-link "$OUT/result" > "$OUT/vm-build-final.log" 2>&1
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
python3 "$OUT/verify-results.py" > "$OUT/verification.log" 2>&1
(cd "$OUT" && sha256sum -c hashes.txt)
```

Actual expanded QEMU argv is retained in `qemu-argv.json` and shell-quoted
`actual-argv.sh.txt`: pinned QEMU **11.1.1** at
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64`,
**`-machine accel=tcg -cpu qemu64-v1 -nic none -m 2048 -smp 2`**; one CPU option,
no masks/fallback, same kernel **6.18.54** and initrd. Actual two guest flag lists
agree and match the preceding qemu64 run exactly: no AVX/AVX2/SSSE3/SSE4.1/SSE4.2.
Guest Python **3.14.7**, UID **1000**, loopback only, absent host home, no
9p/virtiofs, read-only EROFS `/dev/vda` store. Controller uses bwrap
`--unshare-net --die-with-parent --new-session`, stdin `/dev/null`, owned runtime
CWD, `TMPDIR=<owned-runtime> USE_TMPDIR=1 QEMU_OPTS='-monitor none'`.
Host root visibility for image construction is **not a guest share**.

Guest `TemporaryDirectory` is `/tmp/ns-cli-workflow-rftv5mny`, umask **077**;
HOME/all XDG/TMPDIR/TMP/TEMP are owned 0700 children. Ordinary CLI copied to
`prefix/nanosync` (0755), ELF hash asserted; PATH contains **only prefix**,
`NANOSYNC_LEGACY_CLI=/absent/legacy`, CWD `work` outside any source tree.
With `ROOT=/tmp/ns-cli-workflow-rftv5mny`, exactly these CLI argv were executed
(the fixture invokes directly, not through a guest shell):

```sh
"$ROOT/prefix/nanosync" server --server-dir "$ROOT/server" --non-interactive --json init --password-file "$ROOT/synthetic-password"
"$ROOT/prefix/nanosync" server --server-dir "$ROOT/server" --non-interactive --json vaults create --name generic-guest-scratch --recovery-output "$ROOT/private-recovery"
"$ROOT/prefix/nanosync" server --server-dir "$ROOT/server" --non-interactive --json vaults view
```

### Public assertions, privacy and teardown

Init stdout exactly contains success data `{initialized:true,serverDirectory}`.
Synthetic random password input is generated/written **only in guest**, freshly
created regular **0600**, never in argv/environment/logs, unlinked immediately
after successful init. No credential/DB/recovery contents or private-data hashes
are inspected, dumped or retained. Captured child streams stay in memory and
are published only as reconstructed, exact-validated public fields; any failure
uses constant safe diagnostics and discards streams, including timeout output.
Host invocation refusal was checked without any CLI execution.

Create stdout data is exactly
`{"vaultId":"babe3060-7922-419b-936a-916e04321335","name":"generic-guest-scratch"}`.
View returns exactly one vault with that **same canonical UUID and name**, and
`sequence:1`. Recovery path is freshly absent before create, then lstat confirms
owned single-link regular **0600**. **Recovery contents never opened/read/hashed**;
the file is removed with all guest scratch. No listener in before/after TCP/UDP
tables; no HTTP, actual user jobs, auth/crypto analysis, daemon or server run.

Guest emitted one `T41 WORKFLOW PASS` after scratch removal/absence assertion.
QEMU controller child **1621114** exited **0**, waited/reaped, `/proc/1621114`
absent, no timeout. Entire owned `runtime-ki651od0` including image removed and
absence asserted; zero residual runtime directories. OUT result symlink removed;
prior inputs/evidence untouched. Only nonsecret inert fixture/configuration/logs
remain; no private state/image or persistent guest disk. Safety caps are hang
guards, not timing tests; no sleep/retry or second guest.

| New nonsecret evidence | SHA-256 |
| --- | --- |
| `workflow.py` | `6b5d4c8ced43802f949280a20857ed909076674884fe9859b309b12f9e1cf6e2` |
| `guest.nix` | `cc4f9eec873d1db824ef45166f7fbadf63fb9e723dc920cf7053bccf4c0cbe31` |
| `console.log` | `aae9e414bdec909def24ac3f26212e6bc059bdbfa701f0e8ff2e70b12e5d8c71` |
| `qemu-argv.json` | `c699c593e0cbb6bdfe21e63cbb3a807177a9c1f49fcefb77091c68a10674facd` |
| `guest-records.json` | `688c2ef457b845b323863a0f83f849eccc90ed2f72fe3b15ec1bcad977d4b50b` |
| `final-verification.json` | `6e645fbb9a0338705dd2734e5b95b13c3a5396364261e6543a6248298cdf9065` |
| `hashes.txt` | `68cb5adc9469e570563dda10aa4700f35cc4ec8fe5c388195584580ddc5c0fd2` |

Scratch Python AST checks and host refusal pass. Offline codehygiene **0.5.0**
reports layout warnings in scratch setup/workflow (no clean claim); it advertises
0.8.0, not installed. No product code change warrants new Blood gates. No
packaging decision, installer/default/dependency/runtime change, public runtime
network, host permission/configuration change, agents/goals, staging/commit/push
or broader milestone claim. Not portable/supported-release, recovery usability,
authentication, migration, networking, synchronization or job evidence.
After t41 collects/verifies, remove only new inactive scratch:

```sh
rm -rf -- /tmp/ns-cli-generic-workflow.X6RRQ7zY
```

## Bounded exact generic-artifact `qemu64-v1` installer verification at `c0e987e`

**PASS in exactly one fresh owned TCG `qemu64-v1`, `-nic none` guest:
13 installer calls (four successes/nine refusals), 24 installed checks,
separately seven copied-prefix checks and two linker checks. No guest failure.
Implementing-agent evidence; t41 independently verifies commands, ABI, digests
and teardown before acceptance.** Only this evidence document changes.

Started clean at `c0e987ec96cd57a4ed3a3abf245b6402a0f47f6e`, identical to supplied
local `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` returned
`Already up to date`. No fetch: latest origin means that supplied local ref,
not an independently refreshed remote. Read the preceding complete generic
SandyBridge installer evidence and historical ordinary-artifact qemu64 negative.
That earlier negative remains separate evidence, not a fault attribution or a
contradiction resolved by this run.

### Exact cached inputs, no build or substitution

Reused **unchanged `/tmp/ns-cli-generic-installer.jM6cJX22`**: every entry in
its `hashes.txt` passed before setup and after the run. No artifact compilation,
VM rebuild, dependency/tool download or installation. Private new evidence OUT:
**`/tmp/ns-cli-generic-qemu64.h6vk5645`**, mode 0700.

| Exact retained input | Bytes | SHA-256 |
| --- | ---: | --- |
| Generic dev / first | 10760384 | `61700c1574e312bd6028212e0da5a6783ceb126e5c844095f0fbf43a1b0a5a50` |
| Generic optimized / second | 5409120 | `abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a` |
| Captured application `closure.json` | — | `f678889e27c4ba38163532820461ab5129344902f153f0820888612c2a359eb4` |

Reused existing VM `/nix/store/rvipnni8v61dkq16azly5k7i8l8n30ya-nixos-vm`
and payload
`/nix/store/n7bd4n6yis6pvb9nyi771gpkg0x97qyy-nanosync-cli-installed-verification`.
Compared both payload ELFs and closure byte-for-byte to retained inputs, installer
and help/Python fixture to checkout, and actual store-resident guest Python to
unchanged `interop/cli-installed-vm.py`. Original launcher is byte-identical.
All **447** guest store paths, VM output and QEMU passed `nix-store --verify-path`.
Tracked-file SHA-256 snapshot excluding only this evidence document passed after
execution. No runtime, installer/harness, manifest, pin or default edits.

ABI inventories are **hash-verified retained inventories**, not a fresh readelf
run: both ELF64 little-endian x86-64 PIE, Linux ABI note **3.10.0**, GNU ISA
property **x86-64-baseline**; direct GLIBC versions through **2.34 dev / 2.42
optimized**. Exact PT_INTERP remains
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Existing checkout/Nix RUNPATH and NEEDED libm, llhttp, pthread, crypto, sqlite3,
curl, unistring and libc are unchanged. Guest link gates resolve within the same
**21-path application closure**. These are Nix-backed dynamically linked inputs;
the preceding build provenance and generic-compiler scope limits still apply.

### Commands and actual launch

Actual commands from checkout root (all successful except the explicitly noted
host-side collection assertion below):

```sh
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
(cd /tmp/ns-cli-generic-installer.jM6cJX22 && sha256sum -c hashes.txt)
python3 /tmp/ns-cli-qemu64-setup.py
python3 /tmp/ns-cli-generic-qemu64.h6vk5645/run-vm.py \
  > /tmp/ns-cli-generic-qemu64.h6vk5645/controller.log 2>&1
python3 /tmp/ns-cli-generic-qemu64.h6vk5645/verify-results.py \
  > /tmp/ns-cli-generic-qemu64.h6vk5645/verification.log 2>&1
```

Exact setup retained as OUT `setup.py`: uses existing absolute
`/nix/var/nix/profiles/default/bin/nix-store` (not on the initial shell PATH),
verifies local QEMU **11.1.1** lists exact `qemu64-v1`, and checks payload/source
identity before launching. Scratch controller/shim differ from retained versions
**only** by one `SandyBridge-v1` → `qemu64-v1` literal each. The controller asserts
one original `-machine accel=kvm:tcg -cpu max` sequence and replaces it only in
its owned launcher. No duplicate CPU option, added feature masking or fallback.
Launcher runs inside bwrap `--unshare-net --die-with-parent --new-session
--bind / / --proc /proc --dev /dev`, stdin `/dev/null`, owned runtime CWD;
explicit environment PATH `/usr/bin:/bin`, owned TMPDIR, USE_TMPDIR=1 and
QEMU_OPTS=`-monitor none`. Broader host visibility for image construction is
not a guest share.

`qemu-argv.json` captures the **actual expanded exec argv**; equivalent shell:

```sh
/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64 \
  -machine accel=tcg -cpu qemu64-v1 -name nanosync-cli-installed-test \
  -m 2048 -smp 2 -device virtio-rng-pci -nic none \
  -drive file=/tmp/ns-cli-generic-qemu64.h6vk5645/runtime-20eq1zzp/store.img,format=raw,id=drive1,if=none,index=1 \
  -device virtio-blk-pci,bootindex=2,drive=drive1 -device virtio-keyboard \
  -usb -device usb-tablet,bus=usb-bus.0 \
  -object memory-backend-memfd,id=mem0,size=2048M,share=on -machine memory-backend=mem0 \
  -kernel /nix/store/5z7acnxk8c6qx8c16g9z3jbc0zvws8hi-nixos-system-nanosync-cli-installed-test-26.11pre-git/kernel \
  -initrd /nix/store/pv9n2zjvxd5c6z3p6asf5rwd9brlf56c-initrd-linux-6.18.54/initrd \
  -append 'root=fstab loglevel=4 net.ifnames=0 lsm=landlock,yama,bpf init=/nix/store/5z7acnxk8c6qx8c16g9z3jbc0zvws8hi-nixos-system-nanosync-cli-installed-test-26.11pre-git/init regInfo=/nix/.ro-store/0wfsn5rz9k87rbyjyw661nhkvgly1y7j-closure-info/registration console=tty0 console=ttyS0,115200n8 ' \
  -nographic -machine q35,smm=on \
  -global driver=cfi.pflash01,property=secure,value=on -monitor none
```

Both actual guest CPU flag lists agree exactly:

```text
fpu de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx lm rep_good nopl xtopology cpuid extd_apicid pni cx16 hypervisor lahf_lm cmp_legacy svm 3dnowprefetch vmmcall
```

**AVX, AVX2, SSSE3, SSE4.1 and SSE4.2 absent** in observed guest flags, not inferred
from the model. Linux **6.18.54**, Python **3.14.7**, verifier UID 1000.
Sentinel, loopback-only, absent host home, no 9p/virtiofs, read-only EROFS
`/dev/vda` guest store assertions passed. No host-store/checkout share,
persistent disk, public runtime network, real state, user credentials or secrets.
Copied CLI uses prefix-only PATH, disposable HOME/XDG, outside-source CWD and
`NANOSYNC_LEGACY_CLI=/absent/legacy`; no legacy fallback.

### Checks reached and exact outcomes

**53 JSON records, 46 subprocesses = 13 installer + 24 installed + 7 copied +
2 linker.** All child argv/exit/stdout/stderr match the preceding complete
SandyBridge run after normalizing only disposable installer paths (including
shell-escaped paths) and parenthesized loader addresses. Fixture assertions
remain unchanged and pass, including exact help/errors/noninteractive results.

- Four installer successes: first dev install, owned dev rerun, distinct optimized
  update and explicit receipt-less adoption. Exact bytes/three-line receipts,
  receipt 0600 and executable 0755 asserted in guest; four six-check runtime sets
  exercise both ELFs. Receipts were not separately recovered after teardown.
- Nine exit-1 refusals with empty stdout/exact dedicated stderr: downgrade,
  checksum, modified destination, malformed receipt, missing destination,
  unknown PATH provenance, Nix-looking PATH, symlink and implicit manual adoption.
  Fixture checks preservation, no locks/stages and no client config/state.
- Separate copied-prefix `--version` returns expected unsupported-option exit 2;
  six further CLI checks pass. This is not version-option support.
- Separate `ldd` and explicit interpreter `--list` exit 0, equal resolved path
  sets within the captured closure, no missing libraries.
- Existing file-only curl substitute serves synthetic v0.0.1/dev and
  v0.0.2/optimized assets, first requested twice/second three times. Allowlist and
  retrieval counts pass; logged HTTPS strings are not public requests.

### Teardown and t41 collection

Guest emitted installer `PASS`, `CLEANED: /tmp/ns-cli-install with spaces-zbllu0x7`,
`CLEANED INPUTS: /tmp/ns-cli-inputs-s6sx4gno`, then `T41 PASS` after removal of
copied CLI/prefix/work; powered off. Controller child **1617648** exited **0**,
waited/reaped, `/proc/1617648` absent, no timeout. Entire owned
`runtime-20eq1zzp`, including store image, removed and absence asserted;
zero runtime directories or owned QEMU survivors. OUT-local result symlink removed.
Prior retained inputs/evidence untouched and hash-verified again.

First host-side comparison failed because normalization omitted shell-escaped
spaces in installer PATH guidance. Saved as `collection-first-failure.log`;
corrected only the scratch collector to normalize those temporary paths and
limit address normalization to parenthesized addresses. Collection then passed;
**no second guest, installer retry or relaxed guest assertion**. Scratch AST
checks passed; no broad test/lint/hygiene claim. Setup/controller/shim/collector,
preflight, ABI inventories, argv, console, decoded records, CPU flags, cleanup,
source snapshot and verification are retained under OUT `hashes.txt` for t41.
Final `git diff --check` passed; index remains empty, only this document modified.

| New retained record | SHA-256 |
| --- | --- |
| `console.log` | `cb3b95cceb05ba217e143fbc00b0def1cd1bb91df3c3f7f59fb7f1c9cfb492a1` |
| `qemu-argv.json` | `bd378d4aadae120f6f6243cf95857b8a80a08461692b1c809f73fc658e2a6d31` |
| `guest-cpuinfo.txt` | `f3b874123496b83d994d596fc67aa794b9dadeb3aa1f69b08a0cb657ff55679d` |
| `final-verification.json` | `daa0e7a9b5a49c6aa67bf2ace8d083b7bbee333535c9389c7c3fe692a279102a` |
| `hashes.txt` | `47f9430f09bc967f3f7b69687f341b48ce903d40859fee19de7411e16150cc7d` |

No agents/goals, staging/commit/push, tooling/dependency/runtime/default or host
permission/configuration changes. No crash introspection, instruction attribution,
CPU requirement/minimum hardware, older distro, portability or release claim.
No live sync/server/client-state migration or broader milestone verification.
Independent t41 review remains pending. After collection remove only new inactive
scratch evidence (not the reused generic-installer inputs):

```sh
rm -rf -- /tmp/ns-cli-generic-qemu64.h6vk5645
rm -- /tmp/ns-cli-qemu64-setup.py
```

## Bounded generic-CPU full installer smoke at `19389cc`

**PASS in one fresh networkless SandyBridge-v1 guest: 13 installer calls
(four successes, nine refusals), 24 exact installed CLI checks, separately seven
copied-prefix and two linker checks. No guest blocker/failure. Implementing-agent
evidence; t41 independently verifies commands, ABI and cleanup before acceptance.**
This extends the generic copied-prefix success below to the existing Linux CLI
installer fixture only, not a production or broader milestone claim.

Started with clean worktree/index at
`19389cc2a7270632710c22c622ba397504fc3387`, identical to supplied local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` returned
`Already up to date`. No fetch/public networking: latest origin means that supplied
local ref, not an independently refreshed remote. Read the preceding generic
SandyBridge success and complete networkless installer evidence, including the
guest-owned input staging requirement. Only this evidence document changes.

### Retained optimized input plus one distinct generic dev build

Private retained OUT: **`/tmp/ns-cli-generic-installer.jM6cJX22`** (0700);
locator `/tmp/ns-cli-generic-installer-current`. All entries in retained
`/tmp/ns-cli-cpu-portability.Yag1c4p0/hashes.txt` passed before reuse. Diff from
its `aa2c1e9` source baseline to starting HEAD contains only this evidence file.
A SHA-256 snapshot of every tracked file except this evidence document passed
after the dev build, before launch and after the run. Runtime, installer, full
`cli-installed-vm.{nix,py}`, `cli-install.py`, help fixtures, manifests and pins
are unchanged. Payload and actual store-resident guest harness bytes were also
compared with checkout; both payload ELFs match their retained inputs exactly.

| Input | Bytes | SHA-256 |
| --- | ---: | --- |
| Generic optimized / second, identical validated retained ELF | 5409120 | `abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a` |
| New generic dev / first, same protected source | 10760384 | `61700c1574e312bd6028212e0da5a6783ceb126e5c844095f0fbf43a1b0a5a50` |

The optimized input retains its exact documented optimized profile below; no
rebuild or substituted ordinary-CPU artifact. Built only the dev counterpart,
with pinned Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**, unchanged
cached project shell/Clang **21.1.8**, supported per-command `BLOOD_CPU=generic`
and **`--dev`**. No target/optimization/LTO/linker flags, default or pin changes.
Actual build command from checkout root (exit 0):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=/tmp/ns-cli-generic-installer.jM6cJX22
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /bin/bash -c '
  set -eu
  blood --version
  cd blood-client
  BLOOD_CPU=generic nix develop --offline path:. --command \
    blood build nanosync_cli.main --dev -o "$1/nanosync-generic-dev"
  ' bash "$OUT" > "$OUT/build-dev.log" 2>&1
```

Fresh cached readelf `-h -l -d -n -V` inventories for both inputs: ELF64
little-endian x86-64 PIE, Linux ABI note **3.10.0**, GNU ISA property
**x86-64-baseline**. Direct GLIBC versions reach **2.34 dev / 2.42 optimized**;
these metadata do not establish minimum ISA/kernel/libc compatibility. Both retain
PT_INTERP `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`,
the checkout/Nix RUNPATH and existing native NEEDED libraries. Host interpreter
inventories for both resolve entirely within the unchanged captured **21-path**
application closure. Not static, FHS-portable or independent of the Nix closure.
The preceding generic compiler/source-policy limits still apply: not every linked
byte or precompiled dependency is rebuilt by `BLOOD_CPU`.

### Unchanged full fixture, one fresh guest

Used repository `interop/cli-installed-vm.nix` directly, not the preceding
copy-prefix-only scratch expression or shortened Python. Dry-run and build ran
inside the same bwrap `--unshare-net` wrapper as the dev build, with cached Nix
on PATH. Exact inner commands (both exit 0):

```sh
nix build --offline --impure --dry-run --file blood-client/interop/cli-installed-vm.nix \
  --argstr first "$OUT/nanosync-generic-dev" --argstr second "$OUT/nanosync-generic" \
  --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" \
  --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result"
# Identical command without --dry-run builds the VM.
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
```

Only ten local payload/configuration/launcher derivations built offline, no new
tool/dependency fetch. VM `/nix/store/rvipnni8v61dkq16azly5k7i8l8n30ya-nixos-vm`;
payload `/nix/store/n7bd4n6yis6pvb9nyi771gpkg0x97qyy-nanosync-cli-installed-verification`.
All **447 guest store paths** and pinned Blood/readelf/QEMU passed
`nix-store --verify-path` before launch. Existing controller/shim reused
byte-identically from the preceding generic experiment. They replace exactly one
`-machine accel=kvm:tcg -cpu max` sequence only in the scratch launcher.

One actual launch, QEMU **11.1.1**, **`-machine accel=tcg -cpu SandyBridge-v1
-nic none`**, 2048 MiB, two CPUs, nographic, monitor none. Expanded final argv is
retained in `qemu-argv.json` and `actual-argv.sh.txt`; no duplicate CPU option or
feature masking. Launcher bwrap `--unshare-net`, stdin `/dev/null`. Both observed
CPU flag lists agree: **AVX present, AVX2 absent**, not inferred from the model.
Guest UID 1000, sentinel, loopback-only, absent host home, no 9p/virtiofs and
read-only captured EROFS store assertions passed. No shares beyond the captured
store image, persistent disk, public runtime networking, auth or real secrets.

### Exact checks and guard outcomes

**46 child records = 13 installer + 24 installed CLI + 7 copied-prefix CLI + 2
linker inspections**; 53 decoded JSON records including CPU/isolation metadata.
The actual unchanged `build/install.sh` ran using the existing file-only curl
substitute: synthetic v0.0.1/dev and v0.0.2/optimized tags, not public downloads.
First asset requested twice, second three times; retrieval allowlist/counts pass.

| Case | Observed and asserted |
| --- | --- |
| First install, owned rerun, distinct-build update | Exit 0, correct dev/dev/optimized bytes, exact three-line receipt (destination, tag, digest), receipt 0600, installed ELF 0755 |
| Runtime after those successes and adoption | Four sets of six exact help/error/noninteractive exit/stdout/stderr checks: **24**, exercising both distinct generic ELFs |
| Downgrade; invalid checksum | Exit 1, dedicated diagnostics, prior bytes/receipt preserved |
| Tampered destination; malformed receipt | Exit 1 even with adoption/no-verify flags, respective tampered state preserved |
| Receipt with missing destination | Exit 1, absence and receipt preserved |
| Unknown PATH; Nix-looking PATH | Exit 1, dedicated provenance/Nix diagnostics, existing files/receipt preserved |
| Destination symlink | Exit 1, exact symlink diagnostic, link and ordinary optimized target bytes preserved |
| Receipt-less manual file | Default exit 1 with ownership diagnostic; explicit adoption exit 0, unknown-previous-version warning, exact optimized receipt/bytes/modes and six runtime checks |

All nine refusals have **empty stdout and exact dedicated stderr**, rechecked
against captured records in `verify-results.py`/`final-verification.json`.
Unchanged fixture assertions also check no installer locks/stages after every
call, exact receipt and binary state, no client config or `.nanosync` state.
Receipts are asserted in-guest, not independently recovered after teardown.
Copied-prefix `--version` returns expected unsupported-option exit 2 (not a
version-support claim); six further exact CLI checks pass with prefix-only PATH,
disposable HOME/XDG, absent fallback and outside-source CWD. `ldd` and explicit
interpreter `--list` exit 0, identical resolved sets within the captured closure,
no missing libraries. No live server/client/sync/state migration workflow.

### Teardown, collection and independent-review boundary

Full fixture emitted `PASS`, `CLEANED: /tmp/ns-cli-install with spaces-o3doz_8g`,
`CLEANED INPUTS: /tmp/ns-cli-inputs-65iajk_9`, then final `T41 PASS` with copied
CLI/prefix/work removed. Guest powered off. Controller child **1616323** exited
**0**, waited/reaped, `/proc/1616323` absent, no timeout. Entire owned
`runtime-wozi3c3s`, including disks/store image, removed and absence asserted;
zero owned runtime directories and scoped QEMU survivors. OUT-local result link
removed; no persistent installation/profile/GC policy or host permissions/services
changed. Inactive ordinary build caches/Nix outputs remain.

Initial host-side collection failed an overbroad `runtime-*` absence assertion:
it matched retained **`runtime-paths.json`**, not a runtime directory. A saved
rerun reproduced that collection-only assertion; corrected the scratch collector
to test directories, then collection passed. No second guest, guest guard change
or installer retry. No guest blocker/failure was observed. Scratch syntax and
assert-based collector checks passed. Codehygiene was run only on the scratch
collector; wrapped its long lines, retained two layout findings on ordinary
comprehension indentation rather than adding abstractions. Installed 0.5.0
advertises 0.8.0; no update installed. This is not a broader test/lint claim.

Retained source snapshot, provenance/hash verification, build/VM logs, input ELFs,
ABI/loader inventories, unchanged fixture snapshots, controller/shim, actual argv,
console/decoded records/CPU flags, cleanup and final verification are covered by
OUT `hashes.txt` for **t41's independent command/ABI/cleanup review**, not a claim
that review has already occurred. Prior retained experiment remains untouched.
No agents, goals, staging, commit or push; no dependencies/tools/pins, runtime,
installer, production/default build flag or host configuration edits.

**Not established:** portable release artifacts, user CPU policy, qemu64/Nehalem
success, minimum ABI/CPU, AVX2 fault cause, actual hardware/distro compatibility,
cross-version real state, other platforms or production readiness. This is only
Nix-backed generic Linux CLI installer evidence; synthetic tags distinguish build
profiles of unchanged source, not released versions. No broad suite run.

After t41 collection, remove only this inactive OUT and locator:

```sh
rm -rf -- /tmp/ns-cli-generic-installer.jM6cJX22
rm -- /tmp/ns-cli-generic-installer-current
```

## Bounded documented generic-CPU experiment at `aa2c1e9`

**Scratch optimized CLI passed seven copied-prefix checks and two loader checks
in one networkless SandyBridge-v1 guest. No installer run. Implementing-agent
evidence, awaiting t41's independent command/ABI/teardown verification.** This
is not a minimum CPU, AVX2 fault-cause, distribution or release-portability claim.

Started clean at `aa2c1e95c6cb4658d4cd4a135e58f93aec1aba4f`, equal to supplied
local `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` returned
`Already up to date`. No fetch; no claim of independently refreshed origin.
Read the preceding exact-identical-artifact matrix below: pre-AVX Nehalem and
AVX-present/AVX2-absent SandyBridge failed; Haswell passed. Those observations
remain unchanged. This experiment rebuilds, so its new bytes are NOT another
exact-identical-artifact matrix row.

### Supported option, not an invented flag

Pinned executable:
`/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood`, reporting
`blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)`.
Loaded the Blood skill and inspected installed `blood build --help`,
`blood --help-all`, and `blood guide perf`. Build help offers `--target TRIPLE`,
**not `--cpu`**. Installed `guide perf` explicitly documents `BLOOD_CPU=generic`
for older CPUs, alongside native/named CPU choices. Used that supported setting
only on the scratch build command, not as a global shell/default override.

Official source was already cached in bare repository
`~/.cache/blood/v1/pkgs/git/a948e0a4bcb56f2d5d34c30dcbf9486f04fd9b066d1fc6bfe72ab50f6a1551a6.git`,
whose origin is `https://github.com/anomalyco/blood.git`. Inspected with
`git --git-dir=... show refs/tags/v0.0.23:PATH` and `git ... grep` (no fetch).
Tag resolves to `f3fc22cb0beab5bef698feaf274a7d472deb61af`. This is release-tag
source evidence, not a claim that the executable's reported `#304e45c1` is that
Git commit: `304e45c1^{commit}` is not an object in this cache. Installed help
independently establishes the option in the actual pinned executable.

Source policy and limits:

- `README.md` documents `BLOOD_CPU=generic` for older CPUs.
- `compiler/emit/cc/flags.blood`, `emit_cc_cpu_flag_for`: generic omits the normal
  `-march=x86-64-v3`; it does **not** emit `-march=generic`. Release policy remains
  `-O3`; ordinary executable LTO defaults off (`drive_core/link_policy.blood`).
- `compiler/emit/cc/stage.blood`: in-process LLVM options default to CPU
  `x86-64` when no explicit CPU flag is present. CPU-sensitive identity/cache
  policy is implemented in the compiler; no cache bypass or binary modification.
- `compiler/emit/native/flags.blood`: package `c_sources` inherit CPU flags from
  the compiler identity unless they explicitly specify their own. Generic omits
  the CPU flag here too. Current CLI, HTTP-curl, SQLite and sync-native manifests
  declare C sources, with no explicit CPU flags.
- This does **not** rebuild the Blood compiler, bundled precompiled components,
  Nix Clang/LLVM/linker, glibc/crt, shared libraries or static QuickJS regexp
  archive. In particular the unchanged Nix regexp derivation uses `$CC -O2
  -fPIC`, independently of `BLOOD_CPU`. No assertion that every linked byte was
  rebuilt for baseline ISA or that any prebuilt component honors this setting.

These are documented/source-derived policies, not a captured trace of every
internal compiler/linker subprocess. Exact user-supplied build arguments follow;
no additional ISA/target/optimization/LTO/linker flag was supplied.

### One scratch build, unchanged source/pins/release mode

Private retained OUT: `/tmp/ns-cli-cpu-portability.Yag1c4p0` (0700), locator
`/tmp/ns-cli-cpu-portability-current`.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
cd blood-client
BLOOD_CPU=generic nix develop --offline path:. --command \
  blood build nanosync_cli.main -o /tmp/ns-cli-cpu-portability.Yag1c4p0/nanosync-generic
```

Exit **0**. No `--dev`, explicit `--target`, `--opt`, `--lto` or pin changes.
Unchanged cached shell selects Clang **21.1.8** via
`/nix/store/2msw5nclhpsm80z65dqmjiv8kkras989-clang-wrapper-21.1.8/bin/clang`;
exact CPATH/LIBRARY_PATH retained in `toolchain.log`. No application source edits.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| New generic optimized CLI, executed | 5409120 | `abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a` |
| Retained ordinary optimized control, hash only, NOT executed this run | 5396832 | `9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e` |

Cached GNU readelf (`/nix/store/1r4l0ml67smnxb4abbym0mhl3m8bfzg6-binutils-2.46/bin/readelf`)
ran `-h -l -d -n -V` on the new artifact. ELF64 little-endian x86-64 PIE,
Linux ABI note **3.10.0**, GNU ISA property **x86-64-baseline**; direct GLIBC
versions through **2.42**, plus OPENSSL_3.0.0 and CURL_OPENSSL_4. These metadata
are not an exhaustive ISA/OS compatibility contract. PT_INTERP remains
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
DT_NEEDED: libm, libllhttp.so.9.4, libpthread, libcrypto.so.3, libsqlite3.so,
libcurl.so.4, libunistring.so.5, libc. Exact RUNPATH retained in `abi-generic.log`:
checkout `blood-client/outputs/out/lib` followed by the existing Nix unistring,
OpenSSL, SQLite, curl, llhttp, glibc and GCC library directories. Not a static or
FHS-portable artifact. Host loader inventory resolved entirely inside the existing
21-path application closure; the guest independently checked it again.

### Small existing copy-prefix harness; one owned networkless guest

Scratch `guest.nix` copies existing `interop/cli-installed-vm.nix`, changing only
source references to absolute checkout paths and the guest Python reference to
the scratch copy. Scratch Python retains existing isolation, digest, seven CLI,
ldd/loader and cleanup assertions; deletes only the installer-exercise block
and changes the final message to say no installer calls (`harness.diff`). The
ordinary optimized control fills the unused `first` payload slot; the new binary
fills `second`. No control execution or installer behavior claim.

Normal offline Nix evaluation/build, not a guest-image patch or injection:

```sh
nix build --offline --impure --out-link /tmp/ns-cli-cpu-portability.Yag1c4p0/result --expr 'import /tmp/ns-cli-cpu-portability.Yag1c4p0/guest.nix { first = /tmp/ns-cli-cpu-portability.Yag1c4p0/nanosync-release; second = /tmp/ns-cli-cpu-portability.Yag1c4p0/nanosync-generic; closureManifest = /tmp/ns-cli-cpu-portability.Yag1c4p0/closure.json; runtimePaths = (builtins.fromJSON (builtins.readFile /tmp/ns-cli-cpu-portability.Yag1c4p0/closure.json)).closure; }'
python3 /tmp/ns-cli-cpu-portability.Yag1c4p0/run-vm.py \
  > /tmp/ns-cli-cpu-portability.Yag1c4p0/controller.log 2>&1
```

Dry run first: ten local payload/service/configuration/launcher derivations,
no missing dependency fetch. Build succeeded offline; cached kernel/initrd,
Python, QEMU and runtime tooling unchanged. VM output
`/nix/store/y0085jfg5ff0qka3rgzjnplpmmfpl2y9-nixos-vm`. All **447** guest paths,
resolved launcher and QEMU passed `nix-store --verify-path` before launch.
Scratch controller and exec shim are byte-identical to the preceding owned
SandyBridge controller/shim; they replace only the scratch launcher's default
CPU sequence. Syntax parsing passed; scratch harness codehygiene has no squiggles.

Actual expanded argv retained in `qemu-argv.json` and `actual-argv.sh.txt`:
QEMU **11.1.1**, **`-machine accel=tcg -cpu SandyBridge-v1 -nic none`**,
2048 MiB, two CPUs, nographic, monitor none. Controller bwrap `--unshare-net`,
stdin `/dev/null`. Guest boot reached verifier UID 1000; sentinel, loopback-only,
absent host home, no 9p/virtiofs, read-only captured EROFS store assertions passed.
Both actual CPU flag lists match the preceding SandyBridge run: **AVX present,
AVX2 absent** (`guest-cpuinfo.txt`), not inferred from the model name.

Copied actual new CLI mode 0755 to `/home/verifier/installed prefix/bin/nanosync`;
matching SHA-256 asserted; outside-source CWD, prefix-only PATH, disposable HOME/
XDG, absent legacy fallback. Observed results:

- `--version`: expected exit **2**, exact unsupported-option stdout, empty stderr.
- Root help, client help with JSON flag, human/JSON invalid-option errors,
  human/JSON noninteractive missing-server-URL errors: all **six** exact checks pass.
- `ldd` and explicit interpreter `--list`: exit **0**, no missing library; resolved
  path sets match and belong to the unchanged captured application closure.
- **Seven CLI children, two loader children, zero installer calls. No first failure.**
  Final `T41 PASS` observed. No live sync/server/credentials/network workflow.

### Teardown and independent collection boundary

Guest removed copied CLI, prefix and work directory and emitted final owned-files
removed PASS, then powered off. Controller child **1603100** exited **0**, was
waited/reaped, `/proc/1603100` absent; no timeout. Entire owned
`runtime-isfxmnku` including guest disks/store image removed; absence asserted.
Scoped `/proc` scan found zero owned QEMU survivors; no owned runtime directories
remain. OUT-local result link removed; no host installation, activation, profile,
permission or GC policy change. Ordinary build caches and inactive Nix outputs
remain, as with the existing build workflow.

Retained logs, scripts, source-policy extracts, argv, ABI, hashes, CPU info and
`final-verification.json` are in OUT for **t41 to independently verify**, not
an assertion that independent review has already happened. `hashes.txt` covers
these retained files. Only this repository evidence document changes. No agents,
goals, staging, commit/push, download/install, public runtime networking, binary
patching/disassembly, ptrace or crash probe. No production flag/default, compiler,
vendor/toolchain pin or host configuration changes. No other CPU experiment or
milestone; no broad test suite. **Do not extrapolate a minimum CPU or earlier
SIGILL/AVX2 cause from this successful bounded generic build.**

After independent collection, remove only this inactive OUT and locator:

```sh
rm -rf -- /tmp/ns-cli-cpu-portability.Yag1c4p0
rm -- /tmp/ns-cli-cpu-portability-current
```

## t41 — exact retained artifacts in one `SandyBridge-v1` guest at `3de10ee`

**Negative CLI Linux install smoke: AVX present / AVX2 absent observed; first
copied CLI exits SIGILL. No CLI or installer PASS. Implementing-agent evidence;
parent independently verifies.** Started clean at
`3de10ee118afe167c4f0aa0028f00265f94ab3af`, identical to supplied local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported
`Already up to date`. No fetch: latest origin means the supplied local ref, not
an independently refreshed remote. Read the latest Nehalem-v1 negative and
Haswell-v1 pass reports below. This is one separate named-model observation,
not an AVX2 requirement, CPU floor or fault-cause determination.

### Exact cached inputs and unchanged harness

Owned retained OUT: **`/tmp/ns-cli-t41-sandybridge.gcted1r_`**, mode 0700;
locator `/tmp/ns-cli-t41-sandybridge-path`. Required binaries and captured
21-path application closure came from **`/tmp/ns-cli-t41-nehalem.pEosAz`**.
Its entire `hashes.txt` passed before copying:

| Input | Bytes | SHA-256 |
| --- | ---: | --- |
| dev / first, not executed | 11515080 | `0159d381027fb3164831663dd49525ebb7853d01fcab0650dbb9a86d8476beb5` |
| optimized / second, executed | 5396832 | `9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e` |

A preliminary full Haswell manifest check found only its two redundant binary
copies absent; every other listed record, including both controller scripts,
verified. Those copies are not the requested inputs: the required Nehalem copies
and cached payload both exist and match the exact digests above. Both verification
logs are retained; no missing required tool/cache or substituted artifact.

Reused cached VM `/nix/store/gl529j9fq15f3sm6p99kcg86nsamqz03-nixos-vm` and
payload `/nix/store/vmp3m8rb6wwaq8ph7iy983wvh98ih72l-nanosync-cli-installed-verification`.
Its first/second/closure match retained inputs byte-for-byte; installer, installer
Python fixture, help fixture and cached guest Python harness match checkout.
Git diff from `fe5ff02` to starting HEAD contains only this evidence document:
no intervening runtime/build/installer/harness/config source change. All 447
cached guest paths, VM, resolved launcher and pinned QEMU passed
`nix-store --verify-path`. No CLI, payload, VM or tooling build/download.
QEMU **11.1.1** locally lists the exact **SandyBridge-v1** model.

Copied the retained Haswell controller/shim, changing only the one
`Haswell-v1` literal in each to `SandyBridge-v1`; syntax parsing passed. The
controller asserts and replaces the one default `-machine accel=kvm:tcg -cpu max`
sequence only in its owned scratch launcher. Default launcher bytes still match
Haswell's retained original. No guest/installer harness or default change.

### One isolated launch, actual argv and observed flags

Exactly one launch:

```sh
python3 /tmp/ns-cli-t41-sandybridge.gcted1r_/run-vm.py \
  > /tmp/ns-cli-t41-sandybridge.gcted1r_/controller.log 2>&1
```

`qemu-argv.json` retains the complete actual expanded argv; `actual-argv.sh.txt`
is its shell-quoted rendering. Shim asserted a single CPU option,
**`-machine accel=tcg -cpu SandyBridge-v1`**, and **`-nic none`**, then execed
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64`.
Other settings: 2048 MiB, two CPUs, existing virtio devices, q35/smm,
`-nographic -monitor none`; ephemeral image `runtime-0awod_zz/store.img`.
Kernel/system/initrd/registration paths match Nehalem and Haswell. `launch.json`
records bwrap `--unshare-net`, stdin `/dev/null` and the exact controller env.
No host/checkout/store share into the guest. Sentinel, verifier UID 1000,
loopback-only, absent host home, no 9p/virtiofs and read-only EROFS captured-store
assertions passed before CLI execution.

Both actual `/proc/cpuinfo` records report matching flags:

```text
fpu de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx rdtscp lm constant_tsc rep_good nopl xtopology cpuid pni pclmulqdq ssse3 cx16 sse4_1 sse4_2 x2apic popcnt aes xsave avx hypervisor lahf_lm pti xsaveopt arat
```

**AVX present and AVX2 absent is established for this guest**, not inferred from
its model name. Full CPU info and decoded records are retained.

### Exact first failure; no continuation

The unchanged harness digest-checked and copied the optimized ELF mode 0755 to
`/home/verifier/installed prefix/bin/nanosync`; outside-source CWD, prefix-only
PATH, disposable HOME/XDG and absent legacy fallback. Exactly one CLI child:

```json
{"argv":["/home/verifier/installed prefix/bin/nanosync","--version"],"exit":-4,"stdout":"","stderr":"blood crash: SIGILL (signal 4) addr=0x5d6995d80ad8\n"}
```

This is the ordinary child's captured stderr, not added instrumentation. No
address interpretation or crash introspection was performed. The first gate
expected exit 2, exact unsupported-option stdout and empty stderr; instead Python
reported **-4 = SIGILL**. Stopped there, with **zero help/error/noninteractive
checks, zero ldd/loader checks and zero installer calls**. No retry, diagnostic
child, memory/disassembly/core profiling or new instrumentation. No attribution
to CLI code, loader or native dependency, and no assertion that CLI main ran.

### Teardown and parent collection

Guest `finally` removed copied CLI and prefix, then `work.rmdir()` failed with
`Directory not empty`. Residual contents were not inspected or collected; no
claim of complete in-guest file cleanup or residual-file identity. Existing
service powered the guest off. Controller child **1592639** exited **0**, was
waited/reaped, `/proc/1592639` absent, no timeout; exit 0 is not fixture success.
Entire owned `runtime-0awod_zz`, including guest filesystem/store image and
residual files, was removed and absence asserted. Scoped `/proc` check found
zero owned QEMU survivors; zero owned runtime directories remain. OUT-local
result link removed; no persistent install, profile or GC-root policy change.

Final artifact/closure bytes and controller-only CPU substitution were rechecked.
`final-verification.json` records source hashes, observed flag assertions,
first-child count and teardown. `hashes.txt` covers retained artifact copies,
closure, scripts, launchers, complete argv, console, CPU info, guest records and
verification logs for independent parent verification. Prior evidence untouched.
After parent collection, remove only this inactive OUT and locator:

```sh
rm -rf -- /tmp/ns-cli-t41-sandybridge.gcted1r_
rm -- /tmp/ns-cli-t41-sandybridge-path
```

Only this evidence document changes. No agents, goals, staging, commit, push,
credentials, application networking, tool download, dependency/runtime/default,
host configuration or other milestone change. No general suite run or actual
hardware/distro/release compatibility claim. **This does not establish an AVX2
requirement, minimum CPU or failure cause.**

## t41 — exact retained artifacts in one `Haswell-v1` guest at `1454824`

**Bounded CLI Linux install checks PASS; implementing-agent evidence, parent
independently verifies.** Started with clean worktree/index at
`1454824d007982139317ec76cc81f62fd829af26`, identical to supplied local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported
`Already up to date`. No fetch/public network; latest origin means that supplied
local ref, not a refreshed remote observation. Read the Nehalem-v1 and both
qemu64 negative reports below. No inference about their failure cause follows
from this separate successful named-model run.

### Exact cached inputs; no rebuild

Private retained OUT: **`/tmp/ns-cli-t41-haswell.5n2sk9z5`**, mode 0700;
locator `/tmp/ns-cli-t41-haswell-path`. Reused exactly the two verified artifacts
and 21-path application closure from **`/tmp/ns-cli-t41-nehalem.pEosAz`**:

| Input | Bytes | SHA-256 |
| --- | ---: | --- |
| dev / first | 11515080 | `0159d381027fb3164831663dd49525ebb7853d01fcab0650dbb9a86d8476beb5` |
| optimized / second | 5396832 | `9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e` |

All preceding `hashes.txt` entries passed `sha256sum -c` before copying. Git diff
from that run's `fe5ff02` to HEAD contains **only this evidence document**:
runtime/build/installer/harness/config source is unchanged. Cached VM payload
`/nix/store/vmp3m8rb6wwaq8ph7iy983wvh98ih72l-nanosync-cli-installed-verification`
first/second/closure bytes match the retained files exactly; its installer,
Python fixture and help fixture match checkout bytes. Cached guest Python harness
also matches checkout bytes. No CLI, payload or VM build was performed.

Reused cached VM `/nix/store/gl529j9fq15f3sm6p99kcg86nsamqz03-nixos-vm`.
The prior local `result` link was absent, but the exact cached VM exists; created
only a new OUT-local result link. All **447 guest paths**, VM output, resolved
launcher and pinned QEMU passed `nix-store --verify-path`. QEMU **11.1.1** locally
lists **Haswell-v1**, `Intel Core Processor (Haswell)`; no alias or feature masks.
Initial preflight suffix matching also selected the sentinel alongside the
payload and failed its uniqueness assertion; corrected to the exact cached
payload path before copying or launching. No missing cache/tool or extra launch.

### One launch and actual observed CPU

Existing networkless controller and exec shim were copied unchanged except for
literal **Nehalem-v1 → Haswell-v1** in their test-only CPU override/assertion.
Both syntax-compiled before launch. Default cached launcher bytes match the
preceding retained launcher. Controller asserts one default
`-machine accel=kvm:tcg -cpu max` sequence and replaces it only in its owned
scratch launcher with **`-machine accel=tcg -cpu Haswell-v1`**. Shim asserts one
CPU option, TCG and **`-nic none`**, records actual expanded argv, then execs the
same pinned QEMU:
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64`.

Exactly one launch:

```sh
python3 /tmp/ns-cli-t41-haswell.5n2sk9z5/run-vm.py \
  > /tmp/ns-cli-t41-haswell.5n2sk9z5/controller.log 2>&1
```

`qemu-argv.json` records the **complete actual argv**, including append as one
argument; `actual-argv.sh.txt` is its shell-quoted rendering. Launch used 2048 MiB,
two CPUs, existing virtio devices, q35/smm, `-nographic -monitor none`, and ephemeral
`runtime-bgwl4n6s/store.img`. Same kernel/system/initrd/registration paths as the
Nehalem run. `launch.json` retains bwrap `--unshare-net`, stdin `/dev/null`, and
exact controller environment. No host/checkout/store share into the guest.
Guest sentinel, UID 1000, loopback-only, absent host home, no 9p/virtiofs and
read-only EROFS captured-store assertions passed. Both CPU flag lists match:

```text
fpu de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx rdtscp lm rep_good nopl xtopology cpuid pni pclmulqdq ssse3 fma cx16 sse4_1 sse4_2 x2apic movbe popcnt aes xsave avx f16c rdrand hypervisor lahf_lm abm pti fsgsbase bmi1 avx2 smep bmi2 erms xsaveopt arat
```

**AVX and AVX2 observed**, not inferred from model name. Full `/proc/cpuinfo`
is retained in `guest-cpuinfo.txt` and decoded guest records.

### Exact unchanged checks reached

- Digest-checked optimized ELF copied mode 0755 to
  `/home/verifier/installed prefix/bin/nanosync`, outside-source CWD,
  prefix-only PATH, disposable HOME/XDG, absent legacy fallback.
- `--version` returned expected exit **2**, exact unsupported-option stdout and
  empty stderr (not SIGILL). Six further exact copied-prefix checks passed:
  top-level help; client help with JSON flag; human/JSON invalid option; human/JSON
  missing server URL with `--non-interactive`. Exact streams/exits asserted.
- `ldd` and explicit interpreter `--list` both succeeded, no missing entries;
  resolved path sets matched and belonged to captured application closure.
- Unchanged offline installer fixture completed **13 calls: four successes and
  nine refusals**; **24 installed help/error/noninteractive checks**, covering both
  distinct dev/optimized bytes. First install, owned rerun, update and manual
  adoption passed; downgrade/checksum/tamper/malformed receipt/missing destination/
  unknown PATH/Nix PATH/symlink/unknown ownership refusals preserved asserted state.
  Installed bytes, mode 0755, exact receipt and mode 0600 were checked.
- **31 CLI invocations total = 7 copied-prefix + 24 installed**, plus the two
  linker inventory commands. No first failure; final `T41 PASS` observed.
  Synthetic tags v0.0.1/v0.0.2 and in-guest file-only curl substitute; URL strings
  in retrieval logs are fixture assertions, **not public network requests**.

### Full scoped teardown and collection

Guest emitted `CLEANED` installer scratch and `CLEANED INPUTS` markers, removed
copied CLI/prefix/work directory and emitted the final owned-files-removed PASS.
Existing service powered off guest. Controller child **1591711** exited **0**,
was waited/reaped, `/proc/1591711` absent, no timeout. Entire owned
`runtime-bgwl4n6s`, including image and exchange/temp directories, was removed;
absence asserted. Final scoped `/proc` scan found **zero owned QEMU survivors**;
zero owned runtime directories remain. OUT-local result link removed after use;
no profile, GC-root policy or persistent install created. Prior evidence untouched.

Retained scripts, exact artifact copies/closure, verification logs, default/test
launchers, expanded argv/env, console/decoded guest records/CPU info, summary and
final-verification JSON are covered by `hashes.txt`. Parent verifies before
integration. After collection, remove only this inactive OUT and locator:

```sh
rm -rf -- /tmp/ns-cli-t41-haswell.5n2sk9z5
rm -- /tmp/ns-cli-t41-haswell-path
```

No ptrace, disassembly, fault introspection, core profiling, dependency/download,
host configuration/permission/runtime change, credentials, agents, goals, staging,
commit or push. Only this evidence document changes. No platform floor or fault
cause, distro, portability, physical-device, general-availability or release-parity
claim; broader/live workflows and general suites were not tested.

## t41 — one normal pre-AVX `Nehalem-v1` guest at `fe5ff02`

**Negative compatibility smoke: guest boots; copied CLI exits SIGILL. No CLI or
installer PASS. Implementing-agent evidence; parent independently verifies.**
Started with clean worktree/index at `fe5ff0283e740c602d6b06dc4ae0232d49768141`,
identical to supplied local `origin/blood-rewrite`; `git merge --ff-only
origin/blood-rewrite` reported `Already up to date`. No fetch/public network;
latest origin here means that supplied ref, not a refreshed remote observation.
Read both preceding qemu64 negative/fresh-artifact records and the existing
installed VM/installer fixtures. This is a separate ordinary compatibility run,
not continuation of the preceding diagnostic probe.

### Cached tools, fresh artifacts and commands

Owned retained evidence: **`/tmp/ns-cli-t41-nehalem.pEosAz`**, mode 0700; locator
`/tmp/ns-cli-t41-nehalem-path`. Cached QEMU **11.1.1** explicitly lists
`Nehalem-v1` as `Intel Core i7 9xx (Nehalem Class Core i7)`; no alias/equivalent
was needed. All 447 preceding guest paths, pinned Blood, QEMU and readelf package
passed `nix-store --verify-path`. No missing tool/cache, install or download.
Unchanged pinned project shell and captured 21-path application closure reused.

Fresh build commands, from checkout root, executed within bwrap's network
namespace (not merely Nix offline mode):

```sh
OUT=/tmp/ns-cli-t41-nehalem.pEosAz
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /bin/bash -c '
  set -eu
  export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
  blood --version
  cd blood-client
  nix develop --offline path:. --command blood build nanosync_cli.main --dev -o "$1/nanosync-dev"
  nix develop --offline path:. --command blood build nanosync_cli.main -o "$1/nanosync-release"
  ' bash "$OUT" > "$OUT/build.log" 2>&1
```

Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**. No target/CPU override.

| Fresh input | Bytes | SHA-256 |
| --- | ---: | --- |
| dev (`first`, not executed) | 11515080 | `0159d381027fb3164831663dd49525ebb7853d01fcab0650dbb9a86d8476beb5` |
| optimized (`second`, executed) | 5396832 | `9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e` |

Optimized bytes match the preceding fresh d20b219 build, despite this being a
new build invocation at fe5ff02 (intervening evidence-only change). Both ELF
inventories were captured with cached GNU binutils **2.46** `readelf -hlnWdV`:
ELF64 little-endian x86-64 PIE, Linux ABI note **3.10.0**, **x86-64-baseline**
property, direct GLIBC versions through **2.42**, `GLIBC_ABI_DT_RELR`. Interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
unchanged checkout/Nix RUNPATH, native NEEDED entries and matched Nix closure.
These metadata do not establish a CPU/kernel/libc floor or portable release ABI.

VM dry-run and build used the **unchanged** repository expression and Python
harness, not the previous scratch diagnostic. Both commands ran inside the same
bwrap network isolation with cached Nix on PATH:

```sh
nix build --offline --impure --dry-run --file blood-client/interop/cli-installed-vm.nix \
  --argstr first "$OUT/nanosync-dev" --argstr second "$OUT/nanosync-release" \
  --arg runtimePaths "builtins.fromJSON (builtins.readFile $OUT/runtime-paths.json)" \
  --argstr closureManifest "$OUT/closure.json" --out-link "$OUT/result"
# Same command without --dry-run builds the VM; separate logs retained.
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
```

VM output `/nix/store/gl529j9fq15f3sm6p99kcg86nsamqz03-nixos-vm`;
all **447 resulting guest paths** separately passed `nix-store --verify-path`.
The existing controller/shim was copied into this owned evidence directory with
only `qemu64-v1` replaced by `Nehalem-v1`. It asserts exactly one default launcher
sequence `-machine accel=kvm:tcg -cpu max`, replaces it only in a scratch launcher
with **`-machine accel=tcg -cpu Nehalem-v1`**, records actual expanded argv through
the shim, then execs the same pinned QEMU. No duplicate CPU option, feature
mask, host/KVM change, fixture or default modification.

### Actual launch, boot and exact first-gate failure

`qemu-argv.json` retains the complete actual argv, including append as one
argument. QEMU path is
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64`.
Actual launch: TCG, `-cpu Nehalem-v1`, `-nic none`, 2048 MiB, two CPUs,
`-name nanosync-cli-installed-test`, existing virtio devices, ephemeral raw
`runtime-rabv9o9r/store.img`, `-nographic`, q35/smm, `-monitor none`.
Kernel/system path is
`/nix/store/bw8v7h979r72yxizpxp7qbnq1a9j8pnn-nixos-system-nanosync-cli-installed-test-26.11pre-git`;
initrd remains Linux **6.18.54**. Launcher itself ran through bwrap
`--unshare-net`, stdin `/dev/null`; `launch.json` preserves exact environment.

Guest booted; Python **3.14.7**, verifier UID **1000**, sentinel, loopback-only,
absent host home, no 9p/virtiofs, and read-only EROFS captured-store assertions
passed. No host-store/checkout share, credentials, public application networking,
application services, enrollment or real jobs. Broader host visibility during
image construction is not guest access. Both guest CPU records identify
GenuineIntel family 6/model 26/stepping 3; observed flags are identical:

```text
fpu de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx lm constant_tsc rep_good nopl xtopology cpuid pni ssse3 cx16 sse4_1 sse4_2 popcnt hypervisor lahf_lm pti
```

**No AVX flags observed.** This is an emulated named model, not actual hardware
or proof of an ISA support boundary. Guest digest-checked and copied optimized
ELF mode 0755 to `/home/verifier/installed prefix/bin/nanosync`, CWD
`/home/verifier/outside source`, prefix-only PATH, disposable HOME/XDG,
`TERM=dumb`, `NO_COLOR=1`, absent legacy fallback. Exactly **one** CLI child:

```json
{"argv":["/home/verifier/installed prefix/bin/nanosync","--version"],"exit":-4,"stdout":"","stderr":""}
```

The unchanged first gate expected exit **2**, stdout exactly
`Error [INVALID_INPUT]: error: unknown option '--version'\nRun nanosync --help to see available commands and flags.\n`,
and empty stderr. Instead Python reported **-4 = SIGILL** with no output.
Stopped there: **zero help/error/noninteractive smoke checks, zero ldd/loader
checks, zero installer invocations**. Dev ELF was built/staged but not run.
No retry, diagnostic child, ptrace, disassembly, process mapping, fault
instrumentation, core/crash-dump collection or host/runtime alterations.
No inference about instruction/module, loader success or CLI main being reached.
The earlier `qemu64-v1` failures remain separate historical negative evidence;
this adds only a negative for this named emulated model and exact closure.

### Teardown and parent collection

Guest finally removed the copied CLI and prefix; `work.rmdir()` then failed with
`Directory not empty`. Contents were not inspected or retained: no claim about
residual-file identity or complete in-guest cleanup. Existing service powered
off the guest. Controller child **1590910** was waited/reaped, QEMU/launcher
exit **0**, no timeout; this is **not** a fixture PASS. Entire owned
`runtime-rabv9o9r`, including guest filesystem/store image and residual files,
was removed and absence asserted. Final scoped check found no owned QEMU and no
runtime directory. No VM left running.

Retained build/VM/verification logs, ELF ABI inventories, fresh artifacts,
closure lists, scripts, original/scratch launchers, actual argv, console,
decoded guest records/CPU info, summary, cleanup and final-verification JSON
are covered by `hashes.txt` for parent verification. Scratch controller/shim
syntax compiled before the one launch; CPU/child-count/teardown assertions
passed afterward. No production or fixture edits, general suite/hygiene claim,
agent/goals/staging/commit/push, dependency/default or other milestone change.
Only this documentation changes. After parent collection, remove only owned
inactive evidence and locator:

```sh
rm -rf -- /tmp/ns-cli-t41-nehalem.pEosAz
rm -- /tmp/ns-cli-t41-nehalem-path
```

**Not established:** CLI/installer compatibility success, fault cause, minimum
CPU, actual hardware behavior, release ABI floor, portability, oldest distro/
kernel/glibc, live workflows or any other milestone.

## t41 — current `d20b219` conservative-CPU ABI diagnosis: stopped at module guard

**Fresh-artifact negative control reproduced SIGILL. Attribution is blocked, not
an instruction/module diagnosis or CLI/installer PASS. Implementing-agent evidence;
parent independently verifies.** Started clean at
`d20b2191e83e7b63525851b60986cca7de1ee435`, identical to the supplied local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported
`Already up to date`. No fetch/public network: latest-origin identity here is the
supplied local ref, not a refreshed remote observation. Read the conservative-CPU
negative evidence below, retained controller/shim/closure/launchers in
`/tmp/ns-cli-t41-conservative-cpu.XOawsa`, and installed-VM/build fixtures.
No tasks, goals, agents, staging, commit, push or release.

### Current build and verified cached inputs

Owned retained evidence: **`/tmp/ns-cli-t41-abi.bbh1Ic`**, mode 0700; locator
`/tmp/ns-cli-t41-abi-path`. Built **one fresh optimized current-source artifact**,
not the older `4012474` ELF used by the preceding conservative-CPU experiment:

```sh
OUT=/tmp/ns-cli-t41-abi.bbh1Ic
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /bin/bash -c '
  set -eu
  export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
  blood --version
  cd blood-client
  nix develop --offline path:. --command blood build nanosync_cli.main -o "$1/nanosync-current"
  ' bash "$OUT" > "$OUT/build.log" 2>&1
```

Cached Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**, unchanged pinned
project shell; no dev/target/CPU override or dependency/pin change. Artifact
**5,396,832 bytes**, SHA-256
**`9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e`**.
`readelf -hlnWdV` retains ELF64 little-endian x86-64 PIE, Linux ABI note **3.10.0**,
**x86-64-baseline** property, direct GLIBC versions through **2.42** plus
`GLIBC_ABI_DT_RELR`. Interpreter remains
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Nix/checkout RUNPATH remains unchanged; checkout path is absent in the guest.
No minimum CPU/kernel/glibc/distro claim follows from these ELF notes.

Host interpreter `--list` (not application initialization) confirmed every listed
native path belongs to the same captured **21-path application closure**.
`closure.json`, `runtime-paths.json`, ABI and loader inventories are retained.
All **447 prior guest paths**, pinned Blood, QEMU **11.1.1**, and cached GNU
binutils **2.46** (`/nix/store/1r4l0ml67smnxb4abbym0mhl3m8bfzg6-binutils-2.46`)
passed `nix-store --verify-path`. Cached guest Python **3.14.7** successfully
imported `ctypes`, checked 64-bit `long`, and resolved `ptrace` before launch.
No required tool/cache download or installation; disassembler was verified but
**not used**, because the diagnostic stopped before retaining an address/module.

### One isolated guest and exact differences

Scratch `guest-vm.nix` is the existing installed-VM expression with only absolute
source-path substitutions and `ExecStart` pointing at scratch `guest-probe.py`.
It uses the current artifact for both payload slots; this is **not** a two-build
installer fixture. Original durable VM/installer/Python fixture files are unchanged.
`vm-overrides.json` retains substitutions. Offline network-namespace dry-run/build
needed only **10 generated payload/service/config/closure/launcher derivations**,
not new tools. VM output:
`/nix/store/gsf9y670v4bg5inrb07rrvdsl4s43cyq-nixos-vm`.
All **447 resulting guest store paths** were separately verified before launch.

The retained original controller/shim was reused in the new owned directory,
changing only the controller's result-marker field. Its scratch launcher asserts
and replaces exactly `-machine accel=kvm:tcg -cpu max` with
**`-machine accel=tcg -cpu qemu64-v1`**. Shim asserts one CPU option, TCG and
**`-nic none`**, records actual expanded argv, and execs the same pinned QEMU.
No default/CPU-feature/host-permission change. Remaining actual QEMU options:

```text
-name nanosync-cli-installed-test -m 2048 -smp 2
-device virtio-rng-pci -nic none
-drive file=/tmp/ns-cli-t41-abi.bbh1Ic/runtime-7abjvn2w/store.img,format=raw,id=drive1,if=none,index=1
-device virtio-blk-pci,bootindex=2,drive=drive1 -device virtio-keyboard
-usb -device usb-tablet,bus=usb-bus.0
-object memory-backend-memfd,id=mem0,size=2048M,share=on -machine memory-backend=mem0
-kernel /nix/store/7ic1g30wighhz7w13p9xhp0s4x7xxf5f-nixos-system-nanosync-cli-installed-test-26.11pre-git/kernel
-initrd /nix/store/pv9n2zjvxd5c6z3p6asf5rwd9brlf56c-initrd-linux-6.18.54/initrd
-append 'root=fstab loglevel=4 net.ifnames=0 lsm=landlock,yama,bpf init=/nix/store/7ic1g30wighhz7w13p9xhp0s4x7xxf5f-nixos-system-nanosync-cli-installed-test-26.11pre-git/init regInfo=/nix/.ro-store/jjdsijiy3716wibli4bgm37zlmxzxkdh-closure-info/registration console=tty0 console=ttyS0,115200n8 '
-nographic -machine q35,smm=on -global driver=cfi.pflash01,property=secure,value=on -monitor none
```

`qemu-argv.json` is authoritative, preserving the append string as one argument.
Compared with the preceding guest, changed payload/probe/system/registration paths
and owned ephemeral image path; same QEMU, CPU, TCG, NIC absence, initrd and device
options. Linux **6.18.54**, verifier UID **1000**, Python **3.14.7** ran.
Both observed CPU flag lists exactly match the retained preceding guest:

```text
fpu de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx lm rep_good nopl xtopology cpuid extd_apicid pni cx16 hypervisor lahf_lm cmp_legacy svm 3dnowprefetch vmmcall
```

Guest assertions confirmed loopback only, absent host home, no 9p/virtiofs mount,
read-only EROFS captured guest store. No host/store/checkout shares, certificates,
credentials, host attach, services under test or real jobs. Build/controller host
visibility is broader for building the closure image, not a guest mount. Launcher
ran inside bwrap `--unshare-net`, with stdin `/dev/null`; only the VM's captured
closure crossed into the guest.

### Ordinary control, single diagnostic child, and exact stop boundary

Guest copied and digest-checked the ELF mode 0755 at
`/home/verifier/installed prefix/bin/nanosync`. CWD
`/home/verifier/outside source`; prefix-only PATH, disposable verifier HOME/XDG,
`TERM=dumb`, `NO_COLOR=1`, absent `NANOSYNC_LEGACY_CLI=/absent/legacy`, same
application environment as the preceding probe. `guest-records.json` records exact
environment. Guest probe set **RLIMIT_CORE=0** for itself and children to prevent
core creation; no coredump service/default/host change. Exactly **two CLI children**:

1. Ordinary uninstrumented `nanosync --version`, Python subprocess wait/reap:
   **exit -4 (SIGILL), empty stdout and stderr**. Expected unsupported-option exit
   2 was not reached; no help/installer checks attempted after this negative control.
2. One no-secret child forked by the guest Python parent, **TRACEME**, self-SIGSTOP,
   parent **EXITKILL** and continue, exec of that exact copied CLI and `--version`,
   expected exec SIGTRAP, continue, then **SIGILL stop**. Same environment/CWD/core
   limit; diagnostic stdio `/dev/null`, unlike captured ordinary control output.
   No attach, fork/clone-following, debugger, core or memory/process-wide dump.

At SIGILL the parent read **only RIP** with x86-64 `PTRACE_PEEKUSER` offset 128,
then selected its containing executable mapping from this child's `/proc/PID/maps`.
The next safety assertion **failed**:

```python
assert module == cli or str(module).startswith("/nix/store/")
```

**Stopped, no retry or guard relaxation. Exact missing requirement:** a validated
containing-module pathname attributable to the copied executable or the captured
application closure, before any instruction-byte read. The scratch probe did not
emit RIP/mapping/path before this assertion, so those values are **not retained**;
there is no evidence to name the rejected path or distinguish a pathname/parser
problem from another mapping identity. Do not infer a module from this failure.
The closure-membership/hash/file-offset checks and two planned 8-byte PEEKTEXT
reads were **not reached**. Thus **no instruction bytes, module, fault offset,
disassembly or exact instruction attribution**. The cached disassembler cannot
supply the missing address evidence. No speculative CPU floor/fix or loader/main
success claim. Capturing the narrowly scoped containing mapping before this guard
and validating its identity would require a separately authorized follow-up;
this run does not broaden observation or guess a path.

The assertion traceback is retained. Guest diagnostic child **689** was killed
with **SIGKILL**, waited/reaped, and `/proc/689` absence asserted by its guest
parent. Guest finally removed the copied CLI, prefix and empty work directory,
with explicit success records. Guest powered off; controller child **1588371**
was waited/reaped, QEMU/launcher exit **0**, no timeout. This is **not** application
success: `diagnosis_complete=false`. Entire owned
`runtime-7abjvn2w`, including VM filesystem/store image, was removed and absence
asserted. Final scoped check found no QEMU referencing this owned evidence path;
no runtime directories remain. Original conservative-CPU evidence was not altered.

### Retained proof and limits

`preflight.json`, build/VM dry-run/build and verification logs, current ELF and
ABI/loader inventories, guest probe/VM expression, controller/shim, default/test
launchers, actual argv/env, console/decoded JSON, CPU info, closure lists, summary,
cleanup and `final-verification.json` remain for parent collection. AST parsing
passed for all three scratch Python scripts; mapping arithmetic has one assert
self-check. No general lint/hygiene/full-suite claim for this scratch-only probe.
Only this durable evidence file changes; no runtime/dependency/installer/default,
host libraries/permissions, production code or test infrastructure changed.

| Retained record | SHA-256 |
| --- | --- |
| guest-probe.py | `51a1c50aa424cd407c0cc9f5061d2240185c37d6ed9e0c9cc028e37d56712d19` |
| console.log | `001ddd9fb701336487574eeaa84307acd149ebf4aa40be54734920a78c8fefa2` |
| qemu-argv.json | `26f72e7bf012e9728aba9331c23c886f621ba08191399c33eab6eaf41415eb2c` |
| guest-cpuinfo.txt | `b1631db1f7f82c544f7ead4fae15c14d33e19390f30c5aa68fcf1548ebc34a0f` |

`hashes.txt` covers the retained regular scratch files. Final `git diff --check`
and empty-index checks are separate from runtime outcome. After independent
collection, remove only this owned inactive evidence and locator:

```sh
rm -rf -- /tmp/ns-cli-t41-abi.bbh1Ic
rm -- /tmp/ns-cli-t41-abi-path
```

**Not established:** faulting instruction/module, conservative-CPU CLI or installer
success, CPU floor, portability, oldest distro/kernel/glibc, physical hardware,
release support, live workflows or another milestone. Current-artifact SIGILL is
confirmed; precise ABI/ISA cause remains unresolved.

## t41 — one conservative-CPU guest at `a35d87d`

**Negative smoke: guest boots; copied CLI process dies with SIGILL. No CLI or
installer PASS. Implementing-agent evidence; parent independently verifies.**
Started with clean worktree/index at `a35d87d488ef04408c83bfbeaf3e4be84f1e88d4`,
identical to local `origin/blood-rewrite`; `git merge --ff-only
origin/blood-rewrite` reported `Already up to date`. No fetch: latest origin means
that supplied local ref, not a refreshed remote observation. Read the existing
`cli-installed-vm.{nix,py}`, complete prior guest installer proof, and CLI
installation/ABI/packaging boundaries above/below, including prior `-cpu max` TCG.
No agents, staging, commit, push or goals.

### Cached inputs and narrowly distinct override

Owned evidence: **`/tmp/ns-cli-t41-conservative-cpu.XOawsa`**, mode 0700.
All 447 prior guest store paths exist (Nix outputs include files, not just
directories). Pinned QEMU **11.1.1** lists **`qemu64-v1`** in its local `-cpu help`;
full listing/version retained. QEMU and original payload passed
`nix-store --verify-path`. No tool/dependency fetched or installed. Existing
nixpkgs GitHub pin remains `c59305bab2065cfecc4944690d9eedbb56f3a9fa`.

Reused byte-identical retained **4012474** Blood **0.0.23 #304e45c1**, store
**#ce5d0f30**, dev/optimized artifacts, **not current-a35d87d rebuilds**:

| Cached input | Bytes | SHA-256 |
| --- | ---: | --- |
| dev (`first`) | 11467760 | `811561ab15eb7deea38bd26c220ec2ae4bdbd0b9c00eedea17fb37159a9461d4` |
| optimized (`second`, executed) | 5376352 | `4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa` |

Source payload: `/nix/store/zam0d9wm9d173azkv1rnawwac3sn8scm-nanosync-cli-installed-verification`.
Both remain ELF64 little-endian x86-64 PIE, Linux ABI note 3.10.0,
x86-64-baseline property; dev unstripped, optimized stripped. Interpreter remains
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Nix/checkout RUNPATH and native dependencies unchanged; prior direct GLIBC through
2.42 plus `GLIBC_ABI_DT_RELR` and stricter matched-closure requirements still
apply. Fresh `readelf -hlnWdV` inventories of these exact store bytes are retained
as `abi-current-{first,second}.log`; original ABI logs/provenance also retained.
No build target/CPU override or portability repair.

Only durable fixture change: one JSON print of `/proc/cpuinfo` after guest
sentinel/UID/HOME checks, flushed before the smoke. No installer/harness guard or
default changed. Offline, network-namespace-isolated Nix dry-run/build needed only
**10 generated payload/service/config/closure/launcher derivations**, no new tools.
Result: `/nix/store/abrjvy8qkx6kry275fl1dknwklh1kg2q-nixos-vm`.

The generated launcher still has `-machine accel=kvm:tcg -cpu max`. Scratch
`run-vm.py` asserts that exact sequence occurs once, copies the launcher, replaces
it **only in the owned copy** with `-machine accel=tcg -cpu qemu64-v1`, and replaces
the QEMU exec with `exec-qemu.py`. That shim asserts the single CPU option, TCG,
and `-nic none`, records the fully expanded argv, then `os.execv`s that same
pinned QEMU. No appended duplicate `-cpu`, production/default change, host KVM
permission change, or alternative VM stack. Original and copied launchers retained.

### Actual final QEMU argv and guest CPU

`qemu-argv.json` is the actual argv at exec, not a proposed launch. Shell display
below preserves its argument values (the append string is one argument):

```sh
/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64 \
  -machine accel=tcg -cpu qemu64-v1 -name nanosync-cli-installed-test \
  -m 2048 -smp 2 -device virtio-rng-pci -nic none \
  -drive file=/tmp/ns-cli-t41-conservative-cpu.XOawsa/runtime-ewkdw6yf/store.img,format=raw,id=drive1,if=none,index=1 \
  -device virtio-blk-pci,bootindex=2,drive=drive1 -device virtio-keyboard \
  -usb -device usb-tablet,bus=usb-bus.0 \
  -object memory-backend-memfd,id=mem0,size=2048M,share=on \
  -machine memory-backend=mem0 \
  -kernel /nix/store/s1l15p60s1lp7sm8cl1ajydag3nbv4r2-nixos-system-nanosync-cli-installed-test-26.11pre-git/kernel \
  -initrd /nix/store/pv9n2zjvxd5c6z3p6asf5rwd9brlf56c-initrd-linux-6.18.54/initrd \
  -append 'root=fstab loglevel=4 net.ifnames=0 lsm=landlock,yama,bpf init=/nix/store/s1l15p60s1lp7sm8cl1ajydag3nbv4r2-nixos-system-nanosync-cli-installed-test-26.11pre-git/init regInfo=/nix/.ro-store/xjghhi3c67dlfssfv3qv0d6vz1w4bi20-closure-info/registration console=tty0 console=ttyS0,115200n8 ' \
  -nographic -machine q35,smm=on \
  -global driver=cfi.pflash01,property=secure,value=on -monitor none
```

Linux **6.18.54** booted and guest Python **3.14.7** ran as verifier UID 1000.
`guest-cpuinfo.txt` captures both CPUs: AuthenticAMD, family 15, model 107,
stepping 1, `QEMU Virtual CPU version 2.5+`. Both report exactly these flags:

```text
fpu de pse tsc msr pae mce cx8 apic sep mtrr pge mca cmov pat pse36 clflush mmx fxsr sse sse2 ht syscall nx lm rep_good nopl xtopology cpuid extd_apicid pni cx16 hypervisor lahf_lm cmp_legacy svm 3dnowprefetch vmmcall
```

This is observed emulated CPUID, not a physical CPU, x86-64 ISA floor or oldest
supported distro/glibc claim. In particular, no AVX/SSE4 feature is inferred from
the CPU name. Pinned OS/libc remain modern and Nix-backed.

### One guest, exact failure boundary

The existing isolation assertions passed: loopback only, no host home,
9p/virtiofs or host-store share, read-only EROFS guest store. Guest store still
contains **447** enumerated paths, including the supplied **21-path** application
closure. No persistent disk, SSH, Nix daemon, host certificates, credentials,
network, enrollment, real jobs or application services were used. Host launcher
also ran inside existing bwrap `--unshare-net`; broader host store visibility for
image creation is not a guest share.

The optimized ELF was digest-checked and copied mode 0755 to
`/home/verifier/installed prefix/bin/nanosync`; CWD `/home/verifier/outside source`,
PATH only that prefix, disposable HOME/XDG, absent legacy fallback. Exactly **one
CLI subprocess** ran:

```json
{"argv":["/home/verifier/installed prefix/bin/nanosync","--version"],"exit":-4,"stdout":"","stderr":""}
```

Python negative return code **-4 = SIGILL**, not the expected unsupported-version
exit 2. Guest sentinel, Python, mounts, hashing and copying already succeeded:
**not a Linux boot or guest Python/tool prerequisite failure**. The copied CLI
process failed before any expected output. **Faulting instruction/module was not
captured:** this does not distinguish CLI code from its dynamic loader/native
libraries or establish that CLI main was reached. No missing-loader diagnostic,
loader-success claim or specific required-instruction diagnosis. `ldd`/interpreter
`--list`, help/noninteractive checks and all installer invocations were **not
reached**. Earlier max-CPU successes are separate historical evidence, not a pass
under this CPU or current-source verification. No retry or wider investigation.

### Cleanup, retained proof and checks

Guest `finally` removed the CLI and prefix, then `work.rmdir()` failed with
`Directory not empty`; contents were not inspected, so do not assert a core-file
identity or complete guest-file cleanup. No `T41 PASS` or success cleanup marker.
Guest powered off, QEMU exited 0; that is **not smoke success**. The synchronous
controller records fixture_pass=false/cpuinfo_captured=true; PID **1586096** was
reaped, no timeout (600-second hang safety cap only). Entire owned
`runtime-ewkdw6yf`, including ephemeral guest filesystem/store image and any
residual guest file, was removed with absence assertion. Final process scan found
no owned matching QEMU; no runtime directories remain. Inactive evidence and a
local result link remain, not a supported install, profile or GC policy.

`run-vm.py`, `exec-qemu.py`, `launch.json`, default/test launchers, expanded argv,
console/decoded JSON, CPU info, closure/ABI/pins, build/dry-run, summary and cleanup
are retained for parent verification. `hashes.txt` covers pre-hygiene records:
console `67a43612d4cc15a7ad8c8b93a6a7a984c03854eb473ee7cc173122d02ddec0ec`,
argv `7ef35009b045f9652c6bb4342726d79614fe8beeb2000911d9f7a6dc9aab325e`,
CPU info `4a80c7a14adc6160ba2488b54bf9e17889f38d20f491aa9c7e0b33b49e8ac9d5`.
AST parsing passed for fixture/controller/shim. Preliminary scratch checks were
corrected without extra guest launches: `is_dir()` wrongly rejected regular-file
Nix outputs (all actually existed); a later runtime glob wrongly included
`runtime-paths.json` (directory-filtered absence check passed). The misleading
first scratch record is retained as `setup-incorrect-is-dir.json`, superseded by
`preflight.json`, not an actual missing-cache blocker.

Optional host `codehygiene` stopped with `ModuleNotFoundError: No module named
'numpy'`; stderr retained, no dependency installation or environment reroute.
No hygiene pass or subsequent full-suite/final-diff-check claim. No production,
installer, dependency pin, permissions, publication or other milestone change.
Only this evidence and the one guest CPU-info print are intended repo changes.
After independent collection, remove only this run's owned inactive evidence:

```sh
rm -rf -- /tmp/ns-cli-t41-conservative-cpu.XOawsa
rm -- /tmp/ns-cli-t41-conservative-cpu-path
```

**Not established:** conservative-CPU CLI success, exact SIGILL origin, current
source artifact compatibility, portable release, minimum CPU/kernel/glibc/distro,
physical hardware, live workflows or installer guard regression. No baseline
floor follows from `qemu64-v1` or the ELF baseline property alone.

## Separate default dev/optimized regression rerun at `d6fa7c9`

**PASS, implementing-agent result; t41 independently verifies.** Follow-up to
`t41`'s pre-integration request: actually reran the unchanged default two-Blood-build
path in the same modified `interop/cli-install.py`, without `--upgrade-rollback`.
No further fixture/runtime/tool/pin/default changes. This supplements the
AST-equivalence check below; it is separate from the legacy upgrade/rollback run.
Same HEAD `d6fa7c92cdfe8b8c38ec267d59d59f3ea0627632`, empty index; no fetch,
installation, staging, commit, push, agent or goal.

Owned evidence: **`/tmp/ns-cli-default-rerun.bPQAOh`**, mode 0700. Built both
artifacts afresh from current source with cached Blood **0.0.23 #304e45c1**, store
**#ce5d0f30**, unchanged pinned offline Nix shell: first `--dev`, then production.
Dev and optimized are distinct real ELF64 x86-64 PIE builds, same unchanged pinned
interpreter and native dependencies as the cycle below. Full `file`/`readelf
-hlnWdV` and loader inventories are retained as `abi-*.log`/`loader-*.log`.

| Fresh artifact | SHA-256 |
| --- | --- |
| dev | `2b9bfd41a7cf05b0033308157492677b2574b8e1d5fa8103dae9f8472d464a96` |
| optimized | `72923f0fb53a36ac2978761accb4104e6fe0df3fb65e9ea35d05e4aa060e89a7` |
| unchanged-since-cycle harness | `f27e75fe2df41cc9cd6cb6021784221bdc6031f560236f87ada18423dca99923` |
| scratch default-run controller | `dc8542f55014278b75f7dcaa720eec9800cebb4e048cddbc04be9faab9dff5b7` |
| installer.stdout | `13520c669fa6ded819b367b8ed785a4c97e0cd8c23cda9c45ea2a8753acb1e71` |

The scratch controller supplies a new empty owned namespace with exactly the same
**40 read-only Nix store paths**, all verified with `nix-store --verify-path`
before runtime. No whole host root/store, Bun/Node/compiler, home, checkout,
node_modules, package cache, credentials, real user state or app network. Same
native-only tool links/offline curl shim, outside-source CWD, prefix-only CLI PATH,
private proc/dev/tmp and unshared network/PID namespaces. **No LD_LIBRARY_PATH**
in this rerun, including installer/CLI environments. Ordinary owned artifact
copies preserve the default symlink guard's intended input provenance. Isolated
loader inventories for both artifacts exactly match their host-discovered native
file sets; resolved paths and per-file SHA-256 are retained. `isolation.json`
asserts absent host paths/Bun/Node and loopback-only networking.

**Actual default harness count: 37 subprocess records = 13 installer invocations
(four successes, nine expected refusals) + 24 exact installed CLI help/error
checks. Forty JSON records total** (also input identities, real tools, retrievals).
First install, owned rerun, distinct-build update and final explicit adoption each
pass all six CLI checks. Downgrade/checksum/tamper/receipt/PATH/Nix-path/symlink/
manual-adoption guard assertions all pass unchanged, including their byte/receipt
preservation, mode, retrieval-count and install-lock/stage cleanup checks. Separate
from these counts: **two isolated loader checks and one namespace-inspection
check**. No seven-command copied-prefix or historical 46-subprocess guest-run
count is imported into this result. No blocker or failed attempt in this rerun.

Exact build/run commands, from checkout root (OUT already created with `mktemp`):

```sh
OUT=/tmp/ns-cli-default-rerun.bPQAOh # actual; fresh mktemp for replay
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /bin/bash -c '
  set -eu
  export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
  blood --version
  cd blood-client
  nix develop --offline path:. --command blood build nanosync_cli.main --dev -o "$1/nanosync-dev"
  nix develop --offline path:. --command blood build nanosync_cli.main -o "$1/nanosync-optimized"
  ' bash "$OUT" > "$OUT/build.log" 2>&1
# Retained controller; copy into a fresh OUT for replay. It resolves OUT from __file__.
python3 "$OUT/probe.py" > "$OUT/probe.stdout" 2> "$OUT/probe.stderr"
# Exact isolated invocation is in installer-command.json:
# python3 -I -u /fixture/repo/blood-client/interop/cli-install.py \
#   /fixture/inputs/dev /fixture/inputs/optimized
sha256sum --check "$OUT/hashes.txt"
git diff --check
git diff --cached --exit-code
```

The namespace's default fixture printed its complete PASS marker followed by
`CLEANED: /fixture/tmp/ns-cli-install with spaces-0qizqvkj`. Both stderr files
empty; controller exit 0. The prefix, inputs and entire host `fixture` tree were
removed with absence assertions; all synchronous children waited/reaped and
namespace mounts ended. `cleanup.json`/`final-verification.json` record cleanup
and absence of surviving owned matching processes. Only inactive evidence/ELFs,
controller and exact fixture snapshots remain; `hashes.txt`, `manifest.json`,
`native-manifest.json`, `closure.json`, `summary.json`, isolation and loader/argv
records are separate from the earlier cycle. After t41 collection:

```sh
rm -rf -- /tmp/ns-cli-default-rerun.bPQAOh
```

Still only a supplied-Nix-closure host-namespace installer regression. Not a
pristine guest, portable release, live-work/state migration, networking/security
or publication test; the earlier distribution limits remain unchanged.

## Bounded legacy → Blood → legacy installer cycle at `d6fa7c9`

**PASS in an owned, networkless, Nix-backed host namespace; implementing-agent
result, t41 independently verifies. Not a pristine guest or portable package.**
The real unchanged installer installed locally compiled unchanged `fe20891` legacy
bytes, upgraded to a fresh production Blood ELF, refused an implicit downgrade
without changing either binary or receipt, then explicitly rolled back with
`--allow-downgrade`. No external release assets, installer/runtime/dependency/default
changes, publication, security assurance or broader milestone claim.

Started with clean index/worktree at
`d6fa7c92cdfe8b8c38ec267d59d59f3ea0627632`, identical to the supplied/local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported
`Already up to date`. No fetch/network refresh: “latest origin” here means that
supplied local ref. Read the `4621f69` local legacy compilation/ABI boundary and
`037e3f9` complete offline installer proof, plus unchanged `build/binary.sh`,
`build/install.sh`, and `interop/cli-install.py`. Prior CLI job/state handoff
remains separate evidence; this run neither repeats nor extends that result.

### Fixture change and actual isolation

Only `interop/cli-install.py` and this evidence change. New explicit invocation:

```sh
python3 blood-client/interop/cli-install.py --upgrade-rollback LEGACY_CLI BLOOD_CLI
```

The existing two-Blood-build invocation and imported `exercise(first, second)`
retain the dev/optimized fixture and all its original guards, retrieval counts
and default behavior. This opt-in mode reuses the real installer, curl allowlist,
synthetic `v0.0.1`/`v0.0.2` sidecars, receipt/mode assertions and exact six-command
smoke. It skips the default fixture's unrelated tamper/adoption tests, not any
installer verification. It additionally logs exact receipts and preservation,
checks the exact downgrade diagnostic, and intentionally carries the fixture's
`LD_LIBRARY_PATH` into its child environment **only in this mode**. No installer
`--no-verify`, adoption, ELF patch, source/runtime fallback or release endpoint.

Private retained evidence: **`/tmp/ns-cli-upgrade-rollback.gpBK4h`**, mode 0700.
Runtime used existing bwrap **0.11.1**, `--unshare-all --die-with-parent
--new-session --clearenv`, private proc/dev/tmp, kernel **7.0.0-48-generic**.
The otherwise empty namespace mounts exactly **40 enumerated Nix store paths**
read-only, plus one writable owned disposable `/fixture` tree. Not the host root
or whole store. No host home, `/usr`, `/bin`, `/lib`, `/etc`, checkout, dependency
cache, node_modules, credentials, user state or network interface except isolated
loopback. `isolation.json` asserts these absences and records the environment.
No Bun, Node or Blood compiler store output is in the runtime closure. The fixture
copies only the two artifacts, installer, Python harness and help expectations;
CWD is `/fixture/work`, outside the copied fixture source.

Installer PATH contains ten links to pinned native tools only (bash, uname,
sha256sum, mkdir, mktemp, chmod, mv, rm, cmp, readlink) and the existing Python-backed
**offline** curl substitute; actual CLI smoke PATH is just the artifact/installed
prefix. Python **3.14.7**, Bash **5.3.15**, coreutils **9.11**, diffutils **3.12**.
The namespace has no external curl implementation or app networking.
`LD_LIBRARY_PATH` supplies only pinned glibc and GCC native library directories:

```text
/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib
/nix/store/j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib/lib
```

This deliberately satisfies the compiled legacy embedded argon2 addon's native
`libgcc_s`/glibc dependencies; it does not supply a Bun executable or external
addon. Legacy root help preflight and every six-command smoke pass without such
fallbacks. `closure.json` enumerates store paths; `nix-store --verify-path` verified
**all 40** successfully before the measured run. `store-manifest.json` records
exact NAR hashes; `native-files.json` records sizes/SHA-256 of **31** resolved
native files, including loader and addon dependency libraries. `manifest.json`
checks both copied artifacts and all three fixture/installer files against their
sources. Nothing missing was downloaded or provisioned.

### Artifacts, ABI and exact outcomes

Legacy source is `fe20891c9c5551b153da3fdd904d50fd6e42a62d`, also recorded in
`baseline.txt`; `git archive fe20891` supplied the unchanged source.
Pinned cached Bun **1.4.2 (744846f84)** compiled unchanged `build/binary.sh` after
**227 cached packages**, offline/frozen/ignore-scripts. The clean final build used
only the current XDG Bun cache read-only, no external asset. Source manifest
checks build script/frontend/root manifest/lock/CLI manifest against that commit;
`packages`, root manifest/lock and binary build script also match current HEAD.
Fresh Blood production build: cached **0.0.23 #304e45c1**, store vintage
**#ce5d0f30**, unchanged pinned offline project Nix shell, no dev/target/CPU override.

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Unchanged local legacy Linux x64 | 84,121,056 | `0aa2268cfb909e5fcbfc639db7d4f69023684b35f95728c06b4ae035878faf6c` |
| Fresh production Blood Linux x64 | 5,388,640 | `72923f0fb53a36ac2978761accb4104e6fe0df3fb65e9ea35d05e4aa060e89a7` |

Both are ELF64 little-endian x86-64 with unchanged interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Legacy is EXEC, Linux ABI note **3.2.0**, direct GLIBC requirements through **2.17**,
no RPATH/RUNPATH. Blood is stripped PIE, ABI note **3.10.0**, x86-64-baseline
property, direct GLIBC through **2.42** plus `GLIBC_ABI_DT_RELR`, unchanged Nix and
checkout RUNPATH. Native closure requires pinned glibc **2.44**; the absent checkout
RUNPATH is not needed for these checks. ABI logs retain all NEEDED/version entries;
`addon-identity.json`/`addon-abi.log` separately identify the compiled build's
`@node-rs/argon2` **2.0.2** GNU addon. Neither ABI notes nor these smokes certify a
minimum supported CPU/distro, upstream Ubuntu-built legacy ABI or portability.

Final prefix (inside the disposable namespace):
`/fixture/tmp/ns-cli-install with spaces-t0elth_8/home/.local/bin/nanosync`.
Receipts live in that owned HOME's `state/nanosync-installer`, keyed by the
SHA-256 of the destination plus newline. Each successful receipt is exactly
`DESTINATION\nTAG\nARTIFACT_SHA256\n`, mode **0600**; destination is **0755**,
byte-identical to the staged real ELF.

| Ordered installer call | Actual result |
| --- | --- |
| Latest → synthetic v0.0.1 | Exit 0; exact legacy digest/receipt; six installed checks pass |
| Latest → synthetic v0.0.2 | Exit 0; exact fresh Blood digest/receipt; six installed checks pass |
| `NANOSYNC_VERSION=v0.0.1`, no permission flag | Exit 1, empty stdout; exact refusal below; full binary and receipt bytes unchanged; six Blood checks still pass |
| Same requested version, `--allow-downgrade` | Exit 0; exact original legacy digest/receipt restored; six installed checks pass |

```text
nanosync installer: Refusing downgrade from v0.0.2 to v0.0.1. Use --allow-downgrade intentionally.
```

**Four installer calls, three successes and one expected refusal. Thirty exact
CLI checks:** six input-legacy checks before first installation, then six each
on installed legacy, upgraded Blood, Blood after refusal, and rolled-back legacy.
Adjacent snapshots serve as the before/after boundary for each transition; no
installed executable exists before the first install. Each snapshot checks root
`--help`, `client --help --json`, unknown-option and missing-URL noninteractive
errors in human/JSON form: exact exit/stdout/stderr and checked-in help bytes.
No prompt, enrollment or actual work is requested. `installer.stdout` has **34
subprocess records**, three exact successful receipt records and one preserved
receipt record. Installer stderr is empty outside the expected refusal captured
inside its JSON record. Eight retrievals, all local allowlisted copies: latest
twice, legacy payload/sidecar twice, Blood payload/sidecar once. Downgrade refusal
does not retrieve payloads. No residual install lock/staging paths after any call;
no config or `.nanosync` state. No optional state-preservation probe was added.

### Exact offline commands and retained verification

From checkout root; prerequisites are already cached. `probe.py` and `verify.py`
are retained scratch scripts, not new product fixtures. Their complete argv,
closure construction, file copying/digests, subprocess assertions and finally
cleanup are inspectable at the path above. Do not provision missing prerequisites
or weaken manifest/installer checks. To reproduce in a new owned OUT, copy these
two scripts there before running; the scripts resolve OUT from their own path.

```sh
set -eu
git status --porcelain=v1
git rev-parse HEAD origin/blood-rewrite fe20891
git merge --ff-only origin/blood-rewrite
OUT=/tmp/ns-cli-upgrade-rollback.gpBK4h # actual run; use fresh mktemp for replay
mkdir "$OUT/legacy-source"
git archive fe20891 | tar -x -C "$OUT/legacy-source"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin
BASH=/nix/store/1mv3qz005gkbalxfghk4y3s8ayv4d2dl-bash-interactive-5.3p15/bin
CORE=/nix/store/2gfxiwls9hbgwdwcy43mprchwsq36mg6-coreutils-9.11/bin
CACHE=/home/firesquid/.cache/.bun/install/cache
/usr/bin/bwrap --unshare-all --die-with-parent --new-session \
  --ro-bind /nix/store /nix/store --ro-bind "$CACHE" "$CACHE" \
  --proc /proc --dev /dev --tmpfs /tmp --bind "$OUT" "$OUT" --clearenv \
  --setenv HOME /tmp/home --setenv BUN_INSTALL_CACHE_DIR "$CACHE" \
  --setenv PATH "$BUN:$BASH:$CORE" --chdir "$OUT/legacy-source" -- "$BASH/bash" -c \
  'set -eu; bun --version; bun install --offline --frozen-lockfile --ignore-scripts;
   bash build/binary.sh linux-x64 dist/nanosync-linux-x64' > "$OUT/build-legacy.log" 2>&1
cp "$OUT/legacy-source/dist/nanosync-linux-x64" "$OUT/nanosync-legacy"
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
  --proc /proc --dev /dev -- /bin/bash -c '
  set -eu
  export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
  blood --version
  cd blood-client
  nix develop --offline path:. --command blood build nanosync_cli.main -o "$1/nanosync-blood"
  ' bash "$OUT" > "$OUT/build-blood.log" 2>&1
LOADER=/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2
"$LOADER" --list "$OUT/nanosync-blood" > "$OUT/loader-blood.log"
"$LOADER" --list "$OUT/nanosync-legacy" > "$OUT/loader-legacy.log"
# probe constructs closure.json, manifests and namespace; full actual argv is retained.
python3 "$OUT/probe.py" > "$OUT/probe.stdout" 2> "$OUT/probe.stderr"
/nix/var/nix/profiles/default/bin/nix-store --verify-path $(python3 -c \
  'import json,sys; print(" ".join(json.load(open(sys.argv[1]))))' "$OUT/closure.json")
python3 "$OUT/verify.py" > "$OUT/verification.json" 2> "$OUT/verification.stderr"
git diff --check
git diff --cached --exit-code
```

Build namespace visibility is broader than runtime: legacy sees the cached build
tool store and one package cache; Blood build uses the existing host-visible
project shell with network namespace isolation. Neither build runs the app or
uses credentials. Only the measured runtime has the restricted 40-path closure.
The final `probe.py` itself verifies all store paths before any runtime exec;
`verify-store.log` retains its success. Preliminary closure verification also passed.
`verify.py` additionally captures native/ABI/source identities before source cleanup.
`final-default-ast.json` checks the final code's default-mode function ASTs against
HEAD with opt-in branches projected away: identical. That initial cycle did not
rerun the default dev/optimized fixture; the separate follow-up above now does.
Offline codehygiene 0.5.0 found only the existing long default
PASS message at its newly indented line; no unrelated reformatting. It advertises
0.8.0; no update was installed.

Setup history is retained, not counted as successes: first bwrap bind was masked
by a later `/tmp` mount, so chdir failed before executing anything; corrected mount
ordering. Next install looked in old non-XDG Bun cache, whose packages were not
all available; selected the already-existing current XDG cache, no downloads.
Discarded the partially populated source tree and rebuilt from a fresh `fe20891`
archive with that one cache (227 packages). Both builds produced the same final
legacy hash; the partial-cache attempt is not its provenance claim. A first addon
inspection used an absent flattened node_modules path; corrected inspection to
the real `.bun` package layout, without changing artifact or dependencies. No CLI
runtime/fallback failure or failed manifest verification occurred in this fixture.

| Retained record | SHA-256 |
| --- | --- |
| probe.py | `8e91110072109c4775e03864b7cb85d064db3b558d22537fe5fd912cf47aa9f2` |
| verify.py | `d4073a485534dd719274049b4eecb382f6331d492402fe50d6c7e9ebee7b78a4` |
| store-manifest.json | `ab51ad2b930cf9352f486decbfa5e83fd6338b2a37e800c3960098c4db99f43a` |
| native-files.json | `739087687456bca0f0bd2be2fb3413a0713bbd723c9ffdd98bf53c4f071070d8` |
| unchanged build/install.sh | `ac49b2681e4bc4e22156852b9f795c907f59c601a8bdc57e7207fd038f3bbd64` |

`hashes.txt` retains final harness/snapshot/manifest/output hashes; exact installer
and namespace argv are in `installer.stdout`, `installer-command.json`,
`namespace-argv.json` and `isolation.json`. Both full ABI logs, build logs,
source/addon identities, verification results, cleanup records and inactive ELFs
remain for t41. Final CLI run prints `CLEANED: /fixture/tmp/ns-cli-install with
spaces-t0elth_8`; the host fixture tree and legacy scratch source/node_modules were
removed with absence assertions. `final-cleanup.json` also records no surviving
owned matching process. All children were synchronous and reaped; namespace
mounts disappear on exit. No VM, service, installed prefix, GC root, profile,
privileged host change, agent, staging, commit, push or goal. After independent
collection, remove only this owned inactive evidence directory:

```sh
rm -rf -- /tmp/ns-cli-upgrade-rollback.gpBK4h
```

**Limits:** selected offline installer transport/ownership/version transitions and
help/error execution with an explicitly supplied pinned Nix closure only. Not a
portable release, dependency-provisioning solution, pristine guest qualification,
real release tag/update service, signing/security/publication claim, full runtime
closure for live work, sync-journal/credential migration, old distro/CPU test,
network/auth/TLS/live job test, or another milestone/default change. The packaging
boundary and prerequisites below remain unchanged.

## Private explicit-loader multi-file preview at `98d825b`

**Bounded feasibility PASS, implementing-agent evidence; t41 verifies actual
paths, hashes and cleanup independently. Not single-file installer parity or
approval of a distribution option.** The unchanged fresh Blood ELF ran six exact
help/error checks with its matched pinned loader/libc and actually resolved
libraries copied to ordinary `/preview` paths. Bare exec still fails. No package,
launcher product, installer change, ELF patch, dependency change or publication.
Only this evidence file changed; no agents, staging, commit, push or goals.

Started with clean worktree/index at
`98d825be82b9a5c227f12c032ff895ccee770ac7`; local `origin/blood-rewrite` is identical,
and `git merge --ff-only origin/blood-rewrite` said `Already up to date`. No fetch
or other network operation: latest-origin identity here is the supplied/local ref,
not an independently refreshed remote observation. Read the `4621f69` handoff,
no-store negative/options and complete guest installer proof below. That guest
PASS supplied a captured Nix closure; this narrower probe instead relocates only
the actual link files without making their original interpreter path available.

### Observed isolation and results

Used existing `/usr/bin/bwrap` **0.11.1**, rootless `--unshare-all` (including network
and PID namespaces), host Linux **7.0.0-48-generic**. Fresh optimized build used
cached Blood **0.0.23** and unchanged pinned offline Nix shell, in a separate
networkless build namespace. Build namespace sees build inputs; **runtime does
not**. Runtime root is a private 0700-owned scratch tree bound read-only, with
private proc/dev/tmp only. No host root, store, home, checkout, certificates or
cache mount. CWD `/work`, empty environment except disposable HOME `/tmp/home`,
PATH `/absent`, LC_ALL `C`; stdin `/dev/null`. No shell/interpreter/tool fallback
inside the runtime root. Runtime mount targets exist before the read-only bind.

The host-side pinned interpreter `--inhibit-cache --list` discovers **29 files
including loader**, all resolved under `/nix/store`. Every file's NEEDED and SONAME
was inspected; all needed names were accounted for and no conflicting SONAME or
flattened filename was accepted. Loader and libc resolve to the same pinned glibc
output. Only those files plus the CLI are byte-copied (no symlinks) to the root:
**30 files, 28,734,488 bytes**, no distro library/loader mixing. Copies retain the
original requested library names, including `libsqlite3.so`. The unchanged
interpreter is still
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
all other Nix/checkout RUNPATH strings also remain unchanged and absent at runtime.

| Actual runtime check | Result |
| --- | --- |
| `/preview/nanosync --help` | bwrap exit 1, `execvp /preview/nanosync: No such file or directory`; encoded interpreter absent, not a successful bare executable |
| Copied pinned loader `--inhibit-cache --library-path /preview/lib --list /preview/nanosync` | Exit 0, empty stderr; exact same 29-file set, every resolved right-hand path under `/preview/lib`, per-file hashes match originals; kernel vDSO excepted |
| Explicit loader, root `--help` and `client --help --json` | Exit 0, byte-exact checked-in text help, empty stderr |
| Explicit loader, `--t41-invalid --non-interactive`, human/JSON | Exit 2, exact INVALID_INPUT and expected stdout/stderr routing |
| Explicit loader, `client connections add --non-interactive`, human/JSON | Exit 2, exact missing-URL INPUT_REQUIRED; no prompt or enrollment |
| Cleanup | Both attempt roots removed with absence assertions; all synchronous children waited/reaped, namespace mounts disappear with each invocation |

The loader inventory prints the ELF's original `/nix/store/.../ld-linux...` as a
**left-hand label**, but resolves it to `/preview/lib/ld-linux-x86-64.so.2` on the
right. The script validates that distinction, not a substring-based claim that
all Nix strings vanished. Cache is inhibited; no `/etc`, FHS library directories,
`/nix`, `/home` or `/usr` exist in the supplied root. Absent search candidates
cannot fall back to host paths. This proves the narrow link resolution/smoke,
not arbitrary future dlopen or runtime resources.

Initial harness attempt failed **before exec**: `bwrap: Can't mkdir /proc:
Read-only file system`. It omitted empty proc/dev/tmp mountpoints. Its assertion
correctly did not count that as the bare-exec control. Corrected only scratch-root
directory creation, retained failed logs/cleanup, then reran the bounded probe.
No library/tool was missing, no closure conflict occurred, and no artifact or
expected CLI output was changed to obtain the pass.

### Exact scratch reproduction

From checkout root; no downloads, installation or package generation. All inputs
must already be cached; stop rather than provision missing tools/libraries or
resolve a collision. No target/CPU override, no live service/network/auth/TLS or
crypto analysis. The script is embedded here rather than adding a durable fixture.

```sh
set -eu
git status --porcelain=v1
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
/usr/bin/bwrap --unshare-all --die-with-parent --new-session --ro-bind / / --proc /proc --dev /dev -- /bin/true
OUT=$(mktemp -d /tmp/ns-cli-private-closure.XXXXXX)
# Actual OUT: /tmp/ns-cli-private-closure.IGNDll
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / --proc /proc --dev /dev -- /bin/bash -c '
set -eu
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
blood --version
cd blood-client
nix develop --offline path:. --command blood build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT" > "$OUT/build.log" 2>&1
cat > "$OUT/probe.py" <<'PY'
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

out = Path(sys.argv[1]).resolve()
repo = Path.cwd()
root = out / 'runtime-root'
loader = Path('/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2')

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def run(argv):
    result = subprocess.run(list(map(str, argv)), env={'LC_ALL': 'C'},
                            stdin=subprocess.DEVNULL, capture_output=True, timeout=60)
    record = {'argv': list(map(str, argv)), 'exit': result.returncode,
              'stdout': result.stdout.decode(), 'stderr': result.stderr.decode()}
    with (out / 'commands.jsonl').open('a') as log:
        log.write(json.dumps(record) + '\n')
    return result

def elf(path):
    result = run(['/usr/bin/readelf', '-lWd', path])
    assert result.returncode == 0, result.stderr
    return result.stdout.decode()

assert not root.exists()
try:
    metadata = elf(out / 'nanosync')
    assert f'Requesting program interpreter: {loader}]' in metadata
    inventory = run([loader, '--inhibit-cache', '--list', out / 'nanosync'])
    assert inventory.returncode == 0 and not inventory.stderr
    sources = {}
    for line in inventory.stdout.decode().splitlines():
        if 'linux-vdso.so.1' in line:
            continue
        match = re.fullmatch(r'\s*(?:(\S+) => )?(/nix/store/\S+) \(0x[0-9a-f]+\)', line)
        assert match, line
        requested, source = match.groups()
        source = Path(source).resolve(strict=True)
        assert str(source).startswith('/nix/store/') and source.is_file()
        name = requested or loader.name
        assert name not in sources or sources[name] == source, (name, source)
        sources[name] = source
    assert sources[loader.name] == loader.resolve(strict=True)
    assert sources['libc.so.6'].parent == loader.resolve().parent
    sonames = {}
    needed = set(re.findall(r'\(NEEDED\).*\[([^]]+)\]', metadata))
    for name, source in sources.items():
        details = elf(source)
        needed.update(re.findall(r'\(NEEDED\).*\[([^]]+)\]', details))
        for soname in re.findall(r'\(SONAME\).*\[([^]]+)\]', details):
            assert soname not in sonames or sonames[soname] == source, soname
            sonames[soname] = source
            assert sources.get(soname) == source, (soname, source)
    assert needed <= sources.keys(), needed - sources.keys()
    (root / 'preview/lib').mkdir(parents=True)
    for directory in ['work', 'proc', 'dev', 'tmp']:
        (root / directory).mkdir()
    manifest = []
    for name, source in [('nanosync', out / 'nanosync'), *sorted(sources.items())]:
        target = root / ('preview/nanosync' if name == 'nanosync' else f'preview/lib/{name}')
        shutil.copyfile(source, target)
        target.chmod(0o755 if name == 'nanosync' else 0o555)
        assert not target.is_symlink() and digest(source) == digest(target)
        manifest.append({'source': str(source), 'target': '/' + str(target.relative_to(root)),
                         'bytes': target.stat().st_size, 'sha256': digest(target)})
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    assert not any((root / name).exists() for name in ['nix', 'home', 'etc', 'lib', 'lib64', 'usr'])
    base = ['/usr/bin/bwrap', '--unshare-all', '--die-with-parent', '--new-session',
            '--ro-bind', str(root), '/', '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp',
            '--clearenv', '--setenv', 'HOME', '/tmp/home', '--setenv', 'PATH', '/absent',
            '--setenv', 'LC_ALL', 'C', '--chdir', '/work', '--']
    explicit = ['/preview/lib/' + loader.name, '--inhibit-cache', '--library-path',
                '/preview/lib', '/preview/nanosync']
    bare = run(base + ['/preview/nanosync', '--help'])
    assert bare.returncode == 1 and b'No such file or directory' in bare.stderr
    listed = run(base + explicit[:-1] + ['--list', explicit[-1]])
    assert listed.returncode == 0 and not listed.stderr
    resolved = {}
    for line in listed.stdout.decode().splitlines():
        if 'linux-vdso.so.1' in line:
            continue
        match = re.fullmatch(r'\s*(\S+) => (/preview/lib/\S+) \(0x[0-9a-f]+\)', line)
        assert match, line
        name, target = match.groups()
        # glibc displays the ELF's encoded interpreter as the left-hand label.
        if name == str(loader):
            name = loader.name
        assert target == '/preview/lib/' + name and name in sources, line
        assert digest(root / target.lstrip('/')) == digest(sources[name])
        resolved[name] = target
    assert resolved.keys() == sources.keys(), (resolved.keys(), sources.keys())
    (out / 'resolved.json').write_text(json.dumps(resolved, indent=2) + '\n')
    help_text = json.loads((repo / 'blood-client/interop/cli-help.json').read_text())
    for key, arguments in [('', ['--help']), ('client', ['client', '--help', '--json'])]:
        actual = run(base + explicit + arguments)
        assert (actual.returncode, actual.stdout, actual.stderr) == (0, help_text[key].encode(), b'')
    for arguments, code, message in [
        (['--t41-invalid'], 'INVALID_INPUT', "error: unknown option '--t41-invalid'"),
        (['client', 'connections', 'add'], 'INPUT_REQUIRED',
         'Server URL (--url) is required; supply its flag in scripts'),
    ]:
        for machine in [False, True]:
            actual = run(base + explicit + arguments + ['--non-interactive'] + (['--json'] if machine else []))
            expected = f'Error [{code}]: {message}\n'.encode()
            if code == 'INVALID_INPUT':
                expected += b'Run nanosync --help to see available commands and flags.\n'
            if machine:
                expected = (json.dumps({'ok': False, 'code': code, 'message': message,
                                        'exitCode': 2}, separators=(',', ':')) + '\n').encode()
            streams = (b'', expected) if machine else (expected, b'')
            assert (actual.returncode, actual.stdout, actual.stderr) == (2, *streams)
    assert digest(out / 'nanosync') == manifest[0]['sha256']
    print(json.dumps({'result': 'PASS explicit-loader multi-file preview',
                      'runtime_files': len(manifest), 'libraries_including_loader': len(sources),
                      'cli_checks': 6, 'bare_exec_failed': True}))
finally:
    if root.exists():
        shutil.rmtree(root)
    assert not root.exists()
    (out / 'cleanup.json').write_text(json.dumps({'removed': str(root), 'absent': not root.exists(),
                                                 'subprocesses': 'synchronous, waited/reaped'}) + '\n')
PY
python3 "$OUT/probe.py" "$OUT" > "$OUT/result.json" 2> "$OUT/probe.stderr"
sha256sum "$OUT"/{nanosync,probe.py,manifest.json,resolved.json,commands.jsonl,cleanup.json,result.json} blood-client/{flake.nix,flake.lock,package.lock} build/install.sh blood-client/interop/cli-help.json > "$OUT/hashes.txt"
git diff --check
git diff --cached --exit-code
```

The successful probe has **39 recorded subprocesses**: 30 ELF inspections (main
plus 29 library/loader files), one host-loader inventory, one failed bare exec,
one isolated loader inventory and six CLI checks (exact argv/outputs in JSONL). Timeout 60 is only a hang safety cap, not a timing
correctness assertion. No full Blood/CLI suite claim for this documentation-only
change. The initial mountpoint failure's commands, stderr and cleanup are retained
separately as `setup-failure-*`; do not count it as a CLI invocation or pass.

### Retained identities and cleanup handoff

Owned evidence **`/tmp/ns-cli-private-closure.IGNDll`**, mode 0700. Fresh ELF
**5,380,448 bytes**, SHA-256
`d2eea2d2872cceb2c651b7058e653c8fb0055451bb6f81b980ac00cc7c4279e8`.
`manifest.json` records every exact resolved source path, copied ordinary target,
size and hash; `resolved.json` records the runtime inventory. `commands.jsonl`
retains all actual argv, exit/stdout/stderr; `build.log`, `result.json`,
`probe.stderr`, `cleanup.json`, scratch script and `hashes.txt` remain for t41.
`verification.log` confirms embedded-script identity/AST, all retained hashes,
record counts, empty index and evidence-only diff; `owned-process-check.json`
records no surviving owned bwrap/probe process (exact `/proc` comm/argv check).
An earlier grep matched only its own inspection shell, retained separately in
`owned-process-check.log`; it was not a surviving probe.

| Retained record | SHA-256 |
| --- | --- |
| probe.py | `2b8e9de9e87230d2e45b87b11a147be291050206999d6cb578a7d7a9b9f4bec8` |
| manifest.json | `24c59cde5dc2e3a08eb84ae92a3ff9048976c099a7f70dc119773aa7955e8541` |
| resolved.json | `663a5e39b374bcf896199f54bf792fce4c3332134d6a08820b0ba8e5654bc9c1` |
| commands.jsonl | `4c6076b2d5a8af7ae2de21750028355c34a4e5d0e57f2620fe2b7bdddcb180cf` |
| cleanup.json | `5a5dfaf0564aeddb5fec84134e7cf96d0653b51747336b07704c4584d40af16c` |

`runtime-root` was removed in `finally` after both attempts, then absence rechecked
outside the script. Disposable `/tmp` state and process/mount namespaces ended
with the synchronous bwrap invocations; inactive ELF/logs only remain. No retained
runtime prefix, installed package, VM, live service or GC root. After independent
collection, t41 may remove only the owned evidence directory:

```sh
rm -rf -- /tmp/ns-cli-private-closure.IGNDll
```

### Prerequisites remain undecided

The options/license gate below still applies, with no tradeoff selected. Candidate
private packaging must define loader/launcher and search policy, relocation,
minimum kernel/CPU/distro/architectures, update/rollback and prefix ownership,
installer/release identity and maintenance/GC retention. Inventory exact versions,
notices, sources and replacement/relink obligations for glibc, libunistring,
OpenSSL, SQLite, curl, embedded QuickJS regexp/compiler runtime and every transitive
component; no licensing compliance claim. Static variants additionally need the
already documented compatible pinned sysroot and complete static/relink inputs.

CA trust data and its update owner, NSS/DNS configuration and modules/dlopen,
timezone/locale data and other runtime resources still require deliberate
packaging and tests; none are supplied or exercised by this help/error root.
**Not established:** single-file/bare-exec installer parity, oldest distro/CPU
support, complete runtime closure for real operations, service/server/UI, TLS,
auth, network, live jobs, personal-state migration, signatures or release support.
No checklist gate closed and no distribution option approved.

## Bounded CLI state handoff at `4621f69` — not installer/release verification

The [opt-in first-party CLI handoff](cli-job-backlog-evidence.md#cli-state-handoff-at-4621f69--independent-t41-verification-pending)
passed on a fresh pinned offline native build: ordinary legacy CLI wrote one exact
approval, copied-prefix Blood used it for one benign manual result, then unchanged
legacy CLI resumed the same client/root/binding and approval for a distinct result,
without reapproval. Exact nonsecret state bytes/identities/modes, clean SIGTERM,
stdout/stderr EOF and owned scratch/process cleanup are asserted. Implementing
agent evidence only; **t41 independently verifies**.

This bypasses neither packaging constraints nor installed-release gates. No
installer ran or changed; no portable artifact, dependency provisioning, GC root,
real installed migration/rollback, credential/journal preservation, representative
sync, daemon/server/mobile upgrade or public release is certified. The new mode
skips the unrelated server-migration and direct credential-reading fixture probes.
Normal first-party synthetic authentication remains internal to CLI/enrollment.

Private evidence/artifacts: `/tmp/ns-cli-state-handoff.ToGq8z`. CLI SHA-256
`99643098a8221dea9e3eea25db6b9a081f71e305fe81b3ad789e0f4664c00d91`, the same
optimized artifact hash as the packaging observation below. Its Nix interpreter
and linked closure are still required. Exact commands, ABI, final observed IDs,
checks, cleanup and explicit limits are in the linked job evidence. No checklist
gate or existing installer/portable support claim changed.

## t41 packaging feasibility — a4181b8, not a portable release

**Conclusion:** the current pinned Blood CLI builds offline, but its unchanged
ELF is a Nix-closure-dependent executable, not a replacement for the intended
standard-Linux-library single-file asset. The earlier complete guest installer
PASS below deliberately supplied its application closure. It proved copying,
installer ownership/update behavior and selected runtime commands **with that
closure**, not portability or dependency installation.

Parent independently verifies. This slice changes only this evidence file.
No production code, build/default, installer, workflow, pin or public support
claim changed; no assets published, credentials, dependency download/host install,
new VM, agents, goals, staging, commit or push.

### Baseline and source contract

Initial worktree and index were clean at
`a4181b8fd2bfda7a711b6569524cf03fad9b49fc`. `git fetch origin` was the only
network operation. An initial `git merge --ff-only origin/main` refused divergence
and changed nothing (`origin/main` is `9084282f56ec3c0b3da621ca6b7c2f890e230b40`).
The relevant rewrite upstream is `origin/blood-rewrite`, not main:
`git merge --ff-only origin/blood-rewrite` reported `Already up to date`; both
HEAD and that fetched upstream are exactly a4181b8. No reset/rebase/merge commit.

Read `build/binary.sh`, `build/install.sh`, `build/release-policy.ts`,
`.github/workflows/release.yml`, public `apps/site/content/docs/installation.md`,
the new guest proof below, Blood manifests/workspace/lock and Nix link config.

- Legacy `bash build/binary.sh linux-x64 dist/nanosync-linux-x64` first builds
  embedded admin UI assets, then runs `bun build --compile --target=bun-linux-x64
  packages/cli/src/main.ts --outfile dist/nanosync-linux-x64`. Intended content:
  CLI/client/server/admin UI plus Bun, without adjacent checkout, `node_modules`
  or a separately installed Bun. **Single file is not statically linked.**
- The release matrix pins Bun **1.4.2**, Linux x64 runner **ubuntu-24.04**;
  it invokes help, `build/test-standalone.sh` and `build/test-prefix.ts ... cli`.
  This is a runner/test definition, not evidence of an older distro/CPU floor.
  Public docs say Linux x86-64/standard Linux libraries; no numeric glibc floor.
  Linux ARM64 has its own native checks; macOS outputs are build-only/untested.
- Installer selects `nanosync-linux-x64` by `uname`, fetches that file and its
  exact SHA-256 sidecar (unless explicitly skipping published verification),
  sets **0755**, and replaces only `$NANOSYNC_INSTALL_DIR/nanosync` (default
  `~/.local/bin/nanosync`). Receipt **0600** is outside the prefix under
  `${XDG_STATE_HOME:-$HOME/.local/state}/nanosync-installer`, keyed by destination,
  with destination/tag/hash. Temporary staging/lock directories are cleaned.
  It does **not execute the payload**, inspect ELF/dependencies, install a loader,
  shared libraries, CA data or Nix closure, edit PATH/startup files, create a
  service, restart processes, migrate state or provide a GC root. A successful
  installer alone cannot establish that the file runs.
- Release policy requires exactly six named payloads and six checksum sidecars
  (four CLI, Android APK, desktop archive). Installer itself fetches only its
  selected CLI pair; the public phrase “needs all eight CLI assets” describes the
  proposed CLI release set, not eight downloads by each installation. Publication
  is gated on the larger matrix, not this feasibility experiment. No release
  endpoint was queried and no publication availability was inferred.

### Cached pinned builds and ELF observations

Private retained evidence: **`/tmp/ns-parity-cli-t41-packaging.D8yCZR`**.
Both optimized builds exit 0. Blood workspace pins **0.0.23**; cached compiler
`/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood` reports
`#304e45c1`, store vintage `#ce5d0f30`. Git package locks use upstream Blood
`f3fc22cb0beab5bef698feaf274a7d472deb61af`; no dependency/pin updates.
Blood Nix pins nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa` and QuickJS
regexp `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`.

`blood-client/flake.nix` supplies Clang, headers and library search paths for
libunistring/OpenSSL/SQLite/curl/llhttp; it builds the regexp static archive.
Manifest C FFI links `llhttp`, `pthread`, `nanosync_regexp`, `crypto`, `sqlite3`,
`curl`, `unistring`. These are real native dependencies, not bundled Bun modules.
No target/CPU override was used.

| Observed local artifact | Blood | Unchanged legacy build |
| --- | --- | --- |
| Size (bytes) | 5,376,352 | 84,121,056 |
| SHA-256 | `99643098a8221dea9e3eea25db6b9a081f71e305fe81b3ad789e0f4664c00d91` | `ea0a2101539fa3dfb26b5d5c7ffb9686cf9ac768f7d73a1f82180e750344cd70` |
| Format | ELF64 little-endian x86-64 PIE, stripped | ELF64 little-endian x86-64 executable |
| Linux ABI note | 3.10.0; x86-64-baseline GNU property | 3.2.0 note |
| Direct NEEDED | `libllhttp.so.9.4`, `libpthread.so.0`, `libcrypto.so.3`, `libsqlite3.so`, `libcurl.so.4`, `libunistring.so.5`, `libc.so.6` | `libc.so.6`, `ld-linux-x86-64.so.2`, `libpthread.so.0`, `libdl.so.2`, `libm.so.6` |
| Direct symbol requirements | GLIBC through **2.42**, `GLIBC_ABI_DT_RELR`, `OPENSSL_3.0.0`, `CURL_OPENSSL_4` | GLIBC through **2.17** (not a certified distro floor) |
| RPATH | None | None |
| RUNPATH | Checkout `blood-client/outputs/out/lib` plus eight Nix library directories | None |

**Both local ELFs have this exact interpreter:**

```text
/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2
```

Legacy comparison was possible without substituting a runtime: cached
`/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun` reports **1.4.2**.
An unchanged `git archive HEAD` scratch checkout installed **227 cached packages**
with `bun install --offline --frozen-lockfile --ignore-scripts`, in a network
namespace with read-only host/cache mounts and only the scratch output writable;
then ran unchanged `build/binary.sh`. No lifecycle scripts, install into this
checkout, download or lock change. **The Nix-packaged Bun itself has the same
Nix interpreter and emits it into the compiled asset. This is not the pristine
Ubuntu setup-bun release build, nor evidence that upstream release assets use a
Nix loader.** Its direct GLIBC_2.17 requirement does not remove that interpreter
constraint or account for native addons loaded later.

Blood RUNPATH library roots (all `/nix/store/`, each followed by `/lib`):

```text
jp8ql2fnd61xhvb4vsfp0bqwrzf16qrp-libunistring-1.4.2
cxd8d2vg70c3pa31v2473hphaa1v0j44-openssl-3.5.8
9x0m6s73sg89fv5awb95vsac2mbns8n0-sqlite-3.53.3
36alc2mwna4nzf6djdj2hvh4w4r3cai5-curl-8.22.0
dsamg7ahj9fxvxa2rpmlszpkavzf308r-llhttp-9.4.3
h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25
j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib
q2mkz6ca1alqfqf750dygvakmq8kjrwz-gcc-16.2.0-libgcc
```

Actual Blood interpreter `--list` resolves **21 store paths** including glibc,
llhttp, OpenSSL, SQLite, curl, libunistring and transitive zlib, nghttp3, ngtcp2,
nghttp2, libidn2, libssh2, libpsl, Kerberos, zstd, brotli and keyutils. Full
resolved files, every dependency's ELF/version information and store requisites
are in `loader-blood.log`, `transitive-blood-*.log`, `report.json`, `closure.json`.
This is the resolved link closure, not proof of every possible runtime dlopen,
NSS/DNS/CA/timezone resource or GC retention.

**Host ABI is stricter than the main ELF alone:** direct GLIBC_2.42 imports
include `__inet_pton_chk`, `cfgetospeed`, `cfgetispeed`; linked curl imports
GLIBC_2.43 and SQLite imports **GLIBC_2.44** (`sinh`, `cosh`). Therefore these
unchanged native libraries cannot simply be copied onto a glibc-2.39 Ubuntu
24.04 base. Glibc's own libraries also require internal `GLIBC_PRIVATE` and
`GLIBC_ABI_DT_X86_64_PLT` contracts: ship/use their matching loader, not a guessed
mix. ABI notes and GNU baseline properties are not exhaustive CPU, syscall or
distro certifications. Removing RUNPATH or patching only PT_INTERP cannot lower
symbol requirements or supply missing SONAMEs.

Legacy's separately loaded `@node-rs/argon2` 2.0.2 GNU native addon declares
`libgcc_s.so.1`, `librt.so.1`, `libpthread.so.0`, `libc.so.6`, loader dependencies;
`legacy-native-addon.log` captures it. The main ELF NEEDED list alone misses this
class of dependency. No vendor cryptography was modified or reimplemented.

### Small no-host-store observation (not a distro/VM qualification)

Existing `/usr/bin/bwrap` passed its user/network-namespace preflight. No VM was
created or reused. A private owned root contained byte-identical copies of both
ELFs and just five native host glibc runtime files: FHS loader, libc, pthread,
dl, m. Source paths/resolutions/hashes are in `native-manifest.json`; none resolves
under `/nix`. Native host glibc is **Ubuntu 2.43-2ubuntu2.9**, host kernel
**7.0.0-48-generic**. This intentionally incomplete FHS root is not Ubuntu 24.04.
Each invocation used `--unshare-all --clearenv`, read-only owned root, private
proc/dev/tmp, no network, host home, checkout, node_modules, `/nix` or store mount.

| Exact kind of invocation | Observation |
| --- | --- |
| Unchanged Blood ELF `/nanosync-blood --help` | **FAIL to exec**, bwrap exit 1, `No such file or directory`: its encoded Nix interpreter is absent, not the copied ELF |
| Unchanged local legacy ELF `/nanosync-legacy --help` | Same **FAIL to exec**; the cached Nix Bun comparison shares that interpreter limitation |
| Explicit native FHS loader plus `/lib` library path, Blood | Exit **127**, missing `libllhttp.so.9.4`; diagnostic bypass of PT_INTERP only, not a repaired artifact |
| Same explicit-loader diagnostic, legacy | Reaches Bun JS, exit **1**, `Failed to load native binding`; incomplete root/addon dependency path, no standalone PASS or precise addon root-cause claim |
| Both unchanged files, separate networkless host-visible-root smoke | `--help` exits **0** with host closure present; explicitly **not** no-store or portability evidence |

First inspection correctly stopped on an overly optimistic scratch assertion
that the explicit-loader legacy diagnostic would pass. Retained
`first-inspect.stderr` records that result; corrected only the evidence script's
expectation, reran and asserted all four observed outcomes. No artifact or
production test expectation was changed to produce a PASS.

### Realistic options, prerequisites and decisions (none implemented)

1. **FHS dynamically linked single ELF:** choose minimum distro/glibc, CPU ISA and
   supported architectures first. Authorize a reproducible pinned target
   sysroot/container/toolchain and baseline-compatible builds of the existing
   native dependencies; use an FHS loader/search policy and remove checkout/Nix
   paths in that packaging build. Decide whether distro packages can supply
   `libllhttp.so.9.4`, unversioned `libsqlite3.so`, `libunistring.so.5`, curl/TLS
   dependencies, or whether dependency SONAME/build choices must change. Requires
   Clang/Blood plus baseline headers/crt/libc and all target development inputs;
   those baseline inputs were not established cached/approved here. Current
   installer cannot provision dependencies. Gate on no-store native oldest/current
   distro tests, TLS/CA/DNS, server/embedded UI, install/update and prefix checks.
2. **Single file via link strategy:** retaining dynamic glibc but statically
   linking selected native dependencies may reduce SONAME obligations, not the
   libc floor. Fully static/musl needs a compatible pinned musl sysroot/Clang
   toolchain, Blood/runtime/FFI support validation, static PIC/appropriate archives
   for every dependency and curl feature selection. Cached selected runtime lib
   directories exposed only SQLite's `.a`; a complete static closure was **not**
   available/established. Neither route is proven by `--static` or loader patching;
   do not replace maintained crypto code. Decide size/features/CPU policy and
   authorize toolchain inputs separately before a bounded prototype.
3. **Separate package/closure:** explicit Nix package with retained/GC-rooted
   dependencies, distro package with declared deps, or archive containing private
   matching libraries/loader plus launcher is more realistic than pretending the
   present ELF is self-contained. A private bundle requires relocatable loader/
   RUNPATH and a defined libc policy; `/nix/store` strings are not a relocatable
   bundle. These change distribution shape/installer/release contracts, so need
   user approval and a separate package identity or deliberate contract migration.
   Prior captured-closure guest PASS is a useful seed, not a published package.

**License/relink gate for all distribution options:** inventory exact compiler
runtime and direct/transitive dependency versions, embedded regexp sources,
static archives, notices and corresponding source obligations; verify each
license/exception for the actual link/distribution form. In particular evaluate
LGPL/libunistring and glibc obligations: static distribution may require usable
relinkable application objects/build instructions and corresponding library
source/modifications (and installation information where applicable); dynamic
bundles also have notice/source/replacement obligations to assess. Do not strip
these deliverables to meet “one file.” Check OpenSSL/SQLite/curl/QuickJS and every
transitive component separately. A package can carry notices and any required
relink materials beside the program. **No legal review, permission or compliance
approval is claimed.** User must choose distribution form, ABI floor, allowed
inputs/features, maintenance/update owner and compliance review before production
changes or public promises.

### Exact commands, retained records and cleanup

Commands from checkout root (actual OUT as above):

```sh
git fetch origin
git merge --ff-only origin/main # refused; no changes
git merge --ff-only origin/blood-rewrite # Already up to date at a4181b8
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-packaging.XXXXXX)
bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
  blood --version
  cd blood-client
  nix develop --offline path:. --command blood build nanosync_cli.main -o "$1/nanosync-blood"
' bash "$OUT" > "$OUT/build-blood.log" 2>&1
mkdir "$OUT/legacy-source"
git archive HEAD | tar -x -C "$OUT/legacy-source"
bwrap --unshare-net --ro-bind / / --bind "$OUT" "$OUT" --proc /proc --dev /dev -- bash -c '
  export PATH=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin:$PATH
  cd "$1/legacy-source"
  bun install --offline --frozen-lockfile --ignore-scripts &&
    bash build/binary.sh linux-x64 dist/nanosync-linux-x64
' bash "$OUT" > "$OUT/build-legacy.log" 2>&1
cp "$OUT/legacy-source/dist/nanosync-linux-x64" "$OUT/nanosync-legacy"
# For each artifact: file; stat -c 'size=%s mode=%a'; sha256sum; readelf -hlnWdV
/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2 --list "$OUT/nanosync-blood" > "$OUT/loader-blood.log"
/lib64/ld-linux-x86-64.so.2 --list "$OUT/nanosync-legacy" > "$OUT/loader-legacy.log"
python3 "$OUT/inspect.py" > "$OUT/inspect-summary.json" 2> "$OUT/inspect.stderr"
```

Retained `inspect.py` contains exact copy/hash/ELF/requisites commands and all
four asserted namespace subprocess argument lists, also serialized verbatim in
`isolated-checks.json`. Its isolation command is:

```sh
bwrap --unshare-all --die-with-parent --new-session --ro-bind "$OUT/isolated-root" / \
  --proc /proc --dev /dev --tmpfs /tmp --clearenv --chdir / -- /nanosync-blood --help
# Diagnostic only replaces the final command with:
# /lib64/ld-linux-x86-64.so.2 --library-path /lib /nanosync-blood --help
# Same two commands for /nanosync-legacy; none modifies either ELF.
```

`elf-{blood,legacy}.log`, `transitive-*.log`, input hashes, compiler/build logs,
addon ELF log, host smoke stdout/stderr, closure/report/manifests, first failed
assertion and successful inspection summary remain beside both inactive ELFs.
Owned isolated root removed with assertion (`cleanup.log`); all bwrap children
reaped, no VM/process/mount/service/installed package survives. Scratch legacy
checkout/node_modules/generated output removed after inspection. Existing build
caches retained, no global install/profile change or GC action. Prior guest
artifacts were untouched. Parent may remove only this run's retained evidence
once collected: `rm -rf -- /tmp/ns-parity-cli-t41-packaging.D8yCZR`.

Final gates: `git diff --check`, empty staged diff, unchanged production scope.
Unverified: actual Ubuntu-built legacy ABI, legacy native-binding diagnostic
root cause, older distro/CPU operation, complete static toolchain/link/license
feasibility, native dependency relocation, full live CLI/UI/network workflows,
installer runtime dependency provisioning, cross-version state migration,
release publication/support and compliance approval. No optional handoff row
added; this decision/prerequisite list is the bounded handoff.

## t41 prior result — guest-owned artifact inputs at 6271f2e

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
