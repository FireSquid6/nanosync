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
