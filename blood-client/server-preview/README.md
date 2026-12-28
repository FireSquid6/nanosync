# Blood auth/storage server preview (Linux, opt-in)

This is **not a production server or a release/default-command replacement**. It opens a **disposable copy** of a TypeScript deployment, or explicitly creates a new disposable deployment. It supports baseline bootstrap, owner-password setup, enrollment decisions, bearer authorization, recovery-wrap access, vault operations and sync storage. Browser administration, maintenance, jobs and deployment/service lifecycle remain out of scope. Unsupported routes return 404; web administration is advertised as disabled.

## Build and run

Use Blood 0.0.23 and the pinned development shell in `blood-client/flake.nix`. Its existing pinned nixpkgs revision supplies SQLite, OpenSSL 3.5.8 and llhttp. A narrow binding uses OpenSSL's Argon2id provider, CSPRNG and constant-time comparison alongside the existing OpenSSL HMAC binding; no custom password hashing or cryptography is used.

```sh
out="$PWD/dist/blood"
mkdir -p "$out"
(cd blood-client && nix develop path:. --command blood build nanosync_server_preview.main -o "$out/nanosync-server-preview")
"$out/nanosync-server-preview" --disposable-existing /absolute/real/private/copy --port 0
```

The first stdout line is the bound `http://127.0.0.1:PORT` URL. Port 0 lets the OS choose a port. There is no non-loopback binding option. Existing disposable registrations retain their tokens, vault IDs and keys. New clients use the unchanged password/enrollment protocol. Never put credentials on the command line. SIGTERM/SIGINT stop the foreground process and release storage ownership; this does not manage any installed service.

Before copying a deployment, stop its existing runtime. Copy metadata and its SQLite state consistently, along with `pepper.hex` and the complete `objects` tree, preserving permissions. Do not copy or remove a live `.sync-owner` record. The preview requires the same compatible ownership gate as TypeScript and refuses an existing gate, including stale records. Use the legacy verified stale-owner recovery/lifecycle on the disposable copy after a hard crash; never manually remove a live lock.

The directory and object directories must be real, owned, mode 0700; metadata, pepper, SQLite sidecars and objects must be owned regular mode-0600 files, without symlinks or extra hardlinks. Normal startup requires schema version 6, all six unchanged migration-ledger entries, the exact baseline SQL tables/indices/triggers, and successful SQLite integrity/foreign-key checks. There is **no implicit creation or migration fallback**. Empty/mistyped directories, altered safeguards and unknown schemas are refused. Abandoned object staging is not reclaimed here: nonempty `.nanosync-tmp` requires legacy lifecycle recovery.

## Explicit setup and local owner boundary

`--disposable-init ABSOLUTE_NEW_DIRECTORY` requires a nonexistent directory beneath a real existing parent. It creates private, fsynced `pepper.hex`, independent `bootstrap.hex`, objects directory and empty baseline v6 metadata. It never replaces existing state. Failed partial initialization is retained for inspection, not automatically deleted or reused.

`--disposable-upgrade ABSOLUTE_DIRECTORY` explicitly upgrades a disposable v1–v5 database using the byte-exact baseline migrations. Each prior schema fingerprint and ledger is validated before writing; v5 table rebuilds retain the baseline foreign-key disable/check/re-enable transaction boundary. Existing ledger rows, credentials, identities and ciphertext are preserved. `interop/server-schema.ts --check` verifies the checked-in SQL against the TypeScript baseline.

`--disposable-owner ABSOLUTE_DIRECTORY` reads bounded JSON from stdin and exits. The private directory is the owner authority; actor provenance is always `server-local`, never supplied by JSON. Like the baseline local owner backend, metadata-only reports, enrollment decisions, revocation, rename and deletion can run alongside the server using durable SQLite transactions. Password setup and ciphertext-backed vault creation require exclusive storage ownership: stop the server before these two operations. Example input shapes:

```json
{"operation":"setup","input":{"protocolVersion":1,"password":"<read securely from stdin>"}}
{"operation":"pending","input":{}}
{"operation":"devices","input":{}}
{"operation":"decide","input":{"protocolVersion":1,"deviceId":"<exact UUID>","decision":"approve"}}
{"operation":"decide","input":{"protocolVersion":1,"deviceId":"<exact UUID>","decision":"deny"}}
{"operation":"revoke","input":{"deviceId":"<exact UUID>"}}
{"operation":"vaults","input":{}}
{"operation":"createVault","input":{"vaultId":"<UUID>","name":"Vault","recoveryWrap":{},"genesisRevision":{},"frame":"<base64url>"}}
{"operation":"renameVault","input":{"vaultId":"<UUID>","name":"Renamed"}}
{"operation":"deleteVault","input":{"vaultId":"<UUID>","confirmDelete":"<same UUID>"}}
```

The `createVault` example is a shape, not valid creation material: use the baseline encrypted owner-genesis request, reserved owner author UUID and authenticated object frame. The server never receives a vault master/recovery key. Creation retries compare the complete baseline creation digest, including after rename. Deletion marks the durable tombstone and denies access immediately; physical cleanup remains a TypeScript maintenance task.

Alternatively, the legacy bootstrap HTTP flow uses `bootstrap.hex` for initialize, object upload, completion and first designated-administrator enrollment. The proof is independent of password sessions. Missing proof files never get silently generated on existing deployments: these endpoints fail closed while ordinary enrolled credentials continue working.

## Implemented contract

- Legacy capabilities and health; authenticated heads and canonical immutable revisions.
- Sorted object presence, framed/checksummed immutable uploads, downloads and single byte ranges, for chunk, manifest and revision-private objects.
- Baseline bounded password JSON, Argon2id verifier upgrades, constant-time session/device digest scans, ten-minute unbound sessions, 24-hour enrollment sessions, exact immutable enrollment retries, pending/device/session caps, case-insensitive live-name protection, expiration cleanup, approval/denial/revocation and audit provenance. The serial server permits only one active password job; its shared five-attempt/minute admission budget includes successes. Persistent five-failure/15-minute lockout survives restart and does not invalidate enrolled credentials.
- Atomic bootstrap identity initialization and genesis sealing; missing physical/catalog references leave bootstrap retryable. Designated initial activation requires the independent proof; member enrollment never grants itself authority. Device-admin HTTP decisions preserve self/last-admin guards and transactional actor rechecks. Owner rejection/creation are **not** new device HTTP privileges.
- Existing pepper-HMAC bearer credential checks against active enrolled devices on every storage request. Password sessions, pending/revoked devices and malformed/noncanonical tokens do not authorize storage. Explicit/default vault selection and unavailable/deleted-vault checks retain the legacy account-wide enrolled-client authority.
- Both legacy singleton object paths and vault-prefixed paths. Existing catalog, parent/reference tables, sequences, migration ledger and wire formats are preserved.
- Fsynced no-replace object publication before catalog/idempotency commit. A failed metadata commit can leave unreferenced immutable ciphertext; retry safely catalogs it without replacing bytes.
- `BEGIN IMMEDIATE`, foreign keys, WAL and FULL synchronous publication of revisions, children, head/sequence and terminal idempotency records together. Missing objects do not publish a revision. Stale branches remain available for two-parent merges. Accepted replay returns `alreadyAccepted` at the original sequence; stale replay retains its original head even after later advances. Legacy and vault-scoped operation names/digests are unchanged across runtime handoffs.

## Limits

The preview is single-connection-at-a-time HTTP/1.1 with connection-close replies, bounded headers and 10-second transport deadlines. It buffers requests/downloads and advertises an **8 MiB object limit** (JSON remains 8 MiB; chunks remain 4 MiB). Existing larger ciphertext is not downloadable here (503); use TypeScript for such deployments. Transfer-Encoding, Expect/100-continue, upgrades, pipelining and duplicate selected headers are refused. It is not an internet-facing availability solution and has no TLS.

No GC, periodic integrity scanner, deletion cleanup, general administration/activity UI, browser sessions, password-change surface, automatic crash-lock/staging recovery, daemonization or install/release integration is included. Local owner mutations emit the baseline durable audit rows, but no maintenance or browser routes are exposed. Downloads check stored length/checksum and mark missing/corrupt catalog entries, but this does not replace maintenance. Blood itself is pre-alpha; successful interoperability is not a security audit or power-loss durability certification.

## Disposable interoperability and checks

Use the required Bun 1.4.2 binary and existing workspace dependencies:

```sh
bun=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
"$bun" blood-client/interop/server-schema.ts --check
"$bun" blood-client/interop/server-auth.ts "$out/nanosync-server-preview"
"$bun" blood-client/interop/server-storage.ts "$out/nanosync-server-preview"
(cd blood-client && nix develop path:. --command sh -ec 'blood test; blood check; blood lint')
```

The fixture provisions/enrolls through the real TypeScript server, stops it, then opens the same disposable deployment with Blood. The unchanged TypeScript `HttpRemote` and actual filesystem-backed `SyncRunner` authenticate, decrypt, download, upload and publish, including concurrent proposals and a two-parent merge. It checks legacy-to-Blood and Blood-to-TypeScript replay, restart replay, both object layouts, missing-object retry, and preservation of the schema and migration ledger.

The auth fixture uses real baseline bootstrap, `enrollServer`, registration persistence and `unlockVault` clients. It covers lost-enrollment-reply resume, both live local-owner approval and denial, fresh password-only setup, owner-only creation, renamed creation replay across runtimes, recovery-key decryption, access denial/revocation/deletion, persistent lockout, a populated v4-to-v6 upgrade (including the v5 table rebuild) retaining its administrator credential, real legacy Argon2id upgrade and TypeScript runtime handoff. Deterministic native tests exercise exact expiration/admission boundaries, pending/device/session caps, name reuse, transaction-time administrator checks, and injected approval/bootstrap/vault-creation failures. Failed vault metadata publication retains immutable ciphertext for a safe retry.

A fixture-only abort trigger forces failure at the terminal metadata insert: revision/head changes roll back together, and failed upload cataloging can be retried after durable ciphertext publication. Negative cases cover absent/random/malformed/session/pending/revoked credentials, unavailable/deleted vaults, duplicate/unknown/trailing JSON, unsupported versions, malformed frames/checksums, idempotency reuse, unsafe object paths/permissions/links, missing/truncated ciphertext, storage contention, unsafe private state, unknown schema additions and abandoned staging. All processes/state are disposable and cleaned up. No sleeps or elapsed-time assertions select test boundaries.
