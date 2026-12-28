# Job configuration continuation — starting at `3223473`

**Partial parity, not a production cutover.** This work only changes job configuration,
cron matching integration, tests and documentation under `blood-client`. The oracle is
the unchanged `packages/cli/src/jobs.ts` and `docs/jobs.md`, with Bun **1.4.2** and the
locally locked Croner **11.0.1**. No Bun/TypeScript runtime fallback, shell helper,
process-runner, lease/coordinator, approval workflow or installation change is included.

## Implemented

- Reuse the existing upstream-pinned Blood `schedule.CronSchedule` and its bounded
  `next_after_with_offset` search, rather than writing a timezone engine or assuming UTC.
  The pin remains `https://github.com/anomalyco/blood.git` at
  `f3fc22cb0beab5bef698feaf274a7d472deb61af`; no dependency or lockfile changes.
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
- Reuse the pinned linear-time regexp matcher, with narrow source normalization:
  `\d`/`\w` use JavaScript's ASCII sets; `\s` uses ECMAScript whitespace (including BOM,
  excluding NEL); complements are supported outside bracket classes. Dot excludes LF,
  CR, LS and PS. Ordinary grouping, alternation, ASCII ranges and greedy/lazy bounded
  repetition still use the maintained matcher. Refuse stacked quantifiers, unsupported
  escapes, nested classes, lookaround, named groups and inline flags rather than applying
  their different library meanings. This is **not** a full ECMAScript parser or engine.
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

## Specific remaining gaps

| Area | Tested limitation |
| --- | --- |
| Cron seconds/years | `*/5 * * * * *` and `0 0 9 * * * 2026` are accepted by baseline, refused here. Only literal `0` seconds and unrestricted years work. |
| Calendar extensions | `L`, `LW`, `15W`, `MON#2`, `FRI#L`, explicit `+MON` AND logic, and ISO one-shot dates remain refused. |
| Impossible calendar dates | Croner accepts `0 0 30 FEB *` and yields no runs; the pinned scheduler refuses it at validation. |
| Calendar-date timezone skips | Pacific/Apia's 2011 skipped day is deliberately refused if a search would shift across the date boundary. Croner instead skips that occurrence. This is not an exact IANA/historical-transition certification. |
| Timing/range | Polling is still minute-resolution, not Croner's independent timers. Slow network/snapshot work can miss minutes. The Blood search has an 8,192-probe bound and signed nanosecond range; runner matching requires nonnegative wall time. It does not cover Croner's full year 1–9999 range. |
| **RegExp UTF-16 semantics** | **Accepted patterns can still match differently.** For the filename `😀`, JavaScript `^.$` is false and `^..$` true; Blood produces true and false. Dot/negated classes/quantifiers and literal astral characters are scalar-based, not UTF-16-unit-based. Do not assume arbitrary approved patterns have baseline semantics. |
| RegExp syntax | Lookahead, lookbehind, backreferences, named groups, word boundaries, identity letter escapes (`\A`, `\p` without flags), `\u{...}` without flags, nested classes and complement escapes inside classes are refused. Unescaped literal `{` must be escaped. Some of these are valid JavaScript; full Annex B, surrogate escapes and all class grammar are not certified. No PCRE or byte-mode substitution is claimed equivalent. |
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

The differential suite contains **72 cases** (52 equality cases, 18 explicitly refused
baseline-valid cases, 2 admitted UTF-16 semantic differences). It checks four upcoming
instants per accepted cron case, plus the same `job_cron_due` function used by the runner.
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
nix develop path:. --command blood build nanosync_cli.main -o /tmp/ns-job-parity-cli
nix develop path:. --command blood build nanosync_job_configuration_fixture.main -o /tmp/ns-job-configuration
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun interop/job-configuration.ts /tmp/ns-job-configuration
```

## Final gates and affected fixtures

| Check | Result / log |
| --- | --- |
| Full Blood tests | **221 passed**, 0 failed/skipped/refused (151 executed, 70 cached); `/tmp/ns-job-parity-tests.log` |
| Full Blood check / lint | Passed; **0 lint findings**; `/tmp/ns-job-parity-{check,lint}.log` |
| CLI and test-probe builds | Both passed; `/tmp/ns-job-parity-build-{cli,probe}.log` |
| Configuration differential | **72 cases passed with the 20 explicit gaps distinguished above**; `/tmp/ns-job-parity-differential.log` |
| Disposable CLI/server/job fixture | Passed with the final copied CLI, approved native argv job, approval-change shutdown and legacy helper absent; `/tmp/ns-job-parity-cli-server.log` |
| Native deadline/process-group fixture | Passed using the benign native job fixture and deterministic pipe/deadline injection; `/tmp/ns-job-parity-process.log` (empty on success) |
| New TypeScript fixture | Strict/noUncheckedIndexedAccess typecheck passed; `/tmp/ns-job-parity-tscheck.log` (empty) |
| Codehygiene | Executed twice on the new supported TypeScript file. Dense signatures/scenario lines were simplified; seven compact test-matrix layout/comparison diagnostics remain. **Not a clean codehygiene claim**; `/tmp/ns-job-parity-codehygiene.log`. Blood is not a supported codehygiene language. The installed 0.5.0 advertises 0.8.0; no update performed. |
| Scope/hygiene | `git diff --check` passed; no staged changes; baseline files, package pins, process/deadline code, coordinator and goals untouched. Runner edits are confined to the cron matching call. |

The first native-process invocation omitted its required fixture argument and hit its
`argc` assertion. The corrected invocation with `/tmp/ns-job-parity-fixture` passed;
that invocation-error log is retained separately as
`/tmp/ns-job-parity-process-invalid-invocation.log`. It was not a production-code failure.

Final binaries are `/tmp/ns-job-parity-cli`, `/tmp/ns-job-configuration`,
`/tmp/ns-job-parity-fixture` and `/tmp/ns-job-parity-process`. No artifact was installed.
The unrelated full command/help matrix, all client/daemon/server fixture families and
non-Linux release targets were not rerun for this job-only continuation.
