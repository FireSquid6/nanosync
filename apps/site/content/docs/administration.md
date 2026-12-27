# Administration

| Interface | Authority |
| --- | --- |
| Local CLI | Access to the private server directory. Each command needs `--server-dir` or an interactive selection. |
| `/admin` | Owner password and `--web-ui`. Device credentials do not grant a browser session. |

## Review devices and vaults

These commands work while the server is running:

```sh
nanosync server devices view --server-dir "$HOME/nanosync-server"
nanosync server vaults view --server-dir "$HOME/nanosync-server"
```

Compare the pending request's verification code with the client over a trusted channel. Approve the exact UUID, not the display name. The code is not an authorization token.

```sh
printf 'Verified pending device UUID: '
read -r DEVICE_ID
nanosync server devices approve --server-dir "$HOME/nanosync-server" --device-id "$DEVICE_ID"
```

- **Deny:** use `devices deny --device-id UUID` for an unwanted pending request.
- **Rename:** `server vaults rename --vault UUID --name NAME` changes the display name without changing existing bindings.
- **Create:** use `/admin` while running, or [stop and create locally](server.md#initialize-private-storage).

## Disconnect, remove, revoke, or delete?

| Command | Effect |
| --- | --- |
| `client vaults disconnect --path DIRECTORY` | Removes the binding, not local files or remote data. Checks for pending work and unscanned edits. |
| `client connections remove --server ALIAS_OR_ID` | Removes local server configuration. Refuses attached bindings unless forced. Does not revoke access. |
| `server devices revoke --device-id UUID` | After confirmation, blocks future requests. Does not erase retained files or keys, or rotate keys. |
| `server vaults delete --vault UUID` | Permanently deletes server history, objects, and recovery wraps. Clients stop with `VAULT_DELETED`, keeping local files. Physical cleanup may still be pending. |

- Before forcing local removal, stop sync and back up local edits. `--force` can discard pending sync state; `--yes` does not authorize that. Neither bypasses a live lock.
- Before deleting a vault, check offline clients, preserve independent copies, and verify a server backup. Recovery keys cannot restore deleted ciphertext. Backups may retain data after deletion.

| Deletion method | Required confirmation |
| --- | --- |
| Interactive CLI | Exact current vault name. |
| Script | `--vault UUID --confirm-delete SAME_UUID --non-interactive`. `--yes` is not enough. |
| Browser | Exact current name and owner password. |

## Offline reports and scans

**Stop the runtime first.** Reports acquire exclusive storage access and may initialize or recover storage.

```sh
nanosync server admin storage --server-dir "$HOME/nanosync-server"
nanosync server admin retention-dry-run --server-dir "$HOME/nanosync-server"
nanosync server admin gc-dry-run --server-dir "$HOME/nanosync-server"
nanosync server admin scan --server-dir "$HOME/nanosync-server"
nanosync server admin diagnostics --server-dir "$HOME/nanosync-server"
```

- Reports show aggregates, not plaintext filenames, keys, or tokens.
- `admin scan` checks the **first 100 catalog entries**. There is no cursor; repeats check the same batch. A clean scan does not verify a larger store.
- Retention and GC reports are dry runs. There is no CLI prune or GC command. Investigate missing or corrupt objects; don't delete them to clear a report.
- The running server also performs bounded periodic scans and reports failures on stderr.

## Backups and recovery

Keep independent plaintext backups and protected server backups. There is no CLI backup, restore, or undelete command.

1. Stop all writers, including the server, provisioning, and maintenance jobs.
2. Copy the whole private server directory as one set: SQLite metadata, objects, credential pepper, and encrypted creation receipts. Preserve private ownership and permissions.
3. Verify hashes, restrict access to the backup, and retain a known-good older copy. Keep recovery keys separately offline, not in server state.
4. Rehearse recovery in a separate private directory. Verify backup hashes, database integrity, and **all** objects before promotion. Stores with more than 100 entries need tooling and review beyond `admin scan`.
5. Before exposing the restored service, recheck device access and re-revoke credentials revoked after the backup. Preserve client state and investigate rollback warnings; clients may have accepted newer revisions.

Never restore over a running server. Keep the original state untouched until recovery is verified.

## Automation and secrets

| Operation | Protected file flag |
| --- | --- |
| `server init`, `client connections add` | `--password-file FILE` |
| `client vaults connect` | `--recovery-file FILE` |
| Unattended vault creation | `--recovery-output FILE --non-interactive` writes a new 0600 file in a private 0700 parent outside sync roots. |

- Use hidden prompts or owned regular 0600 files without symlinks or hard links. Never pass literal secrets as arguments. Non-terminal execution never prompts.
- After interrupted creation, retry with the same vault name and absolute output path. Keep the receipt and original protected output; a different path starts a new creation. Deliver and back up the key securely before removing the delivery copy. Later receipt replay still needs the original file.
- With `--json`, stdout contains one successful result document; progress and errors go to stderr.

| Exit | Meaning |
| --- | --- |
| 2 | Local or input failure |
| 3 | Enrollment pending |
| 4 | Enrollment denied or expired |
| 5 | Remote error |
| 130 | Interrupted |

See the [CLI reference](https://github.com/FireSquid6/nanosync/blob/main/packages/cli/README.md) for retry and noninteractive contracts.
