# Installed CLI genesis-state handoff at clean `a27d330`

**PASS, one focused private networkless run plus one coordinator rerun on the same hashed inputs.** The coordinator checked the fixture snapshot and runner digest, then independently verified all six public-state phases, nine state commands, four installer calls, 30 original checks, empty outer stderr and cleanup. No rebuild or broader rerun.
Pre-release local rehearsal only. No actual release, supported ABI/portability,
installer default, public migration or full-parity claim; no checklist gate closes.
Historical `dafde73` remains help/exit-only evidence, not this state result.

## Change and result

`interop/cli-install.py --upgrade-rollback --state-handoff LEGACY_CLI BLOOD_CLI`
adds nine real server CLI commands to the existing four installer calls and
**30 exact help/error checks**. Installer, receipt format, original assertions,
legacy source, locks and production code are unchanged. Default invocation and
plain `--upgrade-rollback` retain their previous behavior; neither was separately
rerun. The small opt-in probe follows `cli-offline.py`'s forward-vault exact JSON,
UUID/sequence and private-file checks without importing its executable test matrix.

All state commands use the **same installed path**, outside the checkout:
`/fixture/tmp/ns-cli-install with spaces-u96ljhbu/home/.local/bin/nanosync`.

| Boundary | Exact public result |
| --- | --- |
| Installed legacy init/create | Empty view, then `handoff-legacy-genesis`, UUID `320612ac-3c7c-434d-8a85-7d29f3f8e5c2`, sequence **1** |
| Installed native update | Reads that exact prior record, creates `handoff-native-genesis`, UUID `7702d864-d7b0-47be-9703-c3531679c9bd`, sequence **1**; exact two-record view |
| Rejected implicit downgrade | Exact existing refusal; executable and receipt bytes unchanged; exact same two-record native view |
| Explicit `--allow-downgrade` | Original legacy executable/receipt restored; legacy reads both exact vault IDs, names and sequence numbers (1) |

The first vault's public record never changes. Metadata DB identity/owner/mode/
link count survive; its bytes legitimately change on create and are **not** claimed
unchanged. Pepper, password and both recovery files retain identities/modes and,
from their first snapshots onward, exact bytes (SHA-256 compared only in memory,
not logged). State directory **0700**; protected regular files **0600**, owned and
single-link. Password generated in an exclusively created private file; recovery
contents never printed (only internally hashed). No secrets in argv/environment/
logs. Unverified server streams stay captured and are never logged. No direct DB
reads/mutations, listener, live service, repair, enrollment, user-file contents,
non-genesis revisions, interruption or real-world migration exercised.

## Builds, ABI and isolation

Both artifacts freshly built once, offline, in owned scratch. No prior cached
artifact reused. `git diff --exit-code fe20891 -- packages bun.lock package.json
build/install.sh build/binary.sh` passed; archived legacy source matched
`fe20891c9c5551b153da3fdd904d50fd6e42a62d`. Cached pinned Bun **1.4.2** used the
unchanged `build/binary.sh`, offline/frozen/ignore-scripts dependencies. Native:
Blood **0.0.23 #304e45c1**, store **ce5d0f30**, locked offline project Nix shell,
`BLOOD_CPU=generic`, separate compiler DB and copied package cache. No blocker/retry.

| Artifact | SHA-256 |
| --- | --- |
| Legacy | `d0016474e0be3cd3b51930e17497559ebaeaaaa2bf6f545ea285206730b0f999` |
| Native | `66152242480868305661111b461db4671644c19d9f8b6ff4f075e4be118f69aa` |

Both ELF64 little-endian x86-64, unpatched interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Legacy EXEC: Linux ABI note 3.2.0, direct GLIBC through 2.17, no RPATH/RUNPATH;
compiled GNU argon2 addon 2.0.2 separately inspected. Native stripped PIE: Linux
ABI note 3.10.0, x86-64-baseline property, direct GLIBC through **2.42** plus
`GLIBC_ABI_DT_RELR`; unchanged Nix/checkout RUNPATH. All native NEEDED entries
resolve (see `abi.log`); checkout RUNPATH is absent in runtime. Explicit
`LD_LIBRARY_PATH` contains only pinned glibc 2.44 and GCC 16.2 lib directories,
needed by the compiled legacy addon. **These are Nix-dependent executables, not
portable single-file releases or minimum CPU/distro qualifications.**

Runtime: bwrap **0.11.1** `--unshare-all --die-with-parent --new-session --clearenv`,
private tmp/proc/dev, 106 enumerated read-only verified Nix closure paths, copied
read-only fixture inputs, one owned writable `/fixture`; Python **3.14.7**.
Preflight asserted distinct kernel net/PID namespaces, loopback only, absent host
HOME/checkout/usr/etc/bin and no Bun/Blood executable in the closure. CLI PATH is
only its installed directory; no source fallback. Local synthetic `v0.0.1` and
`v0.0.2` assets pass through the existing allowlisted offline curl substitute.
No external asset fetch or connection is implemented. Runtime exited 0 with empty
outer stderr; temporary server/input/recovery/HOME/XDG/prefix removed and children
reaped. Build/cache/source scratch removed; no owned process remains.

## Exact commands and short-lived verification handoff

Retained private **0700** `/tmp/ns-cli-installed-handoff.j62H9i` for t41:
`build.sh`, `run.sh`, `source/verify.py`, copied fixture/help/installer, both ELFs,
`manifest.json`, `runtime-{roots,closure}`, store verification/build/ABI/addon logs,
`verification.json`, safe `fixture/installer.stdout`, hygiene and cleanup records.
No disposable password/recovery/database retained. Coordinator removed this
directory after verification. The local ignored `.cache/cli-installed-state-a27d330/`
archive retains scripts, closure, manifest and ABI metadata only.
Manifest SHA-256: `d626132631828d1d3b389403541373a9adf88a8932108242a60d87d8cc16353a`;
final runner: `639035560550b31e1aa7e1f176d82ff6134faa294045078427a4e6cac4ffe3a5`.
The final runner only adds private empty tmp creation for replay; no second run.

Actual one-pass commands (full build and mount argv in the retained scripts):

```sh
OUT=/tmp/ns-cli-installed-handoff.j62H9i
# Initial preparation, before build.sh; removed after verification:
git archive fe20891 | tar -x -C "$OUT/legacy-source"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
timeout --kill-after=10s 300s bash "$OUT/build.sh"
# Closure roots include both loader --list results, pinned Python/bash/coreutils/
# diffutils and GCC libraries; runtime-roots retains the exact paths.
NIX=/nix/var/nix/profiles/default/bin/nix
"$NIX" path-info --offline -r $(<"$OUT/runtime-roots") | sort -u > "$OUT/runtime-closure"
"$NIX" store verify --offline --no-trust $(<"$OUT/runtime-closure")
bash "$OUT/run.sh" > "$OUT/verification.json" 2> "$OUT/verification.stderr"
# Inside that namespace, verify.py invokes exactly:
# python3 /source/blood-client/interop/cli-install.py --upgrade-rollback \
#   --state-handoff /input/legacy /input/native
# Existing retained run.sh recreates the empty fixture/tmp for t41 replay.
git diff --check
git diff --cached --exit-code
git diff --exit-code fe20891 -- packages bun.lock package.json build/install.sh build/binary.sh
```

Syntax and focused runtime assertions passed. Scoped offline codehygiene ran;
remaining findings are one new multiline-list layout false positive and the
existing long default PASS message (not a clean hygiene claim); installed 0.5.0
advertised 0.8.0, no update performed. No broad suite,
other workflow, agent, staging, commit/push, goal, deployment, mobile or release.
