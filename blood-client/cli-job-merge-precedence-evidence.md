# Bounded job/file YAML merge precedence (t41, base 44680a4)

Started clean at `44680a4`. Production change: `cli/jobs_config.blood` only;
callers remain approval/runner/fixture → `parse_jobs`. Private helpers only, no
export, dependency, pin, parser-default, root/groups or approval-source changes.
Tests: `cli/jobs_tests.blood`, existing `interop/job-configuration.ts --merges`.
No configured command was executed. The coordinator independently ran the retained hash-checking runner once: strict TS, all 152 differential cases (20 explicit refusals), and hygiene exited 0. No independent rebuild or broad rerun.

## Characterized and implemented scope

Pinned original-source Bun **1.4.2**, Croner **11.0.1**:

- Ordinary inline/anchored mapping sources, sequence sources and repeated decoded
  `<<` pairs combine in encounter order: **first source wins** collisions, even
  across mixed mapping/sequence pairs. Disjoint source fields combine.
- Explicit fields always win, before/between/after merges; explicit duplicates
  remain last-wins. The final duplicate **within each plain source** wins.
- Empty mapping/sequence sources and null sequence members (`null`, `~`) are
  no-ops, not missing-field exemptions. Required-field validation still applies.
  Before editing, 28 retained observations checked job and file scopes with
  sufficient explicit fields: `[]`, `[{}]`, `[null]`, `[~]`, mixed null/maps and
  `{}` succeed; direct `null`/`~` and malformed `[,]` fail.
- Bun additionally accepts some nonmapping sequence members (`[text]`, `[false]`,
  `[1]`, `[[]]`). These remain **explicit unsupported-shape refusals**, not parity
  successes. Nested source merges and root/groups merges remain refused.

Both job and nested file mappings use the same nonrecursive implementation.
Collect explicit final fields first, then fill absent fields from sources in
order using each source's final matching value. Every source is schema-checked,
including later sources whose known fields are entirely shadowed. Existing
surviving-value name/argv/NUL/timeout/cron/pattern/event checks remain unchanged.
Approval continues to display/save original bytes; runner equality is untouched.

## Work bound and exact diagnostics

One shared **65,536-unit merge-only** allowance spans all groups/jobs/file
mappings. After collecting fields, charge a destination map only when its merge
list is nonempty, once before processing sources. Each charged destination map,
source map and source sequence costs `1 + direct_child_count`. Map counts include
every repeated key/value; sequence counts include null/empty members; the
container unit charges empty maps/sequences. Sources remain charged even when
all their fields are shadowed. **Nonmerge destinations consume no merge budget**,
including aliases reused across groups; their existing parser limits are intact.
No recursive expansion, subtree cloning or index-based sequence walk was added.
Each mapping source has one validation scan plus at most five fixed field
lookups (two for files), not one lookup per duplicate pair.

The 1,001-pair source boundary is **32 reuses / 64,256 units accepted**,
**33 / 66,264 refused**. The original nonmerge destination is uncharged; each
reuse costs 5 destination + 2,003 source units. Additional cross-group
native/differential within/over pairs cover 1,000 null members, 1,000 empty maps
and 1,000 repeated `<<: []` keys, separately in job/file maps. A deterministic
nonmerge regression assembles one 1,001-pair job mapping reused across 34 groups:
**34 × 2,003 = 68,102 logical destination visits**, still accepted. Both native
and differential tests cover this no-merge control.
Existing 64 KiB input, 65,536 nodes, depth 32, alias-resolution and group/job
limits remain unchanged. Alias/node limits were not exhaustively stress-tested.

Native assertions verify exact `Failure.code = OPERATION_FAILED` and messages:

| Condition | Exact message |
| --- | --- |
| Global work exhausted | `YAML merge work budget exceeded` |
| Direct null, nonmapping or nested-sequence source | `Expected a YAML mapping` |

The nonmapping test includes a private sentinel and verifies it is not echoed.
Nested source keys retain `Unexpected job field: <<`; root/groups refusal paths
are unchanged. Differential equality deliberately excludes diagnostic strings;
there is no general oracle-message equivalence claim.

## Focused checklist

| Gate | Result / private evidence |
| --- | --- |
| Native job tests | **25 passed**, zero failed/skipped/refused; `tests.log` |
| Existing `--merges` differential | **152 cases: 132 result matches, 20 explicit refusals**; `results/differential-merges.log` |
| CLI check / lint | Passed; one existing unrelated `choose` unused-fails advice; `check.log`, `lint.log` |
| Pinned offline rebuild | One focused offline rebuild for the coordinator correction; fixture and optimized ordinary CLI each rebuilt once; `build.sh`, `build-{probe,cli}.log`, `shell.log` |
| Strict TS + noUncheckedIndexedAccess | Passed; `results/tscheck.log` |
| Hygiene | Exit 0; no touched-line findings after replacing fixture boundary-count ternary with a table; other findings pre-existing. Blood unsupported; `results/hygiene.log` |
| Whitespace / Git / protected inputs | `git diff --check`, empty index and unchanged legacy/packages/pins/defaults/approval/runner sources checked |

Coordinator review caught an initial scope regression: nonmerge destinations
incorrectly consumed the merge-only allowance. Moved destination charging behind
one nonempty-merge check, restored the 32/33 reuse boundary, adjusted file-only
null-member boundaries, and added the 68,102-visit nonmerge regression. Prior
artifacts/results remain in `pre-scope-fix/`; the earlier boundary-test failure is
in `tests-initial.log`. The new regression initially needed a typed `u64` visits
binding (`tests-scope-fix-prepare.log`); that preparation refusal preceded either
rebuild. Final native and one focused differential runtime passed. No tool
substitution or build-default change.
No sleeps or wall-clock performance assertions. Broad matrices and optional
ordinary paired approval were skipped; no end-to-end admission or full YAML
parity claim. No agents, commits, push, goals or mobile work.

## Retained coordinator runner and ABI

Owned OUT, mode **0700**: **`/home/firesquid/.cache/ns-cli-merge-precedence.29ikor`**.
Final runner, artifacts, logs, characterization and owned compiler/package-cache
copies were held for one coordinator replay, then removed. The local ignored `.cache/cli-merge-precedence-44680a4/` archive retains scripts, hashes, safe result and ABI metadata. The original replay command (before cleanup) was:

```sh
bash /home/firesquid/.cache/ns-cli-merge-precedence.29ikor/run.sh
```

One final scope-corrected runtime passed strict TS, focused differential and hygiene. Runner
checks exact source/artifact/script hashes (`inputs.sha256`) before execution.
Build used the known working offline host Nix-shell runner outside `/tmp`, then
owned compiler store/cache and private network/PID/tmp under bwrap. Runtime
verifies separate network/PID namespaces, hides host home, mounts checkout and
artifacts read-only, and writes only owned results plus private tmp. Child
processes are awaited; timeout is hang protection only. Commands are in
`build.sh`, `run.sh`, `runtime.py`; no server, credentials or live state used.

Blood **0.0.23 #304e45c1**, store vintage **ce5d0f30**, Clang **21.1.8**, Linux
x86-64; command-local `BLOOD_CPU=generic`, unchanged optimized build default.
ELF64 dynamic PIE, Nix glibc **2.44-25** loader; CLI version needs include
**GLIBC_2.42** and **GLIBC_ABI_DT_RELR**, plus Nix shared libraries (`abi.log`).
This is Nix-host preview verification, **not portable/release ABI qualification**.

- CLI SHA-256: `74f3caa83355594b45538a17a278bb9f0108cd25c889789948d616040956076f`
- Fixture SHA-256: `3c7557b6d80dd7fc1750d8c017c9ad19c47f85668e0b16745c480fad5fd942c4`
