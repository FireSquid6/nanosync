# CLI client port evidence (`fe20891` contract)

## Scope

Client lifecycle/setup, enrollment, connection selection/removal, vault binding/unlock,
pause/resume/disconnect, and explicit sync now execute Blood code. Client commands,
including invalid invocations and help, never enter the legacy fallback. The existing
`server` and `job` fallback is unchanged; no production routing, installer, release
configuration, server/admin/job implementation, or goal file was changed.

The CLI is a workspace member and directly hosts the Blood daemon for `client daemon`.
Other client operations use its private HTTP/NDJSON socket and shared sync engine.
The native transport passes request bodies in process, not curl argv or subprocess stdin.

Necessary daemon/shared integration:

- Stream enrollment instructions before waiting; cancel enrollment HTTP/polling on
  client disconnect without deleting saved identity or cancelling shared sync.
- Preserve validated remote protocol code/status for explicit sync/vault errors,
  including `VAULT_DELETED` / exit 5; scheduler status still uses generic diagnostics.
- Select readiness output stream and generate opt-in CLI service arguments without
  changing standalone preview defaults or activating/replacing existing services.

## Verified

All commands used the supplied Nix PATH and local `blood-client` development shell.
The test oracle was Bun **1.4.2** at the supplied absolute store path.

- `nix develop path:. --command blood test`: **198 passed**, zero failures/refusals
  (the last run reused 70 cached results).
- `blood check`: passed. `blood lint`: **0 findings**.
- Built `nanosync_cli.main`, `nanosync_daemon_preview.main`,
  `nanosync_server_preview.main`, and `nanosync_interop.main` to
  `/tmp/ns-client-{cli,daemon,server,interop}`.
- Native CLI C boundary passed Clang `-Wall -Wextra -Werror -fsyntax-only`;
  `-Wno-unused-command-line-argument` excludes linker flags injected by the Nix wrapper.
- New TypeScript fixtures passed strict no-emit checking with ESNext/Bun and DOM
  streaming/async-iterable types.
- `git diff --check`: passed; nothing staged or committed.

### Client-only runtime and baseline comparisons

`interop/cli-client.ts /tmp/ns-client-cli /tmp/ns-client-server` passed against a
**disposable Blood server and the Blood daemon hosted by the CLI**. It copies only the
Blood executable into the client's PATH and removes legacy/secret environment variables.
No legacy CLI, Bun executable, curl executable, or other helper is on that client PATH.
The baseline Bun CLI is invoked separately as an oracle against the same daemon.

Verified:

- Exact checked-in baseline root/client/desktop help, all client groups and command
  flags, group help and nested `help`, duplicate/unknown/missing flag errors, excess
  arguments, unavailable daemon, JSON envelopes and output streams.
- Protected secret files, mode/symlink/hardlink refusal, no ordinary secret output,
  wrong-password remote error/exit 5, safe existing-connection summary.
- Lost submission reply, same-identity resume without password, denial/expiry exit 4,
  explicit fresh identity, pending exit 3, interrupted wait exit 130, approval exit 0.
- Initial-login interruption with a serialized status completion barrier: no pending
  identity is published after client cancellation.
- PTYs: hidden password before prompt visibility, restoration and partial-secret input
  flushing on interruption, explicit single-item selection, JSON prompts on stderr,
  and no prompting with redirected presentation, `TERM=dumb`, or `--non-interactive`.
- Nonempty confirmation, unlock only when needed, two independent replicas, explicit
  paused sync and convergence, no-force/yes refusal of unscanned work, force preserving
  files, connection-in-use guards, and deleted-vault exit 5 preserving plaintext.
- Service install-only result shape, correct CLI command, repeat-install idempotence,
  customized-unit refusal, and direct foreground startup/shutdown of missing state.

### Affected regressions

All passed on the final daemon/CLI integration:

- `interop/daemon-enrollment.ts`: pending/approved/denied/expired, wait/status,
  restart/resume, lost-response replay, cross-version handoffs, TLS/redirect refusal,
  private state/redaction, guarded removal.
- `interop/daemon-bindings.ts`: populated import, removal safety, repair, locks,
  conflict status, restart and durable schedule cleanup; includes the Blood CLI.
- `interop/daemon-service.ts`: ownership exclusion, crash handoff, signals/restart,
  private IPC, fail-closed ownership and opt-in installation.
- `interop/daemon-scheduler.ts`: exact full-pass counts, head-only skipping,
  observation/retry/recovery, cancellation, accepted-response replay and mutation drain.
- `interop/real-server.ts`: two replicas, populated import, history/layout/hydration,
  restore and process-crash recovery, no-clobber guards and convergence.
- Existing `test-cli.sh` against a separately compiled baseline CLI/daemon:
  cross-version HTTP/NDJSON, JSON/error comparisons, unsafe socket refusal and launcher.
- Baseline CLI Bun suites: **68 passed, 0 failed** across command-tree, connections,
  local-safety, multi-vault, daemon-service, enrollment-network, output, human-results,
  human-terminal and terminal tests.

Logs retained outside the checkout:

```text
/tmp/ns-cli-gates-final.log
/tmp/ns-cli-final.log
/tmp/ns-cli-regressions-final.log
/tmp/ns-cli-cross-version.log
/tmp/ns-cli-baseline-tests.log
/tmp/ns-cli-tscheck.log
/tmp/ns-cli-hygiene-final.log
/tmp/ns-cli-existing-hygiene.json
```

## Limits / blockers

No functional Linux client blocker remains in the exercised contract. Native prompts
retain the tested selection/confirmation/hidden-input/TTY boundaries but use numbered
choices and canonical terminal input, not Inquirer's styling, arrow-key selection or
spinners. This is a presentation/input-UI parity difference, not a claim of an identical
prompt implementation. The existing synchronous daemon still serializes control work
behind active sync/enrollment. No production service was installed or activated; actual
systemd-manager execution of the new CLI-targeted unit, non-Linux targets, desktop/mobile
runtime, release packaging and power-loss behavior were not verified here.

Codehygiene ran with NumPy from the existing project Nix shell (not a global install).
The touched existing C files have no squiggles; the baseline generator and PTY fixture
are clean. After two bounded cleanup passes, the early-preview checker still flags
imported domain names, compact fixture schemas, and a standard C continuation layout;
these were retained rather than renaming shared APIs or restructuring test data to
satisfy a heuristic. Its exit is therefore nonzero, not a clean hygiene gate.
Codehygiene 0.8.0 is available; installed 0.5.0 was not updated.

## Changed paths

```text
blood-client/README.md
blood-client/cli-client-evidence.md
blood-client/workspace.blood
blood-client/cli/args.blood
blood-client/cli/args_tests.blood
blood-client/cli/client.blood
blood-client/cli/client_tests.blood
blood-client/cli/command.blood
blood-client/cli/help.blood
blood-client/cli/main.blood
blood-client/cli/native.c
blood-client/cli/output.blood
blood-client/cli/package.blood
blood-client/cli/prompts.blood
blood-client/cli/rpc.blood
blood-client/daemon/README.md
blood-client/daemon/bound_run.blood
blood-client/daemon/enrollment.blood
blood-client/daemon/enrollment_tests.blood
blood-client/daemon/foreground.blood
blood-client/daemon/foreground.c
blood-client/daemon/foreground_sync.blood
blood-client/daemon/package.blood
blood-client/daemon/rpc_enrollment.blood
blood-client/daemon/rpc_status.blood
blood-client/daemon/rpc_vaults.blood
blood-client/daemon/service.blood
blood-client/daemon/vault_unlock.blood
blood-client/http/http.blood
blood-client/http/http.c
blood-client/http/package.blood
blood-client/interop/cli-baseline.ts
blood-client/interop/cli-client.ts
blood-client/interop/cli-help.json
blood-client/interop/cli-tty.py
```
