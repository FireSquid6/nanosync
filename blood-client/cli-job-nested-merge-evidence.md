# Bounded nested job/file YAML merges (base e0be338; t41 integrates)

Started clean at `e0be338`. Production: `cli/jobs_config.blood` only, private
helpers; unchanged callers approval/runner/fixture → `parse_jobs`. Focused native
and existing `interop/job-configuration.ts --merges` tests extended. No exports,
dependencies, pins, parser defaults, approval bytes or runner equality changed.
This extends [the preceding merge slice](cli-job-merge-precedence-evidence.md).

## Exact phases and result

1. **Before editing:** isolated, network/PID-unshared Bun **1.4.2**, original
   `packages/cli/src/jobs.ts`, Croner **11.0.1**. Eleven assertions characterized
   nested job/file merges: each map's explicit final value beats its inherited
   value; otherwise first source wins, including a first source's deeper inherited
   value versus a later source's explicit value. Repeated/mixed sources retain
   encounter order. `characterize.ts`, `characterization.log` retained.
2. **Implementation:** the same node-ID map resolver handles destinations and
   nested sources. Resolve a source's effective fields before filling destination
   gaps; validate every source, even entirely shadowed ones. Only small field maps
   containing existing node IDs are allocated; no YAML subtree cloning or merged
   document serialization. Root/groups never use this resolver.
3. **One pinned offline build session:** proven host `nix develop --offline
   --no-write-lock-file path:./blood-client` runner, then bwrap private network/PID/
   tmp, read-only host/checkout and owned writable compiler store/package-cache/OUT.
   Native tests → CLI check → lint → fixture build → optimized ordinary CLI build.
   Command-local `BLOOD_CPU=generic`, no build-default change. Compiler's read-only
   host-cache warnings selected private `/tmp/blood-cache-1000`; no host cache was
   written. `build.sh`, `shell.log`, `tools.log`, phase logs retained.
4. **One isolated runtime:** hash check → strict TS with
   `--noUncheckedIndexedAccess` → existing `--merges` differential → hygiene.
   Proven runner verifies separate network/PID namespaces, hides host home, mounts
   source/artifacts read-only, writes only owned results/private tmp, and awaits
   subprocesses. Timeouts are hang protection, not performance assertions.

| Focused gate | Evidence/result |
| --- | --- |
| Native job tests | **27 passed**, zero failed/skipped/refused; `tests.log` |
| CLI check / lint | Passed; existing unrelated `choose` unused-fails advice only |
| Fixture / ordinary CLI | Each built once, offline; `build-{probe,cli}.log` |
| Strict TS | Exit 0; `results/tscheck.log` |
| Existing `--merges` differential | **173 cases: 151 result matches, 22 explicit refusals**; `results/differential-merges.log` |
| Hygiene | Exit 0; Blood unsupported. One touched-line dense-label warning intentionally retained: descriptive interpolations, not nested control flow. Other warnings pre-existing; `results/hygiene.log` |
| Whitespace/protected inputs/index | `git diff --check`, unchanged packages/locks/defaults/approval/runner, empty index verified |

## Bounds and unchanged behavior

The existing **65,536-unit merge-only budget** remains shared across all groups,
jobs, file maps and nested expansion. Every source visit (including repeated
aliases and fully shadowed sources) costs `1 + direct_child_count`; source
sequences retain the same charge, including null/empty members. Nested source
maps are charged once on entry, not again as destinations. Top-level nonmerge
maps remain uncharged. Existing 32/33 source-reuse boundaries, empty/null/repeated
key boundaries and **68,102-visit nonmerge control** still pass unchanged.

An explicit **32 effective mapping-level maximum** (destination depth 0 through
source depth 31) also bounds alias-linked nesting independent of syntactic depth.
Tests in both job/file scopes admit a 31-edge alias chain and refuse 32 edges.
Branching repeated references use the same shared budget, not independent child
allowances: a depth-12 binary reuse graph costs **45,050 units** and succeeds;
depth 13 costs **90,106** and is refused before completing expansion. Ignored
final-duplicate `defs` groups only hold anchors; no executable command is run.
Native tests assert `Failure.code = OPERATION_FAILED` and exact messages:

- `YAML merge depth limit exceeded`
- `YAML merge work budget exceeded`

Existing cycle rejection, 64 KiB input, 65,536 nodes, syntactic depth 32 and alias
resolution limits are untouched. No free recursive expansion, unbounded cycles,
new index-based sequence walk or parser-limit weakening. The budget counts
container/direct-child visits as before, with fixed schema-sized field lookups.
Root/groups merges, nonmapping sequence members and direct null sources remain
refused; existing syntactic/decoded-key/null/sequence cases remain in `--merges`.
Nested invalid/null/unknown sources remain refusals, including shadowed sources.
Differential comparisons intentionally exclude diagnostic strings; no general
oracle-message parity claim.

## Retained runner / ABI

Owned OUT, mode **0700**: `/home/firesquid/.cache/ns-cli-nested-merges.uyqSVS`.
Artifacts, compiler store/cache, scripts, exact input hashes and logs remain for
**one t41 coordinator replay**, with no rebuild needed:

```sh
bash /home/firesquid/.cache/ns-cli-nested-merges.uyqSVS/run.sh
```

`inputs.sha256` checks source, oracle, locks, artifact and script hashes before
execution. Runtime result logs are under `results/`; `abi.log` records ELF details.
Blood **0.0.23 #304e45c1**, store vintage **ce5d0f30**; Clang **21.1.8**,
Linux x86-64, generic CPU. ELF64 dynamic PIE with Nix glibc **2.44-25** loader,
Nix library RUNPATH (also the existing checkout `outputs/out/lib` entry), version
needs including **GLIBC_2.42** and **GLIBC_ABI_DT_RELR**. This is Nix-host preview
verification, **not portable/release ABI qualification**.

- CLI SHA-256: `d8147b66d2f07f8c348f9362acc35169a28ace510922631f0a5b9729f5b524f0`
- Fixture SHA-256: `6eabf9e50ca816d20eeb52c176075980d6850a80fe57c9dd15273008f8b332a1`

Skipped broad matrices and optional actual paired approve/run; no end-to-end
admission or full YAML parity claim. No dependencies, goals, commits, push,
agents, mobile, host installation or live-state operations. No safety blocker
encountered; bounded refusal behavior was not weakened. The coordinator
independently ran the hashed replay once: strict TS, hygiene and all 173
differential cases (22 explicit refusals) passed. No rebuild or broader rerun.
Owned scratch was removed; local ignored `.cache/cli-nested-merges-e0be338/`
retains scripts, hashes and safe ABI/result metadata. No parity checkbox closes here.
