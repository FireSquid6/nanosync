# CLI parity: bounded Linux native / installed-prefix rerun

## Scope and disposition

Worktree `/home/firesquid/worktrees/nanosync/parity-cli`, starting at
`01b31052e985a24cd5661fbddf43ea8528a729f4` (also `origin/blood-rewrite` when checked).
Linux x86-64 on minibox-one. This is evidence for the first bounded slice of
`my8e7bsr-d2x107`, **not closure of the CLI checklist or a release certification**.

Read the CLI checklist, baseline, client/server evidence, job configuration report,
CLI `AGENTS.md`, and Blood/ponytail skills. No production or legacy code, dependency
pins, auth internals, default routes, goal state, staging, commits or pushes changed.
The only executable addition is the offline test fixture `interop/cli-offline.py`.
No daemon/server, GUI/mobile app, account, user service or network listener was started.
The job configuration probe never dispatches configured argv; the process test runs
only the existing benign native fixture. No other agents were launched.

Reported the observed prompt differences to **`mac-mini/t41`** before considering any
fix; no implementation fix was made. Plain local `t41` did not exist; Herdr's parent
address and terminal inspection resolved the intended coordinator to `mac-mini/t41`.

## Results from the current executable

| Gate | Result | Log under `/tmp/ns-parity-cli-01b3105/` |
| --- | --- | --- |
| Pinned native CLI build | Passed, `nanosync_cli.main` | `build-cli.log` |
| Complete existing command matrix | **2,551 passed**, exact exit/stdout/stderr comparisons (including checked-in help) | `matrix.log` |
| Offline installed-prefix fixture | **28 exact oracle comparisons**, plus **2 installed help checks** | `offline-pty.log` |
| Actual controlling PTYs | **12 prompt cancellations**, **36 suppressed-prompt checks**, counting both Bun and Blood | `offline-pty.log` |
| Job probe build / differential | **356 passed**: **347 equality**, **8 explicit refusals**, **1 explicit range difference**; not 356 parity successes | `build-probe.log`, `job-configuration.log` |
| Scoped Blood CLI tests | **40 passed**, 0 failed/skipped/refused | `cli-unit.log` |
| CLI namespace check / lint | Passed; lint **0 findings** | `check-cli.log`, `lint-cli.log` |
| Native deadline/process-group fixture | Strict Clang builds and injected expiry/group cleanup passed | `job-process.log` |
| Diff whitespace / unchanged oracle | `git diff --check` passed; `main.ts` and `jobs.ts` byte-identical to `fe20891` | Commands below |

The existing matrix covers all 39 baseline help paths, group/nested help, inherited
and scoped flags, missing operands, equals forms, duplicates, unknown flags/commands,
extra operands, JSON/error stream placement and noninteractive parser failures.
It does **not** execute every command's successful business workflow.

The new offline fixture tests missing server directory, missing enrollment URL,
missing job group (`run` and `trigger`), unavailable daemon, and CLI-only
`DESKTOP_NOT_INSTALLED`, each in human/JSON and implicit/explicit noninteractive modes.
These 28 results agree byte-for-byte with the Bun oracle. Human errors use stdout;
JSON errors use stderr with empty stdout, exit 2. Installed help exits 0 and remains text.

PTY cases stop at the server-directory, enrollment-URL and job-group text prompts,
**before** server access, enrollment or job execution. Each is tested in human and
JSON modes against both executables. A real controlling terminal receives the Ctrl-C
byte, not a synthesized external process signal. Both implementations return 130;
JSON interruption envelopes retain `ok:false`, `code:INTERRUPTED`, `exitCode:130`
and leave stdout empty. `--non-interactive`, `TERM=dumb`, and redirected presentation
suppress prompts even with terminal stdin. Hang timeouts are safety caps only;
readiness is prompt-output synchronized, with no sleeps or latency assertions.

### Prompt differences remain, not accepted away

The oracle renders Inquirer `?`/cursor sequences; native Blood renders plain labels
and canonical-terminal `^C`. On interruption the oracle says
`User force closed the prompt with SIGINT`; Blood says
`User force closed the prompt`. Codes, exit status and stream boundaries agree;
transcript/message bytes do not. No product acceptance of this difference is implied.
Numbered choices versus arrow-key selection, spinners/colors, confirmations, hidden
password/recovery input and its restoration/partial-input flushing were **not rerun**
in this offline slice. Prior client evidence remains prior evidence, not a new pass.
Server-specific selection/deletion PTYs remain separately unverified.

## Installed artifact and runtime boundary

The newly built ELF was copied with mode 0700 to a disposable
`installed prefix with spaces/bin/nanosync`, and invoked from an `outside checkout`
directory. This is the **current Nix-backed native preview installed into a prefix**,
not an archive/installer/update test or a portable supported release.

- SHA-256: `0521535fe3f447fec09f68af7384ac682e70381d1fd18df90de4d0bab81886ea`.
- `file`: stripped ELF64 PIE, x86-64, dynamically linked, Linux GNU ABI minimum
  annotation 3.10.0. No explicit cross target or CPU override was used; this is the
  pinned compiler's host build, not an independently certified generic-x64 ABI.
- Interpreter: `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
  `ldd` resolves Nix glibc, llhttp, OpenSSL, SQLite, curl, libunistring and transitive
  libraries. This output is retained in `artifact.txt`; portability to hosts without
  those store paths is **not** established. An extracted binary is not a Nix GC root.
- Runtime environment is constructed from scratch: disposable HOME/XDG locations,
  `PATH` containing **only** the installed `nanosync`, and
  `NANOSYNC_LEGACY_CLI=/absent/legacy-nanosync`. No Bun, legacy CLI, shell, curl or jq
  executable is available on the native runtime PATH. Bun is invoked separately by
  its absolute pinned path only as the test oracle. No fallback is needed by any
  exercised command; this does not prove unexecuted workflow branches.
- The prefix intentionally has no desktop companion. The CLI reports the expected
  missing-companion result without launching anything or falling back.

## Exact reproduction commands

Run from the worktree root. Existing package locks remain unchanged. The local dev
shell supplies Clang, Python/NumPy, headers and pinned native libraries; Blood and Bun
are the existing absolute store objects, not newly installed global tools.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-parity-cli-01b3105
mkdir -m 700 "$OUT"  # choose a fresh private directory on a new run
blood --version
"$BUN" --version
nix develop path:./blood-client --command "$BUN" install --frozen-lockfile
(cd blood-client && nix develop path:. --command blood build nanosync_cli.main -o "$OUT/nanosync")
nix develop path:./blood-client --command "$BUN" blood-client/interop/cli-matrix.ts "$OUT/nanosync"
nix develop path:./blood-client --command python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN"
(cd blood-client && nix develop path:. --command blood build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
(cd blood-client && nix develop path:. --command "$BUN" interop/job-configuration.ts "$OUT/job-probe")
(cd blood-client && nix develop path:. --command blood test cli/args_tests.blood cli/client_tests.blood cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood)
(cd blood-client && nix develop path:. --command blood check nanosync_cli)
(cd blood-client && nix develop path:. --command blood lint nanosync_cli)
(cd blood-client && nix develop path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
(cd blood-client && nix develop path:. --command clang -Wall -Wextra -Werror -O2 -pthread -DNANOSYNC_TESTS interop/job-process-test.c cli/jobs.c -o "$OUT/job-process-test")
"$OUT/job-process-test" "$OUT/job-fixture"
file "$OUT/nanosync"
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" blood-client/{flake.nix,flake.lock,package.lock}
uname -sm
git diff --quiet fe20891 -- packages/cli/src/main.ts packages/cli/src/jobs.ts
git diff --check
nix develop path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py --check --no-color
```

Blood reports **0.0.23** (`#304e45c1`, store vintage `#ce5d0f30`); Bun reports **1.4.2**.
The job oracle asserts Croner **11.0.1**. `flake.lock` still pins QuickJS-NG
`f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`; Blood YAML/schedule dependencies remain at
`f3fc22cb0beab5bef698feaf274a7d472deb61af`. No pins changed.

Two preliminary attempts were not acceptance passes: reusing only another checkout's
root `node_modules` did not expose workspace-local Commander, so the matrix's oracle
failed to import; a fresh `bun install --frozen-lockfile` fixed dependency setup.
A subsequent 200-second tool timeout interrupted a matrix run; the full 600-second-cap
rerun passed. Initial PTY scaffolding used external SIGINT (Bun terminated by signal,
native returned 130); the final fixture uses real terminal Ctrl-C. These are retained
in `matrix-oracle-setup-failure.log` and `offline-external-signal-harness.log`, not
silently counted as product failures or passing fixtures.

Codehygiene ran twice on the new Python fixture. A dense assertion was split; the
final run still reports two deep-nesting warnings in the deliberately explicit
command × mode × implementation × suppression matrix. Kept assertions/coverage
rather than adding test abstractions just to satisfy the preview checker. **Not a
codehygiene-clean claim**. Installed 0.5.0 advertises 0.8.0; no update was performed.

## Exact remaining gaps / unverified gates

| Area | Proven now vs remaining |
| --- | --- |
| Job ISO parsing | Ordinary minute/second ISO local/Z/offset forms agree. The [second slice](#second-slice-one-shot-timestamp-grammar-after-2e1b04b) also proves compact `±HHmm` and exact `24:00` within existing bounds. Blood still refuses Bun-normalized invalid dates; general Date.parse and broader legacy grammar remain missing/uncertified. |
| Job timestamp range | Signed i64 nanoseconds (~1677–2262), with nonnegative runner wall time. Year-2263 cron parses but has no representable runs; year-3000 one-shot is refused. Croner's year 1–9999 runtime range is not covered. |
| Job YAML | Safe scalar-key coercion, collision/last-key-wins and integer-key ordering are differentially proven. Unsafe numeric keys (`9007199254740993`, `1e20`, `0x10000000000000000`) and `!!str 1` are explicit refusals. General tags/merges/complex keys/value coercion and unpaired surrogates remain uncertified; existing size/depth/node/alias bounds are stricter. |
| Job RegExp | 98 in-budget UTF-16/syntax cases agree, using native standalone libregexp. Source/input UTF-8 caps 4096/65536 bytes, UTF-16/code/allocation/stack/work limits can reject baseline-valid expressions. The explicit 4097-byte source and benign `z` search in 12,000 `a` characters are refusals, never nonmatches. Not exhaustive ECMAScript/Test262 or ill-formed-path certification. |
| Cron/search/timezones | Tested seconds/years/calendar modifiers, impossible dates and six zones agree (UTC, New York, Berlin, Lord Howe, Kathmandu, Apia). Per-search 7100-month / 8192-timezone-lookup bounds and ±18h offset constraints remain; −18h with nonzero seconds is refused. No exhaustive historical/tzdb/platform certification. |
| Timers / blocked work | Fake-clock differential tests prove next-due waits, fractional one-shots, startup grace, one pending late callback and skipped intervening occurrences. Synchronous coordinator HTTP/filesystem/search/dispatch still blocks service, unlike async oracle awaits; no concurrent dispatch/latency equivalence is proven. Cached wall targets do not reproduce Croner's monotonic-timeout/30-second clock-recheck algorithm. OS forward/backward jump equivalence remains open. |
| Child deadlines | Current native test proves injected expiry while caller blocks, ordinary/cancelled deadlines and leader/grandchild/pipe cleanup. It does not certify real-time precision, every blocking I/O failure or non-Linux process semantics. |
| Prompt/UI | Cancellation codes/streams and suppression are proven for the three text prompts above. Rendering/input behavior and exact interruption message still differ; hidden/selection/confirmation/server-deletion PTYs need their own rerun/decision. |
| Workflow exits / success JSON | Help 0, offline errors 2, prompt interruption 130 are rerun. Enrollment exits 3/4, remote exit 5 and successful business-operation JSON are historical evidence only in this slice: no real server/daemon was started to manufacture them. Cancellation during active work is likewise not rerun. |
| Installation / targets | Only current host Linux x86-64 Nix-backed copied-prefix runtime is proven. Normal standalone archive/installer/updater, upgrade/rollback, checksums/distribution/licensing, Nix dependency retention, Linux arm64 and Darwin x64/arm64 installed runtime remain unverified. Cross-builds are not those runtime passes. |

These retain the detailed limits in [job configuration parity](job-configuration-parity.md)
and [prior client](cli-client-evidence.md)/[server](cli-server-evidence.md) evidence.
No default runner/build/install/service route should change on this evidence.

## Cleanup and retained review material

The final offline fixture removes its prefix/HOME/client/CWD using `TemporaryDirectory`
even on failure, and kills/reaps only its own subprocesses in `finally`. The existing
matrix removes its private copy on normal exit. The native deadline fixture reaps its
own process groups. No user application directory, global package or service was used.

Removed the owned interrupted matrix directory `/tmp/ns-cli-matrix-XNGTps` (its copied
binary hash matched this build); left the unrelated older `/tmp/ns-cli-matrix-MNYpzP`
alone. Removed the preliminary probe's `installed prefix with spaces`, `outside checkout`,
`home` and `client` directories under `$OUT`. Removed all newly created workspace
`node_modules` trees from the frozen install (including Android engine's workspace
link directory); no tracked lockfile changed.

Exact one-time cleanup executed from this initially dependency-free worktree:

```sh
rm -rf -- /tmp/ns-cli-matrix-XNGTps \
  '/tmp/ns-parity-cli-01b3105/installed prefix with spaces' \
  '/tmp/ns-parity-cli-01b3105/outside checkout' \
  /tmp/ns-parity-cli-01b3105/home /tmp/ns-parity-cli-01b3105/client
rm -rf -- node_modules apps/android/engine/node_modules \
  apps/desktop/node_modules apps/site/node_modules packages/admin-ui/node_modules \
  packages/cli/node_modules packages/client-local/node_modules \
  packages/linux-client/node_modules packages/protocol/node_modules \
  packages/server-core/node_modules packages/server-metadata/node_modules \
  packages/server-object-storage/node_modules packages/sync-core/node_modules \
  packages/ui-theme/node_modules
```

Do not apply that dependency-directory removal to a checkout with preexisting user
installations. `find . -name node_modules -prune -print` returned no remaining entries;
the index is empty, and process inspection found no surviving fixture/application child.

Only build/test binaries, probe source and logs remain in private
`/tmp/ns-parity-cli-01b3105` for the parent's independent review. They are inactive,
not installed commands or services. After collecting them, remove with:

```sh
rm -rf -- /tmp/ns-parity-cli-01b3105
```

Final tracked-tree scope of the first slice: this report, the checklist evidence link,
and the new offline fixture only. No CLI checkbox was checked. Parent reviews and
integrates independently.

## Second slice: one-shot timestamp grammar after `2e1b04b`

Starting HEAD and observed `origin/blood-rewrite` both
`2e1b04b4bb4e344493e2fd70f82f971eb6eb5b50`, isolated `parity-cli` checkout.
Only `cli/jobs_cron.blood`, its tests, `interop/job-configuration.ts`, and these
job/CLI/checklist notes changed. No new dependency, JS runtime fallback, clock,
timer, timestamp-range, YAML, regexp, process-control, server/auth or default change.
No other agents, staging, commit, push or goal changes. Parent verifies independently.

### Semantics and remaining limits

- A four-digit numeric offset suffix becomes `±HH:mm`, then uses the same strict
  parser and existing minute-only expansion. Both signs, zero, fractional-hour
  offsets, seconds/fractions and maximum valid `23:59` offsets are compared.
  Missing digits, nonnumeric suffixes, hour 24 and minute 60 are still invalid.
- Exact `24:00` / `24:00:00` with absent or all-zero fraction becomes midnight
  on the next validated civil date. Check **every** fractional digit before
  millisecond truncation: `.0000000001` must not become an accepted zero.
  Month/leap-day/year rollover, local/explicit/compact offsets, New York transition
  dates, Kathmandu and Apia's skipped date agree. Local rollover precedes the
  unchanged local timezone resolver, not an elapsed-day addition after resolution.
- Bun normalizes invalid `2026-02-30T24:00Z`; Blood explicitly refuses it alongside
  the existing February-30 gap. The signed-nanosecond range is unchanged:
  `2262-04-11T24:00Z` overflows and is an explicit refusal, not a parity success.
  The original midnight must also fit the strict parser before rollover; no
  expanded near-boundary acceptance or general Date.parse grammar is claimed.
- Next-run/current-second checks and fake-timer cases verify not-before, exact
  millisecond targets, one-shot exhaustion/non-repetition and blocked observations.
  Production clock/timer implementations are untouched. All other remaining-gap
  rows above, including prompt differences and clock-jump behavior, remain open.

### Results and exact commands

Private retained evidence: `/tmp/ns-parity-cli-2e1b04b-timestamp` (`OUT` below).
Pinned Bun **1.4.2**, Croner **11.0.1** (asserted by the fixture), Blood **0.0.23**.
The local locked Nix shell and offline frozen Bun install supplied tools/dependencies;
no lifecycle scripts or network dependency resolution were used. Native probe PATH
is `/absent` with absent legacy CLI; configured argv is never executed.
Both artifacts are stripped host Linux x86-64 PIEs with the Nix glibc interpreter
shown in `artifacts.log`, not portable supported-release/installed-runtime evidence.
CLI SHA-256: `b3fd6ae4da662c3c463f4330e03194851cb4595ea25e936021b4252c375ad5e4`;
probe: `da94e51243ead60053e1f8ab1a756147f75fbbe51dbbb7288e38caefc15e4895`.

| Gate | Result / retained log |
| --- | --- |
| Focused Blood cron tests | **11 passed**, no failures/skips/refusals; `cron-tests.log` |
| Scoped Blood CLI tests | **41 passed**, no failures/skips/refusals (28 cached); `cli-tests.log` |
| CLI namespace check/lint | Passed, **0 lint findings**; `check-cli.log`, `lint-cli.log` |
| CLI and differential probe builds | Passed; `build-cli.log`, `build-probe.log` |
| Job differential | **394 cases: 383 equality, 10 explicit refusals, 1 explicit range difference**; `differential.log`. All original 356 cases remain; 38 added, not 394 parity successes. |
| Strict TS fixture typecheck | Passed; `tscheck.log` (empty) |
| Baseline affected job tests | **18 passed**, 0 failed; `baseline-jobs.log` |
| Exploratory oracle | Date.parse/Croner in UTC/New York/Apia; `oracle.ts`, `oracle.log` |
| Codehygiene | Touched TS lines clean after wrapping the new Apia case; unchanged warnings retained in `codehygiene.json`. Blood unsupported; preview 0.5.0 advertises 0.8.0, no update. |

One overly broad `blood test` selected the workspace's desktop package too. Its exact
summary was `picked=284 executed=249 passed=260 failed=0 skipped=0 refused=24 cached=11`.
The 24 desktop refusals report the external `ui/linux/wayland_stubs.c` Clang resource
header resolving outside the package root. `test.log` preserves this unsuccessful
broad attempt; **no full-suite pass is claimed**, no workaround or desktop change was
attempted. The following loop stopped at that failure, so its bare `check`/`lint`
iterations did not run. Scoped CLI gates subsequently passed as recorded above.
A preliminary oracle launch lacked Nix on PATH; exporting the documented PATH fixed
command lookup, without installing/substituting tools.

Run from the checkout root (choose a fresh private `OUT` on rerun):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-parity-cli-2e1b04b-timestamp
mkdir -m 700 "$OUT"
git rev-parse HEAD origin/blood-rewrite
nix develop path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
nix develop path:./blood-client --command blood guide
for zone in UTC America/New_York Pacific/Apia; do
  TZ=$zone nix develop path:./blood-client --command "$BUN" "$OUT/oracle.ts"
done
(cd blood-client && nix develop path:. --command blood test cli/jobs_cron_tests.blood)
(cd blood-client && nix develop path:. --command blood build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
(cd blood-client && nix develop path:. --command "$BUN" interop/job-configuration.ts "$OUT/job-probe")
# Unsuccessful broad attempt; exits on desktop package-root refusal, not acceptance evidence:
(cd blood-client; for gate in test check lint; do nix develop path:. --command blood "$gate" > "$OUT/$gate.log" 2>&1 || exit 1; done)
(cd blood-client && nix develop path:. --command blood test cli/args_tests.blood cli/client_tests.blood cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood)
(cd blood-client && nix develop path:. --command blood check nanosync_cli)
(cd blood-client && nix develop path:. --command blood lint nanosync_cli)
(cd blood-client && nix develop path:. --command blood build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts)
nix develop path:./blood-client --command "$BUN" test packages/cli/tests/jobs.test.ts packages/server-core/tests/jobs.test.ts
nix develop path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/job-configuration.ts --json
git diff --check
git diff --quiet 2e1b04b -- packages blood-client/flake.nix blood-client/flake.lock blood-client/package.lock
```

### Cleanup / retained artifacts

No installed prefix, application state, listener, daemon, service or configured job
was started in this slice. Oracle/probe children exited and were reaped; the baseline
job tests used their existing disposable fixtures. The offline install created only
these dependency directories in this initially dependency-free checkout; they were
removed after verification (do not reuse on a checkout with preexisting installs):

```sh
rm -rf -- node_modules apps/android/engine/node_modules \
  apps/desktop/node_modules apps/site/node_modules packages/admin-ui/node_modules \
  packages/cli/node_modules packages/client-local/node_modules \
  packages/linux-client/node_modules packages/protocol/node_modules \
  packages/server-core/node_modules packages/server-metadata/node_modules \
  packages/server-object-storage/node_modules packages/sync-core/node_modules \
  packages/ui-theme/node_modules
find . -name node_modules -prune -print
git diff --check
git diff --cached --exit-code
```

Only inactive build/probe binaries, oracle source and logs remain under `OUT` for
parent review; no repository test source or lockfile was generated by the install.
After collecting evidence: `rm -rf -- /tmp/ns-parity-cli-2e1b04b-timestamp`.
The command/PTY matrix, installed-prefix, live server/process fixtures, non-Linux
runtime and full workspace acceptance were **not** rerun successfully by this slice.
No CLI checklist gate is checked by this evidence.

## Third slice: public non-secret prompts after `3689ab7`

Starting HEAD and observed `origin/blood-rewrite` were both
`3689ab7e16de2aa52460fccfa46382469fad193b`. Oracle CLI/packages remain byte-identical
to `fe20891`, using pinned Bun **1.4.2**, Blood **0.0.23**, and the locked local Nix
dev shell. No native C, TTY security, hidden/credential implementation, networking,
auth, daemon/server/mobile, defaults or dependency pins changed. No other agents,
staging, commits, pushes or goal changes. Reported to `mac-mini/t41`; parent verifies
and integrates. This section supersedes only the earlier interruption-message and
ordinary public-helper confirmation gaps, not the remaining CLI checklist.

### Small contract fixes and caller review

- Real terminal Ctrl-C originally returned **130 in both**, but the exact messages
  were Bun `User force closed the prompt with SIGINT` versus native
  `User force closed the prompt`. The strengthened fixture fails on the old native
  output (`red.log`). Native now adds ` with SIGINT` **only** when the existing
  `Native.interrupted()` API equals `std.os.SIGINT`. No native signal-handler or
  terminal-mode change was necessary. Native EOF and SIGTERM still return 130 with
  the generic message; four exact guards prove neither is mislabeled SIGINT.
- Public `acknowledge` now accepts the oracle's `y`/`ye`/`yes`, rejects with false
  for `n`/`no`/empty, and reprompts other input with
  `You must answer with "Yes" or "No"`. Case folding/trimming and the **false default
  are unchanged**. Before the fix, `ye` and `maybe` returned false immediately;
  `confirm-red.log` and `explore-final.log` preserve that evidence. The native prompt
  remains a plain new line rather than Inquirer's editable retained answer.
- Inspected all `prompt`, `need`, `choose`, `acknowledge`, and `can_prompt` callers.
  Confirmation callers in `client.blood`, `server.blood`, and `jobs.blood` already
  allow Stdio/I/O failures, so the retry diagnostic requires no caller changes.
  No flag, default value, result envelope or dispatch route changed.
- Added test-only `cli/prompts_fixture.blood` and `interop/cli-prompts.ts`, invoking
  only public non-secret helpers. The native probe is a separate build entry,
  never installed or dispatched by `nanosync`. The TS probe imports the unchanged
  oracle helpers/output context; it does not replace the oracle implementation.

### Exact tested possibilities

`interop/cli-offline.py` keeps its original two arguments and optionally accepts the
native prompt probe as a third. PTY answers wait for output markers, never sleeps;
60-second limits are hang guards, not timing assertions. Every subprocess and private
HOME/XDG/client/CWD/prefix is owned, killed/reaped if needed, and removed on exit.

| Gate | Result / log under `/tmp/ns-parity-cli-3689ab7-prompts.C5AuUD` |
| --- | --- |
| Existing installed-prefix offline comparisons | **28 exact exit/stdout/stderr comparisons**, **2 help checks**; `offline-final.log` |
| Existing real Ctrl-C and suppression cases | **12 cancellations**, **36 suppressed prompts** across Bun/Blood and human/JSON; `offline-final.log` |
| Public helper noninteractive errors | **10 exact oracle comparisons**: text, default text, confirmation, populated choice, empty choice, human/JSON; `offline-final.log` |
| Public helper PTYs | **64 checks**: 60 across both implementations plus **4 native-only** EOF/SIGTERM guards; `offline-final.log` |
| Existing scoped CLI unit tests | **41 passed**, no failures/skips/refusals; `cli-tests-final.log` |
| Applicable oracle output unit tests | **9 passed**, 90 assertions; `output-tests.log` |
| CLI + probe build / check / lint | Passed; **0 lint findings**; `build-nanosync.log`, `build-prompt-probe.log`, `check-final.log`, `lint-final.log` |
| Strict TS probe typecheck | Passed; `tscheck.log` |
| Oracle/pins/native unchanged, whitespace | `git diff --quiet` commands below; `git diff --check` passed |

The 64 helper PTYs consist of **48 ordinary checks** (12 cases × human/JSON ×
Bun/native), **4 invalid-answer/retry checks**, **4 alternate-UI selection checks**,
**4 empty-choice errors**, and **4 native-only interruption guards**. Ordinary cases:
text `hello world`, empty text, Enter accepting `fallback`, overriding that fallback,
confirmation Enter/`y`/`YES`/`ye`/` YeS `/`n`/`no`, and numeric choice `2` returning
`beta`. Invalid `maybe` must reprompt and then accept `y`; oracle Ctrl-U clears its
retained line, while native uses its existing fresh prompt. Arrow-down/Enter on Bun
and numbered `2` on native also return `beta`. These prove helper contracts, **not
successful end-to-end server/destructive workflows**.

Every successful helper check asserts exit **0**, exact `RESULT <JSON>\n` bytes on
stdout in JSON mode (absent from the prompt stream), or exact result-line suffix on
the human stdout PTY, with empty opposite stream. Empty interactive choice asserts
exact human error or JSON envelope, exit **2**. Ctrl-C asserts exact human error-line
suffix or exact serialized JSON error envelope, exit **130**, on the selected prompt
stream with the other stream empty. Full decorated prompt transcripts are deliberately
**not** compared byte-for-byte: styling differences remain open for user approval.

### Differences deliberately left open

- Plain numbered/canonical input versus Inquirer cursor movement, decorations,
  animations, retained editable invalid answers and inline validation layout.
  No acceptance of these presentation differences is implied.
- Enter-only populated selection selects the first item in Bun but reprompts native;
  reproduced with the isolated helper. **No selection default changed**, as requested.
- External SIGTERM at the isolated JSON text prompt terminates Bun by signal
  (Python returncode **−15**, shell convention 143), whereas native emits generic
  `INTERRUPTED` and returns **130**. Preserved, not papered over with a SIGINT suffix.
- Native Ctrl-D/EOF generic interruption is guarded, **not claimed equal to Bun**.
  An exploratory Bun Ctrl-D sequence hit the hang cap; it and an initial invalid-
  confirmation script that failed to clear Inquirer's retained input were unsuccessful
  probes, not product parity failures or passing evidence. `explore.log` and
  `explore-after.log` retain those attempts; their children were killed/reaped.
- Hidden/password/recovery flows, active-work cancellation, real server selections,
  destructive workflows, networking/auth/daemon/mobile, cross-platform runtime and
  the full command matrix/full workspace suite were not rerun by this slice.

### Reproduction, artifact and cleanup

Run from the checkout root; choose a fresh private `OUT` on rerun. The offline frozen
install used only cached packages, no lifecycle scripts or dependency resolution over
network. Runtime native PATH still contains only the copied CLI with an absent legacy
fallback. The probe also runs from the disposable outside-checkout CWD.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-parity-cli-3689ab7-prompts.C5AuUD
# This run created OUT with mktemp -d; use a new directory on reproduction.
nix develop path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop path:. --command blood build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop path:. --command blood build nanosync_prompt_fixture.main -o "$OUT/prompt-probe")
nix develop path:./blood-client --command python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" "$OUT/prompt-probe"
(cd blood-client && nix develop path:. --command blood test cli/args_tests.blood cli/client_tests.blood cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood)
(cd blood-client && nix develop path:. --command blood check nanosync_cli cli/prompts_fixture.blood)
(cd blood-client && nix develop path:. --command blood lint nanosync_cli cli/prompts_fixture.blood)
nix develop path:./blood-client --command "$BUN" test packages/cli/tests/output.test.ts
(cd blood-client && nix develop path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/cli-prompts.ts)
nix develop path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py blood-client/interop/cli-prompts.ts --json
git diff --quiet fe20891 -- packages
git diff --quiet 3689ab7 -- blood-client/cli/native.c blood-client/cli/rpc.blood blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --check
```

Both artifacts are stripped host Linux x86-64 ELF PIEs with Nix glibc interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
CLI SHA-256: `b9d446ebf1753352e348ca2259ce77a6185160f6261af90b117003d3e88db61e`;
probe: `8cb7e9d755712b11c54e3e7cc93a15dcbfd60632cb87344037e9db78dd6c451a`.
This is a copied Nix-backed prefix, not a portable archive/installer release.

An initial lint invocation by the probe namespace failed lookup; targeting the probe
file worked, then specific diagnostic catch arms removed two fixture silent-catch
warnings. Final check/lint passed. Codehygiene ran twice; long test literals were
wrapped and the TS mode branch was flattened. It still flags the existing two Python
suppression-matrix nesting lines and two TS error-mapping ternaries that deliberately
mirror the oracle's mapping. Kept those small explicit branches; not a zero-warning
claim. Preview **0.5.0** advertises **0.8.0**; no tool update performed.

No preexisting node_modules existed. Removed only the frozen install's generated
workspace dependency directories after verification, as in the prior slice's cleanup;
`find . -name node_modules -prune -print` then returned nothing. The index remains
empty. No application state, listener, service, configured argv or application GUI was
started. Inactive build artifacts and logs remain privately under `OUT` for parent
review; after collecting them remove only that owned directory. No checklist gate is
checked by this evidence.

## Fourth slice: two-clock timer characterization after `ee725bc`

### Disposition for t41

Started clean in isolated `parity-cli`; HEAD and locally recorded
`origin/blood-rewrite` both `ee725bc5c176cd2eabf8b741be7b749c68dc96e1`.
**Characterization only; no runtime fix and no parity gate closed.** Added only
`interop/job-clock.ts` and job/CLI/checklist evidence. Existing Blood scheduling,
native clocks, native process/deadline controls, I/O concurrency, configuration
acceptance, auth, server/daemon/mobile, dependency pins and default routing are
unchanged. No other agents, staging, commits, pushes or goal changes.

### What was already tested, and what was missing

Read the checklist, job report, CLI evidence, baseline job documentation, actual
`packages/cli/src/jobs.ts` Croner registration, pinned Croner implementation,
Blood timer/runner/probe and job tests, and Blood/ponytail/codehygiene skills.
Inspected every `job_cron_timer`, `take_job_cron`, and `job_wait` caller: runner,
configuration probe and timing tests. The six existing timing tests cover fractional
waits, startup grace, one late callback/no replay, earliest poll/service selection,
range/errors, DST and cached-target suppression after one backward wall observation.
They do not independently advance monotonic time. The original differential's fake
timeouts are armed as `wall + delay` and dequeued against wall; its `nextRun()` query
is not the target captured by the outstanding timeout. Existing evidence did not
establish independent wall/monotonic jump decisions.

The new fixture imports the unchanged, version-asserted Croner **11.0.1**, on Bun
**1.4.2**. Only its isolated fake Date/setTimeout/clearTimeout observations establish
timing: timeout deadlines are `mono + delay`; wall and monotonic observations are
independent, monotonic never decreases. Date constructor arguments otherwise pass
through unchanged. Globals are restored and Croner stopped/its fake timeout cleared
for each case. Each service point invokes at most one already-due timeout, so a
blocked loop is not silently converted into a catch-up drain. Croner callbacks only
increment a counter. The Blood probe only parses/searches/decides, never dispatches.
Both receive the exact same wall observations, in UTC with no Croner timezone override.
The native child has only TZ, absent PATH and absent legacy CLI in its environment.
Blood's current decision function does not accept monotonic time; the existing probe
therefore needs no change. Its poll/service wait inputs remain the existing fixed
`0, 1000`; logged waits are not claimed equal to Croner's timeout durations.

### Exact counterexamples

All numbers below are integer milliseconds, wall times since the Unix epoch and
monotonic times since the fake timer origin. Rows mean service observations, not
host clock operations. Full vectors, cached Blood targets/waits, queried Croner
`nextRun` and actual outstanding timeout deadlines are in `clock.log`.

| Expression / initial wall | Observations `(mono, wall)` | Croner callbacks | Blood callbacks |
| --- | --- | --- | --- |
| Every second / 0 | `(0,5000)`, `(1000,6000)` | false, true | true, true |
| Every second / 0 (same first wall, elapsed timeout) | `(1000,5000)` | true | true |
| Every second / 10000 | `(1000,5000)`, `(2000,6000)` | false, true | false, false |
| Every second / 10000 | `(1000,11000)`, `(2000,5000)`, `(3000,6000)` | true, false, true | true, false, false |
| Every minute / 0 | `(0,120000)`, `(29999,149999)`, `(30000,150000)`, `(60000,180000)` | false, false, true, true | true, false, false, true |
| Every minute / 120000 | `(30000,60000)`, `(60000,90000)`, `(90000,120000)` | false, false, true | false, false, false |
| One-shot at 1123 / 0 | `(0,5000)`, `(1122,6122)`, `(1123,6123)`, duplicate last row | false, false, true, false | true, false, false, false |

The remaining five cases guard no-jump fractional/blocked behavior, a no-jump
30-second minute recheck, a backward fractional one-shot, a blocked forward jump,
and inclusive one-shot startup grace. Total **12 cases / 33 service observations:
six differing decision vectors and six equal decision vectors**. All oracle decision
vectors, actual monotonic timeout-deadline vectors, Blood decision vectors and Blood
callback timestamps have explicit assertions. Known differences must remain visible,
not be counted as parity successes or accepted product differences.

Forward jumps do not expire Croner's monotonic timeout. At a due timeout Croner
compares wall with its captured target. If wall is still earlier, it re-arms from
the newly observed wall, capped at 30 seconds. Recurring jobs can then fire before
the old cached target, including civil times earlier than a previously fired time.
A one-shot instead retains its original instant on an early timeout. On a forward
jump past one-shot startup grace, public `nextRun()` can be null while the pending
callback still fires at its monotonic expiry; null is not proof that no callback
remains. On a late due timeout, one callback fires and intervening occurrences are
skipped, as in the earlier blocked-loop tests.

### Why no one-decision fix; recommended next slice

The two initial-wall-zero/every-second cases have identical Blood timer state and
wall input 5000, but opposite Croner decisions at mono 0 versus 1000. No change to
the current wall-only `take_job_cron` predicate can represent that distinction.
Fixing only backward re-search would dispatch before Croner's timeout and would not
fix forward jumps. A correct implementation needs per-timer monotonic expiry and
re-arm state, consistent creation/service/wait/caller wiring, careful one-shot
exhaustion and the existing bounds/error behavior. This exceeds the requested one
small decision change, so no partial fix was attempted.

Recommended next slice: authorize that bounded **Blood-only per-timer timeout state
machine**, supplying the runner's existing monotonic timer observations; preserve
25 ms signal/reap service, manual polling, native clocks/process controls and all
other timing contracts. Expand the two-clock oracle to compare the new state,
including multiple timers, startup grace, blocked loops, fractional boundaries,
long rechecks, overflow/errors and DST. I/O concurrency remains a separate issue.
All timestamp-range/grammar/YAML/regexp, synchronous-I/O, cross-platform/release and
other checklist gaps remain open; this is not a cutover recommendation.

### Exact verification and reproduction

Private retained evidence: `/tmp/ns-parity-cli-ee725bc-clock.phzDS7` (`OUT`).
All commands used existing project Nix tooling and cached dependencies offline.
The optional 60-second probe subprocess cap is only a hang guard, not a timing test.
No real-time sleeps, host clock adjustments, configured argv, listener/service,
GUI, application/user state or network request was used.

| Gate | Result / log under OUT |
| --- | --- |
| Original six Blood timing tests | **6 passed**, 0 failed/skipped/refused; `timing-tests.log` |
| Scoped Blood job/config/cron/regexp/timer tests | **32 passed** (26 executed, six cached), 0 failed/skipped/refused; `job-tests.log` |
| Unchanged job probe build | Passed; `build-probe.log` |
| Two-clock characterization | **12 cases, six explicit decision differences**, all expected vectors asserted; `clock.log` |
| Original configuration differential | **394 cases: 383 equality, 10 explicit refusals, one range difference**; `differential.log` |
| CLI + job-probe check/lint | Passed, **0 lint findings**; `check.log`, `lint.log` |
| New TS fixture strict/noUncheckedIndexedAccess typecheck | Passed; `tscheck.log` (empty) |
| Codehygiene on new TS fixture | Final no squiggles; `codehygiene.json`. Initial layout warnings fixed by separating setup/assertion blocks. Preview 0.5.0 advertises 0.8.0; no update. |
| Protected scope / whitespace / index | Unchanged oracle/runtime/pins, `git diff --check`, empty index; `scope-cleanup.log` |

Probe SHA-256: `da94e51243ead60053e1f8ab1a756147f75fbbe51dbbb7288e38caefc15e4895`.
No CLI binary was rebuilt or installed: runtime source did not change.
From checkout root (choose a fresh private OUT on rerun):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-ee725bc-clock.XXXXXX)
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood test cli/jobs_timing_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
TZ=UTC nix develop --offline path:./blood-client --command "$BUN" blood-client/interop/job-clock.ts "$OUT/job-probe"
(cd blood-client && nix develop --offline path:. --command "$BUN" interop/job-configuration.ts "$OUT/job-probe")
(cd blood-client && nix develop --offline path:. --command blood test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood check nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command blood lint nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-clock.ts)
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/job-clock.ts --json
git diff --quiet ee725bc -- packages blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --check
git diff --cached --exit-code
```

The full workspace, CLI/PTY/installed-prefix matrix, live server/process/deadline
fixtures, affected baseline job tests that execute commands, and non-Linux runtime
were deliberately not rerun. Their historical passes are not new evidence here.

### Cleanup for t41

The single native probe child exited and was reaped; the original differential's
oracle/native probe children also exited and were reaped. Fake Croner timers were
cleared; no real job timer or application was launched. The frozen offline install
started with no node_modules and created only disposable workspace dependencies.
Removed exactly those generated directories after verification:

```sh
rm -rf -- node_modules apps/android/engine/node_modules \
  apps/desktop/node_modules apps/site/node_modules packages/admin-ui/node_modules \
  packages/cli/node_modules packages/client-local/node_modules \
  packages/linux-client/node_modules packages/protocol/node_modules \
  packages/server-core/node_modules packages/server-metadata/node_modules \
  packages/server-object-storage/node_modules packages/sync-core/node_modules \
  packages/ui-theme/node_modules
find . -name node_modules -prune -print
```

The final find returned no entries; protected-scope diff, whitespace and empty-index
checks passed. Only inactive probe/logs remain in the owned private OUT for t41's
review. After collecting them: `rm -rf -- /tmp/ns-parity-cli-ee725bc-clock.phzDS7`.
No preexisting user directory or unrelated temporary material was removed. No
checklist checkbox is checked, and no difference is silently accepted.

## Fifth slice: bounded monotonic timer parity after `d847537`

### t41 disposition and implementation

Started clean at pushed `d847537` in `parity-cli`. Changes are limited to Blood job
timing, runner call sites, the non-dispatched probe, timer tests, the two existing
differentials and this job/CLI evidence. No agents, stage/commit/push or goal changes.
No configured argv, application, server, listener or service was executed. Native
process/signal/clock C, approval/lease/argv safeguards, dependencies/pins and defaults
are unchanged. This is bounded timer parity, **not a production cutover**.

Read the job report, fourth slice, runner/timer/probe and all callers/tests, pinned
Croner 11.0.1 implementation and Blood/ponytail/codehygiene skills. Croner's `_schedule`
separates delay search from the captured `_checkTrigger` target: delay uses the current
wall observation; target uses `currentRun` when it is not in the future. The Blood
state now retains the captured wall target, monotonic timeout deadline and last
callback observation. The existing `std.time.Timer.elapsed_ns()` supplies monotonic
observations; native clocks did not change.

- Construction retains strict-future cron and inclusive millisecond-precision one-shot
  startup grace. Arm `mono + min(max(target - wall, 0), 30 seconds)`, checked for u64
  overflow. Empty/exhausted schedules remain unarmed.
- Service before the monotonic deadline neither dispatches nor searches, even after a
  forward wall jump. Expiry checks the captured wall target once. An early expiry
  re-arms against the new wall observation; recurring timers may move to an earlier
  civil occurrence after rollback. One-shots retain their original instant and are
  permanently exhausted after firing, even if the wall subsequently moves backward.
- Each call services **at most one** old timeout; no catch-up/draining loop. At most
  two existing bounded `next_job_cron` searches per expired recurring timer (one when
  their origins coincide), each retaining the 7100-month / 8192-offset budgets. At
  most 100 configured timers in the selected group; no search on ordinary idle checks.
  Lookup/clock/overflow/inconsistent-target errors fail explicitly; re-arm computes
  new state before replacing old state.
- Waits use the earliest monotonic deadline, existing manual/file poll boundary or
  25 ms signal/reap cap. Exact nanosecond waits remain supported; independent clocks
  cannot make a forward wall jump busy-spin on a cached wall target. Manual/file work
  still schedules the next poll as `elapsed_ms() + 1000` after completing that work.
  Job-process deadlines, cancellation and reap paths are untouched.

### Injected verification

`interop/job-clock.ts` now supplies independent monotonic observations to the same
Blood functions used by the runner. All **12 original cases / six former differing
vectors** require equal callbacks and actual monotonic timeout deadlines, plus exact
25 ms-capped waits and callback wall timestamps. The historical wall-only vectors
remain diagnostic history, not accepted differences. Twenty added cases cover last
callback/re-arm origins, repeated early one-shot checks, grace exhaustion/epoch zero,
finite-year/impossible-calendar exhaustion and a deterministic forward/backward grid
for second, minute and fractional one-shot schedules. **32 cases pass**. Original
12 oracle callback and timeout vectors remain explicitly frozen; additional vectors
come from an independently executed Croner oracle. `nextRun()` is still logged only:
it is a public query, not the captured callback target or proof of an armed timeout.

The original configuration differential now also checks actual fake-timeout deadlines
and waits. Its existing co-advancing, blocked-loop, startup, fractional and six-zone
DST/calendar rows still pass: **394 cases, 383 equality, 10 explicit refusals and one
signed-nanosecond range difference**. No prior gap became a parity success.

Blood timing tests increased from six to **11**: fractional/sub-millisecond boundaries,
no replay, startup grace, independent multi-timer service/waits, manual poll/service
cap, u64 boundary and checked re-arm overflow without partial mutation, negative
wall/inconsistent state/timezone errors, backward recurrence, one-shot non-revival,
30-second rechecks and injected DST fixed/interval behavior. Test clocks are supplied
values only. No real-time sleeps, host clock changes or runtime-speed assertions;
probe subprocess timeout remains only a hang safety guard.

### Exact commands and retained logs

Private OUT: `/tmp/ns-parity-cli-t41-timers.7VHN0T`. Existing cached project Nix tools
and disposable frozen offline workspace dependencies only. From checkout root:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-t41-timers.XXXXXX)
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood test cli/jobs_timing_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
TZ=UTC nix develop --offline path:./blood-client --command "$BUN" blood-client/interop/job-clock.ts "$OUT/job-probe"
(cd blood-client && nix develop --offline path:. --command "$BUN" interop/job-configuration.ts "$OUT/job-probe")
(cd blood-client && nix develop --offline path:. --command blood check nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command blood lint nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && nix develop --offline path:. --command blood build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-clock.ts interop/job-configuration.ts)
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/job-clock.ts blood-client/interop/job-configuration.ts --json
```

| Gate | Result / log under OUT |
| --- | --- |
| Timing tests | 11 passed, zero failed/skipped/refused; `timing-tests.log` |
| Scoped job/config/cron/regexp/timer tests | 37 passed, zero failed/skipped/refused; `tests.log` |
| Probe / CLI builds | Passed; `build-probe.log`, `build-cli.log` |
| Independent two-clock differential | 32 cases equal; `clock.log` |
| Original differential | 394 cases, existing explicit gaps only; `differential.log` |
| CLI + probe check/lint | Passed, zero lint findings; `check.log`, `lint.log` |
| Both touched TS fixtures | Strict/noUncheckedIndexedAccess passed; `tscheck.log` (empty) |
| Codehygiene | Executed twice, changed lines reviewed; `codehygiene.json`, `codehygiene.stderr`. Dense assertion split. Remaining clock warnings flag intentional boundary-value matrix and separate oracle/Blood assertions; configuration warnings are unchanged lines. No abstraction or unrelated reformatting. Blood unsupported; preview update not installed. |
| Scope, whitespace, empty index, dependency cleanup | `scope-cleanup.log` |

Probe SHA-256: `1b8bdb9f955fa99e572f38b4791cf253868de8252752d503989befd72bc85bab`.
CLI SHA-256: `ac588c613e7ef5effbe8ae02d15b27e3478f7d34e3b7cd123e5492db37fd8abf`.
Neither binary was installed; only the non-dispatched probe was run.

### Remaining limits and cleanup for parent verification

No unresolved decision/deadline difference remains in these matrices. This does not
claim exhaustive Croner behavior, real host-clock adjustment testing or concurrent
service during synchronous HTTP/snapshot/search/dispatch work. The oracle's Date
observations have integer millisecond precision; Blood's existing nanosecond wait
precision is preserved and tested separately, not claimed as a sub-millisecond JS
Date oracle. Wider timestamp range, grammar/refusal/resource limits, I/O concurrency,
all other server/daemon/mobile/release/default questions remain unchanged and open.
No unrelated change or inconsistent runtime state was needed.

All probe/oracle children exited and were reaped; fake Croner timers were stopped
and cleared. No real jobs ran. The offline install started without node_modules;
removed only its generated directories, matching the fourth-slice cleanup list:

```sh
rm -rf -- node_modules apps/android/engine/node_modules \
  apps/desktop/node_modules apps/site/node_modules packages/admin-ui/node_modules \
  packages/cli/node_modules packages/client-local/node_modules \
  packages/linux-client/node_modules packages/protocol/node_modules \
  packages/server-core/node_modules packages/server-metadata/node_modules \
  packages/server-object-storage/node_modules packages/sync-core/node_modules \
  packages/ui-theme/node_modules
find . -name node_modules -prune -print
git diff --quiet d847537 -- packages blood-client/cli/jobs.c blood-client/cli/jobs_pattern.c blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --check
git diff --cached --exit-code
```

Final find has no entries. No staging, commits, pushes, delegation, goals or checklist
changes. Parent must independently verify; inert logs and binaries remain in OUT.
After collection: `rm -rf -- /tmp/ns-parity-cli-t41-timers.7VHN0T`.
Full workspace, native process fixtures, live configured-job/server fixtures, baseline
job tests that execute argv and non-Linux testing were deliberately not run.

## Sixth slice: blocked-I/O characterization after `b0e9276`

### Scope and result

Started clean at `b0e92769884198939874e4cee1ae014a2421dcad` in `parity-cli`.
Only a standalone interop fixture and CLI/job/checklist evidence changed. No runtime,
native process/network/auth, dependency/pin, default, server/daemon/mobile, goal,
staging, commit, push or other-agent changes. No socket/listener or configured argv
was used; only the existing non-dispatched Blood probe was executed. Parent t41 must
independently review. **No parity checkbox is closed.**

Read `docs/jobs.md`, the CLI checklist/client/server/Linux evidence, job configuration
report, baseline `packages/cli/src/jobs.ts` and tests, Blood `jobs_run`, `jobs_timing`,
probe and timing tests, native process/deadline/signal code, and pinned Croner 11.0.1
scheduler implementation. Relevant skills: Blood, ponytail, codehygiene and Herdr
(for the requested parent report only; no delegation).

`interop/job-blocked-io.ts` exercises **real Croner** and **real Blood
`job_cron_timer` / `take_job_cron` / `job_wait` through the unchanged probe**.
Date and timeout registration use injected wall/monotonic milliseconds only. An
explicit promise barrier remains unresolved until observation 5500. In the available
service trace, registered timers are serviced while that promise is unresolved; in
the withheld trace, neither scheduler is serviced before completion. At most one
old timeout is serviced per observation. Duplicate observation 5500 checks no replay.
There are no sleeps, host-clock changes or elapsed-time success assertions. The probe
subprocess's 60-second timeout is a hang guard, not evidence of scheduling speed.

| Expression | Service available during pending I/O | Service withheld until 5500 |
| --- | --- | --- |
| Every second | callbacks at 1000, 2000, 3000, 4000, 5000, 6000 | callbacks at 5500, 6000 |
| One-shot at 2000 | callback at 2000 | one late callback at 5500 |
| One-shot at 6000 | callback at 6000 | callback at 6000 |

Both actual schedulers agree **under the same service observations**, six traces
across three cases. Giving Blood the available-service observations also agrees;
there is no residual timer-predicate counterexample here. Withholding service from
Croner reproduces Blood's documented delayed-service behavior. This isolates the
availability gap, not the duration of a real HTTP request or snapshot. A timer
callback is **not a process start**: these traces do not execute or simulate the
full admission checks. The fixture's I/O promise is synthetic, not `runJobs` I/O.

### Why full-runner injection is not faithful yet

Baseline `runJobs` only accepts injected **child deadline** setTimeout/clearTimeout;
it does not pass those to Croner. It closes over imported filesystem functions,
`jobRequest`/`api`, spawn, and polling delay; private `execute` is not exported.
Approval reads, startup snapshot and claim must succeed before schedules exist.
Replacing `globalThis` timers alone cannot safely isolate those operations.
An exploratory standalone Bun module-mock attempt for `node:fs/promises` (also tried
its unprefixed spelling) did **not** intercept the imported `lstat` with pinned Bun
1.4.2. It failed on `/absent/mock-only/nanosync-jobs.yaml` before claim or dispatch.
The initial attempt then waited on its unreached barrier until the shell tool's
120-second safety cap ended it; no child remains. Diagnostic: `heartbeat.log`.
The attempted fixture was replaced, not retained as a false full-runner test. This
is evidence that this attempted shim failed, not proof that every possible Bun
mocking approach is impossible. No copied/recompiled scheduler was substituted.

Blood `run_jobs` is a single stack with private `require_job_approval`, `start_job`,
`reap_jobs`, local children/snapshot/schedules/lease, and synchronous `job_request`
returning a completed response string. `file_snapshot` recursively uses real DirFd
operations; there is no begin/poll/completion handle for HTTP or snapshots and no
runner-level injected operation queue. Effects expose Native/Clock/Fs/Libc but do
not make this synchronous stack resumable. A blocking fake Native call still holds
the only service stack; returning fabricated bytes immediately removes the very
gap under study. A native signal/worker/network test would violate this slice's
scope. The timer-only probe is therefore the faithful reusable seam available here,
not a full runner seam. No runtime helper was added merely to claim otherwise.

### Source characterization and overlap boundary

- Baseline arms Croner after approval, startup snapshot and lease claim. The main
  loop awaits approval, heartbeat, poll, snapshot and a one-second delay. Croner can
  invoke its separate callback while those promises are pending. Each callback
  starts `void execute(...).catch(...stop...)`; its approval and heartbeat may also
  be pending independently. The callback does not return that admission promise to
  Croner. `protect` is not enabled. Multiple callbacks can enter admission while
  earlier admission is pending; this is source analysis, **not tested here**.
- Blood arms timers after the same startup phases, then services reap and cron at
  the top of its loop. `start_job`, loop heartbeat/poll and snapshot/search/file
  dispatch complete synchronously before control returns there. Even a later timer
  in the same schedule vector waits behind an earlier `start_job`. The 25 ms idle
  signal/reap cap does not bound these calls. Poll is rescheduled one second after
  its work completes; it must not become a one-second fixed-rate catch-up task.
- HTTP wait and filesystem wait can potentially overlap timer **service and
  unrelated computation**, without granting permission to start. Candidate results
  must be immutable and returned to one owner. Keep a single poll in flight and
  ordered snapshot publication; do not retry a lost poll (destructive dequeue,
  at-most-once manual delivery) or diff/publish partial snapshots. Startup snapshot
  and claim must still finish before arming schedules.
- Parsing/cron search/regexp work is synchronous on both implementations. Moving
  bounded pure calculations off-stack can overlap independent work, but is not a
  demonstrated async-baseline requirement. Results need their captured clock/config
  generation and deterministic owner commit; errors/budgets cannot become empty
  matches or relaxed retries. Do not re-arm from a stale completion timestamp.
- Admission remains an owner action: binding identity + exact approved YAML bytes,
  interruption, successful heartbeat for the current lease/group, binding/bytes
  again, interruption, then exact argv. Blood's second approval check is stronger
  than baseline's single pre-heartbeat read and must not be removed. A prefetched
  approval/heartbeat is not an admission permit. Failed lease/auth/approval or stop
  must invalidate pending completions; no automatic reclaim or post-stop spawn.
- Existing child processes and native deadline watchers already run independently
  of coordinator I/O. Do not confuse delayed Blood reap/logging with a failed native
  deadline: `jobs.c` uses monotonic watchers and joins before reaping/PID reuse.
  Leave process-group kill/reap/deadline ownership and signal handlers unchanged.
  Single-owner child mutation, stop/kill/reap, then release must remain ordered;
  do not release while a worker can still admit/start a child.
- Timer service must consume at most one already-pending callback and re-arm against
  the observed current clocks; never replay missed ticks on resumption. If actual
  callbacks are serviced during a wait, they are new observed callbacks, not a
  license to manufacture catch-up events later. Bounding pending admissions without
  coalescing/dropping these events needs an explicit policy and proof, not a casual
  worker queue. This slice proposes no such policy change.

### Minimal staged runtime plan — historical proposal

At the sixth-slice boundary none of these stages was authorized or implemented.
Only stage 1 is now authorized; see [the serial seam evidence below](#stage-1-serial-runner-test-seam-after-0b454cf).
Stages 2–3 remain separate, unimplemented gates.

1. **Test seam only, preserve serial execution.** Extract/inject the runner's
   begin/completion boundary for approval/binding, coordinator and snapshot reads,
   explicit clocks/waits, interruption and start/reap sinks. Keep the same normal
   entrypoint adapter and all checks. Prove serial old/new trace equality for
   startup, each failure boundary, group isolation and exact approval/argv bytes.
   No sockets or real processes are needed for this first proof. A test-only copied
   loop is not adequate: tests must call the actual runtime state transition.
2. **One bounded overlap slice, separately authorized.** Start with one in-flight
   main-loop I/O operation, keeping a single owner for timers/admission/children.
   First prove service stays available during a held heartbeat, held destructive
   poll and held snapshot independently. Merely moving work to another thread is
   insufficient: synchronous admission heartbeat can block that owner too. Define
   admission completion ownership/drain before permitting callbacks to progress
   through admission; do not enable multiple polls or fresh lease claims.
3. **Required explicit-barrier proof before closure.** At each held boundary,
   advance fake wall and monotonic clocks independently; service multiple timers,
   one-shots and manual/file work. Verify the exact callback/admission/start trace,
   no replay, no duplicate dequeue/diff, unchanged one-second post-work polling and
   25 ms idle cap. Change YAML/binding or revoke/take over the lease before completion;
   abort before/after every check and after accepted native start. Deliver successes,
   failures and out-of-order stale completions after stop: zero late starts, no
   reclaim/retry, all owned work drained/discarded and children stopped/reaped before
   release. Verify queued callbacks do not escape failed admission/cleanup. Retain
   native injected deadline/group/PID-reuse tests and supported-platform real-entry
   smoke in a later authorized scope; timer traces alone cannot close those gates.

### Exact commands, logs and cleanup

Existing project-local pinned tools only; frozen offline dependencies, no install
scripts or lock updates. Private OUT: `/tmp/ns-parity-cli-blocked.KA31vG`.
From checkout root:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-parity-cli-blocked.KA31vG
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
(cd blood-client && nix develop --offline path:. --command blood test cli/jobs_timing_tests.blood)
TZ=UTC "$BUN" blood-client/interop/job-blocked-io.ts "$OUT/job-probe"
TZ=UTC "$BUN" blood-client/interop/job-clock.ts "$OUT/job-probe"
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/job-blocked-io.ts
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/job-blocked-io.ts --json
```

| Check | Result / OUT log |
| --- | --- |
| Frozen offline deps / unchanged probe build | Passed; `install.log`, `build-probe.log` |
| New scheduler service characterization | Three cases / six traces passed; `blocked-io.log` |
| Existing Blood timer test command | 11 passed, all 11 cached (zero newly executed); `timing-tests.log` |
| Existing independent two-clock differential | 32 cases passed; `clock.log` |
| New fixture strict/noUncheckedIndexedAccess check | Passed; `tscheck.log` (empty) |
| Codehygiene | Ran twice; `codehygiene.json`, `codehygiene.stderr`. Long final summary split. Remaining warnings flag explicit boundary-value trace arrays and the separate release/await barrier operations; no abstraction added to hide them. Preview 0.5.0 advertises 0.8.0; no update. |

No Blood runtime edits, so full Blood check/lint/CLI build and the 394-case config
matrix were not rerun; the unchanged probe was built and exercised by the new
fixture and 32-case differential. The timing-test command returned 11 cached passes,
not newly executed Blood test bodies. No live baseline job tests, native process fixture, actual configured
argv, server, daemon, supported-release or non-Linux tests. No new concurrency,
latency, cancellation, ownership or admission guarantee is certified.

Only the generated node_modules directories (absent initially) were removed using
the fifth-slice cleanup list. Probe child exited/reaped; all fake timers stopped and
global descriptors restored. No application state was created. Logs and the inert
probe remain in OUT for parent collection; after review remove only that directory.
`scope-cleanup.log` records no remaining node_modules, empty index, whitespace check,
and unchanged runtime/packages/pins. Nothing staged/committed/pushed; no goals changed.

## Stage 1: serial runner test seam after `0b454cf`

### Scope and disposition for t41

Started clean at `0b454cf0235d7b9390e5965ace20fc14f68ba492`, also the local
`origin/blood-rewrite`, in isolated `parity-cli`. Implemented **stage 1 only** of the
sixth-slice plan. Changes are limited to `cli/jobs_run.blood`, the new sibling
`cli/jobs_run_tests.blood`, this evidence and the CLI checklist link. Parent t41 must
independently review. **No parity checkbox is closed.**

Read the CLI instructions, Blood/ponytail skills, relevant Blood effects/testing/FFI
and standard-library documentation, existing service/layer tests and fake clocks,
job configuration/admission/timing code, `docs/jobs.md`, and the sixth-slice plan.
Codehygiene does not support `.blood`; Blood lint was used without suppressions.

### Small synchronous seam, not overlap

`run_jobs` keeps its signature and required services and unconditionally provides
private `JobRunnerIo.Live`, then calls private `run_jobs_serial`. That is the **only
production runner loop**, not a test copy. The seven-operation service delegates
approval/binding validation, completed coordinator requests, snapshots, interruption,
start, kill and reap to the exact existing functions. Clocks/waits use the existing
`std.sys.Clock` seam. Blood does not permit a layer to override an extern service,
so a small Blood service adapter is needed for the process sinks; no native code or
native service declaration changed.

All loop control flow, parsing/validation, startup snapshot/claim-before-arming,
lease extraction and defer placement, double approval/interruption admission,
C-string conversion and literal NUL-delimited argv assembly, child bookkeeping,
reap/timeout diagnostics, serial poll/snapshot/file dispatch, one-second post-work
poll scheduling and idle wait remain in their original bodies. The live adapter
adds no policy, catches, retries, queues or parallelism. No CLI flag, config key,
approval/lease/auth/default/security behavior or caller changed. A disposable
source comparison against `0b454cf` confirmed that the complete loop and
stop/reap/admission bodies are byte-identical after boundary-call-name
normalization; snapshot/approval helpers are unchanged verbatim. This is a source
preservation check plus golden trace tests, **not a separately executed old/new
runner differential**.

The injection points are synchronous call/return boundaries, not asynchronous
begin/completion handles. There is no suspension, background worker or held actual
I/O. A fake boundary can advance time before returning, but cannot service timers
while that same serial call is pending. This deliberately preserves the remaining
service-availability gap rather than claiming to fix it.

### Deterministic production-loop proof

Eight new tests exercise 20 scripted scenarios through `run_jobs_serial`, including
its real `start_job`, `reap_jobs`, timer helpers, pattern matching and defers.
`RunnerScript.Trace` is an ordered sink: every next boundary must match the expected
label and the script must be fully consumed. Its per-test state follows the
standard-library stateful layer pattern. Only test code owns that state.
`std.sys.Clock.Test` advances explicitly; its sleep operation only advances the fake
clock. There are no host sleeps or wall-clock performance assertions.

- Startup: malformed YAML and unknown group cause no I/O; approval, startup snapshot
  and claim failures stop at that boundary. Malformed claim lease data retains the
  existing behavior: release is not registered before lease extraction succeeds.
- Admission: assert exact approved YAML bytes (including comment/newline), all
  supplied binding identity fields, selected group and claim name order, lease
  fields, root, event/path, output mode and literal argv bytes including an empty
  trailing argument. An `other`-group cron and manual trigger never start. Reads and
  every start are fakes; the sentinel argv is never executed.
- Serial scheduling: advancing a heartbeat by 2000 ms and snapshot by another
  3500 ms gives manual admission, file admission, then reap and one late cron
  admission on the next loop iteration—not cron service inside either read.
  Cleanup kills all three accepted fake children, reaps all three, then releases.
- Polling/no replay: heartbeat/poll work ends at 1250 ms. One late cron callback is
  consumed there, a new callback at 2000 ms, and the next poll is exactly 2250 ms,
  not a fixed-rate catch-up poll. Explicit observations check every 25 ms idle
  wait; missed cron ticks do not replay. Failed native starts add no owned child.
- Failures: each main approval/heartbeat/poll/snapshot boundary and each manual
  pre-approval/heartbeat/post-approval boundary fails closed, with no later work,
  retry or reclaim. Both interruption checks suppress start without skipping the
  current iteration's subsequent snapshot. Reap failure stops/reaps accepted
  children before release. Non-machine output failure after accepted start still
  cleans that child. Release failure remains best effort and cannot replace the
  original error.

The fake adapter uses an inert non-endpoint and empty token/vault fields. Tests do
not provide HTTP, filesystem or Libc services to the runner. The existing CLI
Native provider is needed only for unchanged YAML/regex validation, not for process
sinks; all start/kill/reap/interruption calls route to the script. No real auth
input, HTTP request/listener, configured command, or newly built CLI was executed.

### Exact checks and remaining gates

Private OUT: `/tmp/ns-parity-cli-t41-serial.nILZMY`. Existing cached project Nix
tools only, offline, no dependencies installed or pins/locks updated. From root:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=/tmp/ns-parity-cli-t41-serial.nILZMY
nix develop --offline path:./blood-client --command python3 "$OUT/equivalence.py"
cd blood-client
BLOOD_NO_VERDICT_CACHE=1 nix develop --offline path:. --command blood --db "$OUT/store" test --engine native cli/jobs_tests.blood cli/jobs_pattern_tests.blood cli/jobs_cron_tests.blood cli/jobs_timing_tests.blood cli/jobs_run_tests.blood
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli/jobs_run.blood cli/jobs_run_tests.blood
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
cd ..
git diff --check
```

| Check | Result / OUT log |
| --- | --- |
| Baseline and pinned compiler | `baseline-tools.log`; Blood 0.0.23 |
| Body preservation comparison | Passed; `equivalence.py`, `equivalence.log` |
| All five CLI job test files, native engine, verdict cache disabled | **45 executed, 45 passed**, zero cached/skipped/refused; `job-tests-final.log` (37 existing + 8 new) |
| CLI check | Passed; `check-cli-final.log` |
| Touched Blood lint | Passed, no diagnostics; `lint-runner-final.log` |
| Real CLI entrypoint build, not execution | Passed; `build-cli-final.log` |
| Whitespace/index/scope cleanup | Passed; `scope-cleanup.log` |

Initial iterations are retained as `runner-tests-*.log`; final results above
supersede them. An initial lint advice to mark the value-only script cursor Copy
was fixed, not suppressed.

Remaining: independent parent review; exhaustive failure/clock/timeout/exit-status
permutations and actual live approval/network/filesystem boundary behavior; baseline
full-runner differential; stages 2–3's explicit held-I/O barriers, ownership/drain,
stale completions, cancellation/revocation and no-late-start proofs; native
process-group/deadline/PID-reuse tests and supported-platform real-entry smoke.
The existing timer tests were rerun, but the Bun/Croner interop matrices and native
process fixtures were not. No supported-release, non-Linux, server, daemon or mobile
runtime gate was exercised. This seam grants **no concurrency or latency guarantee**.

### Cleanup

The private Blood store and unexecuted CLI build were removed after verification;
only logs and the source-comparison script remain in OUT for parent collection.
No node_modules, checkout Blood store or application state was created. All test
subprocesses completed; no worker, listener or configured job was launched. No
other-agent contact, staging, commits, pushes or goal changes. After parent review:
`rm -rf -- /tmp/ns-parity-cli-t41-serial.nILZMY`.

## Local one-slot overlap proof after `44de79b`

### Disposition for t41

Started clean at `44de79b1a16db5df63bc4bf0b1dfea90a8d6628b`, also the locally
recorded `origin/blood-rewrite`, in `parity-cli`. **Test-only local state proof and
concrete blocking traces, not actual runner overlap/parity.** Changed only
`cli/jobs_run_tests.blood`, this report and the open checklist evidence link.
No runtime code, native clock/signal/deadline code, routing, credentials, network,
job process, dependency, other subsystem, agent launch, staging/commit/push or goal
change. Parent t41 reviews independently. Read CLI instructions, Blood effects/testing,
Blood/ponytail/codehygiene skills and the prior stage plan. Blood is unsupported by
codehygiene; Blood lint ran without suppressions.

### Small proof, deliberately not a parallel runner

Five additional tests reuse **the existing** `RunnerScript.Trace` and
`JobRunnerIo.Scripted`, `job_cron_timer`/`take_job_cron`/`job_wait`, `file_changes`,
`start_job`, `reap_jobs` and `stop_jobs`. There is no copied owner loop, thread,
channel, second harness or production adapter. The local `HeldRunnerSnapshot`
transition has one non-reusable operation ticket, one optional completed snapshot
and one pending callback bit. All state and child mutations are on the test's
single owner stack. The completion side can only supply fake file data; it cannot
approve, dequeue, start, reap or release.

**Barrier meaning:** creation means a modeled read is held; tests explicitly
service timers before allowing completion. Only at the completion barrier does
`JobRunnerIo.snapshot` supply its scripted result. No actual synchronous snapshot
call is suspended and no thread-safety, worker drain/join or asynchronous transport
behavior is claimed. Startup approval/snapshot/claim and a current lease are
preconditions of this small post-startup model, not newly implemented startup.

- While held, independent observations `(wall=5s, mono=0)` do not fire; at
  `(wall=6s, mono=1s)` one actual recurring timer callback is serviced and a fake
  existing child is reaped by the owner. No admission or start occurs. Repeated
  service at the same observation does not replay, and the next target is 7s.
  The actual wait helper still returns the 25ms service cap.
- Wrong-ticket delivery leaves the slot held and unpublished. Valid completion
  publishes one snapshot; duplicate delivery is rejected and the result is taken
  once. Actual diffing yields one `source.ts` create. There is **no overlapping
  destructive poll** in this proof: zero poll/dequeue/retry calls are allowed by its
  ordered script. Actual manual/file admission ordering and destructive-poll
  completion guarantees remain separate, unproven overlap gates.
- The pending callback cannot be taken while held, before snapshot consumption,
  after stop or twice. Once taken, the owner calls the **actual** `start_job`, not a
  cached permit: exact approved bytes/binding, interruption, current-group/lease
  heartbeat, approval again, interruption, literal argv and fake child bookkeeping
  all use the existing checked script. Snapshot completion itself is never admission.
- Stop immediately before or after completion invalidates both the callback and
  result. A late success still drains the single held operation but cannot publish
  or yield an admission. A scripted read failure is retained as `scripted snapshot`,
  not converted into an empty successful snapshot; the slot drains and releases
  once without retry. Release asserts stopped/drained/no pending result/callback,
  then calls actual `stop_jobs`: kill/reap of accepted fake children precedes release.
- Existing timing is unchanged. The local completion-relative poll arithmetic is
  asserted as 2000ms after work finishes at 1000ms, not 1000ms from its start; this
  is only a local assertion. The original actual-loop tests still independently
  check one-second post-work polling, 25ms waits and no missed-tick replay.

### Concrete limits and staged alternative

Two limitations prevent presenting this as a safe full-runner design:

1. **Synchronous admission blocks the sole owner.** Actual `start_job` enters at
   fake mono 0, performs approval/interruption, then its fake heartbeat advances
   time to 3500ms. The cron timeout stays armed at 1000ms throughout that call;
   only after return does owner service consume one late callback and re-arm at
   4000ms, without replay. Four traces cover heartbeat/lease rejection, post-read
   approval rejection, post-read interruption and successful fake start. The
   rejected/interrupted cases have zero starts; the accepted fake child is killed
   and reaped before release. This proves neither real lease takeover nor real
   binding mutation: those outcomes are injected failures at their actual seams.
2. **A bounded pending bit cannot preserve unlimited callbacks.** Hold the read
   across callback observations at 1000ms and 2000ms. The first occupies the bit;
   the second explicitly fails `Overlap model callback capacity exceeded`, stops,
   invalidates pending work and drains without publication. No coalescing, silent
   drop, replay or growing queue is hidden. **This failure is a fixture safety
   boundary, not an approved production policy or baseline-equivalent behavior.**
   Stopping timer service instead would recreate the service-availability gap.

Therefore merely moving snapshot/heartbeat to a worker is insufficient. A separately
authorized next stage needs begin/completion states for admission's pre-approval,
heartbeat and post-approval, owner-only commit with interruption/generation checks,
and explicit worker drain/discard before child stop/reap/release. With one total I/O
slot, a held main read delays admission I/O; no second heartbeat should sneak around
it. Retaining every callback under arbitrarily long holds requires an accepted
bounded overload/backpressure policy (or a different requirement), not an implicit
single-bit queue. Test those choices first, including held destructive poll and
heartbeat, one-shots/multiple timers, real order of manual/file dispatch, stop at
all phases and stale failure/success delivery. Do not wire this fixture or its
capacity-stop behavior into production. Native deadline/group/PID-reuse and real
supported-platform runner gates remain for their authorized later stage.

### Exact checks and cleanup

Private OUT: `/tmp/ns-parity-cli-t41-overlap.jWzi97`. Pinned Blood **0.0.23** and
existing cached project Nix shell, offline; no dependency install. From root:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=/tmp/ns-parity-cli-t41-overlap.jWzi97
cd blood-client
BLOOD_NO_VERDICT_CACHE=1 nix develop --offline path:. --command blood --db "$OUT/store" test --engine native cli/jobs_tests.blood cli/jobs_pattern_tests.blood cli/jobs_cron_tests.blood cli/jobs_timing_tests.blood cli/jobs_run_tests.blood
nix develop --offline path:. --command blood --db "$OUT/store" check cli
nix develop --offline path:. --command blood --db "$OUT/store" lint cli/jobs_run_tests.blood
nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
cd ..
git diff --check
git diff --cached --exit-code
git diff --quiet 44de79b -- blood-client/cli/jobs_run.blood blood-client/cli/jobs_timing.blood packages blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
```

| Check | Result / OUT log |
| --- | --- |
| Five CLI job test files, native, verdict cache disabled | **50 executed / 50 passed**, zero cached/failed/skipped/refused; `job-tests-final.log` |
| CLI check | Passed; `check-cli.log` |
| Touched tests lint | **0 findings**; `lint-tests.log` |
| Actual CLI build, never run | Passed; `build-cli.log` |
| Whitespace / empty index / protected scope | Passed; `scope-cleanup.log` |

Initial `overlap-tests-1.log` records that the script companion layer is file-private;
merged the prototype into the existing sibling test file instead of exporting or
duplicating the harness. `overlap-tests-2.log` records two explicit type-annotation
fixes. `overlap-tests-3.log` passes all 12 then-present runner tests; the final suite
above includes the additional read-failure test and stronger pending/reap assertions.
These preliminary failures are not acceptance passes.

Removed the owned private Blood store, unexecuted CLI artifact and temporary guide
output after verification. No checkout `.blood`, node_modules, application state,
listener or worker was created. Only compiler/test subprocesses ran and completed;
all process sinks were fakes, no configured argv executed. Only inactive logs and
guide text remain in OUT; after parent review remove that owned directory. No other
agent was launched or closed; the relevant report goes to `mac-mini/t41`.

The Bun/Croner matrices, full workspace, actual async runner, native process/deadline
fixtures, real approval/lease/network/filesystem behavior, installed runtime and
non-Linux targets were **not** rerun. The original serial runner remains the only
production route. No CLI checkbox is checked and no overlap/parity closure is claimed.

## Bounded live CLI regression at `df9be98`

### Results for t41 (parent verifies)

Started clean in isolated `/home/firesquid/worktrees/nanosync/parity-cli`.
HEAD and locally recorded `origin/blood-rewrite` both resolved to
`df9be98d6cfbc46b8d6f53f3769a230b9e5119f7`; no fetch or remote freshness claim.
Read the CLI checklist/baseline, server and Linux evidence, job documentation,
existing driver/helper/matrix, CLI instructions and Blood/ponytail skills.
Only this evidence and the checklist source link changed. No agents, goal changes,
staging, commit, push, production/test implementation edits, tool upgrades,
installers, user configuration or credentials were used. Dependencies were restored
from cache with the existing frozen lock and scripts disabled, then removed.

Private retained OUT: `/tmp/ns-parity-cli-df9be98-live.8H7Fpy`.
Linux x86-64, Blood **0.0.23** (`#304e45c1`, store vintage `#ce5d0f30`),
Bun **1.4.2**, existing pinned local Nix shell, offline throughout.

| Gate | Exact result / OUT log |
| --- | --- |
| Actual CLI build, private Blood store | Exit **0**, `nanosync_cli.main`; `build-cli.log` |
| Existing native helper strict build | Exit **0**, `-Wall -Wextra -Werror -O2`; `build-helper.log` |
| Unchanged real `interop/cli-server.ts` with helper | Exit **0**, all assertions passed; `cli-server.log`, `cli-server-exit.log` |
| Unchanged complete command matrix | Exit **0**, **2,551 exact cases**; `matrix.log`, `matrix-exit.log` |
| CLI check / lint | Both exit **0**, **0 lint findings**; `check-cli.log`, `lint-cli.log` |
| Scope / cleanup | No owned children or new fixture scratch remained; `before-runtime.log`, `after-runtime.log`, `cleanup.log` |

### What actually ran

The pre-existing driver has no job-only switch. It was practical to run it unchanged
with its entire disposable local prerequisite fixture; no new isolation/admission/
process/security behavior was added. The server is **only a job fixture**, not server
parity work or certification. Its bundled setup/assertions (including receipt replay,
owner decisions, guarded deletion, proxy metadata, schema upgrade and the local
Unix-socket launcher helper) completed incidentally. No GUI was launched.

The fixture copies the CLI outside the checkout, sets runtime PATH to that private
bin only, uses an absent legacy executable and creates private server/client/vault/
password/recovery/approval state under its own `/tmp/ns-cli-server-*` directory.
An outer `env -i` also removes inherited secrets/configuration variables and supplies
only disposable HOME/XDG paths, absent PATH, TERM and UTC. Fixture credentials are
synthetic, never user credentials. All TCP listeners/requests are IPv4 `127.0.0.1`;
server run defaults were inspected before execution. The existing `--host 0.0.0.0`
negative case fails before binding without exposure acknowledgement. Example external
origins/proxy IPs are validation/header data, not remote connection destinations.
The launcher test uses a disposable Unix socket, not a public network listener.

Live job assertions passed:

- Missing approval/confirmation and missing group are refused. Exact local approved
  YAML bytes are persisted; only the selected `dev` group is dispatched.
- Existing manual trigger via server/vault selector produces exactly
  **`check:manual:`** in `result`; `wrong` does not exist. Runner SIGTERM returns
  **0** with successful JSON `{stopped:true}`.
- Existing `* * * * * *` cron produces exactly **`clock:cron:`** in `cron-result`,
  with the other group's `wrong` still absent; SIGTERM again returns **0** and
  `{stopped:true}`. Readiness is diagnostic-output synchronized, not a latency test.
- Appending a newline to approved YAML refuses another run. For the approved
  `--hold-group` helper, configuration change after `fixture-ready` makes the
  runner exit **2**, empty stdout, final JSON **`OPERATION_FAILED`** and
  `Job configuration changed`. Reading diagnostics to EOF also checks closure of
  the holding grandchild's inherited pipe.

Only reviewed existing helper argv were eligible: `result`, `cron-result`,
`--hold-group`, and the bundled launcher's `--client-dir <disposable-client>`.
The `wrong` command is configured only as the existing non-execution guard.
No synced script, shell command, production job or additional process test was used.

The matrix checks all 39 recorded help paths, flags, inherited/scoped options,
missing operands, equals/duplicates, nested/group help, unknown commands/flags and
error stream/exit bytes against the unchanged Bun oracle and checked-in help.
**2,551 cases is the driver's total**, including native help assertions; it is not
2,551 successful business workflows or 2,551 paired process comparisons.
Help returns **0**; exercised noninteractive input/operation errors return **2**;
fixture successful operations return **0**, success JSON on stdout/errors on stderr.
No new certification of exits 3/4/5/130 or interactive/PTY behavior is claimed.

### Exact reproduction commands

From the checkout root, choose a fresh private OUT. Commands below reproduce the
successful run; redirects correspond to the logs above. No package/tool update ran.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-df9be98-live.XXXXXX)
mkdir -m 700 "$OUT/harness-home" "$OUT/xdg-config" "$OUT/xdg-cache" "$OUT/xdg-data" "$OUT/xdg-runtime"
git rev-parse HEAD origin/blood-rewrite
blood --version
"$BUN" --version
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/job-fixture")
nix develop --offline path:./blood-client --command env -i HOME="$OUT/harness-home" XDG_CONFIG_HOME="$OUT/xdg-config" XDG_CACHE_HOME="$OUT/xdg-cache" XDG_DATA_HOME="$OUT/xdg-data" XDG_RUNTIME_DIR="$OUT/xdg-runtime" PATH=/absent TERM=dumb TZ=UTC "$BUN" blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture"
nix develop --offline path:./blood-client --command env -i HOME="$OUT/harness-home" XDG_CONFIG_HOME="$OUT/xdg-config" XDG_CACHE_HOME="$OUT/xdg-cache" XDG_DATA_HOME="$OUT/xdg-data" XDG_RUNTIME_DIR="$OUT/xdg-runtime" PATH=/absent TERM=dumb TZ=UTC "$BUN" blood-client/interop/cli-matrix.ts "$OUT/nanosync"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint cli)
file "$OUT/nanosync" "$OUT/job-fixture"
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/job-fixture"
git diff --quiet fe20891 -- packages/cli/src/main.ts packages/cli/src/jobs.ts
git diff --quiet df9be98 -- packages blood-client/cli blood-client/interop blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --check
git diff --cached --exit-code
```

CLI SHA-256: `8dd26e64ae34b6df228b58da076e2fb322a51bb4f4b613e5e104f54ee12cd8cd`.
Helper SHA-256: `86993e90d105931472c38fc2d8539eb5681f4f495a7a707b431224c0cfe92aaf`.
`refs.log` records source/pin/driver hashes. `artifacts.log` records the host ELF PIEs
and Nix dynamic dependencies, including interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
These are Nix-backed preview artifacts, not portable releases or Nix GC roots.

### Cleanup and explicit boundaries

Both existing drivers completed normally and their `finally` blocks removed copied
prefixes, fixture credentials, state and sockets and killed/reaped owned children.
Before/after scratch listings match: only the **preexisting**, unrelated
`/tmp/ns-cli-matrix-MNYpzP` remains, untouched. Process inspection found no surviving
fixture job, launcher, CLI runner, server or Bun driver. Existing unrelated host
services were not stopped or used. Removed the private Blood store and empty
harness HOME/XDG directories. No checkout `.blood` was created.

The checkout initially had no node_modules. Removed only this frozen install's
14 generated dependency directories, exactly:

```sh
rm -rf -- node_modules apps/android/engine/node_modules apps/desktop/node_modules apps/site/node_modules packages/admin-ui/node_modules packages/cli/node_modules packages/client-local/node_modules packages/linux-client/node_modules packages/protocol/node_modules packages/server-core/node_modules packages/server-metadata/node_modules packages/server-object-storage/node_modules packages/sync-core/node_modules packages/ui-theme/node_modules
rm -rf -- "$OUT/store" "$OUT/harness-home" "$OUT/xdg-config" "$OUT/xdg-cache" "$OUT/xdg-data" "$OUT/xdg-runtime"
find . -name node_modules -prune -print
```

Final find is empty; runtime/oracle/pins remain unchanged and the index is empty.
Only inactive CLI/helper binaries and logs remain in OUT for t41; after parent
review remove `/tmp/ns-parity-cli-df9be98-live.8H7Fpy`.

**Not rerun/claimed live:** fake-clock differentials, modeled held-I/O/one-slot
barriers, actual asynchronous/blocked-I/O overlap, real clock jumps, deadline
precision/native injected-deadline suite, file-trigger workflows, full workspace,
PTYs/hidden prompts, service activation, portable installers or other platforms.
In particular this ordinary serial live success does not close the previously
recorded synchronous admission/service-availability or bounded-backlog gaps.
No source changes required codehygiene; documentation-only changes were checked
with `git diff --check`. No CLI or server checkbox is checked. Parent verifies.

## Bounded live snapshot-worker CLI regression at `a0b0994`

### Disposition for t41

Clean isolated `parity-cli` started at
`a0b0994c4575ca5699e6916e7dac556e5e578689`, equal to the locally recorded
`origin/blood-rewrite`; no fast-forward was needed and no fetch ran. Read the
previous live evidence committed in `509378f` and the snapshot integration/test
evidence committed in `a0b0994`, CLI instructions, baseline/checklist, existing
fixture/helper and Blood/ponytail skills. **No runtime defect observed.** Parent
`mac-mini/t41` independently verifies/integrates. Only this evidence, the CLI
checklist source link and Linux handoff change; no runtime/test implementation,
agent launch, goal change, staging, commit, push, install or tool upgrade.

Private retained OUT: `/tmp/ns-parity-cli-a0b0994-live.DT9Fi5` (mode 0700).
Linux x86-64, Blood **0.0.23** (`304e45c1`, store `ce5d0f30`), Bun **1.4.2**,
unchanged pinned local Nix shell, offline cached dependencies with frozen lock
and scripts disabled. This is a Nix-backed preview, not a portable release.

| Fresh gate | Observed result / OUT evidence |
| --- | --- |
| Actual production CLI build, private store | Exit **0**, `nanosync_cli.main`; `build-cli.log` |
| Unchanged `interop/cli-server.ts`, existing native helper | Exit **0**, all assertions passed; sanitized `cli-server.log`, `cli-server-exit.log` |
| CLI check / lint | Exit **0** each, **0 lint findings**; `check-cli.log`, `lint-cli.log` |
| Unchanged fixture strict TypeScript check | Exit **0**, empty `tscheck.log` |
| Passive process/artifact/listener sampling + self-check | Passed; `observations.jsonl`, `observation-check.json` |
| Source/index/scratch/dependency cleanup | Passed; `cleanup.log`, `scope.log`; no owned runtime remains |

### Actual ordinary live behavior, not a held-I/O proof

The existing driver has no job-only switch, so its unchanged disposable local
prerequisites and bundled server/launcher assertions also ran. This does not
certify server/auth internals or add such work. Only the existing helper argv
`result`, `cron-result`, `--hold-group` and launcher `--client-dir` were exercised;
`wrong` remains the configured nonexecution guard. No new jobs or synced scripts.

- Manual server/vault-selected trigger produced exact **`check:manual:`** in
  `files/result`; selected `dev` only, `wrong` absent. SIGTERM returned **0** and
  successful JSON `{stopped:true}`.
- Existing every-second cron produced exact **`clock:cron:`** in
  `files/cron-result`; `wrong` absent. SIGTERM returned **0** and `{stopped:true}`.
  Both waits use existing diagnostic readiness, not elapsed-time assertions.
- Existing approval/confirmation/missing-group refusals and exact YAML approval
  persistence passed. Changed YAML refuses another run. After `fixture-ready`,
  changed approval bytes stopped the existing holding helper/group: runner exit
  **2**, empty stdout, final JSON **`OPERATION_FAILED`**, `Job configuration changed`.
  Diagnostic EOF verifies the grandchild's inherited pipe closed.

The executable uses `JobRunnerIo.Live`, `LiveJobSnapshotWorker` and
`LiveJobRunnerSnapshot` in production `run_jobs`; the cron flow completes the
initial post-poll snapshot before waiting for its callback. That snapshot spawns
and joins the actual read-only OS worker, with no injected factory or synchronous
fallback. Passive 5 ms sampling did **not** catch this short-lived worker thread
or the short manual/cron helper processes. Do not label the sampling as a native
thread trace, forced overlap, latency or timer-under-stall result. The fixture's
normal held process group is not a held filesystem call.

No configured file-event scenario exists in this driver (no `events`/`pattern`
job). **File triggers were not tested or added.** Existing deterministic
[fake-clock/barrier owner tests](cli-job-backlog-evidence.md#actual-production-transition-tests)
remain separate prior evidence: 78 CLI / 38 focused native passes were **not
rerun here**, nor were real stalls, faults, clock jumps, backlog saturation,
thread denial or join failures injected.

### Observed artifacts, isolation and teardown

CLI SHA-256: `a843639be8965dbdaabc92bac10f64be27f291ab0da39223d14e53152f4382db`.
Reused `/tmp/ns-timing-job-fixture` SHA-256:
`330aa70ab6069feddd3920612b47bf11f0d0ec795faf3168f78e9e675b112c49`.
Copied it into OUT and the fixture's private bin; the original remains untouched.
Reviewed its unchanged C source. A strict comparison build exited 0 and reproduced
the earlier live report's helper hash `86993e90…92aaf`, not the reused hash.
Initial whole-file `cmp` therefore failed **before runtime**: disassembly and
`.rodata` match except displayed filenames; `readelf -d` exposes the differing
checkout RUNPATH (`blood-rewrite` versus `parity-cli`) and string offsets. Both
load the same Nix libc, their only needed library. Comparison binary was not run.
See `helper-{disassembly,rodata}-diff.log`, `helper-dynamic.log` and
`helper-existing-ldd.log`. `artifacts.log` records both x86-64 ELF PIEs, Nix loader
and full CLI dependencies; `refs.log` records source/tool/pin hashes.

The observer is read-only scratch tooling (`observe.py`), not a runtime change.
It samples only driver descendants, executable/role/PPID/thread metadata, owned
socket inodes and the three harmless result paths; no environments, credential
files or raw argv are logged. It independently read both exact result artifacts.
Observed runner PIDs **1325656, 1325661, 1325668**, holding helper **1325669** and
its grandchild **1325671** are all absent after completion. Sampled listening
server PIDs **1325612, 1325677** bound only **127.0.0.1:44613** and
**127.0.0.1:34205** respectively. Sampling is not exhaustive: other short server
instances and the launcher are covered by the unchanged driver's assertions,
not claimed as separately sampled. All observed PIDs, including driver
**1325431**, were gone; `/tmp/ns-cli-server-JjGN1B` was removed by its `finally`.
Before/after fixture scratch lists are both empty. No unrelated process was killed.

All fixture TCP requests/listeners are IPv4 loopback; reviewed CLI default host is
`127.0.0.1`. The existing `0.0.0.0` negative case refuses before binding; external
origin strings are header/validation data, not remote destinations. Launcher uses
only the existing disposable Unix socket. Outer `env -i` and disposable HOME/XDG
remove inherited user configuration/secrets; runtime PATH is fixture-bin only,
legacy CLI absent. Password/recovery non-disclosure assertions passed. The
unchanged enrollment prerequisite printed four synthetic verification-code lines;
these were immediately redacted after collection from the retained log. No user
credentials/state were used or retained; no fixture state or credential file remains.

### Commands and remaining limits

From checkout root, the actual commands used the following pinned paths and OUT;
redirects went to the logs named above. `observe.py` launches the unchanged driver
under the exact clean environment below while passively recording descendants.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-parity-cli-a0b0994-live.DT9Fi5
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o "$OUT/helper-comparison")
cp /tmp/ns-timing-job-fixture "$OUT/job-fixture"
python3 "$OUT/observe.py"
# Driver command inside observer:
# nix develop --offline path:./blood-client --command env -i HOME="$OUT/harness-home" XDG_CONFIG_HOME="$OUT/xdg-config" XDG_CACHE_HOME="$OUT/xdg-cache" XDG_DATA_HOME="$OUT/xdg-data" XDG_RUNTIME_DIR="$OUT/xdg-runtime" PATH=/absent TERM=dumb TZ=UTC "$BUN" blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture"
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint cli)
nix develop --offline path:./blood-client --command "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun blood-client/interop/cli-server.ts
```

For a repeat choose a new private OUT and recreate its empty HOME/XDG directories;
copy the observer there (it derives OUT from its own path). Redact synthetic
verification lines during collection rather than retaining the driver's raw output.
Removed only this run's 14 generated node_modules directories (listed in
`generated-dependencies.log`), private Blood store, empty HOME/XDG and temporary
OUT pointer. No checkout `.blood` or installed prefix. Inactive binaries and
sanitized logs remain in OUT for parent review, after which that directory may
be removed. Existing `/tmp/ns-timing-job-fixture` was neither changed nor removed.

Observer self-check asserted fixture exit, exact artifact values, sampled loopback
addresses, scratch removal and observed-PID absence. Codehygiene ran only on the
scratch observer and reported nesting/layout findings; retained the already-run
observer unchanged rather than refactoring evidence tooling after collection.
No codehygiene-clean claim; installed 0.5.0 advertised 0.8.0, not updated.
Repository changes are Markdown only; `git diff --check` passed, index empty.

Not rerun: 2,551-case command matrix, PTYs/prompts, full workspace, installed/service
or release workflows, other targets, deadline injection or actual blocked-I/O
behavior. Coordinator/admission remain serial; a stuck filesystem may delay the
worker join/shutdown. No checkbox or broader parity/release closure is claimed.

## Bounded real server selection/deletion refusal at `955a49b` (t41)

Clean isolated `parity-cli` began at `955a49bdbf0c89b41dff3c49cfa020a7eacc78ae`,
matching the existing `origin/blood-rewrite` ref. `git merge --ff-only
origin/blood-rewrite` reported already up to date; no network fetch was performed.
Read the full checklist, Linux evidence, both server prompt callers, baseline
`prompts.ts`, and the existing `cli-offline.py` PTY and `cli-server.ts` live fixture.
Only the offline fixture and this Linux evidence changed. No production/default,
selection-default, terminal-mode, dependency/lock, oracle, checklist, goal, agent,
staging, commit or push change. Parent independently verifies.

### Actual safeguard and result

**Vault deletion has no Yes/No confirmation in either implementation.** Both
`packages/cli/src/main.ts` and `blood-client/cli/server.blood` require
`Type exact vault name: <name>` after selection and the permanent-deletion warning.
Enter and literal `No` therefore fail the exact-name safeguard, rather than
returning `CANCELLED` or exercising a default-No boolean prompt. No confirmation
was weakened to manufacture that requested UI; no real deletion was performed.

New opt-in `cli-offline.py ... --server-selection` uses the existing real
controlling-PTY harness and ordinary uninstrumented CLI executables, **not**
`cli-prompts.ts` or a public-helper simulation. Each executable initializes its
own owned disposable server through `server init`, then creates two real encrypted
synthetic vaults via `server vaults create --recovery-output`. It never starts
`server run`, HTTP, a daemon, a host service or any listener. Native invocation is
a copied-prefix ELF outside the checkout with only nanosync on PATH; Bun is used
separately by absolute path for the unchanged baseline CLI.

| Check | Result |
| --- | --- |
| Separate server state | One Bun-created and one native-created server, two distinguishable vaults each; all four vault UUIDs distinct |
| Explicit intended selection | `t41-beta-decline`, second after `t41-alpha-keep`; Bun Down-arrow + Enter (`ESC [ B LF`), native `2 LF`; selected name **and UUID** asserted in the exact warning |
| Real delete refusal PTYs | **8 passed**: 2 executables × human/JSON × Enter/literal `No` |
| Status and streams | Every refusal exits **2**; human error on terminal stdout with piped stderr empty; JSON error on terminal stderr with piped stdout empty |
| Error bytes | Human suffix exactly `Error [INVALID_INPUT]: vault name confirmation mismatch\r\n`; JSON suffix exactly `{"ok":false,"code":"INVALID_INPUT","message":"vault name confirmation mismatch","exitCode":2}\r\n` |
| Preservation after every refusal | Exact pre/post `vaults view` data equality (identities, names, sequence); same paths and SHA-256 content for **every** server file, including metadata SQLite, pepper, both encrypted manifests and both creation receipts; no file exclusion |
| Existing offline harness regression | **28** exact oracle comparisons, **2** installed help checks, **12** text-prompt cancellations, **36** suppressed-prompt checks passed |
| Hygiene / whitespace / oracle | `git diff --check` passed; all `packages/cli` byte-identical to `fe20891`; codehygiene ran, remaining two new snapshot-comprehension layout warnings plus two existing nesting warnings, not a clean claim |

Readiness uses PTY output markers before sending each input; no sleeps or latency
assertions. Existing 60-second waits are hang safety caps only. Human presentation
still differs (Inquirer/cursor versus numbered/plain labels); entire transcripts
are not claimed byte-identical. JSON envelope/error suffix and stream placement
are exact, and warnings include each implementation's own selected UUID/directory.
Passwords/recovery secrets are synthetic private mode-0600 files, never printed;
transcripts assert their absence. Evidence retains only synthetic names/UUIDs and
file paths, not credentials, credential hashes, wraps or receipt contents. HOME,
all XDG locations, CWD, client directory and installed prefix are disposable; child
environment is constructed from scratch and disables legacy fallback.

### Exact commands and ABI

From repository root, using existing cached pinned tools only. All Nix/dependency
operations were offline; the checkout initially had **no** node_modules directories.
The ordinary CLI build used a fresh private Blood store, no target/CPU overrides,
no test hooks or production edits:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Actual retained directory; choose a fresh mktemp directory for a repeat.
OUT=/tmp/ns-parity-cli-t41-selection.BHU9ma
# Created by: OUT=$(mktemp -d /tmp/ns-parity-cli-t41-selection.XXXXXX)
git merge --ff-only origin/blood-rewrite
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" --server-selection
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN"
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py --json
file "$OUT/nanosync"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync"
uname -sm
blood --version
"$BUN" --version
git diff --quiet fe20891 -- packages/cli
git diff --cached --exit-code
git diff --check
```

Linux x86-64, Blood **0.0.23** (`#304e45c1`, store vintage `#ce5d0f30`), Bun
**1.4.2**. ELF64 PIE, stripped, SYSV, GNU/Linux 3.10.0 annotation; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`ldd` resolves pinned Nix glibc, llhttp, OpenSSL, SQLite, curl, libunistring and
transitives (`abi.txt`). SHA-256:
`082519cbe60add591ebbf7abc4b807d40f93d061ec320ce2b4361efa84a04b09`.
This is a Nix-backed host preview, not portable-release or generic-CPU certification;
the extracted ELF is not a Nix GC root. Codehygiene installed 0.5.0 advertised 0.8.0;
no update was made.

### Cleanup and limits

Every PTY child is waited/reaped (kill/wait on exceptional exit); the enclosing
`TemporaryDirectory` removes both servers, credentials, recovery outputs, HOME/XDG,
client, CWD and copied prefix even when the mode exits via `sys.exit`. Post-run
`cleanup.log` independently confirms the final eight-case scratch path is absent.
No synthetic credentials/server state remain in retained OUT. Removed only this
run's 14 generated dependency directories (recorded in `generated-dependencies.log`),
private Blood store and temporary OUT pointer; preexisting unrelated artifacts
were untouched. Exact cleanup from this initially dependency-free checkout:

```sh
find . -name node_modules -prune -print > "$OUT/generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
rm -rf -- "$OUT/store"
rm -- /tmp/ns-parity-cli-selection-path
find . -name node_modules -prune -print  # empty
```

Retained inactive `nanosync`, `install.log`, `build.log`, final `selection.log`,
`offline-regression.log`, `hygiene.json`, `abi.txt`, dependency inventory and
`cleanup.log` under OUT for t41/parent inspection; remove OUT after review.
Not rerun: optional delete-prompt Ctrl-C/noninteractive refusal, full 2,551-case
matrix, helper-probe modes, broader live fixture (which performs real deletion),
release installer/services, other platforms or any other milestone. This proves
only real selected-vault **refusal and preservation**, not successful deletion,
boolean default-No deletion UI, or broader CLI/checklist closure.

## Bounded real hidden owner initialization at `b02c582` (t41)

### Scope and disposition

Started clean in isolated `parity-cli` at
`b02c58295fffb6c3c80f4e1b23ee7cd24f2dc67b`, equal to the locally recorded
`origin/blood-rewrite`. `git merge --ff-only origin/blood-rewrite` reported already
up to date; no fetch or remote-freshness claim. Read the Linux evidence, current
`interop/cli-offline.py`, both prompt helpers and real server-init callers, terminal
input implementation, human/JSON result formatting and the owner-row existence
contract. All `packages` remain byte-identical to `fe20891`.

**No product mismatch observed in this bounded proof.** Initially only this Markdown
file changed and the standalone proof lived privately in OUT. At t41's request it
is now preserved as opt-in `interop/cli-hidden-pty.py`, inferring the repository from
its script path and accepting explicit CLI/Bun argv, followed by a separate fresh
12-case rerun below. The existing PTY harness and tests remain unchanged. No prompt,
hidden-input implementation, auth implementation, runtime/default/pin, recovery or
enrollment change. No agents, goal changes, staging, commit or push. No server run,
daemon, listener, service, actual networking, personal state or real secret was used.
Parent t41 independently verifies; no checklist gate is closed.

### Real commands and exact outcomes

The proof, now `interop/cli-hidden-pty.py`, invokes ordinary, uninstrumented
`server --server-dir <owned-dir> init`, both human and `--json`, separately through
pinned Bun's unchanged CLI and a
copied-prefix native ELF outside the checkout. Native PATH contains only that ELF;
legacy CLI is absent. Each case has a fresh owned empty mode-0700 server directory.
HOME, all XDG locations, CWD and prefix are disposable and the child environment is
constructed from scratch without credential variables.

Each case generates two distinct synthetic random values **in memory**, never argv,
environment or input files. Answers go only to the controlling PTY. Before each
answer the proof observes both the corresponding `Owner password` / `Confirm owner
password` label and terminal `ECHO | ECHONL` disabled. There are no sleeps, inferred
readiness delays or latency assertions; 60-second bounds are hang guards only.
Full terminal attributes equal their original values after every exit. The proof
asserts both generated values absent from all captured streams; **raw transcripts
are never logged, including on assertion failure**. A deliberate disclosure-check
self-test verifies that its exception text contains no supplied bytes.

| Case | Fresh checks | Exact result / state |
| --- | --- | --- |
| Distinct password and confirmation | 4: Bun/native × human/JSON | Exit **2**, `INVALID_INPUT`, `password confirmation mismatch`; server directory still completely empty, no metadata/owner |
| Matching password and confirmation | 4 | Exit **0**, `initialized:true`, own `serverDirectory`; read-only boolean owner-row existence **true** |
| Ctrl-C at second hidden prompt, after first answer accepted | 4 | Real PTY byte `03`, exit **130**, `INTERRUPTED`, `User force closed the prompt with SIGINT`; server directory still completely empty, no owner |
| Existing unchanged offline fixture | Passed | **28** exact comparisons, **2** installed help checks, **12** text-prompt cancellations, **36** suppressed-prompt checks |

Human refusal suffix is exactly:
`Error [INVALID_INPUT]: password confirmation mismatch\r\n`.
JSON refusal suffix on the stderr PTY is exactly:
`{"ok":false,"code":"INVALID_INPUT","message":"password confirmation mismatch","exitCode":2}\r\n`.
Both piped streams are empty for refusals/interruption; human prompts/errors/results
use terminal stdout, JSON prompts/errors use terminal stderr. JSON success alone
uses piped stdout, exactly
`{"ok":true,"code":"OK","data":{"initialized":true,"serverDirectory":"<own-directory>"}}\n`;
no success envelope appears in the prompt stream. Human success suffix is exactly
`Server initialized.\r\nInitialized: true\r\nServer directory: <own-directory>\r\n`.
The same exact error/envelope assertions apply independently to both implementations;
full decorated prompt transcripts remain deliberately un-compared. Bun masks with
asterisks/Inquirer decorations; native suppresses echo with plain labels. This does
not accept those presentation differences as identical.

Owner state evidence is narrowly read-only: if metadata is absent, false; otherwise
Python SQLite opens its URI with `mode=ro`, sets `PRAGMA query_only=ON`, and executes
only `SELECT EXISTS(SELECT 1 FROM accounts WHERE singleton=1)`. Only the boolean is
retained. No credential columns, verifier/salt/hash/pepper values, database dump,
database copy or database-content hash is read or retained. No authentication,
password-verification or credential-decoding experiment was performed. Refusals
also assert the entire server directory remains empty, not merely a false result.

### Exact commands, artifacts and preliminary proof corrections

Retained private OUT: `/tmp/ns-parity-cli-t41-hidden.ST3IxM` (0700).
From checkout root; on reproduction use a fresh OUT. The durable proof needs only
its explicit CLI/Bun paths and this checkout's frozen offline dependencies; no
script or other source from `/tmp` is required. The original scratch run used
`python3 "$OUT/hidden-proof.py"`; the durable replacement command is shown below.
Original redirects were to `install.log`, `build.log`, `hidden-proof.log`,
`offline-regression.log`, `hygiene.json` / `hygiene.stderr`, and `abi.txt` respectively.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Actual OUT was created with mktemp -d /tmp/ns-parity-cli-t41-hidden.XXXXXX
OUT=/tmp/ns-parity-cli-t41-hidden.ST3IxM
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN"
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN"
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-hidden-pty.py --json
file "$OUT/nanosync"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync"
uname -sm
blood --version
"$BUN" --version
git diff --quiet fe20891 -- packages
git diff --quiet b02c582 -- packages blood-client/cli blood-client/interop blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --cached --exit-code
git diff --check
```

Linux x86-64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**.
Built ordinary `nanosync_cli.main` with a fresh private Blood store, no test hooks or
CPU/target overrides. SHA-256:
`082519cbe60add591ebbf7abc4b807d40f93d061ec320ce2b4361efa84a04b09`.
Stripped ELF64 x86-64 PIE, SYSV, GNU/Linux 3.10.0 annotation; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.txt` records full Nix glibc/llhttp/OpenSSL/SQLite/curl/libunistring/transitive
resolution. This is a Nix-backed host preview, not portable-release/generic-CPU
certification, and the copied ELF is not a Nix GC root.

Two preliminary proof attempts failed their **test expectations**, not the product:
`initial-format-expectation.log` expected JSON-like human success instead of the
existing human formatter; `initial-json-stream-expectation.log` incorrectly expected
empty piped stdout for JSON success. Read existing formatters and corrected only
those assertions. The final run passes all **12** checks. All attempts discard raw
streams/transcripts and clean their owned state even on failure; sanitized earlier
logs are retained, not counted as passing runs. Codehygiene ran on the scratch proof;
layout/nesting warnings remain in its explicit test matrix, not a clean claim. Kept
the already-executed disposable proof rather than adding abstractions for the
preview checker. Installed 0.5.0 advertises 0.8.0; no update performed.

### Cleanup and boundaries for t41

All proof children communicate/wait, or kill/wait in `finally`. TemporaryDirectory
removes every server (including successful credential state), HOME/XDG, CWD and
copied prefix on success or failure. `cleanup.log` independently confirms all three
attempts' scratch directories absent and no matching proof/runtime process remains.
No input secret file or raw transcript was created; retained proof/logs contain no
passwords, credential values or database contents. Existing offline fixture also
completed and removed its own scratch. No unrelated process or temporary directory
was touched.

The checkout initially had no node_modules. Removed only this run's 14 generated
dependency directories (inventory in `generated-dependencies.log`), private Blood
store and temporary OUT pointer:

```sh
find . -name node_modules -prune -print > "$OUT/generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
rm -rf -- "$OUT/store"
rm -- /tmp/ns-parity-cli-hidden-path
find . -name node_modules -prune -print  # empty
```

Only inactive ELF, original disposable proof and sanitized logs remain privately in
OUT for parent review; after collection remove only
`/tmp/ns-parity-cli-t41-hidden.ST3IxM`. The new durable opt-in proof is in the checkout;
existing tests/fixtures, implementation, dependencies/pins/defaults and index remain
unchanged. Not rerun: full 2,551-case matrix/workspace, helper probe, broader live
server workflows, other hidden input cases, partial-input flushing/EOF/SIGTERM,
authentication, recovery/enrollment, actual networking, services/installer or other
platforms. The bounded matching/refusal/Ctrl-C evidence is not wider CLI closure.

### Durable proof follow-up and distinct rerun

At t41's explicit request, preserved the already-passing proof as
`blood-client/interop/cli-hidden-pty.py`. Only source location/argument plumbing
changed: repository inferred via `Path(__file__).resolve().parents[2]`, CLI and Bun
resolved from two explicit argv paths, and the copied-prefix source uses that CLI
argument. Wrong argument count fails with a sanitized usage diagnostic. All 12
cases, assertions, PTY readiness, exception sanitization and cleanup are unchanged;
no extra helper refactor or expanded scope. No secret values are present in source.

A **separate fresh durable-file run passed all 12 cases**, exit **0**, in
`durable-hidden-pty.log`, using the exact durable invocation above and the same
unchanged ELF SHA-256 `082519cb…4a04b09`. No second CLI build or second offline
regression is claimed. Restored the frozen cached dependencies offline for this
rerun (`durable-install.log`), then removed only those generated directories again.
The durable proof's disclosure self-check, empty refusal directories, read-only
owner boolean, exact streams/envelopes, restored terminal attributes, scratch removal
and child reaping all passed again. Codehygiene was rerun on the durable file;
`durable-hygiene.json` retains the same explicit-matrix layout/nesting warnings,
not a clean claim; 0.5.0's 0.8.0 update notice remains informational, not installed.

Exact follow-up commands from checkout root (same OUT/BUN as above):

```sh
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN"
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-hidden-pty.py --json
find . -name node_modules -prune -print > "$OUT/durable-generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
find . -name node_modules -prune -print  # empty
# durable-cleanup.log independently checks the logged scratch path is absent.
git diff --check
git diff --cached --exit-code
```

No staged changes, commit, push, goal change or agent contact/launch. Final checkout
scope is the durable opt-in proof plus this evidence only; existing harness and
runtime remain untouched. Parent independently verifies before integration.

## Bounded date-only job configuration characterization at `208d6ec`

### Unsupported in the actual legacy string path — evidence only

Started clean at `208d6ec5b9332eca322c54176ba1fca26bdb36bb`. `git fetch origin`
then `git merge --ff-only origin/blood-rewrite` reported already up to date;
HEAD and that remote-tracking branch matched. Read the job configuration report,
prior Linux timestamp slice, `docs/jobs.md`, protected `jobs.ts`, Blood cron parser,
narrow cron tests and configuration oracle. Protected `packages/cli/src/jobs.ts`
is byte-identical to `fe20891` (SHA-256
`73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`).

**Exact full civil date-only strings are not supported by this baseline.**
`parseJobs` passes the quoted string unchanged to `new Cron(job.cron, {paused:true})`.
The unchanged run-registration call also passes that string to `new Cron`.
Pinned Croner **11.0.1** selects one-shots only for a Date object or a string whose
`indexOf(":") > 0`. `YYYY-MM-DD` has no colon, so it enters cron-pattern parsing
and fails with `CronPattern: invalid configuration format ('…'), exactly five,
six, or seven space separated parts are required.` No Date object substitution,
appended clock, timezone override or isolated Date.parse result was used as an
oracle for the supplied string.

Consequently there is **no occurrence UTC or next-after behavior to adopt**:
construction fails before occurrence search, regardless of whether the observation
is before, at or after a potential midnight. This is not a local-midnight versus
UTC-midnight ambiguity. Civil validity and signed-nanosecond representability are
not reached in the baseline date-only path. Adding `T00:00:00Z` in Blood would
create baseline-refused configuration acceptance, not close this parity gap.

Per the unsupported-case stop condition, **only this evidence file changes**.
No parser, tests or existing matrix changed, and no new acceptance/regression is
claimed. Focused rejection comparisons live only in retained disposable probes.
No bare year/year-month/nonpadded grammar, invalid-date normalization, generic
Date.parse, timestamp width, clocks, defaults or dependencies were added. All
previously documented differences remain open, not approved by this result.
No auth/crypto/network/server/daemon/mobile/host-state work, configured argv,
agents, staging, commits, pushes or goals were involved. t41 verifies independently.

### Exact bounded observations

`date-only.ts` tests **32 strings × eight zones × six checks = 1,536 rejection
assertions**. Each string is supplied through quoted JSON and single-quoted YAML
configuration, directly through the unchanged callback-registration constructor
(callback never runs), and through paused construction followed by `nextRuns(4, after)`
for three observations: `1677-09-22T00:00:00Z`, `2026-06-01T00:00:00Z`,
`2262-04-11T00:00:00Z`. All fail construction with the field-count error;
there are no returned occurrences or armed timers to compare.

Zones: UTC, America/New_York, America/Havana, America/Sao_Paulo, Europe/Berlin,
Australia/Lord_Howe, Asia/Kathmandu and Pacific/Apia, using process `TZ` and no
Croner timezone override. Dates include New York gap/fold days, Havana midnight
gap/fold days, Sao Paulo's midnight gap and Apia's skipped local day. Since all
are refused before timezone resolution, these are **rejection invariance checks**,
not certification of gap/fold/skipped-day resolution.

Exact strings (the final six are out-of-grammar controls):

```text
2026-06-01  2026-03-08  2026-11-01  2018-11-04  2011-12-30
2024-02-29  2000-02-29  1900-02-29  2100-02-29  2026-02-29
2026-02-30  2026-04-31  2026-00-01  2026-13-01  2026-01-00  2026-01-32
0000-01-01  0001-01-01  0099-12-31  1677-09-21  1677-09-22
1970-01-01  2262-04-11  2262-04-12  3000-01-01  9999-12-31
2026  2026-06  2026-6-1  20260601  " 2026-06-01 "  2026-06-01Z
```

`probe-date-only.ts` independently sends those 32 strings as quoted JSON config,
quoted YAML config and cron requests to the existing unchanged oracle/probe, in
all eight zones: **768 rejection comparisons agree**, with empty occurrence arrays.
The native child's PATH is `/absent`, legacy CLI absent; no configured command runs.
Requests are batched at 48, below existing input limits. All clocks/observations
are supplied values; no sleeps, elapsed-time assertions or host clock changes.
The subprocess 60-second limit is a hang guard only.

### Verification, reproduction and ABI

Retained private OUT: `/tmp/ns-parity-cli-date-only.uqpuy2`. Scratch sources
`date-only.ts` and `probe-date-only.ts` are retained there for exact independent
review/replay; they are not durable repository tests. The first imports this
checkout's unchanged baseline by absolute path. No dependency installation scripts
ran; the frozen install used cached packages offline.

| Gate | Result / log in OUT |
| --- | --- |
| Actual legacy configuration/registration rejection checks | 1,536 assertions passed; `oracle.log` |
| Focused existing-probe date-only differential | 768 refusal comparisons passed; `date-differential.log` |
| Existing full configuration matrix, unchanged | **421 cases passed: 402 equality, 18 explicit refusals, one range difference**; `differential.log`. Not 421 parity successes. |
| Scoped Blood job/config/cron/regexp/timer tests | **38 passed**, none failed/skipped/refused/cached; `tests.log` |
| CLI + job-probe check/lint | Passed; **0 lint findings**; `check.log`, `lint.log` |
| CLI + job-probe builds | Passed; `build-cli.log`, `build-probe.log` |
| Existing TS configuration fixture strict/noUncheckedIndexedAccess check | Passed; `tscheck.log` |
| Protected source, whitespace, index | Passed; `cleanup.log` |

Exact commands from checkout root (use a fresh OUT for new builds; preserve/copy the
two retained scratch sources first for a later replay):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# This run: mktemp -d /tmp/ns-parity-cli-date-only.XXXXXX
OUT=/tmp/ns-parity-cli-date-only.uqpuy2
git fetch origin
git merge --ff-only origin/blood-rewrite
git rev-parse HEAD origin/blood-rewrite
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
for zone in UTC America/New_York America/Havana America/Sao_Paulo Europe/Berlin Australia/Lord_Howe Asia/Kathmandu Pacific/Apia; do
  TZ=$zone "$BUN" "$OUT/date-only.ts"
done
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
"$BUN" "$OUT/probe-date-only.ts" "$OUT/job-probe"
(cd blood-client && nix develop --offline path:. --command "$BUN" interop/job-configuration.ts "$OUT/job-probe")
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood)
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" lint nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts)
uname -sm
blood --version
"$BUN" --version
file "$OUT/nanosync" "$OUT/job-probe"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/job-probe" blood-client/{flake.nix,flake.lock,package.lock}
git diff --quiet fe20891 -- packages/cli/src/jobs.ts
git diff --check
git diff --cached --exit-code
```

Linux x86-64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun
**1.4.2**, Croner **11.0.1** (asserted by existing oracle). Both binaries are stripped
ELF64 host x86-64 PIE, SYSV, GNU/Linux 3.10.0 annotation, interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.txt` retains Nix glibc/llhttp/OpenSSL/SQLite/curl/libunistring and transitive
resolution. No explicit target/CPU override; not portable-release, generic-CPU,
installer or installed-runtime certification. Binaries are not Nix GC roots.
SHA-256: CLI `082519cbe60add591ebbf7abc4b807d40f93d061ec320ce2b4361efa84a04b09`;
probe `767e4d9b0c7ded18420bcda7a56c0676760e1e93802dd76279b4ab21f47b3563`.

### Teardown and exact limits

All oracle/probe children exited and were awaited; paused Croner instances stop
in `finally`, and date-only registration fails before creating a timeout. No job,
service, listener, application state or installed prefix was created. The checkout
initially had no node_modules. After gates, recorded and removed only generated
dependency directories and the private Blood store; scratch sources, inactive
binaries and logs remain for t41:

```sh
find . -name node_modules -prune -print > "$OUT/generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
rm -rf -- "$OUT/store"
rm -- /tmp/ns-parity-cli-date-only-path
find . -name node_modules -prune -print  # empty
git diff --quiet 208d6ec -- packages blood-client/cli blood-client/interop blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --check
git diff --cached --exit-code
```

After review, remove only the owned OUT. No persistent Blood regression or interop
test edit was added because the requested grammar is unsupported in the protected
baseline. No full workspace/CLI command/PTY matrix, baseline tests that execute
jobs, process/deadline fixture, live server/daemon, non-Linux runtime, broader
Date.parse grammar or exhaustive calendar/timezone certification was rerun.
Codehygiene was not run: no repository code changed. No existing intentional gap
is approved, and no checklist or production-default gate is closed.

## Bounded standard string YAML group keys after 2572df6 (t41)

Clean `parity-cli` HEAD and existing `origin/blood-rewrite` both resolved to
`2572df644a9e9bc27452da6683b631e9bc68eba6`; `git merge --ff-only
origin/blood-rewrite` returned “Already up to date.” No remote fetch was performed
because this slice forbids real network access; remote freshness beyond the
provided/tracking revision is not claimed. All `packages` remain byte-identical
to `fe20891`. Read Blood/ponytail/codehygiene skills, CLI instructions, the YAML
gaps, parser/tag/core-schema source, `parse_jobs` callers, existing native/interop
and baseline job tests, protected `parseJobs` and `docs/jobs.md`.

### Capability and exact oracle boundary

The unchanged upstream YAML pin is `anomalyco/blood` at
`f3fc22cb0beab5bef698feaf274a7d472deb61af`. Cached `doc.blood`,
`doc/core_schema.blood` and `parse_cold.blood` Git blob IDs match that revision
(`parser-pin.txt`). `Doc.tag` returns resolved URI bytes; `parse_single_tag`
resolves verbatim tags, percent escapes and declared handles. `scalar_allows_core`
only permits the requested standard type: explicit `str` disables numeric,
boolean and null accessors. Native assertions confirm the URI and string value.
Thus the implementation needs only an exact byte equality allowlist followed by
the existing `yaml_string`, after the existing scalar/alias check. No raw-source
heuristic, YAML dependency edit or bypass is used.

Concrete outputs from unchanged Bun **1.4.2** `parseJobs`:

| Input group key | Accepted property |
| --- | --- |
| `!!str 01`, `!!str '01'`, `!!str "01"` | `01`, not numeric `1` |
| `!!str true`, `!!str null`, `!!str True`, `!!str NULL` | literal `true`, `null`, `True`, `NULL` respectively |
| `!!str "tr\u0075e"` | decoded `true` |
| `!!str 9007199254740993` | literal `9007199254740993`; no unsafe-number conversion |
| `!<tag:yaml.org,2002:str> 01` | `01` |
| `!!%73tr 01`, `!<tag:yaml.org,2002:%73tr> 01` | `01`; parser resolves the same exact URI |
| `%TAG !s! tag:yaml.org,2002:` then `!s!str 01` | `01`; also confirmed primary/secondary handle declarations resolving to the same URI |
| `!!str ''`, `!!str "bad/group"`, `!!str []`, `!!str {}` | rejected by both |

Mixed insertion `dev`, tagged `10`, tagged `2` then quoted replacement, tagged
`01` then quoted replacement, `other`, plain numeric `01` enumerates exactly
`["1","2","10","dev","01","other"]`. Only `01` contains the replacement job
`kept` with literal argv `["never-executed"]`. Anchored tagged `01` and its alias
collide; first insertion position remains. Tagged/plain `true` and `null` collide
after their respective decoding. Invalid shadowed values are not job-validated;
invalid effective argv/duplicate job names still fail.

Bun also accepts local `!str`, arbitrary URI/nonstring tags and `!!str [dev]` in
some configurations. Those are **not** allowed by this change. A declared `!!`
handle remapped to `tag:example.org,2002:` still fails Blood's exact URI check,
even when Bun accepts it as text. Tagged collections and other fields keep their
previous behavior, not a new blanket tag ban: retained before/after evidence
includes the existing Blood-only acceptance of `command: [!!int 1]`. Merge/value
types, numeric coercion, job validation, full-byte approval and parser options
are untouched. The 1,000 alias-expansion setting is a per-resolution chain budget,
not a global reference counter; native regression preserves successful 1,001
references to a benign tagged scalar key and rejection of an undefined alias.

### Results and exact commands

Private owned OUT: `/tmp/ns-parity-cli-t41-str-tag.0lNr5X` (0700).

| Gate | Result |
| --- | --- |
| Native regression before allowlist | Three new tests failed; eight old tests passed (`red.log`) |
| Focused native job/config/cron/pattern/timing suites | **41 passed**, zero failed/skipped/refused (`tests.log`) |
| Original 2572df6 matrix on pre-edit probe | **421** cases, existing gaps retained (`original-matrix.log`); scratch copy changes only import locations |
| Extended existing configuration matrix | **552** cases: **526 equality, 25 explicit refusals, one range difference** (`matrix.log`) |
| Independent retained before/after corpus | **236** cases: 117 standard-tag equality, 119 unchanged boundary outputs, including existing differences (`before.json`, `after.json`) |
| Scoped CLI/probe check/lint and builds | Passed; **0 lint findings** |
| Existing TS fixture strict/noUncheckedIndexedAccess check | Passed |
| Baseline config-only tests | **3 passed**, nine process/other tests filtered out; no job execution |
| Codehygiene | No findings on changed TS lines; existing lines 60, 281–286 flagged. Blood unsupported. System Python lacked NumPy; reran successfully using existing project Nix shell. Installed 0.5.0 advertises 0.8.0; no update |
| Scope | `git diff --check`, unstaged-only check, protected oracle/dependency comparisons passed |

Commands from checkout root (OUT retains `characterize.ts` and the import-relocated
`original-matrix.ts`; use a fresh OUT/store when replaying builds):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Created with mktemp -d /tmp/ns-parity-cli-t41-str-tag.XXXXXX
OUT=/tmp/ns-parity-cli-t41-str-tag.0lNr5X
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
# Before editing jobs_config (build baseline, characterize, then red native test):
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
"$BUN" "$OUT/characterize.ts"
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood --engine native)
# After allowlist:
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
"$BUN" "$OUT/characterize.ts" "$OUT/job-probe"
"$BUN" "$OUT/original-matrix.ts" "$OUT/probe-before"
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/job-probe")
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood --engine native)
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" lint nanosync_cli cli/jobs_fixture.blood)
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts)
"$BUN" test packages/cli/tests/jobs.test.ts -t 'validates YAML|job names are unique|validates optional per-job'
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/job-configuration.ts --json
uname -sm
blood --version
"$BUN" --version
file "$OUT/nanosync" "$OUT/job-probe"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/job-probe" blood-client/{flake.nix,flake.lock,package.lock}
git diff --quiet fe20891 -- packages
git diff --quiet 2572df6 -- blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --check
git diff --cached --exit-code
```

### ABI, teardown and limits

Linux x86-64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun
**1.4.2**, Croner **11.0.1** (oracle version assertions unchanged). Both binaries
are stripped host ELF64 x86-64 PIE/SYSV with GNU/Linux 3.10.0 annotation,
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.txt` retains full Nix glibc/llhttp/OpenSSL/SQLite/curl/libunistring and
transitive linkage. No target/CPU override, portability or installed-runtime claim.
CLI SHA-256 `8768429d759907dccbe9e7641566bd131b324a270486d934faf7d94939afc36e`;
probe `e17530ad4e94fdd706829e6bd6b5aa9bc954865e9313fce0b5037e98570bd728`.

All oracle/probe children exited and were awaited. Probe runtime has
`PATH=/absent` and absent legacy CLI; every configured argv is data only. No
configured job/process runner, server, listener, real network/credential, host
application state, agents, goals, staging, commit, push, production default or
other platform/surface was used/changed. Only fresh offline generated dependency
directories and the private Blood store are removed after verification:

```sh
find . -name node_modules -prune -print > "$OUT/generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
rm -rf -- "$OUT/store"
find . -name node_modules -prune -print  # empty
```

Inactive binaries, scratch characterization sources/JSON, logs and ABI remain in
OUT for independent t41/parent verification; after review remove only that owned
directory. No full workspace, process/deadline/live server/PTY gates, exhaustive
YAML conformance, other platforms or broader tag/type/merge semantics were tested.
Existing gaps are not approved; no production/checklist gate is closed.

## Ordinary-command external SIGTERM at prompts, `e93f7f3` (t41)

### Scope and proof

Started clean at `e93f7f31b9c892f421fb2e00a9a1c7ff66b414d5`, equal to the
locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite`
reported already up to date. No fetch or remote-freshness claim. All `packages`
remain byte-identical to `fe20891`. Read both prompt implementations, ordinary
server-init callers, CLI signal installation/teardown, terminal restoration and the
existing PTY harness. Only this evidence and the opt-in proof changed. No runtime,
terminal, signal, daemon/job semantics, defaults, dependencies or pins changed.
Parent t41 independently verifies; this is characterization, not parity closure.

Added explicit `--sigterm` mode to `interop/cli-hidden-pty.py`, reusing its isolated
prefix/HOME/XDG/CWD and controlling-terminal harness. Default initialization tests
are not selected in this mode (the unchanged footer's `checks:0` denotes those
skipped default cases; `sigtermChecks:8` is this proof). Ordinary commands are:

```text
<BUN> <checkout>/packages/cli/src/main.ts server devices view [--json]
<copied-prefix>/nanosync server devices view [--json]
<BUN> <checkout>/packages/cli/src/main.ts server --server-dir <owned-empty-dir> init [--json]
<copied-prefix>/nanosync server --server-dir <owned-empty-dir> init [--json]
```

Public case stops at visible `Server directory (--server-dir)` without answering.
It cannot reach server storage; its separately owned empty server directory remains
unused/empty. Hidden case accepts one synthetic in-memory first password **only via
PTY**, then stops at visible `Confirm owner password` with both `ECHO` and `ECHONL`
observed disabled. No second answer or setup operation occurs. No actual credentials,
authentication, crypto analysis, networking, server run, daemon, service, job probe
or personal state is involved. Every case has a fresh owned mode-0700 directory.
Child environments are constructed from scratch; native PATH contains only the
copied ELF and the legacy CLI path is absent.

SIGTERM is sent with `Popen.send_signal(SIGTERM)` to that owned direct child only,
not a shell, process group or unrelated process. Linux `pidfd_open` + `select`
waits for exit, then `waitid(P_PID, pid, WEXITED | WNOWAIT)` records the actual
kernel cause/status without reaping. `communicate` reaps normally afterward.
Prompt/output and hidden no-echo are readiness gates; 60-second bounds are hang
guards only. No sleeps or latency assertions. Post-signal byte counts are
observations, not flaky chunk-boundary assertions. Raw stdout/stderr/transcripts
are never printed or written, including failure. Synthetic value absence is
asserted on all streams; the existing deliberate disclosure-assertion self-check
also runs. Sanitized assertion diagnostics contain no captured bytes.

### Actual outcomes: eight cases

Both human and JSON modes independently gave these outcomes for **both** the
public prompt and real hidden confirmation:

| Implementation | Actual wait outcome | Python returncode / shell mapping | Prompt stream / piped streams | Terminal after exit | Server directory |
| --- | --- | --- | --- | --- | --- |
| unchanged Bun `fe20891` | `CLD_KILLED=2`, `si_status=15` | **-15 / 143**, not an ordinary exit 143 | prompt-only; no error/success envelope; **0 observed post-signal bytes**; both pipe captures empty | **not restored** | empty |
| native ordinary CLI | `CLD_EXITED=1`, `si_status=130` | **130 / 130**, ordinary exit, not signal termination | exact existing interruption error below; both pipe captures empty | **fully restored** | empty |

Human prompt/error bytes use terminal **stdout**, with piped stderr empty. JSON
prompt/error bytes use terminal **stderr**, with piped stdout empty. Neither case
emits an extra piped envelope. Bun leaves `ECHO` and `ICANON` off in all four
cases, including the public prompt. Full termios comparison differs at indices
`0`, `3`, `6` (input flags, local flags, control characters). Native's full termios
snapshot equals the original in all four, with echo and canonical mode restored.
The harness does not repair the observed child PTY before measuring; afterward it
closes only its own PTY, never the human terminal.

Native human error is exactly:
`Error [INTERRUPTED]: User force closed the prompt\r\n`.
Native JSON error is exactly:
`{"ok":false,"code":"INTERRUPTED","message":"User force closed the prompt","exitCode":130}\r\n`.
The proof asserts **the whole native terminal stream**, not only these suffixes:
public prefix `Server directory (--server-dir): `; hidden prefix
`Owner password: \r\nConfirm owner password: \r\n`. Consequently observed native
post-signal counts are human **51** public / **53** hidden and JSON **91** public /
**93** hidden (the extra hidden CRLF is terminal-read cleanup). Bun has no result
suffix; its decorated prompt transcript is deliberately neither retained nor
claimed presentation-identical. There is no metadata file or initialized owner in
any server directory; the proof checks complete directory emptiness without
opening a database, reading credential columns or hashing credential state.

### Disposition: preserve restoration rather than copy its failure

The mismatch previously observed only in the isolated public-helper proof is now
confirmed in ordinary CLI commands, including real hidden confirmation. Exact Bun
behavior includes a terminal-restoration failure; reproducing that is not a safe
parity requirement to assume silently.

Smallest **candidate**, not implemented/proven here: after a prompt read interrupted
specifically by SIGTERM, restore terminal state first, suppress the normal
`Failure`/JSON/human error path, then restore SIGTERM's default disposition and
re-raise it against self. This could preserve actual signal termination (shell
mapping 143), prompt-only output and safe terminal restoration. Hidden prompt's
current unconditional cleanup newline must also be considered: merely changing
130 to 143, suppressing `report`, or globally defaulting SIGTERM is insufficient.
A candidate must cover a signal already pending at prompt entry and interruption
during label write/read, without adding a global daemon/job policy. Scope any
future handling strictly to prompt cleanup, not CLI-wide handler installation or
held job/daemon SIGTERM paths. This is source-review guidance, not a tested fix.

**User/parent decision remains:** accept/document native's safe restoration + exit
130/error divergence, or authorize a separate prompt-scoped signal/no-envelope
change and targeted proof retaining restoration. No runtime edit or checklist
closure is part of this slice.

### Commands, gates, ABI and cleanup

Private OUT: `/tmp/ns-parity-cli-t41-sigterm.lpdzY0` (0700). From checkout root;
reproduction creates a fresh OUT. Pinned cached tools only:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Actual OUT was created by mktemp -d /tmp/ns-parity-cli-t41-sigterm.XXXXXX
OUT=/tmp/ns-parity-cli-t41-sigterm.lpdzY0
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN" --sigterm
nix develop --offline path:./blood-client --command python3 -c 'import ast,pathlib; ast.parse(pathlib.Path("blood-client/interop/cli-hidden-pty.py").read_text()); print("AST syntax PASS")'
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-hidden-pty.py --json
file "$OUT/nanosync"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync"
uname -sm
blood --version
"$BUN" --version
nix --version
git diff --quiet fe20891 -- packages
git diff --quiet e93f7f3 -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --cached --exit-code
git diff --check
```

Ordinary CLI build passed. Initial eight-case characterization (`sigterm.log`) and
a distinct strengthened final eight-case proof (`sigterm-final.log`) both exit
**0**. Final proof adds exact whole-native-stream assertions and explicit no-echo
observations; byte counts remain observations. Syntax gate passes (`syntax.log`).
`gates.log` records unchanged `fe20891` packages, runtime/pins, clean index and
whitespace checks. Hygiene ran offline (`hygiene.json`, `hygiene.stderr`), exit 0
but **not a clean readability claim**: dense-line diagnostics remain in explicit
fixture matrices and pre-existing nested default tests; no unrelated refactor.
Preview installed 0.5.0 advertises 0.8.0; no update performed.

Linux **x86-64**, Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun
**1.4.2**, Nix **2.35.6**. Fresh private Blood store, no CPU/target overrides or
runtime instrumentation. CLI SHA-256:
`4a990b41531642f8e95f512c8dbd695ed9c18d4b94ea16a654fab809528bccfa`.
Stripped ELF64 x86-64 PIE/SYSV, GNU/Linux 3.10.0 annotation; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.txt` retains complete Nix glibc/llhttp/OpenSSL/SQLite/curl/libunistring and
transitive linkage. This is a Nix-backed host check, not portable-release,
generic-CPU or other-platform certification; inactive ELF is not a GC root.

Every child is reaped by communicate/wait or owned-child kill/wait in `finally`.
TemporaryDirectory removes all server/HOME/XDG/CWD/copied-prefix state on success
or failure. `cleanup.log` independently confirms both runs' logged scratch paths
absent. No secret file or raw capture exists. Removed only this run's generated
dependencies (none existed initially), private build store and temporary OUT
pointer; `generated-dependencies.log` and empty `dependencies-after.log` record it:

```sh
find . -name node_modules -prune -print > "$OUT/generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
rm -rf -- "$OUT/store"
find . -name node_modules -prune -print > "$OUT/dependencies-after.log"
rm -- /tmp/ns-parity-cli-t41-sigterm-path
```

Only inactive ELF and sanitized build/proof/ABI/gate logs remain privately in OUT
for parent review; after collection remove only that owned directory. No held job
probes, unrelated matrices/default initialization suite, full workspace, live
server/service/network tests, actual credentials, crypto analysis, agents, goals,
staging, commit or push. Runtime/terminal/signal semantics and checklist unchanged.

## Standalone prompt SIGTERM cleanup and signal death, based on `2bb1e0e`

### Scope and implementation

Started clean at `2bb1e0e94b326964467aaf36a38cf1af1918c9fa`. `git fetch origin`
completed; `git merge --ff-only origin/blood-rewrite` reported already up to date,
with HEAD and that remote ref equal. The local `parity-cli` branch has no matching
remote branch (an initial ff-only attempt against that name failed without changing
HEAD). Read the committed characterization above, both interop prompt suites,
Blood prompts/main/Native ABI/manifest, all Native signal callers, job stop/admission
paths and the separate daemon/server handlers. No agents, goals, staging, commit or
push. Independent t41 verification is still separate from this implementation run.

The standalone entry explicitly opts into a **prompt-only source**. Registration
still installs the same handlers/dispositions; neither handler re-raises anything.
Native prompt captures SIGTERM at its pending-entry/label/read interruption path,
then restores hidden input with the existing **TCSAFLUSH**. Only that captured
source permits suppressing the hidden cleanup newline and recording the outcome.
The source is replaced at each prompt call and is not inferred from the mutable
signal flag at an arbitrary command error. A late SIGTERM during EOF/error cleanup
cannot manufacture it; a late SIGINT during SIGTERM restoration cannot replace it.
Terminal EINTR retries are confined to this SIGTERM cleanup/setup path. Pending
Ctrl-C still takes its previous label path. Failed restoration does not authorize
signal death; the existing error path remains, rather than claiming successful
restoration. No new return-number/error-code sentinel is used.

`prompts.blood` is byte-identical: native returns the existing interruption failure,
so the **existing 8192-byte volatile-zero defer** and normal command ownership
unwind execute before entry handles the prompt source. Main carries the deliberate
termination as `Option<u8>.None`, not exit 143. It leaves the provider block and
runs `Native.finish()` before resetting SIGTERM to SIG_DFL, unblocking it and
raising it against self. If setup/delivery fails, the native fallback exits 2,
never a fake normal exit 143. No report/result envelope is emitted on this path.

The opt-in is absent from the public helper fixture and defaults to off/reset on
registration/finish. Failure/Invocation, prompt signatures, generic helper behavior,
EOF, SIGINT, normal errors, noninteractive/machine selection, job code and daemon/
server lifecycle handlers are unchanged. Added ABI symbols only expose opt-in,
prompt source and the post-unwind termination operation. No dependencies, pins,
registration defaults, package TypeScript, milestones or checklist changes.

### Verification results

All final commands below exited 0; final artifacts are the ones under OUT below.

| Gate | Result |
| --- | --- |
| Full workspace `blood check` / `blood lint` | pass / **0 findings** |
| CLI deterministic tests | **101 executed, 101 passed**, no skips/refusals |
| Focused existing `jobs_run_tests.blood` | **35 passed** (33 executed, 2 cached) |
| CLI and public helper builds | both pass |
| Native deterministic source fixture | pass, strict C11 `-Wall -Wextra -Werror` |
| Real ordinary SIGTERM paired PTYs | **8 passed**: both implementations × human/JSON × public/hidden confirmation |
| Existing hidden initialization PTYs | **all 12 passed**: match/mismatch/Ctrl-C, both modes and implementations |
| Existing offline/public helper suite | **28** exact command comparisons, **2** help checks, **12** Ctrl-C cancellations, **36** suppressed prompts; **10** public helper noninteractive comparisons and **64** public helper PTYs including **4** native EOF/SIGTERM guards |
| Syntax / scope / index / whitespace | pass |

In every paired SIGTERM case both implementations now have **returncode -15**,
**waitid CLD_KILLED (2), si_status 15**, shell mapping 143, empty piped stdout and
stderr, no result/error suffix, and **0 observed post-signal bytes**. Native's whole
terminal stream is asserted exactly: public `Server directory (--server-dir): `;
hidden `Owner password: \r\nConfirm owner password: ` (escaped CRLF notation).
Native restores the complete original termios in all four cases, including echo
and canonical mode. Baseline still leaves echo/canonical off, with termios changes
at indices 0/3/6. Every owned server directory remains completely empty; synthetic
values are absent from every stream. No raw hidden transcript/value is retained.

`interop/cli-prompt-native.c` includes the actual native implementation with mocked
terminal syscalls, not a duplicate algorithm. It deterministically checks pending
SIGTERM, interrupted label/read, generic defaults, pending Ctrl-C label behavior,
EOF/error versus a later SIGTERM, captured SIGTERM versus later SIGINT, interrupted
TCSAFLUSH restoration, restoration failure, stale-source replacement and registration
reset. It also passes the platform SIGTERM constant (15) directly to the unchanged
handler and verifies that a non-prompt signal leaves the prompt source unset. No sleeps, networking or
child processes. The final fixture uses ordinary pinned compiler hardening; an
initial fixture attempt accidentally exercised libc fortified read aliases rather
than the mock, corrected by including syscall headers before defining mocks.

Ordinary jobs retain their nonzero interruption policy: the unchanged adapter
returns `Native.interrupted()` and all owner/admission/join checks use zero versus
nonzero, including SIGTERM=15. Existing deterministic scripted tests exercise stop,
kill/reap/release, admission cancellation and successful owner return. Their scripted
stop value is 1, not a live delivered SIGTERM; together with the native constant-15/
no-prompt-source check and unchanged predicates, this verifies the existing stop
path without held probes, job execution, servers or networking. No claim of a new
live job/daemon integration run.

### Exact commands and retained artifacts

Private OUT (0700): **`/tmp/ns-parity-cli-prompt-term.fnpCpD`**. Linux x86-64;
Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Bun 1.4.2, Nix 2.35.6.
From checkout root, using cached pinned tools only (create a fresh OUT to reproduce):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=/tmp/ns-parity-cli-prompt-term.fnpCpD
# Actual creation: mktemp -d /tmp/ns-parity-cli-prompt-term.XXXXXX
# Temporary OUT pointer: /tmp/ns-parity-cli-prompt-term-path
git fetch origin
git merge --ff-only origin/blood-rewrite
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command sh -ec '
  blood --db "$1/store" test cli
  blood --db "$1/store" check
  blood --db "$1/store" lint
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
  blood --db "$1/store" build nanosync_prompt_fixture.main -o "$1/prompt-fixture"
' sh "$OUT")
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_run_tests.blood)
nix develop --offline path:./blood-client --command sh -ec '
  "$BLOOD_CC" -std=c11 -Wall -Wextra -Werror blood-client/interop/cli-prompt-native.c -lllhttp -o "$1/prompt-native"
  "$1/prompt-native"
' sh "$OUT"
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN" --sigterm
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN"
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" "$OUT/prompt-fixture"
nix develop --offline path:./blood-client --command python3 -c 'import ast,pathlib; ast.parse(pathlib.Path("blood-client/interop/cli-hidden-pty.py").read_text()); print("AST syntax PASS")'
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/cli/native.c blood-client/interop/cli-prompt-native.c blood-client/interop/cli-hidden-pty.py --json
sha256sum "$OUT/nanosync" "$OUT/prompt-fixture" "$OUT/prompt-native"
file "$OUT/nanosync"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
git diff --check
git diff --cached --exit-code
```

Final CLI SHA-256: `99643098a8221dea9e3eea25db6b9a081f71e305fe81b3ad789e0f4664c00d91`.
`abi.txt` records all three artifact hashes, stripped ELF64 PIE, Nix glibc loader
and complete linkage. This is Nix-backed Linux x86-64 verification, not a portable,
other-CPU or other-platform release certification; artifacts are not GC roots.

Retained sanitized logs: `final-gates.log`, `jobs-tests.log`,
`prompt-native-final.log`, `sigterm-final.log`, `hidden-final.log`,
`offline-final.log`, `syntax.log`, `abi.txt`, `scope-gates.log`, `cleanup.log`,
`dependencies-before.log`, `generated-dependencies.log`, `dependencies-after.log`,
`hygiene.json` and `hygiene.stderr`. Earlier successful `build.log`, `tests.log`,
`install.log`, `sigterm.log`, `prompt-native.log` are also retained, not the final
artifact proof. Hygiene exited 0; dense fixture/legacy lines remain and are not
claimed clean. Wrapped the touched native retry loops/fixture diagnostic; no broad
refactor. Preview 0.5.0 advertises 0.8.0; no tool update performed.

Every PTY child was reaped; TemporaryDirectory removed server/HOME/XDG/CWD/prefix
state. `cleanup.log` independently confirms all logged owned hidden/SIGTERM scratch
paths absent. No dependencies existed initially; removed only this run's generated
node_modules directories and private Blood store, leaving inactive binaries and
sanitized evidence for independent review:

```sh
find . -name node_modules -prune -print > "$OUT/generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
rm -rf -- "$OUT/store"
find . -name node_modules -prune -print > "$OUT/dependencies-after.log"
rm -- /tmp/ns-parity-cli-prompt-term-path
```

No real credentials/personal state, live services, held probes, network tests,
agents, staging, commit, push or goals. Existing full workspace tests beyond the
101 CLI tests were not run; full workspace check/lint and requested CLI builds
were run. Remove only the owned OUT directory after independent artifact review.

## Real ordinary-prompt Ctrl-D, `0617307` (t41 verification handoff)

Started clean at `06173077f107b3a65438a5a3a00104aeeb1eabe1`, equal to the locally
recorded `origin/blood-rewrite`; ff-only merge reported already up to date. No
fetch/network or remote-freshness claim. `packages` and `bun.lock` are unchanged
from `fe20891c9c5551b153da3fdd904d50fd6e42a62d`. Only this append and the opt-in
`interop/cli-hidden-pty.py --ctrl-d` proof changed; no runtime, signal, defaults,
dependencies, pins, checklist, staging, commit, push, agents or goals changed.
Independent t41 review remains separate.

Read the current public/hidden/SIGTERM evidence, existing hidden PTY harness,
`cli-offline.py` native-only EOF/SIGTERM helper control, both prompt implementations
and ordinary server callers/main. The helper control is not paired Bun EOF proof:
it sends `0x04` only to native and asserts interruption, not a SIGINT suffix.
This run uses the **real commands**, not that helper:

```text
<BUN> <checkout>/packages/cli/src/main.ts server devices view [--json]
<installed-prefix>/nanosync server devices view [--json]
<BUN> <checkout>/packages/cli/src/main.ts server --server-dir <owned-empty-dir> init [--json]
<installed-prefix>/nanosync server --server-dir <owned-empty-dir> init [--json]
```

The reusable mode is justified by the existing harness's completion-only contract:
a raw Ctrl-D with no observable process exit needs a separately labeled clean
abort, not an assertion of Bun termination. It reuses the existing isolated
controlling PTY, copied ELF, empty server directory, constructed HOME/XDG/CWD/PATH,
absent legacy fallback, secret-disclosure self-check and safe diagnostics. Public
readiness is the actual label plus observed canonical/raw state; hidden readiness
also requires ECHO/ECHONL off at the real confirmation. One random first password
is supplied only in memory/via PTY; no confirmation answer or credential file is
supplied. Both callers await confirmation before owner setup. No server run,
network, service, daemon, held probe, real credentials or personal state is used.

### Observation, not a raw-key EOF assumption

Exactly **one byte `04`** is written to the open PTY master at readiness. No PTY
close, newline, fallback answer or signal is used to induce a Ctrl-D completion.
The native prompt keeps ICANON on with VEOF=`04`: at an empty canonical line the
line discipline gives a zero-length read, not a literal input byte or permanent
stream closure. Source maps this to existing EINTR/interruption handling; no
SIGTERM source is latched and no SIGINT suffix is appropriate. This is source +
termios/output evidence, not a syscall trace.

Bun has ICANON/ECHO/ECHONL off at the key in all four cases: VEOF's stored value
`04` does **not** make a raw byte kernel EOF. Inspected locked Inquirer core
12.1.0 `create-prompt.js`: the initial render gates readiness; `rl`'s `close`
listener calls `clearEffects`, not `rejectPrompt`/`resolvePrompt`. Password 5.3.0
handles Enter as completion and otherwise updates from `rl.line` (Ctrl-T only
toggles visibility). Neither supplies an external prompt-settlement event to this
unmodified CLI harness. No preload, monkeypatch or speculative event protocol was
added. Kernel pidfd readiness + `waitid(WEXITED|WNOWAIT)` observes actual exit;
`communicate` then reaps it. No sleeps or latency assertions.

A **5-second safety guard**, not a behavior deadline or pass/fail timing target,
ends an observation with no process completion. It samples full termios **before**
cleanup, then explicitly SIGKILLs only its owned direct child, records that
separate kernel wait outcome, reaps it and only then closes the owned PTY.
`postKeyBytes` covers key through reap, including separately labeled cleanup.
A guard-aborted case is always **inconclusive/clean aborted**, never evidence of
indefinite behavior, a Ctrl-D exit, or actual stream EOF.

### Results: both human/JSON × public/hidden confirmation

| Implementation | Direct Ctrl-D completion | Actual kernel wait / returncode | Streams | Full termios |
| --- | --- | --- | --- | --- |
| native, all 4 | observed | `CLD_EXITED=1`, status **130**, returncode **130** | exact interruption error; both pipes empty | restored before reap/PTY close |
| unchanged Bun, all 4 | **inconclusive/clean aborted** | cleanup only: `CLD_KILLED=2`, status **9**, returncode **-9** (shell mapping 137) | prompt-only, no result/error; **0** observed post-key bytes; both pipes empty | already fully restored at pre-SIGKILL snapshot; still restored after reap |

Native whole terminal streams are asserted, not just suffixes. Public prefix:
`Server directory (--server-dir): `; hidden prefix:
`Owner password: \r\nConfirm owner password: \r\n` (escaped notation).
Human suffix: `Error [INTERRUPTED]: User force closed the prompt\r\n`.
JSON suffix:
`{"ok":false,"code":"INTERRUPTED","message":"User force closed the prompt","exitCode":130}\r\n`.
Human uses terminal stdout; JSON uses terminal stderr; the other piped stream is
empty. Native observed post-key counts are **51/53** human public/hidden and
**91/93** JSON public/hidden. Bun's decorated transcript is not retained or claimed
identical. Restoration alone is not prompt/process completion or a proved
readline-close event.

All eight owned server directories remain entirely empty, with no metadata,
owner, credential copies or other server files; the public case additionally
leaves its CWD empty. Synthetic values are absent from every captured stream.
Final mode also asserts empty HOME/XDG/CWD and installed prefix containing only
the copied ELF. Two preliminary runs stopped on an overly broad no-files check:
Bun wrote disposable transpiler `.pile` cache files under owned XDG cache. No
hidden password was sent in those failed public cases; both trees were removed.
The final mode sets **test-child-only** `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0` and
observes no such files, without changing Bun source, installed dependencies or
application/runtime defaults. No credential state was opened, hashed or copied.

### Commands, artifacts and cleanup

Private OUT **`/tmp/ns-parity-cli-eof.2jLdLU`** (0700). Linux x86-64, pinned Blood
0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Bun 1.4.2, Nix 2.35.6. Exact final
commands from checkout root (fresh OUT to reproduce):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Created with: OUT=$(mktemp -d /tmp/ns-parity-cli-eof.XXXXXX)
OUT=/tmp/ns-parity-cli-eof.2jLdLU
git merge --ff-only origin/blood-rewrite
git diff --quiet fe20891 -- packages bun.lock
nix develop --offline path:./blood-client --command "$BUN" install --offline --frozen-lockfile --ignore-scripts
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN" --ctrl-d
nix develop --offline path:./blood-client --command python3 blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN" --sigterm
nix develop --offline path:./blood-client --command python3 -c 'import ast,pathlib; ast.parse(pathlib.Path("blood-client/interop/cli-hidden-pty.py").read_text()); print("AST PASS")'
nix develop --offline path:./blood-client --command python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-hidden-pty.py --json
sha256sum "$OUT/nanosync"
file "$OUT/nanosync"
readelf -l "$OUT/nanosync" | grep interpreter
git diff --exit-code -- blood-client/cli blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
find . -name node_modules -prune -print > "$OUT/generated-dependencies.log"
find . -name node_modules -prune -exec rm -rf -- '{}' +
rm -rf -- "$OUT/store"
find . -name node_modules -prune -print > "$OUT/dependencies-after.log"
rm -- /tmp/ns-parity-cli-eof-path
```

Retained: `install.log`, `build.log`, `ctrl-d-final.log` (**8 observations**: 4
native completions, 4 Bun clean aborts), `sigterm-regression.log` (**8 passed**,
unchanged signal-death/restoration characterization), `syntax.log`, `gates.log`,
`review-gates.log`, `hygiene-final.json`/`.stderr`, `cleanup.log`, generated/after dependency inventories,
and inactive native ELF. ELF SHA-256:
`99643098a8221dea9e3eea25db6b9a081f71e305fe81b3ad789e0f4664c00d91`, identical to the
previous build. Earlier `ctrl-d.log`, `ctrl-d-inventory.log` and hygiene outputs
are diagnostic attempts, not final proof; no raw transcripts or synthetic values
were retained. Hygiene exited 0; wrapped touched dense lines, leaving pre-existing
findings alone. Preview 0.5.0 advertises 0.8.0; no update performed.

`cleanup.log` independently verifies every logged scratch path absent, including
preliminary failures. All owned children were reaped. No node_modules existed at
entry; removed only generated dependency directories, private Blood store and
OUT pointer. Final dependency inventory is empty. OUT alone remains for t41
review, not GC-rooted. Only two requested files differ; index is unchanged.
Full offline/default initialization suites and Blood tests/check/lint were not
rerun: they would broaden this test-only task (default match creates credential
state). No portability, raw stream-EOF, indefinite Bun behavior or parity-closure
claim. Remove only this owned OUT after independent review.

## Bounded nonpadded job space-dates after 5a2f074 — t41

The [job configuration evidence](job-configuration-parity.md#t41-nonpadded-space-date-slice-after-5a2f074)
records the unchanged-oracle characterization, exact offline checks, ABI/hashes and
cleanup for this slice. Clean HEAD matched local `origin/blood-rewrite`; ff-only
merge was already up to date, with no network fetch. Only CLI cron parsing/tests,
the existing configuration matrix and job evidence change. Four-digit year plus
one/two-digit month/day now pads through the existing strict parser **only with
literal spaces**, leaving `T`/Unicode/VT and other shortcuts outside the new subset.

Native scoped tests pass **43/43**. Original matrix: **634 cases** (608 equality,
25 refusals, one range difference). Extended matrix: **1,545 cases** (1,208 equality,
336 explicit refusals, one existing range difference), not 1,545 parity successes.
CLI/probe check/lint/build and strict TS checking pass on the pinned offline shell.
Retained private OUT: `/tmp/ns-parity-cli-date.rfTmsm`; owned store/pointer removed,
pre-existing dependencies unchanged. No configured jobs, host clock/settings,
network, real secrets, default/dependency/native ABI changes, agents or Git writes
to the index/history. No other milestone is claimed; t41/parent verifies independently.

## Current command-surface regression at 98042f1 — t41 verifies independently

Started clean on Linux x86-64 in `parity-cli`, HEAD and locally recorded
`origin/blood-rewrite` both `98042f129a8b314502d751a8fff0bf237403a843`.
`git merge --ff-only origin/blood-rewrite` confirmed already up to date (after
execution, before this append); no fetch or remote freshness claim. Read the CLI
checklist/baseline, existing 2,551-case evidence, unchanged matrix/help and ordinary
offline/PTY helpers. Only this document changes; no expectations, fixtures, source,
checklist closures, dependencies, host configuration/defaults, agents, goals,
staging, commits or pushes. t41 independently verifies this evidence.

Private retained OUT: `/tmp/ns-parity-cli-98042f1-matrix.QJckMf` (inactive ELF/logs).
Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix
**2.35.6**, locked local shell, offline ordinary `nanosync_cli.main` build with a
fresh private store. Existing workspace node_modules were used without install or
removal. `packages` and `bun.lock` remain byte-identical to
`fe20891c9c5551b153da3fdd904d50fd6e42a62d`.

| Executed gate | Exact result / retained log |
| --- | --- |
| Ordinary CLI build | Exit **0**, `build-cached.log` |
| Unchanged complete command matrix | Exit **0**, **2,551 driver cases**, zero mismatches; `matrix.log`, `matrix-exit.log` |
| Matrix total breakdown | **2,473 paired** exit/stdout/stderr comparisons + **78 native-only** recorded-help checks (39 paths × two flags); not 2,551 paired workflows |
| Unchanged ordinary offline suite | Exit **0**, **28 paired** command comparisons + **2 native-only** help checks; `offline.log`, `offline-exit.log` |
| Same-artifact ordinary PTYs | **12 cancellation runs** (3 prompts × 2 output modes × 2 implementations), **36 suppression runs** (same × noninteractive/dumb/redirected presentation); included in `offline.log`, not additional paired byte comparisons |
| Scope / cleanup | Unchanged source/oracle/pins/index, whitespace clean; identical dependency and fixture-scratch listings; `scope.log`, `cleanup-before.log`, `cleanup.log` |

The complete matrix exercises group/nested help, inherited/scoped flags, unknown
commands/flags, missing operands, equals/duplicates, JSON/error streams and exit
bytes with stdin ignored and stdout/stderr captured. Its own copied executable and
working directory are under `/tmp/ns-cli-matrix-*`, outside the checkout; PATH
contains only that CLI, legacy path is absent. **The helper's actual layout is a
plain private bin, not a prefix-with-spaces installation test.** The ordinary
Python suite separately copies the same ELF to `installed prefix with spaces/bin`
and runs from `outside checkout`, with its own disposable HOME/XDG. The matrix
replaces HOME with its private scratch and inherits the outer disposable XDG paths.
The Bun oracle is invoked by absolute path from unchanged checkout sources; neither
suite hides checkout availability or the Nix library closure.

Checked help returns **0**, ordinary missing-input/unavailable errors **2**, and
all 12 ordinary Ctrl-C runs **130** with empty separately captured pipes and the
expected final `INTERRUPTED` human/JSON error on the presentation PTY. JSON error
fields/message match the unchanged assertions; the 36 suppressed cases return **2**
and `INPUT_REQUIRED` without prompting. No matrix mismatch needs an expectation
change. **Existing PTY presentation differences remain:** for the first server
prompt, Bun emits `? Server directory (--server-dir)` plus cursor-control escapes;
Blood emits `Server directory (--server-dir): ^C`. Both end with
`Error [INTERRUPTED]: User force closed the prompt with SIGINT\r\n` (or the asserted
JSON envelope). URL/group prompts show the same styling distinction. The suite
checks the suffix/routing, not equality of entire PTY transcripts or restoration
of terminal settings. These are observations, not approved differences.

### Reproduction, hashes and ABI

From the checkout root, use a fresh OUT; redirect build/matrix/offline output to the
logs named above and record each exit separately. No install/fetch is needed with
the existing pinned dependency caches and workspace dependencies:

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-parity-cli-98042f1-matrix.XXXXXX)
chmod 700 "$OUT"
mkdir -m 700 "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_PKG_CACHE="$OUT/pkg-cache" \
  "$NIX" develop --offline path:. --command env HOME="$OUT/home" \
  XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" XDG_DATA_HOME="$OUT/data" \
  XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  "$BLOOD" --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
env -i HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" \
  XDG_DATA_HOME="$OUT/data" XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  PATH=/absent TERM=dumb TZ=UTC \
  "$BUN" blood-client/interop/cli-matrix.ts "$OUT/nanosync"
env -i HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" \
  XDG_DATA_HOME="$OUT/data" XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 blood-client/interop/cli-offline.py \
  "$OUT/nanosync" "$BUN"
file "$OUT/nanosync"
sha256sum "$OUT/nanosync"
readelf -h -l -d "$OUT/nanosync"
ldd "$OUT/nanosync"
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet 98042f1 -- blood-client/cli blood-client/interop blood-client/flake.nix blood-client/flake.lock blood-client/package.lock
git diff --cached --exit-code
git diff --check
```

Initial isolated-HOME build failed before compilation because the package-cache
provenance receipt for `abi` was unavailable (`build.log`). Copied the existing
75 MB Blood package cache to owned OUT and explicitly set `BLOOD_PKG_CACHE`; the
next build passed, with no dependency fetching, lock edits or tool substitution.
An attempted `unshare -Urn true` availability check failed with `Operation not
permitted`; no network-namespace isolation is claimed. Reviewed fixture paths use
no public application network, accounts, credentials, server/daemon/service start
or live fixture. Nix/Blood build resolution was offline; runtime environments were
cleared with `env -i`.

ELF SHA-256: `79a38b4945f2814fb54a2e068ff76435eb4b6778eab2d9d0266c395c3bea8b17`,
confirmed again by the copied-prefix Python suite. ELF64 little-endian x86-64,
SYSV ABI, stripped PIE, GNU/Linux 3.10.0 tag; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.log` records all NEEDED/RUNPATH/ldd entries: llhttp 9.4, pthread, crypto 3,
SQLite, Curl 4, unistring 5 and libc resolve to Nix store libraries, no missing
libraries. RUNPATH also contains the absent checkout `blood-client/outputs/out/lib`
path; no library resolved there. This is a Nix-backed preview, not a portable
supported release or GC-rooted closure.

`refs.log` records pins and helper hashes: unchanged matrix
`da6dc113dde6fad02ee420a451112c45ea7768c4ea6697ff96074fc8170973e7`, help JSON
`32dd6bccae4c9c735e1bc80d097670e64de4f3dd9d905e1eef102ae8e897a403`, offline helper
`28511cb2be0d041dc2c1782f1c5a2b69d8e7ac25ece4fee3498cd1fad61dbd07`.

### Cleanup and not run

Both unchanged helpers completed normally and removed their owned copied prefixes,
working state and HOME. Before/after fixture listings match; the unrelated
pre-existing `/tmp/ns-cli-matrix-MNYpzP` was untouched. Process inspection found no
surviving matrix/offline child. Removed only this run's private store, copied
package cache, HOME/XDG directories and temporary OUT-pointer file; retained logs
and inactive ELF for t41. Existing workspace dependencies remain unchanged.
Reproduce private cleanup with:

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" "$OUT/cache" \
  "$OUT/data" "$OUT/state" "$OUT/runtime"
# After independent review, remove only the identified owned OUT above.
```

**Not run:** held probes, live client/server/jobs/fixtures, public/hidden prompt
helper modes, real secret entry, EOF/SIGTERM/terminal-restoration checks, successful
business workflows, exits 3/4/5, full workspace tests/check/lint, installer/update,
service activation, migration/rollback, non-Linux or other architectures. No new
user/product decision, prompt parity approval, checklist closure, release
certification or other milestone is claimed.

## Bounded `server init --password-file` at b11d54d — t41 handoff

Started clean on ordinary Linux x86-64 at
`b11d54db375a6426a9ccc009b5e95b1cbb7f2872`. `git fetch origin` confirmed this
is latest `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite`
reported already up to date. An initial ff-only attempt against `origin/main`
refused divergence without changing HEAD or the tree; it was not an update/pass.
All `packages` and `bun.lock` remain byte-identical to `fe20891`.

Read `packages/cli/src/{main,security,prompts,server,output}.ts`, native CLI
prompts/server dispatch/file guards, the existing offline and hidden-input helpers,
and relevant Linux evidence. Changes are **test-only opt-in `--password-file` in
`interop/cli-offline.py` and this evidence**. Existing helper modes are unchanged;
no runtime, installer, defaults, policy, guard, pins, authorization, other milestone,
agent, goal, staging, commit or push change. Parent t41 verifies independently.

### Exact bounded results and differences

**16 runs passed**: Bun/native × human/JSON × four cases. These are individual
command runs, not 16 paired byte-equality comparisons. Every invocation uses ordinary
`server init --server-dir <fresh-owned-0700-directory> --non-interactive`, with
`--password-file <scratch-input>` except in the missing case. Stdin is `/dev/null`;
TERM is dumb. This proves exact no-prompt output in that script context, not a
separate controlling-PTY suppression test.

| Case (four runs each) | Status / code | State and stream result |
| --- | --- | --- |
| Owned single-link regular 0600 input | **0 / OK** | Exact success envelope or human output; owner existence true |
| Fresh owned regular input set to 0640 before writing | **2 / OPERATION_FAILED** | Refused; server directory entirely empty |
| Symlink to own synthetic regular 0600 input | **2 / OPERATION_FAILED** | Refused; server directory entirely empty |
| No password flag or credential environment variable | **2 / INPUT_REQUIRED** | Refused, no prompt bytes; server directory entirely empty |

Input is created with `O_CREAT | O_EXCL` mode 0600 inside the private 0700 scratch
parent, then assigned its exact fixture mode (0600 or 0640) via `os.fchmod` on that
fresh descriptor **before writing**. This is independent of the caller's umask;
no existing file or application permission is touched. The symlink points only at
the fixture's own synthetic file, not a sensitive/third-party target. No races,
replacement attempts, ownership/authorization experiments, special targets or
additional size/boundary cases were exercised.

Exact JSON success on stdout, empty stderr (LF terminator):

```text
{"ok":true,"code":"OK","data":{"initialized":true,"serverDirectory":"<own-server>"}}
```

Human success on stdout, empty stderr:

```text
Server initialized.
Initialized: true
Server directory: <own-server>
```

**Bun additionally prefixes `Initializing server…\n`; Blood does not.** Each
implementation's full bytes are asserted, not normalized into equality.
Refusal JSON is exactly `{"ok":false,"code":"<code>","message":"<message>","exitCode":2}\n`
on stderr with empty stdout; human refusal is exactly
`Error [<code>]: <message>\n` on stdout with empty stderr. Expected messages:

| Case | Bun 1.4.2 unchanged oracle | Blood ordinary CLI |
| --- | --- | --- |
| Unsafe mode | `secret file must be owned, regular, mode 0600 and bounded` | `Secret input must be an owned regular mode-0600 file, at most 4096 bytes.` |
| Symlink | `ELOOP: too many symbolic links encountered, open '<own-link-path>'` | Same generic protected-file message above |
| Missing | `Owner password is required; set NANOSYNC_PASSWORD or supply --password-file <file>.` | Identical |

Thus statuses, JSON field structure, routing, success data and the tested refusal
outcomes agree; **guard-message bytes and human progress do not**. These are
recorded differences, not policy changes or an approval of complete CLI parity.

### Disclosure, state and failure boundaries

Each case generates a fresh random synthetic value in memory, writes it only to
its disposable input file (one trailing LF), and never passes the value in argv,
environment, logs or retained raw artifacts. Before inspecting status or formatting,
both captured streams are checked for that value, including child timeout output.
Assertions use fixed safe messages; the opt-in mode suppresses exception tracebacks
and discards streams on any failure. Its deliberate disclosure-diagnostic self-check
passes. No captured stream is printed or retained by the final fixture. Logs contain
only implementation/mode/case/status/code and boolean check results.

Success state inspection is only read-only SQLite `PRAGMA query_only=ON` followed
by `SELECT EXISTS(SELECT 1 FROM accounts WHERE singleton=1)`; only the boolean is
used. No credential columns, DB contents/copies/dumps/hashes or credential decoding
are accessed. Refusals assert **the entire fresh server directory is empty**; there
is no metadata, owner, pepper or usable initialized state. No authentication,
enrollment, password verification, server run, daemon, socket/listener, networking
or service activity was invoked by the proof. Local initialization/hashing itself
is the requested workflow, not an authentication experiment.

Two preliminary runs stopped at a wrong test expectation for Bun's ELOOP wording
(after two successful checks each), not a guard failure. The first sanitized log is
`initial-expectation.log`; the second emitted only a disclosure-checked error message
with scratch path replaced, to the terminal, not a raw artifact. Only the expected
Bun error literal was corrected; that temporary diagnostic was removed. The final
`password-file.log` is a complete **16-run pass**, exit 0, with no expectation
weakening or production edit. TemporaryDirectory/finally cleanup applies to those
failed attempts too.

### Pinned offline build, commands and ABI

Private retained OUT: `/tmp/ns-parity-cli-b11d54d-password-file.LtnkRa` (0700).
Ordinary `nanosync_cli.main`, no hooks or target/CPU override; Blood **0.0.23**
(`#304e45c1`, store vintage `#ce5d0f30`), Bun **1.4.2**, Nix **2.35.6**. Existing
workspace dependencies were used without install/removal. Build used the locked
local Nix shell, copied existing package cache, fresh private Blood store and
`BLOOD_OFFLINE=1 BLOOD_DAEMON=0`; no package resolution over network.

From checkout root, choosing a fresh OUT on reproduction:

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
git fetch origin
git merge --ff-only origin/blood-rewrite
git rev-parse HEAD origin/blood-rewrite
OUT=$(mktemp -d /tmp/ns-parity-cli-b11d54d-password-file.XXXXXX)
mkdir -m 700 "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
find . -name node_modules -prune -print > "$OUT/dependencies-before.log"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_PKG_CACHE="$OUT/pkg-cache" \
  "$NIX" develop --offline path:. --command env HOME="$OUT/home" \
  XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" XDG_DATA_HOME="$OUT/data" \
  XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  "$BLOOD" --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") > "$OUT/build.log" 2>&1
env -i HOME="$OUT/home" XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" \
  XDG_DATA_HOME="$OUT/data" XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" \
  PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 blood-client/interop/cli-offline.py \
  "$OUT/nanosync" "$BUN" --password-file > "$OUT/password-file.log" 2>&1
/usr/bin/python3 -m py_compile blood-client/interop/cli-offline.py
"$NIX" develop --offline path:./blood-client --command python3 \
  /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py --json \
  > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
file "$OUT/nanosync"
readelf -h -l -d "$OUT/nanosync"
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" blood-client/{flake.nix,flake.lock,package.lock} bun.lock
"$BLOOD" --version; "$BUN" --version; "$NIX" --version; uname -sm
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet b11d54d -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock
git diff --cached --exit-code
git diff --check
```

`build.log` and `abi.log` retain build/ABI/version/pin details. ELF SHA-256:
`79a38b4945f2814fb54a2e068ff76435eb4b6778eab2d9d0266c395c3bea8b17`.
Stripped ELF64 little-endian x86-64 SYSV PIE, GNU/Linux 3.10.0 tag; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
All llhttp/pthread/crypto/SQLite/curl/unistring/libc and transitive dependencies
resolve to Nix store libraries. RUNPATH retains the absent checkout output-lib
entry, with nothing resolving there. This is an ordinary **Nix-backed host preview**,
not portable-release/generic-x64/installer evidence or a GC-rooted closure.

The helper copies that ELF mode 0700 into a disposable prefix **with spaces**,
launches outside the checkout, and constructs a fresh HOME/XDG/environment. Native
PATH contains only its copied CLI; legacy fallback is absent. Bun is separately
invoked by absolute pinned path against unchanged source. Nix library and checkout
availability are not hidden. Python syntax check and whitespace/scope/index checks
passed. Codehygiene ran offline: explicit nested test-matrix/layout warnings remain,
including preexisting warnings; **not a clean-hygiene claim**. Preview 0.5.0 advertises
0.8.0; no update or checker-driven refactor was performed.

### Teardown and limits

Every child is captured/reaped by subprocess.run (timeout kills/waits). Per-case
finally unlinks input/link, and TemporaryDirectory removes all inputs, successful
credential state, refusal directories, prefix, CWD and HOME/XDG on success or exception.
Independent `/tmp/ns-cli-offline-*` listing found no leftover fixture directory;
process inspection found no surviving fixture child. No user-owned application
state, permission or unrelated temporary directory was touched. Workspace dependency
before/after listings match. Only inactive ELF and sanitized logs remain in OUT.
Private copied build cache/store/HOME/XDG and the generated Python bytecode were
removed after verification; exact cleanup:

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" "$OUT/cache" \
  "$OUT/data" "$OUT/state" "$OUT/runtime"
rm -- blood-client/interop/__pycache__/cli-offline.cpython-314.pyc
rmdir -- blood-client/interop/__pycache__  # only if empty
rm -- /tmp/ns-parity-cli-password-file-path
# After parent collects evidence, remove only this run's identified OUT.
```

The chmod is owner-write restoration solely for deleting this run's copied build
cache/store, never input/state or application permission relaxation. Not run: size
boundaries, races, unsafe targets, authorization/authentication, interactive password
entry, other PTY cases, full command/workspace suite, installer/update/services,
non-Linux or other architectures. No other milestone or parity gate is closed.

### t41 follow-up: deterministic fixture modes under outer umask 077

Before integration, t41 identified that `os.open(..., 0640)` alone was umask-sensitive:
an outer 077 would silently produce 0600, invalidating the negative fixture.
Changed only the new fixture setup to open with `O_EXCL` and mode 0600, then
`os.fchmod(stream.fileno(), mode)` **before writing any value**. The descriptor can
only refer to this newly created fixture inside private scratch; no existing path,
application state or policy is changed. Existing exact metadata assertions remain.

A separate final run with **outer `umask 077` passed all 16 cases**, exit 0, on the
same unchanged ordinary ELF. `password-file-umask077.log` records `outer umask: 0077`,
16 sanitized case summaries, disclosure self-check success and the unchanged ELF
hash. This includes all four unsafe-mode refusals with actual mode 0640 (asserted),
all four private-file successes at 0600, exact streams/messages/envelopes, absent
values in both streams, and empty refusal state. All disposable files/state/prefixes
were removed on exit; the independent cleanup check found no fixture directory or
child. No CLI rebuild, install, runtime change, stage, commit or push.

Exact follow-up commands from checkout root, using the retained OUT above:

```sh
OUT=/tmp/ns-parity-cli-b11d54d-password-file.LtnkRa
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(umask 077; printf 'outer umask: '; umask
 env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
   blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" --password-file
) > "$OUT/password-file-umask077.log" 2>&1
/usr/bin/python3 -c 'from pathlib import Path; compile(Path("blood-client/interop/cli-offline.py").read_bytes(), "blood-client/interop/cli-offline.py", "exec")'
/nix/var/nix/profiles/default/bin/nix develop --offline path:./blood-client --command python3 \
  /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py --json \
  > "$OUT/hygiene-umask077.json" 2> "$OUT/hygiene-umask077.stderr"
find /tmp -maxdepth 1 -type d -name 'ns-cli-offline-*' -print
ps -eo pid,args | grep -E '[/]tmp/ns-cli-offline-|[c]li-offline.py' || true
git diff --check
git diff --cached --exit-code
```

Syntax/whitespace/empty-index checks passed. Hygiene retains explicit-matrix warnings;
0.5.0's available-0.8.0 notice remains informational, no update. The compile check
creates no bytecode or new cleanup obligation. Only the existing two test/evidence
files remain modified. Prior scope limits and message/progress differences remain;
parent t41 independently verifies before integration.

## Bounded nonanimated `server init` progress at 2a85a6c — t41 handoff

Started clean at `2a85a6cdaf97da063930f2c20d87d82c1614566a` on Linux x86-64.
`git fetch origin` and `git merge --ff-only origin/blood-rewrite` confirmed already
up to date, with both refs at that commit. Read the password-file evidence above,
unchanged `fe20891` `packages/cli/src/{main,output}.ts`, CLI init/output/prompts and
the pinned terminal capability API. Only `cli/{server,output}.blood`, the existing
`interop/cli-offline.py` password-file mode, one assertion in the ordinary
`interop/cli-hidden-pty.py` path and this evidence change. No agents,
goals, staging, commit, push, dependency/default or other milestone changes.

### Mechanism and exact output

Pinned Blood **0.0.23** exposes `std.sys.Stdio.is_tty(fd: i32) -> bool` in
`std/sys/host.blood`; its SystemStdio provider uses the existing descriptor-specific
isatty mechanism on POSIX (and console detection on Windows). `terminal-api.log`
retains the inspected declarations/provider. No new C, FFI symbols, ABI shim,
capability, package or lock change was needed. The first API lookup also requested
`std.sys.SystemStdio.is_tty` as a definition; that name is a layer method, not a
standalone definition. Inspecting the full provider resolved it; no substitute or
capability blocker remained.

The init-only output helper returns immediately for JSON. For human output it
returns unchanged when **stdout fd 1 is a TTY and TERM is not `dumb`**, matching the
baseline output-animation decision, including absent TERM. Neither stdin,
`--non-interactive`, prompt eligibility, NO_COLOR nor stderr gates this decision.
Capable-TTY styling/spinners are **not implemented**; the existing native TTY
output/prompt behavior remains unchanged pending explicit disposition.

The single call is after secret-file/input validation, hidden confirmation and
password-length validation, before the existing filesystem/init sequence. The
remaining init operation order and error propagation are unchanged. No generic
diagnostic, other command, refusal wording, redaction or server-runtime internals
change. Nonanimated human success now has these exact stdout bytes (LF, empty
stderr), with one progress line and no extra blank line:

```text
Initializing server…
Server initialized.
Initialized: true
Server directory: <own-server>
```

JSON success remains the exact envelope documented above, with empty stderr and
**no progress on either stream**. Missing/unsafe-mode/symlink refusals retain their
previous exact streams/messages/status 2 and entirely empty server directories;
the documented Bun/Blood protected-file refusal wording differences remain open.

### Gates and safeguards

All final commands passed on the ordinary `nanosync_cli.main` build:

| Gate | Result |
| --- | --- |
| Pinned offline `blood test cli/server_tests.blood` | 4 passed, 0 failed/skipped/refused |
| Pinned offline `blood check cli` / `blood lint cli` / build | Pass / 0 lint findings / pass |
| Password-file fixture, outer **umask 077** | Original **16** checks preserved and passed; **2** added paired human private-file successes with redirected stdout and `TERM=xterm-256color`; **18 total** |
| Ordinary unchanged hidden-input PTYs | **12 passed**: Bun/native × human/JSON × success/mismatch/SIGINT |
| Existing ordinary offline helper | **28** exact oracle comparisons, **2** installed help checks, **12** PTY cancellations, **36** suppressed prompts |
| Python compile without bytecode / whitespace / empty index | Pass |
| Existing workspace dependency inventory and pins | Unchanged; packages and bun.lock byte-identical to fe20891 |

The success fixture now uses **one shared full human expectation**, not an
implementation-specific progress prefix or normalized comparison. All existing
metadata/mode, owner-boolean, empty-refusal-state, stream, disclosure-diagnostic
self-check and cleanup assertions remain. The additional xterm pair proves that
TERM alone does not suppress progress on redirected stdout; all 16 original runs
still use TERM=dumb. All use stdin `/dev/null` and `--non-interactive`. The existing
capable-TTY hidden cases retain exact native result/error suffix checks and now
explicitly assert that no init progress appears anywhere on the native terminal
stream. They also check both secret prompts hidden, secret bytes absent, confirmation
and SIGINT refusals, unchanged statuses and full terminal restoration.

No synthetic value is passed in argv/environment or retained in raw transcripts.
Owner inspection remains only read-only SQLite `SELECT EXISTS`; no credential
columns are read. No real credentials, server listener, authentication, enrollment,
network workflow, daemon or service was used. Codehygiene ran offline on the touched
Python fixtures: existing explicit-matrix nesting/layout warnings remain, including
touched nested assertions; no scope-expanding refactor or clean-hygiene claim.
Installed preview 0.5.0 reports 0.8.0 available; no update performed.

### Reproduction, ABI and cleanup

Retained private OUT: `/tmp/ns-parity-cli-2a85a6c-init-progress.2iUxM0` (0700).
Use the private OUT/cache/HOME/XDG setup and locked `nix develop --offline` stanza
from the password-file section above with a fresh OUT. Build environment remains
`BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_PKG_CACHE="$OUT/pkg-cache"`, pinned absolute
Blood/Bun paths from that section, fresh `--db "$OUT/store"`, ordinary target and
CPU, no hooks. Within that shell the final compiler commands were:

```sh
"$BLOOD" --db "$OUT/store" test cli/server_tests.blood > "$OUT/tests.log" 2>&1
"$BLOOD" --db "$OUT/store" check cli > "$OUT/check.log" 2>&1
"$BLOOD" --db "$OUT/store" lint cli > "$OUT/lint.log" 2>&1
"$BLOOD" --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
```

From checkout root (BUN is the pinned 1.4.2 absolute path):

```sh
(umask 077; printf 'outer umask: '; umask
 env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
   blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" --password-file
) > "$OUT/password-file-umask077.log" 2>&1
env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
  blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN" > "$OUT/hidden-pty.log" 2>&1
env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
  blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" > "$OUT/offline.log" 2>&1
```

`abi.log` records file/readelf/ldd, pin hashes and versions: Blood 0.0.23
(`#304e45c1`, store vintage `#ce5d0f30`), Bun 1.4.2, Nix 2.35.6. ELF SHA-256:
`d2eea2d2872cceb2c651b7058e653c8fb0055451bb6f81b980ac00cc7c4279e8`.
Stripped ELF64 little-endian x86-64 SYSV PIE, GNU/Linux 3.10.0 tag; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
All llhttp/pthread/crypto/SQLite/curl/unistring/libc and transitive dependencies
resolve to Nix store libraries. The absent checkout output-lib RUNPATH entry
remains, with no resolution there. This is a **Nix-backed host preview**, not a
portable release, generic-x64, installer, non-Linux or GC-rooted closure claim.

Helpers copy the ELF into a disposable prefix with spaces, use fresh HOME/XDG and
outside-checkout CWD, and put only that CLI on native PATH; Bun is a separate oracle.
All children were reaped, temporary inputs/credential state/prefixes removed and
terminal settings restored. `cleanup.log` records no fixture scratch directories
or processes remaining. Owned copied build cache/store/HOME/XDG were removed after
verification (chmod owner-write only on the copied cache/store for deletion); no
bytecode was generated. Only the inactive ELF and sanitized logs remain in OUT for
t41 independent collection; remove that identified OUT after review. No unrelated
temporary directory, user state or dependency was removed.

Not rerun: Ctrl-D/SIGTERM specialized PTYs, full workspace/client/server suites,
installer/update, services, hardware/other architectures. No other parity gate is
closed; interactive styling and the protected-file wording differences remain open.

## Bounded lowercase boolean and null YAML group keys after a1768f3 (t41)

Started clean in `parity-cli` at `a1768f3715ea22d27a43e92166aa67415f5a481b`,
equal to local `origin/blood-rewrite`; ff-only merge reported already up to date.
No fetch/network, so no live-remote freshness claim. Read the explicit-string
slice, actual legacy `parseJobs`/`docs/jobs.md`, shared config helper/callers,
native tests, interop oracle and pinned YAML AST/tag/core accessors.
`packages/cli/src/jobs.ts` remains byte-identical to `fe20891` (SHA-256
`73e7d600a48069a1cdb03553bf664a8ef252591984cfea30e559a5ee14f2664d`).
Oracle code/version assertions are unchanged: Bun **1.4.2**, Croner **11.0.1**.

### Characterization and safe restriction

Private owned OUT: **`/tmp/ns-parity-cli-tags.gLsvje`** (0700). `before.json` /
`after.json` retain 612 exact paired observations, including all case permutations
of `true`/`false`/`null`, plain/single/double quotes, escapes, malformed typed
text, block scalars, collections and separate custom/redefined URI controls.
`uri-oracle.json` records another 77 oracle observations across seven standard
URI representations. All requests use actual `parseJobs`, never YAML.parse-only
or normalized legacy input. No configured argv is executed.

| Source group key | Exact Bun property/result |
| --- | --- |
| `!!bool true`, `!!bool True`, `!!bool TRUE` | `true` |
| `!!bool false`, `!!bool False`, `!!bool FALSE` | `false` |
| `!!null null`, `!!null Null`, `!!null NULL`, `!!null ~`, empty `!!null` | `null` |
| quoted `!!bool 'True'`, `!!null 'NULL'` | `True`, `NULL` respectively, not coerced |
| quoted lowercase `true`/`false`/`null`, escaped `"tr\u0075e"` | decoded string text |
| quoted empty or `~` | fails the group-name rule |
| verbatim standard bool URI plus `True`; standard null URI plus `Null` | `True`, `Null` respectively |
| verbatim standard null URI plus `~` | refused by job-name validation |
| `!!%62ool True`, `!!%6eull Null`, named `!t!bool True` / `!t!null Null` | `True`, `Null`; not canonical-tag coercion |
| standard primary/secondary handle declarations plus `True` / `Null` | canonical `true` / `null` |
| malformed `!!bool yes`, `!!bool truE`, `!!null nil`, `!!null nulL` | accepted as string keys `yes`, `truE`, `nil`, `nulL` |
| malformed empty `!!bool` | `null`; quoted empty still fails |
| local/custom/remapped tags plus `01` | may become string `01`; separate unsupported identity, never an allowlist extension |

The parser pin remains `anomalyco/blood` **`f3fc22cb0beab5bef698feaf274a7d472deb61af`**.
Cached `doc.blood`, `doc/core_schema.blood`, `parse_cold.blood` Git blob hashes
match that revision (`parser-pin.txt`). `Doc.tag` preserves the resolved URI;
`parse_single_tag` normalizes verbatim tags, percent escapes and declared handles.
`scalar_allows_core` permits the matching standard type even on quoted scalars.
`as_bool` accepts exactly six core spellings; `is_null` accepts empty/tilde/three
null cases. Native assertions check URI bytes, good/bad accessors and the quoted
`True` hazard. **The AST does not expose the original tag notation through this
API**, so allowing every core spelling by URI alone would introduce mismatches.

Final support is deliberately only **Plain `true`/`false` under the exact bool
URI and Plain `null` under the exact null URI**. These three strings agree across
all seven tested representations, including verbatim, escaped URI and handles.
The helper checks decoded spelling and style before reusing the existing bool/null
conversion. No raw-source tag detector, parser patch, arbitrary coercion, relaxed
fallback or dependency change. All other tagged spellings remain refused, including
oracle-valid titlecase/uppercase/tilde/empty and quoted lowercase forms. Malformed
typed text, custom/redefined URIs and tagged collections are not conflated with
the supported subset. Existing `!!str`, untagged keys and all other fields retain
their behavior, including the old Blood-only acceptance of `command: [!!int 1]`
(`controls.json`); this slice does not fix or expand that unrelated behavior.

Accepted tagged/untagged/quoted lowercase keys replace only the final group value;
shadowed invalid jobs are not validated or executed. First non-index insertion
position is retained. Native and oracle mixed-key tests require integer keys
`2`, `10` before `dev`, `true`, `null`, `other`, `false`, `01`, `4294967295`;
the `true` replacement has only job `kept`, argv `["never-executed"]`. Anchored
tagged keys and aliases collide normally. Repeated 101 pairs count as two groups;
101 distinct effective groups fail. Existing 64 KiB, 65,536-node, depth-32 and
1,000-per-resolution alias-chain budgets are unchanged; 1,001 independent benign
alias references still succeed, undefined aliases fail, and oversized/deep
shadowed input is refused. Approval still covers every original YAML byte;
no approval, symlink, argv/NUL, timeout or execution guard changed.

### Deterministic gates

| Gate | Result / retained log |
| --- | --- |
| Full current pre-edit matrix | **1,545: 1,208 equality, 336 explicit refusals, one range difference**; `matrix-before.log` |
| Extended full matrix | **1,695: 1,253 equality, 441 explicit refusals, one range difference**; `matrix.log` |
| Native config/cron/pattern/timing | **46/46**, no failures/skips/refusals; `tests.log` |
| 612-case before/after corpus | **6 new exact matches, 606 unchanged refusals**, ignoring diagnostic text; `characterization-summary.txt` |
| Untagged/numeric/custom/other-field/merge controls | **30 unchanged before/after**; `controls.json`, `controls.log` |
| Pinned offline CLI check/lint/build + probe build | Pass, **0 lint findings**; `check.log`, `lint.log`, `build-{cli,probe}.log` |
| Strict TS / baseline config-only tests | Pass / **3 pass, 9 filtered, 0 fail**; `tscheck.log`, `baseline-config-tests.log` |
| Code hygiene | Three new long-line findings fixed; no findings on touched TS lines in final `codehygiene.json`. Old findings at 60/280–285 retained. Blood unsupported. Installed 0.5.0 advertises 0.8.0; no update |

The first larger native scope exposed a borrowed loop-element array in the new
test; cloning that expected string fixed the compiler refusal. Strict TS then
required `expectedKey: string` instead of its inferred literal union. Final gates
above pass; neither workaround changes runtime parsing. Probe subprocesses retain
`PATH=/absent`, nonexistent legacy CLI, explicit TZ, existing bounded batching and
hang-only timeout. All children are awaited; no sleep or speed assertion.

### Exact commands, ABI and teardown

From checkout root, using pre-existing dependencies, no install:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Created with mktemp -d /tmp/ns-parity-cli-tags.XXXXXX
OUT=/tmp/ns-parity-cli-tags.gLsvje
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
find . -name node_modules -prune -print > "$OUT/dependencies-before.txt"
# Before editing:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/probe-before")
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/probe-before")
python3 "$OUT/characterize.py"
python3 "$OUT/uri.py"
YAML_CACHE=/home/firesquid/.cache/blood/v1/pkgs/1d23d2e0090ffb03f2e4fc0da914c59ab1691e1d32b998bc519439b55ebe5f2c
YAML_GIT=/home/firesquid/.cache/blood/v1/pkgs/git/a948e0a4bcb56f2d5d34c30dcbf9486f04fd9b066d1fc6bfe72ab50f6a1551a6.git
git --git-dir="$YAML_GIT" ls-tree f3fc22cb0beab5bef698feaf274a7d472deb61af pkg/yaml/doc.blood pkg/yaml/doc/core_schema.blood pkg/yaml/parse_cold.blood
git hash-object "$YAML_CACHE"/{doc.blood,doc/core_schema.blood,parse_cold.blood}
# After editing:
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_job_configuration_fixture.main -o "$OUT/job-probe")
python3 "$OUT/characterize.py" job-probe
python3 "$OUT/verify.py"
python3 "$OUT/controls.py"
(cd blood-client && "$BUN" interop/job-configuration.ts "$OUT/job-probe")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test cli/jobs_tests.blood cli/jobs_cron_tests.blood cli/jobs_pattern_tests.blood cli/jobs_timing_tests.blood --engine native)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint cli)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command "$BUN" ../node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun interop/job-configuration.ts)
"$BUN" test packages/cli/tests/jobs.test.ts -t 'validates YAML|job names are unique|validates optional per-job'
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene interop/job-configuration.ts --json)
uname -sm
blood --version
file "$OUT/nanosync" "$OUT/job-probe"
readelf -l "$OUT/nanosync" | grep interpreter
ldd "$OUT/nanosync"
sha256sum "$OUT/nanosync" "$OUT/job-probe" blood-client/{flake.nix,flake.lock,package.lock} bun.lock packages/cli/src/jobs.ts packages/cli/node_modules/croner/dist/croner.js
git diff --quiet fe20891 -- packages/cli/src/jobs.ts
git diff --quiet a1768f3 -- packages bun.lock blood-client/{flake.nix,flake.lock,package.lock,cli/package.blood,cli/jobs_fixture.blood}
git diff --check
git diff --cached --exit-code
find . -name node_modules -prune -print > "$OUT/dependencies-after.txt"
diff -u "$OUT/dependencies-before.txt" "$OUT/dependencies-after.txt"
rm -rf -- "$OUT/store"
```

Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), host Linux x86-64,
ELF64 PIE/SYSV, stripped, GNU/Linux 3.10.0 annotation. Interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Full Nix/transitive linkage and input hashes: `abi.txt`. No target/CPU override,
portable/installed-runtime or non-Linux claim. CLI SHA-256
`2522c14627ae6b33f8745c33c10eb807b7a1db31d5bfde4160e045c7167561ff`;
probe `6fbe4ad25b4336f11e591e3306fa7822021ef19ce669e1dec55b4ee41c330545`.
No native/public/provider ABI changed.

Removed only the owned private Blood store; pre-existing dependency directories
are unchanged (`dependencies-diff.txt`, `cleanup.log`). All owned oracle/probe
children exited and were awaited. Inactive binaries, exact scratch sources/JSON,
logs and ABI remain in OUT for independent t41/parent verification; remove that
owned directory after review. No real jobs, network, credentials, host application
state, services, dependencies/defaults/other milestones, agents, staging, commit,
push or goals. Not checked: full workspace, live runner/server/process/PTY gates,
other platforms, exhaustive YAML conformance or arbitrary tag/type/merge semantics.
No safety guard or broader parity blocker is waived. Parent verifies independently.

## Bounded plain vault-create progress parity (base e3fa11f)

Started clean at `e3fa11f`; fetched origin and `git merge --ff-only
origin/blood-rewrite` reported already up to date. `origin/parity-cli` does not
exist (the initial same-name tracking attempt refused without changes).
Read `98d825b`'s plain-init design, unchanged `fe20891` create caller and output,
Blood provisioning and the real CLI tests/helpers. No agents,
staging, commit, push or goals; t41 independently verifies.

### Change and safety boundary

`output.blood` generalizes the existing `init_progress(machine)` into
`progress(message, machine)` for its two actual callers. `server.blood` passes
the unchanged init text; `provision.blood` adds `Creating vault…` immediately after
the existing required-name and required-recovery-output guards, inside its
existing error boundary and before owner provisioning. Messages use the existing
human sanitizer. JSON and capable-TTY early returns remain identical; no spinner
was added. This is one static stdout line on the existing nonanimated path.
No recovery delivery, authentication, crypto, owner storage, receipt, lock or
publication code/order changed. No default, installer, dependency, native ABI,
server runtime or other milestone change.

The small existing `interop/cli-offline.py --vault-create` mode uses both ordinary
CLIs (no fixture entry point), disposable private server/HOME/XDG/client/prefix
state, outside-checkout CWD, stdin `/dev/null`, explicit noninteractive flags and
fresh explicit recovery-output paths. It only stats recovery files: existence,
regular-file type and exact **0600** mode. It never opens, reads, hashes, prints
or inspects recovery contents, receipts, encrypted objects or owner storage.
Captured child output is never interpolated into failure diagnostics. Only exact
safe public result/error output is accepted; no raw output is retained in logs.
No listener, daemon or service is started and no real credentials/state are used.
Missing-name tests still supply the fresh explicit recovery-output path;
missing-recovery tests deliberately omit it to exercise refusal before creation.
Refusals require no recovery file and unchanged server path inventory (not a
claim that all state bytes were hashed). No broader unsafe-path/retry fixture.

### Results and oracle differences

| Gate | Result |
| --- | --- |
| Paired ordinary vault-create matrix | **16 passed**: Bun/native × human/JSON × redirected TERM=dumb success, redirected TERM=xterm-256color success, missing name, missing recovery-output |
| Plain success streams | Exactly `Creating vault…\nVault created.\nVault ID: <public UUID>\nName: <synthetic name>\n` on stdout, empty stderr, status 0 |
| JSON success streams | Exactly one compact `{ok:true,code:"OK",data:{vaultId,name}}` envelope plus newline on stdout, empty stderr; no progress |
| Preconditions | Status 2, no progress; human error on stdout, JSON error envelope on stderr; no recovery file or added server paths |
| Existing init password-file checks | **18 passed**, including disclosure-diagnostic self-check and redirected xterm cases, outer umask 077 |
| Existing hidden-init PTY checks | **12 passed**, native capable-TTY progress absence, hidden prompts/no disclosure, exact safe result suffixes, cancellation and terminal restoration preserved |
| Existing ordinary offline helper | **28** exact oracle comparisons, **2** installed help checks, **12** PTY cancellations, **36** suppressed prompts |
| Blood server tests | **4/4 passed** |
| Blood client/output and argument tests | **9/9 passed**, including existing sanitizer/human-output assertions |
| Pinned offline CLI check / lint / ordinary build | Pass / **0 lint findings** / pass |
| Python syntax / whitespace / empty index / oracle and pin invariance | Pass |

Bun is the unchanged `fe20891` oracle: `git diff --quiet fe20891 -- packages
bun.lock` passes, including create/output/provision and dependencies. Each fresh
creation has a nondeterministic public vault UUID; each implementation validates
its own canonical UUID and exact whole stream around it, rather than pretending
two separately generated identities match. Synthetic names are unique per case
to respect existing case-insensitive vault-name uniqueness. An initial same-name
fixture run refused its second creation; no child output or recovery contents
were exposed, scratch was removed, and only the fixture names were corrected.
Final create/guard formatting and stream placement have no other observed
cross-implementation difference. This does **not** erase the previously documented
password-file refusal-message differences or capable-TTY spinner/UI difference.
No create capable-TTY interaction was added/tested here.

### Exact reproduction, ABI and cleanup

Retained private OUT: `/tmp/ns-parity-cli-e3fa11f-vault-progress.DILBef` (0700).
From checkout root, choose a fresh OUT when reproducing:

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
git fetch origin
git merge --ff-only origin/blood-rewrite
OUT=$(mktemp -d /tmp/ns-parity-cli-e3fa11f-vault-progress.XXXXXX)
mkdir -m 700 "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
export OUT BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_PKG_CACHE="$OUT/pkg-cache"
(cd blood-client && "$NIX" develop --offline path:. --command env HOME="$OUT/home" \
  XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" XDG_DATA_HOME="$OUT/data" \
  XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" bash -c '
set -eu
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
"$BLOOD" --db "$OUT/store" test cli/server_tests.blood > "$OUT/tests.log" 2>&1
"$BLOOD" --db "$OUT/store" check cli > "$OUT/check.log" 2>&1
"$BLOOD" --db "$OUT/store" lint cli > "$OUT/lint.log" 2>&1
"$BLOOD" --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
') > "$OUT/shell.log" 2>&1
(umask 077; env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
  blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" --vault-create) > "$OUT/vault-create.log" 2>&1
(umask 077; env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
  blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" --password-file) > "$OUT/password-file.log" 2>&1
env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
  blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN" > "$OUT/hidden-pty.log" 2>&1
env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
  blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" > "$OUT/offline.log" 2>&1
(cd blood-client && "$NIX" develop --offline path:. --command env HOME="$OUT/home" \
  XDG_CONFIG_HOME="$OUT/config" XDG_CACHE_HOME="$OUT/cache" XDG_DATA_HOME="$OUT/data" \
  XDG_STATE_HOME="$OUT/state" XDG_RUNTIME_DIR="$OUT/runtime" "$BLOOD" --db "$OUT/store" \
  test cli/client_tests.blood cli/args_tests.blood) > "$OUT/output-args-tests.log" 2>&1
/usr/bin/python3 -c 'from pathlib import Path; compile(Path("blood-client/interop/cli-offline.py").read_bytes(), "blood-client/interop/cli-offline.py", "exec")'
"$NIX" develop --offline path:./blood-client --command python3 \
  /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py --json \
  > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{
 file "$OUT/nanosync"
 readelf -h -l -d "$OUT/nanosync"
 ldd "$OUT/nanosync"
 sha256sum "$OUT/nanosync" blood-client/{flake.nix,flake.lock,package.lock} bun.lock
 "$BLOOD" --version; "$BUN" --version; "$NIX" --version; uname -sm
} > "$OUT/abi.log" 2>&1
git diff --quiet fe20891 -- packages bun.lock
git diff --quiet e3fa11f -- blood-client/cli/native.c blood-client/cli/package.blood \
  blood-client/flake.nix blood-client/flake.lock blood-client/package.lock bun.lock
git diff --cached --exit-code
git diff --check
```

ABI: Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**,
Nix **2.35.6**, Linux x86-64. Ordinary `nanosync_cli.main`, no hooks/target/CPU
override. Stripped ELF64 little-endian x86-64 SYSV PIE, GNU/Linux 3.10.0 tag;
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
ELF SHA-256 `ca20f04f045cd3916fea85aa52cec49141dbe01f78521430222026f432df2415`.
All dynamic dependencies resolve to Nix store libraries; absent checkout output-lib
RUNPATH entry remains unused. Full headers/linkage/pin hashes are in `abi.log`.
This remains a Nix-backed host preview, not portable/generic-x64, installer,
non-Linux or GC-rooted runtime evidence. No native/public/provider ABI changed.

Hygiene ran offline; the existing explicit matrix style retains nesting/dense-line
warnings in the small new fixture rather than adding abstraction for the checker.
The informational 0.5.0 → 0.8.0 notice caused no update or dependency change.

Helpers awaited/reaped all children and removed their owned fixture directories,
including recovery files, server state, HOME/XDG and copied CLI prefix. Cleanup
inspection found no matching fixture directories or helper/fixture children.
Only this run's copied build state was deleted (no user cache/store cleanup):

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" \
  "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
test ! -e "$OUT/store" && test ! -e "$OUT/pkg-cache" && test ! -e "$OUT/home"
find /tmp -maxdepth 1 -type d \( -name 'ns-cli-offline-*' -o -name 'ns-cli-hidden-*' \) -print
ps -eo pid,args | grep -E '[/]tmp/ns-cli-(offline|hidden)-|[/]usr/bin/python3 blood-client/interop/cli-(offline|hidden-pty).py' || true
```

`cleanup.log` records teardown. No bytecode generated. Inactive ELF and sanitized
logs remain in the identified OUT for t41; remove that owned OUT after review.
Not checked: full workspace, create capable-TTY/spinner UI, installed runtime,
other platforms, recovery delivery/retry/auth/crypto/storage correctness beyond
ordinary success and the two preconditions. No broader parity blocker waived.

## Bounded legacy server-state CLI views at `27d3901` — t41 verification pending

**Implementing-agent PASS for one disposable legacy → Blood → legacy public-view
handoff only. t41 independently verifies.** No migration, database/journal byte
preservation, general rollback, runtime cutover, installer or release claim.

Started clean at `27d39013d016c7649b640fe2ad6ae2e226098220`.
`git fetch origin` refreshed the refs; `git merge --ff-only origin/blood-rewrite`
reported already up to date, and both refs resolve to that revision. An initial
ff-only attempt against `origin/main` refused divergence without changing HEAD
or files; there is no `origin/parity-cli`. Read the existing server-selection,
password-file and vault-create evidence/fixture, installer upgrade/rollback and
`4621f69` state-handoff evidence, documented generic build, and the unchanged
legacy `main.ts` → `withLocalOwner` → `listVaults`/human-output path.
`git diff --exit-code fe20891 -- packages bun.lock package.json` passes: the
baseline is the unchanged ordinary Bun CLI source, not a reconstructed format,
test database, compiled legacy release or HTTP server.

### Small opt-in and exact observed result

Only `interop/cli-offline.py` and this evidence change. `--legacy-state` reuses
`verify_vault_create`, `run`, protected-output diagnostics, TemporaryDirectory,
copied-prefix ELF and private HOME/XDG setup. The default matrix remains intact.
The opt-in runs only legacy ordinary JSON init and its existing human/JSON
synthetic create cases (`TERM=dumb`, one fresh server, two distinct vaults), then
six ordinary read-only **commands**: human and JSON `server vaults view` with
legacy, Blood, legacy in that order. This does not assert that the underlying
SQLite/lock implementation never writes while opening for administration.
No repair, rename, deletion, direct DB query, authentication/enrollment, listener,
server run, daemon, app network, service or app launch is invoked.

One measured fixture invocation, exit **0**, empty outer stderr. Both fresh
recovery deliveries were owned single-link regular **0600** files; contents were
never opened by the collector. Legacy init and two creates passed the reused
exact success/status/stream assertions. Across all six view commands, stdout is
byte-identical within each presentation, exit **0**, stderr empty. Human output
is exactly (LF terminators, including final LF):

```text
Server vaults
Vaults:
  Record 1:
    Vault ID: 6487d695-7892-4fe0-a1ed-dca81aeb6490
    Name: presentation-False-create-dumb
    Sequence: 1
  Record 2:
    Vault ID: 8b6f3461-70e7-4fcc-b080-c3abef94b677
    Name: presentation-True-create-dumb
    Sequence: 1
```

JSON stdout is exactly this single line plus LF:

```json
{"ok":true,"code":"OK","data":{"vaults":[{"vaultId":"6487d695-7892-4fe0-a1ed-dca81aeb6490","name":"presentation-False-create-dumb","sequence":1},{"vaultId":"8b6f3461-70e7-4fcc-b080-c3abef94b677","name":"presentation-True-create-dumb","sequence":1}]}}
```

There is **no observed view output difference** in this case. Legacy-after views
succeed without intervening repairs. The collector only `lstat`s
`metadata.sqlite`, `pepper.hex` and the two recovery files: presence, device/inode,
mode, owner and link count remain equal after each view. It requires owned
single-link regular 0600 files, but does not inspect/hash/copy their bytes or
snapshot DB/journal contents, receipts or encrypted objects. Ordinary first-party
CLI internals necessarily access their own synthetic state. This is usability
and public identity evidence, not a storage-preservation or migration test.
No raw credential, recovery or DB output was retained; view logging uses only
constructed expected public bytes after exact equality succeeds. Failure paths
discard captures without tracebacks. Only the public CLI ELF is hashed.

### Isolation, fresh artifact and ABI

Private retained OUT: **`/tmp/ns-cli-legacy-state.uS8ded`**, mode **0700**.
Runtime bwrap uses `--unshare-all --die-with-parent --new-session --clearenv`,
private proc/dev/tmp, **49 enumerated verified Nix store paths** read-only,
read-only project `packages`, existing `node_modules`, root package manifest,
fixture and ELF only. No host root, home, `/etc`, host `/tmp`, user state, Nix
socket or writable checkout is mounted. CWD is `/tmp`; the existing fixture
creates a private prefix with spaces and runs its copied ELF outside source,
PATH containing only that prefix. Legacy uses pinned Bun by absolute path;
Blood does not invoke it. The fixture constructs its child environment from
scratch and does **not** inherit the launcher's `LD_LIBRARY_PATH` or credentials.
No unsafe host file target, credential-file experiment or recovery read.

Payload-free `strace -ff` records only socket/socketpair/bind/listen/connect/accept
metadata. The only such calls are namespace setup's AF_UNIX datagram socket and
AF_NETLINK route socket/bind; there are no AF_INET/AF_INET6 sockets, connects,
listens or accepts anywhere in the trace. No read/write/send/recv buffers traced.

One successful fresh optimized **`BLOOD_CPU=generic`** ordinary
`nanosync_cli.main` build, separate artifact, pinned offline project Nix shell,
Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**, Clang **21.1.8**,
Bun **1.4.2**, Python **3.14.7**, Nix **2.35.6**, Linux x86-64. Existing local
node_modules used unchanged; no dependency install/pin/default change. No dev,
explicit target, ELF patch or fallback. The first build preflight stopped because
Nix's host cache was read-only; the second because `/tmp` was read-only. Final
invocation redirects HOME/all XDG to OUT and supplies tmpfs `/tmp`; both failed
logs remain. No guard was disabled and no CLI state existed in those attempts.

ELF **5,409,120 bytes**, SHA-256
`abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a`.
Stripped dynamic ELF64 x86-64 PIE, GNU/Linux ABI note **3.10.0**, GNU ISA property
**x86-64-baseline**, direct GLIBC symbol versions through **2.42**. Bun is dynamic
ELF EXEC, GNU/Linux **3.2.0**, unstripped. Both interpreters are
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
CLI DT_NEEDED: libm, llhttp 9.4, pthread, crypto 3, sqlite3, curl 4, unistring 5,
libc. Full headers/version requirements/RUNPATH/ldd are in `abi.log`; no missing
libraries. The checkout output-lib RUNPATH entry is absent inside runtime; actual
libraries come from captured Nix paths. Compiler version is not an application
release version: no CLI `--version` check or version equivalence is claimed.
This is a **Nix-backed host preview, not a portable release**, pristine guest,
minimum CPU/OS/ABI qualification, or assurance about precompiled dependencies.

### Exact commands and cleanup

From checkout root (choose a new OUT for reproduction):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-cli-legacy-state.XXXXXX)
chmod 700 "$OUT"
mkdir -m 700 "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache" \
 /usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --setenv HOME "$OUT/home" --setenv XDG_CONFIG_HOME "$OUT/config" --setenv XDG_CACHE_HOME "$OUT/cache" \
 --setenv XDG_DATA_HOME "$OUT/data" --setenv XDG_STATE_HOME "$OUT/state" --setenv XDG_RUNTIME_DIR "$OUT/runtime" \
 -- nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync-generic") > "$OUT/build-final.log" 2>&1
nix develop --offline path:./blood-client --command bash -c '
 set -eu
 OUT=$1
 BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
 python3 -c "import ast,pathlib; ast.parse(pathlib.Path(\"blood-client/interop/cli-offline.py\").read_text())"
 { uname -sm; blood --version; clang --version; "$BUN" --version; nix --version; for artifact in "$OUT/nanosync-generic" "$BUN"; do file "$artifact"; readelf -h -l -d -n -V "$artifact"; ldd "$artifact"; done; } > "$OUT/abi.log"
 PYTHON=$(command -v python3)
 printf "%s\n" "$PYTHON" > "$OUT/python-path"
 { printf "%s\n" "${PYTHON%%/bin/*}" "${BUN%%/bin/*}"; ldd "$OUT/nanosync-generic" | grep -oE "/nix/store/[^ /]+"; printf "%s\n" /nix/store/j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib; } | sort -u | xargs nix-store --query --requisites | sort -u > "$OUT/runtime-closure"
 while IFS= read -r store; do nix-store --verify-path "$store"; done < "$OUT/runtime-closure" > "$OUT/closure-verify.log" 2>&1
 python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py --json > "$OUT/hygiene.json"
' bash "$OUT"
umask 077
PYTHON=$(<"$OUT/python-path")
mounts=()
while IFS= read -r store; do mounts+=(--ro-bind "$store" "$store"); done < "$OUT/runtime-closure"
/usr/bin/strace -ff -o "$OUT/network-metadata" -e trace=socket,socketpair,bind,listen,connect,accept,accept4 \
 /usr/bin/bwrap --unshare-all --die-with-parent --new-session --clearenv \
 "${mounts[@]}" --proc /proc --dev /dev --tmpfs /tmp \
 --ro-bind "$PWD/packages" /repo/packages --ro-bind "$PWD/node_modules" /repo/node_modules \
 --ro-bind "$PWD/package.json" /repo/package.json \
 --ro-bind "$PWD/blood-client/interop/cli-offline.py" /repo/blood-client/interop/cli-offline.py \
 --ro-bind "$OUT/nanosync-generic" /input/nanosync-generic \
 --setenv HOME /tmp --setenv PATH /absent --setenv LC_ALL C.UTF-8 \
 --setenv LD_LIBRARY_PATH /nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib:/nix/store/j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib/lib \
 --chdir /tmp -- "$PYTHON" /repo/blood-client/interop/cli-offline.py /input/nanosync-generic "$BUN" --legacy-state \
 > "$OUT/legacy-state.log" 2> "$OUT/legacy-state.stderr"
git diff --exit-code fe20891 -- packages bun.lock package.json
git diff --cached --exit-code
git diff --check
```

Python AST syntax, live exact-envelope/metadata assertions, 49-path store
verification, hygiene execution and source/index/whitespace checks pass. Hygiene
retains the existing nested matrix/dense-line findings; no finding in the new
view helper, no checker-driven refactor. Informational codehygiene **0.5.0 →
0.8.0** notice only; no update/install.

TemporaryDirectory removes server, unread recovery, password input, copied prefix,
HOME/XDG and outside-checkout CWD; private tmpfs is destroyed when bwrap exits.
All subprocesses are joined/reaped. No live owned child, listener, mount or
synthetic server state remains. Only owned compiler scratch is removed:

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" \
 "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
rm -- /tmp/ns-cli-legacy-state-path
```

Inactive ELF, build/ABI/closure/hygiene logs and public-only fixture output plus
payload-free metadata traces remain in OUT for t41; remove that OUT after review.
Not rerun: default CLI matrix, password/selection/PTY fixtures, full Blood/native/
workspace tests, installer/VM or any other milestone. No runtime/server/installer/
default/dependency/pin changes; no cryptographic analysis, other agents, staging,
commit, push or goals. No broader parity blocker waived.

## Bounded forward add-vault compatibility (base b004f6e)

**PASS for this Linux CLI fixture; t41 independently verifies.** This is one
Blood add-vault operation on normally initialized legacy state, followed by
legacy usability without repairs. Not a migration/upgrade, release, hardware,
DB/journal preservation or default-runtime qualification.

Started with a clean worktree at
`b004f6ec842fe4b43cac87d1a1d52f4b0f62f4e0`; local `origin/blood-rewrite` matches.
`git merge --ff-only origin/blood-rewrite` reports already up to date. No fetch
or live remote-freshness claim under this slice's no-network restriction. Read
repo/CLI instructions, `6927bac` read-only handoff evidence and fixture, and the
unchanged legacy create/view callers. `git diff --exit-code fe20891 -- packages
bun.lock package.json` passes. Only `interop/cli-offline.py` and this append change.

### Opt-in, ordinary commands and exact observations

New **`--forward-vault`** reuses the existing creation matrix's exact safe success
checks, `run`, guarded capture-discard failure path, private TemporaryDirectory,
HOME/XDG and copied-prefix native ELF. It uses only the two TERM=dumb success
cases, on one fresh legacy server: ordinary legacy JSON init, legacy human
create, then Blood JSON create. No DB fixture, direct SQL, repair or format
reconstruction. Ordinary `server vaults view` runs in human and JSON forms with
legacy/Blood/legacy **before and after** Blood creation: 12 exact view checks.
The original public identity/name/sequence is retained as the expected record,
not rediscovered from post-create state. Both IDs must be canonical, distinct
UUIDs. The reused recovery filename prefix is `bun` even for the second creator;
commands and safe summaries correctly identify that creator as native Blood.

Inside the private runner, each command uses these arguments (all paths owned,
new, disposable; password contents never passed in argv/env):

```text
server --server-dir <scratch>/bun-server --non-interactive init --password-file <scratch>/synthetic-password --json
server --server-dir <scratch>/bun-server --non-interactive vaults create --name presentation-False-create-dumb --recovery-output <scratch>/bun-False-create-dumb-recovery
server --server-dir <scratch>/bun-server --non-interactive vaults create --name presentation-True-create-dumb --recovery-output <scratch>/bun-True-create-dumb-recovery --json
server --server-dir <scratch>/bun-server --non-interactive vaults view
server --server-dir <scratch>/bun-server --non-interactive vaults view --json
```

Two paired invocations passed (initial and final after line-layout cleanup),
including a **`--legacy-state` rerun each time** because metadata/view helpers
are shared. Default matrix behavior is unchanged. Each mode exits 0 with empty
outer stderr; both create checks pass. `first-*.log` retains the initial public
observation; the following is the **final** forward invocation.

Legacy create stdout is exactly, including final LF; status 0, stderr empty:

```text
Creating vault…
Vault created.
Vault ID: 0ff9163f-8ca4-48bc-88d7-49b6772b3583
Name: presentation-False-create-dumb
```

Blood create stdout is exactly this line plus LF; status 0, stderr empty:

```json
{"ok":true,"code":"OK","data":{"vaultId":"43069492-034a-43ab-be51-f57d49352484","name":"presentation-True-create-dumb"}}
```

All three legacy/Blood/legacy before-create human views are exactly the
following, with final LF, status 0 and empty stderr:

```text
Server vaults
Vaults:
  Record 1:
    Vault ID: 0ff9163f-8ca4-48bc-88d7-49b6772b3583
    Name: presentation-False-create-dumb
    Sequence: 1
```

Their before-create JSON stdout is exactly this line plus LF:

```json
{"ok":true,"code":"OK","data":{"vaults":[{"vaultId":"0ff9163f-8ca4-48bc-88d7-49b6772b3583","name":"presentation-False-create-dumb","sequence":1}]}}
```

All legacy/Blood/legacy after-create human views are exactly, with final LF,
status 0 and empty stderr:

```text
Server vaults
Vaults:
  Record 1:
    Vault ID: 0ff9163f-8ca4-48bc-88d7-49b6772b3583
    Name: presentation-False-create-dumb
    Sequence: 1
  Record 2:
    Vault ID: 43069492-034a-43ab-be51-f57d49352484
    Name: presentation-True-create-dumb
    Sequence: 1
```

Their after-create JSON stdout is exactly this line plus LF:

```json
{"ok":true,"code":"OK","data":{"vaults":[{"vaultId":"0ff9163f-8ca4-48bc-88d7-49b6772b3583","name":"presentation-False-create-dumb","sequence":1},{"vaultId":"43069492-034a-43ab-be51-f57d49352484","name":"presentation-True-create-dumb","sequence":1}]}}
```

**Before/after:** original UUID/name/sequence unchanged, exactly one new distinct
UUID/name at sequence 1, no observed human/JSON view difference between CLIs,
no repair between native create and legacy view. The helper only `lstat`s
metadata.sqlite, pepper.hex, recovery deliveries and password input. All checked
files are owned single-link regular **0600**, server directory owned **0700**.
Device/inode/mode/owner/link count of existing DB, pepper, original recovery and
password are equal across Blood create; protected file metadata is equal across
every view. New recovery is private too. These are metadata assertions, **not
content preservation**. No recovery/DB bytes read, hashed or copied by the
collector; no size/mtime, receipt, encrypted-object or journal snapshot. Ordinary
first-party commands access their own synthetic state. Init output is compared
privately and not logged; child output is never logged before exact validation.
Only constructed allowlisted public success/view bytes and public ELF hashes
are emitted. No auth/crypto analysis or credential/recovery-use tests.

### Offline artifact, isolation and exact reproduction commands

Retained private **0700** OUT: **`/tmp/ns-cli-forward-vault.HAyUW9`**.
`build.sh`, `gates.sh`, `run.sh`, `verify.py` retain the exact executed scratch
commands/checker, not required fixture sources. From checkout root, setup was:

```sh
umask 077
OUT=$(mktemp -d /tmp/ns-cli-forward-vault.XXXXXX)
mkdir -m700 "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache" \
 /usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --setenv HOME "$OUT/home" --setenv XDG_CONFIG_HOME "$OUT/config" --setenv XDG_CACHE_HOME "$OUT/cache" \
 --setenv XDG_DATA_HOME "$OUT/data" --setenv XDG_STATE_HOME "$OUT/state" --setenv XDG_RUNTIME_DIR "$OUT/runtime" \
 -- nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync-generic") > "$OUT/build.log" 2>&1
```

The executed `bash "$OUT/build.sh"` also runs gates behind that same networkless
read-only-host bwrap prefix, using `nix develop --offline path:./blood-client`:
Python AST parse, tool versions, `file`, `readelf -h -l -d -n -V`, `ldd`, public
artifact hashes, runtime closure enumeration/verification and offline codehygiene.
No Blood source changed, so no Blood check/test suite was required for this
fixture-only slice. The ordinary production entry was freshly built once,
optimized **BLOOD_CPU=generic**, with a private Blood store and copied package
cache; no installation, target override, ELF patch or fallback. Final layout-only
fixture cleanup reran gates without rebuilding the unchanged production source.

`run.sh` executes this exact runtime invocation for each mode, using the previous
read-only handoff's narrow 49-path verified Nix store mount approach:

```sh
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=$(<"$OUT/python-path")
mounts=()
while IFS= read -r store; do mounts+=(--ro-bind "$store" "$store"); done < "$OUT/runtime-closure"
for mode in forward-vault legacy-state; do
 /usr/bin/strace -ff -o "$OUT/$mode-network-metadata" -e trace=socket,socketpair,bind,listen,connect,accept,accept4 \
 /usr/bin/bwrap --unshare-all --die-with-parent --new-session --clearenv \
 "${mounts[@]}" --proc /proc --dev /dev --tmpfs /tmp \
 --ro-bind "$PWD/packages" /repo/packages --ro-bind "$PWD/node_modules" /repo/node_modules \
 --ro-bind "$PWD/package.json" /repo/package.json \
 --ro-bind "$PWD/blood-client/interop/cli-offline.py" /repo/blood-client/interop/cli-offline.py \
 --ro-bind "$OUT/nanosync-generic" /input/nanosync-generic \
 --setenv HOME /tmp --setenv PATH /absent --setenv LC_ALL C.UTF-8 \
 --setenv LD_LIBRARY_PATH /nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib:/nix/store/j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib/lib \
 --chdir /tmp -- "$PYTHON" /repo/blood-client/interop/cli-offline.py /input/nanosync-generic "$BUN" "--$mode" \
 > "$OUT/$mode.log" 2> "$OUT/$mode.stderr"
done
```

No writable checkout, host HOME/tmp/etc, user state or Nix socket is exposed to
runtime. The fixture constructs child environments from scratch, does not inherit
LD_LIBRARY_PATH/credentials, uses only copied native CLI on PATH, and runs outside
the checkout in a prefix with spaces. Its safety timeout is unchanged, not a
wall-clock test. No process sleeps or latency assertions. All runtime state is
owned private tmpfs. Payload-free socket metadata traces for all four invocations
contain exactly namespace setup's AF_UNIX datagram socket, AF_NETLINK route socket
and bind (12 calls total). **No AF_INET/AF_INET6 sockets, connects, listens or
accepts.** No read/write/send/recv buffer tracing; no server/daemon/service start.

`abi.log`: Linux x86-64; Blood **0.0.23 #304e45c1**, store **#ce5d0f30**;
Clang **21.1.8**, Bun **1.4.2**, Python **3.14.7**, Nix **2.35.6**. CLI is stripped
dynamic ELF64 x86-64 PIE, GNU/Linux **3.10.0**, ISA **x86-64-baseline**, direct
GLIBC requirements through **2.42**; Bun is unstripped ELF EXEC, GNU/Linux **3.2.0**.
Interpreter for both:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
CLI needs libm, llhttp 9.4, pthread, crypto 3, sqlite3, curl 4, unistring 5, libc;
ldd has no missing library. Checkout output-lib RUNPATH is absent inside runtime;
libraries resolve from verified Nix paths. This is a **Nix-host preview**, not a
portable release, minimum CPU/OS claim, or release-version equivalence.

Fresh CLI SHA-256:
`abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a`
(matches the earlier read-only handoff's generic artifact). Final fixture:
`f25c7b93c02e217291f0a2759a5fbef6fec7e5cb26683a02eeaf502143623231`.
Full ABI/closure/hash/gate logs retained. Codehygiene exits 0; the reused nested
matrix and new checks within it retain nesting/layout findings. Reviewed without
an unrelated matrix refactor; this is not a clean-hygiene claim. No tool update.

### Teardown, gates and limitations

`verify.py` ran with pinned Python in the networkless read-only-host gate runner;
`verification.json` confirms final 12 forward/6 legacy exact public view records,
two safe creates per mode, all four socket-metadata traces restricted to namespace
setup, and no live owned executable in /proc. All fixture subprocesses join via
`run`; TemporaryDirectory removes recovery/password/server/prefix/HOME/XDG and
bwrap destroys private runtime tmpfs. Before/after host fixture-scratch listings
are both empty and unchanged dependency directory metadata matches.

Executed cleanup (only this owned OUT's compiler/cache/HOME/XDG):

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" \
 "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
rm -- /tmp/ns-cli-forward-vault-current
git diff --exit-code fe20891 -- packages bun.lock package.json
git diff --exit-code HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock flake.nix flake.lock
git diff --cached --exit-code
git diff --check
```

All gates pass. Inactive ELF, exact scratch runners, safe public logs, ABI,
closure/hygiene and payload-free metadata traces remain in OUT for t41. No live
owned child, listener or application state remains. Recreate compiler scratch
before rebuilding with retained build.sh; retained run.sh can use the inert ELF
as is. Remove only this exact OUT after independent review. No agents, goals,
staging, commit or push; no runtime/default/dependency/toolchain/host changes.
Not rerun: default CLI matrix, unrelated opt-ins, full workspace/native suites,
PTY, installer, upgrade/release/hardware or non-Linux gates. No broader milestone
or migration/DB/journal-preservation claim and no existing blocker waived.

## Genesis-only vault deletion: legacy and Blood success in separate runs

At `ee2c394`, one offline Linux x86-64 run used separate private, networkless
`bwrap` tmpfs roots and pinned Bun 1.4.2 and Blood 0.0.23. The optimized
`BLOOD_CPU=generic` Blood ELF was `abc826f045cfc8c2c420d03267f8b74d163fa4ab88902135e625464e5fd0b86a`,
a dynamically linked PIE using the captured Nix glibc 2.44 loader. The probe
reused the PTY helper from `interop/cli-offline.py` without running that file's
refusal fixture.

Ordinary legacy initialization and two `server vaults create` calls produced
only the two expected genesis manifest paths. The probe verified that scope
by path, count and stat, without opening object or recovery files. One human
PTY `server --server-dir <owned-root> vaults delete` selected the second vault
with Down+Enter and typed `t41-beta-delete` at the exact-name prompt. It exited
0, reported `Status: deleted` and `Cleanup: pending`. Normal JSON `vaults view`
then listed only the first vault with its original name, UUID and sequence.
This does not verify physical object cleanup.

The Blood run stopped at the setup gate before any vault was created or
deleted. The gate grouped three checks (exact init response, empty public
listing, zero-object inventory) and discarded unvalidated output, so the
failed check and exit status are unknown. This is neither a Blood deletion
failure nor evidence of paired success. All fixture state and children were
removed. Scratch reproduction scripts and safe observations from `bash
build.sh`, `bash gates.sh`, and one `bash run.sh` are retained on `minibox-one`
in `/tmp/ns-cli-delete-success.qizbUa`.

Follow-up at `d10dc36`: the same digest-verified Blood ELF passed one setup-only
invocation, then one fresh deletion invocation. Init and empty listing both
matched exact JSON and exited 0. The old inventory check incorrectly required
`.nanosync-tmp` before the first write: Blood had only an empty private
`objects/` directory at init. The follow-up allowed just that empty layout, and
still required the normal staging directory and one private, single-link
genesis manifest per UUID after creation. Exactly two manifests and no other
object files were present before deletion.

The ordinary Blood human PTY command used `2` + Enter and the same exact name.
It exited 0 with the same target warning and success suffix (including
`Cleanup: pending`, apart from run-specific path/UUID). JSON `vaults view`
matched the one expected survivor, unchanged in name, UUID and sequence.
Both runs removed private state and reaped children. No object, credential or
recovery contents were inspected, and the socket trace showed no IP endpoints,
connect, listen or accept. No product changes or physical cleanup claim.

On `minibox-one`, `/tmp/ns-cli-delete-followup.N2M8r8/run.sh setup` and
`run.sh delete` (invoked via `bash`) each check the ELF digest and run the probe
in a fresh `bwrap --unshare-all --die-with-parent --new-session --clearenv`
sandbox with read-only captured Nix mounts and writable private tmpfs.
`python3 /tmp/ns-cli-delete-followup.N2M8r8/verify.py` verifies the retained
stage results and traces without another runtime invocation. Legacy was not
rerun. Scratch codehygiene could not start because NumPy was absent; no tools
were installed.

## Actual pipe EOF at normal entry — clean `88f853b`, t41 handoff

Started clean at `88f853b24b501ba1e84fa40998d9dc20fc53f980`, equal to cached
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already
up to date. No fetch/public networking or remote-freshness claim. Read
`cli-hidden-pty.py` and the real Ctrl-D evidence introduced at `a4181b8`, plus
`cli-offline.py` noninteractive/suppression checks and both ordinary prompt/secret
callers. The only intervening hidden-runner change adds a default-mode progress
assertion; the Ctrl-D implementation is unchanged. `packages`, `package.json`
and `bun.lock` remain unchanged from `fe20891`.

Only `interop/cli-hidden-pty.py --stdin-eof` and this evidence append change.
Existing defaults, Ctrl-D and SIGTERM modes are not changed or rerun. No runtime,
dependencies, pins, product policy, agents, goals, staging, commit or push changes.
Independent t41 verification is pending, not represented by these author checks.

### Arrangement and bounded slice

Uses the existing copied standalone ELF under a private installed prefix,
constructed environment, absent legacy fallback, disposable HOME/all XDG/CWD,
empty server directories and safe failure diagnostics. Both implementations run
normal CLI entry, with no `--non-interactive`, `TERM=dumb`, helper entry, preload,
or patched oracle:

```text
<BUN> <checkout>/packages/cli/src/main.ts server devices view [--json]
<installed-prefix>/nanosync server devices view [--json]
<BUN> <checkout>/packages/cli/src/main.ts server --server-dir <empty-owned-dir> init [--json]
<installed-prefix>/nanosync server --server-dir <empty-owned-dir> init [--json]
```

`os.pipe()` creates stdin; its write end is closed **before Popen**, with no
writes at all. Parent asserts FIFO type, `isatty=false`, and `read(reader,1)==b''`.
Child pre-exec verifies fd 0 has the same device/inode, `isatty(0/1/2)` equals
`false/true/true`, and `read(0,1)==b''` again. EOF is permanent, not consumed by
these checks. Popen's normal close-fds behavior leaves no pipe writer. No fake
TTY is assigned to stdin. This proves actual EOF at the exec boundary; it does
not claim the CLI itself executes a read syscall. Source gates prompting on
stdin being a TTY, so refusal before reading is expected and observed.

Stdout and stderr attach to **separate real PTY slaves**, allowing exact stream
attribution while both are terminals. Child starts a session and assigns fd 1's
terminal as its controlling terminal; fd 0 remains the EOF pipe. No PTY input,
Ctrl-D byte, fallback answer, password, credential file or real secret is used.
Both full termios snapshots are unchanged after child exit, before harness
restoration/close; finally restores saved attributes on owned terminals even on
failure. The human terminal remains untouched.

JSON is worthwhile here: it checks stderr routing with both output fds terminal
attached, not merely the human stdout route. An all-redirected control is omitted
as duplicate of `cli-offline.py`'s existing DEVNULL/capture-output refusal cases;
that control would not establish the new fd topology.

Pidfd readiness and `waitid(WEXITED|WNOWAIT)` distinguish actual normal completion
from the **5-second safety guard**. A guard would separately log cleanup SIGKILL
and fail as inconclusive, never be labeled a CLI EOF exit. All eight observations
completed without the guard: `CLD_EXITED=1`, status/returncode **2**. Children are
reaped before PTYs are closed. No timing-performance or indefinite-behavior claim.

### Exact safe output and state observations

Both implementations match these complete terminal byte streams (escaped CRLF):

| Case | Human stdout | Human stderr |
| --- | --- | --- |
| visible missing server directory | `Error [INPUT_REQUIRED]: Server directory (--server-dir) is required; supply its flag in scripts\r\n` | empty |
| hidden owner-init missing password | `Error [INPUT_REQUIRED]: Owner password is required; set NANOSYNC_PASSWORD or supply --password-file <file>.\r\n` | empty |

JSON stdout is empty. JSON stderr is exactly the compact envelope below plus
`\r\n`, substituting the corresponding literal message above (without human
`Error [INPUT_REQUIRED]: ` prefix or line ending):

```json
{"ok":false,"code":"INPUT_REQUIRED","message":"<message>","exitCode":2}
```

Every complete stream is asserted, so no prompt label/render, progress line,
INTERRUPTED result or other output was observed. There is no secret-bearing
transcript to sanitize. Each empty server directory remains entirely empty,
including no metadata/owner setup. HOME/all XDG/CWD remain empty after each
invocation, and installed prefix contains only the copied ELF. This is observed
filesystem nonmutation in these owned locations, not a universal syscall/no-write
claim. Cache is disabled only in the test-child environment using the existing
`BUN_RUNTIME_TRANSPILER_CACHE_PATH=0` convention. Pre-existing node_modules is
used unchanged, not installed or removed. No server run, listener, daemon,
authentication, service or personal application state is used.

This is **not** the `a4181b8` raw-key result: native canonical VEOF handling and
Bun raw `04` clean-abort observations remain separate. Here no prompt is entered;
both real CLIs refuse non-TTY stdin even though output terminals are capable.
No conclusion about an already-active prompt's EOF handling follows.

### Reproduction, artifacts and cleanup

Private OUT: **`/tmp/ns-cli-stdin-eof.0Q44SE`** (0700). Fresh isolated Blood DB,
network-disabled build and runs, existing pinned local Nix shell/lock files:

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
OUT=$(mktemp -d /tmp/ns-cli-stdin-eof.XXXXXX)
/usr/bin/bwrap --unshare-net --bind / / --dev-bind /dev /dev --proc /proc \
  --chdir "$PWD/blood-client" /usr/bin/env BLOOD_OFFLINE=1 BLOOD_DAEMON=0 \
  "$NIX" develop --offline path:. --command blood --db "$OUT/store" \
  build nanosync_cli.main -o "$OUT/nanosync"
/usr/bin/bwrap --unshare-net --bind / / --dev-bind /dev /dev --proc /proc \
  "$NIX" develop --offline path:./blood-client --command python3 \
  blood-client/interop/cli-hidden-pty.py "$OUT/nanosync" "$BUN" --stdin-eof
```

Linux x86-64; Blood **0.0.23 #304e45c1**, store vintage **ce5d0f30**; Bun **1.4.2**.
ELF is stripped x86-64 PIE, dynamically linked with Nix glibc 2.44-25 loader;
`abi.log` records exact interpreter and resolved libraries (not a portable release).
Fresh ELF SHA-256:
`9499ab4151f3bbfabbedddc039ba38140c5f5b45edb01b045e57f1c196a7321e`.
Bun SHA-256:
`ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.

First probe and final post-wrap rerun each passed **8** observations. AST parse,
scoped codehygiene JSON (exit 0), oracle/product/lock/index unchanged checks and
`git diff --check` pass. Wrapped new dense lines; existing-file hygiene findings
outside touched code remain. Preview hygiene 0.5.0 advertises 0.8.0; no update.

Retain only inactive ELF and safe `build.log`, `stdin-eof.log`,
`stdin-eof-final.log`, `abi.log`, hygiene logs and `cleanup.log` in OUT for t41.
Both logged fixture roots are gone; all owned children are reaped. Private compiler
store and temporary OUT pointer removed; pre-existing dependencies preserved.
Remove only this owned OUT after independent review. No active probe is left.
Not rerun: full/default offline matrix, specialized key/signal PTYs, Blood
check/lint/tests, installer, other platforms or wider CLI/server suites. This
bounded fixture/evidence result does not close broader parity or prompt-EOF work.

## Ordinary vault-create hidden confirmation Ctrl-C at clean `67abfae`

**Four cases passed, and t41 independently reran all four plus the 12 owner-init checks.**
Started clean at `67abfae796a0151616d0f53b9ef621aba7da52aa`. Executed
`git fetch origin blood-rewrite`, then `git merge --ff-only origin/blood-rewrite`
(already up to date); HEAD equals the freshly fetched tracking branch. Read the
checklist's open prompt gate, `cli-hidden-pty.py`, hidden owner-init evidence,
forward add-vault and genesis-only deletion evidence, existing setup fixtures,
both normal create/init callers, provisioning/ownership and prompt helpers.

`git diff --quiet fe20891 -- packages bun.lock package.json` passes: the ordinary
legacy oracle is this checkout's unchanged `packages/cli/src/main.ts`, not an
installed legacy release. Its Git blob is
`c9087cc00e597cf41fa99dd4bfaa2e32fbd06a93`; `bun.lock` is
`659b4f5a14f8a4549631e779982b5712797e0715`, identical to `fe20891`.
No dependencies were installed, removed or updated; existing node_modules was
read-only during runtime. Only the opt-in fixture, this evidence and checklist
change. No product/prompt/style/runtime/default/pin changes, host services,
mobile, agents, goals, staging, commit or push.

### Command and prerequisite gate

Actual options are `server vaults create --name <name> [--recovery-output <file>]`
plus common/server-directory flags. **Omit `--recovery-output`** to reach the real
hidden recovery-key acknowledgement; this is not an owner-password prompt.
Both human and JSON normal entry reach the same label:
`Retype vault recovery key to confirm you saved it`. No prerequisite divergence
was observed, so all four cancellation cases ran; no helper prompt substitution.

New opt-in `interop/cli-hidden-pty.py CLI BUN --vault-cancel` reuses its existing
PTY/session/controlling-terminal runner, copied-prefix ELF, sanitized errors,
disclosure self-check and disposable HOME/XDG/CWD. The only shared PTY additions
are an in-memory answer callback for synthetic genesis setup and key-03 observation
for the existing pidfd/waitid exit check. Other mode defaults remain unchanged.

Setup invokes ordinary **legacy** commands, in a private template directory:

```text
<BUN> <repo>/packages/cli/src/main.ts server --server-dir <template> init --json
<BUN> <repo>/packages/cli/src/main.ts server --server-dir <template> vaults create --name existing-genesis --json
```

Init's synthetic random password exists only in memory and is sent twice over
the hidden controlling PTY. No password argv/env/input file/log. Genesis creation
captures its generated synthetic recovery delivery only in memory, validates its
display shape and answers the hidden confirmation over that same PTY. Neither
raw output nor the recovery value is retained/logged, even on failure. Exact init
JSON and successful genesis identity/name are checked privately. All setup termios
snapshots restore. No real secrets or personal state are used.

A fresh private filesystem copy of the closed legacy template is made for **each**
implementation/output mode: four disjoint server roots, one existing genesis vault
each. These are requested disposable state copies, not retained database backups.
Before/after each case, both real CLIs run `server --server-dir <copy> vaults view
--json --non-interactive` and `server --server-dir <copy> admin storage --json
--non-interactive`; their successful JSON data must agree. A failed paired public
state prerequisite stops the fixture, without speculative cancellation attribution.

The cancellation command is exactly:

```text
<BUN> <repo>/packages/cli/src/main.ts server --server-dir <copy> vaults create --name cancelled-addition [--json]
<copied prefix with spaces>/bin/nanosync server --server-dir <other-copy> vaults create --name cancelled-addition [--json]
```

No `--yes`, `--non-interactive`, recovery output, password option or environment
secret bypasses the tested prompt. Native PATH contains only the copied ELF;
legacy fallback points to `/absent/legacy-nanosync`. Children run outside the
checkout with a constructed environment, `TERM=xterm-256color`, `NO_COLOR=1`,
and `BUN_RUNTIME_TRANSPILER_CACHE_PATH=0`.

### Exact observations and preservation boundary

Before writing the exact PTY byte **03**, the runner observes the confirmation
label **and both ECHO/ECHONL disabled**. No synthetic `send_signal(SIGINT)`, Enter,
recovery answer or EOF is sent in the cancellation cases. Pidfd readiness and
`waitid(WEXITED|WNOWAIT)` report **CLD_EXITED=1, status 130**, then normal child
reaping reports returncode **130** in all four cases: not signal death or a guard's
cleanup result. Full `tcgetattr` arrays equal the saved arrays before any harness
cleanup; changed attribute indices are empty. Sixty-second limits are finite hang
guards only; no sleeps, latency assertions or inferred readiness delays.

| Mode, independently for legacy and Blood | Exact terminal error suffix | Other output |
| --- | --- | --- |
| Human | `Error [INTERRUPTED]: User force closed the prompt with SIGINT\r\n` | stdout PTY; piped stderr empty |
| JSON | `{"ok":false,"code":"INTERRUPTED","message":"User force closed the prompt with SIGINT","exitCode":130}\r\n` | stderr PTY; piped stdout empty |

Both piped captures are empty in all four cases. Error suffixes are constructed
and compared exactly, not emitted from unvalidated captured bytes. Recovery
explanation/delivery and decorated prompt bytes are captured/discarded, not logged
or compared as presentation parity. The fixture also checks the setup password
absent from every captured stream. The generated recovery key is intentionally
shown by the CLI in its private synthetic PTY: no false claim that it is absent.

The final run's existing vault is `8e3bff92-deff-4551-bce7-1b631511ad5b`,
`existing-genesis`, sequence **1**, unchanged after each cancellation. Both CLIs'
public storage result remains exactly:

```json
{"total":1,"unchecked":1,"verified":0,"missing":0,"corrupt":0,"ciphertextBytes":396}
```

Read-only SQLite (`mode=ro`, `PRAGMA query_only=ON`) additionally projects only
`object_catalog(vault_id,object_id,object_type,ciphertext_length,integrity_status)`
and `server_state(vault_id,current_head_revision_id,current_sequence)`, ordered
by public IDs. Exactly one manifest/catalog row and one sequence-1 head remain.
No credential columns, verifier/pepper/recovery values or DB-content hashes are
selected. SHA-256 of just the public vault/storage/catalog/head projection is
**`1a2344db18553fd033b13324ac08710f874d30172ab09a1755fe58709a1a8a74`**
before/after all four final cases. This is not a hash of the database or secrets.
The one existing object path/inode/size/mtime also remains equal per case; no object
bytes are opened/hashed by the collector. No extra object, public vault, catalog
row or head appears. `.nanosync-tmp` is empty and `.sync-owner*` absent at every
pre/post state observation; HOME/all XDG/CWD stay empty.

**Not whole-directory/receipt nonmutation:** both create implementations save a
prepared encrypted creation receipt before delivering recovery. Cancellation is
before publication, not before receipt preparation. The copied template's
`owner-creation.json` can be replaced; it is not an ownership/storage stage. No
receipt contents are read by the collector, and no receipt/DB/journal-byte or
ciphertext-byte preservation, retry/recovery or secure-erasure claim is made.

### Pinned build, runtime isolation and reproduction

Private **0700** OUT: **`/tmp/ns-cli-vault-cancel.h8V5xz`**. One fresh optimized
ordinary `nanosync_cli.main` build, `BLOOD_CPU=generic`, offline pinned Blood
**0.0.23 #304e45c1**, store vintage **ce5d0f30**, isolated Blood store and copied
package cache. Bun **1.4.2**, Python **3.14.7**. No dependency installation,
tool updates or patched entry points. Build command from checkout root (use a
fresh OUT and recreate compiler/cache directories for a new build):

```sh
umask 077
OUT=$(mktemp -d /tmp/ns-cli-vault-cancel.XXXXXX)
mkdir -m700 "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache" \
 /usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --setenv HOME "$OUT/home" --setenv XDG_CONFIG_HOME "$OUT/config" --setenv XDG_CACHE_HOME "$OUT/cache" \
 --setenv XDG_DATA_HOME "$OUT/data" --setenv XDG_STATE_HOME "$OUT/state" --setenv XDG_RUNTIME_DIR "$OUT/runtime" \
 -- nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") > "$OUT/build.log" 2>&1
```

Fresh ELF SHA-256:
`a95b53f02a47249860a0f03a8aeedc0fff7ee3208e3358fd52f3ca3711661f5e`.
Fixture SHA-256:
`c05aeb06a4568273f59f760eb61d75efcca00a8146dd453aef2314b943b3ad9f`.
Linux x86-64 stripped dynamic PIE, GNU/Linux **3.10.0** annotation,
**x86-64-baseline** ISA note, direct GLIBC requirements through **2.42**;
interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`abi.log` retains full `file`, `readelf -h -l -d -n -V`, `ldd` and artifact hashes.
Direct dependencies: libm, llhttp 9.4, pthread, crypto 3, sqlite3, curl 4,
unistring 5, libc, all resolved. The ELF's checkout output-lib RUNPATH is absent
inside runtime, which resolves captured Nix paths instead. This is a copied-prefix
**Nix-host preview**, not an installed release, portable artifact, CPU floor or
GC-retention qualification.

`runtime-roots` is the unique `/nix/store/<root>` paths from CLI/Bun `ldd`, pinned
Bun/Python and gcc-lib roots. `nix path-info --offline -r` produces the **49-path**
`runtime-closure`; `nix store verify --offline --no-trust` passes. Retained executed
`run.sh` takes a log label and optionally `owner-init`, and runs this exact bounded
runtime arrangement (`mounts` has `--ro-bind "$store" "$store"` for each closure
path; normal `mode=(--vault-cancel)`, regression `mode=()`):

```sh
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
/usr/bin/strace -ff -o "$OUT/$label-network" -e trace=socket,socketpair,bind,listen,connect,accept,accept4 \
 /usr/bin/bwrap --unshare-all --die-with-parent --new-session --clearenv \
 "${mounts[@]}" --proc /proc --dev /dev --tmpfs /tmp \
 --ro-bind "$PWD/packages" /repo/packages --ro-bind "$PWD/node_modules" /repo/node_modules \
 --ro-bind "$PWD/package.json" /repo/package.json \
 --ro-bind "$PWD/blood-client/interop/cli-hidden-pty.py" /repo/blood-client/interop/cli-hidden-pty.py \
 --ro-bind "$OUT/nanosync" /input/nanosync \
 --setenv HOME /tmp --setenv PATH /absent --setenv LC_ALL C.UTF-8 \
 --setenv LD_LIBRARY_PATH /nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib:/nix/store/j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib/lib \
 --chdir /tmp -- "$PYTHON" /repo/blood-client/interop/cli-hidden-pty.py /input/nanosync "$BUN" "${mode[@]}" \
 > "$OUT/$label.log" 2> "$OUT/$label.stderr"
```

No writable checkout, host HOME/tmp/etc, user state or Nix socket is exposed at
runtime. Socket metadata traces contain **only three bwrap namespace-setup calls
per invocation**: AF_UNIX datagram socket, AF_NETLINK route socket and its bind.
No IP socket, connect/listen/accept or application network activity; no payload
tracing, server run, daemon or service launch.

### Verification and teardown

| Check | Result / retained log |
| --- | --- |
| Initial new mode | 4 cases pass; `vault-cancel.log`, empty outer stderr |
| Public-digest follow-up | 4 fresh cases pass; `vault-cancel-public-digest.log`, empty outer stderr |
| Final new mode with explicit read-only DB close | 4 fresh cases pass; `vault-cancel-final.log`, empty outer stderr |
| Existing default hidden owner-init regression | 12 cases pass; `owner-init-regression.log`, empty outer stderr |
| AST, final codehygiene invocation | Pass/exit 0; `hygiene-final.json`; no new-function findings, existing matrix findings remain |
| Source/locks/index/whitespace | Protected packages + locks unchanged, unstaged only; `cleanup.log` |
| Report/socket/owned-process checker | Pass; executed `verify.py`, `verification.json` |

The initial new-mode run passed all state/termios assertions. Before the final
fresh run, wrapped a new long assertion and excluded per-copy inode metadata from
the *reported digest* so that it hashes only the intended common public projection.
Object metadata remains in the unchanged-before/after assertion; no expectation
was weakened. A final fresh invocation also verifies explicit closing of the
collector's read-only SQLite connection, rather than relying on CPython refcount
cleanup. The prior final-labelled logs/traces were renamed `vault-cancel-public-digest*`
and retained, not counted twice. An initial ABI collector called bare `bun` outside PATH and printed
command-not-found while continuing; corrected final `abi.log` uses absolute pinned
Bun and `bash -eu`, with all commands successful. No missing tool was installed or
substituted. Codehygiene 0.5.0 advertises 0.8.0; no update performed.

All PTY/subprocess children are waited/reaped (kill/wait only in failure cleanup);
TemporaryDirectory removes template/copies, successful synthetic credential state,
receipts, HOME/XDG/CWD and copied prefix. Namespace exit destroys private tmpfs.
The separate checker validates expected reports, empty outer stderr, three allowed
setup socket calls per run, absent logged scratch and no surviving owned executable.
No raw streams, synthetic password/recovery files or usable fixture state remain.
Removed only this run's compiler/cache/HOME/XDG and temporary OUT pointer:

```sh
bash "$OUT/run.sh" vault-cancel-final
bash "$OUT/run.sh" owner-init-regression owner-init
"$PYTHON" "$OUT/verify.py" "$OUT" > "$OUT/verification.json"
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
rm -- /tmp/ns-cli-vault-cancel-current
git diff --quiet fe20891 -- packages bun.lock package.json
git diff --exit-code HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock flake.nix flake.lock
git diff --cached --exit-code
git diff --check
```

Only the inactive ELF, runner/checker scripts, safe summaries, ABI, closure, hygiene and payload-free metadata logs remained in OUT for review. t41 verified the ELF and fixture hashes and reran `bash "$OUT/run.sh" t41-vault-cancel-final` and `bash "$OUT/run.sh" t41-owner-init-regression owner-init`. The same report/trace checker scoped to those two labels passed: all 16 cases, empty outer stderr, only the three namespace setup socket calls per run, no scratch or live owned executable. The coordinator then removed only `/tmp/ns-cli-vault-cancel.h8V5xz` and checked its absence. Existing dependencies
preserved. Not rerun: other key/signal/EOF modes, full CLI/workspace suites, Blood
check/lint/tests (no Blood source changes), release/installer, other platforms or
mobile. No active-prompt EOF or installed-release proof, general cancellation,
receipt recovery/retry or wider parity gate closure is claimed.

## Reciprocal interactive prepared-creation retry at clean `d45074f`

**Four original cancellation checks, two reciprocal retries and 12 default
owner-init checks passed. t41 independently reran both modes and verified cleanup.** Started clean
at `d45074f1f0dcb0eda4223d3c9f1a839513ffd260`; `git fetch origin blood-rewrite`
and `git merge --ff-only origin/blood-rewrite` reported already up to date, with
HEAD matching the fetched tracking ref. Read the preceding cancellation evidence,
fixture and both normal interactive callers (`packages/cli/src/main.ts`,
`local-provision.ts`, `blood-client/cli/server.blood` and `provision.blood`).
Legacy source and locks remain unchanged against `fe20891`.

Only `interop/cli-hidden-pty.py`, this evidence and the checklist change. No
production/crypto implementation, dependencies, pins, defaults, tools, host,
release, mobile or real-data changes; no agents, goals, staging, commit or push.

### Bounded extension and prerequisites

`--vault-cancel` retains **all four** legacy/Blood × human/JSON actual Ctrl-C
checks, including exact error suffix, CLD_EXITED/status 130, hidden readiness,
full termios restoration, paired public views and full staged public-state /
object-metadata equality. It finishes those assertions first. It then reuses
only the two **JSON** cancelled copies, without copying/editing/deleting their
prepared receipt or manufacturing another interrupted state:

1. Legacy interactive prepare + actual PTY byte 03 → new Blood CLI process.
2. Blood interactive prepare + actual PTY byte 03 → new legacy CLI process.

Both callers save `prepared` before recovery delivery and refuse a different
name while not complete. The collector does **not** read/decode/hash the receipt
or query its phase: prepared-state attribution is from those source paths plus
the observed hidden confirmation cancellation, not receipt-content inspection.
The already reaped preparer is never resumed. Retry is ordinary CLI restart on
the same synthetic server root, not a daemon/service/host reboot.

For each reciprocal direction, the **first** new command is:

```text
<retry CLI> server --server-dir <same-cancelled-copy> vaults create --json --name different-addition
```

No `--non-interactive`, `--yes`, recovery-output option, credential file or
secret environment/argv is used. Real controlling PTYs satisfy the ordinary
interactive prerequisite even though the refusal needs no input. Both return
2 with restored terminal, empty piped stdout/stderr and exact terminal JSON:

```json
{"ok":false,"code":"OPERATION_FAILED","message":"Another vault creation uses this recovery delivery; retry its name or select a new output file","exitCode":2}
```

The PTY suffix includes CRLF. No recovery prompt/delivery precedes this exact
refusal. Both CLIs' `vaults view` and `admin storage` data still agree; the entire
public vault/storage/catalog/head projection and path/inode/size/mtime inventory
must equal the original pre-cancellation snapshot. Only then run:

```text
<retry CLI> server --server-dir <same-cancelled-copy> vaults create --json --name cancelled-addition
```

The same existing `terminal()` runner observes the normal acknowledgement label
and ECHO/ECHONL off, extracts that **retry invocation's** synthetic recovery
delivery in memory and writes it back over the hidden PTY. No alternate delivery
path or product behavior change. Exit 0, restored terminal, empty piped stderr
and exact success-envelope field sets are required. All captures stay in memory
and are discarded, including on failure; diagnostics remain fixed safe labels.
No password/recovery value, recovery digest, receipt contents or raw PTY trace is
logged, hashed into evidence, placed in argv/env or retained as an artifact.
The fixture creates no credential input/output file. Normal disposable synthetic
server metadata/receipt state is removed with its private tmpfs.

**Recovery continuity is not tested or inferred.** Both inspected source paths
can generate fresh material for an interactive prepared retry. The fixture only
acknowledges the value actually delivered by the successful new invocation;
it does not retain/compare the cancelled and retry values, even via digests.
The existing cancellation digest still covers only the public projection, not
any receipt/recovery/database bytes. No cancelled UUID is recovered from a
receipt or claimed to survive.

A refusal/public-view/readiness prerequisite failure stops at its fixed safe
phase label; there is no recovery repair, fallback, repeated retry or weakened
expectation. No such prerequisite failed in this run.

### Observed final state

Original synthetic vault in this run:
`aeb52bcd-2b43-4b61-a57d-5324395c8f7c`, `existing-genesis`, sequence **1**.

| Actual preparer → normal retry | Added public vault UUID | Name / sequence |
| --- | --- | --- |
| Legacy → Blood | `2cfd23e0-4a72-4ef1-a7b7-28ca9489c0ce` | `cancelled-addition` / **1** |
| Blood → legacy | `473d517b-6233-447c-9313-48a0781ca7f8` | `cancelled-addition` / **1** |

Each separate final root has exactly the original plus **one** added genesis
vault: returned UUID has canonical v4 shape and equals the public-view added
UUID; no `different-addition` exists. Both real CLIs' public data agree. Exactly
two manifest catalog rows, two sequence-1 heads and two object files exist; the
new catalog/head belong to the returned UUID and its catalog status is unchecked.
All original vault fields, catalog/head rows and manifest path/inode/size/mtime
remain present unchanged. The new catalog ciphertext length accounts exactly
for the public storage increment. Both roots finish with:

```json
{"total":2,"unchecked":2,"verified":0,"missing":0,"corrupt":0,"ciphertextBytes":792}
```

`.nanosync-tmp` stays empty and `.sync-owner*` absent at every public-state gate;
HOME/XDG/CWD and copied prefix retain their previous emptiness/inventory checks.
The generalized public-state helper defaults to one genesis, preserving the
original staged no-mutation assertions; only final retry inspection asks for two.
Human cancellation copies remain unchanged; retry success is **JSON-only**.
This is not a receipt-byte, ciphertext-byte, decryptability, secure-erasure,
recovery-continuity, delivered/complete-receipt retry or broader retry-matrix
claim. No parity gate closes.

### Exact build, tools, ABI and isolated commands

Private **0700** retained OUT: **`/tmp/ns-cli-vault-retry.8mtWlZ`**. Fresh optimized
generic `nanosync_cli.main`, pinned Blood **0.0.23 #304e45c1**, existing package
cache/store vintage **ce5d0f30**, Bun **1.4.2**, Python **3.14.7**. Exact build
from checkout root (separate compiler DB/cache, no tool installation):

```sh
umask 077
OUT=$(mktemp -d /tmp/ns-cli-vault-retry.XXXXXX)
printf '%s\n' "$OUT" > /tmp/ns-cli-vault-retry-current
mkdir -m700 "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache" \
 /usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --setenv HOME "$OUT/home" --setenv XDG_CONFIG_HOME "$OUT/config" --setenv XDG_CACHE_HOME "$OUT/cache" \
 --setenv XDG_DATA_HOME "$OUT/data" --setenv XDG_STATE_HOME "$OUT/state" --setenv XDG_RUNTIME_DIR "$OUT/runtime" \
 -- nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") > "$OUT/build.log" 2>&1
```

Fresh ELF SHA-256:
`a95b53f02a47249860a0f03a8aeedc0fff7ee3208e3358fd52f3ca3711661f5e`;
fixture SHA-256:
`e0870679e1c23ecb1c689f3f54af9c28897a1b6308c3d380c3da5e9285e0081d`.
`abi.log` collects `file`, `readelf -h -l -d -n -V`, `ldd`, hashes and exact tool
versions, all successfully. Linux x86-64 stripped dynamic PIE; GNU/Linux 3.10.0
annotation, x86-64-baseline ISA note, direct GLIBC symbols through **2.42**.
Interpreter is
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Direct dependencies remain libm, llhttp 9.4, pthread, crypto 3, sqlite3, curl 4,
unistring 5 and libc, all resolved. Checkout output-lib RUNPATH is unavailable
inside runtime; captured Nix libraries resolve instead. This is a copied-prefix
**Nix-host Linux preview**, not portable/release/minimum-CPU or ABI qualification.

Closure preparation exactly as executed:

```sh
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
NIX=/nix/var/nix/profiles/default/bin/nix
{ ldd "$OUT/nanosync"; ldd "$BUN"; printf '%s\n' "$BUN" "$PYTHON" /nix/store/j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib; } |
 grep -oE '/nix/store/[^/ ]+' | sort -u > "$OUT/runtime-roots"
"$NIX" path-info --offline -r $(<"$OUT/runtime-roots") | sort -u > "$OUT/runtime-closure"
"$NIX" store verify --offline --no-trust $(<"$OUT/runtime-closure") > "$OUT/store-verify.log" 2>&1
```

All **49** closure paths verified. Retained `run.sh` derives OUT from its own
path, uses `set -euo pipefail`, the exact Bun/Python paths above, checkout
`/home/firesquid/worktrees/nanosync/parity-cli`, and the preceding section's
identical bwrap recipe: each closure path read-only, private proc/dev/tmp,
read-only `/repo/packages`, node_modules/package.json/fixture and `/input/nanosync`,
`--unshare-all --die-with-parent --new-session --clearenv`, HOME `/tmp`, PATH
`/absent`, LC_ALL `C.UTF-8`, identical explicit glibc/gcc `LD_LIBRARY_PATH`, cwd
`/tmp`. Fixture again copies the ELF to `installed prefix with spaces/bin`, runs
outside the checkout, sanitizes children and disables legacy fallback. No host
HOME/tmp/etc, writable checkout, Nix socket, server/daemon or service is exposed.

The same socket-**metadata only** strace selector is used, never read/write,
exec/environment or PTY payload tracing. Runner adds the outer hang guard
`/usr/bin/timeout --signal=TERM --kill-after=10s 300s` before strace; per-prompt
60-second guards remain safety limits, not latency assertions. Exact invocations:

```sh
bash "$OUT/run.sh" vault-retry
bash "$OUT/run.sh" owner-init-regression owner-init
"$PYTHON" "$OUT/verify.py" "$OUT" > "$OUT/verification.json"
"$PYTHON" -c 'import ast,pathlib; ast.parse(pathlib.Path("blood-client/interop/cli-hidden-pty.py").read_text())'
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-hidden-pty.py --json > "$OUT/hygiene.json"
```

Both runtime calls exited 0 with empty outer stderr. `verify.py` checks four
cancellations, reciprocal direction/count/final summaries, 12 owner-init cases,
ELF hash, absent scratch/traced owned PIDs and exactly three namespace setup
socket calls per invocation (AF_UNIX datagram, AF_NETLINK route, its bind).
No application socket/connect/listen/accept call occurred. The two retries are
assert-based real-command regression checks, not timing tests. AST/whitespace
pass; codehygiene 0.5.0 finds no touched-function squiggles, only pre-existing
matrix findings. Its advertised 0.8.0 update was not installed. No fixture or
product failures required corrections or expectation changes in this run.

### Cleanup and t41 handoff

All children reaped, private synthetic template/copies/receipts/server credentials,
HOME/XDG/CWD and copied prefix removed by `TemporaryDirectory`; namespace exit
destroys tmpfs. Executed checker confirms scratch and every traced owned PID
absent. Compiler/cache/HOME/XDG and temporary pointer removed with:

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
rm -- /tmp/ns-cli-vault-retry-current
git diff --quiet fe20891 -- packages bun.lock package.json
git diff --exit-code HEAD -- blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock flake.nix flake.lock
git diff --cached --exit-code
git diff --check
```

Only inactive ELF, runner/checker, ABI/closure/build/hygiene metadata and safe
validated summaries/socket metadata remained in OUT for t41; no usable fixture state, raw PTY trace, receipt or credential file. t41 verified the binary and fixture hashes, reran `bash "$OUT/run.sh" t41-vault-retry` and `bash "$OUT/run.sh" t41-owner-init owner-init`, then ran `"$PYTHON" "$OUT/verify.py" "$OUT" t41-vault-retry t41-owner-init`. All 18 observations passed with empty stderr, only namespace setup socket calls, and no surviving fixture scratch or traced process. The coordinator removed only this OUT and checked its absence. Not rerun: other EOF/key/signal
modes, whole suites, Blood check/lint/tests (no Blood changes), installed release,
other platforms or mobile. No broader recovery/retry or parity-gate closure.

## Populated vault deletion at clean `1b62ff4`

Started clean at `1b62ff4` (`Distinguish active prompt input hangup from pre-launch
EOF`). Read the CLI automation/deletion/storage documentation, earlier
noninteractive refusal checks and the genesis-only deletion evidence above.
Only `interop/real-server.ts`, new `interop/cli-vault-delete.ts`, the README and
this evidence change. No product mismatch was found or product code changed.

### Scope and real population

The dedicated `--cli-vault-delete-only` opt-in takes the **normal CLI ELF**,
not an interop/server-preview binary; it does not run the default replica suite.
It reuses the real-server fixture's ephemeral loopback port helper and existing
`initializeServerOwner`, `runServer`, enrollment/unlock and `HttpRemote` APIs.
Normal Bun CLI creation provisions exactly two named vaults, `populated-selected`
and `survivor`, with protected recovery-file delivery. Enrollment submits a real
request, approves it through the existing local owner operation and resumes it;
no token, authority, ciphertext, ledger or catalog rows are fabricated.

This is the existing **Bun-compatible metadata schema v6 and vault-scoped
object layout**, not a pre-v6 migration or old unnamed `singleton=1` object-path
experiment. The old bootstrap-only vault is unnamed and unavailable to normal
CLI selection, so the opt-in deliberately uses ordinary named provisioning
rather than patching its metadata. Both implementations receive separate
stopped, compatible copies of the same template.

The selected vault gets a real encrypted `fixture.txt` chunk and ordinary
`HttpRemote.publish` upload/advance from genesis sequence 1 to sequence **2**,
with an actual parent edge and committed manifest. Normal head retrieval and
chunk download verify that seed before shutdown. Its catalog has **three**
objects: genesis manifest, chunk, non-genesis manifest; the survivor stays at
sequence **1**, with one genesis manifest. No recovery material or object bytes
are printed or retained outside the disposable runtime namespace.

The fixture awaits `runServer.stop()`, verifies loopback connection refusal and
absence of `.sync-owner`, **then** copies the store and invokes destructive
commands. The copied Blood ELF lives under `installed prefix with spaces/bin`,
with a CWD outside the checkout, sanitized environment, PATH containing only
that prefix and legacy fallback explicitly unavailable. Bun is invoked by its
absolute pinned path against unchanged CLI source; it is the oracle, not a
Blood runtime dependency. No personal state is mounted into runtime.

### Observed comparison

For **both** implementations, exact command stdout/stderr and status assertions
pass. `$SELECTED` and `$SURVIVOR` below stand for disposable UUIDs; `$ROOT` is a
separate private store per implementation. Every invocation adds
`--non-interactive`; `$CLI` is either the copied ELF or pinned Bun plus main.ts.

```sh
$CLI server --server-dir "$ROOT" vaults delete --vault "$SELECTED" --json --yes --non-interactive
# exit 2; empty stdout; warning then INPUT_REQUIRED on stderr
$CLI server --server-dir "$ROOT" vaults delete --vault "$SELECTED" --json --confirm-delete "$SURVIVOR" --non-interactive
# exit 2; empty stdout; warning then INVALID_INPUT on stderr
$CLI server --server-dir "$ROOT" vaults delete --vault "$SELECTED" --json --force --non-interactive
# exit 2; empty stdout; INVALID_INPUT unknown option '--force', no deletion warning
$CLI server --server-dir "$ROOT" vaults delete --vault "$SELECTED" --json --confirm-delete "$SELECTED" --non-interactive
# exit 0; exact success below on stdout; only permanent-deletion warning on stderr
$CLI server --server-dir "$ROOT" vaults view --json --non-interactive
$CLI server --server-dir "$ROOT" vaults view --non-interactive
```

The missing-confirmation error is exactly
`--confirm-delete <same vault UUID> is required in scripts; --yes/--force cannot authorize deletion`;
the wrong-confirmation error is exactly
`--confirm-delete must equal --vault UUID`. `--force` is actually **unsupported**
for this command, not an accepted override. The fixture checks each refusal
leaves all inspected state unchanged. No PTY or confirmation bypass was needed;
this does not extend the earlier exact-name PTY evidence to populated stores.

Exact machine success (UUID redacted) is one newline-terminated stdout document:

```json
{"ok":true,"code":"OK","data":{"vaultId":"<SELECTED>","status":"deleted","cleanup":"pending"}}
```

JSON-mode stderr is exactly the ordinary unprefixed `PERMANENT deletion: ...`
warning, with run-specific root/name/UUID and the existing backup/offline-client
warning; no success result appears there. Both human and JSON views list only
`survivor`, with its original UUID/name and sequence 1. The human result is
compared with the existing ordinary formatter, not a custom interpretation.

Read-only SQLite inspection before/after checks both vaults' persisted
name/head/sequence, catalog object IDs/types/lengths, accepted revision IDs and
manifest IDs, parent edges, revision references, recovery-wrap presence, migration
ledger, deletion marker and local deletion audit. It never selects key/wrap
contents or opens ciphertext files for this inspection. Catalogued files are
`lstat` checked as private single-link regular files of catalogued length.
After success, **all those original rows and all four catalogued files remain**;
only the selected vault's pending tombstone and one server-local `vault.deleted`
audit observation are added among inspected records. The survivor is unchanged.
Views do not advance cleanup. This proves logical tombstoning/visibility and
**pending** cleanup, not metadata reclamation, object-content byte equality,
secure erasure, physical object GC or cleanup completion. In particular the
selected chunk file is **left present**, not removed, at the observation boundary.

### Pinned build, ABI and exact isolated proof

Private retained OUT: `/tmp/ns-cli-populated-delete.fzXSo1` (0700).
Blood **0.0.23 #304e45c1**, package/store vintage **ce5d0f30**, Bun **1.4.2**,
Linux x86-64. Fresh optimized `BLOOD_CPU=generic` ordinary `nanosync_cli.main`:

- ELF: `d3708bf76eb648b7a1db3e22a42692bdba133c314e77e7a7d46d10afd2e7e612`
- `real-server.ts`: `086cb003c1487fe5e72105dd0c6905cfaf27d9551db66ab74e4f44791e10482a`
- `cli-vault-delete.ts`: `5997ec692b448955618de1a6c684ee4d387585b369f6a410ceb08625167f6c6c`

`abi.log` records file/readelf/ldd and exact versions. Stripped dynamic PIE,
x86-64-baseline ISA note, Linux 3.10.0 ABI note, GLIBC symbols through **2.42**,
loader `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Direct libraries are libm, llhttp 9.4, pthread, crypto 3, sqlite3, curl 4,
unistring 5 and libc; all resolve to captured Nix paths. The runtime explicit
glibc/gcc library path replaces unavailable checkout build-library RUNPATHs.
This remains a Nix-host copied-prefix Linux preview, not a portable release,
minimum CPU/ABI qualification or installer test. `final-hashes`/`fixture.sha256`
are authoritative for final fixture hashes (ABI collection preceded final
fixture-only assertion edits).

Exact build preparation from checkout root, using cached dependencies only:

```sh
umask 077
OUT=$(mktemp -d /tmp/ns-cli-populated-delete.XXXXXX)
mkdir -m700 "$OUT"/{home,config,cache,data,state,runtime}
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache" \
 /usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --setenv HOME "$OUT/home" --setenv XDG_CONFIG_HOME "$OUT/config" --setenv XDG_CACHE_HOME "$OUT/cache" \
 --setenv XDG_DATA_HOME "$OUT/data" --setenv XDG_STATE_HOME "$OUT/state" --setenv XDG_RUNTIME_DIR "$OUT/runtime" \
 -- nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
```

Retained `build.sh` implements that command; `build.sh check cli` and
`build.sh lint cli` replace only the final Blood arguments. Both exit **0**;
lint reports the existing `nanosync_cli.choose` unused-`std.Malformed` advice.
No Blood files were changed and no native/full test suites were run.

Closure preparation used:

```sh
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
NIX=/nix/var/nix/profiles/default/bin/nix
{ ldd "$OUT/nanosync"; ldd "$BUN"; printf '%s\n' "$BUN" /nix/store/j7qx4s4mr17j1wqgvqdzj33lmrnzb387-gcc-16.2.0-lib; } |
 grep -oE '/nix/store/[^/ ]+' | sort -u > "$OUT/runtime-roots"
"$NIX" path-info --offline -r $(<"$OUT/runtime-roots") | sort -u > "$OUT/runtime-closure"
"$NIX" store verify --offline --no-trust $(<"$OUT/runtime-closure") > "$OUT/store-verify.log" 2>&1
bash "$OUT/run.sh" final
"$PYTHON" "$OUT/verify.py" final > "$OUT/final.verification.json"
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --module preserve --moduleResolution bundler --target esnext --types bun --skipLibCheck --allowImportingTsExtensions blood-client/interop/cli-vault-delete.ts blood-client/interop/real-server.ts
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-vault-delete.ts blood-client/interop/real-server.ts --json
```

All **22** runtime closure paths verify. Retained `run.sh` checks artifact and
fixture digests, mounts that closure and this checkout read-only at `/repo`,
mounts only the ELF at `/input/nanosync`, and uses private proc/dev/tmp plus
`bwrap --unshare-all --die-with-parent --new-session --clearenv`. HOME `/tmp`,
PATH `/absent`, cwd `/tmp`, LC_ALL `C.UTF-8`, explicit captured glibc/gcc
`LD_LIBRARY_PATH`. There is no host HOME/tmp/etc or writable checkout mount.
The inner command is exactly:

```sh
<BUN> /repo/blood-client/interop/real-server.ts /input/nanosync --cli-vault-delete-only
```

An outer 300-second timeout is a hang safety guard, not a timing assertion.
Strace is restricted to `socket,bind,connect,listen,accept,accept4,getsockname,getpeername,shutdown`;
no read/write, HTTP/PTY payload, argv/environment or secret tracing.
The final proof exits 0. Its safe stderr is exactly six public enrollment
instruction/status lines, not unexpected CLI stderr; CLI streams are separately
captured/asserted inside the fixture. Verifier checks both safe summaries,
all traced IP addresses **127.0.0.1 only**, scratch-removal sentinel and absence
of **142** traced host process/thread IDs. Every ordinary command is awaited;
the server releases ownership/listener before deletion and all fixture roots,
keys, recovery files and copied executables are removed in `finally` and by
namespace destruction. No application state or owned child remains.

Two initial fixture-development failures were not product failures: `runServer`
rejects port 0 (fixed by reusing the existing free-port helper), and the first
expectation treated `--force` as accepted (it is unknown in both CLIs). A
subsequent successful development pass preceded final assertion tightening;
`final` is the completed final-digest proof. No failures were hidden by relaxing
confirmation, stream, persisted-state or cleanup expectations. Typechecking,
whitespace and codehygiene execution pass. Hygiene 0.5.0 still flags long exact
SQL/protocol/assertion lines; they are not a clean structural-lint claim. Its
advertised 0.8.0 update was not installed.

### Teardown and independent replay handoff

Only compiler scratch/cache/HOME/XDG from this run are removed after checks:

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" "$OUT/cache" "$OUT/data" "$OUT/state" "$OUT/runtime"
rm -- /tmp/ns-cli-populated-delete-current
git diff --quiet 1b62ff4 -- packages bun.lock package.json blood-client/cli blood-client/flake.nix blood-client/flake.lock blood-client/package.lock flake.nix flake.lock
git diff --cached --exit-code
git diff --check
```

Retain only inert ELF, scripts, digest/ABI/closure/check logs, safe observations
and socket metadata in this exact OUT for coordinator review. Independent
coordinator replay passed independently once: both exact stream pairs, all retained files, pending cleanup, loopback-only traffic and teardown. The commands used were:

```sh
OUT=/tmp/ns-cli-populated-delete.fzXSo1
bash "$OUT/run.sh" coordinator
/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 "$OUT/verify.py" coordinator
# To reproduce after cleanup, rebuild into fresh OUT and restore the replay scripts
# and runtime-closure from .cache/cli-populated-delete-1b62ff4 on minibox-one.
# The coordinator removed the original OUT, including its binaries and traces.
```

No personal-state testing, dependency installation/update, agent, host/mobile
runtime, crypto research, persistent goal, commit, staging or push. Not run:
PTY on populated stores, physical cleanup/GC, legacy singleton migration,
whole suites, other platforms, installer/release qualification or broader
parity gates. No physical object-GC parity claim is made.

## Cross-implementation physical deletion attempt at clean `4499d1c` — blocked

Started clean at `4499d1c`, extending the paired populated fixture from
`e10d34c`. **No completed physical-cleanup proof and no runtime mismatch are
established.** The attempted harness extension failed twice in its read-only
observer; stopped at the one-correction/rerun limit. The coordinator independently checked the retained fixture and ELF hashes, safe failure summaries, and clean tracked runtime/fixture diff; no coordinator runtime replay was run against the failing candidate. The tracked fixture was restored
exactly to `4499d1c`, preserving the prior working opt-in and its pending-state
claims. Only this evidence changes. The unshipped final candidate is retained at
`.cache/cli-cross-cleanup-4499d1c/cli-vault-delete.candidate.ts`, SHA-256
`7b08e168a000937145aef7dfcc3e111862de605a0c4d4197d8330589322c03d1`.

### Intended boundary and actual gap

The candidate retained the existing exact confirmation/refusal/success streams,
status checks, pending tombstone/audit and unchanged stored-state assertions. It
added ciphertext hashes and attempted normal **opposite** CLI `server run` on
each independent stopped legacy-format copy: copied Blood local deletion → Bun
normal server; Bun local deletion → copied Blood normal server. Execution order
remained Blood deletion first. Neither attempt reached a completed paired
summary; the Bun-deletion → Blood-server branch was not reached.

The planned positive barriers were the ordinary JSON-mode listening diagnostic,
HTTP `/v1/health` 200 with exact body, and a read-only SQLite `cleanup_state =
'complete'` query driven by directory filesystem notifications. A 60-second
internal guard and 300-second outer timeout were failure guards only, not
latency assertions. No sleeps or fabricated state transitions were used.

The first run (`focused`) exited 1 at candidate observer line 81. Its generic
`read-only cleanup observation failed` error discarded the underlying exception;
there is **no recorded SQLite error code**. The callback was permitted to query
during startup. The sole correction deferred querying until ordinary readiness
and successful HTTP health, followed immediately by a state read so an earlier
completion would not be lost. The corrected run (`fixed`) also exited 1 in that
callback, now line 83. This second callback failure was after the health barrier,
but the handler did not record whether it occurred during cleanup or shutdown.
Neither timeout fired; its error string merely appeared in Bun's source excerpt.
No additional runtime attempt, diagnostic rerun or second fix was made.

Thus the precise blocker is an insufficiently diagnosed live read-only observer,
not demonstrated cleanup incompatibility. The candidate's final physical/path,
metadata, survivor, durable tombstone/audit, HTTP and graceful-stop assertion
group did not complete. Do not infer pending or complete database state at the
failure, infer a specific SQLite locking error, or claim successful SIGTERM
streams/listener release from these runs. Future work must preserve and safely
classify the original observer error and its phase before choosing a correction.

Source inspection agrees on the intended semantics in
`packages/server-core/src/maintenance.ts`,
`packages/server-metadata/src/maintenance.ts` and
`blood-client/server-storage/maintenance.blood`: remove selected scoped object
files, catalog, history/parent/reference rows, wraps, uploads, creation and
scoped idempotency records; retain a cleared `server_state` identity row plus
complete tombstone and deletion audit. The candidate encoded those checks,
survivor full-row digests and ciphertext hashes, and per-copy survivor inode,
device, owner, mode, link count, size, mtime and birthtime preservation. Authorized
head checks targeted deleted 410 and survivor 200, without printing credentials.
These remain **unverified candidate assertions**, not observations. This is
current compatible v6 metadata/vault-scoped layout interoperability, not a
historical release/schema migration, secure erasure or general GC qualification.

### Focused offline preparation and bounded isolated attempts

Owned 0700 OUT was `/tmp/ns-cli-cross-cleanup.C9OWYI`. Reused the preceding
populated-deletion `build.sh` and `run.sh` verbatim in that fresh OUT, with fresh
copied package cache, private compiler store and HOME/XDG directories. The exact
build, shell paths, `BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic`, closure,
ABI and bwrap commands are those in the preceding section; no pin/dependency
change or installation. Executed once each:

```sh
bash "$OUT/build.sh" > "$OUT/build.log" 2>&1
bash "$OUT/build.sh" check cli > "$OUT/check.log" 2>&1
bash "$OUT/build.sh" lint cli > "$OUT/lint.log" 2>&1
# Strict tsc argv and offline hygiene argv are exactly those above, on the candidate.
# Refresh artifact.sha256 and fixture.sha256 after each candidate edit.
bash "$OUT/run.sh" focused   # exit 1
# Only observer-readiness correction; strict tsc repeated, fixture digest refreshed.
bash "$OUT/run.sh" fixed     # exit 1; STOP, no coordinator replay
```

Build/check/lint and both strict TypeScript checks passed. Final offline hygiene
execution exited 0; inherited dense SQL/assertion and matrix/layout findings are
not a clean structural-lint claim. No Blood source changed or Blood tests/broad
suites ran. Fresh ordinary ELF SHA-256 was
`d3708bf76eb648b7a1db3e22a42692bdba133c314e77e7a7d46d10afd2e7e612`.
`file`, `readelf -h -l -d -n`, and `ldd` recorded x86-64 dynamic PIE, the preceding
Nix glibc interpreter and no unresolved libraries; the same 22-path offline
runtime closure verified. This is a copied-prefix Nix Linux artifact, not release
or portability qualification.

Both attempts used actual `bwrap --unshare-all` network/PID isolation, private
proc/dev/tmp, read-only closure/repository/ELF, empty environment, absent fallback
and no personal HOME. Socket-only strace found IPv4 **127.0.0.1 only**, **80**
traced process/thread IDs in each attempt, and **zero** of those IDs alive after
each command returned. No fixture scratch directory existed on host `/tmp`.
Private namespace destruction removes its disposable stores and listeners even
on failure. This establishes failure teardown, not normal graceful-stop parity.
No application database, recovery files, token or ciphertext survived runtime.

Retained inert preparation/ABI/typecheck/hygiene/closure logs and exact executed
scripts and filtered failure summaries under `.cache/cli-cross-cleanup-4499d1c`. The coordinator removed the exact private OUT, including ELF and socket captures, after verifying its digest. The executed fixture digest identifies the archived
candidate, **not** the restored tracked fixture: do not run archived `run.sh`
as though its candidate hashes still describe HEAD. It fails its digest gate
rather than silently replaying a different fixture. No green replay is handed
off. Safe numeric failure/teardown summaries are retained without raw child
streams. Removed only owned compiler scratch as follows:

```sh
find "$OUT/pkg-cache" "$OUT/store" -type d -exec chmod u+w {} +
rm -rf -- "$OUT/pkg-cache" "$OUT/store" "$OUT/home" "$OUT/config" "$OUT/cache" \
  "$OUT/data" "$OUT/state" "$OUT/runtime"
# Verify each listed path absent; remove this run's /tmp pointer and raw child streams.
git diff --quiet 4499d1c -- blood-client/interop/cli-vault-delete.ts blood-client/interop/real-server.ts packages blood-client/cli bun.lock package.json blood-client/flake.nix blood-client/flake.lock blood-client/package.lock flake.nix flake.lock
git diff --cached --exit-code
git diff --check
```

No runtime fix, default change, dependency/crypto work, agent, commit, push, goal,
host/mobile runtime or broad suite. Physical cleanup, unchanged survivor,
durable audit/tombstone and opposite-server normal shutdown remain open evidence
gates; prior populated logical deletion/pending-state evidence is unchanged.

## Cross-implementation physical deletion at clean `40405d3` — completed

Resumed from clean `40405d3`. Reused the archived candidate from
`.cache/cli-cross-cleanup-4499d1c/cli-vault-delete.candidate.ts` without changing
that archive or its historical metadata. Only the opt-in fixture
`interop/cli-vault-delete.ts` and this evidence change; no server/runtime,
Blood source, dependency, crypto, host/mobile, agent, goal, commit or push work.

### Removal barrier, normal join, stopped-store proof

Removed the live SQLite callback entirely. Before starting the opposite normal
CLI server, the fixture validates the selected scoped catalogued files and
prearms filesystem watches beside their containing directories and beside the
selected-vault subtree. It watches all three known selected objects' parents,
not database/WAL activity or a single assumed notification filename. Every event
rechecks all expected paths. Existing path components must be real directories,
and existing leaves single-link regular files; symlinks and unsafe types fail.
Only **ENOENT inside the expected selected-vault scope** counts as absence.
Permission, ENOTDIR and other errors do not count. Missing ancestors outside
that scope fail. The isolated disposable store has no external writer.

Ordinary exact listening stderr and HTTP health 200 with exact
`{protocolVersion:1,status:"ok"}` are independent positive readiness barriers.
An immediate path check after health handles removals completed before the
notification was consumed. Notifications plus synchronous checks, not sleeps
or repeated SQLite queries, release the removal barrier. In-runtime self-checks
cover present leaf, already-removed leaf, missing subtree, unsafe dangling
symlink and out-of-scope refusal. The 60-second internal and 300-second outer
guards are failure containment, not performance tests.

File absence is **not** cleanup completion. Following removal, independent
ordinary authorized `/v1/head` reads require deleted 410 with exact public
`VAULT_DELETED` body and survivor 200 with its exact original revision/sequence
and `status:"head"`. The implementations' existing public error messages differ
(`Request failed` versus `Vault is permanently deleted`); each exact body is
asserted, without printing credentials or responses. Then send **SIGTERM**,
await exit **0**, drain and compare exact stopped JSON stdout and listening-only
stderr, require listener ECONNREFUSED and absent `.sync-owner`. Legacy
`packages/cli/src/server.ts` stop awaits its server-owned `cleanupFlight`;
Blood `server-storage/server.blood` owns cleanup synchronously before its next
ingress/stop boundary. No forced-kill path can produce a successful fixture.
This does not claim SIGTERM was delivered at a particular in-flight statement.

Only **after that stopped boundary**, open read-only SQLite and inspect:

- complete selected tombstone; original deletion timestamp and entire local
  deletion audit unchanged;
- selected name/head/sequence cleared but server-state vault identity retained;
- selected catalog, revisions, parent/reference rows and recovery wraps removed;
  upload/creation rows and both scoped idempotency operation families absent;
- all three known selected object paths safely ENOENT, including the genuinely
  committed ordinary seq-2 chunk and its two manifest objects;
- unrelated survivor ciphertext SHA-256/length and per-copy device, inode, owner,
  mode, link count, size, mtime and birthtime unchanged;
- survivor full metadata rows unchanged, including catalog integrity **status**.
  The ordinary periodic scanner is permitted to refresh
  `integrity_checked_at_ms`; only that operational timestamp is excluded from
  the catalog digest. No other catalog column is excluded.

Both copied legacy-format, current-v6, vault-scoped stores pass: **Blood local
delete → ordinary Bun/legacy server**, then **Bun/legacy local delete → ordinary
Blood server**. Each starts from its own stopped populated template copy. The
original genuine seq-2 publish/readback, exact `--yes`/wrong-confirmation refusal,
unsupported `--force`, exact matching-UUID success/warning streams, survivor-only
JSON/human views, pending tombstone/audit and unchanged pre-cleanup files/metadata
proofs remain intact. No synthetic complete state or direct maintenance call.

### Pinned preparation, bounded correction and verification

Fresh private 0700 OUT: `/tmp/ns-cli-cross-cleanup-40405d3.Y1Fnkm` (removed after
verification). Reused archived `build.sh`, `run.sh`, runtime roots and closure
verbatim into this new OUT, with a fresh copied cached package directory,
private compiler store and HOME/XDG. Exact commands/pins are in the preceding
sections and retained scripts. Blood **0.0.23 #304e45c1**, Bun **1.4.2**,
`BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic`; no downloads or installation.

Executed fresh normal `build nanosync_cli.main`, `check cli`, `lint cli`, strict
TypeScript on `cli-vault-delete.ts` and `real-server.ts`, file/readelf/ldd ABI
inspection and offline verification of all **22** runtime closure paths. All
passed; lint retains the preexisting unused-`std.Malformed` advice. ABI remains
the preceding Nix-glibc x86-64 dynamic PIE, with no unresolved libraries. Offline
codehygiene 0.5.0 executed successfully but reports dense SQL/assertion lines and
nested fixture structure; not a clean structural-lint claim. Its 0.8.0 update
notice was not acted upon.

`run.sh focused` exited **0** with both complete summaries, but the inherited
library enrollment helper emitted six verification-instruction lines (443 bytes)
to captured stderr. No raw streams were displayed or retained. Used the **one
allowed harness-fix retry** solely to capture those diagnostics in memory using
the existing `CliOutput`/`withOutput` context (assert six messages, then discard),
plus fixture indentation. No product behavior or proof expectation was relaxed.
Strict TypeScript/hygiene and fixture digests were refreshed. `run.sh fixed`
exited **0**, exact paired public summary plus scratch-removal sentinel and
**zero stderr bytes**. No further runtime attempt or independent replay.
Failures in the fixture are emitted only as fixed allowlisted
`{pass,phase,code}` classifications; arbitrary errors/assertion details and raw
child streams are not printed. The first run's safe disposition is
`focused / diagnostic-output / RETRY_REDACTION_REQUIRED`, not a product failure.

Both passes used archived `bwrap --unshare-all` net/PID isolation, private
proc/dev/tmp, read-only repository/closure/ELF, empty environment, CLI-only PATH
and absent fallback, with no personal HOME or application state. Socket-only
strace excludes payload/argv/environment. The retained-evidence verifier labeled
**t41** ran **once** on `fixed`: exact paired summary, opposite-server identities,
all fixed proof fields, empty stderr, digest-gate record, scratch sentinel,
**127.0.0.1 only**, **166** traced host process/thread IDs all absent, and no host
fixture scratch. The first run's 166 trace IDs were separately checked absent
before its raw captures were removed. t41 here is the local retained-evidence
verification label, not an agent or an independently rerun runtime.

Final executed digests:

```text
ordinary CLI ELF     d3708bf76eb648b7a1db3e22a42692bdba133c314e77e7a7d46d10afd2e7e612
cli-vault-delete.ts  877f4b34b40d7292be2bcc7396a8fec47fe6281ae6a86c2b2473cf947d37e718
real-server.ts       6164141d980ef3b896b7ecd5de20799af429f83a47ebe4bbc7c3e055a8ac22ef
```

After that single t41 verification, source review found the hang timer was
created before the synchronous prearm safety assertions. Moved its creation
immediately after those assertions, still before watcher/server startup and
inside the same cleanup lifetime, so a preflight refusal cannot leave a later
unhandled timer rejection. This is a final guard-ordering-only correction;
strict TypeScript and offline hygiene were rerun, **not** a third runtime or a
second t41 verification. The executed snapshot/digest above is preserved as
`cli-vault-delete.executed.ts`; final tracked-source SHA-256 is
`2f7f2293b692f691b0f840f419744d91cf8bf8bda835b86be1dd743654033423`
(`final-source.sha256`). The paired runtime proof covers the executed snapshot;
the final timer-ordering delta was then covered by the independent coordinator replay. From a fresh private OUT, the coordinator copied `build.sh`, `run.sh`, `verify.py`, `runtime-closure` and `runtime-roots` from the recorded archive, rebuilt the normal CLI with copied package cache, regenerated both digest manifests and ran `bash "$OUT/run.sh" coordinator` once. The pinned verifier confirmed both exact stream pairs, three selected files removed, the one survivor file retained, offline complete state after SIGTERM, loopback-only traffic, 166 absent traced tasks, and scratch cleanup. The coordinator removed its fresh OUT; only `coordinator.verification.json` was retained with the safe archive.

New inert preparation/ABI/check/typecheck/hygiene logs, scripts, closure/digests,
final fixed-label public summary and safe verification summaries are retained in
`.cache/cli-cross-cleanup-40405d3/`. Historical archives are unchanged. Removed
the exact owned OUT, including executable, compiler store/cache/HOME/XDG, raw
initial enrollment diagnostics and socket captures; no runtime keys, recovery
files, ciphertext, application database or owned child remains. Rebuilding for
replay requires a new private OUT and regenerated artifact/fixture manifests,
not blind use of the historical absolute-path digest manifest. Final whitespace,
unstaged scope and unchanged runtime/dependency checks passed.

Scope: actual opposite-server physical deletion of this authorized populated
vault on current compatible v6 metadata and vault-scoped objects. Empty
upload/creation/idempotency leftovers are absence checks, not populated-session
cleanup coverage. Not secure erasure, general unreferenced-object GC/retention,
legacy singleton layout/schema migration, historical release compatibility,
minimum CPU/ABI portability, installer/release qualification, broad suites,
PTY/host/mobile or other-platform qualification. No default/release gate is
changed by this opt-in proof.
