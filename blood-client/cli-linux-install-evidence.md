# Linux x86-64 Blood CLI: offline installer/update preview

## Disposition for t41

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
