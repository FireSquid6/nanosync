# One merged-config CLI job workflow — clean 0220c0a (t41 integrates)

Follows parser-only `1269776`. Only `interop/cli-server.ts` and this evidence
changed. Existing paired ordinary `--spawn-contract` body is shared, not copied;
default and `--spawn-contract` config/flow remain intact. No production, native
fixture, dependencies, locks, defaults or parser limits changed.

## Focused checklist

- [x] New opt-in `--merged-spawn-contract` bypasses the broad ordinary fixture.
  Uses the unchanged `interop/job-fixture.c` (the existing fixture location,
  not a new `fixtures/` directory).
- [x] Valid inert `anchors` job group: `literal` supplies exact argv; `nested`
  inherits it; later `fallback` supplies benign file-writing argv. Selected
  `dev.contract` explicitly overrides its inherited name. Nested first-source
  argv wins over the later fallback. No anchor/fallback job is triggered.
- [x] Ordinary JSON approval, then human approval, with exact original UTF-8
  YAML bytes in `job-approvals/<connectionId>.yaml` checked before each trigger,
  immediately before each run, and after each stop. No reserialization.
- [x] Ordinary selected-group trigger/run completes in **human and JSON** for
  both copied normal Blood and existing baseline Bun: **four runs, all exit 0**.
  Human approval bytes and trigger streams are exact; JSON approval/trigger
  results are exact parsed objects. Existing human trigger heading difference
  is explicit: Blood `Job trigger contract`, Bun `Job trigger`.
- [x] Native helper checks complete argc/argv, cwd containing spaces, empty arg,
  literal metacharacters, stdin EOF despite supplied parent input, inherited env
  and overridden `NANOSYNC_JOB=contract`, `NANOSYNC_EVENT=manual`, empty
  `NANOSYNC_PATH`. No shell interpretation or arbitrary user command.
- [x] Exact human/JSON run streams: child stdout/stderr routing, start/exit lines,
  stopped output; completion gates SIGTERM; runner exits 0 with no terminating
  signal; both pipes EOF. Benign fallback output remains absent.
- [x] Server readiness/stop and final child reaping awaited; owned scratch absent;
  one before/after private `/proc` snapshot shows no additional processes.
- [x] Strict TS, `--noUncheckedIndexedAccess`, touched file: exit **0**, empty
  output. No diagnostic normalization, suppression or inherited allowance used.
- [x] Hygiene ran; existing dense flag lists and one matching enrollment line
  remain advisory warnings. No readability-clean claim or unrelated refactor.
  `git diff --check`, unchanged protected inputs and empty index verified.

**Lease scope:** actual ordinary server and runner claim/poll paths are used, and
successive runs complete after clean stop. This fixture does **not** observe the
release HTTP response or independently assert lease deletion. Exit 0 and absent
release-error diagnostics are not a wire-level release certificate. No lease
fixture expansion or full parity checkbox closes here.

## Exact commands and isolation

Owned replay directory, mode 0700:
`/home/firesquid/.cache/ns-cli-merged-run.nH7wB0` (`OUT` below).

```sh
bash /home/firesquid/.cache/ns-cli-merged-run.nH7wB0/run.sh
```

`run.sh` checks `inputs.sha256` then uses the proven bwrap runner: actual private
kernel network/PID namespaces, private tmp, host home hidden, read-only checkout
and artifacts, writable owned results only, cleared environment, absent PATH,
UTC. Runtime verifies namespace identities and only `lo`. Outer bound 200 s;
each command bound 120 s; TERM then KILL grace 10 s. These are hang guards,
not timing assertions. Progress/failure summaries are numeric phase/status/source
locations; enrollment diagnostics are captured in memory and not retained.
`results/workflow.json` contains only the four successful benign contract records.

Focused runtime command inside that runner:

```sh
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun \
  blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture" \
  --merged-spawn-contract
```

Each implementation uses `P=[$scratch/bin/nanosync]` or
`P=[pinned-bun, $repo/packages/cli/src/main.ts]`; Blood is copied/chmodded outside
the checkout. Ordinary command arrays, all with cwd `$scratch`:

```text
P job approve --yes --client-dir C --path R --json --non-interactive
P job approve --yes --client-dir C --path R --non-interactive
P job trigger contract --group dev --client-dir C --path R [--json] --non-interactive
P job run --group dev --client-dir C --path R [--json] --non-interactive
helper argv = [fixture-job, --spawn-contract, R, "literal space", "", ";|&<>$(){}[]*?!"]
```

`C`/`R` are separate owned clients/roots per implementation. PATH is only the
isolated bin; HOME is scratch; TERM=dumb; legacy path absent; password/recovery
environment inputs removed. Approve/trigger stdin ignored. Run stdin is the
fixture Blob; stdout/stderr are pipes. Env adds the three known sentinel values
and `NANOSYNC_FIXTURE_INHERITED=owned-inherited`; helper validates replacements.

Strict command (pinned Bun executing TypeScript):

```sh
bun node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext \
  --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop \
  --skipLibCheck --strict --noUncheckedIndexedAccess --types bun \
  blood-client/interop/cli-server.ts
```

## Build, retained artifacts and limits

One actual fresh normal CLI build, no production/test-hook binary, through
existing working `nix develop --offline --no-write-lock-file path:./blood-client`
shell and bwrap private network/PID/tmp. `BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BLOOD_CPU=generic`; owned external store/package cache. Exact inner commands:

```sh
cd blood-client
blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
# from repository root:
clang -Wall -Wextra -Werror -O2 blood-client/interop/job-fixture.c -o "$OUT/job-fixture"
```

Initial in-checkout cache placement was refused before compilation; corrected
outside the checkout. A redundant baseline-TS mount preflight was refused by
nested bwrap; touched strict TS itself was clean. Two bounded fixture attempts
identified the existing human trigger heading difference before the final four
runs passed. No second Blood build. Discarded raw attempt output; replay retains
safe results, source/artifact hashes, scripts, compiler logs and ABI metadata.
Build store/package cache removed; replay requires no rebuild.

Blood **0.0.23 #304e45c1**, store vintage **ce5d0f30**; Bun **1.4.2**;
Clang **21.1.8**, generic Linux x86-64. `abi.log`/`fixture-abi.log`: dynamic ELF64
PIE, Nix glibc **2.44-25** loader and Nix RUNPATH (plus existing checkout
`outputs/out/lib` entry); CLI needs include **GLIBC_2.42**, **GLIBC_ABI_DT_RELR**.
Nix-host preview only, not portable release ABI qualification.

- CLI SHA-256: `d8147b66d2f07f8c348f9362acc35169a28ace510922631f0a5b9729f5b524f0`
- Helper SHA-256: `3469c43e8c0fa72cfe18d4b965a2f491e6370d18b49f10db86e234896193cee4`

Skipped full matrix, parser rerun, default/spawn-contract runtime rerun, direct
release-wire assertion and cross-platform verification. No mobile, host installs,
agents, goals, commits or push. The coordinator independently ran the retained hashed runner once: strict TS, all four exact paired modes and cleanup passed. No rebuild or broader rerun; owned scratch removed. Local ignored `.cache/cli-merged-run-0220c0a/` retains runner, hashes and ABI metadata only.
