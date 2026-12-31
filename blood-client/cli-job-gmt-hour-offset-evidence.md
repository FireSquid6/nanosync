# Exact two-digit GMT hour offsets at 1760257

## Base and scope

Started clean at `176025799cb84d3ed8fc0fe3fbc39593ad12b90c`.
`git fetch origin && git merge --ff-only origin/blood-rewrite` succeeded,
reporting already up to date; HEAD and origin/blood-rewrite were identical.
Read Blood/Ponytail, CLI instructions, current parser/tests, paired fixture,
`cli-job-gmt-offset-evidence.md` and `cli-job-gmt-colon-offset-evidence.md`.

Only production edit: the named GMT adapter in `cli/jobs_cron.blood`.
Shared parser callers: `jobs_config.blood:170` (configuration validation),
`jobs_fixture.blood:56,65` (paired probe), recursive parser calls and
cron/backlog/timing/run tests. No caller changes required. Other edits are
`cli/jobs_cron_tests.blood`, `interop/job-configuration.ts` and this evidence.
No signature, struct layout, transport, C/FFI or ABI contract changes.
No timezone, timestamp bounds, defaults, toolchain, dependency, pin, timer,
worker, policy or installer changes.

## Characterized before implementation

Used actual pinned **Bun 1.4.2 / Croner 11.0.1** with the unchanged fixture
oracle: real `parseJobs` on quoted configurations and paused Croner `nextRuns`
for occurrences. Original strings reach the oracle unchanged; no Date.parse-only
substitute. Each admitted named spelling was compared with explicit signed
`±HH:00` through both the oracle and the original native strict parser.

Retained corpus: **1,684 exact strings**, including both signs for **every
hour 00–99**, all eight ASCII case variants, padded/nonpadded supported dates,
seconds/fractions, repeated/surrounding literal spaces, leap/end-of-day,
DST gap/fold and Apia skipped-date civil times, pre-epoch dates and bounds.
Ran cron and quoted-config requests in UTC, America/New_York, Asia/Kathmandu
and Pacific/Apia. Every candidate accepted by the existing explicit strict
parser agreed exactly with the original named oracle observation in all zones.

| Original input | Oracle UTC instant |
| --- | --- |
| `2026-06-01 09:00 GMT+05` | `2026-06-01T04:00:00Z` |
| `2026-06-01 09:00 GMT-04` | `2026-06-01T13:00:00Z` |
| `2026-06-01 09:00 GMT+23` | `2026-05-31T10:00:00Z` |
| `2024-2-29 24:00 GMT+05` | `2024-02-29T19:00:00Z` |
| `1969-6-1 09:00:00.123456789 GMT-04` | `1969-06-01T13:00:00.123Z` |

Bun also accepts hours above 23: `GMT+24` subtracts 24 hours and `GMT+99`
subtracts 99 hours. These remain refused by existing strict offset validation.
Widths are genuinely ambiguous: Bun treats `GMT+5` as five hours, `GMT+005`
as five **minutes**, and `GMT+545` as five hours 45 minutes. One/three-digit
suffixes remain unchanged/refused. Bun accepts `GMT+05 UTC` but resolves it to
UTC, not +05; mixed/extra names and offsets therefore remain refused.

## Minimal adapter and retained boundaries

The existing exactly-three-token named-offset path now recognizes six-byte
`GMT+HH` / `GMT-HH` suffixes. The shared whole-field ASCII decimal check
validates both hour digits before adding `:00` and recursively using the
existing strict parser. ASCII case-folding and printable-ASCII source plus
unzoned-clock checks are reused. Recursion removes GMT and terminates.
Previous compact/colon GMT paths and bare UTC/GMT semantics are unchanged.

Only literal ASCII spaces may separate/surround these tokens. Tabs, CR/LF,
FF/VT, NBSP, U+2028/U+2029, whitespace inside the offset, attached GMT,
Unicode digits/signs, missing/repeated signs, extra characters, UTC/UT/EST
numeric suffixes, mixed/duplicate zones, T/t-plus-name, slash/excess-padding
dates and unpadded clocks remain refused. Bun itself rejects U+2028/U+2029
controls and VT immediately before GMT; the pair preserves that distinction.
UTF-8 controls include `GMT+é`, `GMT+१` and `GMT+१4`; no slicing trap.

No bad-date normalization: invalid leap days, February 30, April 31 and year
0000 stay refused. Exactly `24:00`, including supplied zero seconds/fraction,
rolls only after civil-date validation. Nonzero minutes/seconds/fractions,
even sub-millisecond nonzero fractions, remain refused.

Zero-sign millisecond edges `1677-09-21 00:12:43.146` and
`2262-04-11 23:47:16.854` agree; adjacent `.145`/`.855`, offset crossings
(`GMT+01` at the lower edge / `GMT-01` at the upper edge), and upper-bound
`24:00 GMT+00` stay refused. Native tests assert actual signed historical
instants, `once` rather than `local_once`, strict-future exhaustion at the
instant and independence from injected nonzero local timezone offsets.

The two old native refusals (`GMT+05`, `GMT-04`) move to positive equality and
instant coverage, replaced in those refusal lists by one-digit controls.
The same two paired refusals move to expanded positive coverage. No unrelated
old expectations or controls were dropped or relaxed.

## Deterministic offline results

Private retained OUT: `/tmp/ns-parity-cli-gmthour.V7ugYY` (mktemp default 0700).

| Gate | Result / artifact |
| --- | --- |
| Full pinned paired matrix | **23,286 = 18,145 equalities + 5,140 explicit refusals + one existing range difference**; `matrix.log` |
| Focused native cron tests | **17/17**, no failures/skips/refusals; `cron-tests.log` |
| Scoped native jobs/cron/pattern/timing/backlog | **58/58**, no failures/skips/refusals; `tests.log` |
| Scoped check/lint | Passed, **0 lint findings**; `check.log`, `lint.log` |
| CLI and probe builds | Passed; `build-cli.log`, `build-probe.log` |
| Strict TS + noUncheckedIndexedAccess | Passed; `tscheck.log` |
| Before/after differential | **13,472 original observations = 8,432 newly accepted exactly equal Bun + 48 accepted unchanged + 4,992 refused unchanged**; `characterize-{before,after}.log`, `before.json`, `after.json`, `corpus.json`, `characterize.py` |

Differential counts are 1,684 strings × four zones × cron/config, not counting
canonical comparison requests. Before/after oracle results must remain exactly
identical. Native comparisons ignore only diagnostic message text, as does the
pair; acceptance and every other field must agree. Differential uses a 1970
nonnegative `after` to preserve the existing fixture wall-clock boundary;
negative historical instants are independently asserted natively. The full
matrix's previous `after` values are unchanged.

Offline codehygiene ran on touched TS (Blood unsupported) using the existing
flake Python/NumPy. Retained literal-data/position warnings rather than adding
fixture abstractions; other warnings pre-exist. Preview 0.5.0 reports 0.8.0
available; no update/install. No broad readability cleanup.

## Exact commands, ABI and teardown for independent t41

From checkout root, cached tools/dependencies only:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=/tmp/ns-parity-cli-gmthour.V7ugYY # mktemp -d /tmp/ns-parity-cli-gmthour.XXXXXX
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
git fetch origin && git merge --ff-only origin/blood-rewrite
blood guide > "$OUT/guide.txt"
blood guide std > "$OUT/guide-std.txt"
run_blood() { (cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" "$@"); }
# Before production edits, at 1760257 only:
run_blood build nanosync_job_configuration_fixture.main -o "$OUT/probe-before" > "$OUT/build-before.log" 2>&1
python3 "$OUT/characterize.py" before > "$OUT/characterize-before.log" 2>&1
# Following edits:
run_blood test cli/jobs_cron_tests.blood --engine native > "$OUT/cron-tests.log" 2>&1
run_blood test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood cli/jobs_backlog_tests.blood --engine native > "$OUT/tests.log" 2>&1
run_blood check cli/jobs_cron.blood cli/jobs_cron_tests.blood nanosync_cli.main nanosync_job_configuration_fixture.main > "$OUT/check.log" 2>&1
run_blood lint cli/jobs_cron.blood cli/jobs_cron_tests.blood > "$OUT/lint.log" 2>&1
run_blood build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build-cli.log" 2>&1
run_blood build nanosync_job_configuration_fixture.main -o "$OUT/probe" > "$OUT/build-probe.log" 2>&1
"$BUN" blood-client/interop/job-configuration.ts "$OUT/probe" > "$OUT/matrix.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/job-configuration.ts > "$OUT/tscheck.log" 2>&1
python3 "$OUT/characterize.py" after > "$OUT/characterize-after.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene /home/firesquid/worktrees/nanosync/parity-cli/blood-client/interop/job-configuration.ts --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/nanosync" "$OUT/probe"; readelf -h "$OUT/nanosync"; readelf -l "$OUT/nanosync"; ldd "$OUT/nanosync"; sha256sum "$OUT/nanosync" "$OUT/probe" packages/cli/src/jobs.ts; } > "$OUT/abi.txt" 2>&1
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store"
rm -f -- /tmp/ns-parity-cli-gmthour-current
```

The retained `verify.sh` runs the final gates above (not the before build).
Do not overwrite `probe-before` from the edited tree. Use its retained binary,
or build revision `1760257` separately. `characterize.py` retains the exact
corpus generator, bounded subprocess invocations and differential assertions.

ABI (`abi.txt`): Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage
`ce5d0f30`). Both outputs are stripped dynamic ELF64 PIE, SYSV x86-64,
GNU/Linux 3.10.0 ABI; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No target/CPU override or portability certification. SHA-256:

- CLI: `858aaf47c389b68c36b5aa389cb3a5d6e7a06e94808868638ee8d51139974658`
- Probe: `217fb17a9648075da36318e76db74b973c22c16be657e81f148aea5c358bb122`
- Unchanged Bun `packages/cli/src/jobs.ts`: `73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`

All owned oracle/probe processes exited and were awaited. Probe PATH and
legacy helper remained absent; configured command argv stayed data. Removed
only the owned store scratch and temporary OUT-pointer file; inactive binaries,
scripts and logs retained for t41. Index untouched. No agents, staging, commit,
push, goals, real jobs, package installs, public runtime network or permission
changes. Only the explicitly requested origin refresh used remote access.
No full workspace, live runner, other-platform or exhaustive grammar claim.
**t41 verifies independently; no cutover claim.**
