# Paused attached removal — reconstructed local seed

Base: clean `16a01e0`, Linux x86-64. **Passed bounded paired ordinary-daemon check and one independent coordinator replay.** The coordinator checked the fixture and binary hashes and observed strict TS, ABI, kernel-isolation and attached-removal pass labels. No independent rebuild or broader rerun. No enrollment/hydration, live server/auth, active removal or lease-split claim. No runtime/source behavior, dependency, pin or default changes; scheduler fixture untouched. No broad suites, agents, goals, mobile, installation, staging, commit or push.

## Fixture and oracle

`interop/daemon-attached-removal.ts` is a separate 163-line opt-in TS fixture. It uses the permanent `daemonRequest` client and minimal readiness/exit code matching the existing scheduler helper. Each ordinary CLI starts `client daemon --json --non-interactive`: legacy via pinned Bun/main.ts, Blood via the freshly built **normal CLI copied into a standalone prefix**, not the preview or scheduler host. Both run outside the checkout.

Each has independent disposable 0700 state, 0600 correctly shaped private registrations, keys, bindings and markers: two disjoint roots attached to selected registration plus a third attached control registration/root. Distinct harmless plaintext and one known `chunks/fixture` artifact per replica are seeded locally. Every schedule entry is paused with null success **before startup**. No sync/resume/test RPC is issued. These are reconstructed records, not remote-issued identities or proof of enrollment/hydration.

Assertions for each daemon:

- Exact normal nonforce refusal: `CONNECTION_IN_USE`, `Vaults remain attached; disconnect them or explicitly use --force`, exit 2. Whole regular-file inventory, bytes and permissions unchanged, as at startup.
- Exact forced result `{serverId: selected, removed: true, remotelyRevoked: false}`. Only selected registration, two bindings, markers, known chunk trees and selected schedule entries disappear. Whole remaining file inventory/hash/mode comparison preserves all plaintext, all three key files, unrelated registration/binding/marker/cache and control schedule entry. Empty replica/lock directories may remain. No fake SQLite database is created; SQLite/WAL cleanup is not separately tested.
- Complete exact `points.list`, `connections.list` and `status` results before refusal, after refusal and after force. Expected order follows source semantics: sorted filenames for Blood, read-only directory inventory order for legacy, never response-derived sorting. Blood has exact `queued:false`/`openConflicts:0`; legacy omits these fields. All points remain paused/not running, null error/success.
- SIGTERM, exit 0, exact readiness/final stdout and stderr; absent daemon socket/owner, actual ENOENT connection refusal, absent registry/replica owners. Finally deletes all fixture state. Namespace wrapper additionally checks absent fixture scratch and no extra namespace children; host check finds no exact owned fixture/binary argv.

## Preflight, build and execution

The first standalone strict checker recorded **only `TS2504:86:31`**, before correction. The checker lacked `lib.dom.asynciterable.d.ts` for Bun stdout iteration; adding that library (not changing candidate behavior) resolved it. Final standalone `createProgram([fixture], options)` uses strict/noUncheckedIndexedAccess/noImplicitOverride/noFallthroughCasesInSwitch, ESNext/DOM/DOM.AsyncIterable/Bun, bundler resolution, noEmit and skipLibCheck. Zero diagnostics; no baseline comparison or project-wide checker. Original safe diagnostic retained; no raw TS messages/paths captured.

One fresh offline pinned `nanosync_cli.main` build from an owned source copy outside checkout, private fresh Blood store: Blood 0.0.23, Clang 21.1.8, Bun 1.4.2; unchanged GitHub flake locks (`nixpkgs c59305ba`, quickjs `f7a7f074`). No CPU/target overrides. Exact build argv/environment is in retained `run.py`; core command:

```sh
nix develop --offline --no-write-lock-file path:. --command \
  blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Fresh normal/copy CLI SHA-256: `6389065f3a983fc960532928a1d680fdc5955ade61b8f5411f0770a425ddd5b2`.
`readelf -h/-l` and `ldd` passed: x86-64 ELF64 PIE, Nix glibc 2.44-25 interpreter, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3 and curl 8.22.0; no missing libraries. Complete ABI inventory retained. Not a distribution/support-floor certification.

Both actual namespace invocations verified distinct kernel net/PID identities, only loopback, real bidirectional bind/listen/connect/accept, private tmpfs `/tmp` and empty `/sys`. Home hidden; checkout/build/runner read-only; clear environment; runtime cwd private `/tmp/work`. No interface changes, external server or host user data. Build 300s/runtime 120s TERM/KILL limits are hang guards, not timing assertions; neither fired.

First runner invocation passed strict TS/build/ABI/kernel preflight and child output checks, then falsely failed its scratch check because `/tmp/ns-attached-*` also matched the mounted retained runner directory. Candidate and runner were retained. Excluding **only that exact owned directory** fixed the harness check. Second invocation used `--replay` (same binary, no rebuild), passed strict TS/ABI/kernel preflight, exact two-line child stdout, empty child stderr, fixture/namespace/host cleanup and final `ATTACHED_REMOVAL_PASS`. No candidate or expectation change, no giant scheduler rerun.

```text
attached-removal: legacy reconstructed local seed passed
attached-removal: blood reconstructed local seed passed
```

Offline codehygiene 0.5.0 reviewed fixture/runner; dense-line/layout findings retained for compact assertion/argv groups, not a clean-hygiene claim. Update 0.8.0 advertised; not installed. `git diff --check` passed.

## Retained t41 replay / cleanup

Mode-0700 **`/tmp/ns-attached-removal-16a01e0`** retains candidate snapshot, typechecker, safe original compiler diagnostic, `run.py`, `run.sh`, build/store/source copy, copied binary, ABI inventory and fixed phase records. No raw build/runtime errors or private fixture state retained. Fixture SHA-256: `e072eb28368acc0582d5204d86069411eefa4521830591d129608c7ec580688d`. Runner SHA-256: `71ba2ce231897d262b62d60c926a5dba67a4f2e2b65d33cb9bbedbadef28551f`. Replay checks candidate/snapshot identity and does not rebuild:

```sh
cd /tmp
bash /tmp/ns-attached-removal-16a01e0/run.sh --replay
# Coordinator cleanup (performed after replay):
rm -rf -- /tmp/ns-attached-removal-16a01e0
```

The local ignored `.cache/daemon-attached-removal-16a01e0/` archive retains scripts, the static checker, safe verification labels and ABI inventory only. All broad parity/release gates remain open. This resolves only the earlier attached-removal **preflight** gap with paused reconstructed local records; no active/concurrent removal, real-server enrollment/hydration, full SQLite-artifact matrix or installed-service claim.

## Bounded external-lease rollback from clean `0c36670`

Extended only the standalone fixture; **paired final run and one independent coordinator replay passed**. The coordinator compared fixture and ELF hashes and ran the retained runner once; strict TS, ABI, kernel isolation and attached-removal labels matched, with no rebuild or broad rerun. No production, dependency, pin, scheduler fixture, default, host or mobile change; no agents, goals, commit or push. Existing reconstructed two-selected/one-control roots remain paused throughout. This is an external replica lease, **not live sync or held publication**.

- Actual legacy `acquireSyncLock` in the live fixture holds the second selected UUID replica. Checks owner-only regular 0600/single-link file, exact `${PID}:${Linux starttime}\n` against the fixture's real `/proc/PID/stat` field 22, no staged owner, and legacy live-owner reacquisition refusal. Source-checked Blood `ownership.blood` accepts the same canonical record and private-file ABI; its public removal error intentionally does not expose internal Busy versus Unsafe.
- While held, captures full directory/mode and regular-file/hash/mode inventory including current daemon/replica owners (sockets excluded), plus exact point/connection projections. Ordinary `connections.remove` with `force:true` must refuse with `OPERATION_FAILED`, exit 2: legacy `another live process owns the sync ownership lock`; Blood `Could not remove connection; check binding identity and active ownership`.
- Exact held inventory unchanged after refusal: no selected or control record/marker/chunk/key/plaintext/schedule changes, no partial deletion or staging leak. Current external owner bytes, device/inode, size, mode, UID/link count, mtime and ctime unchanged. First selected replica and registry ownership absent and positively reacquirable/releasable while second remains held.
- **Held-status distinction:** legacy still returns exact paused statuses. Blood idle status takes registry/replica ownership for conflict counts (`binding_status.blood`), so it returns exact `OPERATION_FAILED`, `Could not read local sync status`, exit 2 both before and after removal refusal. No invented zero/null conflict projection or safety bypass. After positive release both return the full original paused/not-running/null-error/null-success statuses; schedule bytes were unchanged throughout. This does not prove Blood status availability during external contention.
- Then original forced success, exact selected cleanup, unchanged attached control/plaintext/keys, schedule reduction, SIGTERM/exit/stream assertions and namespace/host scratch/process cleanup all pass. No SQLite/WAL fixture, remote/auth/enrollment or active-removal claim.

### Focused commands, ABI and retained replay

Adapted archived `.cache/daemon-attached-removal-16a01e0` runner/checker, adding only lease/rollback/released failure phases and new owned OUT. One fresh offline pinned normal CLI build, Blood 0.0.23 / Clang 21.1.8 / Bun 1.4.2, private store/source copy, unchanged GitHub flake locks, no CPU/target overrides. Strict standalone TS has zero diagnostics. `readelf -h/-l` and `ldd`: Linux x86-64 ELF64 PIE, Nix glibc 2.44-25 interpreter, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, curl 8.22.0; no missing libraries. Full inventory in retained `abi.txt`, not a portable/minimum-platform certification.

```sh
# Runner's fresh build, from private OUT/source:
nix develop --offline --no-write-lock-file path:. --command \
  blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
# Initial build/run:
bash /tmp/ns-attached-removal-0c36670/run.sh
# Final corrected expectation, same ELF, no rebuild:
bash /tmp/ns-attached-removal-0c36670/run.sh --replay
# t41: one independent replay (runner verifies tracked fixture/snapshot identity):
bash /tmp/ns-attached-removal-0c36670/run.sh --replay
# t41 cleanup after collecting result:
rm -rf -- /tmp/ns-attached-removal-0c36670
```

First invocation passed strict TS/build/ELF/kernel checks and legacy but stopped at `blood-lease`, before Blood forced removal: the draft incorrectly expected successful Blood status while externally leased. Corrected only that expectation to the exact source-defined refusal; same ELF final `--replay` passed strict TS/ELF/kernel checks and `ATTACHED_REMOVAL_PASS`. No production defect established or changed. No raw child errors/state retained; runtime reports only allowlisted phase labels. Both actual namespace invocations verify distinct kernel net/PID identities, loopback-only bidirectional socket exchange, private tmpfs `/tmp`, empty `/sys`, hidden home, read-only checkout/build/runner, clear environment and private cwd. Timeout limits are hang guards only.

Retained mode-0700 **`/tmp/ns-attached-removal-0c36670`** contains runner/checker, fixture snapshot, fresh source/store/ELF, standalone copied prefix, ABI and fixed phase records for t41; do not rebuild for replay. Local ignored `.cache/daemon-attached-removal-0c36670/` archives scripts/checker/ABI/phase labels. Hashes:

```text
fixture  5db1cea2a840de98a8481a1596997904f1e87200b05c42fd738521de7e0ca968
runner   baea04e8648aeca1a76324b603b217386b4d47bd3034770d0258060c529d4ec7
CLI ELF  e4ff0a881804311914009bc53129a7208b69fc1d3c572b7c1c11402fb2c5bf1d
```

`git diff --check` passed. Offline codehygiene 0.5.0 ran using existing Nix Python with NumPy (system Python lacked it); dense/layout findings retained for compact assertions and argv, not a clean-hygiene claim. Update 0.8.0 advertised, not installed. No broad matrix or parity checkbox closure; The coordinator removed the retained owned OUT directory after replay.

## Bounded status compatibility from clean `b94cd8b`

Passed the extended **same paired paused reconstructed-local fixture**, not live sync. Only status acquisition/projection changed: typed replica `OwnershipError.Busy` yields `openConflicts:null` for that point, preserving numeric peers; typed registry acquisition Busy yields all null without reading bindings. Worker-busy all-null semantics and absent-row zero default remain. All ownership/private-state checks, error refusal, scheduler fields, mutations and cleanup remain. Desktop already accepts optional/nullable counts; no desktop change or runtime claim.

The actual legacy `acquireSyncLock` lease still holds the second selected replica with verified PID/starttime and private-file ABI. Exact status/list projections now succeed before/while/after the forced-removal rollback: Blood counts `[0,null,0]` by binding identity while held, then all zero after release; legacy status stays unchanged. Owner bytes/inode/metadata and complete held inventory remain unchanged. The existing forced refusal, positive first/registry lease reacquisition and final two-root cleanup/control preservation still pass. An additional actual legacy registry lease yields all-null Blood status and unchanged inventory, then numeric restoration. One private malformed replica owner record refuses Blood status with the exact existing safe error, leaves inventory unchanged, releases registry ownership, and restores status after test-owned removal. No unlocked journal read or fabricated lock-zero.

### Exact setup and single replay

Adapted the previous retained runner template. Strict standalone TypeScript: zero diagnostics. One successful fresh offline pinned `nanosync_cli.main` ELF build from an owned source copy/private store, Blood 0.0.23, Clang 21.1.8, Bun 1.4.2; unchanged GitHub flake locks, no CPU/target overrides. Earlier build commands refused before code generation (nullable type inference, then linear errdefer ownership); a diagnostic repeat reproduced the first refusal. Explicit Option annotations and the existing non-linear publish/release pattern resolved them. Focused check/lint of the two status functions passed; no broad tests. Core successful build command, cwd `$OUT/source`:

```sh
nix develop --offline --no-write-lock-file path:. --command \
  blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

`readelf -h/-l` and `ldd`: x86-64 ELF64 PIE, Nix glibc 2.44-25 interpreter, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, curl 8.22.0, no missing libraries. Full inventory in `abi.txt`; not a portable/support-floor certification.

**One actual bwrap run passed**, verifying distinct kernel net/PID identities, loopback-only bidirectional socket exchange, private tmpfs `/tmp`, empty `/sys`, hidden home, read-only checkout/OUT, clear environment and private cwd. Exact bwrap argv/environment and 300s build/120s runtime TERM/KILL hang guards are in `run.py`; neither guard fired. Only allowlisted runtime phase labels are printed, no raw child diagnostics/state. Observed labels: `STRICT_TS_PASS`, `FRESH_PINNED_BUILD_PASS`, `ABI_PASS`, `KERNEL_NET_PID_TMP_PASS`, `ATTACHED_REMOVAL_PASS`.

Mode-0700 **`/tmp/ns-attached-status-b94cd8b`** retains runner/checker, candidate snapshots, successful source/store, ELF/copied prefix, ABI and safe phase records for **t41's single replay**, independently replayed after matching both production source snapshots and the fixture snapshot. The same strict TS, ELF ABI, kernel isolation and attached-removal pass labels matched; no coordinator rebuild or broader rerun. Runner checks fixture/two production-source snapshot identity and stored ELF digest. From the same checkout, without rebuilding:

```sh
/tmp/ns-attached-status-b94cd8b/run.sh --replay
```

```text
fixture  0d8562cc0252839dcb6f0fc56ba359a4b14e90d2f063fba291b9051d8ad4280b
runner   5ac11e24e4f6bc457a1b48d11bfae0fdc7dd471a6afce34235751c9df01ee91e
CLI ELF  b1992e6c6be781d1634933bd776993797df8269dd3fb5c1226e70dded61a023c
```

Fixture finally reaps each daemon, checks exact stopped output, absent sockets/owners and removes its owned `/tmp/ns-attached-*` runtime tree. Runner checks namespace process/scratch absence and host fixture/ELF argv absence. Rejected/diagnostic source/store copies removed; the coordinator removed successful OUT after replay. Ignored `.cache/daemon-attached-status-b94cd8b/` retains runner/checker/ABI/snapshots/labels, not fixture state. Offline hygiene ran with existing Nix Python/NumPy after system Python lacked NumPy; compact assertion/argv dense/layout findings retained, not a clean-hygiene claim. Hygiene 0.8.0 update advertised, not installed. `git diff --check` passed. No dependencies, goals, agents, mobile/host changes, commit/push, broad suites or parity-gate closure.
