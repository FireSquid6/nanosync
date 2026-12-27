# Troubleshooting

**Before attempting a reset:** preserve the folders, private client state, server state, and recovery keys. Don't delete `.nanosync`, `.sync-owner`, or `~/.nanosync` to clear a journal or lock error.

## Enrollment is pending or interrupted

| What you see | What to do |
| --- | --- |
| Exit **3**: saved and pending | Compare verification codes, approve the exact UUID, then repeat `client connections add` with the same URL, alias, and client directory. |
| Ctrl-C or a temporary outage | Resume with the same `add` command. `connections view` shows local state only; it does not fetch approval. |
| Exit **4**: denied or expired | Investigate first. Use `--fresh` only to request a replacement, not on every retry. |
| Timeout before the request was saved | You may need to enter the password again. Fix credentials before retrying; repeated attempts can trigger rate limits or lockout. |

Interactive enrollment waits by default. `--wait-ms 0` submits without polling.

## Connection refused or browser administration unavailable

| Symptom | Check |
| --- | --- |
| Can't connect from another machine | Is the server running? `127.0.0.1:7337` is local only. Use the [HTTPS origin](server.md#https-reverse-proxy); don't expose raw HTTP. |
| `/admin` returns 404 | Start the server with `--web-ui`. |
| No admin link is advertised | Set `--external-origin`. |
| Browser request rejected via proxy | Verify exact origin, trusted peer IP, hostname routing, and preserved `Origin` and `X-Nanosync-CSRF` headers. `--acknowledge-exposure` doesn't allow remote browser HTTP. |
| Session lost after restart | Log in again. |

## Folder not found, not bound, or unexpectedly nonempty

- Create the directory before `client vaults connect`. Keep it separate from private state and other bindings.
- Nonempty folders require confirmation: existing files participate in sync.
- `client sync` picks the nearest binding in the current directory or an ancestor. Use `--path` to select it explicitly and the same `--client-dir` as enrollment. The marker alone doesn't hold credentials or keys.

```sh
# Add --client-dir DIRECTORY to both commands if using isolated state.
nanosync client connections view
nanosync client vaults view
```

## Permission or unsupported-file errors

| Check | Requirement |
| --- | --- |
| Private state | Real directory, owned by the original OS user, mode 0700. |
| Secret files | Owned regular files, mode 0600, no symlinks or hard links. |
| Files in sync | Included symlinks, hard links, special files, and unsafe names are rejected. Move them outside the root or [ignore](ignore-rules.md) appropriate local-only paths. |

Don't recursively `chmod` a sync folder or broadly relax permissions. ACLs, extended attributes, and some Unix mode bits aren't preserved.

## A lock blocks an operation

- Stop the replica's current sync process before syncing again, disconnecting, or removing it.
- Stop the server for initialization, local vault creation, and offline reports. Device administration and vault view/rename/delete can run live.
- Neither `--force` nor `--yes` bypasses a live lock. Don't remove the lock file by hand.

## Ignore rules stop sync

- Fix invalid patterns or unsafe file permissions.
- If rules changed during an interrupted apply, restore the original rules and finish recovery first.
- If unignoring or a remote rename into an included path blocks sync, preserve local copies and reconcile deliberately. See [Ignore rules](ignore-rules.md#change-rules-deliberately).

## Concurrent edits or conflict copies

| Case | Result or next step |
| --- | --- |
| Same directory path on first sync | Directories are combined. Identical files at the same path match; different files added at that path are kept separately. |
| Concurrent edits to a small UTF-8 file | Non-overlapping line edits can merge. Otherwise, compare both versions, save what you want, then remove unwanted copies yourself. |
| Linux editor shows stale content | Reopen the file after a remote replacement. An open handle can still point at the old file. |
| Atomic exchange failed | Preserve the folder and journal. Check filesystem support for `renameat2(RENAME_EXCHANGE)` before retrying. |

## Unauthorized, deleted vault, or integrity failure

| Symptom | What to do |
| --- | --- |
| Revoked credential | Have the owner review access. Retrying won't help. Preserve local files and re-enroll only if access should be restored. |
| Missing vault key | Use the recovery key, not an owner-password reset. |
| `VAULT_DELETED` | Sync has stopped; local files and cached keys remain. Disconnect the obsolete binding. Retrying or entering the recovery key cannot restore deleted data. |
| Integrity failure or rollback warning | Stop and investigate [server storage and backups](administration.md#backups-and-recovery). Don't erase local state or suspect objects. No CLI history or restore command can repair the vault automatically. |

## Requesting help

- Include the exact command with secrets removed, executable revision, error and exit codes, and whether the server was running.
- Human-readable CLI errors go to stdout. With `--json`, success goes to stdout and errors and diagnostics go to stderr.
- Redact passwords, recovery keys, tokens, cookies, private state, and personal paths. Never upload the complete client state directory.
