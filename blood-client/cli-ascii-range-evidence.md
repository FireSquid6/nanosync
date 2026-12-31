# Single same-band ASCII job range — clean `f258fb1`, t41 handoff

The implementation and deterministic job matrix passed and were independently rerun by t41. The first runner hit its 200-second outer guard during the additional command matrix; a separate invocation completed all 2,551 cases. This is not a live range, release or checklist-gate pass.

## Scope and limits

Started with a clean worktree at `f258fb1`; no merge, staging, commit, push, agents
or goals. Only `cli/jobs_pattern.blood`, its tests, `interop/job-configuration.ts`,
this evidence, `job-configuration-parity.md` and the checklist changed. The `packages`
oracle and `bun.lock` remain byte-identical to `fe20891`. Dependencies, pins,
native code, approval/admission/process/timer behavior and defaults are unchanged.

Reuse `JobPattern` with a `Range(u8, u8)` variant. Admission requires the **exact
five-byte source** `[L-U]`, `L <= U`, and both endpoints in the same ASCII digit,
uppercase or lowercase band. Equal endpoints and all subranges are included.
Matching scans UTF-8 bytes with at most one comparison per bound per byte, early
return on a hit, no UTF-16 conversion or allocation. ASCII cannot occur inside a
multibyte UTF-8 encoding. The existing 65,536-byte input cap is checked before any
matching, even an immediate hit. Source cap remains 4,096 UTF-8 bytes.

No cross-band/punctuation range optimization, mixed members, multiple ranges,
escapes, Unicode, negation, anchors, quantifiers, concatenation or rewriting.
Unsupported sources fall through unchanged to the existing flags-zero JS-compatible
engine; reversed ranges still fail compilation. Engine bytecode, heap, stack,
UTF-16 and deterministic callback limits are unchanged; exhaustion is still an
error, never false. Bare 1–16 alphanumeric literals and member classes are unchanged.

Tests explicitly replace the old engine-only `[a-z]`/`[z-z]` expectations.
The class-member mutation test uses `--` rather than `-` to avoid unintentionally
admitting its three-byte `a-z` case; single-hyphen exclusions remain explicit.
Engine-only refusal and zero-poll injection now use `[z-z_]`, not admitted `[z-z]`.
Cross-band `[A-z]`, `[0-z]`, `[9-A]` and range-extended cases remain excluded from
the optimization (not rejected where the engine accepts them).

## Observed gates

| Gate | Result; retained log |
| --- | --- |
| Initial native pattern suite | 11 passed, no failure/skip/refusal; `native-tests.log` |
| Scoped native job/config/cron/pattern/timer suites | 57 passed, no failure/skip/refusal; `tests.log` |
| CLI/probe check and lint | Passed; zero lint findings; `check.log`, `lint.log` |
| CLI and configuration-probe builds | Passed; `build-cli.log`, `build-probe.log` |
| Unchanged standalone native C boundary test | Strict Clang build and execution passed; `build-c.log`, `c-test.log` |
| Strict TS / noUncheckedIndexedAccess | Passed; empty `tscheck.log` |
| Full paired configuration/timer matrix | 24,922 cases: 19,780 equalities, 5,141 explicit refusals, one signed-nanosecond range difference; `matrix.log` |
| Additional CLI help/flag/error matrix | **Incomplete**; enclosing 200-second tool timeout, empty `cli-matrix.log`; no result or cause attributed to the application |
| Scope/file checks | `git diff --check`, unchanged protected paths and empty staged diff passed after the stop |

All 757 ascending/equal same-band endpoint pairs are checked natively against every
ASCII byte and paired with Bun on endpoint/adjacent-byte, Unicode/NUL/line-tail,
empty, first/final and offset/long-tail paths. Offsets include 15/16, 31/32, 255/256
and 12,000. Formerly exhausted `[z-z]` long misses now agree with Bun; other full
bands/subranges have explicit long hits/misses and wrong-band negatives. No timing
assertions or sleeps added. Existing syntax/semantic, source cap, C validator and
resource-refusal cases remain. Native tests cover 65,536-byte input and rejection
above it, including immediate hits. The probe's 65,536-byte JSON envelope cannot
carry a full-cap path; separate Bun boundary assertions at 65,536/65,537 are not
claimed as end-to-end differential checks at those sizes.

Offline codehygiene ran on the touched TS file. One new `poor_naming` warning at
the adjacent-byte test expression (`charCodeAt(0) - 1`) is retained: index zero is
the one-character endpoint, and ±1 deliberately tests the range boundary. Other
warnings are outside changed lines; Blood is unsupported. Installed 0.5.0 advertises
0.8.0; no update or dependency installation performed.

## Exact commands and environment

Repository root; private mode-0700 OUT was `/tmp/ns-cli-range.zoGfho`.
The complete actual script is retained as `OUT/verify.sh` (including the additional
CLI matrix and post-matrix checks not reached by that invocation). Build on the
standard pinned **host** shell; do not retry the historical read-only Nix cache
namespace failure. Compilation was not network-namespaced; Nix and Blood were
offline and used cached pins, a copied package cache and a fresh owned store.

```sh
OUT=$(mktemp -d /tmp/ns-cli-range.XXXXXX)
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache"
nix develop --offline --no-write-lock-file path:./blood-client --command bash -ec '
 cd blood-client
 blood --version; clang --version
 blood --db "$1/store" test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood --engine native
 blood --db "$1/store" check nanosync_cli cli/jobs_fixture.blood
 blood --db "$1/store" lint nanosync_cli cli/jobs_fixture.blood
 blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
 blood --db "$1/store" build nanosync_job_configuration_fixture.main -o "$1/probe"
 clang -Wall -Wextra -Werror -O2 interop/job-pattern-test.c -lnanosync_regexp -o "$1/job-pattern-test"
 "$1/job-pattern-test"
 python3 /home/firesquid/.pi/agent/skills/codehygiene interop/job-configuration.ts --json
' bash "$OUT"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
sandbox() {
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
 --tmpfs /tmp --tmpfs /sys --proc /proc --dev /dev --ro-bind "$OUT" "$OUT" \
 --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin --chdir "$PWD" "$@"
}
sandbox "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/job-configuration.ts
sandbox "$BUN" blood-client/interop/job-configuration.ts "$OUT/probe"
# Interrupted during this extra phase; no passing result:
sandbox "$BUN" blood-client/interop/cli-matrix.ts "$OUT/nanosync"
```

The actual `bash OUT/verify.sh OUT` tool call had `timeout=200` covering all phases,
not a measured 200-second CLI-matrix duration. Each phase redirected streams to its
fixed log. No matching owned children remained after the timeout. Runtime namespaces
had no network, read-only host/repository/build output and disposable `/tmp`, private
PID/proc/dev, hidden home and cleared environment. No application state or host
service was modified. The full job matrix executed no configured argv.

Post-stop metadata/scope inspection (not a semantic rerun):

```sh
file "$OUT/nanosync" "$OUT/probe" "$OUT/job-pattern-test"
readelf -h -l -n "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/probe" "$OUT/job-pattern-test" blood-client/{flake.nix,flake.lock,package.lock} bun.lock
git diff --check
git diff --exit-code fe20891 -- packages bun.lock
git diff --exit-code f258fb1 -- blood-client/{flake.nix,flake.lock,package.lock,cli/jobs_pattern.c,cli/rpc.blood,cli/package.blood,cli/jobs_config.blood,cli/jobs_run.blood,cli/jobs_fixture.blood}
git diff --cached --exit-code
```

## ABI, digests and cleanup

Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`); Clang 21.1.8;
Bun 1.4.2 (the paired fixture asserts Bun and Croner 11.0.1).
Linux x86-64 ELF64 PIE/SYSV, CLI x86-64-baseline ISA note, Linux ABI 3.10.0,
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Per-command generic CPU experiment only, no default or minimum-CPU certification.
Native signatures unchanged: `int nanosync_cli_pattern_compile(const uint16_t *,
size_t, uint8_t *, size_t)` and `int nanosync_cli_pattern_match(const uint8_t *,
size_t, const uint16_t *, size_t, uint32_t)`.

SHA-256:

| Artifact | Digest |
| --- | --- |
| CLI | `4b7b39b5693d8bc34917386103ad8256cebe3f75e0ad49b291e3b509e8bf4215` |
| Probe | `0dc11b89660d7b1dfbce6ba4b16ab2e69ae34135ed32949e36a769ddbd0eaada` |
| C boundary test | `910094567ee254534720701099a27087f572214d150ca2d29cc18086edd061b3` |
| blood-client/flake.nix | `223d2a5011466a1202659141adc830ce990538517e5497c8da9274f12b5b4419` |
| blood-client/flake.lock | `386cf1884c8eb0defd07d9fa1698bd33acdaaece10740641ba1b50763f6af4a4` |
| blood-client/package.lock | `5b3f4b91b012c6b5e2f0d8c20c2a75e0602fc8663eadcea2f2c3bd0a341ea1e8` |
| bun.lock | `c4220cb2f0d22538ab45d865d93889a102e518432e9241353f32a24e398c2f8e` |

Removed only owned `OUT/store`, `OUT/pkg-cache` and `/tmp/ns-cli-range-current`.
Runtime namespace scratch disappeared on teardown. Inactive binaries, script, logs,
`abi.txt` and `STOP.txt` remain in OUT for t41; no background agents or services.
t41 reran `verify.sh` with a fresh owned OUT, skipping repeated codehygiene and the extra CLI command matrix in that invocation. All 57 native tests, the C fixture, strict TS, check/lint, matching three artifact digests and all 24,922 paired job cases passed. Then t41 ran the documented `cli-matrix.ts` sandbox command on the retained CLI (digest checked) in its own fresh namespace with a 410-second hang guard. It exited 0 with exact `complete CLI matrix: 2551 cases; exact baseline help/flags/errors; PATH contains only Blood CLI, legacy absent` and empty stderr. The first timeout is not a measured application delay. The two verification scratch directories and the original retained OUT were removed and checked absent.

No optional ordinary live `[Z]` rerun; prior `f258fb1` evidence stays historical.
No range-specific live variant was added or run. Full workspace, release/installed,
other-platform, exhaustive ECMAScript and live range parity remain unverified. No checklist checkbox closes and no product approval is inferred.
