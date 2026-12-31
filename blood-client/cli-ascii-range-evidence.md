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
No range-specific live variant was added or run in that deterministic slice. Full workspace, release/installed,
other-platform and exhaustive ECMAScript parity remain unverified. No checklist checkbox closes and no product approval is inferred.

## Bounded normal live range at clean 8b26b8a

Started clean at `8b26b8a`, equal to freshly fetched `origin/blood-rewrite`;
`git merge --ff-only origin/blood-rewrite` reported already up to date. Test-only
`interop/cli-server.ts --file-ascii-range` reuses the passing class fixture and
ordinary CLI/server/enrollment/approval/group/native argv path. Production code,
defaults, dependencies, pins and C helper remain unchanged. No agents, goals,
staging, commits, push, host configuration, mobile or release work.

The range source is exactly `[X-Z]`, flags empty. Update uses the real basename
`a` × 180 + `X-source.txt` (192 bytes); create and delete use the different real
basename `a` × 180 + `Z-created.txt` (193 bytes). The nested no-match path is
unchanged: fifteen 230-byte `a` components plus a 234-byte `a…a.txt` basename,
**3,699 relative bytes**. Ordinary mkdir/write APIs create it; assertions require
absolute paths <4,096 bytes and components <255 bytes. A new explicit 3,699-byte
assertion also checks the shared class fixture. Oracle-only `X/Y/Z` positives and
`W/[` negatives add no files, jobs, events or launch behavior; **Y was not live-tested**.
Class retains `[Z]` and its original Z/Z paths; default and all other modes retain
their original paths/patterns and launch behavior.

One range invocation and one class regression invocation both exited **0**. Each
ran both actual normal Blood and legacy runners, group `dev`, with exact complete
update/create/delete marker contents and successful-exit barriers. Existing ready
(initial snapshot) assertions, marker absence before mutation, eight-line exact
diagnostic multiplicity, other-group absence and clean stopped JSON remain intact.
Each made one size-changing no-match mutation with zero starts; later create/delete
scan gates saw the now-unchanged source with zero repeat starts. Source contents,
no-match contents, created-file absence and all final marker contents were checked.
No old-engine live exhaustion run or claim. These bounded observations do not
certify all ranges, scan atomicity, performance, installed releases or general parity.

### Build, runtime and independent rerun

Private mode-0700 OUT: `/tmp/ns-cli-live-range.Se2qiE`. Inactive CLI/helper,
`build.sh`, `runtime.sh`, `guard.py`, exact candidate `cli-server.ts`, `build.log`,
`ts.log`, two fixed safe live summaries, `hygiene.json`, `abi.txt` and `digests.txt`
remain there. The scripts and candidate also remain in ignored
`.cache/cli-ascii-range-8b26b8a/`. The passing candidate was copied byte-for-byte
to the tracked fixture **after both runs passed**, with `cmp` confirming identity.
No additional tracked-source live run was made.

Actual commands, repository root:

```sh
# OUT was created using umask 077; mktemp -d /tmp/ns-cli-live-range.XXXXXX
bash .cache/cli-ascii-range-8b26b8a/build.sh /tmp/ns-cli-live-range.Se2qiE
bash .cache/cli-ascii-range-8b26b8a/runtime.sh /tmp/ns-cli-live-range.Se2qiE ts
bash .cache/cli-ascii-range-8b26b8a/runtime.sh /tmp/ns-cli-live-range.Se2qiE --file-ascii-range
bash .cache/cli-ascii-range-8b26b8a/runtime.sh /tmp/ns-cli-live-range.Se2qiE --file-ascii-class
# For an independent fresh build, use a new owned OUT with these same scripts.
```

`build.sh` uses the **known passing pinned offline host Nix shell**, not Nix in
bwrap: `nix develop --offline --no-write-lock-file path:./blood-client`, Blood
0.0.23 at `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin`,
`BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic`, copied owned package cache,
fresh `--db OUT/store`, fresh `build nanosync_cli.main`, and unchanged
`clang -Wall -Wextra -Werror -O2 interop/job-fixture.c`. Clang 21.1.8 was checked.
No read-only Nix-cache failure was repeated. Build was offline-configured but not
kernel-network-isolated. No new native check/lint/test suite was needed or run
for this test-only change.

Strict TS passed with `--strict --noUncheckedIndexedAccess`, ESNext, Bundler,
`--allowImportingTsExtensions --esModuleInterop --skipLibCheck --types bun`, on
the candidate overlaid at the real import path. Pinned Bun 1.4.2:
`/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`.
Offline codehygiene was inspected on touched lines; dense-line warnings in the
existing option lists, inline path/pattern selection and evidence object were
retained rather than refactoring the shared fixture. Other warnings are outside
touched code; this is not a clean whole-file hygiene claim.

`runtime.sh` records the exact bwrap prefix: private kernel network/PID namespaces,
read-only host/repository/build/candidate, hidden home, private `/tmp` and `/sys`,
private proc/dev, cleared environment, `PATH=/usr/bin:/bin`, die-with-parent and
new session. In each live namespace `guard.py` verified network/PID identities
differ from the host, sole interface `lo` with IFF_UP, and actual loopback TCP
bind/connect/accept/byte exchange, then launched the fixture in that namespace.
Each live run had a 200-second TERM / 10-second KILL hang guard, not a timing
acceptance assertion. No sleeps or timing tests were added.

Child streams stayed in memory and were discarded. Only fixed safe fields were
retained; no credential-bearing state, stderr, raw stdout or server URLs were
logged. Outer fixture stderr was nonempty: **2,151 bytes per mode**, discarded
without attribution. Each summary was emitted only after full fixture success,
expected paired results, final success line, absence of `/tmp/ns-cli-server-*`
and an empty direct-child list. Fixture cleanup killed/waited owned children and
removed its state; namespace teardown discarded private tmpfs/socket state.
Host `/proc` inspection found no owned CLI/helper/guard process afterward.
Owned store/package cache and raw build/TS logs were removed with absence checks.
Other pre-existing scratch was not touched.

### ABI, digests and scope checks

`file` and `readelf -h -l -n` checked both artifacts: Linux ELF64 x86-64 PIE/SYSV,
Linux ABI 3.10.0; CLI x86-64-baseline ISA note. Interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
This is a generic-CPU Nix-backed standalone CLI experiment, not a portable build,
CPU-floor certificate or supported installation. No ABI/source change.

SHA-256:

| Artifact | Digest |
| --- | --- |
| CLI | `4b7b39b5693d8bc34917386103ad8256cebe3f75e0ad49b291e3b509e8bf4215` |
| Native argv helper | `3469c43e8c0fa72cfe18d4b965a2f491e6370d18b49f10db86e234896193cee4` |
| Candidate / integrated fixture | `6064f03b755fe94e95f1ed559d8911304288c0befeabf89c93cd67e9ecef548f` |
| blood-client/flake.nix | `223d2a5011466a1202659141adc830ce990538517e5497c8da9274f12b5b4419` |
| blood-client/flake.lock | `386cf1884c8eb0defd07d9fa1698bd33acdaaece10740641ba1b50763f6af4a4` |
| blood-client/package.lock | `5b3f4b91b012c6b5e2f0d8c20c2a75e0602fc8663eadcea2f2c3bd0a341ea1e8` |
| bun.lock | `c4220cb2f0d22538ab45d865d93889a102e518432e9241353f32a24e398c2f8e` |

`git diff --check`, empty staged diff, and unchanged `packages`, `bun.lock`,
`blood-client/cli`, flake/locks and `interop/job-fixture.c` against `8b26b8a` passed.
Only fixture/evidence/checklist changed. t41 verified CLI/helper and candidate digests, and reran strict TS, `[X-Z]` and `[Z]` against the tracked fixture with no overlay. A first coordinator setup used symlinks to binaries under the hidden host `/tmp` and did not pass. Copying the binaries into fresh owned scratch corrected that setup; both full paired runs then passed, with identical safe summaries and 2,151 captured/discarded fixture stderr bytes per run. Both scratch directories and the original artifact OUT were removed; reproduction scripts remain in ignored `.cache/cli-ascii-range-8b26b8a/`. No checklist checkbox closes. No default
mode invocation, broader workspace, release, host/mobile or other-platform testing.
