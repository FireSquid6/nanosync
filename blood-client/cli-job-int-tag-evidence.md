# Bounded CLI YAML integer group-key tags (t41, base 5bc4a17)

## Scope and decision

Started clean at `5bc4a1706095c01754b6a5b9b887a761037c4f3c`, identical to the
local `origin/blood-rewrite` ref (final divergence `0 0`). No fetch/network or
live-remote freshness claim; no merge/rebase or Git-state mutation was needed.
Read the latest explicit-string and lowercase bool/null evidence, actual legacy
`parseJobs`, shared config/callers, deterministic native/oracle matrix and pinned
YAML AST implementation. Legacy `packages/cli/src/jobs.ts` is byte-identical to
`fe20891`, SHA-256
`73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`.
Oracle assertions remain Bun **1.4.2**, Croner **11.0.1**.

Only `cli/jobs_config.blood`, `cli/jobs_tests.blood`,
`interop/job-configuration.ts` and this evidence change. No configured argv runs.

**Implemented:** exact resolved URI `tag:yaml.org,2002:int`, scalar group keys
only, Plain style, canonical ASCII nonnegative decimal (`0` or no leading zero),
integer range **0..9007199254740991 inclusive**. The existing `as_u64` accessor
must succeed, its decimal rendering must equal the decoded scalar spelling, and
the exact integer must satisfy the existing JS-safe bound. Return that identical
canonical text directly; no float conversion, parser patch, raw-source detector,
new helper or dependency. All other tagged integer spellings remain refused.

## Why broader conversion is unsafe

Parser pin remains `anomalyco/blood`
`f3fc22cb0beab5bef698feaf274a7d472deb61af`. Cached `doc.blood`,
`doc/core_schema.blood`, `parse_cold.blood` blob hashes match the pinned Git tree
(`parser-pin.txt`). `parse_single_tag` resolves declared primary/secondary/named
handles, verbatim URIs and percent escapes. `Doc.tag` exposes the resolved URI,
not the original notation. `scalar_allows_core` allows the matching explicit type
on quoted scalars too, and `as_u64` accepts signs, padding and alternate bases.
URI equality or accessor success alone is therefore insufficient.

Characterized seven equivalent standard URI forms: `!!int`,
`!<tag:yaml.org,2002:int>`, `!!%69nt`,
`!<tag:yaml.org,2002:%69nt>`, named `!t!int` with a standard `%TAG` declaration,
and declared standard secondary `!!int` / primary `!int` handles. Actual
`parseJobs` receives the original source, not normalized input or YAML.parse-only
observations. Each form was tested with 32 spellings, plain/single/double-quoted:
**672 paired before/after observations** in `before.json` / `after.json`.

| Plain source spelling | Canonical `!!int` (also declared standard primary/secondary) | Verbatim / encoded / named form |
| --- | --- | --- |
| `0`, `1`, `2`, `10`, `4294967294`, `4294967295`, `9007199254740990`, `9007199254740991` | identical source property name | identical source property name |
| `01` | `1` | `01` |
| `+1` | `1` | invalid group name |
| `0x10` | `16` | `0x10` |
| `1e2` | `100` | `1e2` |
| `9007199254740993` | `9007199254740992` (rounded) | `9007199254740993` |

The eight supported boundary/sample spellings agree across all seven forms.
For the bounded grammar, every accepted integer is exactly representable in JS and
below its exponential property-name formatting threshold; number-to-string and
literal string keys therefore have the same canonical decimal name. The exact
integer/decimal round-trip guard excludes the accessor's broader grammar.
**56 new exact matches**, **616 unchanged refusals**, ignoring diagnostic text.
Quoted/escaped/block text is deliberately unsupported even where the oracle accepts
it. Signs, padding, fractional/exponent/sexagesimal/underscore/alternate-base text,
Unicode digits, malformed or ambiguous typed text, overflow/unsafe values,
unknown/redefined URIs and tagged collections do not enter the allowlist.

Existing effective duplicate replacement still validates only the final value.
Native/oracle cases mix tagged, untagged and quoted keys; the expected enumeration
is `0, 2, 10, 4294967294, dev, 4294967295, 9007199254740991, other`. The surviving
`10` value is only job `kept`, argv `["never-executed"]`; the shadowed invalid
value is not validated or executed. Anchored tagged keys/aliases collide normally.
Repeated 101 pairs count as one effective group; 101 distinct groups fail.
Empty command, duplicate job name, non-string argv, bad timeout and undefined
alias validation remain enforced. Native tests retain 64 KiB input and depth-32
refusals even for shadowed values; 1,001 independent benign aliases still succeed.
The 65,536-node and 1,000-per-resolution alias-chain guards are unchanged, not
expanded or claimed exhaustively exercised here.

Fourteen separate before/after controls (`controls.json`) are unchanged: other
fields, tagged collections, redefined URI, untagged numeric keys, existing
string/bool/null tags, NUL argv and merge handling. This includes pre-existing
Blood acceptance of `command: [!!int 1]`; this unrelated mismatch is not fixed or
expanded. Approval bytes, other fields and execution/admission guards are untouched.

## Gates

Private owned OUT: **`/tmp/ns-parity-cli-int.QNfkVQ`**, mode 0700.

| Gate | Result / log |
| --- | --- |
| Unmodified full current matrix | **4,705: 3,527 equality, 1,177 explicit refusals, one existing range difference**; `matrix-before.log` |
| Extended full current matrix | **5,393: 3,769 equality, 1,623 explicit refusals, one existing range difference**; `matrix.log` |
| Focused native job config | **16 passed**, no failures/skips/refusals; `tests-focused.log` |
| Native config/cron/pattern/timing | **50 passed**, no failures/skips/refusals; `tests.log` |
| 672-case corpus / 14 unchanged controls | Pass; `verification.log`, `before.json`, `after.json`, `controls.json` |
| Pinned offline CLI check / lint / build, probe build | Pass / **0 findings** / pass / pass; `check.log`, `lint.log`, `build-cli.log`, `build-probe.log` |
| Strict TypeScript / baseline config-only tests | Pass / **3 passed, 9 filtered, 0 failed**; `tscheck.log`, `baseline-tests.log` |
| Hygiene / whitespace / empty index / dependency inventory | Ran / pass / pass / unchanged; `hygiene.json`, `hygiene.stderr`, `dependencies-diff.txt` |

The matrix adds 688 cases without replacing existing cases. Refusals/range gaps
are not equality successes. Subprocess batching, explicit TZ, `PATH=/absent`,
nonexistent legacy CLI and hang-only timeout are unchanged. Children are awaited;
no real-time sleep/speed test. Native tests use cloned expected strings and an
explicit `Vec<str>` for variable-length tag lists; the implementation clones the
canonical text for the ownership-consuming Option comparison.
Hygiene reports no findings in the touched TS range; old findings elsewhere remain.
Blood is unsupported by that tool. Installed preview 0.5.0 advertises 0.8.0; no update.

## Exact reproduction commands

From checkout root; retain these scratch characterization/verification scripts
from OUT, or use the committed matrix/native tests independently. No dependency
install was needed. Use a fresh private OUT/store for a new run.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Created with mktemp -d /tmp/ns-parity-cli-int.XXXXXX
OUT=/tmp/ns-parity-cli-int.QNfkVQ
git rev-parse HEAD origin/blood-rewrite
git diff --quiet fe20891 -- packages/cli/src/jobs.ts
find . -name node_modules -prune -print > "$OUT/dependencies-before.txt"
# Before edits:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
python3 "$OUT/characterize.py"
"$BUN" blood-client/interop/job-configuration.ts "$OUT/probe-before"
YAML_CACHE=/home/firesquid/.cache/blood/v1/pkgs/1d23d2e0090ffb03f2e4fc0da914c59ab1691e1d32b998bc519439b55ebe5f2c
YAML_GIT=/home/firesquid/.cache/blood/v1/pkgs/git/a948e0a4bcb56f2d5d34c30dcbf9486f04fd9b066d1fc6bfe72ab50f6a1551a6.git
git --git-dir="$YAML_GIT" ls-tree f3fc22cb0beab5bef698feaf274a7d472deb61af pkg/yaml/doc.blood pkg/yaml/doc/core_schema.blood pkg/yaml/parse_cold.blood
git hash-object "$YAML_CACHE"/{doc.blood,doc/core_schema.blood,parse_cold.blood}
# After edits:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
python3 "$OUT/characterize.py" job-probe
python3 "$OUT/verify.py"
"$BUN" blood-client/interop/job-configuration.ts "$OUT/job-probe"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts)
"$BUN" test packages/cli/tests/jobs.test.ts -t 'validates YAML|job names are unique|validates optional per-job'
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/job-configuration.ts --json
uname -sm
blood --version
"$BUN" --version
file "$OUT/nanosync" "$OUT/job-probe"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/job-probe" blood-client/{flake.nix,flake.lock,package.lock} bun.lock packages/cli/src/jobs.ts packages/cli/node_modules/croner/dist/croner.js
git diff --quiet 5bc4a17 -- packages bun.lock blood-client/flake.nix blood-client/flake.lock blood-client/package.lock blood-client/cli/package.blood blood-client/cli/jobs_fixture.blood
git rev-list --left-right --count HEAD...origin/blood-rewrite
git diff --check
git diff --cached --exit-code
find . -name node_modules -prune -print > "$OUT/dependencies-after.txt"
diff -u "$OUT/dependencies-before.txt" "$OUT/dependencies-after.txt"
ps -eo pid,args | grep -E '[/]tmp/ns-parity-cli-int.QNfkVQ/(job-probe|probe-before|nanosync)|[/]bun blood-client/interop/job-configuration.ts'
rm -rf -- "$OUT/store"
```

## ABI, cleanup and limits

Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Linux **x86_64**,
Bun **1.4.2**. Both artifacts are stripped ELF64 x86-64 SYSV PIE, dynamically
linked, GNU/Linux 3.10.0 annotation, interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No target/CPU override; not a generic-CPU, portable/installed-runtime or non-Linux
certification. Complete transitive linkage and input hashes: `abi.txt`.
CLI SHA-256 `9a11287ac3e413620f1a87e71350df5aa73de7ff1f28e9edfa695a0cbe2babe3`;
probe `30fb87eb8d6b858c5d0b1f3d41f26b9ec58ba18d34ca65142dcb823652cdb4a8`.
No native/public/provider ABI changed.

Removed the owned private Blood store; pre-existing dependency directories are
unchanged. Process check found no surviving owned probe/oracle/CLI; all synchronous
characterization children exited and were awaited. Inactive binaries, scratch
scripts/JSON, logs and ABI remain privately in OUT for t41/parent verification;
remove that owned directory after review.

No real jobs, network, credentials, host/dependency/default changes, services,
other milestones, agents, staging/commit/push or goals. Not checked: full workspace,
live runner/server/process/PTY gates, other platforms, exhaustive YAML/tag
conformance. No broader parity blocker or resource guard is waived. Parent verifies.
