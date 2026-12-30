# t41 — bounded server-start progress follow-up

**Latest follow-up:** the CLI-only listening diagnostic now includes the trailing
slash; see “CLI listening slash closure” below. Earlier bare-origin observations
are historical.

**Previous progress outcome:** the authorized capabilities-response barrier resolved the
bounded-test blocker. The one-line CLI dispatch change and opt-in paired
human/JSON fixture are now retained, uncommitted. See the final section for the
source sequencing argument, four passing cases, gates and remaining differences.

The initial incomplete attempt below is historical, not a claim that the final
fixture passed without an HTTP barrier.

## Historical initial attempt: baseline and scope

Started clean at `6cd977380951ccbfc6b0f51111100f266033ee61`.
`git fetch origin` and `git merge --ff-only origin/blood-rewrite` confirmed already
up to date at that revision. The initial attempt to merge `origin/parity-cli`
found no such remote branch and made no changes. No agents, goals, staging,
commits or pushes were used.

Read `98d825b` / `5bc4a17`, current `cli/{server,output,main}.blood`, the owned
`interop/cli-{server.ts,offline.py}` infrastructure, and the actual protected
`fe20891` Bun caller/output. `git diff --quiet fe20891 -- packages bun.lock`
passed. The oracle and dependencies were not edited.

The attempted production change was only:

```blood
let (port, options) = listen_options(input)?
progress("Starting server…", input.machine)?
nanosync_server_storage.serve(/* unchanged arguments */)
```

The existing helper suppresses JSON and capable-TTY progress. Its write error
propagates to the existing `main` IoError handler before storage ownership or
listener acquisition; no error is swallowed. Existing option validation stays
before this new line. Bun instead emits progress before `runServer` validates
its options; that existing error-path ordering difference was not changed.
No listener, validation, runtime, storage, crypto, signal, default or unrelated
progress implementation was changed.

## Historical initial attempt: exact blocking evidence

A temporary opt-in `cli-offline.py --server-run` path reused the existing copied
CLI, private HOME/XDG/prefix, synthetic password-file and disposable server-directory
setup. Each case initialized its own real server directory. It reserved an owned
`127.0.0.1` ephemeral port, closed the reservation, ran the real foreground CLI
with explicit loopback host/port, read both streams with `select`, and sent SIGTERM
only after the exact listening diagnostic. No HTTP requests, headers, enrollment,
public services, sleeps, duration/speed assertions or extra server milestones.
60-second waits were hang guards, not success criteria. Captured output was
checked for disclosure before any successful public transcript was printed.

The first attempt expected Blood's bare-origin readiness format from Bun and hit
its hang guard; it killed/reaped its child and removed scratch. Source inspection
identified the pre-existing trailing-slash difference: Bun returns `server.url.href`
(`packages/cli/src/server.ts:131`), whereas Blood prints its bare origin. After
accounting for that difference in the fixture, the Bun human pipe / `TERM=dumb`
case completed exactly:

```text
exit: 0
stdout: "Starting server…\nServer listening at http://127.0.0.1:51053/\nServer stopped.\nStopped: true\n"
stderr: ""
```

The helper successfully rebound that port after exit and removed that case's
state. The next case, also piped human stdout but `TERM=xterm-256color`, observed
the exact listening diagnostic, sent SIGTERM, drained both streams and reaped the
child, but failed its clean-exit assertion:

```text
Server-run verification failed: bun case 1: readiness=True, exit=-15; captured output discarded.
```

An earlier corrected-format attempt also passed Bun's dumb-pipe case, then failed
at that same next case's readiness/exit assertion. The final attempt added the
explicit status diagnostic above. Failed-case whole streams were deliberately
not printed. Thus no exact failed-case stream equivalence is claimed.

The protected caller emits readiness at `packages/cli/src/main.ts:111`, **before**
registering SIGINT/SIGTERM handlers at line 112. The observed `-15` is termination
by SIGTERM, consistent with that registration window; this probe does not prove
any deeper Bun/runtime cause. Readiness alone did not establish a deterministic
clean-stop boundary for this unchanged oracle. Adding a sleep/retry to hide it,
changing signal handling, or adding a separate registration/milestone probe was
outside this bounded task. Stopped under the requested test-safety condition,
rather than retain a flaky exact-exit test. This is not a claim that every possible
small test strategy is impossible.

**At the initial stop, both attempted source/fixture edits were reverted
byte-for-byte and only this evidence file remained. The later authorized follow-up
below reapplied the dispatch line with a narrower fixture and an explicit barrier.**

## Historical initial attempt: checks, retained artifacts and limits

Private retained OUT: `/tmp/ns-cli-server-progress-t41.6kAyLW` (0700).
It contains `attempt.patch` (the unshipped dispatch/fixture diff), `server-run.log`,
`tests.log`, `check.log`, `lint.log`, `build.log`, empty `shell.log`, and the inactive
attempted ordinary CLI ELF. SHA-256 of that ELF:
`7ea06adc3e92de1eb4dfdb6449c3631a2d1cb1f78cb75f5b960caf531b578962`.
It includes the attempted progress line; it is not the reverted checkout build.

Pinned, offline build/test environment used the locked `blood-client` Nix shell,
`BLOOD_OFFLINE=1`, `BLOOD_DAEMON=0`, private copied package cache/store and HOME/XDG.
No package installation, dependency/pin/default change or host-state modification:

- Blood: `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood`
- Bun: `/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`
- Nix: `/nix/var/nix/profiles/default/bin/nix`
- `blood --db "$OUT/store" test cli/server_tests.blood`: 4 passed, 0 failed/skipped/refused.
- `blood --db "$OUT/store" check cli`: `ok: check`.
- `blood --db "$OUT/store" lint cli`: `ok: 0 lint findings`.
- `blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"`: passed.
- Python in-memory syntax compilation: passed before running the attempted fixture.

These gates ran against the attempted line, before its revert. Native real-run,
JSON, dumb/capable-TTY cases were **not reached**, because the fixture visited Bun
first and stopped on its second case. No parity claim for those modes, no helper
write-failure runtime proof, no hygiene gate after the failed behavior test, no
broader suite/install/platform/ABI verification. The pre-existing Bun readiness
URL trailing slash and capable-TTY spinner difference remain unmodified.

Every launched child was waited/reaped (kill/wait fallback on hang); the owned
TemporaryDirectory removed inputs, state, copied prefix and HOME/XDG on all exits.
Only successful cases reached the explicit port-rebind teardown assertion; do not
mistake the failed case for a passed rebind assertion. Cleanup inspection found no
`ns-cli-offline-*` directories or matching fixture/CLI children. Private copied
build cache/store/HOME/XDG were then removed; only the identified inactive ELF,
patch and sanitized logs remain for parent verification. No synthetic password
contents or headers were logged or retained.

## Authorized follow-up: response barrier and retained change

The follow-up explicitly permitted one successful owned loopback
`GET /v1/capabilities` after the printed address, before SIGTERM, conditional on
source sequencing. That condition is satisfied on the unchanged `fe20891` oracle:

1. `packages/cli/src/main.ts:110-112` awaits `runServer`, prints readiness, then
   invokes `new Promise(...)`. Its executor registers both `process.once` signal
   handlers **synchronously**, before that `await` yields. There is no asynchronous
   operation between the print and handler registration.
2. `packages/cli/src/server.ts:107-131` obtains the server from `startServer` and
   returns `server.url.href`. No worker/server subprocess is involved.
3. `packages/server-core/src/index.ts:195-200` passes `createServerHandler(...)`
   as the `fetch` callback to `Bun.serve`. Its `/v1/capabilities` branch at lines
   77-94 constructs the response in JavaScript; it is not a native/precomputed
   response route. It needs no authentication and sends no storage mutation.
4. A request sent only after the readiness diagnostic must execute that callback
   on the same JavaScript event loop. JavaScript run-to-completion prevents that
   callback from interleaving between the print and synchronous Promise executor.
   Thus the successful response establishes a post-registration barrier. This
   argument is specific to the inspected caller/handler; readiness text alone
   still does not establish that ordering for an external SIGTERM.

Reapplied only `progress("Starting server…", input.machine)?` after
`listen_options(input)?`, immediately before the unchanged real foreground
`serve` call. No helper, server/runtime, signal, validation, listener, dependency,
pin or default change. No broader milestone test was added.

The final `interop/cli-offline.py --server-run` path is only four cases, pairing
Bun/Blood with piped human/JSON output, `TERM=dumb`, `NO_COLOR=1`. Each uses a
separate initialized disposable server directory and a synthetic private input
file, removed after initialization. It waits for its exact diagnostic, makes
**one** GET (no retry/sleep), requires status 200, consumes/discards the response
without logging body/headers, closes the connection, sends SIGTERM, drains both
streams and waits/reaps. After exit, one connection attempt must return
`ECONNREFUSED`; then owned state is removed. A completed HTTP connection can leave
TIME_WAIT, so the final fixture tests listener absence, not immediate rebinding.

All four cases passed with exit 0, capabilities status 200, exact whole streams,
listener refusal and state removal:

| Implementation/mode | Owned port | stdout | stderr |
| --- | --- | --- | --- |
| Bun human | 51421 | `Starting server…\nServer listening at http://127.0.0.1:51421/\nServer stopped.\nStopped: true\n` | empty |
| Bun JSON | 56525 | `{"ok":true,"code":"OK","data":{"stopped":true}}\n` | `Server listening at http://127.0.0.1:56525/\n` |
| Blood human | 33699 | `Starting server…\nServer listening at http://127.0.0.1:33699\nServer stopped.\nStopped: true\n` | empty |
| Blood JSON | 51223 | `{"ok":true,"code":"OK","data":{"stopped":true}}\n` | `Server listening at http://127.0.0.1:51223\n` |

The plain progress line now matches exactly. JSON remains free of progress and
retains the same result envelope/diagnostic stream placement. The existing Bun
trailing `/` versus Blood's bare origin remains an honest formatting difference;
ports are independently allocated, not compared as identities. No other stream
formatting difference was observed in these four cases. Capable-TTY/spinner
behavior is unchanged by the existing helper guard but was not exercised here.
Existing validation-error progress ordering also remains as documented above.

### Final checks and reproduction

Private retained OUT: `/tmp/ns-cli-server-progress-barrier-t41.eSGJAY` (0700).
`server-run.log` records all four sanitized transcripts and teardown assertions.
ELF SHA-256 is the same as the initial attempted build:
`7ea06adc3e92de1eb4dfdb6449c3631a2d1cb1f78cb75f5b960caf531b578962`.

Using the same pinned binaries and locked offline private-build setup as above,
reran server tests (4 passed, no failures/skips/refusals), CLI check, lint
(**0 findings**) and ordinary CLI build. Python syntax compilation passed.
The unchanged default offline fixture also passed: **28** exact oracle
comparisons, **2** installed help checks, **12** PTY prompt cancellations and
**36** suppressed prompts. These default tests do not exercise server startup.

Commands from checkout root, using a fresh OUT for a rebuild:

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-cli-server-progress-barrier-t41.XXXXXX)
mkdir -m 700 "$OUT"/{home,config,cache,data,state,runtime}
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
  blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" --server-run) > "$OUT/server-run.log" 2>&1
env -i HOME=/absent PATH=/absent TERM=dumb TZ=UTC /usr/bin/python3 \
  blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" > "$OUT/offline.log" 2>&1
"$NIX" develop --offline path:./blood-client --command python3 \
  /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/cli-offline.py --json \
  > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
git diff --quiet fe20891 -- packages bun.lock
git diff --exit-code 6cd9773 -- blood-client/server-storage blood-client/cli/native.c \
  blood-client/cli/output.blood blood-client/cli/package.blood \
  blood-client/flake.nix blood-client/flake.lock blood-client/package.lock
git diff --cached --exit-code
git diff --check
```

All scope/invariance checks passed. Hygiene ran offline; intentional matrix,
resource-cleanup and stream-loop nesting warnings remain in the narrow fixture
rather than adding layers solely to satisfy the preview checker. Its 0.5.0 →
0.8.0 notice was informational; nothing was updated. No broader server correctness,
HTTP conformance, storage/crypto, write-failure, capable-TTY, installer, other-OS
or portable ABI claim is made. Parent t41 still verifies the uncommitted diff.

Final cleanup reaped children, removed every fixture directory and deleted only
this run's private copied build cache/store/HOME/XDG. `cleanup.log` records those
checks. Retained inactive ELF/logs in the identified OUT are for parent inspection;
no service, active listener, synthetic input file or build state is left running.

## CLI listening slash closure — t41

Started clean at `793ed3832a366c008a5061011f7ff243f4166c81`.
`git fetch origin && git merge --ff-only origin/blood-rewrite` reported already
up to date; HEAD and the fetched upstream both matched `793ed38`.
No agents, goals, staging, commits, pushes, installations or dependency/default
changes. Parent t41 verifies this uncommitted diff.

### Producer and reader scope

Read this startup-progress evidence and the actual `fe20891` producer:
`packages/cli/src/server.ts` returns `server.url.href`; `main.ts:111` prints that
value. Its synchronous signal registration and same-event-loop capabilities
response still justify the existing response barrier documented above. Protected
`packages` and `bun.lock` remain byte-identical to `fe20891`.

Repository-wide grep of `Server listening at` and `cli_output: true` found:

- Only `cli/server.blood:76` enables `cli_output`; its options/call are unchanged.
- `serve_owned` computes `origin` from the actual bound port and bracketed host,
  before assigning the browser origin, proxy and advertisement state. Changed
  **one line only** in `server-storage/server.blood`: the CLI message is now
  `"Server listening at $origin/"`. The `else { origin.clone() }` standalone
  preview output and the stream-selection line are unchanged.
- Exact readers `interop/cli-server.ts:101` and `cli-offline.py --server-run`
  now require the same single trailing slash. Removed the implementation-specific
  suffix allowance; neither test accepts an optional slash.
- `build/test-prefix.ts` and browser `admin.pw.ts` / `journey.pw.ts` wait for the
  prefix only; no changes needed. Other matches are historical evidence or the
  protected Bun producer.

In particular `cli-server.ts` still returns its **bare** `url`; all health,
capabilities, admin, sync and enrollment URL construction is unchanged. The
paired fixture still requests exactly `/v1/capabilities`, not `//v1/capabilities`.
No listener, origin, web UI, advertisement, proxy, routing, runtime, validation,
other server milestone or other server source changed. A byte-for-byte assertion
against HEAD with only that string replacement passed.

### Fresh offline gates and runtime

Private OUT: `/tmp/ns-cli-listening-slash-t41.H0oeWs` (0700).
Pinned Blood `0.0.23 #304e45c1`, store vintage `#ce5d0f30`, Bun `1.4.2`, and the
locked `blood-client` Nix shell. Fresh copied package cache and private store,
HOME/all XDG; `BLOOD_OFFLINE=1`, `BLOOD_DAEMON=0`. No pin edits or package fetches.
Network-disabled bwrap, read-only host filesystem, only OUT writable for build
and checks. `build.sh` ran:

```sh
blood --db "$OUT/store" test cli/server_tests.blood
blood --db "$OUT/store" check cli
blood --db "$OUT/store" lint cli
blood --db "$OUT/store" check server-storage
blood --db "$OUT/store" lint server-storage
blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

All passed: **4 tests**, no failures/skips/refusals; both check gates pass and
both lints report **0 findings**. Strict TypeScript check of `cli-server.ts` and
in-memory Python compilation passed. Offline codehygiene exited 0, **no findings
on the two changed readiness lines**; unrelated existing matrix/nesting findings
were not refactored. No hygiene update notice was emitted this time.

Runtime used the locked shell to launch one bwrap with private PID/network
namespaces, loopback IFF_UP asserted, private `/tmp`, read-only host filesystem,
only OUT writable, cleared app environment and owned HOME/XDG. No public runtime
networking or real credentials. Exact commands inside that namespace:

```sh
/usr/bin/python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN" --server-run
"$BUN" blood-client/interop/cli-server.ts "$OUT/nanosync"
/usr/bin/python3 blood-client/interop/cli-offline.py "$OUT/nanosync" "$BUN"
```

Each paired case uses an independently initialized owned directory and loopback
port, the existing one-response capabilities barrier, then SIGTERM; no sleeps or
retries. Exact whole-stream assertions passed:

| Implementation/mode | Port | stdout | stderr |
| --- | --- | --- | --- |
| Bun human | 50881 | `Starting server…\nServer listening at http://127.0.0.1:50881/\nServer stopped.\nStopped: true\n` | empty |
| Bun JSON | 37807 | `{"ok":true,"code":"OK","data":{"stopped":true}}\n` | `Server listening at http://127.0.0.1:37807/\n` |
| Blood human | 48053 | `Starting server…\nServer listening at http://127.0.0.1:48053/\nServer stopped.\nStopped: true\n` | empty |
| Blood JSON | 49381 | `{"ok":true,"code":"OK","data":{"stopped":true}}\n` | `Server listening at http://127.0.0.1:49381/\n` |

All four: exit **0**, capabilities **200**, listener **ECONNREFUSED** after exit,
owned server state removed, synthetic input removed, copied prefix/HOME/XDG
removed and children waited. The ordinary fixture passed unchanged apart from
its readiness assertion, **without the optional job/desktop helper**. Existing
assertions cover encrypted receipt replay/interoperability, live owner decisions,
guarded deletion, web UI capability advertisement, trusted/untrusted proxy
behavior, `/v1/health`, preservation of the old migration ledger and exact pepper
bytes on upgrade. Its generic completion marker mentions jobs, but optional
helper-dependent job/desktop branches did **not** run; no such claim is made.
Synthetic enrollment diagnostics from that fixture were discarded; only a safe
completion summary is retained, no raw verification codes or credentials.
Default offline fixture: **28** exact comparisons, **2** help checks, **12** PTY
cancellations, **36** suppressed prompts; passed.

Setup attempts before the final run: read-only Nix cache/tmp errors were resolved
by assigning private HOME/cache/TMPDIR; nested bwrap was refused, so the locked
shell launches a single runtime bwrap. A first paired pass then hit a scratch
check that mistakenly counted OUT itself; excluded only OUT and reran the complete
three-command sequence successfully. No product behavior or barrier changed to
resolve those harness issues. Runtime outer **420 s TERM / 15 s KILL** and child
**180 s** caps are hang guards only; none fired in the successful run.

### ABI, invariants and teardown

Fresh ELF SHA-256:
`2d54aa2db2961bf87368a4482e68c989a7e47a6b3bcea21b978ab389f0f3b3b2`.
Linux x86_64, Clang **21.1.8**, dynamic ELF64 **PIE**, GNU/Linux **3.10.0**, stripped.
Interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`;
`ldd` has no missing libraries. Bun hash remains
`ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
`abi.log`, `sha256.log`, `version.log` retain full local build/linkage evidence.
**Nix-host preview only, not portable-release or full-platform verification.**

`runtime-status.log` confirms no fixture scratch after each invocation and no
direct children after waits; private namespaces then exited. Post-run host
inspection found no executable from OUT still live. Cleanup removed only this
run's copied package cache, store, HOME/XDG and temporary build files; retained
inactive ELF, inert scripts and sanitized logs for parent verification.
`cleanup.log` records it. Historical OUTs were not touched.

`git diff --check`, empty index, protected-oracle equality, unchanged CLI/native,
flake/lock/default/runtime files, and exact one-line server-source scope all pass.
Only the display line, two readiness consumers and this evidence file change.
No standalone-preview runtime, capable-TTY, write-failure, broad server/platform,
release, installer or optional job-helper regression claim.
