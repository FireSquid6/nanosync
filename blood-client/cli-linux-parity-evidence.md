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
| Job ISO parsing | Tested ordinary minute/second ISO local/Z/offset forms agree. Blood refuses Bun-normalized `2026-02-30T09:00:00Z`; general Date.parse strings, `24:00`, compact offsets and broader legacy grammar remain missing/uncertified. |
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

Final tracked-tree scope: this report, the checklist evidence link, and the new offline
fixture only. No CLI checkbox was checked. Parent reviews and integrates independently.
