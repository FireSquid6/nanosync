# Exact literal-space GMT colon-offset slice at 9fd5fb8

## Base and scope

Started clean at `9fd5fb874039c22c845d621a96430098ecc58506`.
Fetched origin; `origin/blood-rewrite` is that exact revision and
`git merge --ff-only origin/blood-rewrite` reported already up to date.
An initial ff-only attempt against origin/main refused divergence without
changing HEAD or files; this work uses blood-rewrite, not main.
Read Blood/Ponytail, CLI instructions, the `a9fb7a8` parser change and
`cli-job-gmt-offset-evidence.md` before editing.

Only production change: extend the existing named GMT adapter in
`cli/jobs_cron.blood`. Callers remain `jobs_config.blood`, `jobs_fixture.blood`
and scheduler tests; no signature, struct layout, JSON transport, C/FFI or ABI
contract changes. Other changes are scoped cron tests, the existing paired
`interop/job-configuration.ts` cases and this evidence. No policy, installer,
host, tooling, dependencies, pins, defaults, runner or timer changes.

## Guard and agreement

The existing exactly-three-token, printable-ASCII, literal-space date/clock
subset now also accepts a nine-byte suffix `GMT+HH:MM` or `GMT-HH:MM`.
All eight ASCII GMT case variants, both signs, zero signs, quarter-hour and
extreme `23:59` offsets were checked. The colon must be byte 6 (zero-based),
the sign byte 3, and both two-byte fields ASCII decimal digits. The previous
eight-byte compact spelling retains its whole-field digit validation.
Malformed UTF-8-boundary controls (`GMT+é:45`, `GMT+05:é`, `GMT+१4`) reject
without trapping; no blind split of the old compact digit field.

The adapter removes only GMT and passes the original colon offset to the
existing strict parser. No second calendar/offset parser or range relaxation.
Exactly `24:00` (including supplied all-zero seconds/fraction) rolls only after
civil-date validation. `24:01`, nonzero seconds/fractions (even below a
millisecond), invalid civil dates, offset hours 24/minutes 60, and existing
signed-nanosecond overflows remain refused. Results are explicit `once`, never
`local_once`, and exhaust at the exact instant. Native tests assert pre-epoch
signed values, strict-future exhaustion and injected nonzero timezone offsets.

Before editing production code, characterized the unchanged oracle's original
named-colon inputs against both canonical `GMT±HHMM` and unprefixed `±HH:MM`.
Actual `parseJobs` validates quoted configs; paused Croner `nextRuns` supplies
occurrences. Inputs are not normalized before reaching the oracle. Bun **1.4.2**
and Croner **11.0.1** assertions remain. Every admitted observation agrees in
UTC, America/New_York, Asia/Kathmandu and Pacific/Apia, including DST gaps/folds
and Apia's skipped civil date.

| Original input | Exact UTC instant |
| --- | --- |
| `2026-06-01 09:00 GMT+05:45` | `2026-06-01T03:15:00Z` |
| `2026-06-01 09:00 GMT-04:00` | `2026-06-01T13:00:00Z` |
| `2026-06-01 09:00 GMT+00:00` | `2026-06-01T09:00:00Z` |
| `2024-2-29 24:00 GMT+05:45` | `2024-02-29T18:15:00Z` |
| `1969-6-1 09:00:00.123456789 GMT-04:00` | `1969-06-01T13:00:00.123Z` |

Safe zero-offset millisecond edges `1677-09-21 00:12:43.146` and
`2262-04-11 23:47:16.854` agree with `GMT+00:00`; adjacent `.145`/`.855`
instants remain refused. `2262-04-11 24:00 GMT+00:00` and
`2262-04-11 23:47:16.854 GMT-04:00` still exceed existing bounds.

### Preserved controls

Only the old positive `GMT+05:45` refusal changes to equality, with expanded
positive and strict-shape coverage. All other old paired controls and their
expectations remain. The corresponding old native refusal is replaced with
positive equality plus malformed `GMT+05:4` refusal; no unrelated guards drop.

Short/signed-without-minutes, non-two-digit fields, misplaced/repeated colons,
extra/Unicode digits or signs, UTC/UT/EST-prefixed offsets, mixed/duplicate zones,
attached names, T/t-plus-name, slash/excess-padding dates and unpadded clocks
remain refused. This includes Bun-accepted legacy normalization; it is not
full JavaScript legacy-date compatibility. Repeated/surrounding ASCII spaces
remain supported, not tabs or other whitespace displaced into/between tokens.
U+2028/U+2029 and VT directly before GMT also reject in Bun. Whitespace inside
the sign/digit field rejects on both sides, including literal ASCII space.

## Deterministic offline verification

Private retained evidence: `/tmp/ns-parity-cli-gmtcolon.10TqZ9` (0700).

| Gate | Final result / artifact |
| --- | --- |
| Complete pinned paired matrix | **14,438 = 10,417 equalities + 4,020 explicit refusals + one existing range difference**; `matrix.log` |
| Focused native cron tests | **16/16**, no failures/skips/refusals; `cron-tests.log` |
| Scoped native jobs/cron/pattern/timing/backlog tests | **57/57**, no failures/skips/refusals; `tests.log` |
| Scoped check/lint, CLI and probe builds | Passed, **0 lint findings**; `check.log`, `lint.log`, `build-{cli,probe}.log` |
| Strict TS + noUncheckedIndexedAccess | Passed; `tscheck.log` |
| Before/after differential | **1,619 exact strings × four zones × cron/config = 12,952 observations**: 10,480 newly accepted exactly equal Bun, 32 accepted unchanged, 2,440 refused unchanged; `corpus.json`, `before.json`, `after.json`, `characterize-{before,after}.log` |

The differential asserts unchanged oracle outputs and equality with both
canonical spellings for each admitted colon input. Retained native refusals
ignore diagnostic text only, as does the paired matrix; all other fields must
remain identical. Its nonnegative 1970 `after` preserves the fixture's existing
wall-clock boundary; negative historical instants are asserted natively.
The complete matrix's original `after` values remain unchanged.

Codehygiene ran offline on touched TS (Blood unsupported). Wrapped two new
long lines. Retained the explicit suffix byte-position check and pre-existing
whitespace/position tuple warnings rather than abstracting fixture data.
System Python lacked NumPy; used an already-installed Nix Python/NumPy,
without installing anything. Codehygiene 0.5.0 reports 0.8.0 available; no update.

## Exact commands and ABI for independent t41 verification

From checkout root, cached tools/dependencies only:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-parity-cli-gmtcolon.10TqZ9 # created with mktemp -d
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Retained before binary was built before production edits using:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
python3 "$OUT/characterize.py" before > "$OUT/characterize-before.log" 2>&1
# Exact targets, flags, TS command, ABI/hash capture and paired invocation:
bash "$OUT/verify.sh" > "$OUT/verify.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_cron_tests.blood --engine native) > "$OUT/cron-tests.log" 2>&1
/nix/store/aqiay2x2dmk62p7r5bfl5q67wpd9f2am-python3-3.14.10-env/bin/python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/job-configuration.ts --json > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store"
```

Do not rebuild `probe-before` from the edited tree: use its retained binary or
build revision `9fd5fb8` separately. `verify.sh` rebuilds only final binaries.
All Blood verdicts use the owned private store, removed after final gates.

`abi.txt`: Linux x86_64, Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`).
Both binaries are stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ABI;
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No CPU/target override or portability certification. SHA-256:

- CLI: `34b857f30da96fae6b09e46902675b82f6af2b22d3fd863727d29324c2356dc7`
- Probe: `85ad41ec04389d443ae1b8fdba1e620b52366cf2d36f58c699402a2c48a6b76a`
- Unchanged Bun `packages/cli/src/jobs.ts`: `73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`

All owned oracle/probe processes exited and were awaited. Probe PATH and legacy
helper remain absent; command argv stayed data. Removed owned store scratch;
inactive binaries/scripts/logs retained for t41. Index untouched. No new agents,
staging, commit, push, goals, real jobs or public runtime network access.
No full workspace, live runner or other-platform verification; no exhaustive
grammar or cutover claim. **t41 verifies independently.**
