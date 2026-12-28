# Blood server-storage preview (Linux, opt-in)

This is **not a production server or a release/default-command replacement**. It opens an **existing, disposable copy** of a TypeScript deployment. Provisioning, enrollment, password/credential management, bootstrap, recovery-wrap access, vault administration, jobs, background maintenance and deployment/service lifecycle remain TypeScript tasks. Unsupported routes return 404; web administration is advertised as disabled.

## Build and run

Use Blood 0.0.23 and the pinned development shell in `blood-client/flake.nix`. Its existing pinned nixpkgs revision supplies SQLite, OpenSSL and llhttp; no new Blood networking or cryptography implementation is used.

```sh
out="$PWD/dist/blood"
mkdir -p "$out"
(cd blood-client && nix develop path:. --command blood build nanosync_server_preview.main -o "$out/nanosync-server-preview")
"$out/nanosync-server-preview" --disposable-existing /absolute/real/private/copy --port 0
```

The first stdout line is the bound `http://127.0.0.1:PORT` URL. Port 0 lets the OS choose a port. There is no non-loopback binding option. Point an **already enrolled disposable client** at that URL, preserving its token, vault ID and keys. Never put credentials on the command line. SIGTERM/SIGINT stop the foreground process and release storage ownership; this does not manage any installed service.

Before copying a deployment, stop its existing runtime. Copy metadata and its SQLite state consistently, along with `pepper.hex` and the complete `objects` tree, preserving permissions. Do not copy or remove a live `.sync-owner` record. The preview requires the same compatible ownership gate as TypeScript and refuses an existing gate, including stale records. Use the legacy verified stale-owner recovery/lifecycle on the disposable copy after a hard crash; never manually remove a live lock.

The directory and object directories must be real, owned, mode 0700; metadata, pepper, SQLite sidecars and objects must be owned regular mode-0600 files, without symlinks or extra hardlinks. Startup requires schema version 6, all six unchanged migration-ledger entries, the exact baseline SQL tables/indices/triggers, and successful SQLite integrity/foreign-key checks. There is **no creation or migration fallback**. Empty/mistyped directories, altered safeguards and unknown schemas are refused. Abandoned object staging is not reclaimed here: nonempty `.nanosync-tmp` requires legacy lifecycle recovery.

## Implemented contract

- Legacy capabilities and health; authenticated heads and canonical immutable revisions.
- Sorted object presence, framed/checksummed immutable uploads, downloads and single byte ranges, for chunk, manifest and revision-private objects.
- Existing pepper-HMAC bearer credential checks against active enrolled devices on every storage request. Password sessions, pending/revoked devices and malformed/noncanonical tokens do not authorize storage. Explicit/default vault selection and unavailable/deleted-vault checks retain the legacy account-wide enrolled-client authority.
- Both legacy singleton object paths and vault-prefixed paths. Existing catalog, parent/reference tables, sequences, migration ledger and wire formats are preserved.
- Fsynced no-replace object publication before catalog/idempotency commit. A failed metadata commit can leave unreferenced immutable ciphertext; retry safely catalogs it without replacing bytes.
- `BEGIN IMMEDIATE`, foreign keys, WAL and FULL synchronous publication of revisions, children, head/sequence and terminal idempotency records together. Missing objects do not publish a revision. Stale branches remain available for two-parent merges. Accepted replay returns `alreadyAccepted` at the original sequence; stale replay retains its original head even after later advances. Legacy and vault-scoped operation names/digests are unchanged across runtime handoffs.

## Limits

The preview is single-connection-at-a-time HTTP/1.1 with connection-close replies, bounded headers and 10-second transport deadlines. It buffers requests/downloads and advertises an **8 MiB object limit** (JSON remains 8 MiB; chunks remain 4 MiB). Existing larger ciphertext is not downloadable here (503); use TypeScript for such deployments. Transfer-Encoding, Expect/100-continue, upgrades, pipelining and duplicate selected headers are refused. It is not an internet-facing availability solution and has no TLS.

No GC, periodic integrity scanner, deletion cleanup, administrative audit generation, rate-limited password endpoints, automatic crash-lock/staging recovery, daemonization or install/release integration is included. Downloads check stored length/checksum and mark missing/corrupt catalog entries, but this does not replace maintenance. Blood itself is pre-alpha; successful interoperability is not a security audit or power-loss durability certification.

## Disposable interoperability and checks

Use the required Bun 1.4.2 binary and existing workspace dependencies:

```sh
bun=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
"$bun" blood-client/interop/server-storage.ts "$out/nanosync-server-preview"
(cd blood-client && nix develop path:. --command sh -ec 'blood test; blood check; blood lint')
```

The fixture provisions/enrolls through the real TypeScript server, stops it, then opens the same disposable deployment with Blood. The unchanged TypeScript `HttpRemote` and actual filesystem-backed `SyncRunner` authenticate, decrypt, download, upload and publish, including concurrent proposals and a two-parent merge. It checks legacy-to-Blood and Blood-to-TypeScript replay, restart replay, both object layouts, missing-object retry, and preservation of the schema and migration ledger.

A fixture-only abort trigger forces failure at the terminal metadata insert: revision/head changes roll back together, and failed upload cataloging can be retried after durable ciphertext publication. Negative cases cover absent/random/malformed/session/pending/revoked credentials, unavailable/deleted vaults, duplicate/unknown/trailing JSON, unsupported versions, malformed frames/checksums, idempotency reuse, unsafe object paths/permissions/links, missing/truncated ciphertext, storage contention, unsafe private state, unknown schema additions and abandoned staging. All processes/state are disposable and cleaned up. No sleeps or elapsed-time assertions select test boundaries.
