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
