# Job configuration parity — regexp continuation after `d5081d8`

**Bounded compatibility, not a production cutover.** This continuation changes only job
file-pattern compilation/matching, its native dependency, tests and documentation under
`blood-client`. Cron and YAML behavior below is inherited unchanged from `d5081d8`.
The oracle remains the unchanged `packages/cli/src/jobs.ts` and `docs/jobs.md`, with Bun
**1.4.2** and locally locked Croner **11.0.1**. No JavaScript application runtime, fallback,
shell helper, runner execution/deadline change, lease/coordinator, approval workflow,
desktop/mobile or production-default change is included. The runner's only diff is the
matcher call, now propagating resource errors through its existing stop/release cleanup.

## Implemented

- Reuse the existing upstream-pinned Blood `schedule.CronSchedule` and its bounded
  `next_after_with_offset` search, rather than writing a timezone engine or assuming UTC.
  The pin remains `https://github.com/anomalyco/blood.git` at
  `f3fc22cb0beab5bef698feaf274a7d472deb61af`; the scheduler dependency is unchanged.
- For supported minute-resolution cron, fixed times shift to the first valid instant
  after a same-date DST gap and run on the first fold occurrence only. Intervals skip
  gaps and run on both fold occurrences. The offset callback reads the runner's local
  system timezone. Callback failures or offsets outside ±18 hours fail, never become UTC.
- Normalize `?`, case-insensitive standard presets, a literal zero seconds field, and an
  optional unrestricted year field (`*`/`?`). Nonzero/variable seconds and restricted years
  are refused. Reject numeric-prefix steps and overlarge steps that Croner rejects.
  Match Croner's whole-field wildcard rule for DOM/DOW: `0 0 */2 * MON` means odd dates
  **or** Mondays, not POSIX's leading-star AND rule.
- Retain the existing minute-change/polling integration and missed-occurrence policy.
  Only the currently observed minute is eligible; previous missed minutes are not replayed.
  Bounds/exhaustion, unavailable timezone, and gap shifts crossing calendar dates stop
  scheduling safely rather than guessing. No process start/stop/deadline code changed.
- Replace scalar regexp source normalization with standalone upstream QuickJS-NG
  `libregexp`, compiled without the JavaScript interpreter/runtime. Compile with flags
  **zero**, matching `new RegExp(pattern)` in the baseline. Convert Blood scalar strings
  to UTF-16 units; encode pattern units as CESU-8 for this engine's non-Unicode parser.
  Literal astral characters, escaped surrogates, dot/classes/quantifiers, lookahead and
  lookbehind, numbered/named references, boundaries, inline modifier groups and tested
  Annex B grammar now match Bun. No pattern rewriting, PCRE substitution, byte/scalar
  fallback or retry with relaxed limits is used. Invalid syntax and resource refusal fail
  explicitly; matching exhaustion is never interpreted as match or nonmatch.
- YAML mappings now use Bun-style last-decoded-key-wins lookup, including root `jobs`,
  groups, job fields and file-trigger fields. Only effective group values are validated;
  shadowed invalid argv/timeout/pattern/cron values do not become jobs. Duplicate job names
  in an effective job array still fail. Duplicate group replacement preserves its first
  insertion position for non-integer names. The 100-group bound counts distinct keys.

Unchanged safety checks include explicit approval of the **entire original YAML text**,
reapproval after any byte/comment change, no symlink config/following, 64 KiB config size,
100 groups/jobs per group, argv/NUL validation, 1–2147483647 ms timeouts, parser depth 32,
65,536 nodes and 1,000 alias expansions. Duplicate-key support does not bypass parsing
bounds or validate/execute a shadowed command.

## Native engine evaluation and bounds

Two maintained upstream snapshots were inspected, not system-version guesses:

| Candidate | Evaluation |
| --- | --- |
| `bellard/quickjs` at `a62efe500e6c9c59db8448b1c2976c25c8c95316` | Standalone regexp/Unicode code, UTF-16 input and host allocation/stack/timeout callbacks are suitable in principle. This snapshot lacks NG's public bytecode validator; it was not integrated or claimed differentially certified. |
| **`quickjs-ng/quickjs` at `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`** | Selected and tested. Build only `libregexp.c` and `libunicode.c` into a static archive; `cutils.h` is header-only here. No `quickjs.c`, interpreter, JavaScript executable, eval, subprocess matching or JS application fallback. Validate engine-produced bytecode before storing and before execution. |

The selected repository/revision is a **project-local Nix input**, locked by revision and
NAR hash in `blood-client/flake.lock`. The dev shell builds the small static library and
installs its upstream license. No vendored checkout, local Git pin, global package,
production flake or production package/default was changed. The now-unused Blood `regex`
direct dependency/lock entry was removed; `yaml` and `schedule` pins did not move.

The C boundary enforces 4,096 source UTF-16 units, 65,536 bytecode bytes and 65,536 input
UTF-16 units; Blood additionally bounds original UTF-8 source/input to 4,096/65,536 bytes
before conversion/allocation. Every compile/match has a fresh context with at most 1 MiB
live engine allocation payload and 4 MiB cumulative allocation requests (plus allocator
headers). Compilation's stack callback refuses displacement above 64 KiB, requested stack
space beyond that remainder, or more than 4,096 callback checks. Bounded source, buffers,
bytecode and allocations bound the compiler's unpolled loops; the compiler does not expose
a per-opcode interrupt. Unicode-set string hashing is unreachable with compile flags zero.

Execution uses the engine's existing deterministic interrupt hook, **not elapsed time**:
one successful callback allowance, then refusal at the second checkpoint. The pinned
engine checks every 10,000 selected control-flow/backtracking polling points, so execution
is refused by 20,000 such points. This is not a 20,000-instruction or character-comparison
limit: straight-line instructions, capture housekeeping and reference comparisons are
bounded by the separate code/input/heap caps. This backtracking engine is **not linear-time**
and no hard wall-clock guarantee is claimed. No counter is reset during a match, and no
retry, fallback or partial answer is returned on exhaustion. Runtime failure propagates
through the existing child-stop and lease-release defers, without changing their code.

Native tests inject allocation, stack-check and callback exhaustion on tiny benign inputs;
a Blood test injects a zero callback allowance on a simple literal search, then verifies
the normal allowance and a subsequent successful match. No catastrophic-backtracking
payloads, sleeps or runtime-speed assertions are used.

## Specific remaining gaps

| Area | Tested limitation |
| --- | --- |
| Cron seconds/years | `*/5 * * * * *` and `0 0 9 * * * 2026` are accepted by baseline, refused here. Only literal `0` seconds and unrestricted years work. |
| Calendar extensions | `L`, `LW`, `15W`, `MON#2`, `FRI#L`, explicit `+MON` AND logic, and ISO one-shot dates remain refused. |
| Impossible calendar dates | Croner accepts `0 0 30 FEB *` and yields no runs; the pinned scheduler refuses it at validation. |
| Calendar-date timezone skips | Pacific/Apia's 2011 skipped day is deliberately refused if a search would shift across the date boundary. Croner instead skips that occurrence. This is not an exact IANA/historical-transition certification. |
| Timing/range | Polling is still minute-resolution, not Croner's independent timers. Slow network/snapshot work can miss minutes. The Blood search has an 8,192-probe bound and signed nanosecond range; runner matching requires nonnegative wall time. It does not cover Croner's full year 1–9999 range. |
| RegExp resource limits | Baseline-valid expressions can be refused: source above 4,096 UTF-8 bytes, compiled code above 65,536 bytes, input above 65,536 UTF-8 bytes, or engine allocation/stack/work exhaustion. Even the benign search `z` in 12,000 `a` characters exceeds the deterministic execution allowance. It reports an error, not false, and the runner stops/releases through existing cleanup. |
| RegExp certification scope | All 98 in-budget regexp syntax/semantics cases agree with Bun; no known accepted semantic difference remains in this matrix. This is not exhaustive ECMAScript/Test262 certification, nor a promise that every baseline-valid pattern fits the budgets. Blood strings are valid Unicode scalar UTF-8; literal unpaired-surrogate configuration values/paths and ill-formed filesystem bytes are not certified. ASCII regexp source escapes such as `\uD800` are supported; no flags option was added. |
| YAML outside the tested mapping subset | Unquoted numeric group key `jobs: {1: []}` is accepted/coerced by Bun but refused here. General scalar coercion, tagged values, merge keys and integer-key enumeration are not certified by duplicate-key coverage. Existing conservative alias/depth/node/size limits remain stricter than the oracle. |

These are blockers to claiming complete `cli-server` job-language parity. No default
runner or service should be switched on this evidence alone.

## Deterministic verification

`interop/job-configuration.ts` drives an isolated, non-dispatched/non-installed Blood
stdin/stdout probe (`cli/jobs_fixture.blood`). It never executes any configured argv.
Every source/pattern/path is a small benign fixture. The native process has `PATH=/absent`
and a nonexistent legacy CLI. Separate oracle processes run with explicit `TZ`, with
**no Croner timezone override**, so local-system timezone behavior is tested on both sides.
No sleeps, real-time deadlines or speed assertions establish correctness; the subprocess
60-second timeout is only a hang safety cap.

The differential suite contains **152 cases**: 138 equality cases and 14 explicit
baseline-valid refusals (12 inherited cron/YAML gaps and two new regexp resource limits).
All **98 in-budget regexp cases** require equal acceptance and identical match vectors;
there are no expected regexp semantic mismatches. Coverage includes a 42-case UTF-16
atom/repetition product, positive/negative assertions, references to absent/forward groups,
named/duplicate/escaped group names, inline modifiers, Annex B escapes/classes/braces,
NUL, invalid syntax and line terminators. It checks four upcoming instants per accepted
cron case, plus the same `job_cron_due` function used by the runner.
Zones: UTC, America/New_York, Europe/Berlin, Australia/Lord_Howe (30-minute transitions),
Asia/Kathmandu (fractional offset), and deliberate Pacific/Apia refusal. Gap cases fail
the test if they unexpectedly stop being the documented gap; they are not counted as
parity successes. Native tests also cover missing clocks, no missed-minute replay,
quantifier refusal, ECMAScript whitespace, duplicate-key ordering and bounds.

For example, New York's fixed `30 2 * * *` fires at `2026-03-08T07:00:00Z`, while the
interval `30 2,14 * * *` skips the gap and next fires at `18:30Z`. Fixed `30 1 * * *`
fires at `2026-11-01T05:30:00Z` but not `06:30Z`; the interval form fires at both.

Reproduce from `blood-client` with the documented PATH:

```sh
nix develop path:. --command blood test
nix develop path:. --command blood check
nix develop path:. --command blood lint
nix develop path:. --command blood build nanosync_cli.main -o /tmp/ns-regexp-cli
nix develop path:. --command blood build nanosync_job_configuration_fixture.main -o /tmp/ns-regexp-probe
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun interop/job-configuration.ts /tmp/ns-regexp-probe
nix develop path:. --command sh -c 'clang -Wall -Wextra -Werror -O2 interop/job-pattern-test.c -lnanosync_regexp -o /tmp/ns-regexp-native-test && /tmp/ns-regexp-native-test'
nix develop path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o /tmp/ns-regexp-job-fixture
nix develop path:. --command sh -c 'clang -Wall -Wextra -Werror -O2 -pthread -DNANOSYNC_TESTS cli/jobs.c interop/job-process-test.c -o /tmp/ns-regexp-process && /tmp/ns-regexp-process /tmp/ns-regexp-job-fixture'
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun interop/cli-server.ts /tmp/ns-regexp-cli /tmp/ns-regexp-job-fixture
```

## Final gates and affected fixtures

| Check | Result / log |
| --- | --- |
| Full Blood tests | **223 passed**, 0 failed/skipped/refused (161 executed, 62 cached); `/tmp/ns-regexp-tests.log` |
| Full Blood check / lint | Passed; **0 lint findings**; `/tmp/ns-regexp-{check,lint}.log` |
| CLI and test-probe builds | Both passed; `/tmp/ns-regexp-build-{cli,probe}.log` |
| Configuration differential | **152 cases passed**, including 98 in-budget regexp equality cases and two explicit regexp resource refusals; 12 inherited cron/YAML refusals remain; `/tmp/ns-regexp-differential.log` |
| Native regexp boundary/budget tests | Passed with `clang -Wall -Wextra -Werror -O2`; `/tmp/ns-regexp-native.log` (empty) |
| Disposable CLI/server/job fixture | Passed with final copied CLI, approved native argv job, approval-change shutdown and absent legacy helper; `/tmp/ns-regexp-cli-server.log` |
| Native deadline/process-group fixture | Passed unchanged, with benign native argv fixture and deterministic pipe/deadline injection; `/tmp/ns-regexp-process.log` (empty) |
| TypeScript fixture | Strict/noUncheckedIndexedAccess typecheck passed; `/tmp/ns-regexp-tscheck.log` (empty) |
| Codehygiene | Executed twice: **both new C files have no squiggles**. Existing TypeScript matrix retains six compact-layout warnings and one unchanged dense comparison; kept rather than refactoring unrelated fixture layout for this early-preview tool. No clean whole-file claim. `/tmp/ns-regexp-codehygiene{,-final}.log`. Blood is unsupported. Installed 0.5.0 advertises 0.8.0; no update performed. |
| Scope/hygiene | `git diff --check` passed; no staging/commits/pushes/delegation or goal updates. Cron, YAML rules, process/deadline/lease/approval/argv implementation, desktop/mobile and production defaults untouched. The runner diff is only the file matcher call and error propagation. |

Final binaries are `/tmp/ns-regexp-cli`, `/tmp/ns-regexp-probe`,
`/tmp/ns-regexp-job-fixture`, `/tmp/ns-regexp-process` and `/tmp/ns-regexp-native-test`.
No application artifact was installed. The unrelated full command/help matrix, all
client/daemon/server fixture families, exhaustive Test262, non-Linux targets and hard
wall-clock bounds were not certified. Earlier `/tmp/ns-job-parity-*` evidence belongs
to `d5081d8`, not these final binaries.
