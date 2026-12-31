# Bounded job-mapping YAML merges (t41, base 55beb60)

Started clean at `55beb60ee67b39b2617c6ce3cb2942ceefc68bc5`. No dependency,
pin, default, legacy implementation, approval-source, mobile, deployment or Git
state changes. Production change: `cli/jobs_config.blood` only; callers remain
`parse_jobs` → approval/runner/fixture. Tests: `cli/jobs_tests.blood` and
`interop/job-configuration.ts`. No configured command was executed.

## Characterization before implementation

Actual original-source `parseJobs`, pinned Bun **1.4.2** / Croner **11.0.1**,
34 observations retained privately in `characterization.json`:

- Single inline mapping and an existing job mapping anchor succeed.
- Explicit fields override merged fields regardless of position. Explicit
  duplicates and duplicates inside a merge source use their final value.
- Multiple `<<` pairs and sequence sources use first-source-wins precedence;
  disjoint sources combine. Reversing the sequence reverses collision winners.
- Bun recognizes decoded `<<`, including single/double quotes, escaped text,
  `!!str`, `!!merge`, verbatim/encoded standard merge URIs and local/custom tags.
- Nested mapping merges work in Bun. Scalar/null merge sources fail even when
  explicit fields suffice; `[null]` with sufficient explicit fields succeeds.
  These broader shapes are deliberately not implemented.
- Unknown merged fields still fail schema validation; overriding an invalid
  known field with a valid explicit value succeeds. File-trigger merges work.

## Implemented boundary

One nonrecursive mapping source per job mapping or nested file mapping, inline
or alias, keyed by decoded string `<<`. The AST already decodes keys; no source
rewrite or tag normalization is introduced. Root/groups merges remain refused.
Repeated merge pairs, sequences, scalar sources and merge sources containing
another `<<` remain refused, even if Bun accepts them. This is a safe subset,
not full YAML merge parity.

Explicit fields are collected last-wins before filling absent fields from the
source's last matching value. Both mappings' field names are schema-checked;
only surviving values enter existing name/argv/NUL, timeout, cron, pattern,
event and duplicate-job-name validation. Approval still displays and saves the
original source bytes, and runner approval equality is untouched.

No recursive expansion or value-subtree cloning. Direct-child tape iteration
is constant-time per step; source lookup performs at most five linear passes
(two for file triggers), not a lookup per duplicate entry. A shared **65,536
merge-source direct-child visit budget**, charged before scanning each source,
bounds repeated anchor work across every job/group and file trigger. The
32/33-reuse boundary test uses a source with 2,002 direct children: 64,064 visits
succeed, 66,066 refuse. Nonmerge inputs do not consume this new budget.
Existing parser limits remain unchanged: 64 KiB source, 65,536 nodes, depth 32,
1,000 alias-chain resolution budget, validated aliases, 100 groups/jobs each.
The node/alias guards were not exhaustively stress-tested in this slice.

## Focused verification checklist

| Gate | Evidence |
| --- | --- |
| Native existing + new job tests | **21 passed**, zero failed/skipped/refused; `tests.log` |
| Focused differential `--merges` | **90 cases: 79 exact matches, 11 explicit refusals**; `results/differential-merges.log` |
| CLI check / lint | Check passed; lint exit 0, one unrelated `choose` unused-fails advice; `check.log`, `lint.log` |
| One pinned offline build/test session | Fresh fixture and ordinary CLI built; `build.sh`, `build-{probe,cli}.log`, `shell.log` |
| Strict TS + noUncheckedIndexedAccess | Passed; `results/tscheck.log` |
| Hygiene | No findings in touched TS lines after wrapping fixture literals; old findings remain. Blood unsupported; `results/hygiene.log` |
| Whitespace / index / protected inputs | `git diff --check`, empty index and unchanged legacy/packages/pins/defaults passed |

Differential cases include map/anchor merges, explicit position/duplicates,
quoted/tagged keys, nested file overrides, literal argv, schema failures and
budget/depth refusals. Existing native tests also retain the 1,001 independent
benign-alias control. No real-time sleeps or speed assertions. Gap cases are
counted as refusals, not equality successes. Existing full matrix includes the
new cases, but was deliberately **not** broadly rerun.

## Private artifacts and single verification

Owned OUT **`/tmp/ns-cli-job-merge.39w2H4`**, mode **0700**. CLI, fixture and
runner are owner-executable only. All logs and characterization sources remain
under OUT; no credentials, live state or server was used. Reverify once:

```sh
bash /tmp/ns-cli-job-merge.39w2H4/run.sh
```

Runner checks exact input/artifact hashes before isolated strict TS, the focused
differential and hygiene. It does not rebuild. Runtime has separate verified
network/PID namespaces, private tmp/sys/proc/dev, hidden host home, read-only
checkout/artifacts and only owned result output writable. Hang-only timeout;
children are awaited. Exact commands are in private `build.sh`, `run.sh` and
`runtime.py`; input hashes in `inputs.sha256`, ABI in `abi.log`.

Build evaluated the unchanged project flake offline with the known working host
Nix shell cache, then ran compiler/native tests under bwrap with owned copied
package cache/store and private tmp/network/PID. Blood's non-writable host-cache
warnings selected the private `/tmp` fallback and did not block execution.
Initial runtime setup failed **before any test**: `/results` could not be created
on the read-only root. Changed only the scratch runner's output mount to
`/tmp/results`; final focused runtime passed. No rebuild or tool workaround.

Tools: Blood **0.0.23 #304e45c1**, store vintage **ce5d0f30**, Clang **21.1.8**,
Bun **1.4.2**, Linux x86-64. Optimized ordinary CLI, command-local
`BLOOD_CPU=generic`, no target/optimization/default change. ELF64 dynamic PIE;
Nix-host preview only, not portable/release ABI qualification.

- CLI SHA-256: `ad2e0dc1db908e201ae55e2afbcd17018c19600b7f7ee589b32c1694289f2a4b`
- Fixture SHA-256: `de3c148fc95e6227764352d0f28bec8873c845834d25bf9cea118d1aaead2515`

Owned compiler store/package-cache copies were removed after verification;
the coordinator then ran `run.sh` once against the hashed artifacts: strict TS, all 90 differential cases with 11 explicit refusals, and hygiene returned 0. The owned build/artifact directory was removed; the local ignored `.cache/cli-job-merge-55beb60/` archive retains the small replay scripts, safe result and ABI metadata only. Optional ordinary paired
`jobs approve` was not exercised; no approval-byte or end-to-end admission claim.
No broad rerun, agents, staging, commits, push or goals.
