# Literal-space GMT compact-offset scheduler slice at de08250

## Baseline and boundary

Started clean at `de08250af8692cc4b08481b47a1eef8fbb02eff0`, equal to the local
`origin/blood-rewrite` reference. `git merge --ff-only origin/blood-rewrite`
reported already up to date. No fetch or remote-freshness claim.

Read Blood/Ponytail skills, CLI instructions, existing named UTC/GMT,
nonpadded-space and compact-offset/end-of-day parser/tests, paired fixture and
previous configuration evidence. Shared parser callers remain configuration
validation (`jobs_config.blood`), fixture and scheduler tests. No caller, ABI,
C/FFI, dependency, toolchain, default, worker, host or timer policy changes.
The only production change extends the existing named-suffix adapter.

The unchanged paired oracle calls actual `parseJobs` for quoted configurations
and paused Croner `nextRuns` for occurrences, asserting Bun **1.4.2** and Croner
**11.0.1**. No Date.parse-only substitute or pre-normalized oracle inputs.
`packages/cli/src/jobs.ts` remains byte-identical to the existing baseline,
SHA-256 `73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`.
No actual job registration, command dispatch or job execution occurred.

## Proven adapter

Exactly three tokens, separated/surrounded only by literal ASCII spaces:
existing supported civil date, existing supported unzoned clock, then
`GMT+HHMM` or `GMT-HHMM`. ASCII case folding of GMT is oracle-proven, including
`gmt+0545` and `gMt-0345`; exactly four ASCII decimal digits are required.
Printable-ASCII source and digits/colon/dot-only clock checks are shared with
the old named-zero adapter. The suffix becomes the existing compact ISO offset
on recursive parsing, not a new date/time parser. Recursion removes the name
and terminates. The original 256-byte source guard remains before adaptation.

Existing validation still decides date widths/padding, actual calendar validity,
clock and offset ranges, signed-nanosecond bounds and millisecond truncation.
Exact `24:00` rolls only after validating the civil date, with every supplied
minute/second/fraction digit zero. Results store `once`, never `local_once`,
and exhaust at the exact instant (strict future). Native tests independently
assert signed pre-epoch values and injected nonzero zone offsets.

Unmodified-oracle characterization in UTC, America/New_York, Asia/Kathmandu and
Pacific/Apia produced identical observations in all four zones:

| Original input | Oracle UTC instant |
| --- | --- |
| `2026-06-01 09:00 GMT+0545` | `2026-06-01T03:15:00Z` |
| `2026-06-01 09:00 GMT-0400` | `2026-06-01T13:00:00Z` |
| `2026-06-01 09:00 GMT+0015` | `2026-06-01T08:45:00Z` |
| `2026-06-01 09:00 GMT-0030` | `2026-06-01T09:30:00Z` |
| `2024-02-29 24:00 GMT+0545` | `2024-02-29T18:15:00Z` |
| `2026-6-1 09:00:15.123456789 gMt-0345` | `2026-06-01T12:45:15.123Z` |

Both zero signs, offsets through `±2359`, all existing month/day widths,
seconds/fractions, repeated/surrounding spaces, leap/end-of-day and civil dates
coinciding with DST gaps/folds and Apia's skipped date agree. The paired fixture
also checks `2262-04-11 23:47:16.854 GMT+0000` and
`1677-09-21 00:12:43.146 GMT+0000` as safe millisecond edges, refusing the
adjacent `.855`/`.145` instants. Offsets crossing the existing range stay refused,
e.g. `2262-04-11 23:47:16.854 GMT-0400`.

### Deliberately unchanged refusals

Bun additionally accepts `GMT+2400`, `GMT-2360`, short/colon offsets, UTC/UT/EST
numeric suffixes, slash/excess-padding dates, unpadded clocks, historical invalid
calendar rollover, year 0000 interpreted as 2000, nonzero sub-millisecond 24:00,
mixed zones and extra names. None is admitted. For example `09:00Z GMT+0545`
stays refused instead of discarding a zone. Unsupported whitespace remains
refused even where Bun accepts it; U+2028/U+2029 and VT directly before GMT also
fail Bun. T/t-plus-name, missing space, malformed/extra/Unicode digits/signs,
invalid clocks/calendars and out-of-range dates remain refused. Bare named UTC
and GMT retain their existing zero-offset semantics, not numeric UTC support.
This is not general JavaScript legacy-date compatibility.

Original guard cases remain: only the identified valid `GMT+0545`/`GMT-0400`
fixture expectations change from refusal to equality, and the native old
`GMT-0400` refusal is replaced by explicit equality/sign/instant tests. The
old UTC+offset and malformed GMT range guards remain. No unrelated expectation
was changed or case silently dropped.

## Deterministic verification

Retained private OUT: `/tmp/ns-parity-cli-gmtoffset.oP7PMP` (0700).

| Gate | Result / retained artifact |
| --- | --- |
| Final complete paired fixture | **9,462 = 6,545 equalities + 2,916 explicit refusals + one existing range difference**; `matrix.log` |
| Focused native cron tests | **15/15**, no failures/skips/refusals; `cron-tests.log` |
| Scoped native jobs/cron/pattern/timing/backlog tests | **56/56**, no failures/skips/refusals; `tests.log` |
| CLI/probe check, lint, builds | Passed, **0 lint findings**; `check.log`, `lint.log`, `build-{cli,probe}.log` |
| Strict TS + noUncheckedIndexedAccess | Passed; `tscheck.log` |
| Before/after exact corpus | **226 strings × four zones × cron/quoted-config = 1,808 observations**: 928 new acceptances exactly equal unchanged Bun, 24 accepted observations unchanged, 856 refusals retained; `characterize.py`, `before.json`, `after.json`, `sweep-summary.log` |

Corpus comparison ignores diagnostic message text for retained rejections, as
does the paired fixture; acceptance and all other result fields must remain
identical. The final corpus uses a nonnegative `after` (1970) because the existing
fixture's due check refuses negative wall clocks; signed historical instants are
asserted natively, without changing that runner boundary. Initial exploratory
negative-after requests were corrected before retaining the final before/after
corpus. The final paired matrix retains its original after values.

Codehygiene ran offline on touched TS (Blood unsupported). Its new naming
warnings identify the same explicit whitespace/position tuple pattern used by
the existing named-UTC tests; descriptive names and intentional VT position
check retained. Other warnings pre-exist. No broad cleanup. System Python lacked
NumPy; reused an already-installed Nix Python/NumPy environment, no install.
An initial standalone tsc command omitted `--allowImportingTsExtensions`; corrected
the command, not project settings, and all final gates pass.

## Exact offline commands, ABI and cleanup for t41

From checkout root, existing cached tools/dependencies only:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-parity-cli-gmtoffset.oP7PMP # mktemp -d /tmp/ns-parity-cli-gmtoffset.XXXXXX
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
git merge --ff-only origin/blood-rewrite
blood guide > "$OUT/guide.txt"
blood guide std > "$OUT/guide-std.txt"
# Before editing the parser (final corpus rerunnable against this retained binary):
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
python3 "$OUT/characterize.py" > "$OUT/characterization.log"
# Complete exact gates and compiler/test targets are in this retained script:
bash "$OUT/verify.sh" > "$OUT/verify.log" 2>&1
# verify.sh: native scoped tests, check/lint, CLI/probe builds, paired matrix,
# strict tsc, offline codehygiene, after corpus, uname/file/readelf/ldd/hashes,
# diff whitespace and empty index. All Blood commands use the private --db.
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_cron_tests.blood --engine native) > "$OUT/cron-tests.log" 2>&1
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store"
```

`abi.txt`: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`).
Both builds are stripped dynamic ELF64 PIE, SYSV x86-64, Linux 3.10.0 ABI;
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No target/CPU override and no portability certification. SHA-256:

- CLI: `f0739afbe1dae8fc1fe35f0353e248812a9768ba6f1f6ddf837ade76e1f60381`
- Probe: `e0e570133fb8972c4ff96c3a4d66670728d688c80c3b5ff6f6dee83ae702b0c3`

All owned oracle/probe children exited and were awaited; probe PATH/legacy helper
remain absent and configured command argv stayed data. Removed only owned
`$OUT/store`; inactive binaries, scripts and evidence retained for t41. Index
untouched. No new agents, staging/commit/push/goals, public runtime networking,
real jobs, credentials, host changes, dependencies or policy changes. No full
workspace/live runner/other-platform tests or exhaustive grammar certification.
**t41 verifies independently; no cutover claim.**
