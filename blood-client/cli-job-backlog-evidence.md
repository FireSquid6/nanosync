# t41 — bounded scheduled-callback backlog policy at `03bc547`

## Blood-only ordinary manual-job compatibility smoke at `b8e15d2`

**PASS for this one bounded observation: one fresh owned TCG `qemu64-v1`,
`-nic none` guest; native CLI enrollment/binding, one approved manually triggered
job, then clean SIGTERM/EOF/reaping. Independent t41 verification is pending.**
No Bun invocation, paired comparison, cron/file-trigger, release or CPU-floor
claim. The preceding Bun SIGILL is unchanged negative prerequisite evidence,
not bypassed or reinterpreted as a Blood failure or a paired pass.

Started clean at **`b8e15d2a917c513d1c10fd9031a99ec0ba02cc99`**. Actual
`git fetch origin blood-rewrite` succeeded; `git merge --ff-only
origin/blood-rewrite` returned Already up to date. HEAD and freshly fetched ref
were identical. Read the captured qemu64 installer/local-vault workflow,
preceding Bun prerequisite failure, standard `interop/cli-server.ts` setup,
`interop/job-fixture.c`, native CLI enrollment/binding/daemon paths and existing
VM/controller/probe helpers. This evidence document is the **only tracked
change**; all tracked source hashes passed before this insertion. No agents,
goals, staging, commit or push.

### Fresh optimized build, captured inputs and exact ABI

Private **0700 OUT `/tmp/ns-cli-blood-guest.7tn0VS0X`**; locator
`/tmp/ns-cli-blood-guest-current`. Pinned Blood **0.0.23 #304e45c1**, store
vintage **#ce5d0f30**, cached project Nix shell, Clang **21.1.8**. Fresh private
Blood store and copied cached packages; private HOME/all XDG/TMPDIR. Build runs
behind network-disabled bwrap with read-only host filesystem except OUT,
`BLOOD_OFFLINE=1 BLOOD_DAEMON=0`. One ordinary optimized `nanosync_cli.main`
build, per-command **`BLOOD_CPU=generic`**, no `--dev`, target or optimization
override. No SDK/dependency download or tool/default/runtime/host change.

The CLI built successfully in `build.sh`. That wrapper subsequently exited 1
because its helper source filename was mistyped `interop/cli-job-fixture.c`.
Before any guest boot, `helper.sh` compiled the correct unchanged
`interop/job-fixture.c` with ordinary `-Wall -Wextra -Werror -O2`, exit 0;
**no second CLI build**. Both actual scripts/logs are retained, not represented
as one wholly successful build wrapper.

| Fresh artifact | SHA-256 |
| --- | --- |
| Generic optimized CLI | `8839ec4633a2522c0a39933b7346003f9c1cfb4c362426fd09663288ef94a836` |
| Ordinary harmless job helper | `b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8` |

Fresh `readelf -aW` inventories in `build.log` / `helper.log`: ELF64
little-endian x86-64 dynamic PIE, GNU/Linux ABI note **3.10.0**, GNU ISA property
**x86-64-baseline**. CLI direct GLIBC requirements reach **2.42**; NEEDED libm,
llhttp, pthread, crypto, sqlite3, curl, unistring and libc. PT_INTERP:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Unchanged checkout/Nix RUNPATH is retained in full. `ldd` and explicit
interpreter `--list` resolve without missing libraries; fresh CLI dependencies
are covered by the captured **21-path application closure** from
`/tmp/ns-cli-generic-installer.jM6cJX22`. Matching the preceding generic CLI
hash does not make this a paired run. `BLOOD_CPU` does not rebuild every
precompiled component, tool or independent static regexp input; ELF notes do
not establish a CPU floor or portable ABI.

Actual outer commands from checkout root (scripts preserve full inner argv/env):

```sh
OUT=/tmp/ns-cli-blood-guest.7tn0VS0X
# OUT/private directories and copied cached packages were created with umask 077.
/usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev --setenv OUT "$OUT" \
  -- /bin/bash "$OUT/build.sh" > "$OUT/build.log" 2>&1
# Corrected helper-only compilation, not a CLI rebuild:
/usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev --setenv OUT "$OUT" \
  -- /bin/bash "$OUT/helper.sh" > "$OUT/helper.log" 2>&1
python3 "$OUT/setup.py" > "$OUT/setup.log" 2>&1
NIX=/nix/var/nix/profiles/default/bin/nix
"$NIX" build --offline --impure --dry-run --file "$OUT/guest.nix" \
  --arg first null --arg second null --arg runtimePaths '[]' \
  --arg closureManifest null --out-link "$OUT/result" > "$OUT/vm-dry-run.log" 2>&1
# Same command without --dry-run, once, output in vm-build.log.
python3 "$OUT/preflight.py" > "$OUT/preflight.log" 2>&1
python3 "$OUT/probe.py" "$OUT" > "$OUT/host-refusal.log" 2>&1 # expected 2; no CLI
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
python3 "$OUT/verify-results.py" > "$OUT/verification.log" 2>&1
(cd "$OUT" && sha256sum -c hashes.txt)
```

### Exactly one owned guest and eleven ordinary CLI calls

Reused the existing installed-VM definition and qemu64 controller/shim; a small
private Python entry replaces the installer entry, not a new public fixture
architecture. Reused standard owner init/create, pending → owner approve →
resume, approval/config/helper/manual-trigger sequence, but **did not invoke the
standard paired TypeScript fixture**, its synthetic binding writer or its
recovery/DB inspections. Binding instead uses normal native CLI
`client vaults connect --recovery-file`. No synthetic authenticated protocol,
hand-written registration/token/binding, authority bypass or custom server.

GitHub-pinned nixpkgs **`c59305bab2065cfecc4944690d9eedbb56f3a9fa`**;
offline dry run listed ten harness/configuration derivations and no fetch.
Final VM `/nix/store/3lz02lq82snrf9lm8dm6zln4z38xxgbj-nixos-vm`, payload
`/nix/store/qr6vyilygdhvhh8qi18x7bah0fh2gn21-nanosync-blood-only-smoke`.
All **447 guest store paths**, VM and QEMU passed `nix-store --verify-path`;
actual immutable guest probe/payload bytes match OUT. **No Bun in guest closure.**
The preflight's directory-only store-path assumption was corrected to existence
before boot (store paths can be files); no runtime assertion was relaxed.

Actual full exec argv: OUT `qemu-argv.json` / `actual-argv.sh.txt`. QEMU **11.1.1**,
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64`,
**`-machine accel=tcg -cpu qemu64-v1 -nic none -m 2048 -smp 2`**. Exactly
one CPU/NIC option, no masks, KVM, fallback or shares; additional unchanged
`-machine memory-backend=mem0` and `-machine q35,smm=on`. Memfd `share=on` is
not a host-directory share. Kernel **6.18.54** and initrd resolve to the prior
qemu64 inputs. Controller uses bwrap `--unshare-net --die-with-parent
--new-session`, stdin EOF, owned runtime CWD/TMPDIR and
`QEMU_OPTS='-monitor none'`. Guest UID **1000**, only loopback, no host home,
no 9p/virtiofs, read-only EROFS `/dev/vda` store. Both guest CPU flag lists
exactly match the prior qemu64 installer observation: **no AVX/AVX2/SSSE3/
SSE4.1/SSE4.2**. No CPU/instruction-fault attribution is attempted.

Guest root **`/tmp/ns-blood-pos1uzn1`**, umask 077, private HOME/all XDG/TMPDIR,
CWD `work` outside checkout; only copied `bin` prefix on PATH, absent legacy
fallback and disabled core dumps. Full exact argv for every CLI call is in
`guest-records.json`; all add `--json --non-interactive`:

| Calls, in order | Observed result |
| --- | --- |
| `server init --password-file`, `server vaults create --recovery-output` | Both exit 0; generated guest-only owner password, one `blood-guest-smoke` vault |
| `server run --host 127.0.0.1 --port 37003`, `client daemon` | Explicit readiness diagnostics; server has no web UI |
| `client connections add --password-file --wait-ms 0` | Exit 3, exact success/PENDING_APPROVAL envelope and pending device |
| `server devices approve --device-id`, resumed `client connections add --wait-ms 0` | Both exit 0; native registration approved |
| `client vaults connect --server owned --vault ... --path ... --recovery-file ...` | Exit 0, real native binding; recovery file then unlinked |
| Daemon SIGTERM | Exit 0, exact stopped envelope, stdout/stderr EOF, PID 722 reaped |
| `job approve --yes`, `job trigger check --group smoke`, `job run --group smoke` | Exact approved map `{smoke:[check]}`; **one trigger, one job** |

Config has only one unscheduled job: `check`, command `[copied fixture-job,
"completion"]`, group `smoke`. The unchanged helper atomically creates/fsyncs
its harmless output under the bound root. Probe waits for exact
`Started job check (manual)\nJob check exited with code 0\n`, then reads only
the harmless completion marker, **exact bytes `check:manual:` (no LF)**.
Runner PID **760** and server PID **721** each receive SIGTERM, exit **0** and
produce exactly `{"ok":true,"code":"OK","data":{"stopped":true}}` plus LF;
both diagnostic pipes reach EOF, both are waited/reaped. This is normal
unblocked stop observation, not the historical held-poll cancellation boundary.

### Privacy, teardown and verification boundaries

Raw child stdout/stderr remain only in guest memory, never console/log artifacts;
records publish argv with **paths/IDs only**, exit/byte counts, validated public
assertions and the harmless marker. Password is freshly random, regular 0600,
not in argv/env/logs; removed after pending enrollment. Recovery metadata only
is inspected (owned regular 0600, one link); **probe never opens, reads, dumps
or hashes recovery/DB/private registration/receipt bytes**. Normal application
secret-file consumption is unchanged. No user credentials/state or public
runtime networking. No verification-code/token/recovery stdout artifact is
retained. Guest image is ephemeral and not retained.

Initial TCP/TCP6/UDP/UDP6 tables were empty. After ordinary stop and again after
cleanup: no TCP/UDP listeners; TCP TIME_WAIT is not treated as a listener.
Daemon socket/owner absence asserted, all direct children reaped, **zero other
guest UID-1000 processes**, all scratch/state removed with absence assertion.
QEMU/controller child **1727721** exited **0**, no timeout, waited/reaped,
`/proc/1727721` absent; entire **`runtime-pnacoszc`** including store image removed.
Private build store/copied cache/HOME/XDG/TMPDIR and result symlink removed;
`build-cleanup.json` confirms absence. Inert ELFs, sources and nonsecret records
remain only for t41 collection; prior evidence/inputs untouched.

Collector initially assumed one `-machine` option and matched the non-directory
`runtime-paths.json` as a runtime directory. Corrected **collector only** to assert
the three exact machine values and directory-only absence, then verified the
same retained run. No second guest or changed guest probe. Final verifier,
Python AST checks, host refusal and retained/source hashes pass. Safety caps
are hang guards, not timing assertions; no sleep-based test. Offline codehygiene
**0.5.0** exits 1 for scratch density/layout/nesting findings, retained in
`hygiene-final.log`; **not a clean-hygiene claim**. It advertises 0.8.0; no update
installed. Executed guest source is kept byte-identical for review, not restyled
post-run. No product code edits or new Blood test/check/lint gate claims.

| Retained evidence | SHA-256 |
| --- | --- |
| `probe.py` | `d6f94daa422e7b294d23eb506630b00bacf5312587e3ee584cd87d738507b35d` |
| `console.log` | `114e646f4294d5e46f29e7acf51d5191dc1a017e9742dd452803cf6b54a00430` |
| `qemu-argv.json` | `48bccbdc520cf9ca00d9f168189800ab273b9a3359f69ceb4b6da89db2485d3f` |
| `guest-records.json` | `bada063e1e5a3251ff8c51a0328b4486ecfa4cdb5189db7d800cef0dc2f322ca` |
| `final-verification.json` | `5285b9a4b855128957924c2b3aa30866a81cb0adc870d219f9211af0cff19f7d` |
| `hashes.txt` | `0f4ec27566af9ffc091031e8c667748cb597d2682b794da60bba37783b22c83e` |

**t41 independently verifies commands, ABI, privacy and cleanup before acceptance.**
No paired/Bun, cron/file-trigger, installer rerun, held-I/O, portability, actual
hardware, release, CPU-floor or broader milestone claim. After collection remove
only the inactive OUT and locator:

```sh
rm -rf -- /tmp/ns-cli-blood-guest.7tn0VS0X
rm -- /tmp/ns-cli-blood-guest-current
```

## Generic CLI / paired oracle guest prerequisite at `a9fb7a8` — blocked

**BLOCKED before the default fixture: pinned Bun 1.4.2 `--version` terminated
by SIGILL in the one requested TCG `qemu64-v1` guest.** Exit **-4** as reported
by Python subprocess (signal 4), **empty stdout and stderr**. Stopped without
another CPU/model/control, oracle substitution, dependency installation/download,
changed fixture or runtime fallback. This is not a Blood runtime failure or a
paired live-regression pass. **Parent independently verifies.**

Started clean at `a9fb7a8c92a029c74a6f081d555827c43cfe1853`, identical to
cached `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` returned
Already up to date. No fetch or independent remote-freshness claim. Read the
qemu64 generic installer and guest-only local-vault evidence in
`cli-linux-install-evidence.md`, and the generic native-host default regression
below (introduced by `b004f6e`, tested at `ef000c1`). The latter's successful
native-host result is not evidence that its paired Bun oracle executes on this
guest CPU. Only this evidence document changes; all tracked source hashes passed
before this append, including unchanged `interop/cli-server.ts`, helper, legacy
packages, locks, pins and defaults.

### Fresh build and captured inputs

Private 0700 OUT: **`/tmp/ns-cli-generic-guest-live.jkMaBiQS`**. Fresh private
Blood store, copied cached packages, private HOME/all XDG/TMPDIR; build behind
network-disabled bwrap with read-only host filesystem except OUT. Pinned Blood
**0.0.23 #304e45c1**, store vintage **#ce5d0f30**, cached locked Nix shell,
Clang **21.1.8**, `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`. Ordinary optimized
`nanosync_cli.main`, per-command **`BLOOD_CPU=generic`**, no `--dev`, target,
optimization override, patch or installation. The unchanged native helper uses
its ordinary `-Wall -Wextra -Werror -O2` build. Exact commands in OUT `build.sh`;
actual outer invocation from checkout root:

```sh
OUT=/tmp/ns-cli-generic-guest-live.jkMaBiQS
/usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev --setenv OUT "$OUT" \
  -- /bin/bash "$OUT/build.sh" > "$OUT/build.log" 2>&1
```

| Input | SHA-256 |
| --- | --- |
| Fresh optimized generic CLI | `8839ec4633a2522c0a39933b7346003f9c1cfb4c362426fd09663288ef94a836` |
| Ordinary native helper | `b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8` |
| Pinned Bun | `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f` |
| Unchanged default fixture | `6e59bf5b638acea3db72e235bb34c4115c8272703a24740059c54796a526cfbd` |

CLI/helper and a 22-path combined application/Bun closure inventory were captured
as immutable store payload inputs, using the prior 21-path application inventory
and cached pinned Bun's store closure. Fresh CLI readelf/ldd inventories are
retained (`abi.log`, `linked.log`); no missing library reported. No claim that
`BLOOD_CPU` rebuilds every precompiled component, dependency or independent static
regexp input. Existing node_modules was not installed or captured: the oracle
execution prerequisite failed before paired source/dependency capture was needed.

### One owned guest and exact execution blocker

Reused prior VM definition and qemu64 controller/shim, changing only the scratch
payload and guest prerequisite entry. Cached GitHub-locked nixpkgs revision
`c59305bab2065cfecc4944690d9eedbb56f3a9fa`; no local dependency pin. Offline dry
run listed ten harness/configuration derivations, no download/install. Initial
host preflight found Bun absent from the image closure: corrected the scratch
payload's declared runtime inputs and realized it offline again **before any
boot** (`preflight-first.log`, `vm-build-final.log`). No assertion was relaxed.
Final **448** guest store paths, VM and QEMU passed `nix-store --verify-path`.
Exact scratch setup/config/preflight/controller/verifier sources are retained.

Actual commands after setup, from checkout root:

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
python3 "$OUT/setup.py"
"$NIX" build --offline --impure --file "$OUT/guest.nix" \
  --arg first null --arg second null --arg runtimePaths '[]' \
  --arg closureManifest null --out-link "$OUT/result"
python3 "$OUT/preflight.py"
python3 "$OUT/run-vm.py" > "$OUT/controller.log" 2>&1
python3 "$OUT/verify-results.py" > "$OUT/verification.log" 2>&1
```

Final expanded exec argv is captured in `qemu-argv.json` / `actual-argv.sh.txt`:
QEMU **11.1.1** at
`/nix/store/4mmw2bm4ck7hd48b0xpv1ars6xsnjw0m-qemu-host-cpu-only-11.1.1/bin/qemu-system-x86_64`,
**`-machine accel=tcg -cpu qemu64-v1 -nic none -m 2048 -smp 2`**, exactly one
CPU and NIC option, no masks/KVM/fallback/host shares. Existing q35/memfd options
remain; memfd `share=on` is not a guest host-directory share. Kernel **6.18.54**,
prior initrd. Controller uses the prior bwrap network namespace, stdin EOF,
owned runtime CWD/TMPDIR and `QEMU_OPTS='-monitor none'`.

Guest UID **1000**, only loopback, absent host home, no 9p/virtiofs, read-only
EROFS `/dev/vda` store. Both observed CPU flag lists equal the prior qemu64
installer run exactly: **no AVX, AVX2, SSSE3, SSE4.1 or SSE4.2**. Guest scratch
umask 077, private HOME/XDG/TMPDIR, copied CLI/helper prefix-only PATH,
`NANOSYNC_LEGACY_CLI=/absent/legacy`, CWD outside checkout, core dumps disabled.
First and only application/tool execution in guest:

```sh
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun --version
```

It exited **-4 / SIGILL**, stdout `""`, stderr `""`; exact record in
`guest-records.json`. No crash introspection or instruction attribution. **Zero
default fixture invocations and zero Blood runtime invocations.** Real manual,
cron, file update/create/delete, group exclusion, approval-change, server,
SIGTERM and diagnostic EOF assertions were **not reached**. No alternative model,
control, changed fixture, second guest or native-host rerun.

### Privacy, teardown and evidence limits

No synthetic credential, recovery, token or DB was created/read/logged; no real
user state, jobs, mounts, host services/permissions or public runtime network.
Empty TCP/TCP6/UDP/UDP6 tables asserted before and after the prerequisite only;
this is **not** the unreached live fixture's no-listener assertion. Guest scratch
removed and absence asserted. QEMU controller child **1719915** exited **0**,
waited/reaped, `/proc/1719915` absent, no timeout. Entire owned
`runtime-vdfoi6i6`, including store image, removed; no owned QEMU survivor or
runtime directory. Build store/copied cache/HOME/XDG/TMPDIR and result symlink
removed; inert CLI/helper and nonsecret reproduction/provenance records remain
for parent review. `build-cleanup.json` asserts absence. Existing evidence and
inputs untouched.

Verifier and Python AST checks pass; offline codehygiene **0.5.0** exits 0 with
scratch layout/long-line findings retained, **not a clean-hygiene claim**. It
advertises 0.8.0; no update installed. Installer-centric copied controller
`summary.json` has false pass/CPU-info labels; the guest flag records and
`final-verification.json` explicitly verify the **blocked**, not passing, result.

| Retained record | SHA-256 |
| --- | --- |
| `console.log` | `ae22d140947eb51b2546b2c1b14b66773dcc0a563bbefad52436cf9c9a1fc3af` |
| `qemu-argv.json` | `2e46795981e776eae08db3e521e2cc7e926615742fb6b71f23032c3a7fe04875` |
| `guest-records.json` | `b77ed0ac94919c67fbff78f767e7051ef94cc4ff4fdf25c0a7577a6a9e797d3e` |
| `final-verification.json` | `476b47b5d2f1d81f5f55dd74f2e9c20df34e64c1fe0ba11d725fd230b4991d6f` |
| `hashes.txt` | `3a3d58775ef4e6095ec921c175b1d05681a03d088fae042b753d733b1c866f79` |

No product/source/toolchain/default/host changes, agents, staging, commit, push or
goals. No release, CPU-floor, portability, supported-platform, installer rerun or
milestone claim. Parent verification remains pending. After collection, remove
only this new inactive OUT and its locator `/tmp/ns-cli-generic-guest-live-current`.

## Generic optimized ordinary live regression at `ef000c1` — t41 verifies

**PASS: one actual invocation of unchanged `interop/cli-server.ts` default mode,
with the unchanged native helper and a fresh optimized `BLOOD_CPU=generic` CLI.**
This is implementing-agent evidence; **t41 independently verifies**. No checklist,
platform, installer or milestone closure is claimed. Only this document changes.

Started clean on `parity-cli` at
`ef000c10abcbefba10ca3ffa9c5f7c855183863d`; `git fetch origin blood-rewrite`
succeeded and `git merge --ff-only origin/blood-rewrite` returned Already up to
date. HEAD and freshly fetched origin were identical. Read the recent generic
CPU/source-policy, generic installer/qemu64 and guest-only local-workflow proof
in `cli-linux-install-evidence.md`, the paired unmatched/unchanged evidence here,
and the current complete ordinary fixture/helper, including their opt-in boundary
and final teardown. No agents, staging, commit, push or goals.

### Fresh pinned build, actual host and captured closures

Private 0700 OUT: **`/tmp/ns-cli-generic-live.8mcMRlrV`**. Fresh private Blood
store; Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**; cached locked
project Nix shell, Clang **21.1.8**, target **x86_64-unknown-linux-gnu**.
`BLOOD_OFFLINE=1 BLOOD_DAEMON=0`; build and ABI commands behind network-disabled
bwrap. Optimized ordinary `nanosync_cli.main`, **no `--dev`**, no explicit target,
optimization/LTO/linker flags, source/pin/default edits or tool installation.
Only this build command has `BLOOD_CPU=generic`; helper uses its ordinary strict
`-Wall -Wextra -Werror -O2` build. Bun is pinned **1.4.2**. Existing local
node_modules reused without installation; all tracked-file SHA-256 checks passed
before the documentation edit (`source-before.sha256`, `source-after.log`).

| Artifact | Bytes | SHA-256 |
| --- | ---: | --- |
| Fresh generic optimized CLI | 5409120 | `abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a` |
| Fresh ordinary native helper | 16664 | `b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8` |
| Pinned Bun | 79504736 | `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f` |
| Unchanged live fixture | — | `6e59bf5b638acea3db72e235bb34c4115c8272703a24740059c54796a526cfbd` |

Fresh `abi.log`: CLI/helper ELF64 little-endian x86-64 dynamic PIE, GNU/Linux
ABI note **3.10.0**, GNU ISA property **x86-64-baseline**; CLI stripped, helper
unstripped. Bun is dynamic ELF64 EXEC, ABI note **3.2.0**, unstripped. All use
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
CLI direct GLIBC versions reach **2.42**; NEEDED libm, llhttp, pthread, crypto,
sqlite3, curl, unistring and libc. Exact unchanged checkout/Nix RUNPATH and
interpreter `--list` inventories are retained; no missing libraries.
`closures.json` captures resolved libraries, store roots and transitive store
references: CLI **21 paths**, helper **4**, Bun libraries **4**; separately Blood
store references **1**, Clang wrapper **34**, static regexp **1**, Bun tool **5**.
Store-reference counts are inventories, not claims that a tool is standalone.

**Actual runtime is the native host**, AMD Ryzen **3 5300U**, Linux x86_64
**7.0.0-48-generic**; observed CPU flags include AVX and AVX2 (`host-cpuinfo.txt`).
No CPU emulation or masking. This is not an older-CPU runtime test. The supported
generic setting does not rebuild compiler/precompiled components, glibc/shared
libraries, Clang or the independent static regexp derivation. Matching the older
generic artifact digest does **not** make this live host run equivalent to the
older `qemu64-v1` guest runtime or installer proof; neither guest nor installer
was run. ELF notes do not certify a CPU floor, portable ABI or release support.

### One unchanged ordinary fixture and observed assertions

Exact runtime payload argv (no fourth option):

```sh
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun \
  blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture"
```

The existing fixture copies the CLI/helper into its disposable bin prefix,
uses synthetic server/client/vault/enrollment/approval state and prefix-only job
PATH, absent legacy fallback and outside-source CWD. Controller supplies a
cleared application environment, private HOME/all XDG, PATH=/absent, stdin EOF,
umask 077, child-subreaper and payload-free process/bind/connect strace. Runtime
bwrap has private PID/network namespaces, private /tmp and read-only host
filesystem except OUT; namespace-aware interface query and IFF_UP assert only
loopback. No public runtime network, real job, real credential or mutable host
state. External example domains in existing origin checks are validation values.

- Existing manual `check:manual:` and cron `clock:cron:` result assertions,
  group exclusion and clean SIGTERM stopped JSON pass.
- Paired Blood runner **237** and Bun runner **284** (namespace PIDs): each
  exact ready/manual result, then exactly one update/create/delete result:
  `watch-update:update:owned-source.txt`,
  `watch-create:create:owned-created.txt`,
  `watch-delete:delete:owned-created.txt`. Each has exactly **8** diagnostic
  lines, **0** unmatched-mutation starts, **0** unchanged-source repeat starts
  through later create/delete scan gates, other group absent and final result
  rereads correct. Both stop with exit **0** and exact stopped-true OK JSON.
- Existing changed-approval startup refusal and later changed configuration
  while the ordinary holding helper owns a descendant pass: exit **2**,
  OPERATION_FAILED/configuration-changed diagnostic, empty stdout and diagnostic
  pipe EOF. That **default-mode prerequisite remains present**; no held-heartbeat,
  admission, poll, lease, timeout, overlap, rename, symlink, spawn, missing-exec
  or state-handoff **opt-in** was enabled.
- Existing ordinary server assertions and all four server SIGTERM/stop checks
  pass, including proxy-origin and synthetic old-schema checks. Final fixture
  success line observed, tracked children awaited and fixture scratch removed.

`live.json` retains only allowlisted synthetic paired summaries, success/EOF and
cleanup metadata. The **2151 bytes** of unrelated synthetic enrollment stderr
were drained/discarded in memory, not persisted; no password, recovery, token,
key, DB or arbitrary stream dump. `process.trace` contains only process lifecycle
and connect/bind metadata, no exec argv, environment, headers or payloads.
Offline verifier checks all **80** INET bind/connect records are IPv4
**127.0.0.1**, ports **32831, 36147, 39195, 39495** (plus port-0 reservation).

### Commands, first result and exact cleanup

Build (from checkout root, inside network-disabled bwrap with pinned Blood/Nix
on PATH); exact compiler environment is in `build.log`:

```sh
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-cli-generic-live.8mcMRlrV
cd blood-client
nix develop --offline path:. --command bash -c '
  set -eu
  BLOOD_CPU=generic blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
  "$BLOOD_CC" -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$1/job-fixture"
' bash "$OUT"
```

Actual live command from checkout root, with the same pinned Nix PATH:

```sh
/usr/bin/timeout --signal=TERM --kill-after=15s 150s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --new-session --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py"
/usr/bin/bwrap --unshare-net --die-with-parent --bind / / --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/verify.py"
```

The timeout is an outer hang guard only and **did not fire**. Initial controller
preflight stopped **before any fixture/CLI launch**: read-only host `/sys` lists
host interfaces despite private networking. Replaced only that collector check
with `socket.if_nameindex()` against the actual namespace; retained
`preflight-first.log`. The **first and only actual fixture invocation passed**;
no fixture assertion/expectation or source adjustment. Build, ABI, live controller
and offline verifier all exit **0**. An initial manifest check accidentally
included its own changing temporary output; removed that temporary file and
regenerated/verified the manifest, without another runtime invocation.

Collector reaches ECHILD after adopting/reaping default prerequisite orphans
**317 (raw status 9)** and **326 (raw status 0)**. These are not extra opted-in
jobs. No remaining children, `/tmp/ns-cli-server-*` scratch or TCP/TCP6 listeners
inside the namespace; namespace exits. Host executable-link scan finds no live
OUT/fixture executable. `cleanup.json` records exact removal of OUT's `store`,
`nanosync`, `job-fixture`, `home`, `config`, `cache`, `data`, `state`, `runtime`
and `/tmp/ns-cli-generic-live-current`. No installed prefix, server state or
runtime survives; only inert scripts, public summaries, trace/provenance/hash
logs remain. No previous evidence/dependency tree removed; ordinary compiler
caches/Nix store outputs remain inactive.

OUT `hashes.txt` SHA-256:
`13e24ba8dc067daa5a306acd55568bb517bd13d7d5bffb04e24523044a228e55`;
all entries verified after cleanup. t41 can collect/verify the logs before
removing exactly `rm -rf -- /tmp/ns-cli-generic-live.8mcMRlrV`. Rebuild artifacts
before reproducing; retained verifier intentionally requires them.

Not rerun: optional CLI check/lint, unit/workspace, unrelated opt-ins, PTY,
installer, VM or other-platform matrices. No source, fixture, default, dependency,
toolchain, portability/user-policy or milestone change. No sustained watcher,
intermediate-transition delivery, blocked-I/O/concurrency or older-CPU guarantee;
existing stuck-I/O join/shutdown limits remain separate.

Latest bounded check: [stable owned directory symlink at `6be6d8a`](#stable-owned-directory-symlink-at-6be6d8a--t41-verifies).
Previous bounded check: [literal CLI spawn contract at `dafde73`](#literal-cli-spawn-contract-at-dafde73--t41-parent-verifies).
Previous bounded check: [same-job manual overlap at `98011af`](#same-approved-job-two-live-manual-groups-at-98011af--t41-independently-verifies).
Latest bounded fix: [post-cleanup owned-child exit diagnostics at `4dbe7eb`](#post-cleanup-owned-child-exit-diagnostics-at-4dbe7eb--t41-verifies-before-integration).
Previous bounded fix: [constant release-conflict diagnostic at `618246f`](#constant-release-conflict-diagnostic-at-618246f--t41-independently-verifies).
Previous bounded check: [reverse ordinary approved lease replacement at `bed2c85`](#reverse-ordinary-approved-lease-replacement-at-bed2c85--t41-independently-verifies).
Previous bounded regression: [paired unmatched/unchanged file scans at `0a32b04`](#paired-unmatchedunchanged-file-scans-at-0a32b04--t41).
Previous bounded rehearsal: [CLI state handoff at `4621f69`](#cli-state-handoff-at-4621f69--independent-t41-verification-pending).

Current continuation: [destructive poll characterization at `832aeda`](#destructive-poll-characterization-at-832aeda--t41-no-production-change).
Previous continuation: [ordinary live admission regression at `4553dca`](#ordinary-live-admission-regression-at-4553dca--t41).
Previous continuation: [standalone Curl admission heartbeat at `903224c`](#standalone-curl-admission-heartbeat-at-903224c--t41).
Previous continuation: [admission-heartbeat plan at `262edaa`](#admission-heartbeat-plan-at-262edaa--t41-no-runtime-change).
Previous continuation: [paired production file triggers at `cf1ae73`](#paired-production-file-triggers-at-cf1ae73--t41).
Previous continuation: [one held later periodic heartbeat at `7f72e21`](#one-held-later-periodic-heartbeat-at-7f72e21--t41).
Previous continuation: [ordinary live file-trigger coverage at `52c9af7`](#ordinary-live-file-trigger-coverage-at-52c9af7--t41).
Prior live run: [bounded heartbeat/job regression at `b4e9860`](#bounded-live-heartbeatjob-regression-at-b4e9860--t41).
Implementation: [typed-callback heartbeat integration at `00ef835`](#typed-callback-heartbeat-integration-at-00ef835--t41).
The policy-only results below remain historical; [snapshot runtime wiring](#runtime-snapshot-integration-from-4307122)
and the prior heartbeat feasibility blocker are preserved separately.

## Disposition

Production-independent first implementation slice; **ordinary serial runner unchanged**.
Clean isolated `/home/firesquid/worktrees/nanosync/parity-cli`, branch `parity-cli`:
`git fetch origin blood-rewrite` succeeded, `git merge --ff-only origin/blood-rewrite`
reported `Already up to date.` HEAD/origin both
`03bc547c78fb225842b4394c5e59ea0c0d7ce00c` before edits.
Parent `mac-mini/t41` independently reviews/verifies/integrates. No active goal
contract amendment, checklist closure or platform-gate pass is claimed.

## Policy and reporting boundary

`cli/jobs_backlog.blood` contains a private, owner-only state transition, not a
runner, worker or I/O adapter. Each selected job gets its own state:

- Offer only **actual callbacks** returned by `take_job_cron`. First becomes pending;
  further callbacks while pending increment `skipped`, retaining exactly one pending.
  Jobs do not share slots or counters. Running subprocess count is not this slot.
- After held I/O completes and its result is consumed, the owner takes one
  `JobCronBatch { pending, skipped, saturated }`. This is the **structured reporting
  boundary**: skipped counts surface alongside at most one admission candidate,
  then reset. There is no catch-up loop or replay of skipped callbacks.
- Counts are exact through `u64.MAX`; further increments retain MAX and set
  `saturated` (meaning **at least MAX**, not an exact total). Reporting resets both.
- Stop cancels any pending occurrence and counts it as skipped once. Repeated stop
  is idempotent; subsequent offers cannot produce a candidate or inflate counts.
  After held completion drains/discards, take the final batch even with no candidate
  so shutdown skips surface before child stop/reap/release.
- Reporting does **not** grant permission to start. The sole owner must discard
  any taken candidate on stop and call fresh `start_job` admission: exact approval,
  interruption, current lease heartbeat, approval again, interruption, then start.
  Admission rejection/failure remains its own error, not a skipped-counter increment.

These are per-report, in-memory counts of suppressed **observed callbacks** and
stop cancellations. They do not invent civil occurrences that the existing timer
already omits when owner service itself stalls, measure elapsed seconds, persist
across crashes, or promise report delivery after output failure. **No live CLI
message/JSON field was added**; an eventual integration must publish these batches
through diagnostics and preserve output-failure cleanup. It must separately verify
asynchronous admission, late/stale result rejection and real drain/join.

## Deterministic checks

Five new tests use the real `job_cron_timer`/`take_job_cron` implementations with
`std.sys.Clock.Test`; no real-time sleeps or elapsed-time deadlines:

- Five serviced recurring callbacks retain one and report four skipped once; a
  separately timed one-shot job is consumed independently while the first waits.
  Fresh later callback is admitted as a new candidate, not a catch-up burst.
- One-shot exhaustion and a delayed recurring service yield one callback each;
  unobserved ticks are explicitly not counted/reconstructed.
- Exact MAX, overflow saturation, report reset, stop cancellation/idempotence and
  offers after stop are checked directly.
- Existing `HeldRunnerSnapshot` explicit ticket/completion barrier and
  `JobRunnerIo.Scripted` from `jobs_run_tests` hold three real timer callbacks
  without admission. Wrong-ticket completion cannot unblock it; completion/result
  consumption yields one candidate and two skips. All six actual `start_job`
  admission boundaries cover pre/post approval failure, heartbeat failure,
  interruption before/after heartbeat, and accepted fake child ownership.
- Stop before/after modeled completion discards the result, reports three skips
  including cancellation, and has zero scripted starts. Accepted fake children
  are killed/reaped before release. Existing serial manual/file dispatch,
  synchronous heartbeat, read failure and output-failure tests remain passing.

The older local capacity-stop fixture remains explicitly historical; it is not
the approved policy or a production implementation. No actual synchronous read
is suspended by these barriers; no worker, concurrent service or transport is tested.

## Exact results and reproduction

Linux x86-64; Blood `0.0.23` (`304e45c1`, store `ce5d0f30`), existing pinned
project Nix shell, offline. Private retained OUT:
`/tmp/ns-parity-cli-03bc547-backlog.mgwVHl`.

| Gate | Exact final result | OUT log |
| --- | --- | --- |
| CLI tests, default engine | **69 passed**, 0 failed/skipped/refused | `final-test.log` |
| Backlog/owner/timer tests, native engine | **29 passed**, 0 failed/skipped/refused | `final-native.log` |
| CLI check | Exit **0** | `final-check.log` |
| CLI lint | Exit **0**, **0 findings** | `final-lint.log` |
| CLI build | Exit **0**, not executed/installed | `final-build.log` |
| Diff/index/runtime-source scope | Passed | `scope.log` |

From checkout root, choose a fresh OUT:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=$(mktemp -d /tmp/ns-parity-cli-03bc547-backlog.XXXXXX)
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
cd blood-client
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_backlog_tests.blood cli/jobs_run_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

An initial lint run correctly rejected unwired public exports and unmarked value
structs. Kept this slice private and marked value snapshots `Copy`; all final gates
above were rerun. No suppression or production wiring was added. Codehygiene does
not support Blood; its skill was read, Blood lint/manual small-diff review used.
Read CLI instructions, Blood guide/effects/testing, baseline/checklist, job docs,
prior serial/barrier/timing and arm64 evidence, ponytail and reporting instructions.

## Limits and cleanup

Only backlog code/tests, owner-seam tests, this evidence and the running
[Linux-agent handoff list](LINUX-AGENT-HANDOFF.md) changed. No native process/clock,
crypto, authentication, transport, server/daemon/mobile, tooling, pins, defaults,
other agents, staging, commit, push or goal changes. No new dependency installation.
No actual job, listener, CLI runtime, VM or background worker was launched.

Removed the private Blood store, unexecuted build and temporary OUT pointer;
only logs remain in OUT. No checkout `.blood`, node_modules or installed prefix
was created. No owned runtime remains. After parent review remove:
`rm -rf -- /tmp/ns-parity-cli-03bc547-backlog.mgwVHl`.

Not rerun: full workspace, TS differentials, command/PTY/installed-prefix matrix,
live I/O/jobs, native process/deadline tests, release/installers or other platforms.
Linux arm64 build **and** installed runtime remain blocked as linked in the handoff;
macOS remains separate. This slice is not evidence of live blocked-I/O behavior.

## Runtime snapshot integration from `4307122`

### Disposition and ownership

First **real production integration** of the approved backlog, limited to one
read-only main-loop filesystem snapshot. Isolated branch `parity-cli` started clean
at pushed `4307122`. `git fetch origin` succeeded; there is no remote `parity-cli`
branch, so that initial merge target was rejected without changes. The correct
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.`
No staging, commit, push, goal, delegation or unrelated runtime changes.
Parent `t41` reviews/verifies/integrates; no parity checklist closure is claimed.

`jobs_run.blood` now wires `LiveJobSnapshotWorker` and `LiveJobRunnerSnapshot`
into the actual `run_jobs_owner` loop. Startup approval/snapshot/claim stay serial
and still precede schedule arming. Only the later snapshot runs on a dedicated
`std.sys.Thread`. Its input is an owned root string; its output is exactly one
`Result<Map<str, str>, Failure>`, transferred by consuming the linear join handle.
There is no external completion queue, reusable ticket, cached permit, detached
work or second snapshot slot. Snapshot traversal/security and native code are unchanged.

While the worker is held, the owner only checks interruption, reaps existing
children, offers actual `take_job_cron` callbacks to per-job backlogs, and waits
using the existing timer-aware 25 ms cap. It cannot request HTTP, poll, approve,
heartbeat, admit or start from this wait transition. A failed spawn stops rather
than silently falling back to an owner-blocking read. Caller thread authority is
forwarded; the runner does not override a denied thread provider. `jobs.blood`
only forwards the added `Threads` requirement; `main` already holds it.

Every ordinary failure/stop path joins the owned thread **before** backlog
cancellation diagnostics and existing child stop/reap/lease release. Owner errors
are retained across join; worker failures are not successful empty snapshots.
Interruption is checked again after join before exposing the result. With no
external result-delivery API, stale/duplicate delivery is structurally unavailable.
The owner consumes/publishes the exact map once, performs existing file dispatch,
and then drains at most one cron candidate per job using unchanged `start_job`
checks: exact approval/binding, interruption, current-lease heartbeat, approval
again, interruption, native start. Manual-before-file ordering and the one-second
**post-work** poll cadence remain intact; coordinator/admission waits remain serial.

Skipped **observed callbacks** now use established `diagnostic` output, once per
batch/job. Exact counts, `at least MAX` saturation, and `including 1 canceled
pending callback` are distinct. Stop reports even without an admission candidate.
No missed civil ticks are inferred, persisted or replayed. Reporting failure cannot
prevent existing cleanup; as before, failed output cannot guarantee delivery.

### Pinned compiler/service verification

Blood **0.0.23**, compiler `304e45c1`, store `ce5d0f30`, existing offline pinned
Nix shell, Linux x86-64. Retained evidence OUT:
`/tmp/ns-parity-cli-t41-snapshot.Rdh1Yd`.

- `services.log`, `snapshot-mechanism.log`, `threads.log`, `thread-map.log`:
  inspected pinned declarations/implementations, not newer online API assumptions.
  `std.os.Libc`/`FdAtSys` are explicitly shareable thread-safe services; snapshot
  descriptor methods require only libc, open their own descriptors/cursors, and
  close them on structured exit. No owner descriptors/maps cross threads.
- `std.sys.Thread.spawn` promises a dedicated OS thread or a returned failure,
  with no pool-style inline fallback; `Thread.join` consumes/reaps its linear
  handle and returns the owned result. `PoolTasks` can run inline under resource
  exhaustion, so it was not used for this boundary.
- A temporary read-only native probe passed (`probe-check.log`, `probe-native.log`),
  then was removed. The compiler correctly refused a stateful provider forwarded
  into a dedicated thread (`thread-tests-6.log`, `worker_violation`). Final design
  instead keeps the factory owner-side; test state is explicitly moved through
  `HeldSnapshotRequest`/`Shared`, and released inside the worker. The production
  worker reaches only the existing read-only snapshot and stateless libc provider.
  No unsafe cast, FFI shim, runtime-internal thread API or suppression was added.

### Actual production transition tests

Nine additional deterministic tests exercise the real owner/snapshot/timer/backlog
transitions, not another copied runner. Dedicated native workers are genuinely
held by explicit shared-state barriers; only the owner advances `Clock.Test`.
There are no wall-clock sleeps, host clock changes, elapsed-time correctness
assertions, sockets/listeners, real job starts or native signal/process tests.

- Three actually serviced recurring callbacks retain one and report exactly two
  skips. Manual start precedes the held snapshot; no admission occurs inside it;
  one file create precedes one checked cron start after consumption.
- The next destructive poll occurs exactly at fake 4000 ms, one second after
  snapshot/file work completed at 3000 ms. A second separately joined snapshot
  with the same exact files produces **no second diff/file start**. Captured stderr
  checks all start/skip messages and single-report ordering exactly.
- A recurring timer and an independently exhausted one-shot retain separate
  pending candidates and counts during the real held worker. A later exact
  identical result yields no changes and no duplicate candidate.
- Stop before completion joins/discards without admission. The callback at the
  final advanced-but-unserviced tick is **not** counted. Stop immediately after
  completion also discards without file/cron admission and reports cancellation.
  Captured output distinguishes two versus three observed/canceled counts.
- Held read failure, owner reap failure, and thread denial fail closed, with
  existing child stop/reap/release order after drain. Fresh file admission rejects
  either approval check, heartbeat failure, and both interruption checks after
  the actual held result; accepted starts retain existing fake child ownership.
- Exact diagnostic text covers saturation and cancellation. Broken-pipe reporting
  cannot prevent child cleanup/release. Existing startup, serial trace/admission,
  output-after-accepted-start, historical barrier and timer tests still pass.

Historical `HeldRunnerSnapshot` tests remain labeled simulations. Their old capacity
fixture is not the production policy. The old synchronous-trace tests use a small
synchronous snapshot adapter; new held-worker tests use the **actual live snapshot
owner adapter** with only read-worker creation replaced by an explicit-barrier factory.
Native worker tests were repeated three additional times, without timing sleeps.

### Exact final gates and reproduction

| Gate | Final result | OUT log |
| --- | --- | --- |
| All CLI tests, default engine | **78 passed**, 0 failed/skipped/refused | `final-test.log` |
| Owner/backlog/timer tests, native | **38 passed**, 0 failed/skipped/refused | `final-native.log` |
| Owner tests, native, three repeats | **24 passed each**, 0 failed/skipped/refused | `repeat-native-{1,2,3}.log` |
| CLI check | Exit **0** | `final-check.log` |
| CLI lint | Exit **0**, **0 findings** | `final-lint.log` |
| CLI build | Exit **0**, binary not executed/installed | `final-build.log` |
| Whitespace/index/scope/cleanup | Passed | `scope.log`, `cleanup.log` |

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-snapshot.XXXXXX)
cd blood-client
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Blood lint/manual small-diff review used; codehygiene's skill was read but its
supported languages do not include Blood. Compiler-guided iteration corrected
service authority, companion privacy, explicit Vec types, multi-error retention
and one redundant scalar copy; no lint suppressions or dependency changes.

### Limits and cleanup

A blocked kernel filesystem call is not forcibly canceled: stop deliberately waits
for the snapshot to return and joins it. Thus a stuck filesystem can delay shutdown;
this slice does not promise a bounded drain timeout or make filesystem enumeration
an atomic point-in-time view. Snapshot identity/fresh approval checks are unchanged.
Timer service can still stall during serial coordinator/admission/file-dispatch
work; no broader async admission, HTTP/poll/lease/approval overlap is claimed.

Only CLI runner/caller/backlog comments/tests and evidence/handoff changed. No native
process/signal/security, dependency, pin, default, transport, server/daemon/mobile,
installer, host clock or other-platform changes. No real CLI job/runtime/listener
was launched; only owned compiler/test subprocesses and joined read-only test workers.
Removed the private Blood store, unexecuted binary and temporary OUT pointer;
retained logs only. No checkout `.blood` or installed prefix was created. Parent
may remove `/tmp/ns-parity-cli-t41-snapshot.Rdh1Yd` after review.

Not rerun: full workspace, TS differential/live I/O or jobs, native process/deadline,
command/PTY/installed-prefix/release matrix, Linux arm64 or macOS. Their existing
gates remain separate; this is not broader platform or full CLI parity closure.

## Periodic heartbeat feasibility at `03ce204` — blocked for t41

Started clean at `03ce204504eedc50481bb3413f1bc5bfc3ef0517`; no fetch,
merge, staging, commit, push, goal or other agent. Read Blood/ponytail skills,
CLI instructions, the snapshot implementation/tests and preceding snapshot/live
evidence. Installed Blood reports **0.0.23**, compiler **304e45c1**, store
**ce5d0f30**. This is a source-level feasibility result, not a worker/test pass.

**Stopped before implementation:** forwarding the existing shareable HTTP service
into a dedicated worker does not preserve arbitrary caller-installed cancellation
state. The current CLI-only API cannot capture that state, and this task prohibits
changing transport/provider defaults or cancellation. No alternate runner or
additional simulated HTTP proof was authored.

Exact checked-in evidence for independent verification:

- `cli/main.blood:143-146` supplies `nanosync_http_curl.Curl` to the CLI.
  `cli/jobs.blood:45-53` calls existing `post_json` with **5000 ms**, unchanged
  endpoint/body/auth/vault handling and failure mapping. `cli/jobs_run.blood`
  currently executes the periodic heartbeat and following destructive poll
  synchronously through `JobRunnerIo.request`.
- `http/http.blood:3-12` declares `Native` shareable, but explicitly documents
  **thread-local borrowed descriptors**. Its `cancel_fd` and `peer_fd` operations
  are setters only; there is no capture/getter or request-scoped cancellation
  input. `http-curl/curl.blood:11-16,23-25` forwards them to the C ABI.
- `http-curl/http.c:23-42` initializes each thread's `cancel_fd` and `peer_fd`
  separately to **-1**. The progress callback reads those thread-local slots.
  A newly spawned thread does not inherit the owner's configured slots merely
  because the Blood service is shareable.
- `http-curl/http.c:182` checks cancellation before request initialization;
  `:222-225` preserves the passed timeout, sets `NOSIGNAL`, and disables progress
  when both current-thread descriptors are negative. Moving a request from an
  owner with either descriptor installed to a fresh worker therefore changes
  both the initial cancellation check and ongoing progress cancellation.
- `daemon/worker.blood:34-35` explicitly installs/resets its known cancellation
  descriptor inside its worker. This is evidence of the existing required
  mechanism, not authorization to reuse/change daemon behavior. The CLI runner
  has no equivalent known descriptor input to transfer.

Important qualification: the ordinary standalone CLI entrypoint does **not** set
these HTTP descriptors; repository caller search finds no such setter in `cli/`.
For that particular default execution, both owner and fresh worker slots would
be disabled. This report does **not** claim that ordinary CLI invocation currently
loses an enabled cancellation descriptor. The unresolved requirement is unchanged
caller-supplied HTTP service/cancellation: public `run_jobs` and `job_command`
accept `nanosync_http.Native`, without a disabled-cancellation precondition.
Shareability proves availability across threads, not TLS-state inheritance.
Assuming disabled slots, resetting them, or substituting a provider would narrow
that existing contract rather than demonstrate preservation.

No runtime/test code changed. Existing one-operation snapshot ownership, stop/join,
approval/admission/lease behavior, counts and serial HTTP paths remain untouched.
No network, credentials, jobs, process-start fixture, compiler/test build or new
simulation ran. Documentation whitespace/scope/index checks only; previous test
counts above were **not rerun**. Parent `t41` independently verifies this blocker;
no parity checklist closure is claimed. Resumption requires resolving how the
existing HTTP cancellation context is preserved without violating the authorized
boundary, rather than silently treating shareable service authority as that proof.

## Curl cancellation handoff helper from `0d7f962` — t41 bounded slice

Started clean at pushed `0d7f96249425df5a5029a9d1545a319d64c4551e` on
`parity-cli`. `git fetch origin` succeeded; `git merge --ff-only
origin/blood-rewrite` reported `Already up to date.` HEAD and fetched upstream
were both that revision. Parent `t41` independently verifies/integrates; no
checklist closure, staging, commit, push, goals or agents.

### Implemented boundary

**Stopped at the authorized curl-provider helper, not a heartbeat worker.**
`http-curl/curl.blood` now exposes an opaque, typed `CancellationContext` with
explicit `capture`/`restore`, backed by two narrow C functions and manifest
symbols. Capture copies both current-thread slots without altering them. Restore
sets both current-thread slots, including disabled `-1` values. No close, dup,
read, descriptor ownership transfer, global context or replacement provider.
`cancellation.h` records the C ABI and borrowed lifetime requirement.

Worker usage is deliberately explicit: capture on the owner; capture the worker's
previous slots, register `defer CancellationContext.restore(previous)`, then
restore the input before any request. Join every worker using that capture before
its owner closes or reuses either descriptor. Captures are borrowed snapshots,
not independent fd ownership or permission to retain them after join/release.
The helper has no fallible initialization or request operation. The structured-exit
pattern is tested; it is not wired into any production worker or caller here.

The original missing capture mechanism is resolved **only for explicit Curl
callers**. Generic `nanosync_http.Native` still has no context-transfer contract;
shareability alone remains insufficient. Public `run_jobs`/`job_command` accept
that generic service, so periodic heartbeat, admission, poll and embedded callers
remain serial. No CLI entrypoint/default route change or speculative integration
was added. This is not live blocked-HTTP/timer evidence or full t41 completion.

### Deterministic tests and exact checks

Pinned Blood **0.0.23**, compiler **304e45c1**, store **ce5d0f30**, existing offline
Nix shell, Linux x86-64. Retained log-only OUT:
`/tmp/ns-parity-cli-t41-cancel.8asJCW`.

- `http-curl/cancellation_tests.c` is a standalone native test including the real
  implementation, not an exported production test probe. Four matrices cover
  disabled, cancel-only, peer-only and both slots on disposable local pipes and
  joined pthreads. A mutex/condition barrier proves installation before readiness
  is changed. It checks fresh-thread `-1` initialization, read-only capture,
  distinct worker previous slots, both transferred slots, existing progress
  cancellation and request preflight `CURLE_ABORTED_BY_CALLBACK`, restoration,
  unchanged owner slots and disabled-slot isolation. The canceled request uses an
  empty URL, so even a regression cannot transfer. Tests retain the cancel byte,
  check peer EOF, reset TLS and successfully close every fd only after join.
  Closing the unborrowed peer write end is the intentional peer-HUP trigger.
- Two Blood native tests exercise the actual public helper/manifest ABI and
  compiler-approved typed context transfer on dedicated owned threads. Disabled
  slots check the defer pattern on fallthrough, early return and propagated
  failure, and denied spawn returns its argument without changing owner slots.
  Live/distinct fd behavior belongs to the C matrix, not these disabled-slot tests.
  Initial compiler refusal of assertion-service capture was fixed by returning
  plain data and asserting only on the owner; no suppression or authority bypass.
- No sleeps, elapsed-time assertions, signals/reap changes, sockets/listeners,
  credentials, real jobs or host networking. Curl loopback tests were **not run**.

| Gate | Exact final result | Log in OUT |
| --- | --- | --- |
| C pipe/thread matrix, strict Clang warnings | 4 cases passed, repeated **5** times | `final-c-native.log` |
| Curl helper + existing rejection tests, native | **3 passed**, 0 failed/skipped/refused | `final-curl-native.log` |
| All CLI tests, default engine | **78 passed**, 0 failed/skipped/refused | `final-cli-test.log` |
| CLI owner/backlog/timer tests, native | **38 passed**, 0 failed/skipped/refused | `final-cli-native.log` |
| Curl + CLI check | Exit **0** | `final-check.log` |
| Curl + CLI lint | Exit **0**, **0 findings** | `final-lint.log` |
| CLI build, not executed/installed | Exit **0** | `final-build.log` |
| Whitespace/index/scope/cleanup | Passed | `scope.log`, `cleanup.log` |

Reproduction from checkout root (choose a fresh OUT):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-cancel.XXXXXX)
cd blood-client
nix develop --offline path:. --command bash -c '
  set -eu
  "$BLOOD_CC" -std=c11 -Wall -Wextra -Werror -pthread http-curl/cancellation_tests.c -lcurl -lcrypto -o "$1/cancellation-tests"
  for iteration in 1 2 3 4 5; do "$1/cancellation-tests"; done
' _ "$OUT"
nix develop --offline path:. --command blood --db "$OUT/store" test http-curl/cancellation_tests.blood http-curl/http_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check http-curl cli
nix develop --offline path:. --command blood --db "$OUT/store" lint http-curl cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Read Blood/ponytail/codehygiene skills, CLI instructions, pinned FFI/effects/testing
guides, this periodic-heartbeat section, curl C/manifest/Blood wrapper, shared HTTP
service and all setter callers, CLI job request/owner/entrypoint, existing worker
and native test patterns. Codehygiene JSON was run on the touched C/header/tests;
its long ABI-name and explicit test setup/restoration duplication warnings were
reviewed and retained rather than obscuring the ABI or synchronization. Split the
matrix initializer's dense line; Blood lint covers Blood. Codehygiene reports an
available update (installed 0.5.0, available 0.8.0); no tool/dependency changed.

### Cleanup and remaining limits

Only curl helper/header/manifest/tests and this evidence/handoff changed. Existing
request/callback behavior, timeout/authentication/defaults, generic service API,
CLI slots/runner, native signal/reap, daemon/server/mobile, pins and dependencies
are unchanged. No other-platform API or runtime integration was added.

Removed the private Blood store, native test executable, unexecuted CLI binary and
temporary OUT pointer. Logs only remain; all test workers joined and all test pipe
fds closed. No checkout `.blood`, installation or owned background runtime remains.
Parent may remove `/tmp/ns-parity-cli-t41-cancel.8asJCW` after verification.

Not checked: live/host-network HTTP, heartbeat worker integration, full workspace,
TS differential, installed/release/PTY/command matrix, Linux arm64 or macOS.
Borrowed lifetime must be honored by any future caller; there is no automatic fd
ownership or cancellation/drain deadline. Periodic heartbeat remains serial and
can still stall owner timer service during its existing request.

## Periodic curl heartbeat ownership blocker at `7440c32` — t41

Started clean on isolated `parity-cli` at
`7440c329171d0b9a09b5f7c66e0a5d121a527dbc`. `git fetch origin blood-rewrite`
succeeded; fetched upstream was exactly that revision. `git merge --ff-only
origin/blood-rewrite` reported `Already up to date.` No other agents, staging,
commit, push, goal, dependency or milestone/default changes. Parent t41 reviews
independently; **no heartbeat implementation or parity closure is delivered**.

### Bounded attempt and stop decision

Read Blood/ponytail skills, CLI instructions, preceding curl cancellation and
snapshot evidence, curl helper/provider/tests, generic HTTP service, ordinary
CLI entrypoint, job command/request/runner callers and existing worker tests.
Only CLI dispatch/job/worker/tests were attempted; no C or transport edit.

The attempted entrypoint selected an explicit curl heartbeat adapter, retaining
serial public `job_command` / `run_jobs` wrappers for generic providers. Only the
periodic main-loop heartbeat used an owned worker. Claim, admission heartbeat,
destructive poll and release stayed on the owner. Its request argument owned
clones of remote/group/lease plus the typed borrowed cancellation capture. The
worker execution helper captured previous worker TLS, deferred restoration,
restored the input, and called the unchanged `job_request`. The snapshot wait/join
was generalized for the heartbeat result, with the same timer/reap/backlog work,
owner-failure catch, unconditional join and post-join interruption check.

Blood **0.0.23**, compiler **304e45c1**, store **ce5d0f30** refused the actual
production build, not just a test fixture:

```text
[access] rejected worker_violation: a dedicated thread may only reach
`shareable` services or `std.tasks.Tasks`, backed by resolved stateless layers
(including every service of a multi-service layer): mark the service
`shareable` if safe, or call it before spawning and pass its result in
(nanosync_cli:nanosync_cli.run_jobs_owner)
at cli/jobs_run.blood:309:13 (expr 226)
309 | if !JobHeartbeat.send(remote, group, lease, mut schedules, mut backlogs,
      mut children, timer, machine)? { break }
error: 1 definition(s) refused
```

The retained patch's spawn entry calls `execute_job_heartbeat(move work)`;
`JobHeartbeat.send` is the owner dispatch operation, not intended worker work.
Stopped here rather than marking mutable owner dispatch/services shareable,
bypassing ownership, dropping cancellation state, changing timeout/cleanup,
or adding a second runner. This is a compiler refusal of this bounded dispatch
implementation, **not proof that every possible CLI-only design is impossible**.
A compiler diagnosis or a separately reviewed dispatch design is still needed.

Earlier diagnostics also rejected generic service operations (`not_built_yet`);
the attempt replaced that with an owner-only completion callback and a generic
join function. Existing 24 runner tests then passed (`third-test.log`). A
caller-frame fake HTTP provider was rejected (`worker_violation`, `param 0`),
so barrier state was instead moved through a test-worker argument and fake
providers installed inside its helper, following the snapshot pattern. Final
heartbeat tests still refused at the owner dispatch operation. **No new
heartbeat runtime transition, timeout, stale-lease or cancellation test passed.**
Their authored countdown/Clock traces are not evidence of runtime behavior.

### Exact checks and retained reproduction

Private OUT: `/tmp/ns-parity-cli-t41-heartbeat.TmvE6c`. `attempt.patch` contains
all five attempted CLI files, including the new worker file, against clean
`7440c32`; it is inert text, not applied to this checkout. `build-probe.log`
records the production build refusal (exit 1); `heartbeat-test-6.log` records
24 existing passes and 4 new refused tests (exit 2). Earlier numbered logs
preserve intermediate diagnostics. The attempted code was then restored to
`7440c32`, and the untracked worker file removed. Only this evidence changed.

Reproduce the refusal in a disposable checkout of `7440c32` by applying the
retained `attempt.patch`, then running from `blood-client` with the existing
pinned offline Nix shell:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync-probe"
```

The following **restored-baseline** checks passed; they do not validate the
rejected heartbeat implementation:

| Gate | Exact result | Log in OUT |
| --- | --- | --- |
| Existing native local-pipe curl cancellation matrix | Strict Clang C11 warnings, pthread build; executable exited 0 on all 5 repetitions | `final-c-native.log` |
| Curl cancellation helper + rejection tests, native | 3 passed, 0 failed/skipped/refused | `final-curl-native.log` |
| All CLI tests, default engine | 78 passed, 0 failed/skipped/refused | `final-cli-test.log` |
| CLI runner/backlog/timer tests, native | 38 passed, 0 failed/skipped/refused | `final-cli-native.log` |
| Curl + CLI check | Exit 0 | `final-check.log` |
| Curl + CLI lint | Exit 0, 0 findings | `final-lint.log` |
| Ordinary CLI build, not executed | Exit 0 | `final-build.log` |

Commands were the same pinned offline commands in the preceding helper slice:
C `cancellation_tests.c` compiled with `-std=c11 -Wall -Wextra -Werror -pthread
-lcurl -lcrypto`, then five runs; Blood `test
http-curl/cancellation_tests.blood http-curl/http_tests.blood --engine native`,
`test cli`, `test cli/jobs_run_tests.blood cli/jobs_backlog_tests.blood
cli/jobs_timing_tests.blood --engine native`, `check http-curl cli`, `lint
http-curl cli`, and `build nanosync_cli.main`. All Blood commands used the private
`--db "$OUT/store"`. No loopback HTTP tests, networking, credentials, configured
job execution, installed CLI runtime, real clocks, signals or reap changes.

### Cleanup and remaining risk

Removed the private Blood store, C test executable, unexecuted baseline CLI
binary and temporary OUT pointer after checks. Only inactive logs and the rejected
patch remain in OUT for t41; parent may remove the entire OUT after collection.
All native cancellation test workers were joined and disposable pipe fds closed.
No checkout `.blood`, test runtime, listener, installation or background child was
created or left running. Whitespace, dry-run patch applicability, unchanged index
and docs-only scope were checked after restoration.

The ordinary CLI periodic heartbeat remains **serial**, with its existing owner
timer-service stall risk. Curl capture/restore remains available but unwired to
this path. No new runtime parity is claimed; other platforms, full workspace,
installed/release/PTY matrices and host-network behavior were not checked.

## Concrete worker-local Curl probe at `c0285ab` — t41 bounded continuation

Started clean in isolated `parity-cli` at pushed
`c0285ab`. Initial `git pull --ff-only` refused because this local branch has no
tracking branch; no worktree change resulted. Explicit `git fetch origin
blood-rewrite` succeeded and `git merge --ff-only origin/blood-rewrite` reported
`Already up to date.` Read the rejected-worker section above, CLI instructions,
Blood/ponytail skills, pinned concurrency/effects guides and actual worker,
entrypoint, job request, generic callers and cancellation helper/tests.
Blood remains **0.0.23**, compiler **304e45c1**, store **ce5d0f30**; existing pinned
offline Nix shell, Linux x86-64. No tools, pins or dependencies changed.

### Result: mechanism builds, clean integration not delivered

This materially different probe used an **ordinary direct owner call** to
`spawn_curl_heartbeat`, not `JobHeartbeat.send` or another owner dispatch service.
Its argument owned cloned remote/group/lease data plus the typed borrowed Curl
cancellation capture. The worker entry `execute_curl_heartbeat` installed
`provide { nanosync_http_curl.Curl }` **inside that helper**, captured previous
worker TLS, deferred its restoration, restored the incoming context, and called
the unchanged `job_request`. Response, `Failure` (including exit code) and exact
`std.Malformed.at` were transported as an explicit result enum. No service was
marked shareable and no capability check was suppressed.

**The actual full CLI build succeeded** (`build-8-concrete-authority.log`, exit 0).
The earlier owner-effect `worker_violation` is therefore **not** a universal
blocker for worker-local concrete Curl. However, that successful exploratory
patch required concrete `Curl` authority on the common owner and propagated it
through `run_jobs` and `job_command`. It **does not preserve generic callers**:
a runtime `Option<CancellationContext>` selecting the serial branch does not
remove the function's static service requirements. This narrowed API was only a
build probe, never accepted or left in production.

Pinned compiler observations, not an impossibility claim:

- Providing Curl in a non-entry helper with no corresponding authority is refused.
  Adding the diagnostic's suggested `needs { nanosync_http.Native }` propagated
  Native authority through spawn/owner, but still produced this diagnostic in
  both the actual build (`build-7.log`) and a tiny independent worker probe
  (`minimal-probe-2.log`, 0 executed, 1 refused):

  ```text
  [check] rejected service_wiring: cannot provide layer `nanosync_http_curl.Live`
  in a non-entry function without holding its service: declare
  `needs { nanosync_http.Native }` on this function ...
  ```

  That suggested declaration **was already present**. The mismatch is isolated;
  no compiler cause is inferred.
- Declaring the full `needs { nanosync_http_curl.Curl }` bundle resolves the tiny
  probe and the actual build. The tiny native test genuinely spawns/joins an OS
  worker that installs Curl locally and captures TLS; **1 passed**, 0 failed,
  skipped or refused (`minimal-probe-curl-bundle.log`). It makes no request,
  starts no jobs and uses no wall-clock timing. This demonstrates real reachability
  of worker-local provision/capture, **not** the full heartbeat request or wait loop.
- The actual build was compile/link only; neither CLI binary was executed. The
  probe immediately joined the heartbeat before poll, solely as a compile gate.
  No heartbeat timer/reap/backlog wait-loop integration or new runner was written.

Stopped/restored rather than keep narrowed generic contracts, duplicate the
whole owner, or claim the immediate-join probe preserves responsive timer service.
The required production proofs (one in-flight lane, owner-only admission,
stop/stale/no-poll, join before cleanup, exact request/timeout/cancellation
semantics) are **not established** for a new heartbeat path. Existing serial
heartbeat and snapshot ownership remain unchanged. A borrowed capture still
requires descriptor lifetime through join; no drain deadline is introduced.

### Smallest useful repro and possible next designs

Retained OUT: `/tmp/ns-parity-cli-t41-concrete.mbj1sS`.
`minimal-probe.blood` is a 24-line no-request test/helper reproducing the suggested
Native-authority diagnostic. `minimal-probe-curl-bundle.blood` changes only that
helper's `needs` to `Curl` and passes. To reproduce, copy **one** into a disposable
`c0285ab` checkout as `blood-client/cli/jobs_heartbeat_probe_tests.blood`, then run
from `blood-client` (fresh private OUT/store):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_heartbeat_probe_tests.blood --engine native
```

`attempt.patch` contains the complete successful compile probe (three modified
CLI files and two new CLI helper/test files). `git apply --check` passed against
the restored checkout. Apply only in a disposable checkout; this is intentionally
**not production-ready** and narrows generic service requirements. Build with:

```sh
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync-probe"
```

Potential alternatives, **not implemented or validated**: first isolate why the
Native-only declaration is refused when the full Curl bundle passes; or design
separate serial/concrete outer dispatch with small shared owner transitions, so
only the concrete route holds Curl authority. Any callable/effect-polymorphic
sharing would need a tiny pinned-compiler proof before touching the owner; the
previous generic-service `not_built_yet` evidence still cautions against assuming
it works. A concrete route must also leave public generic `job_command` and
`run_jobs` serial. None requires a new toolchain/pin, owner shareability annotation,
transport change or large simulated runner. This continuation does not establish
that a further small design cannot work.

### Exact restored-baseline checks and cleanup

All commands used the existing offline project Nix shell and private
`--db "$OUT/store"`. These final gates validate **restoration**, not heartbeat
integration; exact commands are the preceding helper slice's reproduction.

| Gate | Exact result | OUT log |
| --- | --- | --- |
| C local-pipe cancellation matrix | Strict Clang C11/pthread build, 5 executions exit 0 | `final-c-native.log` |
| Curl cancellation/rejection tests, native | 3 passed, 0 failed/skipped/refused | `final-curl-native.log` |
| All CLI tests, default engine | 78 passed, 0 failed/skipped/refused | `final-cli-test.log` |
| Owner/backlog/timer tests, native | 38 passed, 0 failed/skipped/refused | `final-cli-native.log` |
| Curl + CLI check | Exit 0 | `final-check.log` |
| Curl + CLI lint | Exit 0, 0 findings | `final-lint.log` |
| Full ordinary CLI build, unexecuted | Exit 0 | `final-build.log` |

All attempted CLI edits restored byte-for-byte to HEAD; both temporary CLI files
removed. Only this evidence file remains changed, index unchanged. Retained inert
patch/probe text and logs; removed private Blood store, both unexecuted CLI
binaries, C test executable and temporary OUT pointer. Native test threads joined;
existing cancellation fixtures closed their pipes. No checkout `.blood`, listener,
installation or owned background process remains. Parent may remove the entire
OUT after collecting/verifying it.

No other agents, staging, commit, push, goals, actual network requests or actual
jobs. No C/network/auth/service implementation/default or non-CLI source changes.
Not checked: full workspace, live HTTP/CLI runtime, installed/release/PTY matrix,
Linux arm64 or macOS. Periodic heartbeat remains serial and can stall timer
service. Parent **t41 independently verifies**; no parity gate closure claimed.

## Typed-callback heartbeat integration at `00ef835` — t41

Started clean in isolated `parity-cli` at
`00ef8359e2648afd52e7b3afe96efffb27a4c275`. `git fetch origin blood-rewrite`
succeeded; fetched upstream matched HEAD, and `git merge --ff-only
origin/blood-rewrite` reported `Already up to date.` Read the previous two
attempts and retained inert concrete patch/probes in
`/tmp/ns-parity-cli-t41-concrete.mbj1sS`; those artifacts were not applied or
changed. Parent **t41 independently verifies** this slice. No staging, commits,
pushes, goals, delegation or parity checklist closure.

### Bounded compiler proof and production boundary

Pinned Blood **0.0.23**, compiler **304e45c1**, store **ce5d0f30**, existing offline
project Nix shell, Linux x86-64. Fresh OUT:
`/tmp/ns-parity-cli-t41-callback.fUNm0A`.

Before changing the owner, a tiny native proof passed with an inline typed
callback forwarded through two ordinary owner functions. The generic route used
only a nonshareable fake owner service; the concrete route alone held Curl and
Threads, spawning/joining a worker that locally provided Curl and captured/restored
TLS without making a request. A second proof added `fails E` forwarding alongside
ordinary failures and passed too. Retained `typed-callback-probe.blood` matches
`probe-2.log` (**1 passed**, no refusals); `probe-1.log` is the earlier no-failure
variant. The temporary probe was removed from the CLI after use. This is a new
callback boundary, not a repeat of the rejected owner service or runtime Option
selection with common Curl authority.

The **full CLI build passes** with this separation:

- Public `job_command` and `run_jobs` signatures, service requirements and serial
  coordinator behavior are unchanged. Private typed callbacks share the existing
  command body and runner, not a duplicate runner. Only `main`'s standalone job
  route selects `curl_job_command` / `run_curl_jobs` with concrete Curl authority.
- Only the periodic heartbeat is offloaded. Approval remains immediately before
  it; claim, destructive poll, admission heartbeat, approval, process admission
  and release remain on the owner. Existing `job_request` is unchanged: same URL,
  group/lease JSON, auth/vault arguments, 5000 ms timeout, response/failure mapping.
- `jobs_heartbeat.blood` owns cloned remote/group/lease data and an opaque borrowed
  cancellation capture. The worker entry installs Curl locally, captures its
  previous TLS, defers restoration, restores the owner capture, then requests.
  Its entry reaches only Curl/HTTP and pure helpers, **no owner dispatch/service**.
  `Failure` code/message/exit status and `Malformed.at` cross in a typed result.
- Snapshot and heartbeat share the existing owner wait/join code, now parameterized
  by result type and an inline wait callback. No generic service operation, new
  worker service, shareability annotation, suppression or authority bypass. The
  generic result is discardable, so stop may discard it after consuming its
  linear thread handle. One operation completes and joins before poll/snapshot or
  admission; no second in-flight slot or external completion-delivery interface.
- While held, the owner checks interruption, reaps children, offers actual timer
  callbacks to the existing independent per-job backlog, and uses the existing
  timer-aware 25 ms wait cap. No request/admission/start is reachable from that
  wait. Owner failures are retained across unconditional join. Stop before or
  after completion discards the result; any failure exits before poll. Shutdown
  cancellation reporting, child stop/reap, then lease release retain their order.
  No deferred poll is scheduled after a stopped/failed heartbeat.

Compiler iteration corrected file-private companion placement, a generic result's
`Discard` constraint, explicit test Vec typing and enum Eq. Tests corrected an
expected transport failure exit code to the existing **2**, not a runtime change.
No compiler boundary was weakened. Blood lint reports zero findings; codehygiene
was read but does not support Blood, so manual small-diff review was used too.

### Deterministic actual-transition checks

Seven new tests use the real shared owner, heartbeat result handling, wait/join,
cron/backlog and `job_request` code. Dedicated native test workers are held by
explicit Shared/mutex barriers. Their local fake HTTP provider checks the exact
heartbeat URL, empty fake auth/vault, JSON body, 5000 ms timeout and response limit;
it returns scripted data only. The test factory and wait callback replace only
worker creation/parking, not the runner or its transitions. Worker-local Curl
installation/TLS transfer itself is covered by the tiny no-request compiler proof
and the unchanged native cancellation regression fixtures, not a live request.

- Three serviced callbacks retain one pending and report exactly two skips.
  Joined completion precedes poll/manual start, snapshot/file start and fresh
  cron admission, in exact trace/output order. Admission heartbeats stay serial.
- Fake clock checks first poll at 3000 ms, second at exactly 4000 ms (one second
  post-work), a second genuinely joined heartbeat and identical second snapshot
  with no duplicate file admission. Factory checks prohibit overlapping workers.
- Stop while held or immediately after completion joins/discards, reports exactly
  three observed/canceled skips and performs no poll/admission. Reporting through
  BrokenPipe still releases the lease.
- Stale-lease 409 preserves `STALE_LEASE`/exit 5; transport failure (fake timeout
  code 28) preserves existing request failure/exit 2; invalid UTF-8 preserves
  `Malformed.at == 0`. All fail before any poll; no delayed poll is possible in
  the scripted trace.
- All five fresh manual admission boundaries reject/stop after the actual held
  heartbeat: first approval, interruption, current-lease heartbeat, second
  approval, interruption. Existing file/cron admission tests still pass.
- Real heartbeat wait with a fake owned child and owner reap failure joins before
  kill/reap/release. Concrete production spawn denial fails closed without a
  request, serial fallback or poll. Existing snapshot join/stop, independent
  recurring/one-shot backlog, output-failure cleanup and serial traces all pass.

These are actual joined-worker transitions, not a new copied/simulated runner.
Only the test owner advances `Clock.Test`; no wall-clock sleeps or elapsed-time
correctness assertions. No real HTTP requests, credentials, listeners, configured
jobs, CLI runtime, signals or native child-process fixtures were used.

### Exact final gates

All Blood commands used `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`, the existing pinned Nix
shell, and private `--db "$OUT/store"` from `blood-client`:

| Gate | Exact result | OUT log |
| --- | --- | --- |
| `test cli` | **85 passed**, 0 failed/skipped/refused | `final-cli-test.log` |
| `test cli/jobs_run_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native` | **45 passed**, 0 failed/skipped/refused | `final-cli-native.log` |
| `test cli/jobs_run_tests.blood --engine native`, 3 repeats | **31 passed each**, 0 failed/skipped/refused | `repeat-native-{1,2,3}.log` |
| `test http-curl/cancellation_tests.blood http-curl/http_tests.blood --engine native` | **3 passed**, 0 failed/skipped/refused | `final-curl-native.log` |
| Existing C local-pipe/thread cancellation matrix | strict Clang C11/pthread build; all 5 runs exit **0** | `final-c-native.log` |
| `check http-curl cli` | Exit **0** | `final-check.log` |
| `lint http-curl cli` | Exit **0**, **0 findings** | `final-lint.log` |
| `build nanosync_cli.main -o "$OUT/nanosync"` | Exit **0**, never executed/installed | `final-build.log` |

Each command is prefixed with `nix develop --offline path:. --command blood
--db "$OUT/store"`; PATH uses
`/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin` and
`/nix/var/nix/profiles/default/bin`. The unchanged C fixture was built in that
shell with `"$BLOOD_CC" -std=c11 -Wall -Wextra -Werror -pthread
http-curl/cancellation_tests.c -lcurl -lcrypto -o "$OUT/cancellation-tests"`.
It uses disposable local pipes, joined threads and already-canceled empty-URL
preflight, not network requests; all pipe fds close after join.

### Scope, cleanup and limits

Only CLI job command/owner/heartbeat helper/tests/entrypoint and this evidence
changed. Generic providers, transport/C, process/net/crypto/host implementations,
authentication, dependencies/pins, service defaults and all other tasks/platforms
are unchanged. Whitespace, unchanged index, exact allowed-file scope and no
checkout `.blood` creation were checked (`cleanup-scope.log`). Retained final
source diff/proof/logs in OUT for parent verification. Removed its private Blood
store, both unexecuted CLI binaries, C test executable and temporary OUT pointer.
All test workers joined; no owned listener, background runtime or installation
remains. Previous retained concrete probes are untouched. Parent may remove
`/tmp/ns-parity-cli-t41-callback.fUNm0A` after collecting/verifying the evidence.

Not checked: live HTTP/CLI behavior, full workspace, TS differential,
installed/release/PTY/command matrices, Linux arm64 or macOS. No broader parity
closure is claimed. Captured cancellation descriptors remain borrowed through
join; blocked I/O can delay shutdown until it returns. This adds no forced cancel
or drain deadline. Admission/poll/other serial operations can still stall timer
service; only the periodic standalone Curl heartbeat is changed.

## Bounded live heartbeat/job regression at `b4e9860` — t41

### Disposition and fresh checks

Started clean in `/home/firesquid/worktrees/nanosync/parity-cli` on `parity-cli`.
`git fetch origin blood-rewrite` succeeded; `git merge --ff-only
origin/blood-rewrite` reported `Already up to date.` HEAD and fetched upstream:
`b4e9860101c76b95f2f4f4d3b4037ac4fe66b2a0`. Read this report, Linux CLI evidence
(including the prior live snapshot report committed by `03ce204`), unchanged
`interop/cli-server.ts` and `interop/job-fixture.c`, CLI instructions and
Blood/ponytail skills. **No runtime defect or blocker observed in this bounded run.**
Parent **t41 independently verifies**; no checklist or broader parity closure.

One existing live fixture execution only. Its lack of a job-only switch means its
bundled disposable local server/enrollment/launcher prerequisites and assertions
also execute; no server/daemon parity investigation or certification is claimed.
No source/script changes, stalls, fault injection, host service changes, personal
configuration, real credentials, route/default changes, other agents, goals,
staging, commits or pushes. Only this evidence file changed.

Private retained OUT (0700): `/tmp/ns-parity-cli-b4e9860-live.izBb92`.

| Fresh check | Result / retained OUT log |
| --- | --- |
| Pinned production CLI build, private Blood store | Exit **0**, `nanosync_cli.main`; `build-cli.log` |
| Existing native helper, strict Clang build | Exit **0**; `build-helper.log` |
| Unchanged ordinary CLI/server + manual/cron/group fixture | Exit **0**, all assertions passed; sanitized `cli-server.log`, `cli-server-exit.log` |
| CLI check / lint | Exit **0** each; **0 lint findings**; `check-cli.log`, `lint-cli.log` |
| Unchanged fixture strict TypeScript check | Exit **0**, empty `tscheck.log` |
| Payload-free lifecycle tracing and assert-based review | Passed; `lifecycle.trace`, `lifecycle-check.json`, `heartbeat-check.json` |
| Runtime/fixture/pin/index and owned-state cleanup | Passed; `cleanup.log`; final whitespace/scope in `scope.log` |

### Observed versus source-correlated heartbeat behavior

The existing fixture asserted exact manual **`check:manual:`** and cron
**`clock:cron:`** files, no `wrong`-group file, exact persisted approval bytes,
missing approval/confirmation/group refusals and changed-YAML refusal. Manual
runner **1351480** and cron runner **1351486** received SIGTERM and returned **0**
with success JSON `{stopped:true}`. Readiness remains diagnostic-output based;
no sleeps, speed assertions or artificial I/O holds were added.

For the ordinary changed-approval fixture, after `fixture-ready` the unchanged
driver appended a newline to YAML. Runner **1351493** returned **2**, empty stdout,
final JSON **`OPERATION_FAILED`** and `Job configuration changed`. Diagnostic EOF
assertion passed. Trace observes group SIGKILL, leader **1351495** and grandchild
**1351497** killed, and leader reaped. This is the existing harmless held process
group, **not** a stalled heartbeat or filesystem operation.

`/usr/bin/strace` **6.19** followed only the launched fixture tree, selecting
clone/clone3, connect/bind/listen/shutdown, wait4, kill and exit_group. No exec argv,
environments, HTTP payloads/headers, read/write buffers or credential files were
traced. It observes these actual dedicated thread creations and loopback connects:

| Runner | Connecting thread | Destination |
| --- | --- | --- |
| 1351480 (manual) | 1351481 | 127.0.0.1:41815 |
| 1351486 (cron) | 1351487 | 127.0.0.1:41815 |
| 1351493 (changed approval) | 1351494 | 127.0.0.1:41815 |

**Observed:** each owner creates a `CLONE_THREAD` task that calls connect to the
real fixture server; owners subsequently connect, dispatch and finish the asserted
workflows. A nonblocking connect's `EINPROGRESS` is not independently an HTTP
success assertion. **Source correlation:** `main.blood` selects
`curl_job_command`, which selects `run_curl_jobs`; the periodic main-loop callback
spawns `execute_curl_heartbeat`, restores captured Curl TLS and calls unchanged
`job_request`. Snapshot workers perform no networking. Thus these connecting
threads support execution of the real standalone **periodic-heartbeat code path**,
not merely the synchronous admission heartbeat or an injected test provider.

Only its **first main-loop invocation per runner** is evidenced here; no second
periodic heartbeat was observed. Request endpoint/body/5000 ms timeout, TLS
capture/restoration, exact join-before-poll and lease-release semantics are
source-correlated, not decoded or individually traced by these safe syscalls.
No request-content/timeout/cancellation transfer or native join instrumentation
was added. The successful downstream fixture assertions and complete task teardown
are live observations, not a proof of every internal transition. Tracing itself
adds overhead; no latency/cadence conclusion is drawn.

No blocked-I/O timer-service/backlog count, saturation, clock jump, file-trigger,
stale lease, spawn denial, cancellation descriptor or drain-deadline case was
exercised. Prior 85 CLI / 45 focused native and cancellation tests above were
**not rerun** and are not new live passes. Admission/poll remain serial; a blocked
worker can still delay join/shutdown. Generic embedded callers remain separate.

### Exact build, ABI and reproduction

Linux **x86_64**, Blood **0.0.23** (`304e45c1`, store `ce5d0f30`), Bun **1.4.2**,
existing pinned offline Nix shell. No CPU override or explicit cross target.
CLI SHA-256 **`082519cbe60add591ebbf7abc4b807d40f93d061ec320ce2b4361efa84a04b09`**;
fresh helper **`86993e90d105931472c38fc2d8539eb5681f4f495a7a707b431224c0cfe92aaf`**.
Both are Linux x86-64 ELF PIEs, dynamically linked, GNU/Linux 3.10.0 annotation;
CLI stripped, helper unstripped. Loader:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`artifacts.log` retains file/ldd/readelf output and Nix dependencies. This is a
host Nix-backed preview, **not** portable release or generic-x64 ABI certification.
`refs.log` records unchanged fixture/source/lock hashes; driver SHA-256:
`6a823f9b5bf7f2cad96497b72a52fdc43a0fa4ddad05bf6e389514a29a16811a`.

From checkout root, choose a fresh private OUT. The commands below reproduce the
build/checks and exact runtime argv; `runtime-command.json` retains the actual
expanded trace + driver argv. Actual collection used Python `Popen(...,
start_new_session=True)` and `communicate(timeout=120)` as a safety cap (not hit),
redacting every `Verification code:` line in memory before writing diagnostics.
The equivalent pipeline below redacts during streaming and preserves driver exit.
No raw verification log was written.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-b4e9860-live.XXXXXX)
mkdir -m 700 "$OUT"/{harness-home,xdg-config,xdg-cache,xdg-data,xdg-runtime}
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
set -o pipefail
/usr/bin/strace -f -qq -o "$OUT/lifecycle.trace" \
  -e trace=clone,clone3,connect,bind,listen,shutdown,wait4,kill,exit_group \
  nix develop --offline path:./blood-client --command env -i \
  HOME="$OUT/harness-home" XDG_CONFIG_HOME="$OUT/xdg-config" \
  XDG_CACHE_HOME="$OUT/xdg-cache" XDG_DATA_HOME="$OUT/xdg-data" \
  XDG_RUNTIME_DIR="$OUT/xdg-runtime" PATH=/absent TERM=dumb TZ=UTC \
  "$BUN" blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture" 2>&1 |
  python3 -c 'import sys; [print("[REDACTED synthetic verification code]" if "Verification code:" in line else line.rstrip("\n"), flush=True) for line in sys.stdin]' > "$OUT/cli-server.log"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint cli)
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
```

### Isolation and owned teardown

Runtime outer `env -i` removes personal configuration/credential variables; HOME
and every XDG location are disposable. The unchanged fixture further sets its own
scratch HOME and CLI-only PATH, absent legacy CLI, synthetic password/recovery and
private client/storage. All traced IPv4 bind/connect addresses were **127.0.0.1**.
Actual server ports: **41815, 34017, 36991, 44783**; example external origins and
proxy addresses remain header/validation inputs, not remote destinations. The
launcher uses only `/tmp/ns-cli-server-nwx5gh/launcher.sock`; no GUI is launched.
Git fetch was the explicitly required repository update; build/dependency setup
was offline and application networking was loopback only.

Fixture completed normally and removed `/tmp/ns-cli-server-nwx5gh`, including
synthetic credentials, approval/client/server state, result files and Unix socket.
Both before/after fixture-scratch listings are empty. Assert-based review found
**all 143 trace-emitting task IDs absent** from `/proc`, including all three
runners, workers, helper/group and driver **1351235**. No TCP LISTEN entries remained
on the four bound server ports. Diagnostic EOF plus killed/reaped group and task
absence supports owned pipe closure; no separate pipe-inode audit or explicit
pthread-join trace is claimed. No unrelated process was killed or service altered.

The initially dependency-free checkout acquired 14 generated node_modules trees;
removed exactly `generated-dependencies.log` entries after checks. Removed private
Blood store, empty harness HOME/XDG directories and temporary OUT pointer. No
checkout `blood-client/.blood`, dependency tree, active runtime or installed prefix
remains. Inactive CLI/helper binaries and sanitized logs remain privately in OUT
for parent review; after collection remove only
`/tmp/ns-parity-cli-b4e9860-live.izBb92`. Runtime/fixture/pins and index unchanged;
Markdown-only whitespace/scope review used, no codehygiene code gate needed.

Not checked: repeated periodic cadence, forced overlap or shutdown-during-held-I/O,
full workspace/unit reruns, command/PTY matrix, portable installers, host services,
server/daemon parity, Linux arm64 or macOS. This live smoke does not close t41's
broader concurrency, platform or release gates; parent verifies independently.

## Ordinary live file-trigger coverage at `52c9af7` — t41

### Scope and observable synchronization

Started clean in `/home/firesquid/worktrees/nanosync/parity-cli`, branch
`parity-cli`, HEAD and fetched `origin/blood-rewrite` both
`52c9af7`. `git fetch origin` succeeded. The initial merge target
`origin/parity-cli` did not exist and changed nothing; explicit
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.`
Read the full checklist, backlog and Linux CLI evidence, existing fixture/helper,
CLI instructions, Blood/ponytail/codehygiene skills, and file-trigger semantics
in baseline `fe20891:packages/cli/src/jobs.ts`. Only `interop/cli-server.ts`
and this evidence changed. **Parent t41 independently verifies/integrates.**

Added one ordinary production CLI scenario between the existing cron and
approval-change cases; neither existing case nor the native helper changed:

1. Create owned `owned-source.txt` with `before\n` before starting the runner.
   Approve a selected `dev` group containing manual `ready` and file `watch`,
   and an `other` group with the same file rule but the `wrong` output command.
   Rule is anchored to the exact relative filename and accepts only `update`.
2. Queue `ready` for `dev`, launch the actual copied CLI `job run --group dev`,
   and await diagnostic **`Job ready exited with code 0`** (racing unexpected
   runner exit). Assert the helper wrote exact **`ready:manual:`** and no file
   result exists. Production startup approval, initial snapshot and lease claim
   precede any manual admission; manual completion is thus observable readiness,
   not an assumption based on spawn or elapsed time. It does not assert the
   first later snapshot has finished, nor need to: its input can be before or
   after the edit without losing the change against the initial snapshot.
3. Change only the owned matching source to a different-size value
   `after: owned matching file changed\n`. Size change avoids reliance on
   filesystem timestamp resolution. Await **`Job watch exited with code 0`**,
   assert exact **`watch:update:owned-source.txt`** from the existing O_EXCL
   native helper, and assert `wrong` absent before and after shutdown.
4. Send SIGTERM, require exit **0**, success JSON data **`{stopped:true}`**,
   and diagnostic EOF. Require exactly one `Started job watch (update)` and
   one successful watch exit in the complete diagnostic stream.

The result file proves the actual harmless fixture argv ran in the vault root
with the correct job/event/relative path; the unselected-group guard checks
that group's command did not run. The helper's `file-ready`/`file-result` outputs
are outside the exact pattern. No timer, sleep, stall, fault injection or runtime
instrumentation is added. Negative unmatched/unchanged input behavior is **not
claimed**: output paths are incidental unmatched changes, not a separately
synchronized negative-case proof. Exactly-once assertions cover this finite run,
not an indefinite no-repeat window.

Baseline source agrees on startup snapshot-before-claim, manual-before-snapshot
ordering, stamp-difference `update`, regex/event filtering and NANOSYNC_JOB /
NANOSYNC_EVENT / NANOSYNC_PATH. Baseline `jobs.ts` is byte-identical to `fe20891`.
**The baseline file scenario was not executed**, so this is new Blood live
coverage with source-correlated contract, not a paired baseline parity pass.

### Fresh checks, commands and artifact ABI

Private retained OUT: **`/tmp/ns-parity-cli-t41-file.qUzwuo`** (0700).
Blood **0.0.23**, compiler **304e45c1**, store **ce5d0f30**; Bun **1.4.2**;
Linux **x86_64**, existing pinned offline Nix shell, no target/CPU override.

| Fresh gate | Result / log in OUT |
| --- | --- |
| Production CLI build, fresh private store | Exit **0**; `build-cli.log` |
| Unchanged helper, strict Clang build | Exit **0**; `build-helper.log` |
| Extended live fixture, including preserved manual/cron/approval cases | Exit **0**, all assertions passed; sanitized `cli-server.log`, `cli-server-exit.log` |
| CLI check / lint | Both exit **0**, **0 lint findings**; `check-cli.log`, `lint-cli.log` |
| Strict TS/noUncheckedIndexedAccess check | Exit **0**; `tscheck.log` |
| Codehygiene | No squiggles on added lines; unrelated existing warnings retained; `codehygiene.json` |
| Payload-free lifecycle/loopback/teardown assertions | Passed; `lifecycle.trace`, `lifecycle-check.json` |

Exact commands from checkout root (choose fresh OUT on repeat):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-file.XXXXXX)
mkdir -m 700 "$OUT"/{harness-home,xdg-config,xdg-cache,xdg-data,xdg-runtime}
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
# Copy retained run.py to fresh OUT, then:
python3 "$OUT/run.py"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint cli)
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
file "$OUT/nanosync" "$OUT/job-fixture"
readelf -l "$OUT/nanosync"
ldd "$OUT/nanosync"
ldd "$OUT/job-fixture"
sha256sum "$OUT/nanosync" "$OUT/job-fixture"
git diff --quiet fe20891 -- packages/cli/src/jobs.ts
git diff --check
git diff --cached --exit-code
```

`run.py` preserves the actual collection logic (saved after the successful inline
Python execution, only formatting and OUT discovery changed). It launches the
exact expanded argv retained in `runtime-command.json`: payload-free strace of
`nix develop --offline path:./blood-client --command env -i` with disposable
HOME/all XDG paths, PATH `/absent`, TERM `dumb`, TZ `UTC`, absolute pinned Bun,
`blood-client/interop/cli-server.ts`, fresh CLI and helper. Its 120-second
communicate cap plus TERM/15-second/KILL guard were **not hit**; these are teardown
safety guards, not acceptance timing assertions. Synthetic verification-code lines
are redacted in memory before logs; no raw verification/password/recovery log was
written. The fixture retains its password/recovery nondisclosure assertions.

CLI SHA-256 **`082519cbe60add591ebbf7abc4b807d40f93d061ec320ce2b4361efa84a04b09`**;
helper **`86993e90d105931472c38fc2d8539eb5681f4f495a7a707b431224c0cfe92aaf`**.
Both are dynamic Linux x86-64 ELF PIEs, GNU/Linux 3.10.0 annotation, CLI stripped,
helper unstripped; loader
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`artifacts.log` records hashes, readelf and all Nix library dependencies. These
same-revision Nix-backed previews are not portable releases or generic-x64 ABI
certification and are not Nix GC roots. No tool/pin/dependency updates occurred.
Codehygiene 0.5.0 advertised 0.8.0; not updated, no unrelated refactoring.

### Isolation, teardown and limits

Existing fixture prerequisites also ran (no job-only switch): disposable local
server/enrollment, owner/receipt checks and Unix-socket launcher stub. This is
not additional server/daemon/desktop parity work; no GUI or host service ran.
Outer `env -i`, disposable HOME/XDG, private scratch client/storage, synthetic
credentials and fixture-bin-only native PATH avoid personal state or real secrets.
All traced IPv4 bind/connect addresses were **127.0.0.1**. Server ports were
**45897, 35133, 43289, 38519**; bind port zero entries are reservation sockets.
External example origins/proxy addresses are validation/header inputs only.

All **149 trace-emitting task IDs** were absent from `/proc` after completion;
no TCP listeners remained on bound ports. Fixture removed
`/tmp/ns-cli-server-hIx0fz`, including credentials, files and launcher socket;
before/after scratch listings empty. Normal child exits/reaps and diagnostic EOF
passed, including the preserved held-group approval-change test. No separate
pipe-inode or native pthread-join instrumentation is claimed. No unrelated
process was touched. Lifecycle tracing records clone/connect/bind/listen/shutdown/
wait4/kill/exit_group only, not exec argv, environments, payloads or file buffers.

Removed exactly the **14 generated node_modules trees** recorded in
`generated-dependencies.log` (none existed initially), the private Blood store,
empty HOME/XDG and temporary OUT/baseline-read pointers. No checkout `.blood`,
owned runtime, listener, installation or generated dependency tree remains.
Runtime/helper/packages/pins and index unchanged; whitespace/scope checks passed.
Inactive binaries, sanitized logs and scratch collector remain only in OUT for
parent verification; after collection remove only that owned OUT directory.

Not checked: separate create/delete/unmatched/unchanged cases, repeated runs,
paired baseline runtime, full unit/workspace/2,551-command/PTY matrices, portable
installation, host services or other platforms. No concurrency, stalled-I/O,
backlog/saturation, cancellation-transfer or deadline claim. A blocked worker
can still delay join/shutdown; admission/poll remain serial. No defaults, runtime
source, agents, goals, staging, commit/push or checklist closures.

## One held later periodic heartbeat at `7f72e21` — t41

Started clean in isolated `parity-cli`; `git fetch origin` succeeded. The initial
`origin/parity-cli` merge target did not exist and changed nothing; explicit
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.` HEAD and
fetched upstream were both **`7f72e21bcb265183258c41a734418f811de26759`**.
Read preceding backlog evidence, policy/source/tests, real heartbeat/owner/request
and native reap code, standalone entrypoint, and the complete interop fixture/helper.
Only `interop/cli-server.ts`, the essential harmless `interop/job-fixture.c` helper
and this evidence changed. **Parent t41 independently verifies/integrates.** No
agents, goals, staging, commits, pushes, dependency/pin or production runtime changes.

### Explicit barriers and single observed result

The fixture's **opt-in `--held-heartbeat-probe` is a one-off diagnostic, not a new
CI test or timing gate**. Default live manual/cron/file/approval cases are unchanged.
No sleeps, elapsed-time assertions, clock changes, network faults or production
instrumentation. Production `job_request` still passes **5000 ms** to real Curl.
A sufficiently stalled host can exhaust that unchanged timeout; do not promote
this observation into a required slow-CI pass or claim guaranteed drain latency.

1. Approve/queue one manual `pipe` job, with no cron/file rules. Its helper creates
   a private FIFO outside the vault, opens it and emits `fixture-pipe-ready` before
   blocking for one literal `x`. This mode forks no grandchild and has no timeout.
2. Temporarily point only the disposable client's saved server registration at
   a fixture-only **IPv4 `127.0.0.1`** forwarding listener. Forward the real job
   requests/headers/body to the already-owned server, with redirects refused;
   neither payload nor credentials are logged. Restore the original bytes in
   `finally`, stop the forwarder, and retain no registration/credential artifact.
3. Require the exact incoming sequence **claim → heartbeat → poll → heartbeat →
   heartbeat**. The first heartbeat is main-loop periodic; the second is the
   serial manual admission check. With no other admission sources, the third
   heartbeat is a **later main-loop periodic request**, not startup or admission.
   Correlate with both `Started job pipe (manual)` and the helper readiness output.
4. Obtain the real upstream 200 response/body but withhold just that third
   fixture response behind an explicit Promise. Only after the held barrier is
   acknowledged, open the owned FIFO `O_WRONLY|O_NONBLOCK|O_NOFOLLOW`, verify FIFO
   type, write `x`, and close. The helper cannot exit successfully before release.
5. Require existing **`Job pipe exited with code 0`** while `responseHeld` is still
   true. Assert no additional coordinator request occurred, then open the response
   gate and send normal SIGTERM. Require exit **0**, `{stopped:true}`, diagnostic
   EOF, exactly one successful pipe exit, and final lease `release`.

The **single execution passed**, with no safety guard hit. Safe summary in
`cli-server.log` records runner **1355701**, exact final request sequence
`[claim, heartbeat, poll, heartbeat, heartbeat, release]`, and barriers:

```text
response-held-after-child-ready
pipe-released
owner-reap-diagnostic
response-released
```

Payload-free native tracing independently shows owner **1355701** spawning helper
**1355705**, later `CLONE_THREAD` task **1355707** connecting to the forwarding
listener **127.0.0.1:44429**, helper exit 0, and **the owner itself** performing
`waitid` then `wait4(1355705, ... WEXITSTATUS == 0 ...) = 1355705`, before SIGTERM.
The normal reap implementation also issues its existing process-group SIGKILL;
this is not a test-generated kill/timeout of the held helper. Owner exits 0.
Together with the response barrier and exact request order, this observes actual
reaping during one real held later periodic Curl request, not a fake HTTP worker.

Opening the Promise gate precedes sending SIGTERM; **receipt/consumption of the
released response before SIGTERM is not asserted**. No later poll was observed
in this finite run. Only one heartbeat response was deliberately held; the probe
was not repeated. Two main-loop invocations are evidenced, not regular/repeated
cadence, general concurrency, timer/backlog counts or a broad asynchronous-I/O claim.
Claim, poll and admission remain serial. Cancellation-slot transfer/timeout errors
and native join internals are not separately instrumented by this live probe.

### Fresh gates, commands and ABI

Private log/artifact OUT: **`/tmp/ns-parity-cli-t41-held.jbAzZM`** (0700).
Linux **x86_64**, pinned Blood **0.0.23** (`304e45c1`, store `ce5d0f30`), Bun
**1.4.2**, existing offline Nix shell; no CPU override or explicit cross target.

| Fresh gate | Result / OUT log |
| --- | --- |
| Production CLI build / strict Clang helper build | Both exit **0**; `build-cli.log`, `build-helper.log` |
| Opt-in live fixture, including preserved manual/cron/file/group/approval regressions | Exit **0**, all assertions passed; sanitized `cli-server.log`, `cli-server-exit.log` |
| Existing owner/backlog/timer tests, native | **45 passed**, 0 failed/skipped/refused; `native-cli.log` |
| CLI check / lint | Exit **0** each; **0 findings**; `check-cli.log`, `lint-cli.log` |
| Strict TS/noUncheckedIndexedAccess | Exit **0**; `tscheck.log` |
| Codehygiene | No squiggles on added lines after formatting-only cleanup; `codehygiene.json` |
| Owned lifecycle/loopback/scratch/listener verification | Passed; `lifecycle-check.json`, `cleanup.log` |

Reproduce from checkout root with a fresh private OUT; **run the opt-in live
command only as a bounded one-off**, not in CI. All Blood commands use the private
store and `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-held.XXXXXX)
mkdir -m 700 "$OUT"/{harness-home,xdg-config,xdg-cache,xdg-data,xdg-runtime}
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
# Copy retained run.py into fresh OUT; it resolves OUT from its own location:
python3 "$OUT/run.py"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint cli)
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
```

`run.py` records expanded argv in `runtime-command.json`: payload-free strace of
`nix develop --offline path:./blood-client --command env -i` with disposable
HOME/all XDG, PATH `/absent`, TERM `dumb`, TZ `UTC`, absolute pinned Bun,
`blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture"
--held-heartbeat-probe`. The outer 120-second cap with TERM/15-second/KILL guard
is safety only and **was not hit**. Redact verification-code lines in memory
before writing logs; no raw verification/password/recovery log is retained.
The existing fixture nondisclosure assertions also passed. Only formatting changed
after the single live run; final TS/codehygiene were rerun, not the held probe.
Codehygiene 0.5.0 advertises 0.8.0; no tool update or unrelated refactor.

`artifacts.log` retains file/readelf/ldd and hashes. Both executables are dynamic
Linux x86-64 ELF PIEs, GNU/Linux 3.10.0 annotation; CLI stripped, helper unstripped.
Loader: `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
CLI SHA-256 **`082519cbe60add591ebbf7abc4b807d40f93d061ec320ce2b4361efa84a04b09`**;
helper **`1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`**.
These are Nix-backed host previews, not portable-release/generic-x64 certification.

### Isolation, complete owned teardown and limits

Existing bundled disposable server/enrollment/launcher prerequisites also ran;
no GUI, personal state/services or unrelated new cases were introduced. Only
loopback application networking: all traced IPv4 addresses are **127.0.0.1**,
no IPv6; ports **43885** (real fixture server), **44429** (forwarder), and existing
later fixture servers **41629, 36673, 39509**. External examples remain validation
inputs, not destinations. Required Git fetch is separate from application traffic.
The build shell's existing Nix daemon Unix socket is not a new application service.

Assert-based review found **all 271 observed/created task IDs absent from `/proc`**,
including owner, helper, worker, fixture driver and all prerequisite children;
no TCP LISTEN remained on any of the five ports. Fixture removed
`/tmp/ns-cli-server-sgn7te` including FIFO, synthetic credentials, saved registration,
state, approval, result files and launcher socket. Before/after scratch listings
match (empty). Diagnostic EOF, owner wait4 and process absence support complete
owned pipe teardown; no separate fd-inode or pthread-join tracing is claimed.

Removed exactly the **14 newly generated node_modules trees**, private Blood
store, disposable HOME/XDG and temporary OUT pointer. No checkout `.blood`,
node_modules, owned runtime/listener or installed prefix remains. Only inactive
binaries, sanitized logs and nonsensitive collector remain privately in OUT; parent
may remove it after verification. Runtime sources/pins and index are unchanged.

Not checked: full unit/workspace or command/PTY/release matrices, portable install,
other platforms, separate cancellation/failure scenarios, sustained cadence or
scheduled backlog during real held HTTP. The unchanged 5000ms timeout can bound
this one-off on a slow host; a generally stuck worker can still delay join/shutdown.
No broader t41/parity closure claimed.

## Paired production file triggers at `cf1ae73` — t41

### Scope and protected baseline

Started clean on `parity-cli` at **`cf1ae73`**, equal to cached
`origin/blood-rewrite`. The initial mistaken `git merge --ff-only origin/main`
refused divergence without changing HEAD/index/files; the correct
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.`
No fetch/public network was used, so remote freshness beyond the supplied
revision is not asserted. Read the full checklist, existing file-update and
`7f72e21` evidence, complete interop/helper, unchanged legacy main/jobs and
production Blood snapshot/dispatch ordering. Only `interop/cli-server.ts` and
this evidence changed; runtime/helper/dependencies/pins/index are unchanged.
**Parent t41 independently verifies.** No agents, goals, staging, commit or push.

Both baseline files remain byte-identical to `fe20891`, verified by Git diff and
matching blob IDs:

- `packages/cli/src/main.ts`: `c9087cc00e597cf41fa99dd4bfaa2e32fbd06a93`
- `packages/cli/src/jobs.ts`: `fea65d35874a2348e88388e39aed1b24c9aadc58`

Replaced the prior Blood-only update case with one paired scenario in the
existing interop fixture. Each implementation gets a separate 0700 root/client,
new enrolled identity, binding and exact local approval. Both sequentially use
the same vault on the same ordinary Blood CLI fixture server. They do not share
client files, credentials, approvals or root snapshots. The original prerequisite
client/manual/cron/approval-change scenarios remain separate and unchanged.

Actual runners are the copied freshly built **Blood CLI** and pinned **Bun
`packages/cli/src/main.ts`** with `job run --group dev --client-dir ... --path ...
--json --non-interactive`. Approval and trigger also use the respective ordinary
entrypoint. No shim, mock, imported scheduler function, forwarding server or
model substitutes for either runner. The unchanged native helper executes real
argv in the respective vault root and exclusively creates its result file.

### Completion barriers and exact observations

Configuration has manual `ready`, three event-specific `watch-*` jobs in `dev`,
and `wrong` in unselected `other` with the same regex and all three events.
The regex is **`^owned-(source|created)\.txt$`**; result/config filenames cannot
match it. Initial `owned-source.txt` contains `before\n` (literal newline).

1. Queue `ready` and await **`Job ready exited with code 0`**; require exact
   **`ready:manual:`**, with all file-result paths absent. Both production startup
   snapshots and claims precede manual admission. This is not a spawn/time barrier.
2. Update the source to a different-size `after: owned matching file changed\n`.
   Await successful `watch-update` completion and verify its exact result.
3. Only then create `owned-created.txt` containing `new owned file\n`; await
   successful `watch-create` completion and verify its exact result.
4. Only then remove that created file; await successful `watch-delete` completion
   and verify its exact result. Each file-job admission follows a captured snapshot
   containing its triggering state. Completion need not prove the main loop has
   assigned that snapshot yet: its already-captured contents provide the next
   transition's sound baseline. No transition overwrites an unobserved input.
5. SIGTERM each runner; consume output/diagnostic EOF. Require exactly one start
   and successful exit per file job, one ready success, no `Started job wrong`,
   and no `wrong` file at each completion or after stop.

Two bounded executions passed, first during development and then the final
assertion/formatting version. Both implementations in **both executions** produced
this identical ordered array (compared by deep equality):

```text
watch-update:update:owned-source.txt
watch-create:create:owned-created.txt
watch-delete:delete:owned-created.txt
```

Selected group **`dev`**, unselected **`other`** absent. Final runner PIDs:
Blood **1371351**, Bun **1371396** (first: 1370789 / 1370836).
**No stop/status difference observed:** both exited **0**, exact stdout JSON
**`{"ok":true,"code":"OK","data":{"stopped":true}}`**, final diagnostic
**`Job watch-delete exited with code 0`**. No release-failure diagnostic appeared.
This is one finite clean-stop shape, not cancellation/deadline or general parity.

No test sleeps, timing assertions, clock changes or runtime instrumentation.
Unexpected-exit races guard each completion wait. The collector's 120-second
fail-safe and TERM/15-second/KILL escalation are teardown guards only; neither
execution hit them. Existing production poll delays and HTTP timeouts are unchanged.

### Reproduction, gates and artifact ABIs

Private retained OUT: **`/tmp/ns-parity-cli-t41-paired.Kf8Waz`** (0700).
Commands from checkout root, with fresh OUT on repeat:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-paired.XXXXXX)
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
# Copy retained run.py into fresh OUT; it derives OUT from its own location:
python3 "$OUT/run.py"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
file "$OUT/nanosync" "$OUT/job-fixture" "$BUN"
readelf -l "$OUT/nanosync"
readelf -l "$BUN"
ldd "$OUT/nanosync"
ldd "$OUT/job-fixture"
sha256sum "$OUT/nanosync" "$OUT/job-fixture"
git diff --exit-code fe20891 -- packages/cli/src/main.ts packages/cli/src/jobs.ts
git diff --exit-code HEAD -- blood-client/interop/job-fixture.c
git diff --check
git diff --cached --exit-code
```

Offline dependency install, fresh private-store CLI build, strict Clang helper
build, both live executions, final strict TS check and whitespace/protected-source
checks exited **0**. Initial TS check caught an `unknown` enrollment ID; an explicit
string assertion fixed it before either live run. Runtime was not modified, so
Blood unit/check/lint gates and broad command matrices were not rerun.
Codehygiene exited 0; long-line/layout suggestions were fixed. Its two remaining
touched-line duplicate-block flags identify ordinary completion-wait/stop shapes
shared with adjacent legacy fixture cases; no unrelated abstraction/refactor added.
Other old warnings remain. The preview tool advertises an update; none installed.

Linux **x86_64**, Blood **0.0.23** (`304e45c1`, store `ce5d0f30`), Bun **1.4.2**,
existing pinned offline Nix shell; no CPU/target override. CLI/helper are dynamic
x86-64 ELF PIEs, GNU/Linux 3.10.0 annotation (CLI stripped, helper unstripped).
Bun is dynamic x86-64 ELF EXEC, GNU/Linux 3.2.0 annotation, unstripped. All use
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
CLI SHA-256 **`8768429d759907dccbe9e7641566bd131b324a270486d934faf7d94939afc36e`**;
unchanged helper **`1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`**.
`artifacts.log`, `bun-abi.log`, `clang.log` retain ABI/compiler/library details.
These Nix-backed previews are not portable releases, generic-x64 certification
or GC roots.

### Isolation and proven cleanup

`run.py` records expanded argv in `runtime-command.json`: payload-free strace of
`nix develop --offline ... --command env -i` with private HOME/all XDG, PATH
`/absent`, TERM dumb, TZ UTC, pinned Bun, existing interop entrypoint and the two
fresh artifacts. Native jobs see fixture-bin-only PATH. Synthetic credentials
only; no personal state, real jobs, public networking, GUI or host/service changes.
Fixture credentials/results/approvals are removed with scratch. Verification-code
lines were redacted in memory before log persistence; no password/recovery output
was logged. Existing nondisclosure assertions passed.

Both runs used only IPv4 **127.0.0.1**, with no IPv6 in traced networking. Final
fixture job server **127.0.0.1:38065**; the existing later server checks used
ports 39363, 40999, 42239. First-run ports: 35295, 42339 (job server), 43619,
45921. There is only one server during each paired job scenario; later existing
server checks are not additional job parity. External example origins remain
header/validation inputs, not network destinations.

`lifecycle-check.json` and `first-lifecycle-check.json` assert all **327 / 326**
trace-observed/created task IDs absent from `/proc`, no TCP LISTEN on any bound
port, and empty matching before/after `/tmp/ns-cli-server-*` listings. All runners
and server children were reaped; diagnostic EOF was consumed. No separate native
join/fd-inode instrumentation is claimed.

`cleanup.log` records removal of exactly **14 generated node_modules trees**
(none existed initially), private store and HOME/XDG directories, and temporary
OUT pointer. No checkout `.blood`, node_modules or fixture scratch remains.
Only inactive binaries, sanitized logs/traces and nonsensitive collector remain
in OUT for parent inspection; parent may remove this exact owned OUT afterward.

Not checked: unmatched/unchanged negative cases, sustained/exhaustive event
coverage, blocked-I/O scheduling/backlog, timeout/cancellation races, release
install/upgrade, full workspace/CLI/PTY matrices or other targets. No checklist
closure or complete parity claimed. Existing stuck-worker join/shutdown limits
remain; this clean finite trace does not eliminate them.

## Admission-heartbeat plan at `262edaa` — t41, no runtime change

### Baseline, scope and disposition

Planning only, for parent **mac-mini/t41 independent verification**. Clean
`parity-cli` began at `262edaac96c3d87eae5b62682d9d88f385069fc4`.
`git fetch origin` succeeded. `origin/parity-cli` does not exist: the initial
`git merge --ff-only origin/parity-cli` refused without changing files/HEAD.
`git ls-remote origin HEAD refs/heads/parity-cli` confirmed no such branch.
The correct `git merge --ff-only origin/blood-rewrite` reported `Already up to
date.` HEAD and fetched `origin/blood-rewrite` both equal the supplied revision.
No production implementation, signature, test, runtime, default or dependency
change is delivered. Only this evidence and stale rows of the single Linux
handoff are updated. No agents, goals, staging, commit or push.

### Source ledger and actual side effects

References below are to `262edaa` unless explicitly historical:

- `cli/jobs_run.blood:117-141`: **every** production `start_job` caller is in
  the same owner's cron (`:323`), manual (`:338`) and file (`:346`) paths.
  Test callers at `cli/jobs_run_tests.blood:339,428,486` use the same helper.
  Current admission is approval/binding → interruption → lease heartbeat →
  approval/binding → interruption → argv/C strings → native start → register
  successful pid/start time → diagnostic. Heartbeat mutates server lease expiry;
  it is not a pure validation or a transferable permission to execute later.
  No retry follows failure. Negative pid logs and returns without a child;
  output failure after registration still leaves the child owned for cleanup.
- `cli/jobs_run.blood:247-280`, `cli/jobs.blood:56-75`, `cli/main.blood:122`:
  public `job_command` → `run_jobs` → `run_jobs_owner` is generic/serial HTTP;
  standalone `curl_job_command` → `run_curl_jobs` supplies the concrete callback.
  Both share `run_jobs_with_heartbeat`; neither needs a copied runner.
- `cli/jobs_run.blood:282-353`: startup parses the approved group, checks approval,
  takes the initial snapshot, claims with ordered names, parses the lease, installs
  release/child/backlog defers, then arms schedules. Each iteration reaps, drains
  schedules in configured order, and only when due checks approval → periodic
  heartbeat → destructive poll → each manual item → joined snapshot → each file
  change/job match → publishes `next` → sets next poll to completion + 1000 ms.
  A cron callback queued during a held operation is not admitted inside that wait.
- `cli/jobs_heartbeat.blood:3-55`: concrete owned remote/group/lease plus borrowed
  cancellation capture, worker-local Curl provision/TLS save/restore, typed
  response/Failure/Malformed result, owned spawn and shared join. Unchanged
  `cli/jobs.blood:45-53` supplies endpoint/body/auth/vault, 5000 ms timeout and
  error mapping. It validates status/UTF-8, not a required JSON heartbeat body.
- `cli/jobs_run.blood:178-224`: `join_job_worker` catches owner Failure/IoError,
  always consumes the join handle, preserves the owner error, then checks stop
  before publishing. `await_job_worker` only checks interruption, reaps, observes
  cron, and parks with timer-aware 25 ms cap. It does not start, approve or request.
  A worker already finished can bypass the wait loop; do not assume it reaped.
- `cli/jobs_backlog.blood:19-44`, `cli/jobs_timing.blood:29-70`: offer only actual
  callbacks; per job retain one pending, count further observed skips with
  saturation, reset on take, count a canceled pending once. Child count is not
  pending-callback capacity. No reconstruction of missed civil ticks.
- `server-storage/jobs.blood:76-110`: claim replaces the group's runner;
  heartbeat extends expiry after lease/device/principal checks; poll removes all
  advertised-name triggers before returning the selected list; release clears
  the runner. An uncertain/failed poll cannot safely be repeated as a recovery
  mechanism. See also `docs/jobs.md:82-110` for at-most-once manual delivery,
  cooperative takeover and explicitly allowed same-job subprocess overlap.
- `cli/jobs.c:113-208`: native start configures environment/cwd/stdio/process group
  and deadline ownership. Reap joins the deadline watcher before PID reuse,
  kills remaining group members, then waits the leader. These are owner effects,
  not worker tasks; this proposal must not relocate them or touch their runtime.
- `fe20891:packages/cli/src/jobs.ts:130-210`: legacy startup snapshot-before-claim,
  serial main-loop periodic heartbeat/poll/manual/snapshot/file sequence and
  post-work delay; cron callbacks independently invoke async `execute`. Legacy
  execute checks approval once, then active/signal, heartbeat, active/signal,
  spawn/register/report. Blood's existing second approval is stronger and must
  remain, not be removed to imitate legacy. Legacy cron can interleave during
  awaited manual/file work; this plan deliberately retains the approved bounded
  owner backlog, **not** arbitrary legacy coordinator overlap. `git diff
  --exit-code fe20891 -- packages/cli/src/main.ts packages/cli/src/jobs.ts` passed;
  jobs SHA-256 on both revisions is
  `73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`.
- `955a49b` live probe is the preceding held-heartbeat section and current
  `interop/cli-server.ts:363-466`: exact claim/HB/poll/admission-HB/later-periodic-HB
  order, real owner reaping behind one held response, then release. It proves
  one **periodic**, not admission, overlap; response consumption before SIGTERM,
  timer backlog under live HTTP and general drain latency were not proved.
  The paired file evidence above proves finite update/create/delete order, not
  admission concurrency. Earlier failed service/authority probes above remain
  historical: the typed-callback implementation supersedes their blocker.

### Smallest actual method for a later authorized implementation

1. Extend the existing **ordinary typed callback** boundary down the shared
   private admission path, carrying the owner's schedules/backlogs/children and
   timer, rather than spawning `start_job` or adding an owner service. The Curl
   route can call the existing `curl_job_heartbeat` with a fresh capture for this
   particular remote/group/current lease. The generic route supplies the same
   serial `JobRunnerIo.request` operation as today; no common Curl requirement,
   runtime Option/provider substitution, changed public API or generic offload.
   Forward callback effects through private callers only. Pinned compiler proof
   for periodic typed callbacks already exists; expanded admission borrow/effect
   wiring still needs a real compile/build gate, not an assumption of success.
2. Owner retains the **current candidate** on its own stack: immutable approved
   job, event and relative path; for manual, current poll cursor/item; for file,
   current diff/change/job position; for cron, the already-taken batch. Only the
   request tuple and borrowed Curl context cross to the worker. No candidate
   queue, cached admission permit, trigger lookup after join, or completion IDs.
3. Admission order remains first exact approval/binding → interruption → fresh
   current-lease heartbeat (spawn, service owner, unconditional join, decode) →
   second exact approval/binding → interruption → evaluate the **current** child
   policy → native start → register child → diagnostic. Stop at join returns a
   stopped outcome, not heartbeat success or an empty response; propagate it out
   of the Curl candidate/list processing without retry or another admission.
   Preserve the existing generic serial traces, including its current early
   interruption behavior, rather than silently changing them with this seam.
   No extra network request belongs between successful heartbeat and start.
4. One lexical worker at a time: periodic heartbeat joins before poll, each
   admission heartbeat joins before continuing its cursor, snapshot joins before
   diff dispatch. During any wait the owner only reaps/timeouts, queues actual
   cron callbacks and checks stop. It must **not drain** backlogs/start cron from
   inside a manual/file/cron admission wait. No speculative next heartbeat, poll,
   release, approval, filesystem operation or second snapshot can overlap it.
5. Owner remains sole writer of children/schedules/backlogs. Admission cannot
   receive a schedule's live mutable element borrow while waiting also mutates
   the vector. The present `for schedule in mut schedules` must, in a later
   patch, release that borrow after taking/reporting its batch and before calling
   admission (e.g. indexed traversal with a scoped element update). Retain job
   order; never hold a child reference/index across reap, which can remove it.
6. Policy is currently **allow overlap**, including the same job, with no
   max-parallel setting (`Job` has no such field). Reaping during the wait changes
   children, not policy. The final decision must use the live vector after wait,
   not a pre-heartbeat `len`, same-name lookup, reservation or cloned child list.
   No additional policy helper/limit is needed for today's unconditional rule.
   If a future approved policy limits children, evaluate it again after join and
   final approval/stop checks immediately before spawn, including when completion
   skipped the wait loop. Do not add an extra reap merely to create a new rule.
   Deferral/drop/replacement on a failed capacity check is a **user decision**,
   especially for already-consumed manual/file items, not permission to retry.
7. Reuse `join_job_worker` for owner errors, output errors and stop-before/after
   completion; never propagate those out while retaining a live handle. Capture
   on owner, install/save/restore TLS only on worker, retain both borrowed fds
   without close/reuse through join on every exit, including error. Capture does
   not duplicate/own fds or consume cancellation readiness. Do not request a new
   release until join, backlog cancellation/reporting, child kill/blocking reap;
   then existing best-effort lease release. No trap/crash recovery or bounded
   cancellation/drain deadline is promised; existing I/O can delay shutdown.

### Source-specific ordering and consumed-list handling

| Source | Exact owner progression in the proposal | Side effects that must not move/change |
| --- | --- | --- |
| Cron | At existing schedule turn, observe/take/report one batch → checked admission and its joined HB → next schedule. Newly observed callbacks during that HB stay in that job's backlog until its next normal drain turn. | Already-taken occurrence is consumed even if admission fails/start returns negative; never put it back. Further actual callbacks are new occurrences, not replay. No recursive drain, catch-up burst or manual/file preemption from a wait. |
| Manual | Periodic HB joins → one destructive poll → parse `triggers` → next element/name → selected-job match → admission/join/start → resume **same** cursor → next element. Finish list before snapshot. | Duplicate names are distinct occurrences and must each retain their attempt, not be deduplicated/coalesced. Unknown local names cause no admission; server normally retains unadvertised names. No prevalidation/reordering of the entire response: malformed later element fails after any earlier accepted starts, as today. Never re-poll/requeue the consumed prefix or tail. |
| File | After manual list, join one exact snapshot → derive existing ordered diff → event filter then regex → current change/job admission/join/start → next job/change → assign captured `next` once → next poll = final work completion + 1000 ms. | Preserve job/argv/event/path bytes and diff order. Never resnapshot or rerun matching to redefine a held candidate. Job-created changes during the HB are considered by a later scan against captured `next`; rapid intermediate changes can still be missed. No publish before dispatch, no file retry after failure/stop. |

A successful HB is consumed once, for **this** candidate only; periodic success
cannot authorize a manual/file/cron start and one admission success cannot cover
the next list item. On Curl stop during an admission wait, drain/discard, abandon
remaining local items and unwind cleanup; they were already destructively polled
or captured, not promised durable delivery. On error do the same but preserve the
error. Do not retry a failed start, restore a consumed manual trigger, count it as
a cron skip, or retain a file candidate across runner restart. Earlier accepted
children remain owned even when a later trigger JSON/match/output operation fails.
Snapshot assignment and poll deadline are reached only on the normal completed
iteration; stopping must not publish a partial diff as a completed batch.

Periodic reuse shares transport construction, TLS handoff, spawn/result decoding,
wait/join/error precedence and timer/backlog primitives. It **must not share** a
cached result, pre-HB approval, admission decision, candidate cursor or in-flight
handle. Periodic has owner approval before HB and then poll; admission additionally
has fresh checks around its own HB and then start. Do not silently add periodic
post-approval or move destructive poll/claim/release/approval/fs into this worker.
That is a separate ordering change, not required reuse.

### Deterministic acceptance matrix for that later patch (not new passes)

Use the existing real owner/admission paths with native joined workers and explicit
barriers; only owner advances `Clock.Test`. No sleeps, wall-clock deadlines, real
network, credentials or actual jobs. Preserve existing serial tests verbatim.

| Case / precise barrier | Required assertion | Existing evidence vs missing admission proof |
| --- | --- | --- |
| Hold admission HB for manual, file and cron independently; advance/service 1, 2, 3 seconds | Existing fake child reaped/timeout serviced by owner; 3 observed recurring callbacks produce pending + 2 skips, independent one-shot pending + 0; zero start/poll/claim/release/approval/fs during hold | Periodic/snapshot/backlog primitives covered (`jobs_run_tests:667,907,1015`; backlog tests); **admission hold missing** |
| Complete each source's HB once | Join before second approval, interruption, current policy and one native start; exact job/argv/event/path; no second consumption; pending cron drains only at normal schedule turn | Serial admission checks covered (`:410,453`); new seam proof required |
| Before first approval, pre-HB interruption, stale/transport/malformed HB, second approval failure, post-HB interruption | No start; preserve Failure code/exit and Malformed.at; no fallback/retry; only reached calls occur; stop is not successful permission | Serial checks (`:194,410,540`), periodic result mapping (`:709`) covered; apply to held admission |
| Stop while held; stop immediately after completed worker; worker finishes before first wait | Join/discard; no later candidate/start/poll/snapshot; cancel/report backlogs once; kill/reap children then release; last policy/stop never relies on wait having run | Shared join stop covered (`:697,935,984`); candidate-tail propagation is new |
| Owner reap/kill/timer failure or broken diagnostic output during hold | Drain before returning original owner error, then cleanup; worker failure must not hide owner failure; no live handle/fd use after return | Shared join reap failure (`:750,950`), reporting cleanup (`:741,1048`) covered; admission wiring needs proof |
| Spawn denial; worker success/failure with disabled/cancel-only/peer-only/both fds | No request on denial, no serial fallback; owner slots unchanged; worker previous slots restored; both borrowed fds close/reuse only after join | Existing concrete denial (`:776`), `http-curl/cancellation_tests.blood` and C four-case pipe matrix cover primitives; no duplicate helper test needed |
| Poll list [known, same known, unknown, known]; separately malformed later element | Exactly three ordered candidate attempts; unknown ignored; no extra poll; malformed-tail variant preserves earlier owned child then fails/cleans up | Current cursor/source ordering known; held per-item continuation missing, **not** a new poll-retry policy |
| Two matching file jobs and two captured changes, mutate source during hold; second identical snapshot | Exact original ordered tuples once; publish captured map once; identical next map yields no duplicate; subsequent genuinely different snapshot remains eligible | Snapshot exact-result test (`:907,1015`) and paired live file evidence cover current path, not admission cursor hold |
| Existing same-name/different-name child stays live, exits or times out during admission HB | Current allow-overlap yields exactly one candidate start in all cases; use post-wait children, no stale indices/reservations. Any future capacity policy needs approved blocked→allowed/allowed→blocked expectations | No configured capacity rule today; admission child-change proof missing |
| Complete work at fake 3500 ms, next poll gate | Next poll due 4500 ms, not start-of-HB + 1000; queued callback count independent of elapsed missed ticks; second worker cannot start before first joins | Current cadence (`:158,667,907`) covered; repeat through admission seam |
| Generic public route with non-Curl provider | Existing ordered serial traces and signatures/effects still work; no native Curl request/capture/spawn reachable from generic admission | Current public route covered; compile/check/lint/full CLI build plus native regression required after future wiring |

Already approved/preserved: one coordinator lane, owner-only admission/reaping,
per-job one-pending observed cron policy and skip diagnostics, current overlap,
exact approval/binding checks, at-most-once manual and snapshot-based file delivery,
unchanged Curl timeout/cancellation/cleanup and serial generic route. No new user
policy decision is needed merely to reuse the concrete HB mechanism. **Not
approved by this planning slice:** implementing it, concurrent coordinator lanes,
changing cron/manual/file priority, adding maxParallel/same-job exclusion, durable
queues/retries, new stop deadlines, transport/provider/default changes or broader
async filesystem/poll/approval work. Those require separate authorization; a new
capacity rejection policy requires an explicit delivery decision, not just coding.

### Test decision, exact fresh checks and cleanup

No tiny **unseen** invariant can be tested on the current admission-wait path:
that path does not exist. Existing actual-path tests already cover fresh serial
checks, shared join/stop/error, exact snapshot consumption, cadence, native Curl
TLS transfer and denial. Adding another helper test duplicates coverage; testing
a held admission now would require prohibited seam/signature/runtime edits or a
simulated runner. Therefore **no test added or executed**; historical pass counts
above are not fresh passes. No tool/dependency installation or build was needed.

Fresh checks executed from the checkout root: `git status --short` (initially
empty); `git fetch origin`; failed nonexistent-target merge noted above; `git
config --get-all remote.origin.fetch`; `git branch -r`; `git ls-remote origin HEAD
refs/heads/parity-cli`; correct ff-only merge and `git rev-parse HEAD
origin/blood-rewrite`; caller/source/test searches; read full runner/tests,
heartbeat, backlog evidence, recent Linux handoff, legacy runner and the cited
request/native/policy paths; `git show --stat 955a49b`, `git show --stat fe20891`,
`git show 955a49b -- blood-client/interop/job-fixture.c`; protected legacy diff and
SHA-256 comparison. Final `git diff --check`, `git diff --cached --exit-code` and
allowed-file/status checks passed (only the two Markdown files changed).

No OUT/store, binary, pipe, listener, job, worker, dependency tree, fixture state,
installed prefix or background child was created; nothing needed runtime cleanup.
No prior retained artifact was touched. Git fetch updated repository metadata only.
No application network/credentials/host service or host state changes. Not checked:
new compiler wiring, unit/native/build reruns, live admission overlap, full CLI or
workspace/PTY/release matrices or other platforms. A future blocked worker may
still delay drain, and lease fencing remains cooperative. **t41 parent verifies;
no production-threading implementation or parity/checklist closure claimed.**

## Standalone Curl admission heartbeat at `903224c` — t41

### Baseline and compiler-first boundary

Started clean at pushed `903224c` in isolated `parity-cli`. `git fetch origin
blood-rewrite` succeeded; `git merge --ff-only origin/blood-rewrite` reported
`Already up to date.` No agents, goals, staging, commit or push. Parent **t41
independently verifies before push**; no parity/checklist closure is claimed.

Read the preceding admission plan, cited runner/heartbeat/backlog/timer and native
job/request/cancellation sources and tests, CLI instructions, Blood/ponytail and
codehygiene skills, and pinned concurrency guide. Blood is **0.0.23**, compiler
**304e45c1**, store **ce5d0f30**, Linux x86-64, existing pinned offline Nix shell.
Private retained OUT: `/tmp/ns-parity-cli-t41-admission.HkBhGS`.

Before adding admission tests, the **actual full CLI build** with the expanded
seam passed (`seam-build.log`), producing an unexecuted binary. No authority
annotation, suppression, toolchain/provider substitution or ownership bypass was
needed. This is not merely a standalone toy callback proof.

### Runtime change and ownership

Only `cli/jobs_run.blood` changes production behavior. `run_curl_jobs` enables
admission use of its existing typed heartbeat callback; public `run_jobs` and
`job_command` signatures/effects remain unchanged, and their admission still
calls the serial `start_job`. The private selector defaults to the old behavior.
The generic route retains even its early-interruption continuation semantics;
all existing serial tests remain unchanged, not rewritten to accept Curl behavior.

`admit_job` retains its immutable job/event/path and the caller's current cursor
on the owner stack. First exact approval/binding and interruption precede a fresh
capture/request for this candidate's remote/group/current lease. The existing
`curl_job_heartbeat` and `join_job_worker` perform spawn, owner timer/reap service,
unconditional join, result decoding and post-join stop check. Second exact
approval/binding and interruption precede the shared `launch_job` body. Negative
start is consumed once; accepted child registration precedes diagnostics. Today's
allow-overlap policy is unchanged, including same-name children; no capacity,
reservation, stale child index or replay queue was introduced.

The cron traversal now copies its index and ends each mutable schedule borrow
before admission can service the whole vector. It preserves schedule order and
consumes the already-taken batch exactly once. New callbacks observed during that
admission remain pending for the next normal turn, never recursively drained.
Manual dispatch resumes the same destructive poll cursor, including duplicate
names, unknown names and incremental malformed-tail failure. File dispatch resumes
the same captured ordered diff and job loop; it assigns captured `next` only after
normal completion. No resnapshot/relookup/re-poll/requeue/retry is added. A stopped
Curl admission returns out of the shared owner, abandoning all remaining local
items before any later snapshot, poll or candidate. All existing defers still run.

There is one lexical operation at a time: periodic HB joins before poll; each
admission HB joins before the next item; snapshot joins before file dispatch.
Claim, destructive poll, release, filesystem operations, approval and starts stay
serial and owner-side. The unchanged wait only checks interruption, reaps/timeouts,
observes actual timer callbacks into one pending per job, and parks. It cannot
dispatch or perform another coordinator request. Skip reporting remains truthful
observed-callback reporting, not reconstruction of missed civil ticks.

The unchanged Curl worker saves/restores its TLS and transports owned request data
plus a borrowed typed cancellation capture. Every owner stop/error consumes the
join handle before backlog cancellation/reporting, child kill/blocking reap and
lease release, hence before caller descriptor release/reuse. No production timeout,
C/transport/provider/default/dependency/platform change or new runner was made.

### Twelve new deterministic actual-path tests

Nine tests in `cli/jobs_admission_tests.blood` and three in `cli/jobs_run_tests.blood`
use the real shared owner/admission/join/wait/backlog paths. Existing test bodies
are preserved. Small fixture extensions add per-worker scripted replies, two exact
file maps, selectable approved source/machine mode, and an explicitly marked
**during-wait** timeout kill; ordinary cleanup kills/releases still assert worker
completion. Dedicated native workers use Shared/mutex barriers; only the owner
advances `Clock.Test`. There are no sleeps or elapsed-time correctness deadlines.

- Each of manual/file/cron independently holds three serviced recurring callbacks:
  one pending plus exactly two skips, with no approval/start/poll/fs during hold.
  Completion precedes fresh checks/start. Pending cron drains only at its normal
  subsequent turn, never inside the held admission or replaying its taken batch.
- Each source stops while held and immediately after completion: join/discard,
  one cancellation report, no trailing item/start/poll/snapshot. A second held
  manual item also proves an earlier accepted child is killed/reaped before
  release while the remaining consumed tail is abandoned.
- Each source rejects first approval, pre-HB interruption, stale 409, transport,
  malformed UTF-8, second approval and final interruption without retry/start.
  Failure message/code/exit and `Malformed.at == 0` are checked by the harness.
- Manual `[known, same known, unknown, known]` produces exactly three ordered
  admissions, with an earlier child reaped during the second. A malformed later
  element instead fails after the first accepted child, then kills/reaps/releases.
- Two file jobs and two captured paths retain exact argv/event/path and ordering.
  Completion at fake 500 ms schedules the next poll at exactly 1500 ms. An identical
  second map has zero duplicate starts; a later changed first path yields exactly
  two ordered updates at 2500 ms. These are scripted exact maps, not live file
  mutation or filesystem atomicity evidence.
- A real temporary private marker/config and the actual `require_job_approval`
  reject either changed exact YAML bytes or a changed binding marker after held
  worker completion. This uses only an owned TempDir, closed on structured exit.
- Independent recurring and one-shot schedules during actual admission retain
  pending+2 and pending+0 respectively; one-shot exhausts. Same/different-name
  children staying live, exiting, or timing out during the hold still allow one
  candidate start using the live post-wait vector; accepted children are cleaned.
- A worker explicitly completed before the first wait still observes post-join
  interruption and final checks. Concrete denied spawn performs no request,
  fallback or start. Owner reap failure wins over a worker's stale response and
  joins before child cleanup. Broken output after registration or during stopped
  backlog reporting cannot bypass cleanup/release.

Fixture iteration corrected unsupported labeled arguments, layer defaults,
file-private companion placement/service scope, explicit Vec typing, structured
fd close on failure, and the fake distinction between in-wait timeout kill and
post-join cleanup. Initial lint findings were fixed without suppressions. The
intermediate numbered logs are retained, not reported as passes. Codehygiene does
not support Blood; final Blood lint and manual small-diff review were used.

### Exact final gates and reproduction

| Gate | Exact final result | OUT log |
| --- | --- | --- |
| All CLI tests, default engine | **100 passed**, 0 failed/skipped/refused | `final-cli-test.log` |
| Owner/admission/backlog/timer, native | **57 passed**, 0 failed/skipped/refused | `final-cli-native.log` |
| Owner/admission native, three further repeats | **43 passed each**, 0 failed/skipped/refused | `repeat-native-{1,2,3}.log` |
| Existing Curl cancellation/rejection, native | **3 passed**, 0 failed/skipped/refused | `final-curl-native.log` |
| Existing C local-pipe cancellation matrix | Strict Clang C11/pthread build; all **5 executions exit 0** | `final-c-native.log` |
| Full CLI check | Exit **0** | `final-cli-check.log` |
| Full CLI lint | Exit **0**, **0 findings** | `final-cli-lint.log` |
| Full CLI build, not executed/installed | Exit **0** | `final-build.log` |

From checkout root, choose a fresh OUT:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-admission.XXXXXX)
cd blood-client
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_admission_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_admission_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" test http-curl/cancellation_tests.blood http-curl/http_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
nix develop --offline path:. --command bash -c '
  set -eu
  "$BLOOD_CC" -std=c11 -Wall -Wextra -Werror -pthread http-curl/cancellation_tests.c -lcurl -lcrypto -o "$1/cancellation-tests"
  for iteration in 1 2 3 4 5; do "$1/cancellation-tests"; done
' _ "$OUT"
```

### Cleanup and limits

Retained only inactive logs and `final.patch` in OUT for t41. Removed the private
Blood store, both unexecuted CLI binaries and C test executable. All test workers
joined; the existing pipe matrix closes its borrowed descriptors after join;
temporary marker/config fixtures are removed by TempDir cleanup. No checkout
`.blood`, node_modules, installed prefix, listener, actual job or owned background
runtime was created/left running. Scope/index/whitespace and unchanged public
signatures/protected-source checks are recorded in `scope.log`; removal and
process/scratch checks are in `cleanup.log`. Parent may remove the exact retained
OUT after independent collection/verification.

Only CLI runner/tests and this evidence/handoff change. No real network,
credentials, host job, host service, dependency installation, transport/C edit,
capacity policy or concurrency across coordinator calls. Curl primitive tests are
regressions, not a new live admission network proof. Not run: full workspace, live
admission/host-network tests, TS differential, installed/release/PTY matrices,
Linux arm64 or macOS. A blocked I/O worker can still delay stop/join indefinitely;
no bounded drain deadline or stronger lease fencing is promised.

## Ordinary live admission regression at `4553dca` — t41

### Baseline and bounded disposition

Clean `parity-cli` began at **`4553dca63e562ed72ad66d37a278cb4389769778`**.
`git fetch origin` succeeded; `git merge --ff-only origin/blood-rewrite` reported
`Already up to date.` Both HEAD and freshly fetched origin equal that revision.
Runtime admission implementation is **`293368d72ed649a80258395a2eda30f555f3c031`**.
Read the admission plan/implementation evidence, paired fixture evidence, full
unchanged `interop/cli-server.ts`, actual owner/heartbeat/native helper sources
and pinned build configuration. **One** fresh standalone build and **one** ordinary
existing live fixture execution; **no `--held-heartbeat-probe`**, forwarding proxy,
HTTP hold/fault, instrumented runtime or fixture edit. The fixture's existing
`--hold-group` child is used unchanged for its approval-change cleanup case.

Only this backlog evidence changes. No production, test, dependency/pin,
milestone/default or Linux handoff edit; no agents, goals, staging, commit or push.
**Report to t41 for independent review; no checklist closure claimed.**
Private retained OUT: **`/tmp/ns-parity-cli-t41-live-admission.6DCnTx`** (0700).

### Fresh ordinary-fixture results

Offline frozen cached install, fresh private-store Blood CLI build and strict
native helper build all exited **0**. Unchanged `cli-server.ts` exited **0**;
`fixture-summary.log` contains its two paired summaries and final success line.
The unchanged fixture's assertions, not socket connection outcomes, establish:

- Native manual `check` completed with exact `check:manual:` and no `wrong` output;
  runner **1384695** consumed diagnostic/stdout EOF and exited **0** after SIGTERM
  with stopped JSON. Exact approval/config-change refusal before a new run passed.
- Native cron `clock` completed with exact `clock:cron:` and no unselected-group
  output; runner **1384702** stopped on SIGTERM with exit **0**, stopped JSON and
  consumed EOF. This is a finite scheduled execution, not timer/backlog stress.
- Paired Blood **1384710** / pinned Bun **1384765** production runners independently
  completed ready/manual, then update → create → delete using completion barriers.
  Both emitted exactly:

  ```text
  watch-update:update:owned-source.txt
  watch-create:create:owned-created.txt
  watch-delete:delete:owned-created.txt
  ```

  Each selected `dev`, excluded `other`/`wrong`, started/completed each file job
  exactly once and stopped with exit **0**, exact
  `{"ok":true,"code":"OK","data":{"stopped":true}}`, diagnostic tail
  `Job watch-delete exited with code 0`, and both streams consumed to EOF.
- Changed exact approval/config bytes stopped native runner **1384794** with exit
  **2**, empty stdout, `OPERATION_FAILED` / `Job configuration changed` diagnostic.
  Trace shows helper leader **1384797** calling `setpgid(0, 0)`, then forking
  grandchild **1384799**. Owner `kill(-1384797, SIGKILL)` succeeded; both members
  died by SIGKILL; owner blocking `wait4(1384797, ...)` returned that leader before
  exit 2. Fixture diagnostic EOF also proves the grandchild's inherited pipe
  closed. No independent wait/reap of the grandchild by this owner is asserted.
- Existing owner/admin/enrollment/deletion, receipt interoperability, proxy-header,
  schema-upgrade and native launcher-helper assertions also passed unchanged.
  Four server instances were sequentially used, not additional job runners.

No unexpected exit, collector timeout or escalation occurred. The 120-second
collector guard and TERM/15-second/KILL fallback are teardown safeguards, not
performance assertions. No new sleeps, scheduling tests or real clock changes.
The collector samples only already-traced `/proc` tasks at 10 ms for identity;
that sampling is not a fixture completion barrier or timing correctness gate.

### Payload-free observation and source correlation

Host **strace 6.19**, `-ff -ttt`, traces only process creation/exit/wait/group/signals
and socket address metadata. `execve`/`execveat` use **raw pointer arguments**:
no argv/environment decoding. No read/write/send/recv, HTTP path, header, auth,
request/response body, status, verification code or credential value is traced.
The `/proc` sampler classifies job-run implementation/root in memory without
persisting raw argv or environment. Thread tasks inherit cmdline, so sampled
labels alone are **not** process identities: clone flags and per-task traces
separate owners, workers and native child processes. `worker-ledger.json` retains
assert-checked creation/connect/exit relationships for four native runners.

Source at this HEAD: `main.blood:122` → `jobs.blood:64-68` →
`jobs_run.blood:275-289` selects standalone Curl plus admission callback enabled.
`jobs_run.blood:132-145` checks approval/stop, invokes the fresh callback, then
checks approval/stop before launch. `:354-385` orders periodic HB → destructive
poll → manual admissions → snapshot → file admissions. Cron dispatch is
`:336-351`. `jobs_heartbeat.blood:12-53` owns/captures the request, restores
worker TLS, performs `job_request`, joins and decodes the result. Shared join
is `jobs_run.blood:199-224`; native group creation/kill/reap is `jobs.c:113-208`.

Observed ordered tasks (all named network-worker TIDs made their own loopback
`connect` and exited 0; snapshot candidates made no traced `connect`):

| Native owner | Initial main-loop worker | Later within-dispatch worker(s) | Child start / further observations |
| --- | --- | --- | --- |
| Manual 1384695 | **1384696** | **1384697**, after owner-side socket activity between the two workers | Later worker exited at `1798616025.113278`; helper **1384698** created at `.136343`; no-connect worker **1384699** followed |
| Cron 1384702 | **1384703** | **1384705**, after owner-side socket activity and no-connect **1384704** | Later worker exited `1798616026.008745`; helper **1384706** created at `.029815` |
| Paired Blood 1384710 | **1384711** | ready **1384712**; update **1384717**; create **1384728**; delete **1384733** | Helpers respectively **1384713**, **1384718**, **1384729**, **1384734**; later periodic workers **1384715**, **1384726**, **1384731** are separate |
| Approval-change 1384794 | **1384795** | **1384796** | Later worker exited `1798616034.008330`; group leader **1384797** created at `.030759`; no-connect **1384798** followed; subsequent approval failure cleaned group |

For the paired update specifically, periodic **1384715** exited at
`1798616027.534960`, owner made loopback socket calls at `.556391`, no-connect
**1384716** exited at `.561548`, later network worker **1384717** connected at
`.588294` and exited at `.591489`, then helper **1384718** was created at
`.613775`. Create/delete show the same periodic → owner socket → no-connect
worker → later network worker → native child pattern. These later network
workers cannot be counted as the initial periodic worker or as snapshot-only
workers. Native child creation is owner-side after each later worker exit.

**Observed versus inferred:** addresses, task/thread creation, per-task connects,
worker exit before child start, group kill/reap, signals and exit codes are direct
syscall evidence; exact result contents and clean stream completion come from
unchanged fixture assertions. Assigning the owner calls to claim/poll/release,
network workers to periodic/admission heartbeats, and no-connect workers to
snapshots is **source-correlated attribution**, not decoded endpoint evidence.
No syscall stack/symbol probe or pthread-join/fd-inode probe was used. The code
unconditionally joins, and the observed worker exits precede later owner actions;
that is not a separate direct measurement of the join operation or request status.
`connect` returned **EINPROGRESS**, not HTTP success. Fixture success plus actual
source control flow supports the successful finite admission interpretation; no
individual endpoint response/status/body is claimed from the trace. There is no
held admission, slow-I/O timer service, cancellation race or drain-latency proof.

All **72** traced INET connects target IPv4 **127.0.0.1**; no IPv6 or non-loopback
INET connect was observed. Job server: **44277**; later existing fixture servers:
**35233**, **46625**, **35197**. Other traced connects are only the existing Nix
daemon socket (shell startup) and owned `launcher.sock`. Example external origins
remain validation/header inputs, not runtime destinations. Git fetch is repository
metadata networking before the offline build/run, not application traffic.

### Exact reproduction and ABI/artifact ledger

Commands from checkout root (choose a fresh OUT on repeat; retained `run.py`
derives OUT from its location, while `analyze.py` is specific to this run's PIDs):

```sh
git status --short
git fetch origin
git merge --ff-only origin/blood-rewrite
git rev-parse HEAD origin/blood-rewrite
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-live-admission.XXXXXX)
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
# Copy retained run.py into fresh OUT, then run exactly once:
python3 "$OUT/run.py"
# For this retained execution only (fixed observed PIDs):
python3 /tmp/ns-parity-cli-t41-live-admission.6DCnTx/analyze.py
file "$OUT/nanosync" "$OUT/job-fixture" "$BUN"
readelf -l "$OUT/nanosync"
readelf -l "$OUT/job-fixture"
ldd "$OUT/nanosync"
ldd "$OUT/job-fixture"
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock
git diff --exit-code fe20891 -- packages/cli/src/main.ts packages/cli/src/jobs.ts
git diff --exit-code HEAD -- blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.nix blood-client/flake.lock bun.lock blood-client/cli/jobs_run.blood
git diff --check
git diff --cached --exit-code
```

`runtime-command.json` preserves expanded argv. The runtime portion is exactly
`strace -ff -ttt -o "$OUT/trace" -e
trace=clone,clone3,fork,vfork,execve,execveat,wait4,waitid,exit,exit_group,kill,tgkill,setpgid,connect,bind,listen,getsockname
-e raw=execve,execveat` around `nix develop --offline path:./blood-client
--command env -i HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/config"
XDG_CACHE_HOME="$OUT/cache" XDG_DATA_HOME="$OUT/data"
XDG_RUNTIME_DIR="$OUT/runtime" PATH=/absent TERM=dumb TZ=UTC "$BUN"
blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture"`.
Those HOME/XDG directories were private 0700. The unchanged fixture copies the
CLI/helper into its disposable prefix and supplies only its fixture-bin PATH.
No personal configuration, real secrets, installed CLI, external runtime service
or host desktop was used. Only explicit success summaries were retained from
stdout; **all stderr (2151 bytes) was discarded in memory**, not persisted even
redacted. Fixture synthetic credentials/results/approvals disappeared with scratch.

Linux **x86_64**, Blood **0.0.23** (`304e45c1`, store `ce5d0f30`), Bun **1.4.2**,
existing locked offline Nix shell, no CPU/target override. Nixpkgs revision
`c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS revision
`f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`; neither pin changed.
CLI/helper: dynamic x86-64 ELF PIE, GNU/Linux 3.10.0 annotation, CLI stripped,
helper unstripped. Bun: dynamic x86-64 ELF EXEC, GNU/Linux 3.2.0 annotation.
All request interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.log` retains complete interpreter/library output; no missing libraries.
Nix-backed preview artifacts, not portable release or generic-x64 certification.

| Artifact/source | SHA-256 |
| --- | --- |
| Fresh standalone CLI | `4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa` |
| Fresh unchanged native helper | `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818` |
| Pinned Bun | `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f` |
| Unchanged `interop/cli-server.ts` | `e648a072efd7bc05772111f10077aa6192f4bc68252b416575e5533546c10453` |
| Unchanged `interop/job-fixture.c` | `8a7f15555648aa1ce8fd241f9d2c6279c90eb35a7ba00aab68a8d67592fdf9b0` |
| Unchanged `blood-client/flake.lock` | `386cf1884c8eb0defd07d9fa1698bd33acdaaece10740641ba1b50763f6af4a4` |

### Cleanup and limits

`lifecycle-check.json` asserts all **333** trace-observed/created task IDs absent
from `/proc`, no TCP LISTEN on any observed port, before/after fixture-scratch
listings both empty, and observed scratch **`/tmp/ns-cli-server-akdOqx`** absent.
The fixture's `finally` reaped its tracked runners/servers and removed scratch;
metadata trace verifies task disappearance, not host-wide fd/resource accounting.
`cleanup.json` records removal of exactly **14** generated node_modules trees
(none initially existed), private Blood store, private HOME/XDG directories and
owned temporary OUT pointer. No checkout `.blood`, dependency tree, fixture
prefix/state, listener, child process or worker remains. Inactive binaries,
metadata-only traces, nonsensitive collectors and sanitized summary/build/ABI logs
remain in this exact OUT for t41; it is not a GC root and may be removed after
independent collection. No previous evidence artifact was touched.

No production/fixture code changed, so unit/check/lint/TS/PTY/workspace matrices
were not rerun; historical counts above are not new passes. Not checked: held or
blocked admission, timer service during I/O, exhaustive cron/file/approval races,
failures/cancellation/deadlines, stronger lease fencing, release install/upgrade,
Linux arm64 or macOS. Payload-free tracing cannot directly certify HTTP endpoint
success or join semantics; a stuck worker can still delay stop/join indefinitely.
**t41 independently reviews this bounded live evidence; no broader parity claim.**

## One held live admission: fresh exact approval at `7c484a7`

### Scope and outcome

Started clean on `parity-cli` at **`7c484a7afc901770b007f8fb13e0ee97798d798c`**.
`git fetch origin` and `git merge --ff-only origin/blood-rewrite` succeeded;
fetched origin and HEAD matched. Read the admission deterministic/native/live
sections above and the existing opt-in periodic probe. Only
`interop/cli-server.ts` and this evidence change. No agents, goals, staging,
commit/push, production/C/transport/runtime/default/dependency changes or auth
bypass. **t41 independently verifies; no checklist closure.**

Added **`--held-admission-probe`**, reusing the opt-in periodic probe's owned
IPv4 forwarding server, buffered-response/release promises, registration restore,
stream collectors and cleanup. No ordinary/default CI timing gate is added;
`--held-heartbeat-probe` retains its third-heartbeat pipe/reap assertions and
SIGTERM stop behavior. Exactly **one** live fixture execution was performed,
with the new admission flag; the existing ordinary cases also ran in that same
invocation. No second live run or optional child-reaping case was added.

Private retained OUT: **`/tmp/ns-parity-cli-held-admission.GhsmlA`** (0700).
Fresh offline frozen install, standalone build, strict unchanged helper build,
and live fixture all exited **0**. `fixture-summary.log` records:

- Harmless distinct manual candidate **`fresh-approval-candidate`**, argv pointing
  only to the owned native helper and `fresh-approval-result`. No cron/file sources
  exist in this probe config; no real user job/config/state is accessed.
- Exact asserted coordinator order is **trigger (queue) → claim → heartbeat
  (periodic) → poll → heartbeat (admission) → release**. Poll response names are
  asserted to equal exactly this candidate. Requests are forwarded with original
  authorization to the owned real Blood server; every status is asserted **200**
  and its entire body buffered before any hold. The admission hold is heartbeat
  **2**, not inferred from elapsed time or a successful socket connect.
- Before mutation, approved YAML and source exactly equal `probeConfig`. After
  the admission 200 is buffered, the barrier is resolved while its response is
  withheld; only then does the collector append one newline to source YAML,
  assert the exact changed bytes and unchanged approval bytes, and release.
  Barrier ledger is exactly **`admission-200-buffered`,
  `approval-bytes-mutated`, `response-released`**. No sleeps, elapsed-time
  assertions or production timeout changes; Curl remains **5000 ms**.
- Actual standalone owner **1386643** exits **2**, stdout empty, diagnostic
  containing **`Job configuration changed`**, final JSON code
  **`OPERATION_FAILED`**, both streams consumed to EOF. No `Started job `
  diagnostic and no candidate result file. Exact final request sequence excludes
  later poll, heartbeat, retry or replay. These assertions run after owner exit,
  not merely while the response is held.
- Payload-free trace adds a stronger lifecycle negative: this owner creates only
  two **CLONE_THREAD** workers, **1386644 / 1386645**, and **no child process**.
  Both connect to owned proxy **127.0.0.1:40325** and exit **0** before the owner's
  final release connection and exit 2. Admission worker exits at
  `1798616511.226880`; release connection is at `1798616511.246310`.
  `admission-ledger.json` assert-checks this ordering. There is no candidate
  process to kill/reap. Actual unconditional `Thread.join` precedes fresh approval
  and lease cleanup in `jobs_run.blood:199-224`; **join is source-correlated**, not
  a separately traced pthread operation. The fixture directly observes the HTTP
  endpoint/status/order, unlike the older socket-only attribution above.

Existing paired Blood/Bun file cases and ordinary manual/cron, approval-change
process-group cleanup, owner/admin/enrollment and launcher assertions also pass
in this invocation. Their historical wider guarantees are not expanded here.
All **84** traced INET connects target IPv4 **127.0.0.1**, none IPv6/public.
Trace options exclude payload reads/writes and decode neither exec argv nor env.
Only four synthetic success-summary lines were retained; **2151 stderr bytes**
were discarded in memory. No real credentials or request bodies are logged.

### Reproduction, ABI and checks

Use the pinned paths and fresh OUT as in the preceding reproduction, then:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-parity-cli-held-admission.XXXXXX)
mkdir "$OUT"/{home,config,cache,data,runtime}
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
# Copy retained run.py to fresh OUT; it derives OUT from its own path.
python3 "$OUT/run.py"
```

`runtime-command.json` contains the exact expanded traced command. `run.py` uses
`env -i` with private HOME/XDG, PATH=/absent, TERM=dumb, TZ=UTC under the locked
offline Nix shell, then pinned Bun, this fixture, fresh CLI/helper and
`--held-admission-probe`. Its 120-second safety guard with TERM/15-second/KILL
fallback is teardown-only and did not fire. No sampling/sleeps form barriers.

Linux x86-64; Blood **0.0.23**, compiler **304e45c1**, store **ce5d0f30**;
Bun **1.4.2**. CLI/helper are dynamic ELF x86-64 PIE, GNU/Linux 3.10.0,
CLI stripped/helper unstripped; Bun is dynamic ELF EXEC, GNU/Linux 3.2.0.
Interpreter for all is
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Complete `file`/`readelf -l`/`ldd` output is in `abi.log`; no missing libraries.
`sha256.log` records:

| Artifact | SHA-256 |
| --- | --- |
| Fresh standalone CLI | `4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa` |
| Unchanged native helper | `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818` |
| Pinned Bun | `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f` |
| Final interop fixture | `a89a8d682d8542eb0410707019b69f97ed1e1b5c966a27d2fa92a4e1a9043d89` |
| Unchanged helper source | `8a7f15555648aa1ce8fd241f9d2c6279c90eb35a7ba00aab68a8d67592fdf9b0` |
| Unchanged Blood flake lock | `386cf1884c8eb0defd07d9fa1698bd33acdaaece10740641ba1b50763f6af4a4` |

Post-run edits only reindent the periodic branch and restore the original
always-throw unexpected-exit observer (the race already handles its later
rejection). Pinned Bun assert-based `race-self-check.log` verifies that settled
hold-race/expected later exit behavior; no second live run was made. Existing
`tsc -p tsconfig.tools.json --noEmit` exits 0, but **does not include interop**;
the interop assertion path was exercised by the live run, not claimed typechecked.
Codehygiene ran twice, with scoped long-line/nesting warnings retained in
`hygiene-final.json`; no safety assertions were split into abstractions merely
for its scoring. It advertises 0.8.0 versus installed 0.5.0; no update/install.
Protected-source, index and whitespace checks pass (`protected-scope.log`).

### Cleanup and limits

`lifecycle-check.json` asserts all **338 trace-observed tasks absent**, no LISTEN
on any observed INET port, and before/after fixture scratch listings both empty.
Exact owned scratch **`/tmp/ns-cli-server-blyviM`** was removed. The fixture joins
tracked subprocesses, stops its proxy, restores registration and removes scratch.
`cleanup.json` records removal of all **14** generated node_modules trees (none
existed initially), private Blood store, binaries, private HOME/XDG and owned OUT
pointer. Only inactive metadata traces, synthetic summaries, collectors and
ABI/build/check logs remain in this exact OUT for t41. No owned process, listener,
fixture state, dependency tree or installed application remains.

Not rerun: periodic probe, standalone ordinary invocation, Blood unit/native
suites, full workspace or release/install/platform matrices. No new proof of
live cron/file approval races, timer/backlog service, cancellation, bounded join
latency or stronger fencing. A stuck worker can still delay shutdown; this is one
fresh-exact-approval refusal after a held successful manual admission, not broad
concurrency/parity closure. **t41 independently verifies final fixture/evidence.**

### Requested follow-up: existing periodic probe regression, unchanged source

At t41's explicit pre-integration request, ran the existing
**`--held-heartbeat-probe` exactly once** through the newly shared forwarding
branch. This follows the admission run above; its earlier “periodic not rerun”
limit describes that initial invocation only and is superseded by this follow-up.
No production or fixture edit was made for this run. `source-before.sha256` and
`source-unchanged.log` verify exact before/after bytes for the interop fixture,
C helper, all CLI Blood sources, HTTP-Curl sources, Blood flake/lock and Bun lock.
The fixture hash remains
`a89a8d682d8542eb0410707019b69f97ed1e1b5c966a27d2fa92a4e1a9043d89`;
this run also exercises the final restored unexpected-exit observer.

Private OUT: **`/tmp/ns-parity-cli-periodic-regression.UNypN5`** (0700).
Fresh pinned offline frozen install, private-store standalone CLI build and strict
unchanged C helper build all exit **0**. Live fixture exits **0** and retains
its ordinary cases, including paired Blood/Bun file assertions. The periodic
summary directly asserts:

```text
owner: 1387920; harmless owned pipe child: 1387923
requests: claim → heartbeat → poll → heartbeat → heartbeat → release
barriers: response-held-after-child-ready → pipe-released
          → owner-reap-diagnostic → response-released
```

The third heartbeat is the later periodic request; its real owned-server **200**
body is buffered before holding. Owner reap diagnostic occurs while the response
is still held; pipe release uses the existing nonblocking/no-follow FIFO checks.
Child completes exactly once. After response release, existing SIGTERM stop
assertions require owner exit **0**, stopped JSON, exactly three heartbeats and
final lease release. No guard, assertion, event barrier or teardown was skipped;
no sleep/time assertion or new default CI gate, and production **5000 ms** is
unchanged. `periodic-ledger.json` additionally checks actual blocking
`wait4(1387923)` before held network worker **1387925** exits 0, before the owner
release connection to **127.0.0.1:37865**. Actual Thread.join remains
source-correlated, not separately traced.

Reproduction is the same fresh-build sequence above with OUT prefix
`/tmp/ns-parity-cli-periodic-regression.XXXXXX`; copy this follow-up's retained
`run.py` into the fresh OUT and invoke it. Relative to the admission collector,
only the flag and expected success-summary label change. Exact expanded argv is
in `runtime-command.json`: pinned offline Nix, `env -i`, private HOME/XDG,
PATH=/absent, TERM=dumb, TZ=UTC and pinned Bun **1.4.2**. The same **120-second**
safety guard with TERM/**15-second**/KILL fallback remained enabled and did not
fire. Payload-free raw-exec tracing and in-memory stderr discard are unchanged:
four synthetic success-summary lines retained, **2151 stderr bytes discarded**.
No user jobs, real secrets, auth bypass, public runtime networking or host services.

`abi.log` retains fresh file/readelf/ldd output, with the same Linux x86-64,
Blood **0.0.23** (`304e45c1` / `ce5d0f30`), ELF types and Nix interpreter as above;
no missing libraries. `sha256.log` confirms fresh CLI/helper/Bun and unchanged
helper-source/lock hashes equal the admission table. No provider/pin/dependency
or runtime changes. Protected-source/index/whitespace checks pass.

`lifecycle-check.json` asserts all **342 trace-observed tasks absent**, all **85**
INET connects to IPv4 **127.0.0.1**, no IPv6/public INET connects, no LISTEN on
observed ports and before/after fixture-scratch lists empty. Exact scratch
**`/tmp/ns-cli-server-Np67qh`** is absent. Fixture proxy/server stop, registration
restore, tracked subprocess joins and scratch removal all completed. `cleanup.json`
records removal of **14** generated node_modules trees (none initially present),
private store/binaries, private HOME/XDG and exact owned pointer. Only inactive
metadata traces, synthetic summaries, collectors and ABI/build/check logs remain
in this exact OUT for t41. No staging, commit or push.

This closes only the requested existing periodic-probe regression on the final
shared fixture branch. No additional live cases, unit/native/workspace or platform
matrices were run. Stuck I/O can still delay join/shutdown; no broader deadline,
timer/backlog, concurrency or parity closure is claimed. **t41 verifies.**

## Destructive poll characterization at `832aeda` — t41, no production change

### Scope and decision

Clean `parity-cli` started at pushed **`832aedad128620e10440d39c5a4302949553b675`**.
`git fetch origin` succeeded; `git merge --ff-only origin/blood-rewrite` returned
`Already up to date.` HEAD and fetched origin matched. Server code/tests were
**read only**; no server milestone was started. Changes are this CLI backlog
entry and **one** deterministic test in the existing actual-owner native fixture.
No agents, goals, staging, commit/push, application network run, job command
execution, production/transport/cancellation/wire/dependency/default changes.
Parent **t41 independently verifies**; this is not a parity gate closure.

**Decision: do not implement a poll worker by substituting the existing
`join_job_worker`/heartbeat completion policy.** One joined Curl request can
preserve normal ordered consumption and no replay, but that helper deliberately
throws away a completion on owner-service failure and suppresses it on stop.
For destructive poll, that can abandon a successfully received batch *before*
its first admission where today's serial poll would attempt it. Exact existing
stop/error/continuation semantics also differ between generic and Curl routes.
The simultaneous requirements are not certified by the heartbeat proof.
Leave poll serial pending the explicit decision below; this is not a claim that
all possible joined-worker designs are impossible.

### Durable source map and evidence strength

Pointers below are at `832aeda` (new test found by its name, not shifted line numbers):

- `cli/jobs_run.blood:57-85`: `JobRunnerIo.request` → Live → `job_request`;
  `cli/jobs.blood:45-55`: one POST, 5000 ms, transport failure mapped to
  `OPERATION_FAILED`, non-2xx code/exit 5, successful body UTF-8 conversion.
- `cli/jobs_run.blood:305-387`: actual shared owner; `:275-300` selects Curl
  admission or generic serial heartbeat; `:118-142` distinguishes `start_job`
  (void early return) from `admit_job` (false unwinds caller). `:145-162` registers
  an accepted child before diagnostic output. `:88-115` owns kill/reap/reporting.
- `cli/jobs_run.blood:199-246`: shared unconditional join, fallible owner
  reap/timer service, owner failure precedence, then stop-discard. Compare
  `cli/jobs_heartbeat.blood:3-53` owned request, TLS restore and result decoding.
- `server-storage/jobs.blood:39-114`, especially final selection/`kept`
  assignment; `packages/server-core/src/jobs.ts:53-60,80-115` coordinator poll,
  lease validation and HTTP wrapper. Both were inspected, not modified/run.
- `packages/cli/src/jobs.ts:109-214`: old request/admission/stop/main loop;
  `packages/cli/src/client.ts:24-46`: fetch and whole-body JSON parsing.
  Git verifies these three TS sources byte-identical to `fe20891`.
- `cli/native.c:18-36`: SIGINT/TERM only set the interruption flag;
  `http-curl/http.c:26-56,189-247`: fd-based Curl cancellation preflight/progress,
  response buffering and perform. Standalone job CLI does not install cancel/
  peer fds. **Do not equate setting Native.interrupted with a Curl abort.**
  Generic HTTP behavior depends on its supplied Native layer; no universal
  cancellation promise follows from `JobRunnerIo`.
- `cli/jobs.c:28-110,113-208`: native monotonic timeout watcher can kill a group
  during blocked owner I/O already; owner reaping/reporting is separate. Thus
  "serial poll blocks owner" does not mean timeouts cannot kill native jobs.

**Injected actual-path**, not live server: existing `jobs_run_tests.blood` tests
`serial runner services cron after synchronous poll...`, `serial runner polling
waits one second...`, `serial runner main read failures...`, `serial runner
interruption at either admission check...`; admission tests `admission stop held
and completed...`, `admission stop drains held second item...`, `admission manual
duplicate unknown and malformed tail...`. These call the real owner/admission
code with scripted I/O; held workers are native with explicit barriers. They
prove call order/ownership for injected outcomes, **not** server consumption or
actual socket races. Earlier local held-state models and `job-blocked-io.ts`
(scheduler-only) are not poll implementation evidence.

**Server source + existing tests read, not rerun**:
`server-storage/admin_tests.blood` queue/lease cases and
`packages/server-core/tests/jobs.test.ts` offline/unmatched, takeover/expiry and
HTTP queue cases establish intended destructive/filtering boundaries. Old client
`packages/cli/tests/jobs.test.ts:85-113,140-201` covers mocked-fetch success,
stop/timeout child cleanup and stale heartbeat, not a held destructive poll.

**Historical live**, not rerun here: ordinary admission regression at `4553dca`
above proves finite manual/cron and paired file success; socket-only endpoint
attribution there is source-correlated. Latest `7c484a7` held-admission probe
(committed `832aeda`) directly asserts trigger → claim → periodic HB → poll →
held admission HB → release, and fresh approval refusal. It holds **HB 2 after
poll**, not poll itself. The requested periodic follow-up holds **HB 3** and
observes child reap before its release. Neither is a live held-poll, lost-poll-
reply, pre-transmit-stop, or poll-worker proof. `interop/cli-server.ts:363-517`
contains these opt-in barriers; unchanged here.

### Consume/response/stop boundaries

The server linearization point is its queue replacement, **before returning the
reply**, not client body receipt, parsing, admission, child registration or exit.
Both implementations validate lease/device/principal/vault/group first and
select all advertised names in queue order, retaining unmatched names. Poll
neither refreshes the 30-second lease nor acknowledges execution. Release,
expiry and replacement claim do not put selected triggers back. Duplicate
triggers remain separate attempts; clients ignore trigger IDs, not deduplicate
by ID/name. "At-most-once" describes dequeue, not guaranteed execution or a
single overlapping child per name. A normal server cannot return an unadvertised
name in this fixed-claim run; injected unknown-name tests exercise robustness.

| Supported observable boundary | `fe20891` Bun client (source unless noted) | Current Blood client (`832aeda`) |
| --- | --- | --- |
| Successful poll, no stop/error | Await complete JSON; iterate response order, find first configured matching name, await each admission HB; then one snapshot/diff and delay 1000 ms. Cron callbacks may execute during awaits. | Serial POST returns UTF-8 text; owner incrementally reads trigger names, admits in order (including duplicate attempts); then joined snapshot/diff. Next poll = final work completion + 1000 ms. Curl admission HBs join individually; generic admissions remain serial. During serial poll the owner cannot observe cron/reap; no replay of missed civil ticks. |
| Request rejected before selection | Validation/stale lease failure means no successful dequeue; request error unwinds, release best effort. | Same server boundary; failure propagates, no retry/reclaim. Selected queue unchanged (expiry may remove runner). |
| Server consumes, reply errors or never observed | Fetch/status/body-JSON failure cannot undo dequeue. Non-abort error propagates; signal-aborted catch suppresses it. No poll retry. | Curl/HTTP error, non-2xx, UTF-8 or later JSON failure cannot undo dequeue. Serial poll failure propagates even with interruption flag set; no blanket abort-error suppression. No retry. A timeout/disconnect alone does **not** reveal whether selection occurred. |
| Stop before poll transmit | Real fetch receives combined abort/timeout signal; abort normally prevents/aborts it, but a mocked provider can ignore signal. Once bytes reach server, no non-consumption guarantee. | If stop is observed by periodic Curl HB join, no poll follows. A flag set **after** that check, before serial poll, has no new interruption guard: poll can still transmit/consume. Generic periodic HB has no post-HB stop check at all. Curl fd preflight prevents transmit only when its actual captured cancellation context says so, not merely from the CLI flag. |
| Stop after consume with reply held | Abort listener immediately stops schedules/kills owned groups; in-flight fetch may reject, then finally awaits children and releases. If provider still returns a successful batch, execute checks suppress starts; tail traversal and snapshot can still occur. | Poll is owner-serial: no owner stop/reap/cron service during hold; signal sets flag. Native deadline watcher still works. On eventual error, propagate; on success, parse and enter admission. Curl admission does approval **before** interruption check, then false returns out of owner (no tail/snapshot). Generic start_job returns void on interruption, so tail parsing and snapshot still occur. Cleanup is after request unwinds, not immediate signal-driven child kill. |
| Stop immediately after successful response | No dedicated post-poll check: first matching execute reads approval then checks active/aborted. Later valid candidates suppressed; snapshot still possible. Unknown-only batch has no execute stop check. | No post-poll check either. First matching candidate does fresh approval before checking interruption. Curl false abandons tail; generic continues tail. Empty/unknown-only list proceeds to snapshot (current snapshot worker then joins/discards on stop). A blanket post-join poll discard would change this observable approval/parse/error behavior. |
| Malformed tail | Invalid JSON syntax rejects whole response before any admission. For valid JSON, `{name:7}` or missing name simply finds no job; `null`/invalid iterable can throw after earlier accepted children. On signal abort, catch suppresses errors. | Tested valid-JSON wrong-type `name:7` fails `as_str` after earlier starts; owned children cleaned then release. Do not generalize this test to all syntactically malformed JSON/cursor validation timing. Curl interruption at an earlier candidate can abandon tail before parsing it; generic interruption does not. |
| Already-owned children | Abort kills groups immediately; close callbacks/timers can run during fetch; finally awaits tracked children before release. | Vector registered before output; normal serial poll delays owner reap/diagnostics/stop cleanup, not native deadline killing. On unwind cancel/report backlog best effort, kill all owned groups, blocking reap all, release once best effort. Accepted children survive in ownership even if later parsing/output/approval fails. An owned worker must join before this cleanup and before borrowed fd release/reuse. |

These are externally meaningful distinctions, not new parity claims. In
particular, "stop abandons consumed work" already exists, but it does **not**
license silently changing which approval/parse error wins or whether a successful
batch is discarded on a newly introduced owner-service failure.

### Why a shared heartbeat-style join is insufficient; required decision

Concrete counterexample, source-derived: one child is already owned; serial poll
successfully consumes `[known]`. Today admission and its accepted start can occur
before the next owner `reap_jobs` failure. With the proposed shared wait, owner
`reap_jobs` can fail while that same reply is held; `join_job_worker` catches the
error, joins, then throws **without exposing the successful batch**. That is a
new local whole-batch abandonment, not unavoidable response loss. Diagnostic
IoError and timer observation failure are additional fallible wait exits. Even
an already-finished thread follows a different service path from a held one.
There must be no assumption that such errors are impossible merely because a
happy-path test never injects them.

A post-join stop discard also masks a poll transport/UTF-8/JSON failure or skips
first approval that serial poll would surface. Conversely dispatching after stop
to save consumed triggers violates current no-new-start checks. Neither blind
"always discard" nor "always dispatch" preserves the current semantics.

**Exact decision for t41/user before implementation:** retain serial poll under
these constraints (this slice's recommendation), or explicitly authorize a
changed policy that successful consumed poll completions may be abandoned on
newly observed owner-service failures, with stop/error precedence and trailing
approval/parse behavior specified. Calling the existing protocol at-most-once
alone is **not** that authorization. If no new avoidable loss remains mandatory,
a future design must instead demonstrate retained completion plus deferred
fallible owner-service errors at the original serial boundaries; it must explain
how that deferral preserves safety/error precedence, not swallow the error. This
is a separate reviewed policy/design, not reuse of the heartbeat bool seam.
No client-only assumption can guarantee recovery of a reply lost after server
selection. Such a stronger guarantee would require an acknowledgement protocol,
which is explicitly outside this task; no retry/durable queue is proposed.

### Minimal future seam and deterministic gate (conditional, not implemented)

Keep the one lexical coordinator lane: periodic HB joins → exactly one poll →
ordered manual admissions → snapshot → file admissions; no HB/claim/release or
admission request in the poll wait. A private typed poll callback in the shared
owner can leave the generic closure exactly `JobRunnerIo.request(... "poll" ...)`.
Curl input owns remote/group/current lease + borrowed cancellation capture;
worker saves/restores TLS and calls **the same `job_request` once**, returning
owned text or exact Failure/Malformed. No JSON/job lookup/start/retry in worker,
no eager decoding to an all-or-nothing job list, no resnapshot or stale child index.
Owner consumes one completion/cursor once, retains all existing per-candidate
approval/HB checks and post-work cadence. Spawn denial must not transmit or fall
back. Its completion type must retain result separately from stop/owner failure;
the shared heartbeat `Option<T>` discarding result is not an adequate contract.
Always consume the join handle before cleanup, including failures/no wait; a
stuck operation can still delay shutdown, not a bounded cancellation claim.

After policy approval, use the **existing** owner/typed-worker fixture, not a
second runner: explicit request-entered / selected-response-held / release /
joined barriers, fake Clock.Test controlled only by owner, no sleeps/deadline
assertions. Gate known/duplicate/unknown order and malformed-field tail; one
pending + exact skipped recurring callbacks and independent one-shot; no dispatch
or second request during hold; accepted earlier child live/exited/timed-out;
owner reap/output/timer error versus successful consumed response; denied spawn;
stop before transmit, after selection held, after completion and completion
before first wait; exact error precedence, approval calls and tail/snapshot
behavior; no retry/replay; kill/reap/release and fd lifetime after join. A real
held-poll proxy would additionally need a directly observed server-200/body
selection barrier; current held-HB evidence cannot substitute for it. No such
worker, gate expansion or live probe was implemented/run here.

### One new characterization, exact checks and cleanup

Added only `serial runner stop in consumed poll still parses malformed tail and
cleans earlier child` to `cli/jobs_run_tests.blood`. It reuses `runner_script`
and the **actual `run_jobs_owner` path**, injecting one successful batch
`[tick, tick, {name:7}]`: first candidate registers fake pid 11, second candidate
observes stop at its first check, generic continuation still fails on the tail,
then kills/reaps pid 11 before release. Trace excludes a second admission HB,
start, snapshot or poll; fake clock remains exactly zero. This fills the
stop-plus-malformed-tail ownership gap without duplicating the existing Curl
admission stop/tail tests. It is not a network/server dequeue test and executes
no job command; Native.start/kill/reap are replaced by the existing script.

Linux x86-64, pinned Blood **0.0.23**, existing locked offline Nix shell. Private
OUT: **`/tmp/ns-parity-cli-t41-poll.ylEvyA`**. All commands exited 0:

| Check | Exact result | OUT log |
| --- | --- | --- |
| New test alone, native | 1 passed; 0 failed/skipped/refused | `new-native.log` |
| All CLI tests, default engine | 101 passed; 0 failed/skipped/refused | `test.log` |
| Owner/admission/backlog/timer, native | 58 passed; 0 failed/skipped/refused | `native.log` |
| Full CLI check / lint | check passed / 0 lint findings | `check.log`, `lint.log` |
| Full CLI build, never executed | passed | `build.log` |

Reproduce from checkout root with a fresh private OUT:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
umask 077
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-poll.XXXXXX)
cd blood-client
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood -k 'serial runner stop in consumed poll' --engine native
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_admission_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Codehygiene does not support Blood; used zero-finding Blood lint and scoped manual
review. Scope/oracle/index/whitespace checks are in `scope.log`. Removed the
private store and unexecuted binary; only inactive guide/check logs and final
patch remain in OUT (`cleanup.log`). Native test workers joined; no server,
listener, job process, dependency tree, checkout store or installed runtime was
created by this slice. Parent may remove that exact OUT after verification.
No TS differential, server tests, live HTTP, Curl/C cancellation rerun, release/
install, full-workspace or non-Linux-x86-64 gate claimed. No other milestone or
checklist changed. **t41 verifies the design decision and bounded evidence.**

## Real configured CLI timeout at `1894db3` — t41, opt-in paired observation

### Scope, baseline and decision

Started clean on local `parity-cli`, fetched origin, then `git merge --ff-only
origin/blood-rewrite` reported already up to date at **1894db3**. There is no
`origin/parity-cli` ref (the initial attempt to merge that name failed without
changing the checkout). `origin/blood-rewrite` is the remote branch containing
this latest parity work. No reset, rebase, staging, commit, push, agents or goal
updates. Only `interop/cli-server.ts` and this evidence changed.

Read the preceding live/admission/paired/poll evidence, paired fixture and native
`interop/job-fixture.c`, actual `fe20891:packages/cli/src/jobs.ts`, and current
`cli/jobs_run.blood`/`cli/jobs.c`. The Bun `main.ts` and `jobs.ts` remain byte-identical
to `fe20891`. Production Blood/C, helper source, locks and defaults are unchanged.

Added **`--timeout-probe`**, mutually exclusive with the existing two held flags.
The ordinary manual/cron/file/approval-change probes remain, and neither held
probe body changed. Inside the existing Blood/Bun paired loop, reuse each
implementation's independent disposable enrolled client/root, binding, approval,
trigger command and executable. After its file probe stops, approve a single
`dev.deadline` job with argv `[fixture-job, --hold-group]` and **timeoutMs: 2000**;
`other.wrong` remains untriggered and absent. No mock timer, injected expiry,
cron trigger, payload, shell, runtime instrumentation or deadline change.
Existing synthetic server/enrollment/receipt/admin prerequisites still run;
there is no new authentication/cryptography work or personal-state access.

This is an **opt-in observation**, not a timing-sensitive CI gate. No sleeps,
wall-time performance checks, exact-latency assertions or repeated-until-pass
readiness scheme. The application deadline is itself the behavior under test.
If output/`/proc` cannot establish two live owned group members before timeout,
the probe fails explicitly **INCONCLUSIVE** rather than certifying cleanup.

### Observed result and explicit stream difference

Private retained OUT: **`/tmp/ns-parity-cli-t41-timeout.lWEvPu`** (0700).
`verification.json`, `fixture.stdout`, and `lifecycle-check.json` contain the
successful supervised run. Observed identities:

| Implementation | Runner | Helper/group leader | Holding descendant |
| --- | ---: | ---: | ---: |
| ordinary Blood CLI | 1392532 | 1392535 | 1392538 |
| unchanged Bun CLI | 1392637 | 1392652 | 1392653 |

For each, actual `fixture-ready` output was received before timeout diagnostics;
reading the runner's `/proc/.../children`, then leader's children and both stat
records established one live direct helper and one live descendant in the
helper's process group. This is not readiness inferred merely from `Started`.
The unchanged helper forks, receives its child's pipe byte, writes readiness,
and both processes then pause indefinitely.

Exact diagnostic lines (once each):

```text
Started job deadline (manual)
fixture-ready
Job deadline timed out after 2000ms
Job deadline exited with code null
```

**Observed mismatch: these complete stderr streams are not byte-identical.**
Blood produced the order above; Bun produced `fixture-ready` **before** `Started
job deadline (manual)`. The independent parent/child writers race. The fixture
retains actual raw order in `result.err` and `diagnostics`; its assertion checks
the exact four-line multiset and timeout-before-exit, not start-before-ready.
This is not presented as a byte-for-byte stderr parity pass or silently rewritten
into one. The timeout text, exit diagnostic and final result do match exactly.

Both CLI processes stayed running after the job exited; only then did the probe
send SIGTERM. Both had **exit 0** and stdout exactly (including final newline):

```json
{"ok":true,"code":"OK","data":{"stopped":true}}
```

Both stdout/stderr were drained through EOF. Helper leaders were already absent
from `/proc` on the exit diagnostic. Descendants were dead/absent (a zombie is
allowed only pending external orphan reaping). The Linux child-subreaper
supervisor positively `waitpid`-reaped both recorded descendants with status
**9 / SIGKILL**. It also reaped the existing approval-change hold descendant
1392669 (9) and detached launcher 1392678 (0). No other-group output was created.
Both existing paired file cases again produced exact ordered update/create/delete
results, and the rest of the ordinary fixture reached its final success line.
Neither held heartbeat/admission probe was selected or rerun.

### What the observation does and does not prove

Bun source (`fe20891`, `jobs.ts:130-210`) arms a JS timeout after detached spawn;
its callback reports then kills the group, its close callback clears the timer,
removes ownership and reports `null` for signal termination. Abort stops schedules
and kills groups; finally awaits tracked close promises and releases the lease.

Blood `jobs_run.blood` passes configured timeout to native spawn, owns the PID
before reporting start, and can kill/report from owner `reap_jobs`. Independently,
`jobs.c:add_deadline/watch_deadline` arms a pthread `CLOCK_MONOTONIC` condition
watchdog after spawn and kills the group on timed-wait failure/expiry. Native
reap uses `waitid(WNOWAIT)`, joins the watchdog, kills remaining group members,
then `waitpid`s the leader and returns expiry/status encoding. Owner decoding
reports the timeout once and signal exit as `null`.

**The native watchdog exists by source inspection, not direct attribution in this
run.** Ordinary unblocked Blood also services owner-side expiration; the visible
kill/diagnostics cannot identify which path won. No blocked-owner, watchdog-only,
exact expiry instant, all scheduler loads, non-JSON output, non-Linux platform or
general deadline parity claim. No invasive tracing or captured request bodies.

### Reproduction, pinned build, ABI and checks

Exact expanded invocation is retained in `runtime-command.json`; `run.py` is the
external payload-free collector, using Linux `prctl(PR_SET_CHILD_SUBREAPER)` and
SIGCHLD-driven `/proc` ownership observation/reaping. It invokes the pinned
offline Nix shell and `env -i` with private HOME/all XDG, PATH=/absent, TERM=dumb,
TZ=UTC, then pinned Bun and `--timeout-probe`. Runtime fixture PATH contains only
its copied CLI/helper. Only owned loopback services and synthetic private state
are used; no public networking or personal services. Its 120-second alarm is
teardown-only, not a correctness/latency assertion; it did not fire. No sleeps
establish readiness. Reproduce from the repo root (copy retained `run.py` into
fresh OUT; it derives OUT from its own path):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-timeout.XXXXXX)
mkdir "$OUT"/{home,config,cache,data,runtime}
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
python3 "$OUT/run.py"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
file "$OUT/nanosync" "$OUT/job-fixture" "$BUN"
# For each executable: readelf -l EXE; ldd EXE
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock
git diff --exit-code fe20891 -- packages/cli/src/main.ts packages/cli/src/jobs.ts
git diff --exit-code HEAD -- blood-client/cli blood-client/interop/job-fixture.c blood-client/flake.nix blood-client/flake.lock bun.lock
git diff --cached --exit-code
git diff --check
```

Host/target **Linux x86-64**, native `nanosync_cli.main`, no cross-target flags or
`NANOSYNC_TESTS`; Blood **0.0.23**, compiler **304e45c1**, store **ce5d0f30**;
Bun **1.4.2**. The unchanged locked flake supplies Clang and native libraries.
Fresh CLI/helper are dynamic ELF x86-64 PIE, GNU/Linux 3.10.0 (CLI stripped,
helper unstripped); Bun is dynamic ELF EXEC, GNU/Linux 3.2.0. Interpreter for all:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.log` retains full file/readelf/ldd output, no missing libraries. `sha256.log`
records CLI **4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa**,
helper **1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818**,
and Bun **ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f**.

One earlier run produced both timeout summaries and the final ordinary success
line, but its **collector failed** on `/proc/<dead-helper>/fd` permission denial.
That attempt is retained under `attempt-1/`, **not counted as a lifecycle pass**;
its recorded PIDs and fixture scratch were subsequently verified absent. Removed
fd inspection from the external collector and reran, without changing CLI probe
behavior or widening privileges. The successful run above is the lifecycle gate.

After that live run, the fixture gained a `finally` that sends graceful SIGTERM
and awaits the runner on probe failure, tightened stdout to exact string equality,
and wrapped the usage line. These small final changes are typechecked and the
retained real results rechecked, not claimed as another live run. Codehygiene's
final exit 2 and long-line/nesting warnings are retained, not a clean hygiene pass;
no broad fixture refactor. Installed 0.5.0 advertises 0.8.0; no update/install.

### Cleanup and bounded disposition

`lifecycle-check.json` verifies all 12 event-observed owned PIDs and all recorded
probe PIDs absent, no remaining subreaper children, and no LISTEN on the observed
primary fixture port **38167**. This is event-driven ownership observation, **not
an exhaustive task trace**. All tracked server subprocesses were awaited; the
ordinary fixture's additional transient servers were not port-instrumented.
Before/after `/tmp/ns-cli-server-*` lists are both empty. No proxy was introduced.
Fixture scratch, helper descendants, detached launcher and server are gone.
`cleanup.json` records deletion of all 14 generated node_modules trees (none
existed initially), private store, binaries and private HOME/XDG. Only inactive
logs, summaries and the collector remain in OUT for **t41 verification**.

Not rerun: held probes, full unit/native/workspace/PTY/release/install matrices.
No runtime/C/default changes or other milestones. The scheduler readiness limit
and observed start/readiness stderr-order difference remain explicit.

## CLI state handoff at `4621f69` — independent t41 verification pending

**PASS for this first-party, synthetic CLI state handoff only.** This is the
implementing agent's evidence, not t41's independent verification or closure of
any checklist gate. No portable installed release, general migration/rollback,
server/daemon/mobile upgrade or representative synchronization claim.

Started clean on `parity-cli` at `4621f694386a6e630514aa36a0427082a0c980a8`.
`git ls-remote origin refs/heads/blood-rewrite` returned that same revision;
`git fetch origin blood-rewrite && git merge --ff-only origin/blood-rewrite`
reported **Already up to date**. There is no remote `parity-cli` branch. Read the
CLI checklist, preceding paired/timeout and latest installer/packaging evidence,
fixture/helper, and unchanged baseline job/storage callers. Git comparison with
`fe20891` confirms `packages/cli/src/{main,jobs,connections,security,vault-client}.ts`
are byte-identical. No baseline code or production format was changed.

### Reuse and assertions

Added mutually exclusive **`--state-handoff`** to `interop/cli-server.ts`. Reuses
its invocation/collection, disposable loopback server, enrollment and production
binding helpers, copied-prefix Blood CLI and unchanged native O_EXCL result
helper. A separate opt-in branch avoids the ordinary fixture's direct synthetic
recovery/credential reads, held-proxy credential rewriting, server-migration,
desktop and unrelated manual/cron/file probes. The ordinary fixture body is only
wrapped in a function; its existing assertions/probe bodies are unchanged.

One synthetic enrollment is approved, then `createConnection` writes ordinary
`connections/<id>.json` and root `.nanosync`. The helper creates no journal.
No evidence collector reads, copies or hashes credential/token/key/journal files;
normal first-party CLI/enrollment authentication necessarily uses its own freshly
created synthetic credentials. Recovery delivery is created by the ordinary
vault command but never opened by this branch; all synthetic state is destroyed.

Exactly one ordinary **legacy** `job approve --yes` writes exact config bytes to
`job-approvals/<connectionId>.yaml`. The config advertises `dev.forward` and
`dev.rollback`, each argv `[fixture-job, <name>-result]`, plus untriggered
`other.wrong`. There is no second approval, config rewrite, binding repair,
re-enrollment, fallback or executable replacement during either runner:

1. Ordinary Blood `job trigger forward --group dev`, then copied native CLI
   `job run --group dev`, both with explicit same `--client-dir`/`--path`.
2. Wait for observable `Job forward exited with code 0`, assert result bytes
   **`forward:manual:`** (manual event, empty path), then SIGTERM; await exit and
   both stream EOFs before starting the legacy step.
3. Unchanged Bun CLI triggers/runs `rollback` on that same client/root, approval
   and binding. Observe exit diagnostic, assert **`rollback:manual:`**, then
   SIGTERM and await exit/EOF. `forward-result` remains intact; `wrong` is absent.

For **both** runners exit is **0**, stdout is exactly
`{"ok":true,"code":"OK","data":{"stopped":true}}\n`. Stderr is exactly two lines:
`Started job <name> (manual)\nJob <name> exited with code 0\n`. No extra starts,
failures, release warnings or replay diagnostics are accepted. The helper's
O_EXCL output and exact stderr distinguish duplicate executions of these names;
this is not a long-duration exactly-once/durable queue claim. No sleeps, retries,
wall-clock acceptance tests or injected timers. Waiting uses actual completion
promises, then process exit/EOF.

Release is **source-correlated**, not a captured wire trace: Blood's normal
`jobs_run.blood` cleanup awaits release and diagnoses failure before returning;
baseline `jobs.ts` does likewise. Exact clean diagnostics/stopped envelopes and
the subsequent normal legacy claim/run passed. No proxy, secret inspection or
server instrumentation was added to claim direct wire-level observation.

Allowlisted snapshots before, between and after runs compare exact nonsecret
bytes, inode/device/uid and mode of approval, binding, marker, config and source.
All are owned single-link regular files, **0600**; client/root/connections/approval
directories are owned **0700**. Binding JSON exactly equals the created binding;
marker is exactly `{version:1,connectionId}`; approval equals source YAML exactly.
The benign source remains `owned handoff source\n`. These assertions do not claim
credential or journal byte preservation: those files were intentionally not read.

### Observed evidence and build ABI

Private retained OUT: **`/tmp/ns-cli-state-handoff.ToGq8z`** (0700).
`fixture.stdout` contains only allowlisted nonsecret bytes/identities and results;
`fixture.stderr` contains synthetic enrollment diagnostics, no passwords/tokens.
Final binding **`5ec801e7-be27-4705-9b40-55278ed6f262`**, root
`/tmp/ns-cli-server-ckotFE/handoff-root`, Blood runner **1419125**, legacy runner
**1419152**, server **1419107** on **127.0.0.1:43905**. Approval/binding/marker
inodes **49/43/44**, device **60**, uid **1000** remained equal at all checkpoints.

Fresh pinned offline install/build/helper build and strict TypeScript check all
exit **0**. Final fixture exits **0**. One initial successful development execution
is preserved in `initial/`; final verification ran after adding output/server
metadata, directory assertions and isolating the ordinary body. This was not a
retry-until-pass series. Ordinary/held/timeout probes were not run in either call.
Codehygiene JSON invocation exits 0 but reports layout warnings in the new setup
and preexisting fixture findings; **not** a warning-free hygiene claim. Installed
0.5.0 advertises 0.8.0; no tool update or broad fixture refactor.

Native **Linux x86-64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**,
Bun **1.4.2**, locked Nix shell, no cross-target/CPU override. CLI/helper are
dynamic ELF PIEs, Linux ABI note **3.10.0**, CLI stripped/helper unstripped;
Bun dynamic ELF EXEC, ABI note **3.2.0**. All use interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.log` records full file/readelf/ldd, no missing libraries. This retained Nix
closure is required; copying the executable did not make it portable.

SHA-256 (`sha256.log`):
- CLI: `99643098a8221dea9e3eea25db6b9a081f71e305fe81b3ad789e0f4664c00d91`
- Helper: `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`
- Bun: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`

### Exact reproduction and cleanup

From checkout root; tools already cached. Build network is namespaced off. Runtime
gets a fresh network namespace (only owned loopback), read-only host root, private
`/tmp`, explicit disposable HOME/all XDG and cleared environment. Blood runner
PATH contains only copied CLI/helper; legacy uses the explicit pinned Bun/source
oracle, **not a Blood fallback**. No public runtime networking or host services.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
umask 077
OUT=$(mktemp -d /tmp/ns-cli-state-handoff.XXXXXX)
mkdir "$OUT"/{home,config,cache,data,state,runtime}
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  set -e
  OUT=$1
  BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
  nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts > "$OUT/install.log" 2>&1
  cd blood-client
  nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
  nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture" > "$OUT/helper.log" 2>&1
' bash "$OUT"
nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --ro-bind / / --bind "$OUT" "$OUT" --tmpfs /tmp \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev -- /usr/bin/env -i \
  HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" \
  XDG_DATA_HOME="$OUT/data" XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  PATH=/absent TERM=dumb TZ=UTC "$BUN" blood-client/interop/cli-server.ts \
  "$OUT/nanosync" "$OUT/job-fixture" --state-handoff \
  > "$OUT/fixture.stdout" 2> "$OUT/fixture.stderr"
printf '%s\n' "$?" > "$OUT/fixture.exit"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
# Each executable: file EXE; readelf -l EXE; ldd EXE
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock
git diff --exit-code fe20891 -- packages/cli/src/{main,jobs,connections,security,vault-client}.ts
git diff --exit-code HEAD -- blood-client/cli blood-client/http-curl blood-client/interop/job-fixture.c blood-client/flake.nix blood-client/flake.lock bun.lock build
git diff --cached --exit-code
git diff --check
```

Fixture `finally` awaits all tracked processes and deletes its entire scratch
with an absence assertion, including unread recovery and normal synthetic auth
state. `cleanup.json` separately confirms recorded server/runner PIDs absent and
scratch absent after namespace exit; namespace destruction removes its loopback
listener/private tmp. No holding descendants/launcher were started by this mode.
Private build store and HOME/XDG are removed after checks. The cleanup check
uses only the nonsecret summary and process existence, never saved auth state:

```sh
python3 - "$OUT" <<'PY'
import json, pathlib, shutil, sys
out = pathlib.Path(sys.argv[1])
result = json.loads((out / 'fixture.stdout').read_text())
pids = [result['server']['pid']] + [r['runner'] for r in result['results']]
assert all(not pathlib.Path(f'/proc/{pid}').exists() for pid in pids)
assert not pathlib.Path(result['binding']['root']).parent.exists()
for name in ['store', 'home', 'config', 'cache', 'data', 'state', 'runtime']:
    shutil.rmtree(out / name)
    assert not (out / name).exists()
PY
```

Inactive ELFs and logs remain in OUT for t41; project-local ignored offline
dependency trees remain for verification. The final check also compared the old
try-body and new `ordinaryFixture` body byte-for-byte: equal. `git diff --check`
and the unstaged baseline/protected comparisons pass; index remains empty. No personal state was accessed, migrated or copied into evidence.

Only fixture and CLI job/install evidence changed. No C, runtime/default,
dependency/lock/installer change, host service, agents, goals, staging, commit or
push. Not checked: ordinary fixture regression, full unit/native/workspace/PTY
matrix, other platforms, installed releases, crash/interruption recovery,
long-running queues, sync/journal compatibility or any broader upgrade gate.

## Paired unmatched/unchanged file scans at `0a32b04` — t41

### Baseline and bounded guarantee

Started clean at `0a32b04dfb1ddb25b4adf91b56c7831cb3645607`.
`git fetch origin && git merge --ff-only origin/blood-rewrite` succeeded,
`Already up to date.`; HEAD and fetched origin both matched that revision.
Only `interop/cli-server.ts` and this evidence changed. No other agents, staging,
commit, push or goals; **t41/parent independently verifies**. No gate is closed.

This extends the existing ordinary paired scenario, not a new opt-in or held
probe. The previous [paired evidence](#paired-production-file-triggers-at-cf1ae73--t41)
and [262edaa ledger](#admission-heartbeat-plan-at-262edaa--t41-no-runtime-change)
explicitly did not establish live unmatched/unchanged negatives. Historical
limitations there remain correct for those runs; this finite slice supplies new
current evidence, not sustained/exhaustive watcher certification.

Both real runners use `dev`, pattern `^owned-(source|created)\.txt$`, separate
private clients/roots, and the existing synthetic executable. The owned unmatched
regular file `unmatched.txt` exists before startup's initial snapshot. After the
manual `ready` completion, the fixture changes it **once**, from
`unmatched before\n` to `unmatched after: one size-changing update\n`, before
writing the matching source update. Different sizes avoid reliance on mtime
resolution. Existing update → create → delete completion gates remain:

1. `owned-source.txt` changes from `before\n` to
   `after: owned matching file changed\n`; await `watch-update` successful exit.
2. Only then create `owned-created.txt`; await `watch-create` successful exit.
3. Only then delete that file; await `watch-delete` successful exit, then stop.

**Why this is not absence before a scan:** both implementations finish a whole
snapshot before admitting its file changes (`cli/jobs_run.blood:21-48,372-385`;
`packages/cli/src/jobs.ts:81-105,191-198`). The update snapshot may race the
unmatched write's individual stat, so update completion alone is deliberately
not the negative proof. But any snapshot seeing the subsequently created file
must be later than the finished update snapshot: create did not exist until
its job completed. It therefore necessarily stats the already-mutated unmatched
file and unchanged source. Deletion is issued only after create completion;
its sentinel requires another later full snapshot, necessarily including the
same stable unmatched/source states. The create/delete snapshots are confirmed
successive observable gates (intervening unobserved scans are allowed), not an
assumption about directory enumeration order, worker latency or an exact scan
count. File-diff iteration order is irrelevant. There are no fixture sleeps or
wall-clock/timeout latency assertions.

After diagnostic EOF and runner reaping, the **entire diagnostic multiset** must
be exactly eight lines per implementation: one start and one code-0 exit each
for `ready`/manual and `watch-update`/update, `watch-create`/create,
`watch-delete`/delete. Sorting permits unrelated reap/start ordering, not extra
lines: another start, failed repeat, wrong-group job, timeout or warning fails.
Three exact result strings/relative paths are asserted at each gate and reread
at stop:

```text
watch-update:update:owned-source.txt
watch-create:create:owned-created.txt
watch-delete:delete:owned-created.txt
```

The ready result is exactly `ready:manual:`. Final source/unmatched bytes are
exact, the created file and `wrong` output absent. There is exactly one update
start total, hence zero additional starts for the unmatched mutation and zero
repeat starts for the unchanged matching source through the two later gates.
This does not rely on helper output as a negative counter: full diagnostics
catch false-positive runs even if outputs could hide them. The current unchanged
helper also uses `O_EXCL`, so a repeated output attempt cannot overwrite success;
its nonzero exit would fail the exact diagnostic check. No helper/C changes were
needed. Existing manual, cron, group exclusion, changed-approval refusal and all
held/timeout/handoff opt-ins are preserved; only ordinary mode was executed.

### Observations, ABI and exact commands

Private OUT **`/tmp/ns-cli-file-negatives.2LQXbk`**, mode 0700. A fresh private-store
pinned offline build, helper build, **one ordinary fixture execution**, strict TS
check and whitespace/protected-source/index checks passed (exit 0). Blood runner
**1429595**, Bun runner **1429658**: each reported the three results above,
**8 diagnostic lines**, unmatched update starts **0**, unchanged repeat starts
**0**, other group absent, exit **0**, and exactly stopped-true OK JSON.
`fixture.stdout` preserves both summaries and ordinary fixture success; existing
nondisclosure assertions passed. `fixture.stderr` has only synthetic enrollment
diagnostics with verification codes redacted in memory before persistence.

One post-run collector assertion initially rejected `socket(AF_INET6, SOCK_DGRAM,
IPPROTO_IP)` feature probes. Fixture itself had already exited 0; the collector
was corrected to check actual bind/connect endpoints, then `--analyze` rechecked
that same trace without rerunning the fixture. No IPv6 endpoint or non-loopback
INET endpoint was bound/connected. All actual INET endpoints were IPv4
**127.0.0.1**: job server **42681** and later existing ordinary server checks
**44457, 43605, 36673**, inside the disposable namespace. External example domains
are validation/header values, not network destinations.

Native Linux **x86-64**, pinned Blood **0.0.23 #304e45c1**, store vintage
**#ce5d0f30**, Bun **1.4.2**; locked Nix shell, no target/CPU override.
CLI/helper: dynamic ELF PIE, GNU/Linux ABI note **3.10.0**, CLI stripped/helper
unstripped. Bun: dynamic ELF EXEC, ABI note **3.2.0**, unstripped. Interpreter
for all: `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.log` records file/readelf/ldd with no missing libraries; not portable release
or generic-x64 certification. SHA-256 (`sha256.log`):

- CLI: `79a38b4945f2814fb54a2e068ff76435eb4b6778eab2d9d0266c395c3bea8b17`
- Helper: `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`
- Bun: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`

Commands from checkout root (fresh OUT on repeat; retained `run.py` derives OUT
from its own location and `runtime-command.json` records expanded runtime argv):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
umask 077
OUT=$(mktemp -d /tmp/ns-cli-file-negatives.XXXXXX)
mkdir "$OUT"/{home,config,cache,data,state,runtime}
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  set -e
  OUT=$1
  BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
  nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts > "$OUT/install.log" 2>&1
  cd blood-client
  nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
  nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture" > "$OUT/helper.log" 2>&1
' bash "$OUT"
# Copy retained run.py into fresh OUT before a repeat:
python3 "$OUT/run.py"
# Same original trace was reanalyzed after fixing the endpoint collector:
python3 "$OUT/run.py" --analyze
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
# For CLI, helper and pinned Bun: file EXE; readelf -l EXE; ldd EXE
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock
git diff --exit-code HEAD -- blood-client/cli blood-client/http-curl blood-client/interop/job-fixture.c blood-client/flake.nix blood-client/flake.lock bun.lock build packages
git diff --cached --exit-code
git diff --check
```

Runtime under payload-free `strace -ff` uses `nix develop --offline` →
`bwrap --unshare-net --ro-bind / / --bind OUT OUT --tmpfs /tmp --bind OUT OUT
--proc /proc --dev /dev` → `env -i` with private HOME/all XDG, PATH `/absent`,
TERM dumb, TZ UTC → pinned Bun `blood-client/interop/cli-server.ts OUT/nanosync
OUT/job-fixture` **without a fourth option**. Native jobs receive the existing
fixture-bin-only PATH. Build network is namespaced off too. No real credentials,
personal state, host services, runtime/defaults, dependencies or locks changed.
The ordinary fixture's existing guarded deletion uses only its synthetic vault.

Codehygiene JSON exits 0 but reports existing completion-wait/stop duplicate
shapes at lines 435/455 and older fixture findings; no warning-free claim or
unrelated abstraction/refactor. No new-line hygiene findings. Installed 0.5.0
advertises 0.8.0; nothing updated.

### Cleanup and limits

`lifecycle.json` asserts all **334** trace-observed tasks absent from `/proc`
after exit, and all bound/connected INET endpoints IPv4 loopback. Fixture finally
awaited tracked children and removed its complete private scratch
`/tmp/ns-cli-server-MV8XNe` with an absence assertion; namespace destruction
removed private tmp and loopback listeners. No held descendant/probe ran.
`cleanup.json` records removal of this OUT's private Blood store and HOME/XDG
directories plus temporary pointer. Existing project-local ignored dependency
trees remain available for parent verification. Inactive ELFs, sanitized logs,
payload-free traces and collector remain in OUT for t41; remove only that exact
owned OUT after review (`rm -rf -- /tmp/ns-cli-file-negatives.2LQXbk`).

Not run: held/timeout/state-handoff opt-ins, full Blood/native/workspace/CLI/PTY
matrices, installed-release or other-platform checks. No sustained watcher,
intermediate-transition delivery, blocked-I/O/backlog/concurrency or other
milestone closure; existing stuck-I/O join/stop limits remain. Parent verifies.

## Ordinary approved lease replacement at `e2a91d2` — t41, parent verifies

**PASS for this one synthetic CLI lease replacement only; independent parent
verification pending.** Clean `parity-cli` HEAD and freshly fetched
`origin/blood-rewrite` were `e2a91d2f29448c8651647854e6c440133beeabe6`;
`git merge --ff-only origin/blood-rewrite` reported Already up to date. There is
no `origin/parity-cli`. Read the backlog, state-handoff and held-admission/periodic
evidence, ordinary paired fixture/helper, current `cli/jobs_run.blood`, unchanged
`packages/cli/src/jobs.ts`, and read-only coordinator references
`packages/server-core/src/jobs.ts` / `server-storage/jobs.blood`.
`docs/jobs.md` Ownership and delivery documents ordinary same-vault/group claim
replacement and cooperative detection on the old runner's next request. This is
not a server milestone or a change to that policy.

Only `interop/cli-server.ts` and this evidence changed. New mutually exclusive
**`--lease-replacement`** takes a separate bounded branch; ordinary fixture,
held/timeout/handoff branches and native helper remain intact. No production,
server, daemon, mobile, dependency, lock, default, installer, staging, commit,
push, agent or goal changes. Baseline CLI main/jobs/connections/security/
vault-client and legacy coordinator remain byte-identical to `fe20891`.

### Explicit barriers and observed behavior

One disposable Blood loopback server, one synthetic vault, two normally enrolled
and explicitly approved devices, two private client directories/roots bound by
ordinary `createConnection` to the **same vault**, and group **dev**. Each root
has exact locally approved YAML, with only absolute owned native-helper argv:
old Blood advertises `hold` (`--hold-pipe`) and `tail` (`tail-result`); unchanged
Bun advertises `distinct` (`distinct-result`). No actual jobs, public network,
user state, credential/lease spoofing or direct coordinator calls. Normal
first-party code reads its own disposable auth state; the collector does not
read credential, token, key or recovery files. Recovery output is never opened.

Each enrollment uses its own IPv4 loopback forwarding listener from the start;
no registration/auth rewriting. Listeners forward original method, headers and
body to the actual server. They retain only role/action/status and poll **names**,
not request bodies, leases, tokens or auth headers. No response/status is
fabricated in the successful run.

1. Ordinary Blood triggers queue `hold`, then `tail`. Old runner claims, sends
   heartbeat 1, destructively polls **[hold, tail]**, and heartbeat 2 admits hold.
   Helper creates a private FIFO and emits `fixture-pipe-ready`; it cannot finish
   successfully without `x`, which this test **never writes**.
2. Old heartbeat **3**, admission of the already-consumed **tail** candidate,
   enters its forwarding handler but is not transmitted until the replacement
   claim returns real **200**. Wait for **both** request-entered and exact
   start/fixture-ready diagnostics; inspect `/proc` to verify exactly one live
   direct child, correct parent and its own process group, and live old CLI.
   Only then launch the unchanged `fe20891` Bun runner normally.
3. Replacement claim returns **200** while the old CLI and previously ready
   helper are still live (checked again at that status barrier). Release the
   waiting old request unchanged. The actual server returns **409 CONFLICT**
   to old heartbeat 3, then **409 CONFLICT** to its normal best-effort release.
   No expiry clock, sleep, timeout injection, forced network failure or forged
   lease is used. This is a request-transmission ordering barrier, not the older
   successful-heartbeat-response hold or an instantaneous-fencing claim.
4. Old runner **1485512** exits **5**, stdout empty, stderr exactly four lines
   (first two allowed either writer order):
   `Started job hold (manual)`, `fixture-pipe-ready`,
   `Runner release failed (lease will expire)`, and
   `{"ok":false,"code":"CONFLICT","message":"server 409: CONFLICT","exitCode":5}`.
   Both streams reach EOF; helper **1485515** is absent from `/proc` (killed and
   reaped). `tail-result` is absent. Its complete request ledger has no later
   poll, admission, reclaim, retry or replay:
   **trigger 200 → trigger 200 → claim 200 → heartbeat 200 → poll 200 →
   heartbeat 200 → heartbeat 409 → release 409**.
5. **After** old exit/EOF and observed release 409, ordinary Bun trigger queues
   `distinct`. Replacement **1485517**, without another claim, sends successful
   heartbeat/poll/admission heartbeat **200** and completes the distinct helper:
   exact bytes **`distinct:manual:`**, exact start/exit-0 diagnostic pair. Then
   SIGTERM; exit **0**, exact stopped JSON, both streams EOF and final real
   **release 200**. Old tail remains absent. Server **1485485** on
   **127.0.0.1:37789** shuts down normally.

`fixture.stdout` retains the entire ordered sanitized status ledger and four
barriers. Replacement's initial empty poll may interleave with old unwind; it is
not used to prove lease survival. Its successful requests **after** old release,
with exactly one replacement claim in the ledger, show that old cleanup did not
remove the replacement lease in this run. The server's validation-before-delete
and clients' reuse of their owned claim token are **source-correlated**, not
raw-token artifact inspection. Observed live code is **CONFLICT**, not the
scripted tests' `STALE_LEASE` spelling. Admission attribution of heartbeat 3 is
source-correlated with `jobs_run.blood`'s serial batch/admission order; HTTP paths,
statuses, poll names and process state are directly observed.

### Fresh checks, pinned build and exact ABI

Retained private OUT **`/tmp/ns-cli-lease-t41.3dJfxy`** (0700).
Fresh offline frozen install, pinned native CLI build, strict unchanged C helper
build, final strict TypeScript and fixture execution exit **0**. One development
execution first failed only an overly narrow expected error envelope: actual
correctly included `exitCode: 5`. Fixed that fixture expectation, added live-child
recheck at claim 200, then one final successful execution. Sanitized failed
stdout/stderr/exit remain in `initial/`; no retry-until-pass timing loop. After
success only layout and a named intermediate for the same claim-count assertion
changed; final TS/hygiene were rerun, not the live job. No broad suite or old
opt-in was rerun.

Codehygiene JSON exits 0 but reports fixture layout warnings (including existing
ordinary-body warnings); **not** a warning-free hygiene claim. Kept explicit
barriers/assertions instead of generalizing this one diagnostic. Installed 0.5.0
advertises 0.8.0; no tool/dependency update performed.

Linux **x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**,
Clang **21.1.8**, Bun **1.4.2**, locked offline project shell, no target/CPU override.
CLI/helper are dynamic ELF PIE, GNU/Linux ABI note **3.10.0**, CLI stripped/helper
unstripped. Bun is dynamic ELF EXEC, ABI note **3.2.0**. Interpreter for all:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.log` has file/readelf headers/program headers/notes/ldd with no missing
libraries. Nix-backed host previews, **not** portable release/generic-x64 ABI
certification. SHA-256 (`sha256.log` also records final fixture/helper source and locks):

- CLI `2522c14627ae6b33f8745c33c10eb807b7a1db31d5bfde4160e045c7167561ff`
- Helper `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`
- Bun `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`

Build from checkout root, existing cached tools:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
umask 077
OUT=$(mktemp -d /tmp/ns-cli-lease-t41.XXXXXX)
mkdir "$OUT"/{home,config,cache,data,state,runtime}
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  set -e
  OUT=$1
  BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
  nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts > "$OUT/install.log" 2>&1
  cd blood-client
  nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
  nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture" > "$OUT/helper.log" 2>&1
' bash "$OUT"
```

`runtime-command.json` contains the exact executed argv, including absolute tool
and private paths. Runtime was a Python `subprocess.run(cmd, stdout=PIPE,
stderr=PIPE)` collector; it saves stdout and exit status, and removes lines
starting `Verification code:` **in memory** before persisting stderr. Development
stderr was sanitized likewise. No password, token, lease, key or raw enrollment
verification value is retained. The executed command, with OUT substitution, is:

```sh
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --ro-bind / / --bind "$OUT" "$OUT" --tmpfs /tmp \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev -- /usr/bin/env -i \
  HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" \
  XDG_DATA_HOME="$OUT/data" XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  PATH=/absent TERM=dumb TZ=UTC "$BUN" blood-client/interop/cli-server.ts \
  "$OUT/nanosync" "$OUT/job-fixture" --lease-replacement
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
```

The 120-second external safety guard did not fire; it is not an acceptance clock.
Real Curl still has its unchanged 5000ms timeout: a delayed barrier can fail the
probe, not establish a bounded-drain/deadline property. Build networking was
namespaced off; runtime had fresh isolated loopback, read-only host root,
private `/tmp`, cleared environment and disposable HOME/all XDG. PATH contains
only copied CLI/helper for jobs; the explicit pinned Bun is an oracle, not Blood
fallback. No public network or human application state access.

### Teardown and limits

Both runner streams and server shutdown are awaited. Inner finally stops tracked
runners and both forwarding listeners; existing outer finally reaps all tracked
CLI/server processes and deletes the whole synthetic scratch with an absence
assertion. `cleanup.json` independently confirms all four recorded PIDs absent
and `/tmp/ns-cli-server-SaqHNt` absent after namespace exit; namespace teardown
removes its private FIFO/auth/approval/binding/recovery state and listeners.
Private build store and HOME/XDG directories were removed; inactive ELFs and
sanitized logs remain only in the exact OUT for parent verification. No native
helper/source, server code, or ordinary/default probe changes.

Not checked: reverse direction, full ordinary/held/timeout/handoff/native/unit/
workspace/PTY/release/platform matrix, expiry, restart/crash durability, arbitrary
process detachment, long queues or any broader parity/server milestone. This
proves one ordinary approved claim replacing a live ready runner and subsequent
cooperative stale admission/cleanup, not durable leases or instantaneous fencing.
**t41 reports this bounded result; parent independently verifies.**

## Reverse ordinary approved lease replacement at `bed2c85` — t41 independently verifies

**PASS for the two bounded synthetic runs below; independent t41 verification
pending.** Starting clean HEAD and local `origin/blood-rewrite` both resolved to
`bed2c8530804ac88cf764a06ab511d35b5c36621`;
`git merge --ff-only origin/blood-rewrite` reported Already up to date. No fetch
or network outside the isolated fixture was used. Read the previous opt-in
fixture/evidence and actual legacy `packages/cli/src/jobs.ts`; Git confirms
main/jobs/connections/security/vault-client/client/output byte-identical to
`fe20891`. Only `interop/cli-server.ts` and this evidence change.

The same `--lease-replacement` runner, forwarding listeners, approval/enrollment,
transmit barrier, assertions and teardown are reused, not copied. New optional
**`--direction=bun-to-blood`** makes legacy Bun the old runner and Blood the new
owner, including their respective ordinary approval/trigger commands. Explicit
**`--direction=blood-to-bun`** or omission preserves the previous direction.
Unknown direction, direction attached to another probe and surplus arguments
are rejected before scratch creation (three negative checks, exit 1 with empty
stdout and assertion failure). No fallback or optional-case skipping.

### Direct observations and the legacy diagnostic mismatch

Both runs use the existing disposable Blood server, one synthetic vault and group
`dev`, two normally enrolled/approved devices with distinct private roots, exact
local approvals and the unchanged native helper. All addresses are IPv4
loopback. No direct coordinator access, auth/lease rewriting, recovery reading,
expiry tests, injected failures, new sleeps or elapsed-time acceptance checks.
The existing third-old-heartbeat **transmission** barrier is the only control:
wait for request entry plus ready helper/start diagnostics, then allow the new
ordinary claim to return 200 while old CLI and helper are still live.

| Observation | Reverse: Bun → Blood | Original default: Blood → Bun |
| --- | --- | --- |
| Old CLI / ready owned helper PID | 1486986 / 1487000 | 1487071 / 1487074 |
| New owner PID | 1487001 | 1487076 |
| Server PID / loopback port | 1486932 / 35763 | 1487036 / 36559 |
| Old exit / stdout | 5 / empty | 5 / empty |
| Old helper after unwind | absent from `/proc`, killed/reaped | absent from `/proc`, killed/reaped |
| New owner distinct manual / stop | `distinct:manual:` / exit 0 | `distinct:manual:` / exit 0 |
| Final new-owner release | real 200 | real 200 |

In **each** run the complete old ledger is exactly:
`trigger 200 → trigger 200 → claim 200 → heartbeat 200 → poll 200 [hold,tail] →
heartbeat 200 → heartbeat 409 → release 409`.
No new old-runner poll, admission, retry, claim or replay follows the conflict.
The already-polled pending `tail` never starts (no start diagnostic or result).
The ready helper is live with the old CLI as direct parent and its own process
group before replacement, and is rechecked live at claim 200. Its FIFO is never
released with `x`; successful completion is impossible in this test.

Legacy Bun stderr is exactly five lines, permitting only the first two writers
to swap order:

```text
Started job hold (manual)
fixture-pipe-ready
Job hold exited with code null
Runner release failed (lease will expire): RemoteError: server 409: CONFLICT
{"ok":false,"code":"CONFLICT","message":"server 409: CONFLICT","exitCode":5}
```

This is **not** Blood's exact four-line stderr: Blood omits the killed-child
close report and uses `Runner release failed (lease will expire)` without the
error suffix. Legacy `jobs.ts` reports the child's `close` code (null for its
SIGKILL), waits for children, then formats `String(error)` on failed release;
`client.ts` creates a `RemoteError`. The fixture asserts both known safe exact
forms rather than normalizing them or expecting Blood diagnostics from Bun.
No product change is made for this mismatch.

Only **after** old exit, both EOFs, release 409 and helper absence, the new owner
triggers `distinct`, polls it, admits it with heartbeat 200 and completes it.
Both exact start/exit-0 diagnostics and exact result bytes are asserted. SIGTERM
then yields exit 0, exact stopped JSON and release 200; exactly one replacement
claim exists. Old `tail-result` stays absent. Initial replacement empty polls
may interleave with old unwind; these are not the survival proof. The requests
succeeding after old release, with no new claim, are the bounded survival check.
All four existing explicit barriers passed in both runs.

### Fresh pinned offline build, commands and artifacts

Private retained OUT: **`/tmp/ns-cli-lease-reverse.8f8MPA`** (0700). Fresh offline
frozen install, fresh private Blood store/build, strict helper build, both live
runs (reverse first, default forward once), strict TS and hygiene command all
exited **0**, first attempt. No retry loop or product edits. The final tested
fixture SHA-256 is
`7f246adeffa307914d59ef9ecaff1b2ab823896cc8db950575a04d0fdbbf5f9f`.
`reverse-command.json` / `forward-command.json` record exact executed argv;
`{reverse,forward}.{stdout,stderr,exit}` retain sanitized observations.
`invalid-options.json` records all three rejected option cases.

Commands from checkout root (OUT shown at its retained path; originally made
with `mktemp -d /tmp/ns-cli-lease-reverse.XXXXXX`):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
umask 077
OUT=/tmp/ns-cli-lease-reverse.8f8MPA
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir "$OUT"/{home,config,cache,data,state,runtime}
bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  set -e
  OUT=$1
  BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
  nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts > "$OUT/install.log" 2>&1
  cd blood-client
  nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
  nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture" > "$OUT/helper.log" 2>&1
' bash "$OUT"

# Reverse run; omit only the last --direction argument for the original/default run.
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --ro-bind / / --bind "$OUT" "$OUT" --tmpfs /tmp \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev -- /usr/bin/env -i \
  HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" \
  XDG_DATA_HOME="$OUT/data" XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  PATH=/absent TERM=dumb TZ=UTC "$BUN" blood-client/interop/cli-server.ts \
  "$OUT/nanosync" "$OUT/job-fixture" --lease-replacement --direction=bun-to-blood

# Checks below also ran inside bwrap --unshare-net --bind / / --proc /proc --dev /dev.
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
git diff --check
git diff --exit-code fe20891 -- packages/cli/src/{main,jobs,connections,security,vault-client,client,output}.ts
```

Runtime used a Python `subprocess.run` pipe collector, removing lines beginning
`Verification code:` **in memory before persisting stderr**, as in the original
check. Ledgers retain only role/action/status/poll names, static diagnostics and
synthetic marker result, never HTTP bodies, headers, leases, tokens, keys or raw
enrollment verification values. No recovery output is read. The outer 120s
safety guard never fired; it is not a latency assertion. The existing Curl 5000ms
limit remains a potential probe failure, not a timing guarantee. Fresh isolated
network namespace, read-only host root, private `/tmp`, cleared environment,
disposable HOME/XDG, runtime PATH only copied CLI/helper; pinned explicit Bun is
the oracle, not a fallback.

ABI check used `uname -sm`, `blood --version`, `clang --version`, `"$BUN"
--version`, and `file`, `readelf -h -l -n`, `ldd` on both fresh artifacts and Bun,
inside the offline Nix shell/network namespace (`abi.log`). Linux **x86_64**,
Blood **0.0.23 #304e45c1**, store **#ce5d0f30**, Clang **21.1.8**, Bun **1.4.2**.
No CPU/target override. CLI/helper: dynamic ELF PIE, GNU/Linux ABI note **3.10.0**,
CLI stripped/helper unstripped. Bun: dynamic ELF EXEC, ABI note **3.2.0**.
All use interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
no missing libraries. Nix-host previews, **not** generic-x64/portable release ABI
certification. `sha256.log` also records fixture/helper source and unchanged pins:

- CLI `2522c14627ae6b33f8745c33c10eb807b7a1db31d5bfde4160e045c7167561ff`
- Helper `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`
- Bun `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`

Hygiene JSON exits 0 with layout warnings around existing setup/ordinary bodies;
not a warning-free claim. No unrelated cleanup. Installed hygiene 0.5.0 advertises
0.8.0; no update or dependency change performed.

### Cleanup and limits

The shared inner finally awaits both runners and EOFs and stops both forwarding
listeners; server normal shutdown is asserted. Outer finally reaps tracked
processes, removes complete synthetic scratch and asserts absence. Independent
post-namespace `{reverse,forward}-cleanup.json` records all eight recorded PIDs
absent and scratch `/tmp/ns-cli-server-bDkbF6` / `/tmp/ns-cli-server-WPOzGj` absent.
`artifact-cleanup.json` confirms private build store plus HOME/config/cache/data/
state/runtime removed with `shutil.rmtree` and absence assertions; recorded PIDs
and scratch were checked absent again. Only inactive binaries and sanitized
logs/records remain in OUT for independent t41 verification. No survivors or
synthetic auth/FIFO/approval/binding/recovery scratch remains.

No production Blood/C, helper source, server, daemon, auth, crypto, pin,
dependency, default, host/user state, staging, commit, push, agent or goal changes.
Not checked: full default fixture or other opt-ins, broad unit/workspace/platform
matrix, expiry, faults, durability or instantaneous fencing. This is one normal
approved cooperative replacement in each direction, not broader parity.
**Independent t41 verification remains pending.**

## Constant release-conflict diagnostic at `618246f` — t41 independently verifies

Started clean at **`618246f6d85225bd01c78df17df7014aa443f0f3`**, also the local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported
Already up to date. No fetch, remote access, agents, staging, commit, push or
persistent goals. Read the latest two live replacement reports, baseline,
legacy release report and `RemoteError` construction, actual `job_request`,
`Failure`/diagnostic/report formatting, runner defer/callers and scripted tests.
Only runner release formatting, one existing-runner test, one live expected line
and this evidence change. **Independent t41 verification pending; no parity or
release/platform checklist closure.**

### Exact safe boundary

Existing `job_request` maps a non-2xx response to
`Failure { code, message: "server ${response.status}: $code", exit_code: 5 }`.
The release defer now matches **all three exact values**: code `CONFLICT`, message
`server 409: CONFLICT`, exit 5. Only that normalized case selects this constant:

```text
Runner release failed (lease will expire): RemoteError: server 409: CONFLICT
```

No arbitrary remote code/message is interpolated or logged. Other `Failure`
values and `Malformed` retain the exact generic warning. This recognizes the
verified 409 conflict, not a new claim that every conflict means replacement.
There is no new request/status/body/header access, retry or error normalization.
The suffix is compatibility text, not a new Blood exception type.

The same defer remains after claim/lease parsing, and executes after backlog
cancellation and owned-child kill/reap. Diagnostic output is still best effort
(`?? ()`); neither output failure nor release failure replaces the primary error
or exit status. JSON diagnostics/errors remain stderr; human diagnostics/errors
remain stdout. Child-close diagnostics are intentionally unchanged: Bun still
reports `Job hold exited with code null`; Blood still does not.

One deterministic existing-runner test covers exact match, wrong code, extra
message bytes/newline with synthetic secret marker, wrong exit status, wrong
HTTP-status message, generic failure and malformed release. Every case checks
both output modes, exact warning/primary output and exit 2 after an accepted
fake child; the scripted trace requires kill then blocking reap then exactly one
release. BrokenPipe runs also retain the primary approval failure and consume
release once. Test-only scripted request fields add typed Failure/Malformed
injection; production I/O interfaces and `job_request` are unchanged. No sleeps,
elapsed-time assertions, real processes or sockets in this deterministic test.

### Exact gates and reproduction

Private retained OUT: **`/tmp/ns-cli-release-warning.lTGLI7`**, mode 0700.
Pinned offline project Nix shell; Blood **0.0.23**, compiler **304e45c1**, store
**ce5d0f30**. No dependency/pin/tool changes. Fresh private store/build and frozen
offline Bun install. Final results:

| Gate | Exact result | OUT log |
| --- | --- | --- |
| Runner tests, default engine | 36 passed, 0 failed/skipped/refused | `runner-test.log` |
| All CLI tests, default engine | 107 passed (105 executed, 2 cached), 0 failed/skipped/refused | `test.log` |
| Runner/backlog/timer tests, native | 50 passed, 0 failed/skipped/refused | `native.log` |
| CLI check | Exit 0 | `check.log` |
| CLI lint | Exit 0, 0 findings | `lint.log` |
| CLI build | Exit 0, used below | `build.log` |
| Strict native helper build | Exit 0 | `helper.log` |
| Strict TS check | Exit 0 | `tsc.log` |
| Hygiene JSON | Exit 0; existing layout warnings, not warning-free | `hygiene.json`, `hygiene.stderr` |
| Original Blood → Bun replacement | Exit 0, first attempt | `blood-to-bun.{stdout,stderr,exit}` |
| Reverse Bun → Blood replacement | Exit 0, first attempt | `bun-to-blood.{stdout,stderr,exit}` |
| Diff/index/oracle/source hashes | Passed | `scope.log` |

During test setup, a root-directory invocation lacked `package.blood`; correcting
the working directory exposed a non-exhaustive test catch. Passing unrelated
errors through with `_ => ?` fixed that; all final gates above ran afterwards.
No runtime retry or fixture assertion weakening. Blood is not supported by
codehygiene; Blood lint/manual small-diff review used. Installed hygiene 0.5.0
advertises 0.8.0; no update performed. Only the single changed TS expectation was
reviewed against its hygiene output; unrelated warnings were left alone.

Reproduce deterministic/build gates from checkout root with a fresh OUT:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
umask 077
OUT=$(mktemp -d /tmp/ns-cli-release-warning.XXXXXX)
cd blood-client
# Each command ran under bwrap --unshare-net --bind / / --proc /proc --dev /dev.
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture"
```

Install and strict TS/hygiene commands are identical to the preceding section.
`run-live.py` in retained OUT records the pipe collector, cleared environment,
namespace setup and both sequential invocations. `{blood-to-bun,bun-to-blood}-command.json`
record exact argv. The original run omits direction; reverse supplies
`--direction=bun-to-blood`. Both use explicit pinned Bun **1.4.2** at
`/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`, offline Nix,
read-only host root, fresh isolated network namespace/private `/tmp`, OUT-only
writable bind, disposable HOME/XDG and runtime PATH `/absent` (fixture copies its
own CLI/helper). Outer 120s safety guard never fired; not a latency assertion.
Collector removes enrollment `Verification code:` lines in memory before
persisting stderr; no headers/bodies, leases, tokens, keys or recovery values
are retained. No user service or credential was used.

### Live observations, ABI and cleanup

Both unchanged opt-in fixtures passed all four explicit barriers and exact old
ledger: trigger 200 → trigger 200 → claim 200 → heartbeat 200 → poll 200
`[hold,tail]` → heartbeat 200 → heartbeat 409 → release 409. No old replay,
retry, further claim or poll; tail never starts. Old CLI/helper are alive at
replacement claim 200. Old exit 5, empty stdout and EOFs precede distinct new-owner
work; old helper is killed/reaped. New owner completes `distinct:manual:`, stops
with exit 0/exact stopped JSON and release 200. Blood old stderr is now exactly
four lines including the constant suffix and unchanged primary CONFLICT JSON;
Bun old stderr stays five lines including its child-close report.

| Runtime | Blood → Bun | Bun → Blood |
| --- | --- | --- |
| Server PID / IPv4 loopback port | 1490355 / 35469 | 1490455 / 43077 |
| Old CLI / helper PID | 1490383 / 1490386 | 1490517 / 1490531 |
| New owner PID | 1490388 | 1490532 |
| Synthetic scratch | `/tmp/ns-cli-server-ptA6uo` | `/tmp/ns-cli-server-7NLvwt` |

`abi.log` records `uname -sm`, `blood --version`, Clang/Bun versions and
`file`, `readelf -h -l -n`, `ldd`, SHA-256 for fresh CLI/helper and pinned Bun.
Linux **x86_64**, Clang **21.1.8**, no CPU/target override. CLI/helper are dynamic
ELF PIEs, GNU/Linux ABI note **3.10.0**, CLI stripped/helper unstripped. Bun is
dynamic ELF EXEC, ABI note **3.2.0**, unstripped. All use interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
no missing libraries. Nix-host previews, **not** generic-x64/portable release ABI
certification. Artifact SHA-256:

- CLI `a73e63ef68df9494d940e10853ad4236dd5a2c256b9eea760440abf1cd31b59a`
- Helper `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`
- Bun `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`

Fixture finally joins/reaps tracked runners and EOF collectors, stops forwarding
listeners and normally shuts down server; outer finally removes all synthetic
state. Both `*-cleanup.json` independently assert recorded PIDs and scratch absent
after namespace exit. `artifact-cleanup.json` rechecks them and confirms removal
of private store and all HOME/XDG directories. No checkout `.blood` was created.
Only inactive binaries, sanitized logs, records and collector remain in OUT for
t41; parent may remove OUT after verification. Temporary OUT pointer removed.

No network/HTTP/wire/API, daemon/server/storage, job/admission/lease behavior,
child exit diagnostics, pins/defaults, other commands, native helper or oracle
changes. Legacy oracle files remain byte-identical to `fe20891`. No broader
workspace/default fixture/other opt-ins, installed/release/PTY or other-platform
matrix rerun. This closes only the verified warning discrepancy, not arbitrary
remote-error parity, lease expiry/durability/faults or instantaneous fencing.

## Same approved job, two live manual groups at `98011af` — t41 independently verifies

**PASS for one bounded paired observation; independent t41 verification pending.**
Started clean at `98011af4e3a8e0005963c6b545a591a4c9facf6a`.
`git fetch origin` succeeded. An initial `git merge --ff-only origin/main`
refused divergence without changing HEAD/worktree; the correct
`git merge --ff-only origin/blood-rewrite` reported Already up to date.
Fetched `origin/blood-rewrite` equals HEAD. No staging, commit, push, goals or
other agents. Only `interop/cli-server.ts` and this evidence change.

Read the backlog policy, ordinary live admission, configured timeout and both
lease-replacement/diagnostic evidence, current fixture/helper, ordinary Blood
admission/launch/stop paths and actual `fe20891:packages/cli/src/jobs.ts`.
Git confirms the Bun CLI main/jobs/connections/security/vault-client/client/output
files remain byte-identical to `fe20891`. That runner spawns a detached child on
each admitted trigger, tracks children by process object, not job name, and does
not await child completion before dispatching another trigger. Blood likewise
appends each admitted PID to `children`; backlog callback coalescing is **not**
a same-job running-child exclusion policy. No policy/runtime change was needed.

### Small extension and actual event barriers

Added opt-in **`--overlap-probe`** inside the existing paired Blood/Bun loop,
after its ordinary file checks. Reuses each implementation's private enrolled
client/root, binding, exact approval, CLI trigger path and executable, the one
existing server and unchanged `--hold-group` helper. No new server, proxy, second
runner implementation, helper, dependency or default CI case. Both selected
jobs are **the same `dev.overlap`**, with identical argv and no timeout/cron/file
trigger. The unselected `other.wrong` result stays absent.

For each implementation:

1. Approve exact config and successfully queue the first ordinary manual trigger;
   start the real CLI runner in JSON/noninteractive mode.
2. Wait for **both** one start diagnostic and one complete `fixture-ready` line.
   The unchanged helper forks, reads its descendant's actual pipe byte, then
   writes readiness; both pause indefinitely. Read only that runner task's
   `/proc/PID/task/PID/children`, then that leader's children. Assert exactly one
   live leader plus one live descendant, actual parents and leader-owned PGID.
   Record kernel start ticks for identity, not elapsed time.
3. Only after that readiness/ownership check, successfully queue a **separate**
   ordinary trigger for the same approved name. Wait for two start and two ready
   lines; assert exactly two direct leaders. Recheck the first group's complete
   identities/live states, then verify the second live group and four distinct
   PIDs. No completion/release is used to manufacture capacity.
4. With runner still live, send it SIGTERM. Assert exit 0, exact stopped JSON,
   exact implementation-specific diagnostic multiset and stdout/stderr EOF.
   Both leaders must already be absent. Known descendants must be absent or
   matching-identity zombies pending the external subreaper, never live.
5. The external Linux subreaper uses blocking `waitpid`, then asserts all four
   known descendants were reaped with raw status **9 / SIGKILL**, all recorded
   overlap PIDs absent, no remaining children and fixture scratch absent.

This is event/task readiness, not readiness inferred from `Started`, a delay,
socket acceptance, guessed process names or scanning unrelated processes.
Only the owned runner is signaled by the extension; the actual CLI owns group
kills. No sleeps, timing/performance assertion, lease expiry manipulation, held
networking, injected failure or host clock change. The namespace/outer timeout
is a teardown guard only and did not fire. Real coordinator scheduling and its
existing request timeout remain unchanged; a missing barrier fails/hangs until
the guard, never becomes a skipped/pass case. Opt-in avoids a default CI
assumption about Linux `/proc`, subreaping or real scheduling.

### Results and diagnostic distinction

Retained private OUT: **`/tmp/ns-cli-overlap.Vi0lNE`** (0700).
One fresh pinned offline build and one paired fixture invocation, first attempt.
PIDs below are **inside the disposable PID namespace**, not host identities:

| Implementation | Runner | First leader / descendant | Second leader / descendant |
| --- | ---: | ---: | ---: |
| ordinary Blood | 250 | 253 / 255 | 259 / 261 |
| unchanged Bun | 344 | 359 / 360 | 383 / 384 |

Both passed all three barriers (`first-group-ready`, `second-trigger-queued`,
`both-groups-live-before-SIGTERM`). Both exited **0** with exact stdout:

```json
{"ok":true,"code":"OK","data":{"stopped":true}}
```

Blood stderr: two each of `Started job overlap (manual)` and `fixture-ready`,
with **no** killed-child exit report during stop. Bun stderr: those four lines
plus **two** `Job overlap exited with code null` lines. Bun's first ready line
preceded its first start diagnostic; independent writers race. Raw order is
retained; assertions require the exact line multiset, not start-before-ready.
Blood's `stop_jobs` directly kills/reaps without `reap_jobs` diagnostics; Bun's
`close` handlers report null while shutdown awaits tracked promises. This is an
explicit **diagnostic difference**, not byte-for-byte stderr parity or a request
to alter either implementation.

`verification.json`/`fixture.stdout` retain both observations, four live member
identities each, stop result and EOF assertions. `cleanup.json`/`reaped.json`
record positive waitpid reaping of 255, 261, 360 and 384 (all 9), plus the existing
ordinary approval-change orphan 392 (9) and detached launcher 401 (0).
No known overlap leader, descendant or runner remained; subreaper child list
was empty before namespace exit. Existing paired file assertions and ordinary
manual/cron/approval-change/admin/enrollment/receipt/launcher/schema prerequisites
also completed through the fixture's final success line. Neither timeout nor
held HTTP nor lease replacement opt-ins were selected.

### Exact reproduction, build/ABI and scope checks

`run.py` is the retained external collector, not production code. It sets
`prctl(PR_SET_CHILD_SUBREAPER, 1)`, launches the exact argv/environment recorded
in `runtime-command.json`, removes `Verification code:` lines in memory before
persisting stderr, drains streams, blocks in waitpid to ECHILD and checks the
reported known owned identities. It never persists raw enrollment codes, HTTP
bodies/headers/leases, tokens, recovery output or process environments. No
personal state is accessed. Copy this retained collector to a fresh private OUT
for a repeat (it derives OUT from its own file path; repository path is explicit).

Commands from checkout root; OUT was created with
`umask 077; OUT=$(mktemp -d /tmp/ns-cli-overlap.XXXXXX)`:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-cli-overlap.Vi0lNE
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir "$OUT"/{home,config,cache,data,state,runtime}
bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  set -e
  OUT=$1
  BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
  nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts > "$OUT/install.log" 2>&1
  cd blood-client
  nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
  nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture" > "$OUT/helper.log" 2>&1
' bash "$OUT"
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py" > "$OUT/verification.json" 2> "$OUT/collector.stderr"
# Following checks also ran in bwrap --unshare-net --bind / / --proc /proc --dev /dev:
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
nix develop --offline path:./blood-client --command bash -c 'uname -sm; blood --version; clang --version; "$1" --version; for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done' bash "$BUN" "$OUT"
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock "$OUT/run.py"
git diff --exit-code fe20891 -- packages/cli/src/{main,jobs,connections,security,vault-client,client,output}.ts
git diff --exit-code HEAD -- blood-client/cli blood-client/interop/job-fixture.c blood-client/flake.nix blood-client/flake.lock bun.lock
git diff --cached --exit-code
git diff --check
```

Build/install/helper, live collector, strict TS and hygiene commands all exited
**0**. Three invalid-option checks exited 1/assertion with empty stdout before
scratch creation (overlap plus direction, overlap plus timeout, unknown flag);
`invalid-options.json` records them. Hygiene warns about existing long/setup
blocks and explicit readiness/proc assertions in the added case; retained the
small local ownership checks rather than generalizing the fixture. Not a
warning-free claim. Installed hygiene 0.5.0 advertises 0.8.0; nothing updated.

Host/target **Linux x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**,
Clang **21.1.8**, Bun **1.4.2**, no target/CPU override or `NANOSYNC_TESTS`.
`abi.log`: CLI/helper dynamic ELF PIE, GNU/Linux ABI **3.10.0**, CLI stripped,
helper unstripped; Bun dynamic ELF EXEC, ABI **3.2.0**. All use
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
no missing libraries. These are Nix-host previews, not portable-release ABI gates.
`sha256.log` records all artifacts/source/pins; key hashes:

- CLI `a73e63ef68df9494d940e10853ad4236dd5a2c256b9eea760440abf1cd31b59a`
- Helper `1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`
- Bun `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`
- Tested fixture `e5d0a33ad5c37755ce6d6fab62e8abc14e2b2b1a4f12fe52918fba7474c42d72`

### Cleanup and limits

All live state was disposable IPv4 loopback inside fresh network/PID namespaces,
read-only host root, private tmpfs `/tmp`, cleared runtime environment/private
HOME/XDG, runtime PATH only copied CLI/helper. Namespace exit also removed all
loopback listeners; no public runtime networking. Outer fixture finally removes
its scratch; positive subreaper cleanup checks precede namespace teardown.
`artifact-cleanup.json` confirms private Blood store and HOME/XDG directories
removed, temporary OUT pointer removed. Only inactive binaries, sanitized
logs/records and collector remain in OUT for t41; parent may remove after review.
No checkout `.blood`, personal credentials/state, production job/daemon/server,
helper source, defaults, pins/dependencies, milestone or policy changes.

Not rerun: default-without-opt-in or other opt-ins as separate invocations,
full workspace/unit/installed/release/PTY/platform matrix. No claim about expiry,
crash/fault recovery, admission latency, arbitrary process detachment or all
scheduler loads. This demonstrates only two normally admitted runs of the same
approved manual job coexisting, then normal SIGTERM cleanup with the observed
diagnostic distinction. **t41 independently verifies; no parity gate closed.**

## Post-cleanup owned-child exit diagnostics at `4dbe7eb` — t41 verifies before integration

**Bounded implementation and checks pass; independent t41 verification required
before integration. No broader parity gate closed.** Started clean at
`4dbe7eb578ecdda4a1b947589083992de3bd54e1`. `git fetch origin` succeeded;
`git merge --ff-only origin/blood-rewrite` reported Already up to date. Fetched
origin and HEAD still equal that revision. No agents, goals, staging, commit or
push. Only `cli/jobs_run.blood`, `cli/jobs_run_tests.blood`, opt-in expectations
in `interop/cli-server.ts`, and this evidence change.

### Source boundary and minimal implementation

Read actual `stop_jobs`, both `reap_jobs` callers, owner/snapshot/heartbeat
cleanup and all their runner tests/callers, native `jobs.c` spawn/kill/reap and
deadline teardown, `rpc.blood` bindings, `output.blood`, backlog cancellation,
latest paired-overlap and both lease-replacement evidence, and unchanged
`fe20891` `packages/cli/src/jobs.ts`. All `packages` and `bun.lock` remain
byte-identical to `fe20891`. Legacy child `close` reports code/null and shutdown
awaits children before release; its reporting and request order are not changed.

The existing owned `RunningJob` record gets one optional scalar cleanup exit.
`stop_jobs` still attempts **every existing group kill first**, then **every
existing blocking reap**, even after negative kill/reap results. It records only
recognized positive reap encodings, without allocating a status vector, cloning
children, removing ownership, retrying or adding native calls. No formatting or
output is performed in these loops. The single owner defer then makes exactly
the existing best-effort release request, recording only a scalar warning kind.
Only after that request returns/fails does it cancel/drain the owner backlogs,
write their unchanged cancellation counts, emit owned reaped-child exit lines,
and emit the release warning last. The owner is already unwinding and its
workers have been joined; moving final backlog cancellation/reporting here
cannot run a pending callback or admit another child.

All final cleanup diagnostics use `write_out_no_sigpipe` (human) or
`write_err_bytes_no_sigpipe` (JSON mode), dropping each output failure separately.
A failed exit write cannot suppress attempts at remaining exits or the warning,
and cannot replace the original result/error. Normal active-loop `reap_jobs`
and all admission, timeout, cron, snapshot, API/lease and generic runtime logic
are untouched. In particular, cleanup never invents a timeout diagnostic from
the deadline flag. The conflict suffix is still selected **only** by exact
normalized `(CONFLICT, server 409: CONFLICT, 5)` and is constant text, never raw
native/server/error fields.

Native ABI source: `job_reap(pid, wait)` returns 0 for no observed exit,
negative errno for failure, ordinary exit **code+1** (1..256), or
**257+WTERMSIG** (258..384, 7-bit wait signal), plus **512** if the native
watcher expired. Cleanup strips that flag once and validates the encoding;
ordinary 143 is encoded **144**, SIGTERM is **272**, SIGKILL is **266**
(**778** with the deadline flag). Signals report `null`, not 128+signal.
Nonpositive/invalid encodings leave the record unchanged and produce no exit
line. Native `waitid(WNOWAIT)` retains the leader PID, joins the watcher before
reaping, kills remaining group members before `waitpid`, and retains its existing
PID-reuse/deadline safety; no C/binding/signal/transport change was made.

### Deterministic actual-path tests and gates

Four new focused tests use the actual owner, stop/reap/report helpers and joined
snapshot path, the existing fake clock/script and a small scripted Stdio layer.
That layer rejects unexpected output/calls and verifies exact bytes; its
no-SIGPIPE writes can explicitly fail. No sleeps or wall-time assertions.

- Two same-name accepted children: all kills, all blocking reaps and release
  precede any cleanup output. Matrix covers human/JSON mode, successful stop or
  original snapshot failure, successful/broken output, and first reap 144/0/-1
  while the later child still positively reaps. Negative first kill does not
  stop cleanup. Release conflict remains best effort; original success or exact
  OPERATION_FAILED/exit-2 failure is preserved.
- Actual joined held snapshot: pending callback cancellation retains exact count
  and wording, but now outputs only after kill/reap/release. Malformed release
  and all failing cleanup writes still leave successful stop unchanged.
- Nonpositive and invalid positive reap values leave every child field/list
  unchanged; no output, retry, removal or timeout line is permitted.
- Exact exit 0/143/255 versus signals 1/9/15/127, with and without 512.
  Existing normalized-conflict/secret-field and primary-error tests still pass.

Final gates, all exit 0:

| Gate | Result |
| --- | --- |
| `test cli/jobs_run_tests.blood` | 40 executed/passed, none refused/skipped |
| `test cli` | 111 passed, 108 executed + 3 cached, none refused/skipped |
| `test cli --engine native` | 111 executed/passed, none refused/skipped |
| focused jobs native (run/admission/backlog/timing) | 63 executed/passed, none refused/skipped |
| `check cli` / `lint cli` / `build nanosync_cli.main` | passed / 0 lint findings / passed |
| strict fixture TypeScript | passed |
| codehygiene JSON | exit 0; existing fixture warnings, none on changed expectation lines |
| whitespace, unchanged oracle and excluded sources, empty index | passed |

An initial direct Blood test invocation outside the project shell refused the
missing `llhttp.h` include (and in-progress test/type errors). All final gates
above ran in the existing locked Nix shell; no headers/dependencies were added
or missing tests silently skipped. Hygiene 0.5.0 advertises 0.8.0; not updated.

### Live paired overlap and old-Blood lease replacement

Private retained OUT: **`/tmp/ns-cli-cleanup.p0YqgU`** (0700). Fresh private Blood
store/build and strict unchanged helper build. One paired `--overlap-probe`
invocation, then one `--lease-replacement` with default **Blood → Bun** direction;
both succeeded first attempt. No live retry loop. Subsequent test-only matrix
expansion was regated; rebuilt CLI SHA-256 is unchanged from both live runs.

Overlap namespace PIDs (not host identities):

| Implementation | Runner | First leader / descendant | Second leader / descendant |
| --- | ---: | ---: | ---: |
| Blood | 249 | 252 / 254 | 258 / 260 |
| unchanged Bun | 342 | 357 / 358 | 381 / 382 |

Both had the same two approved `dev.overlap` groups simultaneously live before
SIGTERM, with distinct leaders/PGIDs and matching kernel identities. Both exited
0, exact stopped JSON, EOF on both streams, two starts/readiness lines and now
**two `Job overlap exited with code null` lines**. Start/readiness writer order
still differs and is not normalized away; exact diagnostic multiset is asserted.
Leaders were absent before fixture completion; external subreaper positively
reaped all four descendants with raw wait status 9, plus existing ordinary
approval-change orphan 390 (9) and launcher 400 (0). No children remained.
The ordinary paired file/manual/cron/approval/admin prerequisites also passed.

Lease replacement: old Blood runner **46**, owned ready helper **49**, replacement
Bun **51**, server **18**, loopback **127.0.0.1:35777**. Actual replacement claim
200 while old runner/helper were live, then old admission heartbeat 409 and
single release 409. Old exit **5**, empty stdout, exact stderr (first two writers
may swap):

```text
Started job hold (manual)
fixture-pipe-ready
Job hold exited with code null
Runner release failed (lease will expire): RemoteError: server 409: CONFLICT
{"ok":false,"code":"CONFLICT","message":"server 409: CONFLICT","exitCode":5}
```

Old ledger remains exactly trigger 200 → trigger 200 → claim 200 → heartbeat
200 → poll 200 [hold,tail] → heartbeat 200 → heartbeat 409 → release 409.
No tail execution, retry, replay or new claim. Helper absent after unwind; new
owner subsequently completed exact `distinct:manual:` after old release without
reclaiming, then stopped with exit 0/release 200. All four barriers and EOF checks
passed. This fixes the documented missing exit diagnostic, not coordinator
semantics. No previous behavior was silently removed from the evidence.

### Exact commands, ABI and cleanup

From checkout root, using existing cached pinned tools and project shell:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-cli-cleanup.p0YqgU
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# All build/test/typecheck/hygiene commands inside:
# bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash ...
cd blood-client
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood
nix develop --offline path:. --command blood --db "$OUT/store" test cli
nix develop --offline path:. --command blood --db "$OUT/store" test cli --engine native
nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood cli/jobs_admission_tests.blood cli/jobs_backlog_tests.blood cli/jobs_timing_tests.blood --engine native
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture"
cd ..
# Run once for each probe value overlap, lease; run.py records exact inner argv/env.
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py" overlap
# Identical command with final argument lease selects --lease-replacement.
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
nix develop --offline path:./blood-client --command bash -c 'uname -sm; blood --version; clang --version; "$1" --version; for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done' bash "$BUN" "$OUT"
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet HEAD -- blood-client/cli/jobs.c blood-client/cli/native.c blood-client/cli/rpc.blood blood-client/interop/job-fixture.c blood-client/flake.nix blood-client/flake.lock bun.lock
git diff --cached --exit-code
git diff --check
```

Host/target **Linux x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**,
Clang **21.1.8**, Bun **1.4.2**; no CPU/target override or NANOSYNC_TESTS.
`abi.log` records ELF/readelf/ldd: CLI/helper dynamic PIE, GNU/Linux ABI **3.10.0**,
CLI stripped/helper unstripped; Bun dynamic EXEC, ABI **3.2.0**. All use
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`,
no missing libraries. These are Nix-host previews, not portable release gates.
CLI **`72923f0fb53a36ac2978761accb4104e6fe0df3fb65e9ea35d05e4aa060e89a7`**;
helper **`1a6b249fd17929ea0c132a4849080a9cb4da7d57b173bcc7e936e17e65ef1818`**;
Bun **`ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`**.
`sha256.log` also records tested source/locks/collector. `final-*.log`,
`{overlap,lease}-command.json`, sanitized stdout/stderr, reaped/verification JSON
and `run.py` are retained for independent t41 inspection.

Runtime used disposable network/PID namespaces, read-only host root, private
/tmp, cleared fixture environment and private HOME/XDG, loopback-only synthetic
enrollment/approvals/jobs; no real user credentials or arbitrary jobs. Collector
sets PR_SET_CHILD_SUBREAPER, drains streams, removes `Verification code:` lines
in memory before persisting stderr, blocks in waitpid to ECHILD and checks
scratch absence and empty children. No HTTP bodies/auth fields/leases/recovery
files or process environments are inspected/persisted (command env is synthetic).
Fixture finally stops/reaps its tracked runners/server and deletes scratch;
namespace exit removes listeners/FIFOs. Outer safety guards did not fire. Private
store/HOME/XDG and temporary OUT pointer were removed after final gates; only
inactive binaries and sanitized records remain (`artifact-cleanup.json`).

Not rerun: reverse lease direction, held-network/timeout/handoff opt-ins as
separate runs, default-without-opt-in, workspace/release/PTY/non-Linux matrix.
No new guarantee about blocked diagnostic/release latency, expiry/crash recovery,
arbitrary detachment or all scheduler loads. Existing blocking cleanup/release
semantics remain best effort, with no retry. No C/transport/signals/defaults,
dependencies/locks, server/daemon/mobile or generic-runtime changes.
**t41 verifies this diff/artifacts before integration.**

## Literal CLI spawn contract at `dafde73` — t41, parent verifies

**PASS for one bounded paired live verification; independent parent/t41 review
remains required. No parity/checklist closure.** Started with clean `parity-cli`,
`git fetch origin` succeeded; `git merge --ff-only origin/blood-rewrite` reported
`Already up to date.` HEAD and origin/blood-rewrite both
`dafde73bac7a0e56134f166d37d49573a6d773c5`. No agents, goals, staging, commit or push.
An initial ff-only merge of the ancestral origin/main also left HEAD unchanged.
Read current backlog policy and recent paired/cleanup evidence, `docs/jobs.md`,
actual `fe20891:packages/cli/src/jobs.ts`, current `jobs.c` and `launch_job` in
`jobs_run.blood`, existing ordinary paired fixture and native helper.

Only `interop/cli-server.ts`, `interop/job-fixture.c` and this evidence changed.
Opt-in **`--spawn-contract`** reuses the ordinary paired enrollment, binding,
approval, trigger, server readiness and tracked-runner cleanup. The existing
ordinary and specialized cases are retained; default paired roots are unchanged.
Only this option adds ` with space` to each paired bound root and, after its
existing file checks, approves one harmless native `contract` job. No production,
installer, pin, default, other milestone or dependency changes. `packages` and
`bun.lock` remain byte-identical to `fe20891`.

### What the real child asserts

Each implementation runs twice, **human then JSON**, through its ordinary CLI
`job approve --yes`, `job trigger contract --group dev`, `job run --group dev`.
Only approve/trigger always use JSON; run uses the selected output mode and
`--non-interactive`. There is no injected spawn adapter, shell or interpreter job.
The native helper checks exactly:

- argc **6**, argv `[owned fixture-job, --spawn-contract, owned bound root,
  "literal space", "", ";|&<>$(){}[]*?!"]`. The punctuation is one inert literal
  token, with no executable shell code; neither implementation invokes a shell.
- `getcwd()` equals that exact owned, bound root (including the space), not the
  runner's launch cwd (`scratch`). Both implementations' existing paired file
  checks also passed with these space-containing roots.
- `read(0, ..., 1)` returns **0**, while the parent CLI is explicitly supplied
  `new Blob(['owned parent stdin must not reach job\n'])`, rather than ignored
  stdin. This observes EOF, not merely a successful child exit with unread data.
- Parent sentinels `NANOSYNC_JOB/EVENT/PATH=fixture-sentinel` are replaced by exactly
  **`contract` / `manual` / empty string**, and the one safe inherited variable
  **`NANOSYNC_FIXTURE_INHERITED=owned-inherited`** is preserved.
- Only after every check passes, writes fixed **`contract-stdout\n`** to fd 1 and
  **`contract-stderr\n`** to fd 2 and exits **0**. Failure codes 2/3/4/5/6 distinguish
  argv/cwd/stdin/env/write errors; it never prints arbitrary arguments/environment.

Source contract agrees: legacy `jobs.ts:159-162` uses detached `spawn`, root cwd,
ignored child stdin, inherited env with the three overrides, and fd 2 for child
stdout in JSON. Blood `launch_job` encodes every arg with its terminating NUL,
including the empty arg; `jobs.c` decodes the complete vector, replaces only those
three env keys, chdirs, opens `/dev/null` on fd 0, and dup2s fd 2 to fd 1 in machine
mode before `posix_spawnp`. This run observes those actual production boundaries.

Completion is the existing **`Job contract exited with code 0\n`** diagnostic on
stdout in human mode, stderr in JSON mode, raced against unexpected runner exit.
Only then send SIGTERM, await runner exit and drain **both** streams to EOF.
No sleeps, time thresholds, polling readiness or filesystem timing gates added.
The outer 120-second guard is only a stuck-run safety limit; it did not fire.

### Exact result and streams

Private 0700 OUT: **`/tmp/ns-cli-spawn-t41.zRqK6W`**.
`verification.json` retains all exact stream bytes below (each listed line ends
with LF), runner PIDs, fixed values and roots. Namespace runner PIDs:
**Blood human 246, JSON 252; Bun human 339, JSON 369**. All four child exits
are **0**, all four runner exits **0**, fixture exit **0**, both streams EOF.
Owned scratch was `/tmp/ns-cli-server-VjiN9J`; roots were respectively
`blood-file-root with space` and `bun-file-root with space` beneath it.

Human **Blood stdout**, in observed order:
```text
Started job contract (manual)
contract-stdout
Job contract exited with code 0
Job run
Stopped: true
```
Human **Bun stdout**, in observed order:
```text
contract-stdout
Started job contract (manual)
Job contract exited with code 0
Job run
Stopped: true
```
Human stderr, both: **`contract-stderr\n`**, exactly.
JSON stdout, both: **`{"ok":true,"code":"OK","data":{"stopped":true}}\n`**, exactly.
JSON **Blood stderr**:
```text
Started job contract (manual)
contract-stdout
contract-stderr
Job contract exited with code 0
```
JSON **Bun stderr**:
```text
contract-stdout
contract-stderr
Started job contract (manual)
Job contract exited with code 0
```
The parent/child write-order race is expected, not a parity discrepancy. Assertions
check exact line multisets on the shared diagnostic stream, exact other stream,
and exact human final result tail; records preserve observed unsorted bytes.
The ordinary manual/cron, paired update/create/delete and unmatched/unchanged,
approval-change, guarded admin and companion checks also reached final success.
No held/timeout/overlap/handoff/replacement opt-in was executed.

### Exact commands and ABI

From checkout root (all tools already cached; no installation/download):
```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-cli-spawn-t41.zRqK6W
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Build, TS and hygiene commands inside a network-disabled wrapper:
# /usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev /dev -- ...
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c --json
nix develop --offline path:./blood-client --command bash -c 'uname -sm; blood --version; clang --version; "$1" --version; for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done' bash "$BUN" "$OUT"
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock "$OUT/run.py"
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
```

Final build, helper `-Wall -Wextra -Werror`, strict TS, live run, ABI collection,
protected-source/pin/index/whitespace checks all exit **0**. Hygiene JSON exits
**0** with existing layout/duplicate findings and long option/root lines; no native
helper findings. Kept surrounding explicit fixture style, not a warning-free
claim. Installed hygiene 0.5.0 advertises 0.8.0; no update performed.
One preflight collector failed at unnecessary `ip link set lo up` (EPERM) before
spawning any CLI; bwrap already provides loopback. Removed that call. Initial TS
caught the Blob-specific stdin generic: widened only the tracked child type to
`'ignore' | Blob`. **One actual live fixture execution** followed; no failed live
case or runtime assertion was weakened.

Host/target **Linux x86_64**; Blood **0.0.23 #304e45c1**, store **#ce5d0f30**;
Clang **21.1.8**, Bun **1.4.2**. No NANOSYNC_TESTS, target or CPU override.
`abi.log`: CLI/helper dynamic ELF64 x86-64 PIE, GNU/Linux **3.10.0** ABI (CLI
stripped/helper unstripped); Bun dynamic EXEC, GNU/Linux **3.2.0** ABI. All use
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
ldd found no missing libraries. Nix host preview, not a portable release gate.
SHA-256: CLI **`72923f0fb53a36ac2978761accb4104e6fe0df3fb65e9ea35d05e4aa060e89a7`**;
helper **`b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8`**;
Bun **`ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`**.
Final fixture/helper source, locks and collector hashes are in `sha256.log`.

### Isolation, cleanup and limits

Runtime used disposable network/PID namespaces, read-only host filesystem, private
/tmp and writable OUT only. The collector clears environment, assigns private
0700 HOME/XDG, PATH `/absent`, TERM dumb, TZ UTC; fixture further uses fixture-bin
only PATH. Server binds disposable **IPv4 127.0.0.1** through existing readiness.
No public/app networking, personal state, real credentials, host services or
installer changes. Enrollment data and password/recovery material are synthetic;
collector strips `Verification code:` in memory before persisting stderr. No auth,
request bodies, arbitrary process argv/env or personal files inspected/dumped.

`cleanup.json`: fixture scratch absent, children empty, **no TCP/TCP6 LISTEN** in
the disposable namespace. Collector uses PR_SET_CHILD_SUBREAPER, blocking waitpid
to ECHILD, positively reaping the existing approval-change orphan **391 (raw status
9)** and companion launcher **400 (0)**. Fixture finally reaps tracked children
and removes scratch. Namespace exit removes all transient sockets/state. Removed
owned store and private HOME/XDG and exact temporary OUT pointer;
`artifact-cleanup.json` records removal. Preexisting project node_modules was
preserved. Only inactive binaries, collector and sanitized logs remain in OUT for
**parent/t41 verification**, removable after review. No owned process/job/listener
or installed application remains.

Not checked: a second default-without-option execution, other opt-ins, nonempty
file-trigger PATH in this new helper (previous paired checks still cover it),
unit/native/workspace/release/PTY/other-platform matrices or arbitrary detachment.
No claim about all inherited env keys, all argument sizes, signal disposition,
or blocked-I/O behavior. This is one bounded manual spawn observation; existing
completion/cleanup semantics are unchanged. **Parent independently verifies.**

## Live held destructive poll at `75df3c8` — t41 verifies

**Initial verification PASS; redelivery was unverified at this point, superseded
by the fresh-run follow-up below. No policy/parity/checklist closure.** Started clean on `parity-cli`.
`git fetch origin` succeeded; `git merge --ff-only origin/blood-rewrite` returned
`Already up to date.` HEAD and fetched origin/blood-rewrite both
**`75df3c84cfcc304cc8562087b7fac5078f655780`** (there is no origin/parity-cli).
Read the destructive-poll disposition committed at **`1894db3`**, held-admission
probe/evidence, actual current `cli/jobs_run.blood` and current interop fixture.
No agents, staging, commit, push or goals. Only **`interop/cli-server.ts`** and
this backlog entry changed; no production, helper, dependency, pin or default edit.

### Observed barrier and exact outcome

New **`--held-poll-probe`** reuses the existing held-admission/periodic owned IPv4
loopback forwarding listener, registration restore, buffered body, Promise gate,
ordinary enrollment/binding/approval/trigger/run and stream collectors. The small
shared change also joins the probe runner and drains both streams in an inner
finally **before** stopping its forwarding listener/restoring registration.
Existing held modes retain their assertions and were each rerun below. Default
invocation remains unchanged. No sleep, latency assertion or synthetic timeout;
production Curl's real **5000 ms** remains unchanged. The outer 120-second guard
is stuck-run teardown only and did not fire.

- Approve exact `probeConfig` bytes with only the harmless native helper job
  **`fresh-approval-candidate`**, output **`fresh-approval-result`**; no cron/file
  sources. Assert source and approval bytes exactly equal that config before run.
- Through the proxy, ordinary `job trigger` queues that candidate. The real Blood
  server handles claim, periodic heartbeat and the first destructive poll. Assert
  every forwarded response **200**; fully buffer its real body, decode poll names
  only, assert exactly **`[fresh-approval-candidate]`**, then hold that response.
  This is direct successful selection evidence, not inference from a timeout,
  absent result file or socket connection. No credentials/headers/body are logged.
- Only after **`poll-200-candidate-buffered`** resolves, append exactly one LF to
  the source YAML, assert exact changed bytes and unchanged approval bytes, then
  release the buffered response. Exact barriers:
  **`poll-200-candidate-buffered → approval-bytes-mutated → response-released`**.
- Actual ordinary standalone Blood owner **313** exits **2**, stdout empty,
  diagnostic includes **`Job configuration changed`**, final error JSON code
  **`OPERATION_FAILED`**. Both streams reach EOF and `/proc/313` is absent before
  probe completion. No `Started job ` diagnostic or candidate result file.
- After exit/EOF, exact coordinator ledger is
  **`trigger → claim → heartbeat → poll → release`**; heartbeat count **1**.
  Thus no candidate admission heartbeat, later poll, reclaim, retry or response
  replay in this run. Release itself reached the real server and returned 200.
  Payload-free trace of this owner additionally asserts only one CLONE_THREAD
  creation (**314**, periodic heartbeat), no fork/vfork/non-thread clone and exit
  2. `held-poll-probe/owner-ledger.json` retains these assertions. Child launch is
  on the owner in production `launch_job`; there is no candidate process to reap.

This preserves the `1894db3` disposition: **poll stays serial**. Current
`run_jobs_with_heartbeat` calls `JobRunnerIo.request(... "poll" ...)` once, then
walks its returned cursor; matching candidates enter `admit_job`, whose first
operation is fresh approval, before interruption and admission heartbeat.
That approval failure unwinds directly to owned child cleanup and single
best-effort release, not another loop/poll. The live ledger observes this exact
boundary; it does not test a poll worker or authorize heartbeat-style completion
discard. No intentional outage, response loss, cancellation or hard delivery/
fencing guarantee is asserted.

**Initially optional second run omitted (superseded below):** a fresh sentinel scanner would require another
runner/gate/stream lifecycle, rather than a tiny addition to this single-use
probe. Source plus the completed first-run ledger prove **no later poll by this
owner**, not server redelivery behavior. Source YAML was not restored for a
second runner; all owned fixture state was instead removed. **No fresh scan was
performed, so non-redelivery/no-replay across fresh claims remains unverified.**
In particular, candidate result absence alone is not evidence of delivery/loss.

### Affected-mode regressions and disposable teardown

Exactly **three** initial live fixture executions, all exit **0** on the initial
held-poll source (the later poll-only follow-up below is a fourth execution):

| Opt-in | Namespace owner | Exact coordinator order | Outcome |
| --- | --- | --- | --- |
| `--held-poll-probe` | 313 | trigger, claim, HB, poll, release | fresh approval refusal, exit 2, empty stdout, EOF |
| `--held-admission-probe` | 312 | trigger, claim, HB, poll, HB, release | existing HB-2 barrier/refusal, exit 2, empty stdout, EOF |
| `--held-heartbeat-probe` | 312 | claim, HB, poll, HB, HB, release | existing HB-3 barrier, pipe completion/reap while held, normal SIGTERM, exit 0/stopped |

Periodic barriers remain exactly **`response-held-after-child-ready`,
`pipe-released`, `owner-reap-diagnostic`, `response-released`**. Each invocation
also passes existing ordinary manual/cron, paired Blood/Bun file event and
unchanged/unmatched/group checks, approval-change cleanup, admin/enrollment and
companion assertions. These regressions do not broaden their historical claims.

Private **0700** OUT: **`/tmp/ns-cli-held-poll-t41.s3Dj1Q`**. Each mode subdirectory
contains `verification.json`, `runtime-command.json`, `process.trace`,
`cleanup.json`; refusal modes also have `owner-ledger.json`. Raw fixture stderr
(**2151 bytes** in the poll case) is discarded in memory, not persisted; only
allowlisted synthetic success summaries are retained. Trace includes only
clone/fork/vfork/connect/wait/exit metadata, **no exec argv/env or payload I/O**.
All **82 / 84 / 85** observed INET connects respectively target **127.0.0.1**;
none IPv6/public. Runtime uses separate disposable network/PID namespaces,
read-only host filesystem, private /tmp and writable owned OUT only. Collector
clears environment, private HOME/XDG, PATH=/absent, TERM=dumb, TZ=UTC; fixture
further uses owned-bin-only PATH. No real jobs, credentials, host services,
personal state or targets; no external runtime network.

Each `cleanup.json` asserts fixture scratch absent, child list empty and **no
TCP/TCP6 LISTEN** in its namespace. PR_SET_CHILD_SUBREAPER collector blocking
waitpid reaches ECHILD, reaping existing approval-change orphans and companion
launchers: respectively **322/331**, **322/331**, **325/334** (raw statuses **9/0**).
Probe inner finally waits for exit/EOF before listener stop; outer finally joins
all tracked subprocesses and removes scratch. Namespace destruction disposes of
sockets/state. `artifact-cleanup.json` records removal of owned private Blood
store, CLI/helper binaries, all per-mode HOME/XDG and exact OUT pointer. Only
inactive collector, metadata traces and safe logs remain for **t41 verification**;
preexisting node_modules preserved. No process/listener/application installed.

### Exact commands, checks and ABI

From checkout root; tools already cached, no install/download:
```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-cli-held-poll-t41.XXXXXX)
# Build, typecheck, hygiene and ABI commands used this network-disabled prefix:
# /usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev /dev -- ...
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command clang -Wall -Wextra -Werror -O2 blood-client/interop/job-fixture.c -o "$OUT/job-fixture"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
# Copy retained run.py to fresh OUT; it derives OUT from its path.
for mode in held-poll-probe held-admission-probe held-heartbeat-probe; do
  /usr/bin/timeout --signal=TERM --kill-after=15s 120s \
    nix develop --offline path:./blood-client --command /usr/bin/bwrap \
    --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
    --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    -- /usr/bin/python3 "$OUT/run.py" "$mode" || exit 1
done
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
nix develop --offline path:./blood-client --command bash -c 'uname -sm; blood --version; clang --version; "$1" --version; for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done' bash "$BUN" "$OUT"
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock "$OUT/run.py"
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/interop/job-fixture.c
git diff --cached --exit-code
git diff --check
```

Build, strict helper compile, strict interop TS, all three live runs, ABI,
protected scope, empty index and whitespace checks exit **0**. Hygiene exits 0
with dense-line/nesting/layout findings retained in `hygiene.json`; this is not
a warning-free score. Kept the shared fixture's explicit safety assertions and
surrounding structure rather than widening this slice for heuristic refactors.
Installed hygiene **0.5.0** advertises **0.8.0**; no update performed. No failed
live run, assertion weakening or guard expiry.

Linux **x86_64**; Blood **0.0.23 #304e45c1**, store **#ce5d0f30**; Clang
**21.1.8**, Bun **1.4.2**. CLI/helper dynamic ELF64 x86-64 PIE, GNU/Linux
**3.10.0** ABI, CLI stripped/helper unstripped. Bun dynamic EXEC, GNU/Linux
**3.2.0** ABI. All interpreters are
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
ldd has no missing libraries (`abi.log`). Nix host preview, not portable release.
SHA-256 (`sha256.log` also records source/lock/collector hashes):

- CLI: **`72923f0fb53a36ac2978761accb4104e6fe0df3fb65e9ea35d05e4aa060e89a7`**.
- Helper: **`3469c43e8c0fa72cfe18d4b965a2f491e6370d18b49f10db86e234896193cee4`**.
- Bun: **`ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`**.
- Final interop fixture: **`8d65c5944ab0ff902681a7339701420ef5cc14d911e9dc19c3fa4bb98c448a72`**.

Not rerun: standalone default-without-option, other opt-ins, Blood unit/check/lint,
full workspace/native suites, release/install/PTY or non-Linux-x86-64 matrices.
No redelivery, lost-response/stop race, broader cron/file race, new worker,
cancellation, bounded shutdown or hard delivery guarantee. Production serial
poll and best-effort cleanup remain unchanged. **t41 independently verifies.**

### Requested fresh-run sentinel follow-up — final held-poll source

At **mac-mini/t41**'s explicit request, completed the optional real scan with a
poll-only addition inside the same shared fixture. This **supersedes the initial
unverified-redelivery limit above for this one fresh claim/scan only**. No new
fixture, runtime change, sleeps, timing assertion or complex gate. Existing
admission/periodic branches have the same configuration, hold and outcome behavior;
they were not rerun for this poll-only follow-up. Their earlier two passing runs
remain regression evidence for the shared initial refactor, not executions of
this final source. No additional agents, staging, commit, push or goals.

- Only poll mode adds **`fresh-poll-sentinel`** to the **original** approved config,
  beside **`fresh-approval-candidate`**. Both use the harmless owned native helper,
  with distinct result files. Initial held poll still must contain exactly the
  candidate; adding the sentinel does not enqueue it or alter the first barrier.
- First owner **313** still passes the complete refusal case: exact buffered
  successful candidate poll, LF mutation, fresh approval failure, exit **2**,
  empty stdout, both streams EOF, exact **trigger → claim → HB → poll → release**,
  one heartbeat, no child process and `/proc/313` absent. Release returned **200**.
- **Only after those exit/EOF/release assertions**, restore the source to exact
  original `probeConfig` bytes, reread exact equality with both source and the
  unchanged approval record, and enqueue **only the sentinel**. No re-approval,
  reclaim by the prior runner, replay or requeue of the consumed candidate.
- Launch fresh ordinary standalone Blood owner **316**, same approved root/group.
  Through the same owned listener, forward its real claim/periodic heartbeat and
  poll, assert status **200**, buffer body and assert poll names exactly
  **`[fresh-poll-sentinel]`**, **not** the consumed candidate. This run observed
  **one** successful fresh poll. The fixture also permits later ordinary empty
  scans under scheduler load, but requires their names exactly empty; it neither
  treats an absent poll as success nor requires a wall-clock deadline.
- Use the existing spawn/stderr event pattern to await exact sentinel completion,
  then SIGTERM. Assert exact diagnostic line multiset (observed order below),
  sentinel output bytes **`fresh-poll-sentinel:manual:`**, former candidate result
  still absent, owner exit **0**, stopped JSON exactly, both streams EOF, final
  real-server release **200**, and `/proc/316` absent. Observed request order:
  **trigger → claim → HB → poll → admission HB → release**.

```text
Started job fresh-poll-sentinel (manual)
Job fresh-poll-sentinel exited with code 0
```

The exact diagnostic multiset excludes any former-candidate start/completion or
repeat sentinel start. Payload-free trace further shows only one child process
**319** of fresh owner 316, child exit **0**, successful `wait4(319)` by owner,
then owner exit **0**. `fresh-ledger.json` assert-checks this and first owner exit
before fresh owner spawn; initial `owner-ledger.json` still proves no initial
child. This is a **positive real scan** demonstrating no redelivery of that
consumed candidate on this fresh claim, not an inference from a missing output
file and not a universal delivery/durability/fencing guarantee.

Exactly **one** final-source `--held-poll-probe` invocation, fixture exit **0**,
including existing ordinary and paired cases. Private 0700 OUT:
**`/tmp/ns-cli-held-poll-fresh-t41.xSeKPK`**. `held-poll.log` and
`held-poll-probe/verification.json` retain both refusal and fresh-run summaries;
`runtime-command.json`, metadata-only `process.trace`, both owner ledgers and
`cleanup.json` retain command/lifecycle evidence. Collector allowlist includes
only the new fixed synthetic sentinel summary in addition to previous shapes;
raw stderr remains discarded in memory. All **94** observed INET connects target
**127.0.0.1**, none IPv6/public. Same network/PID namespaces, read-only host,
private /tmp, cleared environment, private HOME/XDG, owned-bin PATH and subreaper
as above. No real jobs/credentials/host services/targets or external runtime network.

Fresh build, strict helper compile, strict interop TS, final held-poll invocation,
hygiene, ABI and scope/index/whitespace checks all exit **0**. Same exact pinned
build/typecheck/hygiene/ABI/hash commands above, with this fresh OUT; runtime:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-cli-held-poll-fresh-t41.xSeKPK
# Reproduction: use a fresh OUT, build as above, and copy this OUT's retained run.py.
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py" held-poll-probe
```

No failed live run/guard expiry or weakened assertion. Hygiene retains surrounding
nesting/dense-line findings (`hygiene.json`); installed 0.5.0 advertises 0.8.0,
no update. ABI reconfirmed: Linux x86_64, Blood **0.0.23 #304e45c1**, store
**#ce5d0f30**, Clang **21.1.8**, Bun **1.4.2**; CLI/helper ELF64 PIE GNU/Linux
3.10.0, Bun EXEC GNU/Linux 3.2.0; same Nix glibc interpreter above, no missing
libraries (`abi.log`). CLI, helper and Bun hashes unchanged from the initial
entry. Final fixture SHA-256:
**`e2d6917898a0c818c0051b2319f0c7c0449f7a909e27c463c58aac0e87cb6821`**;
collector **`bcdc73e0440cb313a4596d6a4d5e5865aecbb9f185c8840ee10131790dae5563`**.
Other source/lock/artifact hashes in `sha256.log`. No production/helper/pin edit.

`cleanup.json`: scratch absent, children empty, no TCP/TCP6 LISTEN; blocking
subreaper wait reaches ECHILD after reaping existing approval-change orphan
**328 (9)** and companion **337 (0)**. Both probe owners exit and both streams
drain before shared listener stop/registration restore; outer fixture finally
joins all tracked subprocesses/removes scratch. `artifact-cleanup.json` records
removal of private store, CLI/helper binaries and HOME/XDG. Only inactive safe
logs/metadata/collector remain for t41; preexisting node_modules preserved.

Still unverified: broader redelivery/expiry/restart or lost-response races,
other final-source opt-ins, standalone default, unit/check/lint/native/workspace,
release/install/PTY/platform matrices. Serial poll, 5000 ms timeout and existing
best-effort cleanup remain unchanged; no hard guarantee or parity closure.
**t41 independently verifies final fixture and both evidence OUTs.**

## Atomic matching rename at `8271f2c` — t41 verifies

**Observed Started order passes; no scan-atomicity/parity closure.** Started clean
on `parity-cli`. `git fetch origin blood-rewrite` succeeded;
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.` HEAD and
fetched origin/blood-rewrite both equal
**`8271f2cc0bbb09d875e3c3aea6c93ea83f77d4fa`**. Only the interop test and this
backlog entry change. No agents, goals, staging, commit or push.

Read actual legacy `packages/cli/src/jobs.ts` (`fileSnapshot`, `fileChanges`,
`runJobs`), Blood `cli/jobs_run.blood` (snapshot worker/join and owner dispatch),
current paired file sequence and top-level routing in `interop/cli-server.ts`,
unchanged `interop/job-fixture.c`, and the prior paired evidence above.
`packages` and `bun.lock` remain byte-identical to `fe20891`; legacy jobs blob is
**`fea65d35874a2348e88388e39aed1b24c9aadc58`** in both revisions.

Both implementations compute creates/updates from the **after** map before
collecting deletions from the **before** map; owner dispatch consumes that order.
This is source support for create-before-delete in one captured pair, not proof
that a filesystem traversal is atomic. Existing explicit create/delete and
[unmatched/unchanged regression evidence](#paired-unmatchedunchanged-file-scans-at-0a32b04--t41)
remain unchanged and are not relabeled as same-snapshot evidence.

Initial docs-only disposition concerned the absence of a file-only entrypoint:
adding an inline case also runs ordinary prerequisites. t41 subsequently
explicitly authorized those prerequisite reruns, superseding that limitation.

### Authorized opt-in — final source

At **mac-mini/t41**'s clarification, ordinary fixture prerequisites may be rerun;
unrelated opt-in modes must not be. Added only **`--file-rename`** inside the
existing paired sequence, reusing its runner, native helper, approval, completion
map/stream collector and final lifecycle assertions. No duplicate runner,
fixture extraction, runtime/helper/dependency/pin change or default behavior
change. Final changed files: **`interop/cli-server.ts`** and this evidence.
The initial docs-only boundary above is historical, not the final disposition.

- Only the opt-in seeds **`rename-owned-old.txt`**, with exact bytes
  `owned rename contents\n`, before startup. Exact independent pattern
  **`^rename-owned-(old|new)\.txt$`** matches neither existing watch paths nor
  config/results. `dev` adds **`rename-create`** / **`rename-delete`**, each
  limited to its respective event and distinct **`rename-create-result`** /
  **`rename-delete-result`**. Unselected `other` adds **`rename-wrong`** with
  both events and distinct **`rename-wrong-result`**. Exact approval checked.
- Original manual ready, matching update/create/delete, unmatched mutation and
  unchanged-source gates remain intact. **After ordinary watch-delete success**,
  verify old bytes, absent new path and absent rename results, then make exactly
  **one `renameSync(old, new)`** within that owned directory. No further input
  mutation, sleep, latency assertion or repeated change before observation.
- Await **both** completions through the existing unexpected-exit guarded map.
  Require exact result bytes, respectively:
  **`rename-create:create:rename-owned-new.txt`** and
  **`rename-delete:delete:rename-owned-old.txt`**. Old path absent, new bytes
  preserved, wrong-group result absent before and after stop.
- After EOF, filter the **unsorted observed diagnostics** for rename Started
  lines and require exactly this sequence (not completion order):
  **`Started job rename-create (create)` → `Started job rename-delete (delete)`**.
  Full diagnostic **multiset** requires exactly one successful start/completion
  per ready/watch/rename job, **12 lines total**; no wrong-group or repeated
  starts. Paired result arrays also compare equal. No assertion orders child
  completions or arbitrary directory enumeration.

Exactly **one actual fixture execution**, exit **0**, passed on this final
interop source. Blood file runner **237**, Bun file runner **290**; each observed
both exact rename results and the exact Started order above. Both exited **0**,
stdout exactly **`{"ok":true,"code":"OK","data":{"stopped":true}}`**.
Existing separate update/create/delete, unmatched/unchanged, group and ordinary
prerequisite/companion assertions passed in that invocation. No standalone
default or unrelated opt-in was executed.

**Limit:** the single rename is atomic, but traversal is not. No instrumentation
identifies a common captured before/after pair or proves scan quiescence. This is
an **observed ordered-start compatibility check**, possibly dependent on scan
placement, not proof of same-snapshot delivery, all placements or every
intermediate filesystem transition. The source ordering analysis remains just
that. No timer, concurrency, delivery or other milestone is closed.

### Fresh pinned offline build, exact commands and ABI

Private 0700 OUT: **`/tmp/ns-cli-file-rename-t41.O94VZx`**. From checkout root:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-cli-file-rename-t41.XXXXXX)
# Build/typecheck/hygiene/ABI commands below used this network-disabled prefix:
# /usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev /dev -- ...
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command clang -Wall -Wextra -Werror -O2 blood-client/interop/job-fixture.c -o "$OUT/job-fixture"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
# Copy retained run.py into fresh OUT; it derives OUT from its path.
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py"
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
nix develop --offline path:./blood-client --command bash -c 'uname -sm; blood --version; clang --version; "$1" --version; for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done' bash "$BUN" "$OUT"
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock "$OUT/run.py"
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/interop/job-fixture.c
git diff --quiet HEAD -- . ':!blood-client/interop/cli-server.ts' ':!blood-client/cli-job-backlog-evidence.md'
git diff --cached --exit-code
git diff --check
```

Fresh private-store build, strict helper compile, strict TS, actual fixture,
hygiene, ABI and scope checks exit **0**. Hygiene retains dense-line/layout and
surrounding duplicate-block suggestions (`hygiene.json`); no heuristic-driven
refactor added. Installed **0.5.0** advertises **0.8.0**; no update performed.
One **collector preflight** failed before starting strace/Bun/the fixture: an
unnecessary loopback SIOCSIFFLAGS needed unavailable capability. Bubblewrap already
provides an up loopback; final collector instead **reads/asserts** IFF_UP with
SIOCGIFFLAGS. `collector-preflight.log` retains the failure. No failed fixture
assertion, skipped assertion, live retry or guard expiry.

Linux **x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**, Clang
**21.1.8**, Bun **1.4.2**. CLI/helper ELF64 dynamic PIE GNU/Linux **3.10.0**
(CLI stripped/helper unstripped); Bun dynamic EXEC GNU/Linux **3.2.0**. All use
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
no missing libraries (`abi.log`). Nix-host preview, not portable-release ABI.
SHA-256 (`sha256.log` also includes helper source and lockfiles):

- CLI: `d3407a5d49c5d7b8ae811f8e96382d9936c2b157959b0723c0a56157a810f102`.
- Helper: `3469c43e8c0fa72cfe18d4b965a2f491e6370d18b49f10db86e234896193cee4`.
- Bun: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
- Final interop: `37a953f22403635cc14f786b046b089a2217a07dddec580ca599280b58f2b988`.
- Collector: `2dda3911c4701087d2afb176878facbbedc7e6f45279755454d0ca0cc7d6d2bb`.

### Safe logs and teardown

Collector runs with cleared environment, private HOME/XDG, PATH=/absent; fixture
uses owned-bin-only PATH. Read-only host filesystem, private network/PID namespace
and /tmp, writable owned OUT only. Native helper jobs are harmless owned result
writers. No credentials, personal state, host services, dependencies or unsafe
symlink/target operations. Metadata-only strace logs clone/fork/connect/wait/exit,
not exec argv/env, headers or payload I/O. All **80** INET connects assert IPv4
**127.0.0.1**, none public/IPv6. `verification.json`/`live.log` persist only
allowlisted synthetic summaries; raw fixture stderr (**2151 bytes**) is discarded
in memory (only size/hash retained).

`cleanup.json`: fixture scratch absent, children empty, no TCP/TCP6 LISTEN.
Blocking subreaper wait reaches ECHILD after collecting existing ordinary
approval-change/companion orphans **325 (status 9)** / **334 (status 0)**. Each
file runner was joined with both streams EOF; outer finally joins tracked
subprocesses and removes scratch. Namespace destruction disposes of sockets.
`artifact-cleanup.json` records removal of private store, CLI/helper binaries and
HOME/XDG. Only inactive collector, safe logs and metadata remain for **t41**;
preexisting node_modules preserved. No process/listener/application installed.

Not rerun: unrelated opt-ins, standalone default, Blood unit/check/lint/native,
full workspace, release/install/PTY or non-Linux-x86-64 matrices. No runtime or
other milestone change, staging, commit, push, goal or agent launch.
**t41 independently verifies the final opt-in and retained OUT.**

## Stable owned directory symlink at `6be6d8a` — t41 verifies

**Bounded paired event-exclusion check passed; no broader security/parity closure.**
Started clean at **`6be6d8a68458b09322907985b41584ced7c16436`**.
`git fetch origin blood-rewrite` succeeded; `git merge --ff-only
origin/blood-rewrite` reported `Already up to date.` HEAD and fetched origin match.
An initial automatic `origin/parity-cli` merge lookup found no such remote ref;
no merge or checkout change occurred. Only `interop/cli-server.ts` and this
backlog evidence change; checklist/packaging decisions remain untouched.

Read the paired fixture, unchanged harmless native helper, actual legacy
`packages/cli/src/jobs.ts`, Blood `cli/jobs_run.blood`, CLI instructions,
Linux evidence/checklist and prior paired/rename evidence. Legacy snapshot
recurses only Dirent directories and records only regular files; a symlink is
neither. Blood uses descriptor-relative `fstatat(AT_SYMLINK_NOFOLLOW)`, recurses
only directory mode using `open_dir_at_nofollow`, and records only regular mode.
Both initial snapshots precede claim/manual ready dispatch. Later snapshots
are diffed and dispatched by the respective ordinary owners. This source
analysis supports the observed exclusion; the trace below does not audit file
reads or prove absence of every possible syscall through a link.

### One minimal opt-in and exact gates

Added **`--file-symlink`** within the existing paired sequence. No new job/helper,
runner, production code, dependency, default, rename behavior or other opt-in
change. Existing ordinary prerequisites execute; no other opt-in executes.
For **each** independently enrolled/approved implementation:

1. Before startup, create private sibling directory
   **`scratch/{blood,bun}-owned-target`**, normal file **`owned-target.txt`**
   containing `owned target before\n`, and stable job-root symlink
   **`owned-link`** targeting that owned sibling. Both job root and target are
   under the same disposable **`/tmp/ns-cli-server-*`** fixture, never a host,
   personal or outside-owned path. Record link identity with `lstat`.
2. Use existing watch-update/create/delete jobs and exact approval with pattern
   **`^(owned-(source|created)\.txt|owned-link/owned-target\.txt)$`**.
   Explicit RegExp assertion proves the nested linked relative path matches.
   Result files/config do not match. Other-group jobs remain unselected.
3. Await successful manual **ready** completion through the existing stream
   barrier and unexpected-exit guard. Require exact `ready:manual:` output and
   no watch results. Only then change target bytes once to
   `owned target after: one size-changing update\n`, then mutate the normal
   in-root **`owned-source.txt`** sentinel via the unchanged ordinary sequence.
   Both changes differ in size, so no timestamp-resolution assumption is needed.
4. Await **watch-update** completion; create **`owned-created.txt`**, await
   **watch-create** completion; delete it, await **watch-delete** completion.
   These later full scan gates also cover the now-stable target mutation.
   No sleeps, deadlines-as-success, replacement, repeated target mutation or
   assumed traversal atomicity/quiescence. Exact results for both CLIs:
   - `watch-update:update:owned-source.txt`
   - `watch-create:create:owned-created.txt`
   - `watch-delete:delete:owned-created.txt`
5. SIGTERM/join runner and drain both streams. Full diagnostic multiset is
   exactly **eight** lines: one successful start/completion each for ready and
   the three watch jobs. A followed target update would invoke the existing
   watch-update helper with a linked path; either its output or exclusive-create
   failure/extra diagnostics would violate these assertions. No linked job/report,
   repeat start or wrong-group output is allowed. Require unchanged symlink
   inode/device/type and final `readlink` target; directly read the owned target
   to verify its changed bytes. Exact positive files remain intact.

### Observed results and limits

Exactly **one** final-source fixture execution, exit **0**, no retry/guard expiry.
Blood runner **237**, actual legacy Bun runner **284**, both group **dev**:
three exact positive results above, eight diagnostics each, zero linked starts,
matching target pattern, stable link and later create/delete gates. Both stop
with exit **0** and stdout exactly
**`{"ok":true,"code":"OK","data":{"stopped":true}}\n`**.
Paired arrays compare equal. Ordinary manual/cron, unmatched/unchanged,
approval-change and companion/admin prerequisite assertions also passed.

This proves bounded **event exclusion for a stable symlink-to-directory** in
this owned fixture, supported by the no-follow source. It does not certify
replacement races, hostile paths, authorization boundaries, arbitrary link
kinds, root replacement, all scan placements, atomic traversal, or every
intermediate transition. None was attempted; no runtime fix or milestone closed.

### Pinned offline build, commands and ABI

Private **0700 OUT `/tmp/ns-cli-file-symlink-t41.k2eM2G`**. Build from checkout
root, fresh private Blood store; no target/CPU override or dependency install:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-cli-file-symlink-t41.XXXXXX)
# All build/check/hygiene/ABI commands use this network-disabled prefix:
# /usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev /dev -- ...
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command clang -Wall -Wextra -Werror -O2 blood-client/interop/job-fixture.c -o "$OUT/job-fixture"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
# Copy retained run.py into fresh OUT (derives OUT from its own path).
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py"
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-server.ts --json
nix develop --offline path:./blood-client --command bash -c 'uname -sm; blood --version; clang --version; "$1" --version; for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done' bash "$BUN" "$OUT"
sha256sum "$OUT/nanosync" "$OUT/job-fixture" "$BUN" blood-client/interop/cli-server.ts blood-client/interop/job-fixture.c blood-client/flake.lock bun.lock "$OUT/run.py"
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/interop/job-fixture.c
git diff --quiet HEAD -- . ':!blood-client/interop/cli-server.ts' ':!blood-client/cli-job-backlog-evidence.md'
git diff --cached --exit-code
git diff --check
```

Build, strict helper compile, strict TS, live fixture/collector, ABI, hygiene
invocation and scope checks exit **0**. Hygiene still flags dense argument/import
lines and surrounding layout/duplicate blocks; retained existing fixture style,
not a warning-free claim or reason to refactor unrelated cases. Installed
codehygiene **0.5.0** advertises **0.8.0**; no update performed.

Host/target **Linux x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**,
Clang **21.1.8**, Bun **1.4.2**. CLI/helper are dynamic ELF64 x86-64 PIE,
GNU/Linux ABI **3.10.0**, CLI stripped/helper unstripped. Bun dynamic ELF64 EXEC,
ABI **3.2.0**, unstripped. Interpreter for all:
**`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`**;
no missing libraries (`abi.log`). Nix-host preview, not portable release ABI.

SHA-256 in `sha256.log` (also helper source and lockfiles):
- CLI: `11334f0f9de278a24d5c8c9fef333b072dcd4ef81d5c5a40a943ccb8e45c3237`.
- Helper: `3469c43e8c0fa72cfe18d4b965a2f491e6370d18b49f10db86e234896193cee4`.
- Bun: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
- Final interop: `d75ddf25ed84d4fed7f02a65aa9d9e03753930694684f3c642a57b04b708d428`.
- Collector: `535fa9ef468cc2108fa7e9ca7a8f866ebd1c0c42b5b6c089cc1561434a1cc183`.

### Synthetic isolation and cleanup

Retained `run.py` clears environment, sets private HOME/XDG and PATH=/absent,
asserts loopback is up, uses Linux child-subreaper and payload-free
`strace -f -qq -e trace=clone,clone3,fork,vfork,wait4,waitid,exit,exit_group,connect`.
Its exact fixture argv is **`$BUN blood-client/interop/cli-server.ts
$OUT/nanosync $OUT/job-fixture --file-symlink`**. Fixture jobs use owned-bin-only
PATH. Network/PID namespaces, private /tmp, read-only host filesystem and only
owned OUT writable. Only synthetic loopback fixture services/credentials;
no actual services, personal state, authorization probes, evasion or malicious paths.

`live.json` retains only allowlisted synthetic summaries and final success line;
raw stderr discarded in memory, only size/hash in `exit.json`. All **72** INET
connects assert IPv4 **127.0.0.1**, ports **32817, 38017, 42689, 46473**;
no public/IPv6 connections. `cleanup.json` asserts scratch absent, empty child
list and no TCP/TCP6 LISTEN, blocking waitpid reaches ECHILD after reaping
ordinary prerequisite orphans **317 (status 9)** and **326 (status 0)**.
Every tracked fixture child is joined; namespace destruction disposes sockets.
`artifact-cleanup.json` records removal of the private Blood store, fresh
CLI/helper binaries and HOME/XDG. Only inactive collector, synthetic summaries,
metadata trace and build/check/ABI/hash logs remain. Preexisting node_modules
untouched; no application/service/process installed or left running.

Not rerun: standalone default, rename or unrelated opt-ins, Blood unit/check/
lint/native/full-workspace, release/install/PTY or non-Linux-x86-64 matrices.
Default/rename/other opt-in source paths are preserved, not newly certified.
No extra agents, staging, commit, push, goals, production/default/dependency or
other milestone changes. **t41 independently verifies final fixture and OUT.**

## Attempted held-poll SIGTERM boundary at `2f5585d` — not verified; t41 reviews

### Scope and stop decision

Started clean at **`2f5585d85844769c66f2508595a6841d220b6a14`**. `git fetch
--no-tags origin` succeeded; fetched `origin/blood-rewrite` equals HEAD and
`git merge --ff-only origin/blood-rewrite` was a no-op. `origin/main` is a different
branch, not the CLI rewrite target. Read **`1894db3`** destructive-poll source
characterization and its injected generic-path test, **`e168cdb`** held-poll
probe, current shared interop harness and native signal/Curl/owner paths.

**The requested successful stop-boundary verification was not obtained.** Two
bounded executions of a small temporary `--held-poll-stop-probe` both failed;
neither is a pass or a shutdown/delivery guarantee. The second added only
failure metadata to diagnose the first. Stopped rather than widening tracing,
changing production, duplicating a fixture, changing the real **5000 ms** timeout,
or weakening the required request-order assertions. This does **not** establish
that a reliable small barrier is impossible, nor that invasive instrumentation
is necessary; the attempted file-watch barrier did not establish the required
ordering on these runs. A different observer would need separate review.

**Reverted the entire unverified harness change.** `interop/cli-server.ts` is
byte-identical to HEAD, including existing held modes, default fixture and optional
sentinel replay. Only this backlog entry remains changed. No runtime, helper,
dependency, pin, default, other milestone, staging, commit, push, agent or goal
change. Original held modes/sentinel replay were not rerun.

### Exact attempted boundary and narrower observation

The temporary flag reused the existing ordinary fixture and held-poll forwarding
listener, enrollment, approval, candidate, runner and stream collection. It used
only the candidate in its original approved config, with no cron/file source or
sentinel enqueue/replay. The proxy forwarded the real owned loopback poll, asserted
server **200**, buffered its entire body and asserted trigger names exactly
`[fresh-approval-candidate]` before resolving `held`. Configuration and approval
bytes stayed equal; no stale-approval refusal was substituted for stop.

Only this one standalone Blood runner was launched under host **strace 6.19**:

```text
/usr/bin/strace --kill-on-exit -o <private-scratch>/poll-stop.trace \
  -e trace=rt_sigreturn,clone,clone3,fork,vfork -e signal=SIGTERM \
  -- <owned-bin>/nanosync <existing job run arguments>
```

No read/write/send/receive/exec arguments, payloads or credentials were traced;
no `-f` tracing of unrelated processes. While its successful candidate response
was withheld, read the tracer's `/proc/PID/task/PID/children`, require exactly one
child and verify `/proc/OWNER/exe` is the owned copied CLI. Send SIGTERM to **that
owner PID only**, not its process group, server, Bun collector or tracer.
`--kill-on-exit` protected the tracee if failure cleanup terminated the tracer.

The observer installed `fs.watch` on the private trace file before spawn, reading
its cumulative contents on change. Its promise required consecutive complete
SIGTERM and `rt_sigreturn` lines, not merely successful `kill()`. The fixture
then required the signal's `si_pid` to equal its own PID and the response still
to be withheld, candidate output absent and no start diagnostic.

**Second execution, directly retained** in `verification.json`:

- Promise resolved with actual SIGTERM delivery and `rt_sigreturn` in the
  single-owner trace. Delivery identified the fixture sender (`si_pid=3` in its
  private PID namespace). No claim based on kill success alone.
- The subsequent `responseHeld && !started && !existsSync(candidateResult)`
  assertion passed. However the **next** assertion, attempted source
  **`cli-server.ts:1136:20`**, failed: observed request sequence was already
  **trigger → claim → heartbeat → poll → release**, not the required prefix
  ending at poll. The successful candidate response was still withheld.
- The fixture had **not** reached its normal `release.resolve()` or appended
  `SIGTERM-delivered-handler-returned` / `response-released` to its barrier
  ledger. Failure metadata retained only `poll-200-candidate-buffered`.
  Finally subsequently released the held proxy and awaited runner/stream cleanup.
- Trace contains one `clone3` with **CLONE_THREAD** (the earlier worker), SIGTERM,
  `rt_sigreturn({mask=[]}) = -1 EINTR (Interrupted system call)`, then owner
  **exit 2**. No owner fork/vfork/non-thread clone or candidate start was observed.
  No admission heartbeat or second poll appears in the captured sequence.
- This proves only the narrower failed-path observation above. It does **not**
  prove successful poll delivery to admission after the observed handler return,
  exact final runner stdout/stderr, stopped JSON, successful release status, or
  absence of later requests beyond the failure snapshot. Do not infer request
  failure cause, timeout, or immediate cancellation from `rt_sigreturn`'s EINTR.
  No syscall timing or transport-result trace was collected to distinguish them.

Both **fixture exits were 1**, not guard expiry. First run retained its two
ordinary paired-file summaries and failure count but discarded raw diagnostics;
its exact failing assertion was not retained and is not independently identified.
Second run retained the safe trace, sequence, barrier list and source location;
raw stderr was again discarded. No failed trace was reclassified as success.
The prerequisite ordinary paired-file summaries passed for Blood and Bun in both
invocations; they do not certify this new stop case or unchanged held branches.

### Build, commands, ABI and gates

Private **0700** OUT: **`/tmp/ns-cli-poll-stop-t41.76aMK3`**. Fresh offline pinned
standalone build and unchanged strict helper build exited **0**; existing
project-local node_modules were reused without installation or lock changes.
Strict TS preflight of the initial attempted harness exited **0**. The second
attempt's added failure-only diagnostic catch was not separately typechecked.
No sleeps or latency thresholds; each opt-in invocation used the external
120-second guard below, with TERM/15-second/KILL escalation, never activated.
Commands from checkout root (build/check commands used the network-disabled
`bwrap` prefix shown here):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-cli-poll-stop-t41.XXXXXX)
/usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  set -eu; cd blood-client
  nix develop --offline path:. --command blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync" > "$1/build.log" 2>&1
  nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$1/job-fixture" > "$1/helper.log" 2>&1
' bash "$OUT"
/usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev /dev -- \
  nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
# Historical failed experiment only, NOT a retained supported flag:
# attempted-harness.patch / attempted-cli-server.ts retain the unverified source.
# Retained run.py derives OUT from its own path. Both attempts used:
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py"
# Hygiene/ABI also ran behind the same network-disabled build/check prefix:
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$OUT/attempted-cli-server.ts" --json
nix develop --offline path:./blood-client --command bash -c 'uname -sm; blood --version; clang --version; "$1" --version; /usr/bin/strace --version; for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done' bash "$BUN" "$OUT"
sha256sum "$OUT/attempted-cli-server.ts" "$OUT/attempted-harness.patch" "$OUT/nanosync" "$OUT/job-fixture" "$BUN"
git diff --exit-code -- blood-client/interop/cli-server.ts
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet HEAD -- blood-client/cli blood-client/interop/job-fixture.c blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
```

ABI collection and hygiene exited **0**, not a live-test pass. Hygiene retained
existing dense/nesting/layout findings; installed **0.5.0** advertises **0.8.0**,
no update. Linux **x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**,
Clang **21.1.8**, Bun **1.4.2**, no target/CPU override. CLI/helper dynamic ELF64
PIE, GNU/Linux **3.10.0**, CLI stripped/helper unstripped; Bun dynamic ELF64 EXEC,
GNU/Linux **3.2.0**, unstripped. All use interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
ldd reports no missing libraries. Nix-host preview, not portable-release ABI.
Hashes in `attempted-sha256.log` / `source-sha256.log`; CLI:
`9a11287ac3e413620f1a87e71350df5aa73de7ff1f28e9edfa695a0cbe2babe3`, helper:
`b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8`,
final attempted source:
`ea5868567028c3de89422aea3985640bbcd30ae9e7fb52a0a1b30f26231e8d74`.

### Confinement, cleanup and remaining limits

Both executions used private PID/network namespaces, read-only host filesystem,
private /tmp and only OUT writable, cleared environment, private HOME/all XDG,
PATH=/absent for Bun and the existing owned-bin PATH for CLI children. Collector
asserted loopback IFF_UP without changing host interfaces. Only synthetic owned
loopback fixture services, job helpers and enrollment state; no user jobs/state,
secrets, host services, public application traffic, fault exploitation or external
targets. Git fetch/ls-remote were source metadata operations before offline work.
No broader process/network trace was taken; confinement is not a counted-connect
trace claim.

The temporary harness's finally released the proxy, awaited its runner and both
stream collectors, stopped forwarding, restored registration, and outer finally
joined tracked subprocesses and removed private scratch. Both collector
`communicate()` calls returned, including outer stream EOF. However its explicit
post-success ECHILD/listener/scratch assertions were **not reached** because the
fixture failed; no completed teardown gate is claimed. Each bwrap invocation
returned and its private PID/network/tmpfs namespaces were destroyed, disposing
remaining namespace processes/sockets. Host `/proc/*/exe` check found no live OUT
executables. `artifact-cleanup.json` records removal of private store, build
binaries and HOME/XDG. Only inactive attempted source/patch, collector, safe
summaries and build/ABI/check/hash logs remain for t41; no raw auth/verification
codes or response payloads were retained. First-attempt logs are in `attempt-1/`.

Not verified: requested successful post-handler held-response stop boundary,
exact final stop streams/status/release/teardown gates, stalled shutdown before
reply, redelivery after any failure, or any wider delivery/shutdown guarantee.
No injected test was added or rerun; `1894db3` remains **historical injected/source
characterization**, not a substitute live pass. No unit/native/workspace/held/
release/install/PTY/platform matrix rerun. Production poll stays serial and
best-effort cleanup/5000 ms limits remain. **t41 independently verifies the
limited failed observation; this is not milestone closure.**

## Held-poll SIGTERM diagnostic continuation at `0182d29` — t41 parent verifies

Started clean at **`0182d2912ad16f3a341dfe2d2d3137bba18be0a6`**. Explicit
`git fetch --no-tags origin blood-rewrite` succeeded; `git merge --ff-only
origin/blood-rewrite` reported `Already up to date.` Read the incomplete section
above, retained `/tmp/ns-cli-poll-stop-t41.76aMK3` attempted patch/source/collector
and safe evidence, actual serial poll/deferred cleanup, `job_request`, HttpError,
Curl wrapper/C implementation, and CLI signal handler. **Only this evidence file
changes durably.** No production/provider/source, timeout, policy, dependency,
default, staging, commit, push, agent or goal changes.

### Scratch-only observer and collection changes

Private **0700** OUT: **`/tmp/ns-cli-poll-stop-cont-t41.nRGAs4`**. Reused the same
ordinary fixture, owned loopback forwarding listener, real authenticated server,
approved candidate-only configuration and completely buffered real **200** poll
with exactly `[fresh-approval-candidate]`. No cron/file source, replay/sentinel,
real credentials or user job. Scratch TypeScript is mounted read-only over the
original harness path **inside the namespace only**, preserving imports and the
existing workflow; checkout harness remains byte-identical to HEAD.

- Verify exactly one tracer child and its `/proc/PID/exe` against the owned CLI;
  send SIGTERM only to that owner. Require actual SIGTERM from fixture `si_pid`
  followed by completed `rt_sigreturn` in the trace, not kill success alone.
- Race handler observation with **nonthrowing** runner exit, then inspect the
  accumulated trace. Runner exit/release may precede observer scheduling. Remove
  the old assertion that the sequence must still end at poll after observation.
- Record request arrival, actual authenticated upstream status/body-buffering
  completion, fixture reply handoff, signal send, observer completion and runner
  exit/stream EOF as metadata-only events. Never record request/response bodies,
  headers, argv, environment or enrollment data. Candidate names/configuration
  are checked in memory only. A handoff means returning a Response from the
  fixture handler, **not proof of client receipt**.
- Always drain runner exit, both streams and held handler handoff before terminal
  assertions. Persist only exact allowlisted terminal strings; otherwise retain
  byte counts, not arbitrary terminal content. Finally restores registration,
  stops forwarding, joins tracked fixture processes and removes private scratch.
  Python subreaper cleanup runs even when the fixture fails, unlike the old
  collector's success-only cleanup gate.
- No native status instrumentation was used: both binaries are **uninstrumented**.
  Owner-only strace **6.19**, no `-f`, no read/write/send/recv/exec tracing:

  ```text
  /usr/bin/strace --kill-on-exit -ttt -T -o <private-scratch>/poll-stop.trace \
    -e trace=rt_sigreturn,clone,clone3,fork,vfork,poll,ppoll,select,pselect6,epoll_wait,epoll_pwait \
    -e signal=SIGTERM -- <owned-cli> <existing job-run arguments>
  ```

  Only fd/readiness/wait durations, signal metadata, thread creation and exit are
  captured. Trace is copied to OUT before scratch deletion. No payload logging,
  syscall fault injection or cancellation descriptor changes. Timing is
  **diagnostic**, never a wall-clock pass/fail threshold or a changed timeout.

### Exact observations — two complete diagnostics, not a universal stop claim

Three bounded fixture invocations total. **Attempt 1** exited **1** before this
probe: only the Blood paired-file prerequisite summary was emitted, no held-poll
trace/summary. Raw diagnostics were discarded; its precise prerequisite failure
is unknown. Collector nevertheless proved ECHILD, no remaining children/listeners
or scratch and no forced cleanup kills. Do not classify it as a poll result.

**Attempt 2**, retained in `attempt-2/`, used
`probe-handoff-after-handler.ts`: release the buffered poll after observing handler
return. Fixture/collector exit **0**; owner **308**, tracer **305**:

- Request arrival **trigger → claim → heartbeat → poll → release**. All five
  requests were forwarded with the original authentication to the real fixture;
  all five upstream statuses **200**, fully buffered, and handed off.
- SIGTERM send at relative **111.957 ms**, observer completion **1113.294 ms**,
  poll handoff **1113.382 ms**, release arrival **1118.775 ms**. Observer timestamps
  are not handler-execution timestamps. `releaseBeforeHandoff=false`.
- Trace: interrupted poll, SIGTERM/handler return, a subsequent **1000 ms** poll
  returning timeout, then socket readiness. Owner exit **0**. Successful terminal
  path plus the unchanged source mapping establishes an accepted poll on this
  execution: a failed request would propagate exit 2, not normal stopped output.
  Native Curl numeric status was not separately observed.
- Exact stdout **`{"ok":true,"code":"OK","data":{"stopped":true}}\n`**;
  exact stderr **empty**, both EOF. This is a proved successful stop for **this
  execution only**, not a general shutdown or delivery guarantee.

**Attempt 3**, top-level `verification.json` / `wait.trace`, used `probe.ts`:
explicitly keep the reply buffered until runner exit, then allow fixture handoff.
This is a controlled event gate, not an elapsed-time sleep or an assertion that
release must naturally follow handoff. Fixture/collector exit **0**; owner
**299**, tracer **296** (safe summary is authoritative):

- Same arrival sequence and five real upstream **200** statuses. The actual
  poll 200/candidate was buffered at relative **83.486 ms**, SIGTERM sent
  **83.706 ms**, handler observer finished **1085.753 ms** with response still held.
- Release arrived **5085.740 ms**, upstream release **200** buffered
  **5087.828 ms** and handed off **5087.870 ms**. Owner exit observed while poll
  still held **5094.449 ms**, then poll handler handoff **5094.501 ms**.
  **`releaseBeforeHandoff=true`**. Full collection continued through EOF/teardown.
- Exact owner **exit 2**, stdout **empty**, stderr exactly:

  ```text
  {"ok":false,"code":"OPERATION_FAILED","message":"Job coordinator request failed","exitCode":2}
  ```

  followed by exactly one newline. **Not stopped JSON and not a clean stop.**
- Trace timestamps: interrupted poll at **1798639857.521133**, actual SIGTERM
  **1798639857.522756**, `rt_sigreturn = -1 EINTR` **1798639857.522865**;
  subsequent poll waits **1000, 1000, 1000, 1000, 992 ms**, each returning
  timeout. Release's next request starts at **1798639862.522913**, owner exits
  **1798639862.531965**. This is a **5000 ms expiry-shaped wait**, not an observed
  immediate/early transport termination: the owner continued waiting after EINTR
  until the configured deadline interval. The exact underlying HttpError/Curl
  number was **not collected**; do not label it `CURLE_OPERATION_TIMEDOUT (28)`
  as an observed fact or infer cause solely from EINTR/result order.

Both complete probes: handler return from the correct sender observed while
reply held; exact config/approval bytes unchanged; candidate/sentinel results
absent, no start diagnostic, no extra heartbeat/poll. Owner trace has only the
existing **CLONE_THREAD** creation, no process fork/vfork/nonthread clone. Owner
and tracer `/proc` entries absent after reap; exit and both stream EOF awaited.
Collector reached **ECHILD**, no live/adopted children, no listeners, no fixture
scratch and **zero forced cleanup kills**. Adopted fixture children were reaped
with raw statuses **9, 0** in each complete run; do not call every fixture child
an exit-0 child. These are whole-fixture teardown facts, not state durability.

**Precise unresolved limit:** no early transport error was reproduced in these
complete runs. The old `0182d29` attempt has neither wait timing nor native status,
so its exit 2/release-before-handoff cannot retrospectively distinguish an early
transport failure from expiry delayed by observer scheduling. The broad catch in
`job_request` collapses HttpError/UTF-8/response validation into the same constant
failure. New metadata narrows this run's wait behavior, not the old run's cause.
No queue redelivery, state persistence, restart recovery or lease durability was
read back or proved; a successful release HTTP 200 is not such proof.

Source cross-check: `jobs_run.blood` still executes destructive poll synchronously
on the owner after the joined heartbeat, propagates request failure before trigger
parsing/admission, and defers child cleanup then one release attempt. `jobs.blood`
passes **5000 ms** unchanged and catches the HTTP error family broadly. The Curl
wrapper maps native **-2/-3/-4** to Input/Limit/UnexpectedResponse and other nonzero
codes to **HttpError.Transport { code }**; that numeric code does not survive
`job_request`. C still sets CURLOPT_TIMEOUT_MS, NOSIGNAL, existing TLS cancellation
slots/progress policy and calls `curl_easy_perform`; no signal-aware CLI transport
cancellation or new handler behavior was added. Thus neither observed EINTR nor
an upstream buffered 200 alone establishes which native result the owner received.

### Commands, ABI, gates and cleanup

Pinned offline Nix shell; Linux **x86_64**, Blood **0.0.23 #304e45c1**, store
**#ce5d0f30**, Clang **21.1.8**, Bun **1.4.2**, strace **6.19**, no target/CPU
changes. CLI/helper: dynamic ELF64 **PIE**, GNU/Linux **3.10.0**, CLI stripped,
helper unstripped. Bun: dynamic ELF64 **EXEC**, GNU/Linux **3.2.0**, unstripped.
All interpreters:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
ldd has no missing libraries. Nix-host preview, **not portable release ABI**.
CLI SHA256 **`9a11287ac3e413620f1a87e71350df5aa73de7ff1f28e9edfa695a0cbe2babe3`**;
helper **`b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8`**,
both identical to the preceding attempt. All source/tool/probe hashes retained
in `sha256.log`; ABI in `abi.log`. `probe.patch` dry-run applies to clean HEAD;
**do not apply it to production**, use only the namespace scratch-file mount.

| Gate | Exact result |
| --- | --- |
| Fresh standalone build; strict unchanged native helper compile | Both exit **0** (`build.log`, `helper.log`) |
| Strict TS preflight, immediate-handoff and final held-to-exit variants | Both exit **0** (`typecheck.log`, `typecheck-final.log`) |
| Python collector syntax | Exit **0** (`python-syntax.log`) |
| Complete diagnostic invocations | Two fixture/collector exits **0**, not two runner stop successes |
| ABI; codehygiene JSON | Exit **0**; hygiene findings retained/reviewed, not zero findings |
| Source/index scope; patch applicability; whitespace | Passed; only this evidence changes |

Reproduction from checkout root, fresh private OUT. Existing tools only; no
installation. Copy retained `run.py` and **one** retained probe variant into the
fresh OUT as `run.py` / `probe.ts` first (collector derives OUT from its own path):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
umask 077
OUT=$(mktemp -d /tmp/ns-cli-poll-stop-cont-t41.XXXXXX)
# Copy retained collector and chosen probe variant here before continuing.
/usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev /dev -- bash -c '
  set -eu; cd blood-client
  nix develop --offline path:. --command blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync" > "$1/build.log" 2>&1
  nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$1/job-fixture" > "$1/helper.log" 2>&1
' bash "$OUT"
/usr/bin/bwrap --unshare-net --bind / / \
  --ro-bind "$OUT/probe.ts" "$PWD/blood-client/interop/cli-server.ts" --proc /proc --dev /dev -- \
  nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --ro-bind "$OUT/probe.ts" "$PWD/blood-client/interop/cli-server.ts" \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev -- \
  /usr/bin/python3 "$OUT/run.py"
# Gate inspection (also ran network-disabled):
# nix develop --offline path:./blood-client --command bash -c '
#   uname -sm; blood --version; clang --version; "$1" --version; /usr/bin/strace --version
#   for artifact in "$2/nanosync" "$2/job-fixture" "$1"; do file "$artifact"; readelf -h -l -n "$artifact"; ldd "$artifact"; done
# ' bash "$BUN" "$OUT"
# nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$OUT/probe.ts" "$OUT/run.py" --json

git diff --quiet HEAD -- blood-client/cli blood-client/http blood-client/http-curl blood-client/interop packages bun.lock blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
```

All application runtime invocations confined to owned PID/network namespaces,
read-only host filesystem, private /tmp, only OUT writable; cleared environment,
private HOME/XDG, PATH=/absent for Bun and existing owned-bin-only CLI child PATH.
Loopback IFF_UP was asserted, no host interface/settings changed. No public app
network, host credentials, external targets or new dependencies. Each namespace
was destroyed after collector return. Guards did not expire. No argv/env/header
or arbitrary payload logging; raw fixture stderr discarded in memory.

After gates, verified no host `/proc/*/exe` under OUT; removed private store,
CLI/helper executables and HOME/XDG. `artifact-cleanup.json` records completion.
Only inert probes/patch, collector, safe summaries/wait traces and gate logs remain;
original `76aMK3` evidence untouched. Parent t41 can remove new OUT after review:
`rm -rf -- /tmp/ns-cli-poll-stop-cont-t41.nRGAs4`.
Hygiene **0.5.0** advertises **0.8.0**; no update. Existing harness nesting/layout
and scratch metadata-line findings were reviewed, not refactored for this probe.

**Narrow next test/fix recommendation:** retain the collector's nonthrowing exit
race and full drain/cleanup; do not restore the poll-only post-handler assertion.
If exact native attribution is required, separately review a tiny disposable-only
numeric Curl-result probe (request ordinal + code, no payload) paired with this
wait trace; no production/provider logging or timeout/policy change. Do not change
runner error/stop semantics based on the old result order. Broader unit/native,
workspace, held-mode regression, install/release/PTY, arm64/macOS and durability
matrices were **not rerun**. **Parent t41 independently verifies; no parity or
milestone closure is claimed.**

## Numeric held-poll Curl attribution at `e802450` — diagnostic/control only

Started clean at **`e8024505966fa5b1721b90147f7fef89c8f14841`**; explicit
`git fetch --no-tags origin blood-rewrite` succeeded and
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.` HEAD and
origin matched. Read the preceding result and retained
`/tmp/ns-cli-poll-stop-cont-t41.nRGAs4` collectors and both complete results.
**Only this evidence document changes durably.** No runtime/provider/fixture,
limits/defaults, dependencies, agents, staging, commits, pushes or goals changed.
**t41 verifies before any push; this is not ordinary parity or milestone closure.**

Private **0700** OUT: **`/tmp/ns-cli-curl-code-t41.5GrmKj`**. Exactly **two** live
diagnostic invocations, both fixture/collector exit **0**, no guard expiry or live
retry: `held/` keeps the real buffered poll reply held through owner exit;
`control/` hands it off after observing the actual SIGTERM handler return. The
retained scratch TypeScript variants differ from their preceding counterparts
only by the target preload argument and diagnostic build label. Ordinary checkout
fixtures remain byte-identical; the scratch file is mounted read-only over the
harness path only inside each owned namespace.

### What the observer actually measures

Fresh cached/offline standalone build has the same CLI/helper hashes as the prior
runs. CLI dynamically imports **`curl_easy_perform@CURL_OPENSSL_4`**. Scratch
`observer.c` plus `observer.map` export only that versioned symbol; exact C ABI is
`CURLcode curl_easy_perform(CURL *)`, built against the pinned shell's Curl header.
At constructor time `dlsym(RTLD_NEXT, "curl_easy_perform")` must equal
`dlvsym(RTLD_NEXT, "curl_easy_perform", "CURL_OPENSSL_4")`, and `dladdr` must name:

```text
/nix/store/36alc2mwna4nzf6djdj2hvh4w4r3cai5-curl-8.22.0/lib/libcurl.so.4
```

This is Curl **8.22.0**, SHA256
**`61fb609b10a81c7eae2c4e67ede6afb2994301a6637a09db59488995d62980fc`**;
real file is `libcurl.so.4.8.0`. The wrapper calls the resolved implementation
**once**, with the same handle, returns its unchanged numeric result and preserves
its returned errno. It records only completion ordinal + integer code in a fixed
**16-entry** process-local array. No replacement Curl operation, callback, timeout,
retry, signal handler, request or cancellation policy. Persistence happens in the
process destructor, **after requests**, in one bounded write, not between poll and
release. Constructor creates the intended private `curl-results.txt` with
O_EXCL/O_NOFOLLOW/O_CLOEXEC, mode **0600**, verifying regular file/owner/single link.
Resolution, capacity or artifact failure exits **126** and invalidates the run;
neither run did so. Diagnostic overhead exists; no timing-neutrality or ordinary
uninstrumented parity claim is made.

The existing owner-only strace command is unchanged except for this target-only
addition before `-- <owned-cli>`:

```text
-E LD_PRELOAD=<mode-directory>/curl-observer.so
```

This sets preload on the single tracee, **not** Bun, the server, enrollment,
trigger CLI, tracer or collector. The constructor removes LD_PRELOAD from the
owner environment so it cannot propagate to subsequently executed children.
`/proc` verifies the tracer has exactly one child with the expected owned CLI
executable before sending SIGTERM. No process fork/vfork/nonthread clone appears;
the existing heartbeat worker is a thread in that same process. Trace remains
no-`-f`, restricted to the preceding readiness/wait/thread/signal allowlist; it
does not trace function arguments, reads/writes, exec, network payloads or memory.
No payload, URL, argv/environment, header, token or cryptographic material is
captured by the numeric observer. Only the existing safe metadata/terminal
allowlist leaves fixture memory.

### Exact attribution and terminal comparison

Both fixture ledgers are exactly **trigger → claim → heartbeat → poll → release**,
with real authenticated upstream **200**, fully buffered, for each action. Trigger
runs separately **before** the instrumented owner starts; it has **no ordinal**.
The owner claims once, joins its heartbeat worker before synchronous poll, then
performs the deferred single release. Thus exactly four numeric records and the
unchanged serial/joined source establish this mapping, not HTTP 200 alone:

| Real perform completion ordinal / owner action | Held through exit (`held/`) | Post-handler handoff (`control/`) |
| --- | --- | --- |
| 1 / claim | **0** | **0** |
| 2 / joined heartbeat | **0** | **0** |
| 3 / destructive poll | **28** | **0** |
| 4 / deferred release | **0** | **0** |

Here **28 is directly observed `CURLE_OPERATION_TIMEDOUT`**, and **0 is directly
observed `CURLE_OK`**, from the actual pinned implementation. These are native Curl
results, not HTTP statuses or later wrapper/getinfo/parse results. The observer
records returns, not entry timestamps. Action alignment uses the full fixture
ledger plus source order; no URL/handle/thread identity logging is needed.

- **Held:** owner **307**, tracer **304**. Real poll body buffered at relative
  **81.648 ms**, SIGTERM sent **82.041 ms**, handler observer finished
  **1084.157 ms** while held. Release arrived **5084.018 ms**, handed off
  **5085.821 ms**; owner exit observed **5091.853 ms** while poll still held;
  only then poll fixture handoff **5091.927 ms**. `releaseBeforeHandoff=true`.
  Exact owner **exit 2**, stdout **empty**, stderr exactly
  `{"ok":false,"code":"OPERATION_FAILED","message":"Job coordinator request failed","exitCode":2}\n`.
  Not stopped JSON. Trace shows actual SIGTERM from fixture pid 3 and
  `rt_sigreturn = -1 EINTR`, then waits **1000, 1000, 1000, 1000, 992 ms**, all
  timeouts, then release. Native **28** now closes attribution for **this new
  held-through-exit execution**; no early termination is observed.
- **Control:** owner **305**, tracer **302**. Poll buffered **74.221 ms**, SIGTERM
  **74.570 ms**, observer finished **1075.524 ms**, fixture poll handoff
  **1075.571 ms**, release arrived **1081.055 ms**. `releaseBeforeHandoff=false`.
  Native poll **0** and exact owner **exit 0**, stdout exactly
  `{"ok":true,"code":"OK","data":{"stopped":true}}\n`, stderr **empty**.
  Trace shows handler return, one 1000 ms timeout, then socket readiness. Handoff
  alone would not prove client success; the returned native 0 and exact terminal
  path supply that additional observation.

Times are diagnostic metadata, **not pass/fail deadlines**. Both complete streams
reach EOF; correct-sender handler return, unchanged exact config/approval,
candidate/sentinel absence, no job start, no extra heartbeat/poll and owner/tracer
absence after reap are asserted. `verify.py` independently asserts all four exact
numeric pairs, event ordering, all five upstream statuses, trace signal/exit and
thread-only creation, numeric file shape/mode and cleanup. It compares exact
terminal strings/status to the preceding held result and `attempt-2/` control;
**both match** (`numeric-verification.json`, `verify.log`).

**Known vs unknown:** the new held run returned **28**, the new control **0**.
The preceding uninstrumented runs' native numbers remain **unknown**; matching
terminal output does not retroactively measure them. The original incomplete
`0182d29` result still cannot distinguish early failure from expiry. This closes
one native-attribution gap only, not a delivery, persistence or stop-policy gap.

### Reproduction, ABI and gates

Retained sources, compiler flags, collectors and safe artifacts are in OUT.
`reproduce.sh` consolidates the commands below; **syntax checked, not executed as
a third live run**. Its constituent build, typecheck, preload, fixture and numeric
verification operations were executed as described above. It requires the retained
prior result directory for exact historical-terminal comparison and fails closed
on missing cached inputs/tools. From this same checkout/revision:

```sh
umask 077
BASE=/tmp/ns-cli-curl-code-t41.5GrmKj
sha256sum "$BASE/observer.c" "$BASE/observer.map" "$BASE/reproduce.sh"
# Expected hashes, respectively:
# 67b1a24a35e459623109065ff3c13471e5f425058ab493f4f58d7c6a165f9179
# 0633a2d75b9a6a406f73b2230c49cff451bd1350a864e11963cd16bae3b0218a
# b77d55f04d6e637004a75313f3cd2da48d6a7cb0f660363830ff4e1e8fe3f743
OUT=$(mktemp -d /tmp/ns-cli-curl-code-t41.XXXXXX)
/bin/bash "$BASE/reproduce.sh" "$OUT"
# After numeric/ledger/terminal/cleanup review, remove owned build artifacts:
cp "$BASE/cleanup.py" "$OUT/cleanup.py"
/usr/bin/python3 "$OUT/cleanup.py"
```

The retained reproduction pins Blood/Bun/Curl paths, sets
BLOOD_OFFLINE=1/BLOOD_DAEMON=0, builds in the local Nix dev shell offline, and uses
only existing dependencies. Exact observer compile:

```sh
clang -Wall -Wextra -Werror -O2 -fPIC -shared "$OUT/observer.c" \
  -Wl,--version-script="$OUT/observer.map" -Wl,-z,relro,-z,now \
  -DPINNED_CURL=\"/nix/store/36alc2mwna4nzf6djdj2hvh4w4r3cai5-curl-8.22.0/lib/libcurl.so.4\" \
  -DRESULT_PATH=\"$OUT/$mode/curl-results.txt\" -ldl \
  -o "$OUT/$mode/curl-observer.so"
```

CLI/helper fresh builds, both strict observer builds, both strict TypeScript
checks, Python AST parsing, exact numeric/ledger/prior-terminal/cleanup verifier,
ABI/linkage collection, shell syntax, source/index scope and whitespace checks
all exit **0**. Codehygiene exits **0**: no observer/cleanup findings; a verifier
layout finding and existing scratch harness density/nesting findings remain,
not behavior changes. Two **check-shell launches**, not live fixtures, initially
failed on read-only Nix cache lock and then read-only `/tmp/nix-shell.*` creation.
Final checks passed with **XDG_CACHE_HOME and TMPDIR under writable private OUT**,
keeping the host read-only; no safeguard was relaxed. The consolidated reproduction
uses these private locations from the start. No tool install/update.

ABI remains Linux **x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**,
Clang **21.1.8**, Bun **1.4.2**, strace **6.19**. No CPU/target override. CLI/helper
ELF64 dynamic PIE, GNU/Linux **3.10.0**; Bun ELF64 dynamic EXEC, GNU/Linux
**3.2.0**; observer ELF64 shared objects. Same Nix glibc **2.44-25** interpreter
as above; ldd has no missing libraries. This is a **Nix-host preview**, not
portable release ABI. CLI hash remains
`9a11287ac3e413620f1a87e71350df5aa73de7ff1f28e9edfa695a0cbe2babe3`, helper
`b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8`.
Observer build hashes differ only as separately compiled diagnostic artifacts
with different intended output paths; hashes/ABI are retained in `sha256.log`,
`source-sha256-final.log`, `linkage.log`, `abi.log`.

### Cleanup and next safe conditional semantics

Both live runs use owned private PID/network namespaces, loopback IFF_UP asserted,
read-only host filesystem, private `/tmp`, only OUT writable, cleared application
environment, private HOME/all XDG and existing owned-bin-only child PATH. No host
services/configuration/interfaces, user jobs/state, real credentials or external
application targets. Existing authenticated loopback fixture and event barriers,
real unchanged **5000 ms** request limit, unchanged TLS/progress/cancellation
policy. Outer guard stays **120 s TERM / 15 s KILL**, never reached. Constructor
resolution/open and in-memory bookkeeping are observation overhead only; no
sleep, signal injection beyond the requested owner SIGTERM or forced transport
fault. No production preload/default or host loader configuration.

Each collector reaches **ECHILD**, no children/listeners/fixture scratch and
**zero forced cleanup kills**. Adopted whole-fixture children have raw statuses
**9, 0**, not all exit-0 children. Namespace teardown completes. Host `/proc/*/exe`
check finds no live OUT executable. `artifact-cleanup.json` proves removal of the
private Blood store, every CLI/helper/preload binary, HOME/XDG, private Nix cache
and temp. Only inactive source/scripts, numeric-only files, safe summaries/traces
and gate/hash logs remain. Prior retained evidence is untouched. t41 can remove
new OUT after independent review with
`rm -rf -- /tmp/ns-cli-curl-code-t41.5GrmKj`.

**Conditional next step, not an implemented fix:** if changing stop/error behavior
is requested, first decide destructive-poll ownership/loss semantics for a
successful native-0 reply received after stop versus a native-28 failure with a
server-dequeued batch. Preserve fresh approval/parse precedence, unconditional
worker join, child cleanup, one deferred release and exact failure outputs unless
an explicitly reviewed policy changes them. Do not silently convert native 28 to
clean stopped output, retry/replay the consumed batch, or discard a successful
batch based only on SIGTERM/EINTR. Release **200** is not queue redelivery, durable
state or lease-recovery proof; none was read back here. No broader parity,
unit/native/workspace/held-mode regression, PTY/install/release/platform or
persistence matrix rerun. **t41 independently verifies before push.**

## Unchanged Bun held-poll stop baseline at `5d9e61e` — t41 independently verifies

Started clean at **`5d9e61e79b0c946cca2a2ff8b0bc430748b8b30d`**. Explicit
`git fetch --no-tags origin blood-rewrite` succeeded; `git merge --ff-only
origin/blood-rewrite` returned `Already up to date.` HEAD and origin matched.
Read `e802450`/`5d9e61e`, the retained
`/tmp/ns-cli-poll-stop-cont-t41.nRGAs4` probes/collector and the numeric Curl
held/control evidence. **Only this backlog evidence changes durably.** No
runtime/provider/fixture, timeout/system wiring, dependencies, defaults,
milestones, agents, goals, staging, commit or push changes. **Independent t41
verification remains pending; no parity gate closes.**

### One owned baseline execution, not a new runtime result

Private **0700 OUT `/tmp/ns-cli-bun-held-t41.irK8xN`**. Reused the retained
scratch-only forwarding/event/drain collector, mounted read-only over
`blood-client/interop/cli-server.ts` **inside the namespace only**. Trimmed the
ordinary prerequisites to normal owned server init/vault creation, real pending
registration → owner approval → real approved registration, one connection and
one approved manual candidate. No ordinary paired/file/cron/sentinel runs.
Built the unchanged Blood CLI solely to host/setup the same normal server and
built the unchanged helper as the approved candidate command; the **only runner
under characterization is pinned Bun running actual `packages/cli/src/main.ts`**.
`git diff --quiet fe20891 -- packages bun.lock` passes, including unchanged
`main.ts`, `jobs.ts`, client and registration/auth code.

Original real synthetic registration token/device/server identity is preserved;
only that disposable registration's base URL is temporarily directed to the
owned IPv4 loopback forwarding listener, then restored in `finally`. Headers and
body are forwarded unchanged to the real authenticated server, redirect disabled.
An in-memory boolean assertion checks every forwarded Authorization value equals
that real registration's token; no synthetic bypass token, auth/provider patch or
credential logging. Exact source YAML and approval bytes are asserted before
signal and after EOF. There are no cron/file sources or already-running jobs.

Exactly **one live invocation**, fixture/collector **exit 0**, safety guard not
reached. Before signaling, the real server has returned **200**, its complete
body has been buffered and checked in memory to contain exactly
`[fresh-approval-candidate]`; its reply is deliberately withheld. Require the
tracer to have exactly one child, verify `/proc/OWNER/exe` equals pinned Bun and
verify its entire expected baseline command in memory without logging argv.
Send **SIGTERM only to owned owner 60**, not tracer **57**, server or any process
group. Owner-only, no-`-f`, payload-free strace remains:

```text
/usr/bin/strace --kill-on-exit -ttt -T -o <private-scratch>/poll-stop.trace \
  -e trace=rt_sigreturn,clone,clone3,fork,vfork,poll,ppoll,select,pselect6,epoll_wait,epoll_pwait \
  -e signal=SIGTERM -- <pinned-bun> <unchanged-main.ts> <existing-job-run-arguments>
```

No exec/read/write/send/recv/headers/environment/body capture, preload, fault
injection or new sleeps. The runner-exit race is nonthrowing after the buffer
barrier; collection does **not** assert that release must wait for fixture
handoff. The withheld response is released only after runner exit. Always join
runner, both stream EOFs and handler handoff before final terminal assertions.
Only exact allowlisted terminal strings escape fixture memory; other content
would be byte counts and a failed characterization, not guessed output.

### Exact observed outcome and order

- Request arrival: **trigger → claim → heartbeat → poll → release**. All five
  real upstream statuses **200**, fully buffered. Trigger runs separately before
  the traced owner. No second poll or heartbeat, no child start diagnostic.
- Event order: **poll 200/candidate buffered → SIGTERM send → release arrival →
  release 200 buffered → release fixture handoff → signal observer completion →
  owner exit observed while poll still withheld → poll fixture handoff → exit
  and both streams EOF**. `releaseBeforeHandoff=true`, `heldAtObservation=true`.
  No poll-only post-signal assertion discarded the early release/exit evidence.
- Trace explicitly records `SIGTERM`, `SI_USER`, sender **fixture pid 3**, then
  `rt_sigreturn = -1 EINTR`, and **`+++ exited with 0 +++`**. Six owner-created
  clones are all **CLONE_THREAD**; no owner fork/vfork/nonthread clone. This is
  kernel signal delivery/trampoline return, **not direct observation of the JS
  abort listener or precise fetch cancellation internals**. No speed/latency
  threshold, ordering-by-duration assertion or timing guarantee is claimed.
- Exact owner **exit 0**, stdout exactly
  **`{"ok":true,"code":"OK","data":{"stopped":true}}\n`**, stderr **empty**,
  both EOF. Candidate and sentinel result paths absent (sentinel not configured),
  no start diagnostic; exact config/approval bytes unchanged. Owner/tracer absent
  after reap. Fixture stderr **533 bytes** discarded, no assertion errors,
  source locations or unexpected stdout lines; this is not runner stderr.

`verification.json`, `wait.trace`, `cleanup.json` retain the full safe result.
Offline `verify.py` asserts exact terminal/status, signal metadata, event order,
all five 200s, thread-only creation and cleanup, and compares historical terminal
outcomes. Collection/verification pass; no fixture guard failure was observed.

| Bounded observation | Poll reply disposition | Exact owner result |
| --- | --- | --- |
| **This unchanged Bun baseline** | Buffered through exit; release before handoff | **0**, exact stopped JSON, empty stderr |
| **Previously recorded Blood held (`5d9e61e` evidence)** | Buffered through exit; release before handoff; measured native poll **28** | **2**, empty stdout, exact `{"ok":false,"code":"OPERATION_FAILED","message":"Job coordinator request failed","exitCode":2}\n` stderr |
| **Previously recorded Blood control** | Handoff after observed signal return; measured native poll **0** | **0**, same stopped JSON and empty stderr as Bun |

The two Blood rows are **historical, not rerun or changed by this task**; their
native numbers are measured only in those prior instrumented executions. No Curl
number applies to this Bun run. Source corroboration: unchanged Bun `runJobs`
passes the signal into the poll, suppresses its caught error when the signal is
aborted, then stops/joins children and attempts release without that signal.
This supports the observed stop-dominant terminal path, **not** an observation of
the precise rejected fetch error, abort mechanism or universal error suppression
policy. There were no live children here, so no new kill/reap-under-load proof.

A **held successful upstream response** is not an unsolicited lost-response
experiment: this fixture deliberately withheld handoff until after exit. Its
post-exit Response construction is not evidence that the owner received or
accepted the batch. Server-side successful selection/consumption and candidate
absence are observed; durable queue state, redelivery after error, restart
recovery and lease persistence were **not read back or proved**. In particular,
release **200** does not prove any of those properties. No retry/replay was made.

### Exact offline workflow, ABI and cleanup

Fresh offline standalone/helper builds, strict namespace-mounted TypeScript
check, Python syntax checks, one live invocation, offline exact verifier,
ABI/linkage collection, shell syntax and protected-source/index/whitespace checks
all exit **0**. No installs or new tools. `reproduce.sh` retains the exact build,
mount, typecheck, runtime and ABI commands, pinned paths and revision guard;
**syntax checked, not executed as another live run**. To reproduce separately at
this revision from the same checkout (requires retained historical evidence):

```sh
umask 077
BASE=/tmp/ns-cli-bun-held-t41.irK8xN
OUT=$(mktemp -d /tmp/ns-cli-bun-held-t41.XXXXXX)
/bin/bash "$BASE/reproduce.sh" "$OUT"
# Only after reviewing that new result:
cp "$BASE/cleanup.py" "$OUT/cleanup.py"
/usr/bin/python3 "$OUT/cleanup.py"
```

Build commands use network-disabled bwrap and `nix develop --offline path:.`
inside `blood-client`: `blood --db "$OUT/store" build nanosync_cli.main -o
"$OUT/nanosync"` and `clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o
"$OUT/job-fixture"`. Runtime uses `nix develop --offline path:./blood-client` →
bwrap **private PID/network namespaces, read-only host filesystem, private /tmp,
only OUT writable**, loopback IFF_UP asserted, cleared application environment,
private HOME/all XDG and PATH=/absent; child PATH contains only owned binaries.
The **120 s TERM / 15 s KILL** outer cap is a bounded safety guard, not a latency
assertion, and did not fire. No host interfaces/settings/services or public app
networking. Git fetch above was source metadata only.

ABI: Linux **x86_64**, Blood **0.0.23 #304e45c1**, store **#ce5d0f30**, Clang
**21.1.8**, Bun **1.4.2**, strace **6.19**, no target/CPU override. CLI/helper
are dynamic ELF64 **PIE**, GNU/Linux **3.10.0** (CLI stripped, helper unstripped);
Bun is dynamic ELF64 **EXEC**, GNU/Linux **3.2.0**, unstripped, build ID
`5afca2666bfab8605a934f1b6231dacae0518a5f`. Interpreter for all three:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
ldd has no missing libraries. **Nix-host preview, not portable release ABI.**
CLI/helper hashes remain respectively
`9a11287ac3e413620f1a87e71350df5aa73de7ff1f28e9edfa695a0cbe2babe3` /
`b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8`;
pinned Bun SHA256
`ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
Source/probe/script hashes and full ABI are in `sha256.log`,
`scripts-sha256.log`, `abi.log`.

Collector reaches **ECHILD**, no adopted children, forced kills, remaining
children/listeners or fixture scratch. Namespace teardown completed. Host
`/proc/*/exe` check found no live OUT executable. `cleanup.py` removed private
store, HOME/XDG, CLI/helper binaries; `artifact-cleanup.json` records it. Retain
only inert scripts, safe summaries/traces and check/hash logs for t41; remove
this exact OUT after independent review with
`rm -rf -- /tmp/ns-cli-bun-held-t41.irK8xN`. Earlier retained evidence untouched.
Codehygiene JSON exits 0; reused scratch density/nesting and verifier layout
findings reviewed, not a zero-findings claim or reason to rewrite this probe.
Hygiene 0.5.0 advertises 0.8.0; no tool update.

**Precise pending user decision:** should a signal-interrupted destructive poll
use Bun's clean stop acknowledgment **even when the server has already consumed
the batch but no response was accepted**, explicitly accepting that uncertain/
discarded delivery, or retain Blood's visible transport failure in that case?
Separately specify the disposition and parse/fresh-approval precedence for a
successful reply actually accepted after stop. This evidence supplies the
baseline comparison, **not authorization to implement either policy**. Recommend
keeping current semantics until that bounded ownership/error-precedence decision
is explicit; any approved change must distinguish cancellation-related failure
from unrelated transport/parse/approval failures, preserve joins/child cleanup
and one deferred release, and specify exact outputs. **Do not blanket-suppress
post-signal errors or retry/replay a destructively consumed batch.** No provider,
timeout or system fix is implied. Broader unit/native/workspace, original held
modes, PTY/install/release/platform and persistence matrices were not rerun.
**t41 independently verifies; no runtime change or milestone closure claimed.**

## Absent absolute executable at `6927bac` — bounded ordinary paired CLI observation

**PASS for this observation; independent t41 verification pending. No runtime or
output change, no general failure-parity closure.**

### Scope and source contract

Started clean at `6927bac60e37a991cf48e917b04e72ac9b95bcf0`. Fetched origin;
`git merge --ff-only origin/blood-rewrite` reports already up to date, and both
revisions match. An initial ff-only attempt against `origin/main` refused the
divergent history without changing HEAD or files; that is not this branch's
upstream. No rebase/reset, staging, commit, push, agents or goals.

Read unchanged `fe20891` `packages/cli/src/jobs.ts` (whole file) and current
`cli/jobs.c` launch plus `cli/jobs_run.blood` admission/launch. `git diff --quiet
fe20891 -- packages bun.lock` passes. Legacy `execute` invokes detached Node
`spawn`, attaches error/close handlers, registers the child and reports Started.
Blood passes NUL-separated argv to `nanosync_cli_job_start`; `posix_spawnp`
returns an errno, and `launch_job` reports a negative result without inserting a
RunningJob or reporting Started/exit. Neither path's code was changed. In
particular, Blood must not invent a reaped RunningJob for an unsuccessful spawn.
The legacy `-2` below is an actual Bun close diagnostic, not proof that a user
executable ran or a real child exited with that status.

Only `interop/cli-server.ts` and this evidence change. New opt-in
**`--missing-executable`** reuses each ordinary paired Blood/Bun enrollment,
binding, native harmless helper, approval, CLI trigger and runner setup, after
its existing file gates and clean stop. Defaults and other options are unchanged.
For each implementation, approve exactly two jobs and enqueue in this order
before starting the ordinary JSON/non-interactive runner:

- `missing`: `[<owned-file-root>/owned-absent-executable,
  "owned-normal-argument"]` — absolute path, normal literal argument; `lstat`
  asserts ENOENT before/after. The executable is never created.
- `after-missing`: `[<owned-bin>/fixture-job, "after-missing-result"]` — unchanged
  helper writes exactly `after-missing:manual:` to an exclusive owned result file.

These are fixed synthetic suffixes/arguments under a fresh private fixture, not
configurable execution input. No shell, executable-creation attack, symlink
case, real user job, arbitrary environment/secret log, or host service/state.
Existing ordinary prerequisites also run; this option adds only the two jobs.

### Exact observed messages, progress and primary status

Final scratch: `/tmp/ns-cli-server-UBgsVm`. Both approved manual triggers were
queued in order; the distinct second trigger **ran, not abandoned**, and its
result was read only after `Job after-missing exited with code 0\n`. Readiness
races that diagnostic against actual runner exit; there is no sleep, polling
absence window or latency assertion. Both runners were still live at completion,
then received SIGTERM. Both joined with **exit 0, signal null**, both streams
reached EOF, and both stdout streams were exactly:

```json
{"ok":true,"code":"OK","data":{"stopped":true}}
```

Including one terminating newline; this primary success acknowledges runner stop,
**not successful launch of the absent executable**. Actual stderr, including
terminating newlines, was:

Blood:
```text
Job missing failed to start (errno 2)
Started job after-missing (manual)
Job after-missing exited with code 0
```

Bun 1.4.2:
```text
Started job missing (manual)
Job missing failed to start: ENOENT: no such file or directory, posix_spawn '/tmp/ns-cli-server-UBgsVm/bun-file-root/owned-absent-executable'
Job missing exited with code -2
Started job after-missing (manual)
Job after-missing exited with code 0
```

Fixture asserts the exact diagnostic multiset (not cross-job callback timing),
exact stdout/status/signal/result and executable absence; summaries preserve
actual message order. No Blood missing-job Started/exit line is accepted, and no
Bun failure is filtered out. This certifies one Linux ENOENT case only, not all
spawn errors, other Bun versions, text mode, arbitrary argv, cron/file failure,
blocked I/O, delivery atomicity or exact batch placement.

### Pinned offline gates, ABI and reproduction

Private 0700 retained OUT: **`/tmp/ns-cli-missing-executable.32qTyZ`**. Fresh private
Blood store and fresh helper, no target/CPU override or dependency installation.
All build/check/ABI/hygiene commands ran behind network-disabled bwrap. Prefix
these commands with `/usr/bin/bwrap --unshare-net --bind / / --proc /proc --dev
/dev --` (build in a shell so its `cd` is inside the prefix):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-cli-missing-executable.32qTyZ
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command clang -Wall -Wextra -Werror -O2 blood-client/interop/job-fixture.c -o "$OUT/job-fixture"
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
```

Exact final live command, from checkout root (not under the preceding prefix):

```sh
/usr/bin/timeout --signal=TERM --kill-after=15s 120s \
  nix develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  -- /usr/bin/python3 "$OUT/run.py"
/usr/bin/python3 "$OUT/verify.py"
```

The outer timeout is only a safety guard; it did not fire. `run.py` clears the
payload environment, asserts isolated loopback already up, sets private HOME/XDG
and PATH=/absent, enables a child-subreaper, and invokes payload-free process/
connect strace on **`$BUN blood-client/interop/cli-server.ts $OUT/nanosync
$OUT/job-fixture --missing-executable`**. Host filesystem is read-only except
owned OUT; /tmp, PID and network namespaces are private. Initial two collector
preflights tried to set already-up isolated loopback flags and received EPERM;
no runner launched. Removed that unnecessary setter in favor of an assertion;
no privilege escalation or host network modification. First live observation
then passed; final assertion-strengthened source passed a second live invocation.
`first-*` artifacts retain the initial observation; `live.json` is final.

Build, strict helper compile, strict TS, final collector and exact offline
verifier all exit 0. Logs: `build.log`, `helper.log`, `tsc.log`, `status.json`,
`live.json`, `verification.json`, `cleanup.json`, `process.trace`. Unrelated raw
fixture stderr was drained but not retained (2151 bytes); safe allowlisted
summaries and final success flag are retained, not arbitrary credentials/logs.
Existing paired file assertions passed for both implementations.
Codehygiene invocation exits 0; existing dense option-header style and disposable
collector line-density findings reviewed, no new-case body finding, no unrelated
refactor. Installed 0.5.0 advertises 0.8.0; no update. No Blood source changed,
so Blood unit/check/lint suites were not rerun; the production entry was built.

`abi.log`: Linux x86_64; Blood **0.0.23 #304e45c1**, store **#ce5d0f30**;
Clang **21.1.8**; Bun **1.4.2**. CLI/helper dynamic ELF64 x86-64 PIE, GNU/Linux
ABI **3.10.0**, CLI stripped/helper unstripped; Bun dynamic ELF64 EXEC, ABI
**3.2.0**, unstripped. All use interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
`ldd` has no missing libraries. Nix-host preview, not portable release certification.
SHA-256 (`sha256.log` also covers lockfiles/helper source/collector):

- CLI: `9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e`.
- Helper: `b4f97741193a4f8daa627566c92c3a5e4e1fcf6935889c7e28d098dc6442cab8`.
- Bun: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
- Final fixture: `6e59bf5b638acea3db72e235bb34c4115c8272703a24740059c54796a526cfbd`.

### Cleanup and limits

Verifier checks all **88** INET connect attempts are IPv4 **127.0.0.1**, ports
**41223, 43065, 44887, 45071**; only owned synthetic services. All tracked runner/
server children are joined. Collector reaches ECHILD, no remaining children,
fixture scratch or TCP/TCP6 listeners. Its adopted/reaped ordinary prerequisite
orphans are **389 (raw status 9)** and **398 (raw status 0)**; these are not
missing-executable children, and no such child is invented. Namespace exits.
Host /proc executable-link check found no live OUT executable.
`artifact-cleanup.json` records removal of private Blood store, CLI/helper and
HOME/XDG; retain only inert scripts, synthetic evidence and gate/hash logs for
t41. Rebuild above before rerunning; collector derives OUT from its own path.
After review, remove only this exact OUT. Preexisting dependencies and evidence
were left alone.

Final gates: `git diff --check`, empty staged diff, unchanged `packages bun.lock`
versus `fe20891`, unchanged production Blood/native/helper/flake sources, and
only fixture/evidence changes. Not rerun: unrelated opt-ins, full unit/workspace,
PTY/install/release/platform matrices. **No runtime policy/output fix is proposed;
t41 independently verifies this bounded fixture and retained OUT.**
