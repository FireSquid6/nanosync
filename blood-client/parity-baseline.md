# Blood port parity baseline: `fe20891`

This is a cutover checklist, not an inventory of already ported features. Keep the TypeScript implementations available as test oracles until their Blood replacements pass the same externally observable checks.

## CLI

Captured by traversing `--help` from the root at `fe20891`. All commands inherit `--json`, `--non-interactive`, `--yes`, `--server-dir DIRECTORY`, and `--client-dir DIRECTORY` from the root. Command groups print help with no subcommand, support `help [command]`, and must reject unknown commands. See [CLI reference](../packages/cli/README.md) for argument validation, prompts, output streams and exit codes.

```text
server
server init                       --password-file <file>
server run                        --host <host> --port <port> --acknowledge-exposure --web-ui --external-origin <origin> --trusted-proxy <ip>
server devices
server devices view
server devices approve            --device-id <uuid>
server devices deny               --device-id <uuid>
server devices revoke             --device-id <uuid>
server vaults
server vaults view
server vaults create              --name <name> --recovery-output <file>
server vaults rename              --vault <uuid> --name <name>
server vaults delete              --vault <uuid> --confirm-delete <uuid>
server admin
server admin storage
server admin retention-dry-run
server admin gc-dry-run
server admin scan
server admin diagnostics
desktop
client
client daemon                     --make-systemd
client status
client connections
client connections view
client connections add            --url <url> --alias <alias> --device-name <name> --password-file <file> --wait-ms <milliseconds> --fresh
client connections remove         --server <alias-or-id> --force
client vaults
client vaults view
client vaults connect             --server <alias-or-id> --vault <name-or-uuid> --path <directory> --confirm-nonempty --recovery-file <file>
client vaults disconnect          --path <directory> --force
client vaults pause               --path <directory>
client vaults resume              --path <directory>
client sync                       --path <directory>
job
job approve                       --path <directory>
job run                           --path <directory> --group <name>
job trigger <name>                --path <directory> --group <name> --server <alias-or-id> --vault <uuid>
```

The automation contract is JSON v1 (success stdout, diagnostics/errors stderr, exits 0/2/3/4/5/130), with text help in both modes and noninteractive execution that never prompts. Also compare interactive confirmations, stream placement, human output, and supported secrecy paths, not just command existence. Keep the legacy suite's lost-response, interruption, durable-recovery, forced-removal, and no-file-deletion fixtures.

## Desktop

| Workflow | Observable checkpoint |
| --- | --- |
| Launch / reopen | Resolve the companion beside the installed CLI prefix; pass an explicit client directory. Second launch for the same directory/display activates the existing window. CLI-only install reports `DESKTOP_NOT_INSTALLED`. |
| Status / recovery | Show redacted servers, pending requests, folders, scheduler states, last success and actionable errors. Retry after daemon failure rather than rendering a misleading empty list. |
| Quick Setup | Opt-in user service setup with cancellation and actionable foreground guidance; wait for a valid daemon status, not merely a successful `systemctl` process. No implicit daemon start on open or stop on exit. |
| Enrollment | Add, show, resume or deliberately refresh requests. Display the owner verification code and only a valid advertised admin link. Remove server with explicit force confirmation when required. |
| Vault setup | Choose a remote vault, unlock with the vault recovery key, open the native directory picker, and explicitly confirm linking a nonempty folder. Include support for multiple nonoverlapping replicas of one vault. |
| Folder operations | Sync Now, Pause, Resume, Open Folder, disconnect, and explicit force confirmation; local files remain when disconnecting. |
| Native boundary | Open eligible links externally; no privileged operation in a server page and no arbitrary transport details or credentials displayed. |

See [desktop behavior](../docs/desktop-implementation.md), the [native fixture and environment notes](../apps/desktop/README.md), and [`dashboard.test.ts`](../apps/desktop/src/view/dashboard.test.ts) for redaction, RPC shape and mutation fixtures. Verify interactive parity with ADM on the real daemon before cutover.

## Wire, disk, and release compatibility

- [Formats](../docs/formats.md), [sync protocol](../docs/sync-protocol.md), and [security](../docs/security.md) specify the versioned metadata, immutable objects, manifest and revision grammar, authenticated context, and replay guarantees. Preserve their rejection rules and byte encodings. Use `packages/protocol/tests` and `packages/sync-core/tests` as version-1 fixtures, including fixed known-answer and malformed-data cases.
- Preserve SQLite layout and migration semantics (`metadata.sqlite` plus server object tree; per-replica `local.sqlite` plus local chunks), private server bootstrap/pepper and provisioning receipts, client `servers/`, `keys/`, `pending/`, `connections/`, and root `.nanosync` markers. Preserve recovery of journals, bindings, state ownership and locks; prove upgrades from a disposable TypeScript deployment, not only empty directories. Repository fixtures include `packages/{server-metadata,client-local}/tests` and `packages/cli/tests/{command-tree,multi-vault,local-safety,sync}.test.ts`.
- Preserve the private HTTP/NDJSON request/reply protocol at `daemon/control.sock` and the persisted `daemon/sync-schedule.json`, including safe directory/socket permissions, transport rejection, event ordering, and cancellation. Daemon fixtures: `packages/cli/tests/{daemon,daemon-sync,daemon-service,sync-scheduler}.test.ts`.
- [Release workflow](../.github/workflows/release.yml): headless `linux-x64`, `linux-arm64`, `darwin-x64`, and `darwin-arm64`; optional Linux x86-64 CLI+desktop archive. Keep checksums, companion paths, installer behavior and the existing out-of-scope Android debug artifact. Record actual runtime evidence separately from cross-builds. `build/test-{standalone,desktop,install}.sh` and packaging tests cover the current shipping seam.

## Idle scheduler behavior at `fe20891`

Once a point has successfully synced in the current process, poll the authenticated remote head roughly every five seconds while enabled. Skip the full pass only if both revision ID and sequence match the most recent full result and no full recovery scan is due. Head-only success does not advance `lastSuccess`. Around 60 seconds since the last successful full pass, scan even when the head is unchanged. A changed head, watcher notification, resume or explicit sync requires appropriate full work. A failed full pass invalidates the cached result so the next poll retries even on an unchanged head. A watcher/Sync Now arriving during a probe queues a full follow-up; pause, removal and shutdown must retain the existing cancellation and coalescing guarantees.

The fake-clock fixtures in [`sync-scheduler.test.ts`](../packages/cli/tests/sync-scheduler.test.ts) explicitly count head probes and full passes, including failure and concurrent triggers. Replay these assertions against the Blood scheduler, not timed sleeps.

## Baseline run

With Bun 1.4.2 and `bun install --frozen-lockfile`, the command-tree, scheduler, desktop adapter/native boundary, protocol and sync-core fixture suites passed (102 tests, 0 failures):

```sh
bun test packages/cli/tests/{command-tree,sync-scheduler}.test.ts apps/desktop/src packages/protocol/tests packages/sync-core/tests
```

This baseline run did not validate release artifacts, desktop runtime, or mobile devices.
