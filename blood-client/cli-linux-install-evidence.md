# Linux x86-64 Blood CLI: installed artifact evidence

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
