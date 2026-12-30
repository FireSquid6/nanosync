# Bounded server-admin report progress slice

## Base and scope

Started clean at `c090f664c2ee8ae6f7299369bf12a68764f8fcef`, already equal to
local `origin/blood-rewrite`; no merge/rebase/fetch was needed or performed.
Read the actual `fe20891:packages/cli/src/main.ts` admin loop (lines 185–191),
`server.ts:localAdminReport`, `output.ts:CliOutput.progress`, and current
`cli/server.blood`, `cli/output.blood` and report dispatch/storage code.
The protected `packages` oracle and `bun.lock` remain byte-identical to `fe20891`.

Only production change: `progress("Preparing server report…", input.machine)?`
immediately before `owner_call(directory, action)` in the shared server-admin
branch. Uses the existing helper, including its I/O error propagation, JSON
suppression and capable-TTY suppression. No spinner, helper, validation, report
body, local operation, runtime/storage/API, server milestone, native code,
default, dependency, pin or installer change. All five validated admin report
names reach that branch; runtime verification deliberately exercises only
`storage` and `diagnostics`, not scan or extra report commands.

Added only opt-in `interop/cli-offline.py --server-reports`, reusing its installed
prefix, private HOME/XDG, ordinary-command runner, PTY helper and scratch cleanup.
No default harness branch was changed. No agents, goals, staging, commit or push.
Independent verification by t41 remains outstanding.

## Offline verification

Private OUT: `/tmp/ns-cli-admin-report.Lf7JUS` (0700). Retained inactive ELF,
`build.sh`, `verify.sh`, sanitized `reports.log`, gate/hygiene/ABI/cleanup logs.
Pinned Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**; Bun **1.4.2**;
locked `blood-client` Nix shell. Private copied package cache/store/HOME/XDG,
`BLOOD_OFFLINE=1`, `BLOOD_DAEMON=0`. No fetch or install.

Exact outer invocations from checkout root (OUT exported):

```sh
OUT=/tmp/ns-cli-admin-report.Lf7JUS
export OUT
NIX=/nix/var/nix/profiles/default/bin/nix
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev --tmpfs /tmp \
  --bind "$OUT" "$OUT" --setenv OUT "$OUT" bash "$OUT/build.sh"
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --proc /proc --dev /dev --tmpfs /tmp --bind "$OUT" "$OUT" \
  bash "$OUT/verify.sh"
```

Build script exports private HOME/all XDG/TMPDIR and copied package cache, then
runs from `blood-client` (each output retained in its named log):

```sh
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
"$BLOOD" --db "$OUT/store" test cli/server_tests.blood
"$BLOOD" --db "$OUT/store" check cli
"$BLOOD" --db "$OUT/store" lint cli
"$BLOOD" --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Results: **4 passed**, 0 failed/skipped/refused; check passed; **0 lint findings**;
ordinary build passed. Final runtime command in `verify.sh`:

```sh
/usr/bin/env -i TMPDIR="$OUT/tmp" HOME=/absent PATH=/absent TERM=dumb TZ=UTC \
  /usr/bin/python3 blood-client/interop/cli-offline.py "$OUT/nanosync" \
  /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun --server-reports
```

Each implementation runs ordinary `server init --server-dir <owned-directory>
--non-interactive --password-file <synthetic-input> --json` for fixture setup.
Directories/input are 0700/0600. Empty `objects` is created during fixture setup.
No recovery material or stored credentials were read/printed; only a known
synthetic input was written. The test then runs, separately for Bun and native:

```text
server admin storage --server-dir <owned-directory> --non-interactive
server admin storage --server-dir <owned-directory> --non-interactive --json
server admin diagnostics --server-dir <owned-directory> --non-interactive
server admin diagnostics --server-dir <owned-directory> --non-interactive --json
```

**8 ordinary report invocations passed**, all exit 0 and empty stderr:
- Human stdout: exactly one `Preparing server report…\n` prefix, followed by the
  exact principal body; no other progress/ANSI output.
- JSON stdout: exactly the compact success envelope and final newline, no progress.
- Principal bodies **match exactly**, without normalization: storage has all six
  counters zero; diagnostics has those same storage counters, four zero retention
  counters, and GC potential/eligible/pending zero with `graceMs:86400000`.
  No out-of-scope report-body difference was found or changed on these fixtures.
- **2 additional native capable-TTY** human runs (`TERM=xterm-256color`) produce
  only the same principal bodies with PTY CRLF, no progress; stderr empty.

App runtime was network-disabled with private PID namespace, read-only host
filesystem and only OUT writable. No listener/server-run, enrollment, scan,
services or real user state. Subprocess timeouts are hang guards, not timing
assertions; no sleeps/retries. In-memory Python syntax compilation passed.
Offline codehygiene JSON passed with **no touched-line findings** after wrapping
two long lines; unrelated existing harness findings were not refactored.

## ABI and teardown

ELF SHA-256: `f146e187be9e9ed1a3c86cf1ad4d162baa13d5bdb5ba14bba99c7c6d64b3e1c6`.
Bun SHA-256: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
Linux x86_64, Clang **21.1.8**, dynamically linked ELF64 PIE, stripped,
GNU/Linux **3.10.0**. Interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`file`, `readelf -h -l`, `ldd`, `clang --version`, and `sha256sum` evidence retained;
no missing libraries. **Nix-host verification only, not portable ABI certification.**

All children waited; owned server/input/prefix/HOME/XDG scratch removed by the
harness. Final runtime check found no fixture scratch or other direct shell
children; private namespaces exited. Host `/proc/*/exe` inspection found no
executable under this OUT live. Removed only this run's copied package cache,
store, HOME/XDG and tmp; retained inactive ELF, inert scripts and sanitized logs.
`cleanup-runtime.log` and `cleanup.log` record teardown. Historical OUTs untouched.

`git diff --check`, empty index, protected-oracle equality and unchanged runtime,
progress helper, native code, manifest/lock/flake paths all passed. Broader suites,
other reports, nonempty state, legacy spinner animation and other platforms were
not exercised; no claims beyond this bounded presentation slice.

## Remaining normal reports — bounded offline verification at 4ded549

Started clean at `4ded54905311f522b73014ca93f4b2fb1aac629f`, equal to the
local `origin/blood-rewrite` ref. `git merge --ff-only origin/blood-rewrite`
reported **Already up to date**. No fetch/network was performed, so this is
local-ref equality, not an independently refreshed remote-head claim.
Read the preceding evidence, current `interop/cli-offline.py --server-reports`,
legacy `main.ts` admin loop, `server.ts:localAdminReport`, `output.ts:progress`,
`human-results.ts`, `server-core/src/maintenance.ts`, and Blood
`cli/server.blood`, `cli/output.blood`, storage dispatch and maintenance code.

Only the opt-in report fixture and this evidence changed. Added
`retention-dry-run`, `gc-dry-run`, and `scan` to its existing paired human/JSON
matrix, retaining storage/diagnostics and extending the existing native
capable-TTY check to all five. Source/runtime, expected production behavior,
dependencies, defaults, locks, native code, services and other milestones are
unchanged. No agents, goal changes, staging, commit or push. **t41's independent
verification remains outstanding.**

### Fixture and exact presentation contract

Each implementation initializes its own mode-0700 disposable server directory
using the existing synthetic mode-0600 password input. No stored credential,
pepper, recovery material or real-user database content was inspected or logged.
Before each report group, the fixture enforces at most **32 filesystem entries**,
at most **4 MiB of regular-file bytes**, no symlinks, no object files, and zero
`object_catalog`, `revisions`, and `gc_candidates` rows. Those three counts use
SQLite `mode=ro` plus `PRAGMA query_only=ON`; no credential columns are queried.
Scan executes only on this empty owned catalog, with no objects to inspect or
integrity rows to update. No collect/prune/delete operation is invoked.

An initial guard rejected the legacy handler's normal empty staging directory
following storage. Source inspection confirmed storage initialization creates
that directory. The guard now allows directories but no files beneath objects;
no report expectation or runtime behavior was relaxed. A subsequent verification
wrapper cleanup assertion also encountered the compiler's private publish-lock
directory: final runtime scratch is separate from build TMPDIR. Both are removed
by final cleanup. No unsafe output or oversized fixture was encountered.

Final successful invocation: **20 ordinary report commands**, all exit 0 with
empty stderr, plus **5 native capable-TTY human commands**:

```text
server admin <report> --server-dir <implementation-owned-directory> --non-interactive
server admin <report> --server-dir <implementation-owned-directory> --non-interactive --json
# report, in order: storage, retention-dry-run, gc-dry-run, scan, diagnostics
```

Each human stdout has exactly one `Preparing server report…\n` prefix and the
exact expected body, with no ANSI/other output. JSON is exactly the compact
success envelope plus one newline, without progress on either stream. Native
`TERM=xterm-256color` PTYs produce only the same bodies with CRLF and no progress;
legacy spinner animation remains outside scope.

The added empty-fixture bodies are exactly:

```text
Retention dry run (no changes made)
Selected: 0
Protected: 0
Not selected: 0
Deletable revisions: 0
```

```text
Garbage collection dry run (no changes made)
Potential: 0
Eligible: 0
Pending: 0
Grace ms: 86400000
```

```text
Integrity scan batch
Cursor:
Done: true
Counts:
  Verified: 0
  Missing: 0
  Corrupt: 0
```

The scan `Cursor:` line ends in one space before newline (not rendered in the
block above); the byte expectation is `b"Cursor: \n"`. JSON data is exactly
`{"selected":0,"protected":0,"notSelected":0,"deletableRevisions":0}`,
`{"potential":0,"eligible":0,"pending":0,"graceMs":86400000}`, and
`{"cursor":"","done":true,"counts":{"verified":0,"missing":0,"corrupt":0}}`,
respectively, preserving key order. Storage/diagnostics expectations are unchanged.
All five Bun/native human and JSON pairs also compare byte-for-byte in the final
sanitized log. **No normalization, timestamps, implementation-specific body
allowance or equality-manufacturing runtime change.** This says nothing about
nonempty state, retention policy correctness or real integrity work.

### Pinned build, commands and ABI

Private retained OUT: `/tmp/ns-cli-admin-report-complete.3aNF5r` (0700).
Retained `build.sh`, `verify.sh`, `cleanup.sh`, sanitized `reports.log`, build/gate,
hygiene, ABI and cleanup logs; inactive ELF only. Pinned Blood **0.0.23
#304e45c1**, store vintage **#ce5d0f30**, Bun **1.4.2**, Clang **21.1.8**.
Locked `blood-client` Nix shell; copied only the 75 MiB package cache into private
OUT, fresh private store/HOME/all XDG/TMPDIR; `BLOOD_OFFLINE=1`, `BLOOD_DAEMON=0`.
No fetch/install or mutable shared-cache/store writes.

Exact outer commands from checkout root (scripts retained at that OUT):

```sh
export OUT=/tmp/ns-cli-admin-report-complete.3aNF5r
NIX=/nix/var/nix/profiles/default/bin/nix
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev --tmpfs /tmp \
  --bind "$OUT" "$OUT" --setenv OUT "$OUT" bash "$OUT/build.sh" \
  > "$OUT/shell.log" 2>&1
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --proc /proc --dev /dev --tmpfs /tmp --bind "$OUT" "$OUT" \
  --setenv OUT "$OUT" bash "$OUT/verify.sh" > "$OUT/verify-shell.log" 2>&1
```

`build.sh` sets private HOME/XDG/TMPDIR and copied `BLOOD_PKG_CACHE`, then runs
from `blood-client` (each command captured separately):

```sh
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
"$BLOOD" --db "$OUT/store" test cli/server_tests.blood
"$BLOOD" --db "$OUT/store" check cli
"$BLOOD" --db "$OUT/store" lint cli
"$BLOOD" --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Results: **4 picked/executed/passed, 0 failed/skipped/refused**, check passed,
**0 lint findings**, ordinary build passed. Final runtime invocation inside the
network-disabled/private-PID/read-only-root sandbox (only OUT writable):

```sh
/usr/bin/env -i TMPDIR="$OUT/runtime-tmp" HOME=/absent PATH=/absent TERM=dumb TZ=UTC \
  /usr/bin/python3 blood-client/interop/cli-offline.py "$OUT/nanosync" \
  /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun --server-reports
```

Python in-memory syntax compilation passed. Offline codehygiene JSON has **no
findings in the modified report verifier**; exit 1 reflects unrelated existing
harness findings, retained without refactoring. Preview update notice 0.5.0 →
0.8.0 was informational; nothing updated. `file`, `readelf -h -l`, `ldd`, compiler
version and SHA-256 are retained in `abi.log`/`toolchain.log`; no missing libraries.

ELF SHA-256: `f146e187be9e9ed1a3c86cf1ad4d162baa13d5bdb5ba14bba99c7c6d64b3e1c6`.
Bun SHA-256: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
Linux x86_64, ELF64 little-endian SYSV ABI 0, stripped dynamically linked PIE,
GNU/Linux 3.10.0; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Same native artifact hash as the preceding evidence, as expected for source-only
read access. Nix-host verification only, **not portable ABI certification**.

### Teardown and limits

`bash "$OUT/cleanup.sh" > "$OUT/cleanup.log" 2>&1` passed. All fixture children
were waited; temporary server/input/HOME/XDG/prefix scratch removed on harness
exit. Runtime tmp was empty; private namespaces exited; host `/proc/*/exe`
readlink inspection found no executable under this OUT live. Removed only this
run's copied package cache/store/private HOME/XDG/build and runtime tmp. Retained
inactive ELF, inert scripts and sanitized logs. No listener, network request,
service, real-user maintenance mutation or credential-content inspection.
Historical OUTs untouched.

`git diff --check`, empty index, protected `packages`/`bun.lock` equality with
`fe20891`, unchanged HEAD, and the two-file-only diff passed. Broader/default
suites, nonempty fixtures, legacy TTY animation, failure paths, other platforms
and broad server milestones were deliberately not exercised or claimed.
