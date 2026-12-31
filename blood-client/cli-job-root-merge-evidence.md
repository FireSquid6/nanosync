# Bounded root YAML merges (clean 55c5cea; t41 integrates)

**Root only, as permitted.** Production change: `cli/jobs_config.blood` reuses
`yaml_job_fields(..., ["jobs"], ...)` and `yaml_job_node` at the root, deleting
its two superseded private helpers. No second parser, tree copy, serialization,
new exports/dependencies/pins or approval-source transformation. Public callers
remain CLI approval, runner and configuration fixture → `parse_jobs`.

## Pinned characterization / exact group blocker

Bun **1.4.2**, original `packages/cli/src/jobs.ts`, Croner **11.0.1**; isolated
network/PID/tmp. Eighteen initial root/group assertions are retained in
`characterize.ts`; expanded assertions live in `interop/job-configuration.ts
--merges`. Root explicit final `jobs` overrides inherited values, otherwise the
first effective source wins, including nested sources. Unknown effective root
fields fail. Shadowed invalid `jobs` values are not parsed. Only effective
`jobs` is admitted, not arbitrary anchor-definition root fields.

Group-map merges remain **refused**, even for otherwise safe string keys.
Exact observed Bun results (not a proposed generalized ordering algorithm):

| Group mapping body | Bun `Object.keys` after validation |
| --- | --- |
| `before: [], <<: {middle: [], before: invalid}, after: []` | `before, middle, after` |
| `<<: {middle: [], end: invalid}, after: [], end: []` | `end, middle, after` |
| `<<: [{z: [], same: []}, {a: [], same: invalid}], last: []` | `same, z, a, last` |
| `before: [], <<: {10: [], 2: [], true: [], null: [], 1.5: [], "01": []}, after: []` | `2, 10, before, 01, 1.5, null, true, after` |
| `<<: {!!str 01: [], !!int 2: [], !!bool true: [], !!null null: []}` | `2, null, true, 01` |

Explicit final values and first-source values win in these cases; final invalid
arrays and invalid group names fail. Ordinary scalar/numeric normalization is
not enough: the existing fixed-schema resolver installs explicit keys first and
fills inherited gaps in allowed-field order. That cannot reproduce these
variable-key insertion positions. A safe group implementation needs a separately
characterized, bounded insertion-order traversal coupled to existing scalar-key
validation, group cardinality limits and shared work/depth accounting. Reversing
keys or guessing a winner/order is not certified by these examples. This is the
exact residual blocker; no speculative group traversal was added.

Bun also rounds merged `9007199254740993` to `9007199254740992`; Blood still
refuses unsafe numeric keys, including below a root merge. No tag/coercion guard
was loosened. Bun ignores some nonmapping sequence members; Blood keeps refusing
them. Direct null sources remain refused in both paths.

## Focused verification

| Gate | Result / owned OUT log |
| --- | --- |
| Native `cli/jobs_tests.blood --engine native` | **30 passed**, none failed/skipped/refused; `tests.log` |
| CLI check / lint | Passed; only existing `choose` unused-fails advice; `check.log`, `lint.log` |
| Offline fixture / ordinary CLI builds | Each built once successfully; `build-{probe,cli}.log` |
| Strict TS / noUncheckedIndexedAccess | Passed, including retained characterization; `results/tscheck.log` |
| Pinned characterization | 18 assertions passed; `results/characterization.log` |
| Existing `--merges` differential | **256 cases: 220 result matches, 36 explicit refusals**; `results/differential-merges.log` |
| Hygiene / whitespace / index | Exit 0; `results/hygiene.log`; `git diff --check`; index empty |

Same **65,536-unit shared merge budget**, now beginning before root resolution;
root, jobs and file maps spend one allowance. Existing charge rules, effective
32-map depth, parser size/node/alias/depth bounds and ordinary nonmerge paths
remain unchanged. New tests cover root first-source/explicit/duplicate semantics,
unknown fields, fixed nonmapping diagnostics, root→job shared-work exhaustion,
accepted/refused alias depth and binary reuse. Root chains with 30/31 alias edges
inside the source pass/refuse respectively (the root→source edge also counts).
The pre-existing 68,102-visit nonmerge control still passes.

New failure checks assert `OPERATION_FAILED` with fixed `Expected a YAML mapping`,
`YAML merge depth limit exceeded` or `YAML merge work budget exceeded`; no private
source value is echoed. Differential diagnostics are deliberately not compared.
Hygiene is advisory: two new dense-line warnings are retained for readable fixture
calls/data; other warnings predate this change. Blood is unsupported by that tool.

Preflight corrections, retained privately: the archived build template first
refused a package cache inside the checkout, so OUT was moved outside it; an empty
root-source work fixture did not exhaust its allowance, so its base was given a
`jobs` field. Both stopped before any binary build. Two runtime oracle assertions
were corrected: direct string root merges fail schema validation, while a string
inside a merge sequence is ignored by Bun. Final gates above pass; no broad,
default-matrix or live rerun was used.

## Retained coordinator replay / ABI

Owned **0700** OUT: `/home/firesquid/.cache/ns-cli-root-merges.JBN1S0`.
Retains scripts adapted from `.cache/cli-nested-merges-e0be338/`, fixtures, binaries,
private compiler store/package cache, exact hashes and logs for **one coordinator
replay**, without rebuilding:

```sh
bash /home/firesquid/.cache/ns-cli-root-merges.JBN1S0/run.sh
```

`inputs.sha256` verifies production/test/oracle inputs, locks, scripts and artifacts.
`run.sh` verifies hashes before bwrap; runtime asserts distinct network/PID
namespaces, hides host home, mounts source/artifacts read-only and writes only
owned results/private tmp. Subprocesses are awaited. Timeouts are hang guards,
not timing assertions. Build uses unchanged project `nix develop --offline
--no-write-lock-file path:./blood-client`, private DB/cache and command-local
`BLOOD_CPU=generic`, then private net/PID/tmp. No host installs or defaults changed.

Blood **0.0.23 #304e45c1**, store **ce5d0f30**; Clang **21.1.8**, Linux x86-64.
ELF64 dynamic PIE, Nix glibc **2.44-25** loader/RUNPATH (including existing checkout
`outputs/out/lib`); needs **GLIBC_2.42** and **GLIBC_ABI_DT_RELR**. Full `abi.log`
retained. **Nix-host preview, not portable/release ABI qualification.**

- CLI SHA-256: `e6fe3829fa3988ad8e16e8a5cb03adc550f69f98f3d847b118074d5811651371`
- Fixture SHA-256: `a019c50d4f2980811fd633961acf5cc9f8884ef3e5549b3b6be9780cd171e7c1`

No broad/default/live, mobile or other-platform gates; no deps, host installation,
agents, goals, commits or push. Original source/approval and runner equality are
untouched. The coordinator independently replayed the hash-checked strict TS, pinned characterization and all 256 focused comparisons (36 explicit refusals); no rebuild or broad rerun. Owned scratch removed. Local ignored `.cache/cli-root-merges-55c5cea/` retains replay scripts, hashes and safe ABI/result metadata. Checklist remains open; group-map ordering is explicitly unresolved.
