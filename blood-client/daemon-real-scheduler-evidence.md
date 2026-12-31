# Real ordinary-daemon scheduler attempt from clean e10d34c — runner blocked

Started clean at `e10d34c74ed1dd3724e544eddaeaca97c24941ad`. **No new runtime parity result.** One focused real-server scenario invocation was attempted; its wrapper failed a scratch-cleanup assertion before reporting the captured scenario result. The first run produced no scenario evidence. A separate coordinator attempt below corrected the runner and reached a fixture error, not a scheduler pass. No synthetic scheduler substitute, production fix or gate closure. The unverified candidate is archived locally, not integrated; tracked `interop/real-server.ts` and all runtime sources remain byte-identical to HEAD. Only this evidence and the checklist change.

## Intended bounded scenario, not observed assertions

The candidate adds opt-in `BLOOD_CLI --cli-scheduler-only` dispatch to the existing `interop/real-server.ts` and a separate `daemon-real-scheduler.ts`. It bypasses the large existing interop suite. The intended pair uses a normal copied Blood CLI, not the preview/test scheduler host, and pinned Bun `1.4.2` with this checkout's ordinary legacy `packages/cli/src/main.ts client daemon`. Each uses its own disposable compatible real `runServer`, genuine `bootstrapWorkflow` checkpoint/enrollment, and the ordinary registration/key/binding format used by the earlier [real-server checkpoint](daemon-real-server-checkpoint-evidence.md). No storage fault, altered ownership authority, scheduler test RPC, clock override, dependency or cryptographic change.

The candidate's proposed oracle is:

1. Start paused with null success and a nonempty local file; complete an explicit full sync, verify real head and manifest content digest, then require safe numeric public/persisted `lastSuccess`, null error and no running pass.
2. Arm exactly one ordinary authenticated `GET /v1/head` interception. Hold that request from an explicit subsequent full sync, edit the local file, and acknowledge `points.resume` while the full pass is active. Both scheduler implementations enqueue automatic work on paused-to-resumed transition (`SyncScheduler.resume/enqueue/execute` and Blood `Scheduler.resume/enqueue/finish`); this is source support, not a live queue observation.
3. Release only the selected head with controlled HTTP 503. Hold the next retry head before forwarding it. After the explicit RPC rejects, compare unchanged old numeric success, exact resumed schedule bytes, known sanitized status error, intended local bytes, unchanged upstream head/manifest, unchanged read-only local heads/proposals, and protected registration/key/binding bytes.
4. Release the retry without another sync RPC. Hold the actual upstream `/v1/head/advance` response after acceptance; verify exactly one new remote sequence and intended file digest. Pause that already active retry to exclude later observer/poll work, then release its publication response. A schedule-file event followed by status is intended to prove persisted completion, cleared error, applied journal head, no pending proposal or unfinished apply/publish operations, and preserved intended local bytes.
5. Require exact normal readiness/stopped streams, graceful exit, refused removed socket, absent owners, server/relay shutdown and scratch removal.

All holds use explicit promises, RPC acknowledgements or a filesystem event; no sleep or elapsed-time assertion. The relay checks the disposable bearer internally without retaining it, forwards to a fixed owned upstream without redirects, rejects invariant violations with withheld details, counts the one failure, and blocks forwarding after teardown begins. An outer 300-second timeout is a hang guard only. These are candidate properties, **not proven successful runtime behavior**.

The pair was reasonably supported by existing fixture/schema and scheduler source. This attempt does **not** establish that legacy was reached, nor a legacy incompatibility. It is neither paired parity nor a Blood-only pass. There is no exact baseline-runtime issue to report: the established blocker is the coordinator runner itself.

## Executed checks and exact reporting failure

An initial preflight added `--noUncheckedIndexedAccess` to strict TS and stopped before any build/runtime on two existing imported diagnostics in `interop/cli-vault-delete.ts`: TS7022 at `162:13` (`warning`) and `192:13` (`data`). A direct diagnostic-only tsc invocation identified them. No unrelated code was edited. The final runner uses strict TS without that extra flag, as in the successful initial focused check; it passed for both candidate files and their imports.

The final runner then performed one fresh source/cache copy into an owned mode-0700 `/tmp/nanosync-real-scheduler-build-*`, using locked offline `nix develop` and fresh Blood DB/package cache. Each compiler operation ran in private net/PID/tmp with the source/build destination writable only inside its owned root. Version gates required Blood `0.0.23` and Clang `21.1.8`. These selected commands passed, with child streams captured and discarded:

```sh
blood --db "$OUT/store" check nanosync_cli.main
blood --db "$OUT/store" lint nanosync_cli.main
blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

One product only. CLI SHA-256: `aafe5455dbd1f87e9c1569ad6052b504ad37a1c1d5dd6bf10e83fba21ed94fa8`. ABI checks passed: ELF64 x86-64 DYN PIE, Nix glibc `2.44-25` loader; resolved glibc, OpenSSL `3.5.8`, SQLite `3.53.3`, llhttp `9.4.3`, no missing libraries. No generic CPU override or legacy fallback.

Runtime used bwrap `--unshare-net --unshare-pid --die-with-parent --new-session`, read-only repo/build mounts, hidden `/home`, private `/tmp` and `/sys`, private proc/dev and cleared environment. Its preflight required distinct kernel net/PID namespaces, only loopback, empty `/sys` and real bidirectional loopback traffic. It reached the post-child cleanup assertion, so those preflight requirements passed. Sole scenario argv:

```sh
"$BUN" blood-client/interop/real-server.ts "$OUT/nanosync" --cli-scheduler-only
```

The cleanup assertion was:

```python
require(not list(Path('/tmp').glob('nanosync-real-scheduler-*')))
```

It necessarily matches the **read-only mounted build root itself**, whose prefix is `nanosync-real-scheduler-build-`. Static `fnmatchcase` verification confirmed the collision. This is a concrete wrapper-oracle defect, not a daemon/storage failure attribution. Unfortunately the runner computed but did not print its safe fixture source coordinate before that assertion. Its captured child return/streams were discarded on the wrapper failure, so the fixture exit, individual assertions, daemon stops, inner scratch/process checks and complete output oracle are **unknown**, not passed. A retry would be a new runtime attempt; none was made under the no-duplicate-rerun constraint.

Exact retained final labels, outer exit 1:

```text
STRICT_TYPESCRIPT_PASS
OFFLINE_VERSIONS_PASS
OFFLINE_CHECK_PASS
OFFLINE_LINT_PASS
OFFLINE_BUILD_PASS
ABI_PASS
BLOCKED namespace-cleanup unknown
HOST_BUILD_PROCESS_CLEANUP_PASS
BLOCKED private-runtime unknown
```

Offline codehygiene inspected the candidate and runner; no clean-hygiene claim. It reported dense/layout and intentional promise-error-observer findings as well as existing real-server findings. Installed `0.5.0` advertised `0.8.0`; nothing installed or updated. No post-failure fixture tuning or broad tests.

## Retention, teardown and integration decision

Ignored mode-0700 archive: `.cache/daemon-real-scheduler-e10d34c/`. It retains only candidate/runner source, credential/payload-free ABI/digest/check summaries and static hygiene diagnostics. No binaries, DBs, copied package cache, runtime payloads, credentials or raw child streams remain.

| Archived source | SHA-256 |
| --- | --- |
| executed `run.py` | `3fe5bee7b8e756bfadd82f7a671ab76049ff0251b07b442bbe1216f3bc2bbb70` |
| unverified `daemon-real-scheduler.ts` | `2b2733285e78572ba036284d2f3ba38e1cff348e98520563a84fbabfe4d6dba7` |
| unverified `real-server.ts` dispatch | `6164141d980ef3b896b7ecd5de20799af429f83a47ebe4bbc7c3e055a8ac22ef` |

Executed entry: pinned Python `/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 .cache/daemon-real-scheduler-e10d34c/run.py`. The runner records exact Nix/Bun/Blood paths and sandbox argv. The executed runner is retained unchanged, including its defect; do not interpret replay as an already verified integration.

Outer `finally` removed the fresh build/source/store/cache root and checked absence and owned exact fixture/binary argv. A separate post-run read-only check required no `/tmp/nanosync-real-scheduler-*` and no process with an exact fixture argv or an executable/argument under that owned scratch prefix. Both passed. The PID namespace ended; no owned daemon, relay or real server is left. This does not retroactively establish graceful inner teardown.

Read-only Git snapshots verified unchanged `packages`, locks/pins, daemon/CLI and interop source after candidate withdrawal. HEAD `packages` tree: `c34d9663cd398e355bde3df97835ed7d4dde8f85`; Blood flake-lock SHA-256 `386cf1884c8eb0defd07d9fa1698bd33acdaaece10740641ba1b50763f6af4a4`, package-lock `5b3f4b91b012c6b5e2f0d8c20c2a75e0602fc8663eadcea2f2c3bd0a341ea1e8`. `git diff --check` passed. No host/service/mobile changes, agents, goals, commits or pushes.

## One coordinator attempt with the reporting fix

`coordinator.py` in the same ignored archive excludes only the exact mounted build root and emits the safe scenario coordinate before checking cleanup. Ran once using the same pinned Python invocation with `coordinator.py` in place of `run.py`, against the identical restored candidate sources. Strict TS, offline version/check/lint/build, and ABI passed again. The child returned nonzero at `daemon-real-scheduler.ts:103:26`, the relay catch that deliberately suppresses details, so the failed relay operation and scheduler phase are not known. This does not attribute a product failure to either daemon. `NAMESPACE_CLEANUP_PASS` and `HOST_BUILD_PROCESS_CLEANUP_PASS` were both observed; no graceful inner shutdown claim. The candidate was withdrawn again. Safe results and second ABI/digest metadata remain under `coordinator-*.{txt,log}` as applicable; no binaries or child streams retained. No more attempts in this slice. A future fixture should report fixed per-relay-operation labels without dumping credentials or bodies. **Integration withheld; the real scheduler gate remains open.**

## Paired ordinary-daemon retry from clean 0d061b9

Started clean at `0d061b959e04b7067c3614cd52d8504569905f3a`. The historical attempts and `.cache/daemon-real-scheduler-e10d34c/` above are unchanged; a full before/after archive digest comparison passed. This continuation retains the opt-in fixture and reproducible runner, with **no product changes**. One focused invocation and one development rerun were executed. **Both ordinary daemons passed the final run and one independent coordinator replay. The broader matrix gate stays open.**

### Relay correction and safe reporting

`interop/daemon-real-scheduler.ts` allows unauthenticated **GET only** on the actual public health/capabilities routes. All other requests require the disposable bearer internally. Before each daemon, genuine public responses through the relay are compared with the owned upstream; missing/wrong bearer on protected head is rejected by both. An assert-based relay self-check covers method classification, mandatory protected auth, retained end-to-end headers, removal of hop-by-hop/Connection-nominated headers, recomputed body length, empty 200, HEAD, and null-body 204/205/304 responses. Upstream Fetch disables decompression so encoded bytes and encoding remain consistent. Framing is unit-checked, not a claim that every no-body status occurred during sync.

Only the owned numeric loopback server/relay are used, with validated upstream origin and incoming relay origin, no credentials in URLs, and redirects forbidden. Relay failures emit only fixed engine/phase/method/route-class/operation labels plus `owned-loopback`. The runner independently allowlists each field and emits only bounded fixture line/column coordinates from captured stderr. No request addresses, headers, bearer, payload, exception text or raw stack/child streams are retained. ABI retention is fixed pass labels, not raw linker output or addresses.

### First invocation and exact development correction

The first invocation passed all build/type/ABI checks, relay self-checks, and the entire Blood scenario including graceful teardown. Legacy passed initial real publication, then reported only:

```text
SCENARIO_BLOCKED legacy failure-hold
BLOCKED scenario 310:57
NAMESPACE_CLEANUP_PASS
HOST_BUILD_PROCESS_CLEANUP_PASS
```

The coordinate is the explicit rejection-message assertion in the archived first fixture. Source inspection and a deterministic parser assertion identify an exact fixture defect: its injected 503 used `{error: {code, message}}`, whereas `parseProtocolErrorEnvelope` requires the flat `{protocolVersion, code, message}` envelope. Thus no legacy product difference was established. The only development correction uses that proper versioned envelope and adds a parser self-check rejecting the old malformed shape. No expected daemon error, timestamp, journal or publication assertion was relaxed. The second invocation is the **one permitted development rerun**, not another exploratory suite.

### Final observed result

The second invocation exited 0 with the runner's exact scenario-stream oracle (empty scenario stderr) and these safe labels:

```text
STRICT_TYPESCRIPT_PASS
OFFLINE_VERSIONS_PASS
OFFLINE_CHECK_PASS
OFFLINE_LINT_PASS
OFFLINE_BUILD_PASS
ABI_PASS
RELAY_SELF_CHECK_PASS
PUBLIC_AUTH_PREFLIGHT_PASS blood
BLOOD_REAL_SCHEDULER_PASS
PUBLIC_AUTH_PREFLIGHT_PASS legacy
LEGACY_REAL_SCHEDULER_PASS
NAMESPACE_CLEANUP_PASS
PAIRED_REAL_SCHEDULER_PASS
HOST_BUILD_PROCESS_CLEANUP_PASS
PROTECTED_SOURCE_UNCHANGED_PASS
```

For **each** normal daemon, the intended oracle described above was observed: nonempty real initial publication and numeric success; exactly one controlled full-pass 503; resume acknowledged while that pass was held; unchanged old public/persisted success, schedule bytes, remote head/manifest, local heads/proposals and protected records while the queued retry's head was held; no subsequent sync RPC; automatic real publication with exactly one new sequence and intended content digest; completed applied journal, no proposal/unfinished apply-publish operation, cleared error and persisted numeric success. Each daemon then passed normal SIGTERM/exit 0, exact readiness/stopped streams, removed socket refusal and owner absence. No synthetic host or clock override was used. Numeric success is not required to strictly increase: there is no elapsed-time assertion.

### Reproduction, retention and teardown

Run from a fresh disposable checkout at `0d061b9`, copying only `interop/{real-server.ts,daemon-real-scheduler.ts,daemon-real-scheduler-run.py}` under `blood-client/` from the commit containing this evidence. The runner checks the base and derives its root from its tracked location:

```sh
/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 blood-client/interop/daemon-real-scheduler-run.py
```

The runner uses the original coordinator's **exact mounted-build-root exclusion**, not a broad prefix exclusion. Each invocation freshly copied current source and the existing pinned package cache into its owned build root, then freshly checked/linted/built only `nanosync_cli.main` with locked offline Nix, Blood 0.0.23 and Clang 21.1.8. No historical binary was reused. Both fresh binary digests are retained; they differ, and no bit-reproducible-build claim is made. Final CLI SHA-256: `a6da0ebf978bbd373af38988c0ad8b5db9817a709594d21ff71c023345da6087`. ELF64 x86-64 PIE, pinned glibc loader and resolved glibc/OpenSSL/SQLite/llhttp checks passed.

Build commands use private net/PID/tmp; runtime additionally clears the environment and mounts source/build read-only with hidden home, empty sys, private proc/dev. Runtime preflight verifies distinct kernel namespaces, loopback only and bidirectional owned loopback traffic. Subprocess waits have a 600-second hang bound; runtime has its separate 300-second TERM/10-second KILL guard. Barriers use promises, RPC acknowledgements and a filesystem event, never sleeps or elapsed-time assertions.

Ignored mode-0700 `.cache/daemon-real-scheduler-0d061b9/` holds separate immutable `attempt-001/` and `attempt-002/` source snapshots, safe result files, fixed ABI summaries, source/binary digests and static hygiene reports. No binary, DB, package cache, credentials, runtime payload or raw child stream remains. The runner allocates a fresh numbered archive directory rather than replacing a prior attempt; slot 003 contains the independent replay. The coordinator independently rebuilt, checked/linted and confirmed both engines’ failure, retained success, queued recovery, applied journal, graceful stop and all cleanup gates.

Final retained/executed source SHA-256 values (byte identity verified after the run):

| Source | SHA-256 |
| --- | --- |
| `interop/daemon-real-scheduler-run.py` | `798ee2a44e2b061cb51ea47e4b37fd1fb0af542b5140f66539cd5eeb0ea3b231` |
| `interop/real-server.ts` | `6164141d980ef3b896b7ecd5de20799af429f83a47ebe4bbc7c3e055a8ac22ef` |
| `interop/daemon-real-scheduler.ts` | `28721092605c0fa7f8a2e7e8dcde570ba87da35dead740b9a2ab6654def28277` |

Both invocations passed private scratch/remaining-process checks and host build-root/exact-owned-argv cleanup. A separate post-run read-only check passed absence of scheduler scratch and owned fixture/build argv; historical archive digests and retained source identity passed. Relay/server stop and scratch removal completed before each per-engine pass label. Product/lock/pin source checks and `git diff --check` passed.

Offline codehygiene was run only on the two new files; no clean-hygiene claim. Dense/layout findings, explicit fixed classifier branches and the intentionally observed rejection handler were left rather than refactoring a verified fixture. Installed 0.5.0 advertised 0.8.0; nothing updated. No broad suites, dependencies, agents, cryptographic work, host/service/mobile changes, goals, commits or pushes. The independent replay covers this same bounded scenario, not the remaining head-only/coalescing/retry matrix.

## Recovered equal-head idle and real remote change from clean a444036

Started clean at `a444036540689300d8078c55a85a9878f86d295c`. **One focused paired invocation passed; no development rerun. One independent coordinator replay also passed.** Only the existing fixture, its runner and this evidence changed. The base retry assertions remain intact, including exactly one injected full-pass failure, retained success/state, queued automatic publication, recovered applied journal and graceful stop. No product/default/pin change or matrix closure.

### Positive coordination and observed scope

For each normal copied Blood CLI and pinned ordinary legacy CLI, using the same existing authenticated relay and genuine disposable `runServer`:

1. After the recovered paused full pass, ordinary `points.resume` starts another full pass. Its genuine head request is held so a schedule-file watcher can be installed **after** resume's own persistence. Release, a subsequent schedule event and public status establish completed full work: not running, unpaused, null error, safe numeric success and exact persisted schedule. No equality is inferred from readiness or timestamp granularity.
2. Only then arm the fixed `idle` phase. Every relay request in this interval must be `GET` head; anything else rejects the live barrier. The first genuine upstream head response must be HTTP 200 and have exactly the known recovered revision/sequence. It is forwarded normally. Hold the **next** genuine poll before forwarding: this request cannot begin until the prior equal-head action has completed. Require exactly two head requests and one returned head response, byte-identical schedule, the **same** public numeric `lastSuccess`, null error, unchanged heads/proposals/all operation rows, unchanged file and upstream head, and no additional publication. This is one completed head-only poll plus its next-poll barrier, not an elapsed-time assertion or a private scheduler observation.
3. While that next poll is held, a separate direct `HttpRemote` publisher (same disposable enrolled credentials, not a separately enrolled device) reads the genuine known manifest, changes its real file entry/chunk, and publishes through the existing public API to the owned upstream, bypassing the daemon relay. Require accepted publication, new revision and exactly one increased sequence. No catalog is fabricated; existing encryption/publish helpers are reused without crypto changes.
4. Release the held automatic poll; its actual upstream response must contain the newly published head. Hold the ensuing real revision GET response, proving a full pass has begun, then pause via ordinary RPC to exclude later filesystem-observer follow-ups. Release that revision response and observe completion persistence. Require exact downloaded file bytes, the independent revision/sequence in the applied journal, no proposals or unfinished apply/publish operations, numeric public/persisted success, null error and no daemon publication. No manual sync RPC occurs after recovery. Both normal SIGTERM stops drain with exit 0, exact stopped output, removed socket and absent owners.

The real default intervals are pinned and source-verified by the runner before execution: both poll intervals **5000 ms**, full-scan freshness **60000 ms**, legacy host tick **1000 ms**, Blood foreground native poll wait **1000 ms**. Source snapshots must remain unchanged against the base. The fixture does not advance clocks, sleep, alter these intervals or assert wall-clock completion deadlines. Existing 600-second subprocess and 300-second runtime TERM/10-second KILL limits remain hang guards only.

### Exact checks, ABI and safe labels

One fresh offline source/package-cache copy and fresh Blood DB passed Blood **0.0.23**, Clang **21.1.8**, `check`, `lint` and `build nanosync_cli.main`; strict TypeScript passed for fixture/imports. The normal CLI binary SHA-256 was `4ec91804bd59ccd2468cb1e3fd1669c852f580bca1100645a2a083db83ec74f2` (not a bit-reproducibility claim). ABI: ELF64 x86-64 DYN PIE, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`, resolved glibc **2.44-25**, OpenSSL **3.5.8**, SQLite **3.53.3**, llhttp **9.4.3**, no missing libraries. Pinned Bun **1.4.2** ran both fixture and unmodified ordinary legacy entry.

Exact retained outer stdout, exit 0:

```text
PINNED_DEFAULT_INTERVALS_PASS
STRICT_TYPESCRIPT_PASS
OFFLINE_VERSIONS_PASS
OFFLINE_CHECK_PASS
OFFLINE_LINT_PASS
OFFLINE_BUILD_PASS
ABI_PASS
RELAY_SELF_CHECK_PASS
PUBLIC_AUTH_PREFLIGHT_PASS blood
EQUAL_HEAD_IDLE_PASS blood
CHANGED_HEAD_AUTO_APPLY_PASS blood
BLOOD_REAL_SCHEDULER_PASS
PUBLIC_AUTH_PREFLIGHT_PASS legacy
EQUAL_HEAD_IDLE_PASS legacy
CHANGED_HEAD_AUTO_APPLY_PASS legacy
LEGACY_REAL_SCHEDULER_PASS
NAMESPACE_CLEANUP_PASS
PAIRED_REAL_SCHEDULER_PASS
HOST_BUILD_PROCESS_CLEANUP_PASS
PROTECTED_SOURCE_UNCHANGED_PASS
```

The runner also requires the existing exact final scenario summary and empty scenario/runtime stderr; it emits only allowlisted fixed labels, never raw child streams. New engine/phase labels are explicitly allowlisted and invalid/extra-field label rejection is self-checked. Existing relay authentication, owned-origin/redirect/framing checks and safe bounded source coordinates are unchanged.

### Reproduction, cleanup and single t41 handoff

Use a fresh disposable checkout at `a444036` with only `blood-client/interop/{daemon-real-scheduler-run.py,daemon-real-scheduler.ts}` copied from the commit containing this follow-up. The implementing run and independent coordinator replay used this same focused command:

```sh
/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 blood-client/interop/daemon-real-scheduler-run.py
```

The author ran it once with `umask 077`, retaining safe stdout in ignored mode-0700 `.cache/daemon-real-scheduler-a444036/run-001.log`. `attempt-001/` contains immutable executed source snapshots, fixed ABI labels and source/binary digests only. Independent replay labels are in `t41-002.log`; `attempt-002/` preserves its executed sources and ABI/digest metadata. Both daemons passed equal-head idle, changed-head apply, prior retry checks and cleanup. Executed source identity was rechecked after the run:

| Source | SHA-256 |
| --- | --- |
| `interop/daemon-real-scheduler-run.py` | `a9d908274f6a361f5641c99989d4995f2c59eeb26a9b1996070fd4b8e66ecd2c` |
| `interop/daemon-real-scheduler.ts` | `dd4da9dc9c5a88b4d503cd1798c89c2538a42833ef4676df1f78a7734ac0cbbf` |
| unchanged `interop/real-server.ts` | `6164141d980ef3b896b7ecd5de20799af429f83a47ebe4bbc7c3e055a8ac22ef` |

Build and runtime retain private net/PID/tmp isolation, hidden home, empty sys and private proc/dev; runtime source/build are read-only and environment cleared. Distinct namespaces, loopback-only interfaces and real bidirectional loopback are asserted. Each daemon/relay/server stopped and owned runtime scratch was removed before its engine pass label. The runner removed its fresh build/source/store/cache/binary root and checked owned argv absence. A separate final read-only check passed `EXECUTED_SOURCE_IDENTITY_PASS`, `NO_OWNED_SCRATCH_OR_PROCESS_PASS`, and `PRIVATE_ARCHIVE_PASS`; no `/tmp/nanosync-real-scheduler-*` remained. No credentials, DB, payload, binary, raw stack or child stream retained. Historical archives were not rewritten.

Offline codehygiene inspected only the two changed code files; dense/layout and existing intentional classifier/error-observer findings remain, not a clean-hygiene claim. Installed 0.5.0 advertised 0.8.0; no update performed. `git diff --check` passed. No broader tests, dependencies, cryptographic changes/research, agents, commits, push, goals, mobile, service or host changes. This establishes only this paired recovered idle/change path; other polling/full-scan, coalescing and retry combinations remain open. **One independent replay passed; no broader matrix verification.**
