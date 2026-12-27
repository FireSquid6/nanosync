# Introduction

nanosync synchronizes ordinary Linux folders through a server you operate. File contents and manifests are encrypted before upload. One owner can manage multiple independent **vaults**, each with its own recovery secret, and approve multiple devices.

A **connection** stores this client's identity for a server. A **sync point** (also called a binding) connects a local folder to a vault. The client daemon keeps enabled sync points up to date; `client sync` asks it for one synchronization pass and waits. The optional Linux desktop app uses the same daemon and state as the CLI.

## What ships today

The CLI provides the server, local owner administration, device enrollment, and Linux synchronization. An optional browser interface administers the server; it is not a browser file-sync client. The Android 12+ app connects existing vaults to shared local folders, with manual and opt-in background synchronization. There is no iOS app or build.

No release assets have been published yet. The default standalone source build targets Linux x86-64. The release contract adds Linux ARM64 and macOS Intel/Apple Silicon CLI binaries with matching checksums; **macOS runtime behavior is untested**, not validated support. The planned Android release artifact is a debug-signed validation APK, not a production release; the CLI installer does not install it. Run the client daemon in the foreground or set it up as a systemd user service. Closing the desktop app does not stop the daemon. The CLI has no history, restore, status, conflict-resolution, eviction, or download commands. Library capabilities and engineering plans are not promises of user-facing commands.

Regular files, directories, and the owner-executable bit are synchronized. Included symlinks, hard-linked files, sockets, devices, and FIFOs fail visibly. Other mode bits, ACLs, extended attributes, and sparse-file layout are not preserved. Start with disposable folders before importing real data.

## Sync is not backup

Changes and deletions propagate between replicas. A second synchronized folder is not an independent backup, and a recovery secret cannot recreate missing server objects. Although the server retains revision data, this release has no CLI history browser or restore command. Keep separate, tested backups of important plaintext and consistent server backups.

Server vault deletion is permanent: it destroys the vault's server-side history, encrypted objects, and recovery wraps. It does not wipe client files. Revoking a device stops future server access but cannot erase downloaded files or keys.

## Before you begin

You need a Linux host, disk space for server storage and complete local replicas, a way to keep recovery secrets offline, and a plan for backups. Remote access needs transport protection; the server speaks HTTP, not HTTPS. Use an HTTPS reverse proxy before sending passwords or syncing over an untrusted network.

Use the source build or local Nix flake in [Installation](installation.md) (Nix preferred for Nix users), then follow [First sync](first-sync.md) using demo folders. Read [Security](security.md) before exposing a server or entrusting it with sensitive data. The cryptographic design still requires independent review before production use.
