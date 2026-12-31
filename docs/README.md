# Engineering documentation

For installation, first sync, server operation, administration, ignore rules, troubleshooting, and security guidance, start with the authoritative [user documentation](../apps/site/content/docs/introduction.md).

This directory retains requirements, design rationale, protocol contracts, and implementation notes. Goals, suggested configuration and library capabilities below are not a release manifest. Linux includes a headless daemon and optional desktop controller; native Android and iOS clients build from source with acceptance limitations. No release is published, and no CLI history or restore command exists.

## Project overview

Nanosync is a self-hosted, client-encrypted file synchronization system with portable client libraries and a Bun CLI for server administration and Linux synchronization. One owner can operate multiple independent vaults and local replicas on a server.

## Design goals

- Synchronize ordinary files through a central, authoritative server.
- Support small files and individual files as large as 50 GB.
- Keep file contents and manifests encrypted from the server.
- Preserve file history, moves, renames, conflicts, and deletions.
- Resume interrupted transfers at completed fixed-size chunk boundaries.
- Provide ordinary Linux folders and complete non-ignored offline replicas on Android and iOS.
- Remain straightforward to self-host as a single server binary.

## Version 1 scope

- One owner and multiple encrypted vaults per server; server-wide device enrollment, per-vault recovery keys.
- Portable sync core and Linux filesystem/local-state libraries. The client daemon schedules continuous sync, exposes a private local socket, and optionally runs as a systemd user service. The headless CLI and optional Electrobun desktop app use the same daemon.
- Native Android 12+ multi-server dashboard and shared-folder synchronization, with explicit background controls; see [mobile architecture](mobile.md) and [verification tracking](android-implementation.md).
- Native [iOS dashboard](../apps/ios/README.md) with Files integration and simulator interoperability checks. Device acceptance remains open.
- Local server storage behind an abstract `Filesystem` interface.
- Password authentication, device approval, and recovery-key-based vault access.
- Operator-managed network security through a reverse proxy or VPN.

## Documents

- [Requirements and scope](requirements.md)
- [Server UI/client CLI spec and daemon supersession](server-ui-and-client-cli-spec.md)
- [Implementation evidence and requirements matrix](implementation-progress.md#requirement-matrix-spec-user-story-numbers)
- [System architecture](architecture.md)
- [Sync benchmarks and energy checks](performance.md)
- [Data model and sync protocol](sync-protocol.md)
- [Security and trust model](security.md)
- [Version 1 formats and protocol contract](formats.md)
- [Version 1 threat model](threat-model.md)
- [Clients and operations](clients-and-operations.md)
- [Vault jobs: configuration, local-time cron, runner ownership](jobs.md)
- [Native Android client](mobile.md)
- [Android implementation and acceptance](android-implementation.md)
- [iOS implementation and acceptance](ios-implementation.md)
- [Linux desktop implementation checklist](desktop-implementation.md)
- [Decisions and open questions](decisions.md)

## Terminology

- **Vault:** The complete synchronized namespace and its history.
- **Device:** An approved client installation with its own authentication credential.
- **Chunk:** An immutable, fixed-size segment of encrypted file content.
- **Manifest:** An encrypted description of a vault tree at a revision.
- **Revision:** An immutable version of the vault state.
- **Head:** The current authoritative revision accepted by the server.
- **Tombstone:** A retained record that a file was deleted.
- **Remote-only file:** A file represented in the vault but absent from the Linux synchronization folder after explicit eviction.
