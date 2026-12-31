# Nanosync in Blood (Linux preview)

These opt-in clients use the shared Blood sync engine and Blood daemon with the same client directory, socket protocol, and vault state. The TypeScript release builds and production defaults are unchanged. No migration or re-enrollment is needed for existing clients.

The [parity baseline](parity-baseline.md) records the workflows and formats the finished rewrite must preserve. The [full parity checklist](FULL-PARITY-CHECKLIST.md) tracks what remains before the Blood versions can replace the existing apps.

The opt-in [Blood Mobile platform preview](mobile/README.md) runs the read-only Nanosync bridge in an iOS simulator and an Android arm64 emulator. Separate test-only probes exercise discovery and enrollment; the preview apps do not enroll, migrate, or synchronize files. The framework and native runtime share one upstream pin. Existing native apps and defaults are unchanged.

An independent [administration/storage server preview](server-preview/README.md) can open or explicitly initialize/upgrade a disposable deployment on loopback. It supports baseline setup, enrollment/owner decisions, recovery, vault operations, aggregate maintenance and volatile job coordination alongside sync storage. Explicit `--web-ui` serves the unchanged browser frontend with separate owner sessions and CSRF protection. It is opt-in; production commands and deployment defaults are unchanged. Job execution and approval remain local client operations, not server privileges.

## Build and run

Use Blood **0.0.23** and the local Nix development shell (Clang, libcurl, llhttp, SQLite, OpenSSL and libunistring). Client RPC is in-process; no curl/Bun/legacy executable is needed at runtime. The native desktop has a separate [Nix development shell](desktop/flake.nix) for graphics dependencies.

```sh
out="$PWD/dist/blood"
mkdir -p "$out"
(cd blood-client && nix develop path:. --command blood build nanosync_cli.main -o "$out/nanosync")
(cd blood-client/desktop && nix develop path:. --command blood build -o "$out/nanosync-desktop")
```

For an opt-in **Nix-dependent Linux x86-64 CLI preview** with Blood's documented generic CPU setting, use the same `out` directory above (offline requires the cached shell/toolchain):

```sh
(cd blood-client && BLOOD_CPU=generic nix develop --offline path:. --command blood build nanosync_cli.main -o "$out/nanosync-generic")
```

This per-command override changes neither defaults nor toolchain pins and does not rebuild every precompiled dependency. See [verified source/help and optimized build](cli-linux-install-evidence.md#bounded-documented-generic-cpu-experiment-at-aa2c1e9), captured full installer checks on [SandyBridge-v1](cli-linux-install-evidence.md#bounded-generic-cpu-full-installer-smoke-at-19389cc) and [qemu64-v1](cli-linux-install-evidence.md#bounded-exact-generic-artifact-qemu64-v1-installer-verification-at-c0e987e), and the [qemu64-v1 local init/create/view workflow](cli-linux-install-evidence.md#bounded-generic-artifact-guest-only-local-workflow-at-1f1abed). These previews still need the captured Nix closure; ordinary-binary failures on selected guest models do not establish a general CPU fault cause. No minimum supported CPU/ABI, actual-hardware, other-platform, portable-release or cutover claim follows; [packaging decisions remain pending](FULL-PARITY-CHECKLIST.md#cli).

Run the opt-in Blood commands directly. Server, administration, client, job and launcher commands are native; there is no legacy CLI fallback. `NANOSYNC_LEGACY_CLI` is ignored. Production executables, service/release routing and defaults are unchanged.

```sh
"$out/nanosync" client daemon                             # foreground; use another terminal below
"$out/nanosync" client status --json
nix develop path:./blood-client/desktop --command "$out/nanosync" desktop
```

The native desktop shows servers, pending enrollment, and sync points. Its opt-in setup flows support Quick Setup consent/foreground fallback, enrollment/resume/fresh requests, advertised external administration, recovery-key unlock, native folder selection/linking, and guarded local removal/disconnect. Existing Sync/Pause/Resume controls remain; dashboard/sync-specific parity is a separate task. Opening or closing the window never starts or stops the daemon. See [native setup behavior](desktop/README.md) and [real-daemon ADM evidence and limits](desktop-setup-evidence.md).

Both clients default to `~/.nanosync`; use `--client-dir DIRECTORY` to select disposable or existing private state. `client daemon` creates a missing client directory privately. The launcher uses the installed `../lib/nanosync-desktop/nanosync-desktop` companion, with the existing sibling `nanosync-desktop` layout retained for Blood previews. It forwards `--client-dir` and replaces the companion's CLI/state environment variables. Human results, prompts, warnings and errors use stdout; `--json` keeps results on stdout and prompts/diagnostics/errors on stderr. Client command help/flags and JSON v1 envelopes follow [the baseline reference](../packages/cli/README.md).

The Blood CLI implements all `client` groups: foreground daemon and opt-in `--make-systemd` installation, status, connections add/remove/view, vault connect/disconnect/view/pause/resume, and sync. Explicit `client vaults repair --mode move|copy` remains a Blood-only extension. Enrollment preserves pending identities across interruption and lost responses, streams the approval command and verification code, and requests passwords only for new/fresh enrollment. Connect selects remote vaults and requests recovery only for missing local keys. Secrets use hidden terminal input, existing environment variables, or owned regular mode-0600 files (bounded, no symlinks/hardlinks); never argv or helper subprocesses. Nonterminal, `TERM=dumb`, and `--non-interactive` execution never prompt. Native text/numbered selection/confirmation prompts require an explicit choice and restore hidden-input terminal settings on interruption; they do not reproduce Inquirer styling or spinners.

Binding, synchronization, unsynced-work checks, ownership locks, and guarded removal remain daemon/shared-engine operations. Neither `--yes` nor `--force` bypasses locks or deletes plaintext. The opt-in service targets this CLI's `client daemon`, is never automatically enabled/started, and refuses customized units.

The [two-login VM proof](daemon-login-followup-evidence.md) covers the standalone daemon preview. The [normal CLI follow-up at clean `0388209`](daemon-cli-login-evidence.md#bounded-normal-cli-follow-up-at-clean-0388209) passed one disposable networkless two-login guest using the verified generic CLI without rebuilding: first-login generation/enable-only, full logout barrier, second-login autostart with exact escaped unit/CLI argv and status RPC, graceful stop/disable and teardown. `interop/daemon-login-vm.nix` opts in with `--arg normalCli true`; omitting it retains preview behavior. The coordinator independently reran the identical integrated closure. This is not installed-release, supported-distro or reboot certification.

## Server, administration and local jobs

`server init|run`, `server devices view|approve|deny|revoke`, `server vaults view|create|rename|delete`, and all five `server admin` reports reuse the Blood storage/owner APIs. Every server operation requires an explicit server directory or a terminal prompt. Init never replaces existing credentials; run explicitly upgrades validated baseline metadata and holds storage ownership through shutdown. Metadata-only owner operations remain available while serving; provisioning and offline reports refuse a live owner. Missing pepper is never regenerated.

Creation preserves the baseline encrypted-only receipt paths, delivery phases, absolute-output-path digest, recovery proof and idempotent publication. Recovery output is no-replace, private and fsynced before publication; retry verifies existing protected output on the same descriptor, including interrupted delivery. Deletion requires exact UUID confirmation in scripts or exact name entry in a terminal; yes/force never substitutes. Browser administration remains opt-in. Exposure acknowledgement, external-origin validation, exact peer-IP proxy trust and Secure cookies apply to the CLI runtime; forwarding headers never establish trust.

`job approve` stores the exact bounded YAML privately per binding, only after explicit approval. `job run --group` claims only that group's lease and runs locally approved argv in the validated vault root—never a command supplied by the coordinator or an implicit shell. YAML changes, lost leases, signals and failures stop active process groups. Monotonic per-job deadlines kill timed-out groups independently of blocked coordinator HTTP requests; overlapping runs retain independent deadlines. Deadline watchers are joined before reaping so they cannot signal a reused process ID. File snapshots do not follow symlinks, and JSON mode sends subprocess output to stderr. Triggering without a binding still requires an existing enrolled connection and exact vault UUID.

**Job language parity is bounded, not complete:** the pinned Blood scheduler supports tested Croner seconds/years/calendar modifiers and local/offset ISO one-shots (including ordinary minute-only forms) through a native adapter. Cached next-due timers wake independently of manual/file polling, including fractional targets; one pending callback survives blocked work, with no missed-occurrence replay and unchanged local-time DST rules. YAML safe scalar group keys coerce before last-key-wins replacement and JavaScript integer-key ordering. Standalone pinned QuickJS-NG libregexp retains tested Bun UTF-16 semantics without a JavaScript runtime fallback. Synchronous I/O latency, OS-clock-jump behavior, signed-nanosecond range, broader Date.parse syntax, unsafe/tagged YAML keys and regexp resource limits remain explicit differences. Do not replace production job runners. See [current differential evidence and exact limits](job-configuration-parity.md) and [earlier server evidence](cli-server-evidence.md).

## Checks

```sh
# Full workspace includes native UI tests and needs the desktop compiler/SDK shell:
(cd blood-client && nix develop path:./desktop --command sh -ec 'blood test; blood check; blood lint')
# Client parity against a disposable Blood server, including PTYs; pinned baseline Bun is the oracle only.
bun blood-client/interop/cli-client.ts "$out/nanosync" "$out/nanosync-server-preview"
# Deterministic real Blood daemon bidirectional apply/write/restart regression:
bun blood-client/interop/daemon-bidirectional.ts "$out/nanosync" "$out/nanosync-server-preview"
bun blood-client/interop/cli-matrix.ts "$out/nanosync"
# Optional native benign-job/launcher fixture and deterministic process-group check:
(cd blood-client && nix develop path:. --command sh -ec '
  clang -Wall -Wextra -Werror -O2 interop/job-fixture.c -o /tmp/ns-job-fixture
  clang -Wall -Wextra -Werror -O2 -pthread -DNANOSYNC_TESTS interop/job-process-test.c cli/jobs.c -o /tmp/ns-job-process-test
  /tmp/ns-job-process-test /tmp/ns-job-fixture')
bun blood-client/interop/cli-server.ts "$out/nanosync" /tmp/ns-job-fixture
# Existing cross-version fixture against a disposable TypeScript daemon:
bash blood-client/test-cli.sh "$out/nanosync" "$NANOSYNC_LEGACY_CLI"
```

To exercise the Blood transport against a disposable TypeScript server (requires the baseline Bun 1.4.2 environment and workspace dependencies):

```sh
out="$PWD/dist/blood"
mkdir -p "$out"
(cd blood-client && nix develop path:. --command blood build nanosync_interop.main -o "$out/nanosync-interop")
bun blood-client/interop/real-server.ts "$out/nanosync-interop"
```

For only populated local vault deletion parity, pass the **normal CLI**, not the interop probe:

```sh
bun blood-client/interop/real-server.ts "$out/nanosync" --cli-vault-delete-only
```

This opt-in provisions two disposable named vaults in Bun-compatible storage, enrolls a real client, and commits a chunk and non-genesis head through ordinary uploads. After stopping the owner, separate copied stores exercise Blood/Bun confirmation refusal, exact JSON success streams, human/JSON views, and read-only persisted-state/file-stat checks. It checks tombstoning with cleanup pending, not physical object GC. Run in a private network/PID/tmp namespace; see [captured commands and limits](cli-linux-parity-evidence.md#populated-vault-deletion-at-clean-1b62ff4).

The real-server fixture runs two Blood replicas through a full sync pass: one publishes, the other preserves its stale proposal, publishes a two-parent text merge, and both converge. It also checks first sync of populated folders into an already populated vault: local-only and remote-only files survive, same-path file conflicts retain both contents, and a local file conflicting with a remote directory is preserved under a conflict name. An identical independent import adopts existing identities without replacing local content. Reopened frozen imports reject unexpected local files and changed content before merging, then resume once the original tree is restored.

The `core-history` portion starts two Blood replicas from shared nonempty history, leaves one offline, then advances four remote revisions including a two-parent merge. It verifies nonoverlapping text convergence, an overlapping edit/revert retaining the offline conflict copy, local-only and remote-only additions, and unchanged file preservation. Shared history is reconciled one accepted revision at a time through authenticated prepared merge branches; only the final merge advances the accepted server head. Separate probe processes resume both a frozen original branch and an accepted multi-step merge before apply. Changed frozen worktrees are refused without overwriting files.

Negative history fixtures proxy only head/sequence claims from the live TypeScript server, retaining its real authenticated envelopes and objects. Broken shared ancestry, rollback, same-sequence forks, and higher-sequence branches that share the applied base but omit the durable observed anchor must fail before publication, leaving heads, proposals, reconciliation operations, inventory, and files unchanged. Parent traversal remains bounded and checks accepted sequence ordering across prepared merge nodes.

The `core-layout` portion verifies both publication and application of populated directory moves, dependent rename chains, file and directory cycles, new destination parents, and reversed ancestor/descendant relationships. IDs and unchanged inodes survive, including nested child contents. A real chunk-download interruption after extraction leaves durable apply journals; a new process refuses an unexpected destination file without overwriting it, then completes replay once the obstruction is removed. Unexpected files before acceptance are also refused.

Layout application reuses the existing descriptor-relative, no-replace quarantine/move/install machinery: affected descendants are extracted deepest-first, a durable barrier precedes any destination reuse, and destinations are rebuilt parent-first. Edited moved files keep their original backup until whole-tree verification commits. Ignored children prevent a parent from being extracted or deleted rather than being carried or removed implicitly. Publication conservatively refuses moving directories containing excluded tracked descendants (including evicted files); application retains existing eviction state without materializing absent files. Native deterministic regressions cover partial extraction/checkpoint and restoration replay, occupied destinations, ignored symlinks, surviving children of deleted parents, and eviction projection.

The `core-hydration` portion opens a TypeScript-created version-7 journal without changing its schema or migration ledger. It exercises eviction, executable and empty-file downloads, TypeScript hydration intents, partial stages, both sides of the legacy hardlink-install crash window, changed-file/root refusal, unsafe stages, missing remote ciphertext, and a racing destination file. Hydration never advances the server head. Recovery verifies the original accepted revision and any newer authenticated descendant before resuming; sync completes this work before scanning absent files.

The replica APIs `hydrate_file`, `begin_file_hydration`, `resume_file_hydration`, and `recover_hydration` require the caller's existing replica lock. They retain the legacy `hydration`/`operations` rows and `.nanosync-hydrate-ID` staging names. Eviction checks remote chunk presence and the original local identity/content before unlinking; download uses authenticated cached chunks, private staging, and an atomic no-replace hardlink. Identity, suppression, hydration, and operation completion commit together. This is explicit per-file hydration, not an automatic cache/eviction policy or a new CLI command.

`nanosync_sync.plan_restore` plans either a historical file (`Some(path)`) or the whole live revision (`None`) as a new child of the current accepted head. Live identities keep their immutable conflict lineage; deleted identities remain tombstones, with bounded Unicode-safe archival names. `restore_references` authenticates the original reference envelopes. `nanosync_replica.prepare_restore` preflights the current worktree and atomically freezes the request/frame with the existing `restores` marker before any advance. Normal sync replays those exact bytes, then applies the accepted restore through the durable layout/install journal rather than adopting the unchanged worktree. A stale restore is discarded with a visible error, never automatically merged. The fixture checks lost acceptance replies, interrupted filesystem apply/final journal commit, stable repeated sync, and a stale TypeScript-frozen restore.

To include the opt-in foreground daemon in this disposable fixture:

```sh
(cd blood-client && nix develop path:. --command blood build nanosync_daemon_preview.main -o "$out/nanosync-daemon-preview")
bun blood-client/interop/real-server.ts "$out/nanosync-interop" "$out/nanosync-daemon-preview"
```

The preview also supports explicit `--client-dir DIRECTORY --make-systemd` installation without activation or overwriting an existing unit; see [service safeguards and verification limits](daemon/README.md#opt-in-user-systemd-installation). Verified stale-owner recovery remains mutually exclusive with the legacy daemon.

The same-registration `daemon-bidirectional.ts` fixture replays conflict resolution, daemon restart and server outage, then writes a new local file after an incoming file becomes visible but before apply commits. It verifies convergence, binary plaintext/inode preservation, durable local-addition observations, changed-observation refusal and interrupted-finalization recovery without sleeps. See [reverse-sync root cause, journal invariants and evidence](daemon-reverse-sync-evidence.md).

This checks real daemon RPC and scheduler dispatch, not desktop runtime or release cutover. The opt-in daemon also implements legacy-compatible enrollment and guarded binding/registration removal, explicit copy/move repair, and local open-conflict status. See [binding checks](daemon/README.md#binding-mutation-and-local-status) and [enrollment checks](daemon/README.md#enrollment-and-local-removal) for the pinned-Bun live fixtures and remaining synchronous-host limitations. Production CLI routing, daemon/service defaults and release artifacts are unchanged.

The `interop/cli-client.ts` fixture copies only the Blood CLI into its runtime PATH and unsets legacy/secret variables. It compares checked-in `fe20891` client help, baseline flag errors and JSON results, then exercises real Blood enrollment (lost replies, denial/fresh, interruption/resume), protected secret files, explicit PTY selections, two replicas, unsynced-work preservation, and service installation without activation. The baseline Bun process and disposable owner server are test oracles, not client runtime dependencies. Linux runtime is verified; other release targets and power-loss behavior are not claimed by this check.

The real-server fixture requires the resume probe to die by `SIGKILL` after exchanging a replacement file, with SQLite handles still open. A new process verifies the installed file and retained backup before committing and cleaning up.

The `core-recovery` portion also kills owned probe children after edited-move extraction but before its checkpoint, after installation but before recording the child list, during the final apply transaction, and after its durable commit but before backup cleanup. Interop-only TEMP triggers and a post-commit SQLite WAL hook signal readiness and park the child until the fixture sends `SIGKILL`; persistent schema, migration ledger, and production binaries are unchanged. Each restart refuses unexpected source, destination, or backup contents without destroying them, then converges once the original journaled files are restored. Unchanged moved inodes survive, backups/stages are cleaned, journal work completes, and repeated idle sync does not publish another revision.

Held HTTP requests/replies similarly synchronize kills before publication, during frozen-manifest re-upload, after server acceptance (including repeated `alreadyAccepted` replay), and before retaining a stale branch for reconciliation. The fixture checks byte-exact frozen frames and requests, durable prepared/accepted state, preservation of unexpected local files, two-replica convergence, and proposal/reconciliation cleanup. These are process-crash regressions, not power-loss recovery tests; no sleeps or elapsed-time guesses select the crash boundaries.

The Blood core development shell supplies libunistring for manifest NFC validation and locale-independent lowercase, OpenSSL for cryptographic operations, and SQLite for the storage adapter. The separate CLI interoperability script requires `jq` and starts a real existing daemon in a disposable private directory. It compares JSON replies and exercises daemon-unavailable and unsafe-socket errors without touching real client state.
