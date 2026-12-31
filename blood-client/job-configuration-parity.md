# Job configuration parity — next-due timer continuation after `d0563c8`

The timing evidence below is retained from that continuation. The bounded
[t41 timer-state slice after d847537](cli-linux-parity-evidence.md#fifth-slice-bounded-monotonic-timer-parity-after-d847537)
now resolves the six characterized wall-jump decision differences with Blood-only
per-timer monotonic deadlines/re-arm. Historical gate counts below are not new runs.
The subsequent bounded
[one-shot grammar slice](cli-linux-parity-evidence.md#second-slice-one-shot-timestamp-grammar-after-2e1b04b)
after `2e1b04b` adds compact offsets and exact `24:00`; its 394-case results do not
replace or claim reruns of the historical process/server gates below.

**Bounded compatibility, not a production cutover.** This continuation changes only job
timing, narrow minute-only ISO acceptance, tests and documentation under `blood-client`.
The parser/search, YAML and regexp engines/budgets from `d0563c8` are otherwise unchanged.
The oracle remains the unchanged `packages/cli/src/jobs.ts` and `docs/jobs.md`, with Bun **1.4.2** and locally
locked Croner **11.0.1**; the fixture asserts both versions. No dependency/pin change,
JavaScript application runtime/fallback, shell helper, process execution/deadline change,
lease/coordinator, approval workflow, desktop/mobile or production-default change is
included. Cron now has cached next-due timers, independent of the manual/file polling
cadence. Dispatch still uses the unchanged `start_job`: binding/approved bytes, interruption,
lease heartbeat, binding/approved bytes again, interruption, then the exact approved argv.

## Implemented

- Reuse the existing upstream-pinned Blood `schedule.CronSchedule` and its bounded
  `next_after_with_offset` resolver; no timezone engine, UTC substitution or new dependency.
  The pin remains `https://github.com/anomalyco/blood.git` at
  `f3fc22cb0beab5bef698feaf274a7d472deb61af`. Its source has private field masks, only
  five-field parsing, no seconds/years/calendar extensions, and rejects impossible dates.
  An adapter is therefore necessary rather than pretending the library already has these features.
- Narrowly port Croner 11.0.1's strict list/range/step grammar and calendar predicates:
  5/6/7 fields, nonzero/variable seconds, year lists/ranges/steps (grammar 1–9999), `L`,
  `LW`, `nW`, nth/last weekdays (including ranges/steps), and explicit `+` AND logic.
  Preserve whole-field wildcard DOM/DOW rules, `?`, case-insensitive names/presets,
  ECMAScript whitespace and rejection of numeric-prefix/overlarge steps. Attribution:
  `licenses/croner.md`. Impossible dates now parse successfully and have no occurrences.
- Materialize the matching day list for each selected calendar month and pass the resulting
  five-field expression to the pinned scheduler. For each selected second, subtract that
  second from the callback's local UTC offset. This moves the civil minute origin, **not**
  the physical transition instant, so seconds work with the existing gap/fold resolver.
  Choose the earliest result across seconds. Offset failures/out-of-bounds fail explicitly.
- Fixed times shift to the first valid instant after a same-date gap and run on the first
  fold occurrence only; interval forms skip gaps and run on both fold occurrences. Fixed
  gaps crossing a calendar date (including Apia 2011) now retry with the library's `.Skip`
  policy instead of refusing the entire schedule. No hand-written transition search was added.
- ISO one-shots with seconds or ordinary minute-only `YYYY-MM-DDTHH:mm` work with
  explicit offsets or the local system timezone. Minute-only local, `Z` and `±HH:mm`
  forms insert `:00` and pass through the same strict parser, not a new date normalizer.
  One-shots retain milliseconds (extra fractional digits truncate as `Date.parse` does). Local
  folds use the earlier occurrence; local one-shot gaps preserve the requested position
  within the gap, rather than cron's first-valid rule. Resolve through the same pinned
  scheduler, then apply the pre-transition offset for a nonexistent one-shot civil time.
- `jobs_timing.blood` caches one next-due instant per scheduled job (at most 100 in the
  selected group), reusing `next_job_cron` and its existing search/offset bounds. Idle
  waits select the earliest cron target, next manual/file poll or existing 25 ms signal/reap
  service cap, without rounding fractional targets to seconds or the service cap. Manual/file
  polling is still one second after poll work; it no longer gates cron dispatch or searching.
- Like Croner 11.0.1, one **pending callback** survives blocked work and fires once on
  resumption, even when late. Re-arm strictly after the newly observed wall time, not after
  the old target: no missed-occurrence replay, catch-up loop or repeated one-shot. Cron at
  startup is strictly future; one-shots retain Croner's inclusive one-second startup grace
  (at JavaScript millisecond precision). Search/offset failures stop safely, empty schedules
  stay inactive, and no process start/stop/deadline code changed. The stateless
  `job_cron_due` current-second helper remains only for configuration/probe tests.
- Replace scalar regexp source normalization with standalone upstream QuickJS-NG
  `libregexp`, compiled without the JavaScript interpreter/runtime. Compile with flags
  **zero**, matching `new RegExp(pattern)` in the baseline. Convert Blood scalar strings
  to UTF-16 units; encode pattern units as CESU-8 for this engine's non-Unicode parser.
  Literal astral characters, escaped surrogates, dot/classes/quantifiers, lookahead and
  lookbehind, numbered/named references, boundaries, inline modifier groups and tested
  Annex B grammar now match Bun. No pattern rewriting, PCRE substitution, byte/scalar
  fallback or retry with relaxed limits is used. Invalid syntax and resource refusal fail
  explicitly; matching exhaustion is never interpreted as match or nonmatch.
- Explicit standard YAML string tags on scalar group keys retain decoded text before
  the same duplicate replacement and property ordering. Only the exact parser-resolved
  URI `tag:yaml.org,2002:str` is allowed for strings. The later
  [bounded bool/null slice](#t41-lowercase-boolean-and-null-group-key-slice-after-a1768f3)
  additionally accepts only plain lowercase `true`/`false` under the standard bool URI
  and plain lowercase `null` under the standard null URI; no arbitrary/local tags.
- YAML mappings now use Bun-style last-decoded-key-wins lookup, including root `jobs`,
  groups, job fields and file-trigger fields. Only effective group values are validated;
  shadowed invalid argv/timeout/pattern/cron values do not become jobs. Duplicate job names
  in an effective job array still fail. Duplicate group replacement preserves its first
  insertion position for non-integer names. Group keys now coerce ordinary scalar booleans,
  nulls, safe integers/finite floats and `.inf`/`.nan` to Bun/JavaScript property strings.
  Reuse Blood's shortest-round-trip formatter, changing only JavaScript's decimal/exponent
  threshold and negative-zero spelling. Numeric aliases/quoted numeric strings collide
  **after** coercion. Canonical array-index keys 0–4294967294 enumerate numerically before
  the other keys; 4294967295 and quoted `01` retain insertion order. The 100-group bound
  counts distinct coerced keys, not source entries. Value/argv coercion is not broadened.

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
before conversion/allocation. Except for the bounded 1–16-byte ASCII-alphanumeric literal path
[below](#fixed-width-ascii-alphanumeric-follow-up-at-f20e766) and the
[bare ASCII class path](#bare-ascii-alphanumeric-class-slice-after-1f55984) and the
[single same-band ASCII range path](cli-ascii-range-evidence.md), every compile/match has a fresh context with at most 1 MiB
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
a Blood test injects a zero callback allowance on the engine-only `[z-z_]` search, then verifies
the normal allowance and a subsequent successful match. No catastrophic-backtracking
payloads, sleeps or runtime-speed assertions are used.

## Specific remaining gaps

| Area | Tested limitation |
| --- | --- |
| ISO grammar | Ordinary minute/second local/`Z`/`±HH:mm` forms, compact `±HHmm` offsets and exact `24:00` end-of-day now agree in the bounded matrix. End-of-day minutes, seconds and every supplied fractional digit must be zero; the validated civil date rolls before local gap/fold resolution. Bun normalizes `2026-02-30T09:00:00Z` and `2026-02-30T24:00Z`; Blood deliberately refuses both. The [bounded UTC/GMT suffix slice](#t41-literal-space-utcgmt-one-shots-after-e1abe16) additionally accepts only those two proven zero-offset names on the existing literal-space civil-date/clock subset. This is not general JavaScript `Date.parse` or arbitrary legacy-date support. No libc `mktime` substitution or silent invalid-date normalization. |
| Blocking and clock changes | Production snapshot and standalone Curl periodic/admission heartbeat workers now service owner timers/reaping through joined waits; [deterministic admission tests](cli-job-backlog-evidence.md#standalone-curl-admission-heartbeat-at-903224c--t41) cover pending/skipped callbacks and safeguards, not general concurrent dispatch. Generic HTTP heartbeat, poll/claim/release/fs/approval/search remain serial; stuck I/O can delay join/stop. [Destructive poll stays serial pending policy/design](cli-job-backlog-evidence.md#destructive-poll-characterization-at-832aeda--t41-no-production-change), because heartbeat-style completion discard can newly abandon a consumed batch. The [32-case timer-state evidence](cli-linux-parity-evidence.md#fifth-slice-bounded-monotonic-timer-parity-after-d847537) certifies injected already-armed static timer decisions, not real clock jumps or exhaustive scheduling. [Paired live deadline cleanup](cli-job-backlog-evidence.md#real-configured-cli-timeout-at-1894db3--t41-opt-in-paired-observation) is ordinary unblocked observation, not watchdog-only/blocked-owner attribution or exact-latency certification. |
| Timestamp range | Blood timestamps are signed i64 nanoseconds (approximately 1677–2262); runner timers require nonnegative wall time. `0 0 9 * * * 2263` parses but yields no representable runs here, while Croner yields runs. A year-3000 ISO one-shot is refused. Covering Croner's year 1–9999 range requires a wider timestamp/dependency choice, not just grammar. |
| Search/offset budgets | Each `next_job_cron` has at most 7100 calendar-month iterations and a shared allowance of 8192 real timezone lookups across seconds/months (not 8192 per candidate). After refusal, callbacks return a placeholder until the separately bounded pinned resolver returns, and its result is discarded; no placeholder UTC result escapes. Exhaustion fails, with no partial answer/retry at relaxed limits. Original offsets must fit ±64800 seconds and the seconds-adjusted callback must too: at offset −18h, nonzero seconds are deliberately refused. Boundary failures and unavailable clocks are unit-tested. |
| Timezone certification | UTC, New York, Berlin, Lord Howe, Kathmandu and Apia agree for the tested transitions. The pinned scheduler probes offsets rather than carrying an IANA database. This is not exhaustive historical-transition, platform/tzdb or every-possible-callback certification. |
| RegExp resource limits | Baseline-valid expressions can be refused: source above 4,096 UTF-8 bytes, compiled code above 65,536 bytes, input above 65,536 UTF-8 bytes, or engine allocation/stack/work exhaustion. ASCII alphanumeric sources of 1–16 bytes now use bounded fixed-width byte search, so `z` in 12,000 `a` characters returns false. Bare bracket classes with 1–16 ASCII-alphanumeric member bytes also use bounded membership search; `[z]` on that input now returns false. Single bare ascending ranges within one ASCII digit/uppercase/lowercase band (including equal endpoints) additionally use two-bound byte search; `[z-z]` on that input now returns false. All other sources retain the engine limits: `[z-z_]` on that input still exceeds the deterministic execution allowance. See the [range implementation and verification handoff](cli-ascii-range-evidence.md). Exhaustion reports an error, not false, and the runner stops/releases through existing cleanup. |
| RegExp certification scope | All 98 in-budget regexp syntax/semantics cases agree with Bun; no known accepted semantic difference remains in this matrix. This is not exhaustive ECMAScript/Test262 certification, nor a promise that every baseline-valid pattern fits the budgets. Blood strings are valid Unicode scalar UTF-8; literal unpaired-surrogate configuration values/paths and ill-formed filesystem bytes are not certified. ASCII regexp source escapes such as `\uD800` are supported; no flags option was added. |
| YAML outside safe scalar keys | Untagged finite numeric keys must have magnitude ≤9007199254740991. Bun rounds `9007199254740993` to key `9007199254740992`, accepts `1e20` as a digit key, and coerces `0x10000000000000000`; Blood explicitly refuses these rather than promising general unsafe-number conversion. Scalar group keys explicitly resolving to `tag:yaml.org,2002:str` now retain decoded string text, including `!!str 01` → `01`, literal `true`/`null`, quoted forms, verbatim spelling and standard-URI handles (see the t41 slice below). The later bool/null slice adds only three lowercase plain spellings under their exact standard URIs; other typed spellings, other tag identities and collection keys remain refused, even where Bun accepts them. [Bounded root/job/file mapping merges](cli-job-root-merge-evidence.md) use the same limited resolver. The [group-map follow-up](cli-job-group-merge-evidence.md) separately admits unique nonrecursive sources with proven reverse-pair insertion at each merge encounter, explicit-value/first-source precedence and final numeric-index sorting. Nested and duplicate/normalized-colliding group sources remain explicitly refused; shared root/group/job/file work is capped at 65,536 units. Focused verification: 33 native tests; 371 differential cases (324 matches / 47 refusals), strict TS and pinned offline builds, with one independent hash-checked replay passed. Tags elsewhere, unpaired surrogates and general YAML value coercion remain unchanged/uncertified; existing alias/depth/node/size limits remain stricter than the oracle. |

The [nested group-source continuation at clean 46373bb](cli-job-group-merge-evidence.md#nested-group-source-continuation-at-clean-46373bb--blocked-no-acceptance-change)
is **blocked, with no parser/acceptance change**: reversing an effective source map
loses Bun's overlapping-group insertion order. Twenty opt-in oracle cases record
exact counterexamples/guards; they are not paired parity passes. Fresh native
tests, check/lint and probe build also fail before selection on unrelated baseline
interop `object_target` / `TEST_PRINCIPAL` load errors. Historical counts above
are not reruns; existing depth/work bounds, source approvals and pins are unchanged.

The [blocked-I/O slice after b0e9276](cli-linux-parity-evidence.md#sixth-slice-blocked-io-characterization-after-b0e9276)
adds six deterministic actual-scheduler service traces: available service during an
unresolved promise versus service withheld until completion. It does not inject the
full runner, execute argv or prove concurrent admission/cancellation. The missing
runner seam, overlap boundaries and staged runtime proof requirements are recorded
there; no concurrency fix or gate closure is claimed.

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

The original timing differential run contained **356 cases**: **347 equality cases**, eight explicit
baseline-valid refusals (including the two unchanged regexp budget refusals), and one
explicit signed-nanosecond range difference. These limitations fail the test if they stop
being the documented difference; they are **not** counted as parity successes. All
**98 in-budget regexp cases** remain unchanged and require equal acceptance/match vectors.

Cron coverage includes a 50-case DOM/weekday-modifier product, valid/invalid range and
step grammar, seconds, year restrictions, impossible dates, explicit/local ISO one-shots,
four upcoming instants (or exhaustion), the stateless `job_cron_due` helper, and the same
stateful timer/wait functions used by the runner. Zones: UTC, America/New_York,
Europe/Berlin, Australia/Lord_Howe (30-minute transitions), Asia/Kathmandu (fractional offset), and Pacific/Apia (skipped date).
YAML coverage includes scalar spelling/coercion, collisions, numeric ordering via a
separate order vector, duplicate replacement and bounds. Requests are batched under the
probe's existing input limits. Timer oracle cases replace only Date/setTimeout/clearTimeout
inside the isolated Croner oracle process, synchronously advancing injected observations.
They compare callback decisions, pending targets and exact bounded waits, including blocked
loops, fractional one-shots, startup grace and DST gap/fold cases. No configured argv runs
in the probe. Blood tests additionally cover sub-millisecond waits, earliest-target/poll
selection, timestamp/offset bounds, one-shot non-repetition/not-before behavior, negative
clocks, timezone failure and the unchanged YAML/regexp safeguards. The live disposable
CLI/server fixture also awaits a benign scheduled argv exit and signal-driven shutdown;
its result is event-synchronized, not a claim about real-world execution latency.

For example, New York's fixed `30 2 * * *` fires at `2026-03-08T07:00:00Z`, while the
interval `30 2,14 * * *` skips the gap and next fires at `18:30Z`. Fixed `30 1 * * *`
fires at `2026-11-01T05:30:00Z` but not `06:30Z`; the interval form fires at both.

Reproduce from `blood-client` with the documented PATH:

```sh
nix develop path:. --command blood test
nix develop path:. --command blood check
nix develop path:. --command blood lint
nix develop path:. --command blood build nanosync_cli.main -o /tmp/ns-timing-cli
nix develop path:. --command blood build nanosync_job_configuration_fixture.main -o /tmp/ns-timing-probe
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun interop/job-configuration.ts /tmp/ns-timing-probe
nix develop path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o /tmp/ns-timing-job-fixture
nix develop path:. --command clang -Wall -Wextra -Werror -O2 -pthread -DNANOSYNC_TESTS interop/job-process-test.c cli/jobs.c -o /tmp/ns-timing-job-process-test
/tmp/ns-timing-job-process-test /tmp/ns-timing-job-fixture
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun interop/cli-server.ts /tmp/ns-timing-cli /tmp/ns-timing-job-fixture
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts interop/cli-server.ts
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun test ../packages/cli/tests/jobs.test.ts ../packages/server-core/tests/jobs.test.ts
```

## Final gates and affected fixtures

| Check | Result / log |
| --- | --- |
| Full Blood tests | **234 passed**, 0 failed/skipped/refused; `/tmp/ns-timing-tests.log` |
| Full Blood check / lint | Passed; **0 lint findings**; `/tmp/ns-timing-{check,lint}.log` |
| CLI and test-probe builds | Both passed; `/tmp/ns-timing-build-{cli,probe}.log` |
| Configuration/timer differential | **356 cases passed**: 347 equality, eight explicit refusals, one explicit timestamp-range difference; `/tmp/ns-timing-differential.log` |
| Disposable CLI/server/job fixture | Passed with newly built CLI/benign native argv fixture, scheduled cron execution, group isolation, signal stop, approval-change shutdown and absent legacy helper; `/tmp/ns-timing-cli-server.log` |
| Native process/deadline fixture | Built with strict Clang warnings and passed injected expiry/group cleanup, without sleep/deadline assertions; `/tmp/ns-timing-{build-process-test,process-test}.log` |
| Baseline affected job tests | **18 passed**, 0 failed (CLI and server-core); `/tmp/ns-timing-baseline-jobs.log` |
| TypeScript fixtures | Both strict/noUncheckedIndexedAccess typechecks passed; `/tmp/ns-timing-tscheck.log` (empty) |
| Codehygiene | Executed on both touched TS files, reviewing only changed lines. One new `duplicate_block` warning at fake-timer dequeue is a false positive: removing the selected callback and invoking it are required separate operations; no abstraction/refactor added for it. Other warnings are unchanged fixture code. No whole-file clean claim. `/tmp/ns-timing-codehygiene.log`. Blood is unsupported. Installed 0.5.0 advertises 0.8.0; no update performed. |
| Scope/hygiene | `git diff --check` passed; no staging/commits/pushes/delegation or goal updates. Process execution/deadlines/lease/approval/argv safeguards, dependency pins, desktop/mobile and production defaults untouched. |

Final binaries are `/tmp/ns-timing-cli`, `/tmp/ns-timing-probe`,
`/tmp/ns-timing-job-fixture` and `/tmp/ns-timing-job-process-test`. No application artifact
was installed. Standalone native regexp boundaries were not rerun (code/dependencies
unchanged; previous `/tmp/ns-regexp-*` evidence belongs to `75ca03d`). The unrelated full
command/help matrix, all client/daemon/server fixture families, exhaustive
Date.parse/ECMAScript/IANA certification, non-Linux targets, exact OS-clock-jump equivalence
and hard wall-clock bounds were not checked.

## Two-clock characterization after `ee725bc`

**Historical characterization, superseded for timer decisions by the
[t41 state-machine evidence](cli-linux-parity-evidence.md#fifth-slice-bounded-monotonic-timer-parity-after-d847537).**
The six differences described below are now regression assertions requiring equality;
no timestamp/grammar/resource/concurrency gap was closed by that change.

`interop/job-clock.ts` adds a separate, non-dispatched differential fixture against
unchanged Croner **11.0.1** on Bun **1.4.2**. Unlike the original timer oracle, fake
`setTimeout` deadlines use an independently supplied monotonic clock; fake `Date`
uses the supplied wall clock. Each row services at most the already-due timeout,
without draining a newly armed timeout. The unchanged Blood job probe receives the
same wall observations; `take_job_cron` has no monotonic input/state. No host clocks,
sleeps, configured commands or application state are involved.

**12 cases, six known decision differences**, not 12 parity successes. Forward wall
jumps do not advance a pending Croner timeout. On expiry, a backward jump can cause
Croner to re-arm an earlier civil occurrence instead of retaining Blood's old target.
Long waits recheck at 30 seconds; one-shots keep their original instant on an early
recheck and are still exhausted after firing. Equal-wall/different-monotonic cases
prove that changing only the existing wall predicate cannot match both outcomes.

The original injected oracle schedules/dequeues its fake timeouts using wall time;
its 394-case pass proves the existing co-advancing/blocked-loop observations, not
independent clock jumps. Its `cron.nextRun()` is a computed public query, **not the
captured target of the armed callback**. In particular it can be null after a forward
jump past one-shot grace while a timeout still exists and later fires. The new trace
therefore reports `timeoutAt` separately from `nextRun`, and does not compare either
to Blood's cached `pending` as if they were the same state. Blood's 25 ms capped
service waits are logged, not asserted equal to Croner's timeout duration.

No runtime code changed: matching both directions needs per-timer monotonic deadline
and re-arm state plus constructor/service/wait/caller changes, not one small scheduler
decision. Recommended next slice: explicitly authorize that Blood-only state-machine
change using the existing monotonic timer, preserve the native clocks/process controls
and 25 ms signal/reap/manual-poll behavior, and extend this differential to compare the
new state while retaining all existing timing tests. Exact counterexamples, commands,
verification and cleanup: [CLI evidence](cli-linux-parity-evidence.md#fourth-slice-two-clock-timer-characterization-after-ee725bc).

## t41 ISO spelling slice after 509378f

The parser now normalizes an ASCII whitespace date/time separator to `T`, using
its existing whitespace collapse. Only this new branch requires ASCII input and
excludes vertical tab; existing `T`/`t` spellings and their whitespace behavior are
unchanged. Confirmed new whitespace is space, tab, CR, LF and form feed, including
surrounding whitespace and repeated separators. Unicode whitespace and vertical
tab remain refused in space-separated spellings, even where Bun accepts them.

The supported core remains validated `YYYY-MM-DD` plus `HH:mm`, optional `:ss`
and optional seconds fraction, with local time, `Z`/`z`, or exact `±HH:MM`/`±HHMM`
offsets (hours 00–23, minutes 00–59). Exact zero-only `24:00` rolls the validated
civil date forward. Fractions truncate to milliseconds. Calendar validation,
signed-nanosecond bounds, local gap/fold resolution and timer policy are unchanged.
Date-only/basic ISO, non-padded dates, named zones, abbreviated offsets and Bun's
invalid-calendar rollover are not added.

Offline disposable evidence is at `/tmp/ns-t41-iso-NLiPiW/`: before/after JSON
matrices cover 1,096 spellings in UTC, America/New_York and Pacific/Apia. The first
unconstrained separator normalization admitted eight oracle-refused VT/U+2028/U+2029
variants; the final constraint refuses all eight. Focused tests also preserve the
previously accepted corresponding `T` spellings. Per zone, all 330 newly accepted
matrix spellings match Bun exactly; every previously accepted Blood matrix result
is unchanged. The final original-harness run passes 421 cases: 402 equality,
18 explicit refusals and one explicit range difference. The leading-VT spelling
that Bun accepts is one intentional refusal, not an equality claim. Scoped Blood
tests pass 31/31; CLI/probe builds, scoped check/lint and TypeScript checking pass.
Code hygiene reports no findings on changed TypeScript lines (Blood is unsupported).
No configured job is executed; no timer policy, dependencies or native code change.
The later [nonpadded space-date slice](#t41-nonpadded-space-date-slice-after-5a2f074)
adds only the oracle-confirmed literal-space subset; other historical refusals remain.

## t41 standard string group-key slice after 2572df6

`yaml_group_key` now accepts only scalar keys whose resolved tag bytes equal
`tag:yaml.org,2002:str`, then reuses `yaml_string`. The pinned YAML API resolves
verbatim tags, URI escapes and declared handles and disables numeric/null/bool
accessors for this string tag. It does not confuse local `!str`, arbitrary tags,
nonstring standard tags or a remapped `!!` handle with that URI. Source inspection
and native assertions establish this capability; no source-text tag detection,
parser modification, tag stripping or dependency change was needed.

Bun 1.4.2's unchanged `parseJobs` preserves `!!str 01` as `01` (not `1`),
`!!str True` as `True` (not `true`), `!!str NULL` as `NULL`, and quoted/escaped
scalar text after decoding. Canonical integer names still enumerate numerically;
`01` remains an insertion-ordered string. Equivalent tagged/quoted/plain keys
replace only the final group value without moving its first non-index position;
plain numeric `01` still produces a separate `1`. Anchors/aliases retain the tag.

The existing differential matrix now has **552 cases: 526 equality, 25 explicit
refusals and one range difference**, not 552 parity successes. It tests seven
standard-URI representations against 16 scalar/collection/invalid-name forms,
replacement/order/aliases, effective job validation and distinct group bounds.
The former `!!str 1` refusal is now equality; eight added refusal cases explicitly
retain unknown/nonstring tags and a tagged collection boundary. Native focused
job suites pass **41/41**. An additional retained 236-case before/after corpus
requires 117 standard-tag equality cases and 119 unchanged boundary results.

This is not general tag/merge/type support. For example, Bun accepts local `!str`
and an explicitly tagged `[dev]` collection key, but Blood still refuses them.
Other-field behavior is deliberately unchanged, including existing differences
such as Blood accepting `command: [!!int 1]` as text where Bun rejects it. No
broader tag rejection or acceptance was introduced. Parser options remain exactly
64 KiB / 65,536 nodes / depth 32 / 1,000 alias-resolution steps; the latter is a
per-`Doc.resolve` chain budget, **not** a global count of alias references. A
benign 1,001-reference repeated-key fixture still succeeds; undefined aliases
still fail. The previous documentation's “alias expansions” wording must not be
read as a total-reference cap.

Exact commands, ABI, offline artifacts and cleanup:
[CLI t41 evidence](cli-linux-parity-evidence.md#bounded-standard-string-yaml-group-keys-after-2572df6-t41).

## Multi-byte literal eligibility audit at e168cdb — stopped, docs only

Started clean at `e168cdbdfe2cc0df74ca9c623cf81312554416f1`, equal to local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already
up to date. No fetch/network or live-remote freshness claim. Read `5a2f074`'s
one-byte implementation/evidence, current pattern code/tests and configuration
matrix, and the unchanged Bun oracle. `packages/cli/src/jobs.ts` remains identical
to `5a2f074`: configuration calls `new RegExp(pattern)` and file dispatch calls
its no-flag `.test(path)`. The interop oracle still uses that parser and RegExp,
with Bun 1.4.2/Croner 11.0.1 assertions; neither oracle nor matrix was edited.

**The required algorithm gate fails.** Inspected executable standard-library
bodies from the pinned Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`),
not a benchmark or documentation-only complexity claim. The workspace toolchain
pin selects this bundled std store; `package.lock`'s upstream package commits
are not a separate std implementation. Bundled `sysroot.k2` SHA-256:
`a03bbe161e9e86bcfdc99735ba41288688cd59157e6ce8d5674aa0b778cb42c4`.

- `std.text.contains` and `std.text.find`/`find_from` reach `find_sub_in`, then
  `std.bytes.find` (`std/text.blood`, `std/text/ops.blood`, `std/bytes/ops.blood`).
- One-byte needles select `find_byte_one` → `std.bytes.find_byte`, preserving
  the prior one-byte fast path. Lengths 4–8 select `find_pair_u32`; other
  multi-byte lengths select `find_pair_slice`.
- `find_pair_slice` chooses two needle offsets via `find_pair_offsets`, scans
  candidate masks in 128/32-byte blocks, and calls `holds_at` at each candidate
  (shown lines 28, 44 and 50). No linear-time fallback or shared comparison
  allowance limits repeated verification.
- `holds_at` uses fixed-width comparisons for short needles, but above 16 bytes
  checks a tail word then loops over needle words (shown lines 15–22). Thus
  candidate verification can cost O(m) at each of O(n) starts: O(nm), not O(n+m).
  SIMD filtering does not supply a worst-case-linear guarantee. The actual
  `std.bytes.find` comment explicitly acknowledges up to `needle.len`
  comparisons per offset. The existing 4,096/65,536 caps alone do not establish
  the requested equivalently small work allowance for that product.

**Missing prerequisite:** a maintained pinned exact-byte substring search with
an auditable O(n+m) worst-case algorithm (for example Two-Way or KMP), or a
separately authorized explicit comparison-budget design. No such fallback exists
in the inspected call chain. Choosing a new dependency, custom engine, short-
needle-only cap or new work budget is outside this slice; none was introduced.

### Exact offline inspection and cleanup (t41)

Retained private OUT: `/tmp/ns-parity-cli-multiliteral.w0HkqW` (0700). From root:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-parity-cli-multiliteral.w0HkqW # mktemp -d /tmp/ns-parity-cli-multiliteral.XXXXXX
git merge --ff-only origin/blood-rewrite
(cd blood-client && blood --db "$OUT/store" show std.text.find_sub_in std.text.contains std.text.find std.bytes.find std.bytes.find_byte_one) > "$OUT/library-show.txt" 2>&1
# First show exits 2 only because the private helper is std.find_byte_one, not std.bytes.find_byte_one.
(cd blood-client && blood --db "$OUT/store" show std.text.find_from find_pair_slice find_pair_offsets find_byte_one find_pair_u32) > "$OUT/library-helpers.txt" 2>&1
(cd blood-client && blood --db "$OUT/store" show holds_at std.bytes.find_byte) > "$OUT/library-comparison.txt" 2>&1
rm -rf -- "$OUT/store"
git diff --check
git diff --cached --exit-code
```

Both corrected inspection commands exited 0. No binaries were built, so no new
CLI/native ABI or parity certification is claimed. Per the stop condition,
native/oracle tests, current matrix and CLI check/lint/build were **not run**.
All source/input caps, ASCII case/literal semantics, UTF-8 handling, compiled
nonliteral behavior and general regex/resource/security limits remain unchanged.
Only this evidence document changed. No C/FFI/dependencies/defaults, actual jobs,
credentials, host settings, agents, staging/commit/push/goals or other milestones.
Removed only the owned scratch Blood store; retained text evidence for t41 review.

## Bounded single ASCII alphanumeric search after 69a1d44

Clean baseline and fetched `origin/blood-rewrite` both resolved to `69a1d44`;
`git merge --ff-only origin/blood-rewrite` reported already up to date. An initial
ff-only attempt against divergent `origin/main` refused without changing files.

Only a one-byte source in `0..9`, `A..Z` or `a..z` gets a literal representation
inside the still-opaque `JobPattern`. Matching uses existing `str.contains`:
the pinned standard library's `find_sub_in` calls `std.bytes.find`, whose
one-byte case selects `find_byte_one`. With a single-byte needle this is bounded
linear byte search over at most 65,536 bytes. ASCII bytes cannot occur within
non-ASCII UTF-8 encodings, and these source characters have no special meaning
in no-flag JS RegExp. Search is exact/case-sensitive, unanchored and boolean;
Unicode surroundings, UTF-16 surrogate pairs, NUL and line breaks cannot change
that equivalence. There is no runtime failure fallback or retry.

The original 4,096-byte source guard precedes representation selection; the
65,536-byte path guard precedes either matcher, including an immediately matching
oversized literal path. Empty, punctuation/metacharacter, escape, non-ASCII and
multi-character sources still compile and execute through the unchanged QuickJS
boundary. UTF-16 conversion, flags zero, bytecode validation, compile/heap/stack/
work limits and error propagation there are untouched. Real callers remain
`parse_job`/`parse_jobs`, `run_jobs_with_heartbeat` and the configuration fixture; no
caller changes, provider/C/native ABI changes, dependencies or defaults were needed.

### Deterministic evidence

Private OUT: `/tmp/ns-parity-cli-literal.OVqvlD` (0700).

| Gate | Result |
| --- | --- |
| Original complete configuration matrix on pre-edit probe | **552 cases**, original 25 refusals and one range difference (`matrix-before.log`) |
| Extended complete configuration matrix | **634 cases: 608 equality, 25 explicit refusals, one range difference** (`matrix.log`) |
| Native job/config/cron/pattern/timing suites | **42 passed**, none failed/skipped/refused (`tests.log`); pattern-only first pass **8 passed** (`pattern-tests.log`) |
| Standalone native pattern boundary tests | Strict Clang build and execution passed (`build-native-pattern.log`, `native-pattern.log`) |
| CLI/probe check, lint, builds | Passed, **0 lint findings** (`check.log`, `lint.log`, `build-{cli,probe}.log`) |
| TS fixture strict/noUncheckedIndexedAccess check | Passed (`tscheck.log`) |
| Codehygiene | No findings on changed TS lines; only existing lines 60 and 280–285 flagged (`codehygiene.json`). Blood unsupported; installed 0.5.0 advertises 0.8.0, no update |

All original 98 in-budget regexp syntax/semantic cases remain present. The new
matrix covers all 62 eligible source bytes, empty/short misses and hits, case,
Unicode/NUL surroundings and non-ASCII digit lookalikes; long 12k misses, initial/
final hits, case misses and Unicode surroundings; and punctuation, empty, escape,
non-ASCII and multi-character controls. The former `z`/12k refusal is now equality;
`[z]`/12k retains an explicit refusal. The injected zero-poll native test now uses
`[z]`/6k and checks both ordinary success and a subsequent unrelated match.

Probe JSON transport itself is capped at 65,536 bytes, so the matrix now splits
batches by encoded bytes as well as count without changing the fixture. A full-size
path cannot fit that envelope. Therefore boundary evidence is deliberately paired,
not a claimed end-to-end differential at those sizes: unchanged Bun oracle checks
65,536/65,537-character paths (miss/final hit); native Blood assertions check literal
hits/misses at 65,536 bytes and refusal above it, including an immediate hit.
The existing nonliteral/source boundaries remain checked. No speed/deadline assertion.

### Exact commands, ABI and cleanup

From checkout root, using the pre-existing dependency directories (no install):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Actual directory created with mktemp -d /tmp/ns-parity-cli-literal.XXXXXX
OUT=/tmp/ns-parity-cli-literal.OVqvlD
export OUT BLOOD_OFFLINE=1 BLOOD_DAEMON=0
git fetch origin
git merge --ff-only origin/blood-rewrite
find . -name node_modules -prune -print > "$OUT/dependencies-before.txt"
# Before editing:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/probe-before")
# After editing:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_pattern_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/job-probe")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-pattern-test.c -lnanosync_regexp -o "$OUT/job-pattern-test")
"$OUT/job-pattern-test"
(cd blood-client && nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts)
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene interop/job-configuration.ts --json)
uname -sm
blood --version
file "$OUT/nanosync" "$OUT/job-probe" "$OUT/job-pattern-test"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/job-probe" "$OUT/job-pattern-test" blood-client/{flake.nix,flake.lock,package.lock} bun.lock
git diff --quiet 69a1d44 -- packages bun.lock blood-client/{flake.nix,flake.lock,package.lock,cli/jobs_pattern.c,cli/rpc.blood,cli/package.blood}
git diff --check
git diff --cached --exit-code
find . -name node_modules -prune -print > "$OUT/dependencies-after.txt"
diff -u "$OUT/dependencies-before.txt" "$OUT/dependencies-after.txt"
rm -rf -- "$OUT/store"
```

Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**,
Croner **11.0.1**; oracle function and version checks unchanged. Linux x86-64
host ELF64 PIE/SYSV; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No target/CPU override or portability claim. Full linkage/hashes: `abi.txt`.
CLI SHA-256 `f5740ddecaadfc5a978ed3c90d5d42488db037ed2fd525b47aa0b673c2b2ae97`;
probe `b5410a2f0874efa6b65eb8c63ae8ede964cdeaca806c7a95768439c349488d16`.

All oracle/probe children exited and were awaited. Probe runtime retains absent
PATH/legacy helper; configured argv remained data. Removed only the owned private
Blood store; pre-existing dependency directories retained unchanged. Inactive
binaries/logs remain in OUT for independent t41 review; remove that owned directory
after review. No actual jobs, network services, real secrets, host application
state, vendor edits, new dependencies, agents, staging/commit/push/goals or other
milestones. Git fetch was only repository synchronization. Full workspace/live
runner/PTY/other-platform and exhaustive ECMAScript gates were not run. Remaining
resource limits and other documented gaps are not waived; no default switch.

## t41 nonpadded space-date slice after 5a2f074

Started clean at `5a2f07436aded591c050631c8c2bd2a93c5bb2d8`, equal to local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already
up to date. There is no `origin/parity-cli` ref. No fetch/network was used, so live
remote freshness is not asserted. Read the configuration report, prior timestamp,
ISO-spelling and date-only evidence, parser/callers/tests, `docs/jobs.md`, actual
`packages/cli/src/jobs.ts` and installed Croner. `jobs.ts` remains byte-identical to
`fe20891` (SHA-256 `73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`).
The unchanged `interop/job-configuration.ts --oracle` function imports that parser
and Croner **11.0.1**, asserting it and Bun **1.4.2**; no Date.parse-only oracle or
pre-normalized legacy input substitutes for the supplied string.

### Characterization before implementation

Private retained OUT: **`/tmp/ns-parity-cli-date.rfTmsm`**. Scratch `characterize.py`
and `characterization.json`/`.log` record **250 exact strings × four process TZs ×
quoted JSON configuration/cron requests = 2,000 paired oracle/native observations**.
Zones are UTC, America/New_York, Asia/Kathmandu and Pacific/Apia, with no Croner
zone override. The unchanged oracle accepts `2026-6-1 09:00Z`, independent one-digit
month (`2026-6-01`) and day (`2026-06-1`), local/Z/z and both signs of colon/compact
full offsets, seconds, fractions and exact end-of-day. For example:

| Supplied string | TZ | Oracle next occurrence UTC |
| --- | --- | --- |
| `2026-6-1 09:00Z` | UTC / New York | `2026-06-01T09:00:00Z` |
| `2026-6-1 09:00` | New York | `2026-06-01T13:00:00Z` |
| `2026-6-1 09:00+0545` | New York | `2026-06-01T03:15:00Z` |
| `2026-3-8 02:30:15.125` | New York | `2026-03-08T07:30:15.125Z` (gap position retained) |
| `2026-11-1 01:30:15.125` | New York | `2026-11-01T05:30:15.125Z` (earlier fold only) |

The oracle also accepts invalid February/April rollover, non-zero sub-millisecond
end-of-day fractions, abbreviated/out-of-range offsets, slash dates, unpadded clock
fields and named zones. Those remain explicit Blood refusals, **not** parity claims.
Nonpadded `T`/`t`, date-only/colon-less clocks, zero/out-of-range month/day, `24:01`,
nonzero end-of-day seconds and minute fractions fail the actual oracle. Tabs,
CR/LF/FF/VT and NBSP can be accepted by the oracle but remain outside this new
literal-space subset; U+2028/U+2029 examples fail both. No generic legacy-Date grammar
is adopted.

### Small implementation and deterministic gates

Only 14 lines in the shared `parse_job_cron` path are added: for exactly two tokens,
require four decimal year digits, one/two decimal month/day digits (at least one
unpadded), and printable ASCII source, then pad month/day. Existing token collapse
allows repeated/surrounding **literal spaces only** for this branch. The existing
space-to-`T`, strict date/time parser, offset conversion, millisecond truncation,
exact-zero `24:00` check, signed-nanosecond bounds and local resolver do everything
else. Already accepted padded/`T` spellings and their existing whitespace rules
are untouched. No callers, public/native/provider ABI, timezone engine or dependencies
change. No hand-written date normalization, cron/timer policy or defaults change.

| Gate | Result / log in OUT |
| --- | --- |
| Original complete matrix on pre-edit probe | **634: 608 equality, 25 explicit refusals, one range difference**; `matrix-before.log` |
| Focused native cron tests | **13/13**, no failures/skips/refusals; `cron-tests.log` |
| Scoped native job/config/cron/pattern/timer tests | **43/43**, none cached/skipped/refused; `tests.log` |
| Complete extended matrix | **1,545: 1,208 equality, 336 explicit refusals, one range difference**; `matrix.log` |
| Before/after exploratory sweep | **272 previously accepted results unchanged; 972 new acceptances equal oracle; 756 retained refusals**; `verify-after.py`, `after.json`/`.log` |
| CLI + probe check/lint | Passed, **0 lint findings**; `check.log`, `lint.log` |
| CLI + probe builds | Passed; `build-cli.log`, `build-probe.log` |
| Strict TS fixture checking | Passed; `tscheck.log` (empty) |
| Code hygiene | No findings on touched TS lines; old findings in `codehygiene.json`. Blood unsupported. Preview 0.5.0 advertises 0.8.0; no update. |

The old single explicit refusal for `2026-6-1 09:00Z` is replaced by equality
coverage, not silently deleted. The new slice has **228 cases in each of four
zones**, covering cron occurrences and quoted config through the unchanged legacy
parser, both widths independently, valid/invalid leaps, boundary/range controls,
negative timestamps, offsets/fractions/end-of-day, gap/fold and excluded syntax.
Native assertions verify exact instants, strict-future exhaustion and unchanged
`once`/`local_once` storage; fake zone layers provide deterministic gap/fold checks.
All clocks/observations are supplied; no sleeps or latency assertions.

An initial new matrix case requested a negative-wall current-second `due` check.
The existing fixture intentionally refuses that, even for the already-supported
padded date (`signed-wall-control.json`). Final differential cases test pre-epoch
config acceptance and exhaustion from a nonnegative observation; native tests
assert the signed fractional timestamp directly. The existing nonnegative runner
wall constraint is not changed or claimed closed. A post-gate log-summary `tail -5`
was refused by the shell's tail implementation; gates themselves had completed
successfully and their logs were read directly.

### Exact offline commands, ABI and t41 cleanup

From checkout root, reusing pre-existing dependency directories (no install):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Created with mktemp -d /tmp/ns-parity-cli-date.XXXXXX
OUT=/tmp/ns-parity-cli-date.rfTmsm
export OUT BLOOD_OFFLINE=1 BLOOD_DAEMON=0
git merge --ff-only origin/blood-rewrite
find . -name node_modules -prune -print > "$OUT/dependencies-before.txt"
# Before edits:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/probe-before")
python3 "$OUT/characterize.py"
# After edits:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_cron_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/job-probe")
python3 "$OUT/verify-after.py"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts)
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene interop/job-configuration.ts --json)
uname -sm
blood --version
file "$OUT/nanosync" "$OUT/job-probe"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/job-probe" blood-client/{flake.nix,flake.lock,package.lock} bun.lock packages/cli/src/jobs.ts packages/cli/node_modules/croner/dist/croner.js
git diff --quiet fe20891 -- packages/cli/src/jobs.ts
git diff --quiet 5a2f074 -- packages bun.lock blood-client/{flake.nix,flake.lock,package.lock,cli/package.blood,cli/jobs_fixture.blood}
git diff --check
git diff --cached --exit-code
find . -name node_modules -prune -print > "$OUT/dependencies-after.txt"
diff -u "$OUT/dependencies-before.txt" "$OUT/dependencies-after.txt"
rm -rf -- "$OUT/store"
rm -- /tmp/ns-parity-cli-date-current
```

Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Croner
**11.0.1**; oracle function/version checks unchanged. Host Linux x86-64 ELF64
PIE/SYSV, stripped, interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No target/CPU override or portability certification. Full linkage and pinned-input
hashes: `abi.txt`. CLI SHA-256
`79a38b4945f2814fb54a2e068ff76435eb4b6778eab2d9d0266c395c3bea8b17`;
probe `bfbd6f4894ce5c515bebcb3cda1f50ab688edf0da481eaef78e9d8a509f5b1e6`.

All owned oracle/probe children exited and were awaited; PATH and legacy CLI are
absent inside probe children. Configured argv stayed data. Removed only the owned
private Blood store and OUT pointer; pre-existing dependencies remain unchanged
(`cleanup.log`). Inactive binaries/logs/scratch sources remain in OUT for independent
t41/parent verification; remove that owned directory after review. No actual jobs,
host clock/settings, network, real secrets, agents, staging/commit/push/goals or
other milestones. No full-workspace/live-runner/other-platform or exhaustive parser
certification; all other documented limits remain. Parent verifies independently.

## t41 lowercase boolean and null group-key slice after a1768f3

Clean HEAD matched local `origin/blood-rewrite` at `a1768f3`; ff-only merge was
already up to date. No fetch/network or claim about live remote freshness.
Unchanged `parseJobs` is byte-identical to `fe20891`; the existing interop oracle
still asserts Bun **1.4.2** and Croner **11.0.1** and calls that actual parser.

Characterization found an important limit to the pinned YAML AST: resolved URI
identity is preserved, but tag syntax is normalized away. Bun coerces plain
`!!bool True` to key `true`, yet keeps verbatim
`!<tag:yaml.org,2002:bool> True` as key `True`. Likewise canonical `!!null ~`
becomes `null`, while the equivalent verbatim URI with `~` fails job-name
validation. Percent-escaped and named-handle forms also behave differently from
canonical tags. Quoted values stay decoded strings in Bun: `!!bool 'True'` is
`True`, `!!null 'NULL'` is `NULL`, and quoted `~`/empty names fail. The pinned
accessors instead recognize all six core boolean/five null spellings even when
quoted. Broadening the URI allowlist alone would silently misparse these keys.

The implementation therefore adds only this invariant subset, **on scalar group
keys only**, after alias resolution and the existing scalar check:

| Exact resolved URI | Required scalar style/text | JS property key |
| --- | --- | --- |
| `tag:yaml.org,2002:bool` | Plain `true` or `false` | `true` or `false` |
| `tag:yaml.org,2002:null` | Plain `null` | `null` |

It checks decoded text before falling through to the existing bool/null group
conversion. It never lets malformed tagged text fall through to string/numeric
coercion. Uppercase/titlecase, tilde, empty, quoted/block scalars, custom/remapped
URIs and numeric tags remain refused. Existing explicit string tags and untagged
scalars are unchanged. The seven tested URI representations agree for all three
accepted spellings. Other fields, merge/collection keys, approval semantics and
all parser/job/argv/resource guards remain untouched.

The complete matrix passes **1,695 cases: 1,253 equality, 441 explicit refusals,
one range difference**, not 1,695 parity successes. Native config/cron/pattern/
timing suites pass **46/46**. The retained 612-case before/after corpus has six
new exact matches (including ordinary surrounding plain whitespace) and 606
unchanged refusals; 30 untagged/numeric/custom/other-field/merge controls are
unchanged. CLI check/lint/build, probe build, strict TS check and three legacy
config-only tests pass. No findings on touched TS lines after splitting three
long lines; old hygiene findings remain (installed 0.5.0 advertises 0.8.0; no update).

Exact oracle outputs, pin proof, commands, ABI and teardown:
[CLI t41 evidence](cli-linux-parity-evidence.md#bounded-lowercase-boolean-and-null-yaml-group-keys-after-a1768f3-t41).
Private retained OUT: `/tmp/ns-parity-cli-tags.gLsvje`; private build store removed,
pre-existing dependencies retained. No jobs/network/credentials/host/default/
dependency/other milestone changes, agents, staging, commit, push or goals.
Parent verifies independently; no full YAML or cross-platform parity claim.

## Fixed-width ASCII alphanumeric follow-up at f20e766

Started clean at `f20e766321d5e9e4bda92b9214c2cbadbbef1f10`, equal to local
`origin/blood-rewrite`; ff-only merge reported already up to date. No fetch/network
or live-remote freshness claim. This explicitly authorizes a fixed-width subset,
not the previous rejected variable-length extension through 4,096 bytes. Only
`cli/jobs_pattern.blood`, its native tests, the existing configuration matrix and
this evidence changed. Callers remain `parse_job`, the runner and the probe;
no caller, public/native ABI, C/FFI, dependency, pin or budget change.

### Executable-library gate: exact natural boundary is 16 bytes

Re-inspected bundled executable definitions with `blood show`, including private
helpers, not just complexity comments or timing. Blood **0.0.23**, `304e45c1`,
store vintage `ce5d0f30`; bundled `sysroot.k2` SHA-256 remains
`a03bbe161e9e86bcfdc99735ba41288688cd59157e6ce8d5674aa0b778cb42c4`.
Retained bodies: `library.txt`, `helpers.txt`, `byte-helpers-final.txt` in OUT below.
`str.contains` → `std.text.find_sub_in` → `std.bytes.find` over the same UTF-8 bytes.
For **every** accepted length, with `n <= 65,536`:

| Length | Candidate enumeration and exact verification |
| --- | --- |
| 1 | Existing `find_byte_one` → `find_byte`: scalar increments or fixed 16/32/64/256-byte SIMD blocks and bounded overlapping tail loads. No substring verification loop. Re-inspected near/mid/far/tail bodies. |
| 2–3 | `find_pair_offsets` visits at most two further needle bytes. The two offsets are distinct: on an all-equal needle they are 0 and m−1; otherwise their byte values differ. For m=2 the pair itself verifies both bytes (`holds_at` returns true); m=3 additionally checks all three bytes. |
| 4–8 | `find_pair_u32` compares two overlapping u32 words covering `[0,4)` and `[m−4,m)`, together the entire needle. Its only outer restart is a pair rotation, capped by executable `PAIR_SWAP_MAX = 2`; `cur = cand + 1` strictly advances. Rotation extracts a needle byte with fixed shifts; it cannot exclude an actual match. |
| 9–16 | `find_pair_slice` → `holds_at`: two overlapping u64 loads/comparisons covering `[0,8)` and `[m−8,m)`, together the entire needle. No needle-word loop is reached. |

For all multi-byte lengths, pair setup scans at most 16 bytes. `scan_pair128`
uses four fixed 32-lane pair operations per block, advancing by 128 until a hit
or the bounded tail. Hit masks clear their lowest bit; the high half is transferred
once, so at most 128 candidate visits per block. The remaining loops advance by
32 and 1. Pair rotations permit at most three scan phases in the 4–8-byte path;
no rotation revisits a previously verified start. Even conservatively counting
three complete passes gives O(n) fixed-width work, not an unbounded scan/retry.
At each candidate, verification uses at most three scalar byte checks or two
fixed-width word comparisons. Word loads are pinned u32/u64 intrinsics; pair
operations use fixed SIMD loads, comparisons and masks. Loads remain within the
input: `starts = n−m+1`, offsets < m, candidate < starts, and block/tail bounds.
Inputs shorter than the needle return no match before those loads. All arithmetic
is far below u64 wrap at these existing caps.

Pair filtering is necessary, not approximate matching: full verification covers
every byte (or the two-byte pair already does). False pairs cannot produce true;
skipped non-pairs cannot contain the needle. **At 17 bytes `holds_at` enters its
word loop.** Therefore 16 is the natural fixed-width cutoff; no length above it
is admitted, and the previous general O(nm) stop is not waived. No new algorithm,
comparison allowance, engine retry or wall-clock performance promise is added.

All source bytes must be ASCII `0..9`, `A..Z` or `a..z`. These characters are
literal in unchanged no-flags JS RegExp, and ASCII bytes cannot occur inside a
non-ASCII UTF-8 encoding. Exact unanchored, case-sensitive byte containment thus
has the same boolean result as the unchanged Bun oracle, including Unicode,
NUL and line-break surroundings. Empty, punctuation (including `_`), metachar,
escape, Unicode and >16-byte sources still use the unchanged engine. The original
4,096-byte source guard precedes selection and the 65,536-byte path guard precedes
both representations, even immediate hits. Engine code/UTF-16/heap/stack/poll
limits and exhaustion propagation through existing runner cleanup are untouched.

### Deterministic verification and t41 review artifacts

Private OUT: **`/tmp/ns-parity-cli-fixedwidth.W1q9wL`** (0700).

| Gate | Result / retained log |
| --- | --- |
| Unedited complete matrix on baseline probe | **1,695: 1,253 equality, 441 refusals, one range difference**; `matrix-before.log` |
| Final native job/config/cron/pattern/timing suites | **47/47**, no failures/skips/refusals; `tests.log` |
| Extended complete matrix | **2,481: 2,038 equality, 442 explicit refusals, one range difference**; `matrix.log` |
| CLI/probe check, lint and builds | Passed, **0 lint findings**; `check.log`, `lint.log`, `build-{cli,probe}.log` |
| Unchanged native regexp boundary fixture | Strict Clang build and execution passed; `build-native-pattern.log`, `native-pattern.log` |
| Strict TS/noUncheckedIndexedAccess | Passed; `tscheck.log` |
| Codehygiene | Changed-line finding at 362 is a false positive on `Array.from({ length }, (_, position) => ...)`: `_` is the unused value slot, not a cryptic domain name. Other findings are unchanged lines 60/280–285. Long added label split; Blood unsupported. Installed 0.5.0 advertises 0.8.0, no update. |

Native and matrix coverage includes **every length 1–16** (thus 1/2/3/4/8/16),
first fallback 17, mixed-case/digit and repeated-byte needles, all single eligible
bytes, empty/too-short paths, case/Unicode/NUL/line controls, each needle position
mutated, and hits/misses around SIMD block boundaries and 12k benign inputs.
Native representation assertions exclude punctuation/Unicode at all widths and
underscore at each position. Alternating-byte long matrix paths exercise pair
candidates without relying on runtime-speed assertions. The 17-byte benign 12k
miss is an **existing engine refusal**, not a newly accepted general regex case;
short misses/hits and an immediate long hit still agree. `[z]`/12k remains refused.
All original cases remain; the sole extra gap is the new 17-byte fallback control.

As before, full-size paths cannot fit the probe's JSON envelope. Separate paired
Bun boundary checks cover widths 1–16 at 65,536/65,537 characters; native assertions
cover exact 65,536-byte hits/misses and rejection above the byte cap, including
immediate hits. This is not an end-to-end differential at those envelope sizes.
No sleeps, real jobs, network, credentials or host-clock changes were used.

Exact final commands are retained in **`$OUT/verify.sh`** (executed with `bash`):
offline project `nix develop --offline path:.`, `BLOOD_OFFLINE=1`,
`BLOOD_DAEMON=0`, pinned Blood PATH and Bun 1.4.2; `blood --db "$OUT/store" test
cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood
cli/jobs_timing_tests.blood --engine native`; fixture/CLI builds, scoped CLI/probe
check/lint, existing matrix, strict Clang native regexp fixture, strict TS and
hygiene checks. The unchanged oracle still imports actual `parseJobs` and asserts
Bun **1.4.2** / Croner **11.0.1**. `packages/cli/src/jobs.ts` SHA-256 remains
`73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`.
Inspection used `blood --db "$OUT/store" show` with the symbols listed above.
Two exploratory commands also requested nonexistent `find_first256` and an initially
mislocated sysroot path; corrected inspection/hash commands succeeded. Initial new
native test type errors (`str.to_str`, untyped integer list) were corrected; final
gates passed. Final `abi.txt` contains tool versions, ELF/interpreter/linkage and
binary/pin/oracle hashes: Linux x86-64 ELF64 PIE/SYSV, existing Nix glibc loader,
no CPU/target override. **No portability or live-runner cleanup certification.**

All owned oracle/probe subprocesses exited and were awaited; probe children retain
absent PATH/legacy helper and configured argv stayed data. `git diff --check`,
empty index check, unchanged packages/pins/C/callers/fixture check and dependency
directory comparison passed. Removed only owned `$OUT/store` and the temporary
OUT pointer; inactive binaries/logs/verification script remain for t41 review.
No agents, staging, commit, push, goals, services, defaults or other milestones.
Full workspace/live runner/other-platform and exhaustive ECMAScript checks were
not run; all other documented resource/semantic gaps remain.

## t41 literal-space UTC/GMT one-shots after e1abe16

Started clean at `e1abe1654d84125a1c91861e789da97660a42cef`, equal to local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already
up to date. No fetch/network or live-remote freshness claim. Read the actual
`fe20891` parser and registration path, configuration evidence, strict one-shot
parser/callers/tests, matrix and installed Croner. `packages/cli/src/jobs.ts` is
byte-identical to `fe20891` (SHA-256
`73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`).
`parseJobList` validates the original string with `new Cron(job.cron, { paused:
true }).stop()`; `runJobs` registers that same string with `new Cron(job.cron,
callback)`, neither with a timezone override. No actual registration/argv dispatch
was run here. The unchanged existing `--oracle` uses actual `parseJobs` for quoted
config and Croner for occurrences, asserting Bun **1.4.2** / Croner **11.0.1**.
Croner's constructor selects one-shots for strings containing `:`; its `CronDate`
string path uses its installed date/time conversion and preserves the parsed
instant with the default system zone. No substitute Date.parse-only oracle,
pre-normalized input or modified vendor/oracle function was used.

### Proven subset and deliberately retained refusals

Only three literal-space-separated tokens are adapted: an already-supported
civil date, an already-supported unzoned clock, and ASCII case-insensitive `UTC`
or `GMT`. Repeated/surrounding literal spaces work. The ten-line shared parser
adapter requires printable ASCII source and clock characters restricted to decimal
digits, colon and dot, then recursively parses `date clockZ`. This is a smaller
input with no named suffix, so recursion terminates. It reuses existing padding,
calendar, time, millisecond truncation, range and exact-zero `24:00` validation;
there is no new date normalizer or timezone resolver. It stores `once`, never
`local_once`. Callers, public/native ABI, C/FFI, dependencies and timer policy are
unchanged. The original 256-byte input guard still precedes adaptation.

Unchanged actual oracle characterization in UTC, America/New_York,
Asia/Kathmandu and Pacific/Apia establishes both names as zero-offset instants,
including mixed/lowercase, seconds/fractions, valid leap/end-of-day, range edges
and civil times coinciding with New York gaps/folds or Apia's skipped date:

| Exact supplied input | Oracle instant, identical in all four TZs |
| --- | --- |
| `2026-06-01 09:00 UTC` | `2026-06-01T09:00:00Z` |
| `2026-6-1 09:00:15.123456789 gMt` | `2026-06-01T09:00:15.123Z` |
| `2026-03-08 02:30:15.125 UTC` | `2026-03-08T02:30:15.125Z`, not local gap resolution |
| `2026-11-01 01:30:15.125 GMT` | `2026-11-01T01:30:15.125Z`, not either local fold occurrence |
| `2024-02-29 24:00 UTC` | `2024-03-01T00:00:00Z` |

The oracle also accepts legacy invalid-date rollover, unpadded clocks, excess date
padding, slash dates, duplicate names, US abbreviations/`UT`, numeric offsets next
to names and nonzero sub-millisecond `24:00` fractions. **These stay refused.**
For example `09:00+0545 UTC` is accepted by Bun with UTC overriding the offset;
the adapter refuses it rather than silently ignoring either zone. Year 0000 is
interpreted as 2000 by the legacy oracle; Blood still refuses it. Signed-nanosecond
range is not widened. All four zones agree on the tested subset, not all legacy
Date.parse strings. T/t-plus-name, missing space before name, malformed fractions,
invalid month/day ranges and arbitrary/Unicode-lookalike names remain rejected.
Tabs/CR/LF/FF/NBSP and some VT positions accepted by Bun remain deliberate refusals;
VT immediately before the name and U+2028/U+2029 fail the oracle too. Existing
unnamed T/local/Z/offset whitespace behavior is untouched. No names except UTC/GMT
are added, even where a name is zero-offset in the oracle.

### Deterministic results (retained private OUT)

OUT: **`/tmp/ns-parity-cli-zone.IqaCN0`** (0700).

| Gate | Result / artifact |
| --- | --- |
| Unedited original complete matrix / pre-edit probe | **2,481: 2,038 equality, 442 refusals, one range difference**; `matrix-before.log` |
| Extended complete paired matrix | **4,705: 3,527 equality, 1,177 explicit refusals, one range difference**; `matrix.log` |
| Native focused cron tests | **14/14**; `cron-tests.log` |
| Scoped native job/config/cron/pattern/timing suites | **48/48**, zero failures/skips/refusals; `tests.log` |
| CLI/probe check, lint, builds | Passed, **0 lint findings**; `check.log`, `lint.log`, `build-{cli,probe}.log` |
| Strict TS/noUncheckedIndexedAccess | Passed; `tscheck.log` |
| Retained before/after corpus | **246 exact strings × four TZs × quoted-config/cron = 1,968 paired observations**; 104 previously accepted results unchanged, 1,088 new acceptances exactly equal unchanged oracle, 776 retained refusals; `characterize.py`, `characterization.json`, `after.json`, `verify-after.py`, `sweep-summary.log` |

The matrix retains the original UTC-suffix refusal as equality and replaces the
nonpadded UTC-suffix refusal with equality coverage across all four zones, not a
silently dropped case. Added assertions cover both month/day widths independently,
case, repeated/surrounding spaces, seconds/fractions, UTC rather than local DST
semantics, valid/invalid calendars, offset collisions/ranges, signed timestamp
bounds, exact-zero end-of-day, whitespace and T/name controls. Native tests also
assert signed fractional timestamps, `once`/`local_once` storage, strict-future
exhaustion and invariance under injected nonzero offsets. No sleeps, host-clock
changes, speed assertions, real jobs, network or credentials. Existing pre-epoch
runner observations remain nonnegative; native assertions inspect signed instants.

Codehygiene ran offline on the touched TS file (Blood unsupported). Split its one
new long-line finding. New remaining naming warnings on the whitespace-expression
tuple are false positives: `position`/`expression` are descriptive and position 1
explicitly selects the zone separator whose VT oracle behavior differs. Existing
findings elsewhere are unchanged. Preview 0.5.0 advertises 0.8.0; no update.
An initial Blood build rejected an array-literal `.contains` (fixed to two explicit
suffix comparisons); the first extended matrix exposed the old padded UTC refusal
assertion (changed to equality). Final gates below pass; no workaround/dependency.

### Exact offline commands, ABI and cleanup for t41/parent

Commands run from checkout root; pre-existing dependencies reused without install:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-parity-cli-zone.IqaCN0 # mktemp -d /tmp/ns-parity-cli-zone.XXXXXX
git merge --ff-only origin/blood-rewrite
blood guide > "$OUT/guide.txt"
blood guide std > "$OUT/guide-std.txt"
# Before editing:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/probe-before")
python3 "$OUT/characterize.py" > "$OUT/characterization.log"
# After editing:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_cron_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
PROBE=job-probe python3 "$OUT/characterize.py" > "$OUT/after.log"
# Full exact gate script retained; all commands/log paths visible in that file:
bash "$OUT/verify.sh" > "$OUT/verify.log" 2>&1
python3 "$OUT/verify-after.py" > "$OUT/sweep-summary.log"
# verify.sh runs the existing scoped native suites, check/lint, CLI/probe builds,
# complete matrix, strict tsc, codehygiene, ABI/hashes and unchanged-scope checks.
# It uses nix develop --offline path:. and blood --db "$OUT/store" throughout.
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store"
```

`verify.sh` includes exact dependency-directory before/after comparison, unchanged
`fe20891` oracle/pins/packages/C/fixture/callers checks, and `uname -sm`,
`blood --version`, `file`, `readelf -l`, `ldd`, `sha256sum`; full output in `abi.txt`.
Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`); Linux x86-64 ELF64 PIE/SYSV,
stripped, dynamic loader
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No target/CPU override or portability certification. CLI SHA-256
`11334f0f9de278a24d5c8c9fef333b072dcd4ef81d5c5a40a943ccb8e45c3237`;
probe `0643c4ee784584df80420b3009c62351665ade66eeb2444aef1139c0a299e773`.

All owned oracle/probe children exited and were awaited, with absent PATH/legacy
helper in probe children; configured argv stayed data. Removed only owned
`$OUT/store`; inactive binaries, scripts and logs remain for independent review.
No native/provider ABI change, actual jobs, host settings, network, credentials,
dependency/default/other milestone changes, agents, staging/commit/push or goals.
No full workspace/live runner/other-platform or exhaustive legacy-date/IANA
certification. Existing resource/range/concurrency limits and other refusals remain.
**Parent verifies independently; this is bounded compatibility, not a cutover.**

## Bare ASCII alphanumeric class slice after 1f55984

Started clean at `1f5598424d3ce653808ed6cdd43e4340261e92ee`, equal to local
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already
up to date. No fetch/network or live-remote freshness claim. The actual legacy
`packages/cli/src/jobs.ts` is byte-identical to `fe20891`, SHA-256
`73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`.
The existing oracle function still imports its `parseJobs`, uses supplied exact
source in `new RegExp(expression).test(path)` and asserts Bun **1.4.2** / Croner
**11.0.1**. Neither legacy code nor oracle function changed.

### Exact eligibility, equivalence and bounded work

Only a complete source of 3–18 bytes, first byte `[` and last byte `]`, with
**every** interior byte in `0..9`, `A..Z` or `a..z`, selects the private `.Class`
representation. Interior length counts source bytes, including duplicates, not
unique members. `[z]`, `[A7z]` and sixteen repeated `z` bytes qualify; seventeen
members do not. Empty classes, negation, ranges, escapes, Unicode, punctuation,
anchors, quantifiers, compounds and surrounding whitespace still compile through
QuickJS-NG unchanged. No trimming, rewriting, flag or boundary option was added.
The shared ASCII predicate preserves the existing fixed-width literal eligibility.

**Proof for valid Blood UTF-8 strings:** in a no-flag JavaScript RegExp, each of
these interior characters is a literal ASCII UTF-16 code unit; the bare positive
class is their union and `.test` succeeds iff some input unit is in that union.
Duplicates do not change a union. The UTF-16 encoding of a non-ASCII Unicode scalar
contains no ASCII unit, including astral surrogate pairs. Likewise no non-ASCII
UTF-8 encoding contains an ASCII byte. Thus the set of ASCII units present in the
JS input is exactly the set of ASCII bytes present in the Blood input. The nested
byte scan returns true iff this intersection is nonempty, exactly the oracle's
unanchored, case-sensitive boolean result. NUL, line breaks and Unicode surroundings
cannot alter it. This proves this subset, not arbitrary regexp equivalence or
ill-formed/unpaired-surrogate input support.

The implementation reuses `str.byte` and ordinary byte-index loops, not a second
regex engine or substring-rewrite trick. Pinned `blood show std.text.byte
std.text.len` confirms direct `str_byte` / `str_len` intrinsics (`byte-library.txt`).
Both loop indices strictly advance. For input n <= 65,536 and member count
1 <= m <= 16, matching uses at most n*m <= **1,048,576 byte comparisons**:
deterministic O(n*m), hence O(n * <=16), including complete negative scans and
last-byte hits. Empty input returns false. It never slices/decodes/converts input,
allocates capture storage, retries or consults elapsed time. Metadata retains the
exact <=18-byte source in the existing `str` payload form (pinned Blood stores up
to 23 bytes inline); no new vector, table or heap storage is needed. Matching uses
only scalar counters and bytes beyond that metadata.

The 4,096-byte source guard still runs before selection and the 65,536-byte input
guard before all matching, even immediate hits. Everything else retains the original
UTF-16 conversion, flags zero, bytecode validation before storage/execution,
65,536-byte code cap, 1 MiB live / 4 MiB cumulative engine allocation caps,
64 KiB stack displacement/request and 4,096 compile-check caps. Execution still
allows one callback then refuses the second (20,000 selected polling points, not
instructions/comparisons); exhaustion remains an error with no false result or
fallback. Error strings and existing runner stop/lease cleanup are unchanged.
The injected zero-poll test now uses excluded `[z-z]`, not newly eligible `[z]`.
Public callers (`parse_job`, runner, probe), C/provider ABI and native code are
unchanged. No job admission/approval/timer/process code was modified.

### Fresh deterministic gates and t41 review artifacts

Private retained OUT: **`/tmp/ns-parity-cli-class.w2DK7v`** (0700).

| Gate | Result / log in OUT |
| --- | --- |
| Original complete matrix on clean baseline probe | **23,286 = 18,145 equality + 5,140 refusals + one range difference**; `matrix-before.log` |
| Scoped native job/config/cron/pattern/timer suites | **56 executed/passed**, 0 failed/skipped/refused; `tests.log`; first pattern-only run also passed |
| Extended complete paired matrix | **24,142 = 19,000 equality + 5,141 explicit refusals + one range difference**; `matrix.log` |
| CLI/probe check, lint, builds | Passed; **0 lint findings**; `check.log`, `lint.log`, `build-{cli,probe}.log` |
| Fresh unchanged C boundary fixture | Strict Clang build/run passed; `build-native-pattern.log`, `native-pattern.log` |
| Strict TS/noUncheckedIndexedAccess | Passed; `tscheck.log` |
| Codehygiene | No findings on changed TS lines; existing findings retained in `codehygiene.log`. Blood unsupported. Installed 0.5.0 advertises 0.8.0; no update |

All previous matrix cases remain: the sole changed old expectation is `[z]` on
12,000 `a` bytes, now equality instead of refusal. Of **856 added cases**, 854
are equality checks and two are explicit unchanged-engine refusals (`[z-z]` and a
17-member duplicate class on the same benign long miss). No other gap was waived.
Tests cover all 62 eligible bytes, every length 1–16, duplicates, mixed case/digits,
empty/short and long positive/negative paths, first/final hits, mixed Unicode/NUL/
line tails, and each interior position replaced by excluded syntax. Native
representation assertions check eligibility and fallback, including 1/16/17.
Excluded classes retain short success and long engine exhaustion; the existing
17-byte literal refusal, regexp semantic corpus and configuration/timezone matrix
remain. There are no catastrophic payloads, sleeps or wall-clock speed assertions.

Full-size paths cannot fit the probe's existing 65,536-byte JSON envelope. Separate
paired boundary checks therefore use unchanged Bun oracle assertions for class
miss/first/final hits at 65,536/65,537 characters, and native assertions for exact
65,536-byte results and >65,536-byte refusal, including immediate hits. Existing
source 4,096/4,097 and C validators are freshly tested (bad bytecode, zero/oversized
length/capacity, excessive input/polls, allocation/stack/work injection). This is
not a claimed end-to-end differential beyond the transport envelope.

### Exact commands, ABI and cleanup

From checkout root, using pre-existing dependency directories, with no install:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-parity-cli-class.w2DK7v # mktemp -d /tmp/ns-parity-cli-class.XXXXXX; chmod 700
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
git merge --ff-only origin/blood-rewrite
# Before edits:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/probe-before")
# After edits: exact commands/flags also retained in verify.sh and commands.log.
bash "$OUT/verify.sh"
(cd blood-client && blood --db "$OUT/store" show std.text.byte std.text.len)
git diff --quiet fe20891 -- packages/cli/src/jobs.ts
git diff --quiet 1f55984 -- packages bun.lock blood-client/{flake.nix,flake.lock,package.lock,cli/jobs_pattern.c,cli/rpc.blood,cli/package.blood,cli/jobs_config.blood,cli/jobs_run.blood,cli/jobs_fixture.blood}
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store"
```

`verify.sh` uses offline project `nix develop`, the private `--db "$OUT/store"`,
`blood test cli/jobs_tests.blood cli/jobs_cron_tests.blood
cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood --engine native`, scoped
`check`/`lint nanosync_cli cli/jobs_fixture.blood`, CLI/probe builds, complete matrix,
`clang -Wall -Wextra -Werror -O2 interop/job-pattern-test.c -lnanosync_regexp`,
strict `tsc` and scoped hygiene. A library inspection additionally requested
nonexistent `std.text.clone` (built-in operation, not a std definition); corrected
byte/length inspection succeeded. No required tool or semantic gate was blocked.

Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), bundled sysroot SHA-256
`a03bbe161e9e86bcfdc99735ba41288688cd59157e6ce8d5674aa0b778cb42c4`.
Fresh Linux x86-64 ELF64 PIE/SYSV binaries use the existing loader
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
no target/CPU override. `abi.txt` retains `uname`, versions, `file`, `readelf`,
`ldd` and binary/pin/oracle hashes. CLI SHA-256
`c9890bb98b7dc4936a6371cb928c042d90578fee48d5a941bbb686f26f59621c`;
probe `e9ebf1d1403b6bdd068bb4ad86affb4b21d0f5f1d9314e7a929e9d168f3de73e`.
Native signatures remain `int nanosync_cli_pattern_compile(const uint16_t *,
size_t, uint8_t *, size_t)` and `int nanosync_cli_pattern_match(const uint8_t *,
size_t, const uint16_t *, size_t, uint32_t)`; no C boundary or provider change.

All owned oracle/probe children exited and were awaited; child PATH/legacy helper
remain absent and configured argv stayed data. Removed only the owned scratch
Blood store and temporary OUT-pointer file; inactive binaries, scripts and logs
remained in OUT for review. t41 then ran the same verification script with a fresh owned OUT: 56 native tests, the standalone C test, 24,142 paired cases, CLI/probe builds with matching digests, check/lint and strict TypeScript passed. Both owned output directories were removed and checked absent. No live
jobs/admission, hardware/host/mobile/desktop, packaging/defaults, dependencies/pins,
network, agents, staging/commit/push or goals changed. Full workspace/live runner,
other-platform and exhaustive ECMAScript gates were not run. **Narrow bounded
compatibility only: no generalized RegExp parity, product approval or cutover.**
