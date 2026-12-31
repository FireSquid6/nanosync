# Bounded CLI YAML float group-key characterization (t41, base d1da8fc)

## Decision: no production grammar change

Verified clean `HEAD=d1da8fc` after the coordinator's fast-forward. All work in
this slice was offline. Loaded Blood and Ponytail; read `jobs_config.blood`,
`jobs_tests.blood`, `interop/job-configuration.ts`, integer-tag evidence, actual
legacy `parseJobs` and pinned YAML tag/core-accessor implementation and callers.

**Do not admit even plain canonical safe nonnegative `N.0` through the existing
resolved-tag/spelling/value interface.** Bun 1.4.2 distinguishes source tag
notations that Blood normalizes to the same standard URI. The proposed subset
has no spelling/value agreement, even at `0.0` and `1.0`. No numerical boundary
or exact round-trip guard can repair this source-tag identity loss.

`cli/jobs_config.blood` is byte-identical to the base. Only deterministic native
refusal/AST tests, the interop characterization matrix and this evidence change.
No Date/number/YAML coercion, source detector, parser patch, new conversion,
policy/default/dependency/pin change or change outside group keys is introduced.
This is a documentation-only admission decision, not a parity implementation.

## Exact counterexample and tag identities

For each of these seven standard-tag forms, native tests establish the same
observable key attributes for plain `1.0`: Scalar, Plain, resolved URI
`tag:yaml.org,2002:float`, decoded text `1.0`, `as_f64 == Some(1.0)`.
`parse_single_tag` resolves handles and percent escapes before `Doc.tag` exposes
that URI; `scalar_allows_core` and `as_f64` use the resolved URI and scalar bytes.
The cached implementation's blob hashes match pinned upstream
`anomalyco/blood` revision `f3fc22cb0beab5bef698feaf274a7d472deb61af`
(`parser-pin.txt` in OUT).

| Original source notation | Actual Bun `parseJobs` group for plain `1.0` |
| --- | --- |
| `!!float` | `1` |
| `!<tag:yaml.org,2002:float>` | `1.0` |
| `!!%66loat` | `1.0` |
| `!<tag:yaml.org,2002:%66loat>` | `1.0` |
| `%TAG !t! tag:yaml.org,2002:` then `!t!float` | `1.0` |
| `%TAG !! tag:yaml.org,2002:` then `!!float` | `1` |
| `%TAG ! tag:yaml.org,2002:` then `!float` | `1` |

For every safe canonical integer `N`, numeric rendering of `N.0` would remove
`.0`, while the literal form retains it. These are different, valid group names.
Returning either text through the existing conversion/guard would change another
indistinguishable tag form's behavior. No raw-source discrimination is attempted.

The fixture asserts exact Bun acceptance and group order against a literal table,
not merely YAML.parse output or a dynamically inferred success label. It then
pairs each request with the unchanged native fixture, recording an explicit
refusal gap only when Bun accepts. Native tests separately prove all these tagged
inputs remain refused; they do not claim the native parser reaches job validation.

## Bounded observations

Seven forms × 39 spellings × plain/single/double-quoted = **819 paired cases**.
Bun accepts **550**, native accepts **0**; **269** rejection-status equalities.
The full literal table is committed in `floatSpellings` in the interop fixture.
Representative plain results (`—` means actual `parseJobs` rejection):

| Spelling | `!!float` (also declared primary/secondary standard handles) | Verbatim / encoded / named standard form |
| --- | --- | --- |
| `0.0`, `1.0`, `2.0`, `10.0` | `0`, `1`, `2`, `10` | unchanged `N.0` |
| `4294967294.0`, `4294967295.0` | integer decimal text | unchanged `N.0` |
| `9007199254740990.0`, `9007199254740991.0` | exact safe integer text | unchanged `N.0` |
| `9007199254740992.0` | `9007199254740992` | unchanged source text |
| `9007199254740993.0` | `9007199254740992` (rounded) | unchanged source text |
| `18446744073709551616.0` | `18446744073709552000` | unchanged source text |
| `00.0`, `01.0` | `0`, `1` | `00.0`, `01.0` |
| `+1.0`, `-0.0` | `1`, `0` | — (invalid group name) |
| `-1.0` | — | — |
| `1.5`, `0.5` | unchanged | unchanged |
| `.5`, `1.`, `1.00` | `0.5`, `1`, `1` | —, `1.`, `1.00` |
| `1e2`, `1.0e2`, `1e-7` | `100`, `100`, `1e-7` | unchanged source text |
| `1e21` | — (`1e+21` invalid group) | `1e21` |
| `.nan`, `.NaN`, `.inf`, `+.inf` | `NaN`, `NaN`, `Infinity`, `Infinity` | — |
| `-.inf` | — | — |
| `1_000.0`, `true`, `null` | unchanged text | unchanged text |
| `0x10` | `16` | `0x10` |
| empty plain scalar | `null` | `null` |
| Unicode digit forms, `[]`, `{}` | — | — |

Single/double-quoted scalars retain literal decoded text for all seven forms:
`!!float '1.0'` gives `1.0`, not `1`. Invalid literal group names remain invalid.
Empty quoted text is rejected, unlike empty plain text. Block and escaped quoted
`1.0` also produce literal `1.0`. This is characterization, not an allowlist.
Unsafe, fractional, nonfinite, padded, signed, exponent and quoted forms are all
still refused natively, including coincidental oracle agreements.

Undeclared `!float 1.0` and a secondary handle redefined to a custom URI still give
`1` in Bun; explicit custom verbatim URI gives `1.0`. Blood refuses all three.
Existing standard string/int/bool/null and untagged cases remain in the matrix.

## Duplicate, alias, merge, ordering and invalid-job consequences

The **26 additional controls** have **15 explicit refusal gaps** and **11
rejection-status equalities**. No diagnostic-message equality is claimed.

- `jobs: {!!float 1.0: invalid, "1": []}` succeeds in Bun with only `1`.
  Replacing the tag with its standard verbatim URI fails: the invalid `1.0`
  group survives. Reversing the two entries has the same acceptance split.
- Replacing the final quoted key with `"1.0"` reverses that split: canonical
  `!!float` fails, standard verbatim succeeds. Thus a hypothetical admission
  would change duplicate collision and final-value validation, not just names.
- Anchored tagged-key aliases replace the prior value, but yield `1` versus
  `1.0` according to source tag spelling.
- `jobs: {<<: &base {!!float 1.0: []}, "1": []}` yields only `1` in Bun;
  verbatim yields `1, 1.0`. A later merge of `{"1": invalid}` after a direct
  canonical float key fails in Bun. Blood's existing merge refusal is unchanged;
  no merge support is claimed.
- Numeric canonical keys enumerate `0, 2, 10, dev, 4294967295`; verbatim decimal
  keys enumerate `dev, 10.0, 2.0, 0.0, 4294967295.0` in insertion order.
- 101 repeated canonical/quoted duplicate pairs count as one effective group;
  101 distinct canonical keys fail. Empty command, non-string argv, duplicate
  job names, undefined aliases and invalid negative/exponential group names
  fail in the oracle. Native continues refusing the tagged keys themselves.

## Verification

Owned private OUT: `/tmp/ns-parity-cli-float.kTnVQh` (0700).

| Gate | Result |
| --- | --- |
| Extended paired matrix | **6,238** cases: **4,049 equalities**, **2,188 explicit refusals**, **1 existing range gap** (`matrix.log`) |
| New float slice only | **845** cases: **280 rejection equalities**, **565 refusals**, zero new admissions |
| Native focused config tests | **18 passed**, 0 failed/skipped/refused (`tests-focused.log`) |
| Native config/cron/pattern/timing | **52 passed**, 0 failed/skipped/refused (`tests.log`) |
| Offline CLI check / lint / build | pass / 0 findings / pass |
| Strict TS / baseline config-only tests | pass / 3 passed, 9 filtered, 0 failed |
| Hygiene / diff whitespace / empty index | ran / pass / pass |

The original 5,393 matrix cases are retained; 845 float observations are added.
Original resource/input/alias guards are unchanged, not exhaustively re-proved.
The bounded fixture batches stdin below 64 KiB, fixes TZ and removes executable
PATH/legacy fallback; no configured argv executes. Children are awaited; timeouts
are hang guards, not time-dependent assertions. No sleeps are added. Hygiene's
nested-ternary finding in the new table loop was simplified; pre-existing findings
outside the touched range are not refactored. Installed preview 0.5.0 advertises
0.8.0; no update/install was performed. Blood is unsupported by that tool.

## Exact commands and ABI

From checkout root, with existing cached tools only; recreate a fresh private
OUT/store for a rerun. The committed matrix/native tests are self-contained.
Private `characterize.py` / `controls.py`, JSON observations and logs remain in OUT
for t41, but are not required to run the committed checks.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-float.XXXXXX)
git rev-parse HEAD
git status --short
find . -name node_modules -prune -print > "$OUT/dependencies-before.txt"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood --engine native)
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
ldd "$OUT/job-probe"
sha256sum "$OUT/nanosync" "$OUT/job-probe" blood-client/{flake.nix,flake.lock,package.lock} bun.lock packages/cli/src/jobs.ts packages/cli/node_modules/croner/dist/croner.js
git diff --quiet d1da8fc -- blood-client/cli/jobs_config.blood packages bun.lock blood-client/flake.nix blood-client/flake.lock blood-client/package.lock blood-client/cli/package.blood blood-client/cli/jobs_fixture.blood
git diff --check
git diff --cached --exit-code
find . -name node_modules -prune -print > "$OUT/dependencies-after.txt"
diff -u "$OUT/dependencies-before.txt" "$OUT/dependencies-after.txt"
# After all awaited commands, remove only this run's owned store:
rm -rf -- "$OUT/store"
```

Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Croner
**11.0.1**, Linux **x86_64**, unchanged pinned offline dev shell. Both binaries
are stripped ELF64 x86-64 SYSV PIE, dynamically linked, GNU/Linux 3.10.0 annotation;
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
No target/CPU override or public/provider/native ABI change. Full linkage/input
hashes are in `abi.txt`. CLI SHA-256
`9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e`;
probe `30fb87eb8d6b858c5d0b1f3d41f26b9ec58ba18d34ca65142dcb823652cdb4a8`.

Owned store removed; dependency directories unchanged; no surviving owned
probe/oracle/CLI children. Inactive binaries, scripts and logs remain privately in
OUT for t41 verification; remove that owned directory after review. No agents,
network, installs, user jobs, staging, commit, push or goals were used in this
slice. Not checked: full workspace, live jobs/server/PTY, other platforms,
exhaustive YAML conformance. Existing parity gaps are not waived. **t41 verifies.**
