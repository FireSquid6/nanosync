# Introduction

nanosync syncs ordinary folders through a server you operate. Clients encrypt file contents and manifests before upload.

```text
Local folder A  <-->  Your server  <-->  Local folder B
  Plaintext           Encrypted          Plaintext
```

- **Vault:** an encrypted sync space with its own recovery key.
- **Connection:** a client's approved identity on a server.
- **Sync point (binding):** a local folder linked to a vault. The Linux daemon keeps enabled sync points up to date.

## What you can use today

| Tool | What it does |
| --- | --- |
| Linux CLI | Runs the server, enrolls devices, and manages sync points. Run `client daemon` in the foreground or as a systemd user service. `client sync` requests one pass and waits. |
| Linux desktop | Uses the same daemon and state as the CLI. Closing the window does not stop sync. |
| Browser admin | Manages devices and vaults with `--web-ui`. Does not sync files. |
| [Mobile apps](mobile.md) | Android 12+ and iOS 18+ connect existing vaults to local folders. Manual and best-effort background sync. |
| [Vault jobs](https://github.com/FireSquid6/nanosync/blob/main/docs/jobs.md) | Run locally approved commands on Linux: manually, on a schedule, or on file changes. Runs as your user, without a sandbox. Only approve jobs in vaults whose writers you trust. |

- **Syncs:** regular files, directories, and the owner-executable bit.
- **Rejects:** included symlinks, hard-linked files, sockets, devices, and FIFOs.
- **Does not preserve:** other mode bits, ACLs, extended attributes, or sparse layout.
- **Not available:** published downloads or CLI history, restore, conflict-resolution, eviction, and download commands. Planned macOS CLI binaries are not runtime-validated.

## Sync is not backup

- Changes and deletions propagate. Keep independent, tested backups of plaintext and the server.
- A recovery key unlocks data; it does not replace missing objects.
- Deleting a vault destroys server-side history, encrypted objects, and recovery wraps, but leaves local files. Device revocation stops future access; it doesn't erase retained files or keys.

## Before you begin

1. [Install from source or Nix](installation.md) on a Linux host. Allow space for server data and complete local replicas.
2. [Run a first sync](first-sync.md) with disposable folders. Store recovery keys offline.
3. [Set up HTTPS](server.md#https-reverse-proxy) before enrolling or syncing remotely. The server itself speaks HTTP.
4. Read [Security](security.md) before using sensitive data. The design has not been independently audited.
