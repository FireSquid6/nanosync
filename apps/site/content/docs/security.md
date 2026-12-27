# Security

**Not independently audited.** Client encryption does not replace trusted endpoints, HTTPS, or backups. The design, including deterministic vault-scoped chunk encryption, needs independent review before production use.

## What the server can see and do

| Boundary | What to expect |
| --- | --- |
| Encrypted at rest on the server | File contents, manifest paths and filenames, and wrapped vault keys. Recovery keys aren't stored as plaintext. |
| Visible to the server | Account/device records, revisions and timing, object types and sizes, reference membership, reuse within a vault, and network metadata. |
| Controlled by the server | Availability and ordering. It can omit or replay revisions. Clients detect integrity failures and some rollback using retained state; restoring older client state weakens that protection. |
| Local vault creation | Plaintext keys and recovery material exist temporarily on the operator's machine. A requested recovery-output file is a secret delivery artifact, not ordinary server state. |

## Password, device credential, and recovery key

| Credential | What it does |
| --- | --- |
| **Owner password** | Authenticates enrollment and browser administration. Cannot unlock or recover vault data. |
| **Device credential** | Authorizes an approved installation's server requests. Protect its private state even if CLI output hides the credential. |
| **Vault recovery key** | Unlocks the wrapped vault key on a new client. Previously called the recovery secret. Delivered at creation, never retrievable later. |

- Enrollment needs the owner password and approval of the exact request. Compare verification codes over a trusted channel; codes and display names aren't authenticators.
- Store recovery keys offline, apart from server state and folders. Losing every usable client key and the recovery key makes encrypted data unrecoverable.
- Back up data separately. A recovery key cannot replace missing ciphertext.

## Keep secrets out of ordinary output

- Prefer hidden prompts. For automation use owned regular 0600 `--password-file` or `--recovery-file` inputs in private 0700 parents, without symlinks or hard links.
- `NANOSYNC_PASSWORD` and `NANOSYNC_RECOVERY_SECRET` are supported, but can leak through process tooling or inheritance. Never put secrets in command arguments, shell history, logs, or bug reports.
- Keep server state, client state, and recovery-output files outside sync roots. Client state may include plaintext cache data as well as credentials and keys.
- Synced files are plaintext on disk. Use OS permissions and disk encryption. An unlocked or compromised client is not protected; memory clearing does not guarantee erasure from swap, crash dumps, or JavaScript memory.

## Protect the network and browser origin

- **Local testing:** loopback HTTP only. **Remote use:** [HTTPS reverse proxy](server.md#https-reverse-proxy) for enrollment, sync, and browser administration. Exposure acknowledgement is not encryption. The browser still requires HTTPS off loopback, even on a VPN.
- Configure the exact external origin and trusted proxy peer IP. Forwarding headers do not establish trust. Restrict the backend and proxy hostname routing; don't log authorization headers, cookies, passwords, or request bodies.
- `/admin` is opt-in, with sessions separate from device credentials. Logout, expiry, and server restart invalidate those sessions.
- Same-origin and CSRF checks cannot make server-delivered JavaScript trustworthy. A compromised origin can steal browser-entered passwords and recovery keys despite TLS. Use a trusted native CLI build for stronger separation from served code.

## Revocation and destruction have limits

| Action | Effect and limits |
| --- | --- |
| Revoke a device | Blocks future requests, but does not erase downloaded files, ciphertext, or keys; it doesn't rotate keys or prevent offline decryption. Local disconnect is not revocation. |
| Delete a vault | Destroys server-side history, objects, and wraps, including for offline clients with unsynced changes. Client plaintext and backups remain. Cleanup can finish after the tombstone; recovery keys cannot undo deletion. |
| Restore a server backup | May resurrect revoked credentials. Restore privately, verify consistency, and re-revoke before exposing the service. |

For a lost device, revoke access and assess what it already held. For server recovery, follow [Administration](administration.md#backups-and-recovery).
