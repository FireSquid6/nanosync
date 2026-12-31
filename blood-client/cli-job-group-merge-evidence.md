# Bounded group-map YAML merges (clean 5bc3c32; t41 integrates)

## Checklist / scope

- [x] Read root-merge evidence and existing scalar-key normalization, numeric ordering and parser/work bounds.
- [x] Admit only unique, nonrecursive mapping sources (inline/alias, separate merges or flat source sequences). Null sequence members and empty sources agree with Bun.
- [x] Preserve encounter insertion positions, explicit final values, first-source precedence and final JavaScript index-key sorting.
- [x] Keep existing group-name/scalar validation, 100-group/100-job caps and one shared 65,536-unit merge allowance.
- [x] Focused native, strict TS, pinned offline build and private net/PID/tmp differential; replay artifacts retained for one t41 verification.
- [ ] Nested group sources and duplicate/normalized-colliding source keys: deliberately refused, not generalized YAML parity.

Production change is only `cli/jobs_config.blood`: three private helpers and replacement of the group collection loop. `yaml_group_key`, `yaml_group_order`, job/file/root resolution and final job validation are unchanged. Public callers remain approval, runner and fixture → `parse_jobs`; no signature/export/dependency/lock changes. Approval source bytes and runner equality are untouched. Nonmerge collection still keeps first insertion position and final value, without charging merge work.

## Pinned observations and admitted subset

Bun **1.4.2**, original TypeScript `parseJobs`, Croner **11.0.1**. Retained `characterize.ts` asserts thirteen exact observations; `explore.log` retains synthetic key/value observations. The focused differential adds rotations of plain, numeric and tagged key sets, mixed explicit/source positions, aliases and value winners.

| Source/body | Exact Bun result |
| --- | --- |
| `<<: {a: [], b: [], c: [], d: [], e: [], f: []}` | `f,e,d,c,b,a` |
| `<<: {a: [], b: [], a: [], c: []}` | `c,a,b`; duplicate value is the final `a` value — **refused** |
| `<<: {a: [], <<: {b: [], c: []}, d: []}` | `d,b,c,a` — **refused** |
| `<<: [{a: [], b: []}, {c: [], d: []}], <<: {e: [], f: []}` | `b,a,d,c,f,e` |
| `a: [], <<: {a: invalid, b: [], c: []}, d: [], b: []` | `a,c,b,d`; explicit values win without repositioning |
| `<<: {a: [], 10: [], b: [], 2: [], c: [], "01": [], 4294967295: []}` | `2,10,4294967295,01,c,b,a` |
| `<<: {!!str a: [], !!int 10: [], !!bool true: [], !!null null: [], !!str 01: []}` | `10,01,null,true,a` |
| Nested sequence example in `characterize.ts` | `f,d,e,b,c,a,h,g` — **refused** |

Only after rejecting duplicate *normalized* keys and nested merge keys is reversing source pairs admitted. This is not reversal of a deduplicated mapping. Separate sources/sequences remain in encounter order; a later source cannot replace an existing value. Later explicit entries can replace it without changing its position. Numeric indices sort ascending at the end, using unchanged normalization/index bounds. Unsafe numbers, unsupported tags/spellings and nonmapping non-null members remain refused.

Each source mapping is charged before one scan into a maximum-100-entry buffer, then replayed backwards; there is no second AST traversal to resolve precedence. Destination mappings charge once on their first merge; every sequence/source visit, including shadowed and empty sources, spends the same allowance used by root/job/file merges. No recursive group-source expansion occurs. Parser byte/node/depth/alias limits remain unchanged.

Native and differential boundary controls pass/refuse at **322/323** visits to a 100-key source; **321/322** when combined with the synthetic root, job or file work. Repeated 1,000-null-member sequences pass/refuse at **65/66** visits; repeated 1,000-empty-map sequences at **32/33**. The pre-existing nonmerge 68,102-visit control still passes. Source and aggregate 100/101-group controls pass/refuse respectively.

## Exact gates

| Gate | Outcome / retained log |
| --- | --- |
| Native `cli/jobs_tests.blood --engine native` | **33 passed**, 0 failed/skipped/refused; `tests.log` |
| CLI check / lint | Passed; only existing `choose` unused-fails advice; `check.log`, `lint.log` |
| Pinned offline probe / ordinary CLI builds | Both succeeded; `build-probe.log`, `build-cli.log` |
| Strict TS + noUncheckedIndexedAccess | Passed; `results/tscheck.log` |
| Pinned characterization | **13 assertions passed**; `results/characterization.log` |
| `--merges` differential | **371 cases: 324 matches, 47 explicit refusals**; `results/differential-merges.log` |
| Hygiene / whitespace / index | Hygiene exit 0 (advisory fixture-density warnings); `git diff --check` passed; index empty |

New nesting/duplicate/nonmapping/work refusals use fixed `OPERATION_FAILED` diagnostics, not private source values; native tests assert exact messages. Existing diagnostic behavior elsewhere is unchanged. Hygiene does not support Blood; new TS warnings are long literal fixture rows, retained rather than obscuring the test data. No diagnostic text equality is required by the differential.

Preflight: initial native run passed 32/33; the new root-budget fixture used invalid same-line implicit-root YAML. Changed its root separator to a newline, not production logic. A temporary debug probe needed owned clones and was removed. Targeted budget retest and final 33-test gate passed. Final artifacts were refreshed after the checks with production-source hashes verified before/after build (`build-final.sh`, `build-source-check.log`); the probe hash was unchanged. No broad/default/live suite ran.

## One t41 replay / ABI / teardown

Owned **0700** OUT: `/home/firesquid/.cache/ns-cli-group-merges.r9Z9LL` (about 341 MiB, including private compiler store/package cache). Keep only until one coordinator verification; t41 may then remove this owned directory.

```sh
bash /home/firesquid/.cache/ns-cli-group-merges.r9Z9LL/run.sh
```

Replay verifies `inputs.sha256`, then strict TS, thirteen pinned assertions, the 371-case differential and advisory hygiene without rebuilding. Runtime asserts distinct net/PID namespaces, hides host home, mounts source/artifacts read-only, and writes only owned results/private tmp. Subprocesses are awaited; timeout is only a hang guard. Build/native scripts use unchanged project `nix develop --offline --no-write-lock-file path:./blood-client`, pinned Blood/Bun, private DB/cache and command-local `BLOOD_CPU=generic`, with private net/PID/tmp. No host installs/default changes.

Blood **0.0.23 #304e45c1**, store **ce5d0f30**, Clang **21.1.8**, Linux x86-64. Both binaries are ELF64 dynamic PIE using Nix glibc **2.44-25** loader/RUNPATH (including the existing checkout `outputs/out/lib`). CLI requires **GLIBC_2.42**; probe requires **GLIBC_2.34**; both require **GLIBC_ABI_DT_RELR**. Full `abi.log` retained. **Nix-host evidence, not portable/release ABI qualification.**

- CLI SHA-256: `f39ece8099fc31056068f40877a92851f1d1347a86fc565241f95a985aaa66da`
- Probe SHA-256: `16377ecc3e8c7a3de7075f1016a4dc931bd6ecf4ad26d8b00ab56b7b59ee38a8`

All owned build/native/replay processes exited; no jobs, services, agents or live namespaces remain. Private tmp mounts disappeared with their processes. The coordinator ran the hash-checked replay once: strict TS, characterization, all 371 comparisons (47 explicit refusals) and hygiene passed. No coordinator rebuild or broader rerun. Owned replay scratch removed; local ignored `.cache/cli-group-merges-5bc3c32/` retains scripts, hashes and safe ABI/result metadata only. No mobile/other-platform, deps, goals, host changes, commits or push in the worker.

## Nested group-source continuation at clean 46373bb — blocked, no acceptance change

**Gap not closed.** Read the configuration report, this evidence, nested/root
merge evidence, current parser/callers/tests, actual legacy `parseJobs` and
installed Croner. Bun **1.4.2** / Croner **11.0.1** assertions remain unchanged.
Only `interop/job-configuration.ts` and evidence changed. No Blood source,
parser tests, approval/runner code, defaults, pins, grammar or budgets changed.

### Exact ordering blocker

Each raw source map in these two examples has unique explicit keys. Overlap
between an explicit group and inherited groups is not a duplicate raw key.

```yaml
jobs: {<<: {a: [], <<: [{a: [], b: []}, {e: []}], b: []}, z: []}
```

Actual unchanged `parseJobs` order: **`b,e,a,z`**. Resolving that source with the
existing forward effective-map machinery gives insertion order `a,b,e`;
reversing it on inheritance instead produces **`e,b,a,z`**. Effective values
alone do not preserve the insertion history needed by the pinned oracle.

A second scratch hypothesis replayed raw pairs backwards, recursively using the
opposite traversal direction for inherited sources and reversing source-sequence
order, but looking up final values in the effective map. It also fails:

```yaml
jobs: {<<: {a: [], <<: {a: [], c: []}, b: []}, z: []}
```

Actual order: **`b,c,a,z`**; that hypothesis produces **`b,a,c,z`**. The retained
scratch model fails an exact order assertion. No rule was added to special-case
either witness. This falsifies these small reuse hypotheses, **not** a proof
that no bounded resolver can exist. A proven source-pair/inheritance ordering
algorithm, agreeing on overlaps while sharing the existing work allowance, is
still missing; no partially characterized implementation was admitted.

### Focused fixture and independent baseline build blocker

New opt-in `--nested-groups` selects **20 fixed-label cases** for the existing
paired comparator: direct/sequence nesting, both witnesses, destination positions,
aliases, empty sources, final numeric order, explicit/first-source winners,
duplicate/normalized-collision/null/alias/argv/unsafe-number guards. Nested
acceptances remain marked `gap: 'refused'`, not parity successes. The existing
`--merges`, full/default case sets, oracle function and version checks are unchanged.
`--nested-groups-oracle` separately asserts and records actual legacy results,
including exact original YAML strings; it explicitly makes no Blood comparison.

The pinned native attempt cannot load this clean baseline workspace:

- `interop/server-owned-stage.blood:79:21`: `unbound_name: object_target`.
- `interop/server-private-upload-tests.blood:90:34`: `unbound_name: TEST_PRINCIPAL`.

These unrelated files are outside ownership and were not edited, hidden or
filtered from the workspace. Selected `test cli/jobs_tests.blood --engine native`
exits **2** before selection (`executed=0`, `refused=1`); `check cli`, `lint cli`
and probe `build` each exit **1** with the same load errors. No prior binary or
reduced workspace substituted for a fresh probe. Therefore **no paired native
run, effective-depth/work-bound certification, CLI build or new ABI exists** for
this continuation. The original 33-test/371-case counts above are historical.

### Exact commands, replay and cleanup

Owned **0700** OUT: `/home/firesquid/.cache/ns-cli-nested-groups.VYixIk`.
From checkout root:

```sh
OUT=/home/firesquid/.cache/ns-cli-nested-groups.VYixIk
bash "$OUT/verify.sh"
bash "$OUT/run.sh"
git diff --quiet 46373bb -- blood-client/cli packages bun.lock \
  blood-client/{flake.nix,flake.lock,package.lock,workspace.blood}
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store" "$OUT/pkg-cache"
```

`verify.sh` records every gate exit rather than treating its final shell exit as
a pass. It uses the unchanged project `nix develop --offline
--no-write-lock-file path:./blood-client`, pinned Blood PATH, `BLOOD_OFFLINE=1`,
`BLOOD_DAEMON=0`, command-local `BLOOD_CPU=generic`, private `--db "$OUT/store"`
and copied package cache. Inside bwrap, exact Blood commands from `blood-client`:

```sh
blood --db "$OUT/store" test cli/jobs_tests.blood --engine native
blood --db "$OUT/store" check cli
blood --db "$OUT/store" lint cli
blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe"
```

All use `--unshare-net --unshare-pid --die-with-parent --new-session`, private
`/tmp`, `/sys`, `/proc`, `/dev`, hidden host home, read-only checkout/host and only
owned writable OUT. Runtime additionally clears the environment, uses
`PATH=/absent`, `TZ=UTC`, asserts distinct net/PID namespaces, and awaits children.
Timeout is hang protection only. Offline Nix shell evaluation precedes the
compiler sandbox, using the existing host Nix cache; no install or lock rewrite.

**One coordinator replay:** `bash "$OUT/run.sh"` verifies input/protected-source
hashes, runs strict TS/noUncheckedIndexedAccess, the **20-case oracle-only** mode
and advisory hygiene. It does not rebuild, claim native pairs or close the gap.
These three gates passed in the implementing run and one independent coordinator replay; hygiene has no findings on changed lines
(Blood unsupported; existing findings retained). Logs: `results/{tscheck,
oracle-nested-groups,hygiene}.log`; native failures: `{tests,check,lint,
build-probe}.log`, exit summary `gate-exits.log`. Full commands are retained in
`verify.sh`, `run.sh`, `runtime.py`; observations/scratch model are also retained.

Tool identity: Blood **0.0.23 #304e45c1**, store **ce5d0f30**; Clang **21.1.8**;
Linux **x86_64**. **No executable was emitted, so no ELF/loader/GLIBC/portable ABI
qualification is claimed.** Protected-source hashes passed: exact approval bytes
and equality code, unique/nonrecursive source refusal, final numeric ordering,
32-depth/65,536-work limits and existing defaults remain byte-for-byte unchanged.
This is static preservation, not a new runtime safety proof.

All owned commands/children exited; private mounts disappeared. Removed only the
owned compiler store/package cache; small inactive logs/scripts remain for one
coordinator replay, after which the coordinator may remove this OUT. No agents,
network services, actual jobs/argv, broad suite, dependencies, host/mobile changes,
goals, staging, commits or push. **Blocked characterization, not CLI parity.**

### Follow-up: ordinary workspace loading restored

Both server overlays are now byte-identical `.blood.in` templates. Their runners copy them to `.blood` only inside their disposable archive and still remove the historical auto-discovered files from their pinned base. Templates compared byte-for-byte with `46373bb`; both runners passed `bash -n`. No parser or shipping server source changed.

The coordinator reran the four exact Blood commands above once in fresh private scratch: **33 native tests passed**, `check cli`, `lint cli` (existing `choose` advice only), and probe build all exited 0. The emitted Linux x86-64 ELF64 probe uses the pinned Nix glibc 2.44-25 loader and SHA-256 `16377ecc3e8c7a3de7075f1016a4dc931bd6ecf4ad26d8b00ab56b7b59ee38a8`. With the same private net/PID/tmp isolation and pinned Bun as above, `bun blood-client/interop/job-configuration.ts "$OUT/job-probe" --nested-groups` then passed **20 paired cases: six agree, 14 explicitly refused**. These refusals remain open parity differences. Coordinator build/cache/probe scratch removed. Full server overlay replay and installed CLI/release matrix were not rerun.
