# Blood administration/storage server preview (Linux, opt-in)

This is **not a production server or a release/default-command replacement**. It opens a **disposable copy** of a TypeScript deployment, or explicitly creates a new disposable deployment. It supports baseline bootstrap, owner-password setup, enrollment decisions, bearer authorization, recovery-wrap access, vault operations, sync storage, aggregate maintenance and volatile job coordination. Explicit `--web-ui` additionally serves the unchanged embedded browser frontend and separate owner-administration API. Deployment/service lifecycle remains out of scope. Unsupported routes return 404; browser administration is disabled by default.

## Build and run

Use Blood 0.0.23 and the pinned development shell in `blood-client/flake.nix`. Its existing pinned nixpkgs revision supplies SQLite, OpenSSL 3.5.8 and llhttp. A narrow binding uses OpenSSL's Argon2id provider, CSPRNG and constant-time comparison alongside the existing OpenSSL HMAC binding; no custom password hashing or cryptography is used.

```sh
out="$PWD/dist/blood"
mkdir -p "$out"
(cd blood-client && nix develop path:. --command blood build nanosync_server_preview.main -o "$out/nanosync-server-preview")
"$out/nanosync-server-preview" --disposable-existing /absolute/real/private/copy --port 0
# Explicit browser administration, on the same direct loopback listener:
"$out/nanosync-server-preview" --disposable-existing /absolute/real/private/copy --port 0 --web-ui
```

The first stdout line is the bound `http://127.0.0.1:PORT` URL. Port 0 lets the OS choose a port. There is no non-loopback binding option. Existing disposable registrations retain their tokens, vault IDs and keys. New clients use the unchanged password/enrollment protocol. Never put credentials on the command line. SIGTERM/SIGINT stop the foreground process and release storage ownership; this does not manage any installed service.

Before copying a deployment, stop its existing runtime. Copy metadata and its SQLite state consistently, along with `pepper.hex` and the complete `objects` tree, preserving permissions. Do not copy or remove a live `.sync-owner` record. The preview shares the daemon's compatible ownership gate with TypeScript. It recovers only verified stale PID/start-time records (including unambiguous interrupted hardlink publications) and refuses live, malformed or ambiguous ownership. Never manually remove a live lock; see the [ownership safeguards](../daemon/README.md).

The directory and object directories must be real, owned, mode 0700; metadata, pepper, SQLite sidecars and objects must be owned regular mode-0600 files, without symlinks or extra hardlinks. Normal startup requires schema version 6, all six unchanged migration-ledger entries, the exact baseline SQL tables/indices/triggers, and successful SQLite integrity/foreign-key checks. There is **no implicit creation or migration fallback**. Empty/mistyped directories, altered safeguards and unknown schemas are refused. Ordinary serving startup, under the compatible exclusive `.sync-owner` lease and after private/schema/secret validation, reclaims only owned regular mode-0600 lowercase legacy UUID-named files, optionally prefixed by a canonical positive decimal PID, with **one or exactly two links** in descriptor-relative `.nanosync-tmp`. A prefixed PID must fit Linux signed `pid_t` (1–2147483647 on the checked ABI, exactly representable in JS); only definitive `ESRCH` from `kill(pid, 0)` permits recovery. Live/self/permission-denied/unknown results refuse. Liveness is checked during inventory, whole-batch revalidation and again at consume. It validates the entire inventory and rejects any shared staged device/inode before unlinking any stage names, rechecks exact captured link count and device/inode at consume, and fsyncs the staging directory before listening. Only stored stage names are unlinked; the remaining publication link is never searched for, followed or unlinked. Unknown names, noncanonical/out-of-range PIDs, live/indeterminate owners, more than two links and other unsupported entries refuse the whole batch unchanged before consumption. All cooperating writers and recovery must use the same PID namespace and private directory authority; do not share the deployment across PID namespaces. Numeric names contain no namespace/start-time identity: no cross-namespace or PID-reuse safety is provided, and a reused live PID conservatively blocks recovery. Generic `Disk.open`, offline reports, setup and provisioning gain no recovery side effect; occupied disk opens still refuse. See [bounded recovery evidence and limitations](../server-staging-evidence.md).

## Explicit setup and local owner boundary

`--disposable-init ABSOLUTE_NEW_DIRECTORY` requires a new or empty private directory beneath a real existing parent. It creates private, fsynced `pepper.hex`, independent `bootstrap.hex`, objects directory and empty baseline v6 metadata. It never replaces existing state. Failed partial initialization is retained for inspection, not automatically deleted or reused.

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

The `createVault` example is a shape, not valid creation material: use the baseline encrypted owner-genesis request, reserved owner author UUID and authenticated object frame. The server never receives a vault master/recovery key. Creation retries compare the complete baseline creation digest, including after rename. Deletion marks the durable tombstone and denies access immediately. Restart-safe cleanup reclaims that vault's cataloged and uncataloged ciphertext before removing its metadata/history/recovery wrap, preserving its tombstone. Unsafe paths or I/O failures leave cleanup pending for retry; other deleted vaults are still attempted. Symlinks, hardlinks and unsafe permissions are never followed or unlinked as ordinary objects.

Alternatively, the legacy bootstrap HTTP flow uses `bootstrap.hex` for initialize, object upload, completion and first designated-administrator enrollment. The proof is independent of password sessions. Missing proof files never get silently generated on existing deployments: these endpoints fail closed while ordinary enrolled credentials continue working.

## Administration, maintenance and jobs

Without `--web-ui`, all `/admin` assets and APIs return 404. With it, use the **exact printed origin** (including `127.0.0.1` and port). This preview executable supports direct loopback HTTP only. The opt-in Blood CLI additionally exposes baseline host/exposure/external-origin/exact-peer proxy flags through the same server module; neither executable provides TLS. Host/Origin mismatches and forwarding-header spoofing cannot establish browser authority. Capability discovery reports availability without publishing a Host-derived URL.

The `/admin/api` baseline contract includes login/session inspection/logout, devices/pending requests, approve/deny/revoke, encrypted vault creation, rename, exact-name/password-confirmed deletion and bounded recent activity. Cookies are HttpOnly, SameSite=Strict, Path=/admin, nonpersistent and runtime-only. Idle/absolute expiry is 30 minutes/12 hours, capped at 1,000 sessions. All mutations, including login, require the exact Origin and a nonempty custom CSRF header; authenticated mutations additionally require the session token. Browser sessions never mint or authorize sync/enrollment credentials, and bearer credentials never authorize browser administration. Browser login/deletion share a five-attempt/minute browser budget and the existing password-admission/persistent lockout safeguards. Browser audit provenance is fixed by the route, never caller-supplied.

The existing generated asset allowlist is embedded byte-for-byte in `server-storage/assets.c`, generated by `interop/admin-assets.ts`. No frontend source, assets or production build defaults are changed. Document routes retain no-store/security headers; hashed JS/CSS retain immutable caching. Paper UI provenance/notices remain in the original assets and `packages/admin-ui/PAPER-UI-NOTICE.md`. Regenerate only when intentionally updating that baseline map; `--check` detects drift.

Enrolled **device administrators**, not browser cookies, can access `/v1/admin/storage`, `/v1/admin/retention/dry-run`, `/v1/admin/gc/dry-run`, `/v1/admin/diagnostics` (GET), and `/v1/admin/integrity/scan` (POST without a body or query). Responses contain aggregates only. Scans advance an in-memory exclusive cursor by at most 100 catalog rows per request; an independent periodic scanner runs one page at startup and each minute. Full-frame SHA-256/header verification streams ciphertext, including objects larger than the preview's download limit. Missing/corrupt entries are marked, never deleted; uncertain I/O fails visibly. Retention rejects more than 10,000 revisions and never prunes history, heads, ancestors or prepared merge bases. GC reports are read-only: they do not mark candidates, unlink objects or discard marks. **No GC execution endpoint, timer or command is exposed.**

Offline reports use the existing local-owner stdin boundary, with exclusive storage ownership and empty input, for example `{"operation":"diagnostics","input":{}}`. The allowed report operations are `storage`, `retention-dry-run`, `gc-dry-run`, `scan`, and `diagnostics`. As in the baseline CLI, an offline scan checks only the first 100 rows and does not retain/accept a cursor. Reports fail while the serving runtime owns storage. Deleted-vault cleanup is mandatory, independently retried each second; it is not general GC.

`/v1/jobs/{claim,heartbeat,release,trigger,poll}` requires an active enrolled device and a live selected vault. Groups and names retain the baseline validation and limits (100 groups/vault, 100 advertised names/runner, 100 queued triggers/group, 16 KiB JSON). Leases bind vault/group/device/principal and expire after 30 seconds; takeover affects only one group. Offline/unadvertised names stay queued. Poll destructively dequeues advertised names at-most-once; restart loses all leases/queues. This is single-process coordination, not a durable executor. There is **no command, approval, runner provisioning or timeout mutation API**. The unchanged baseline client still requires exact private local approval per binding, uses argv (not an implicit shell), runs only one selected group, and stops on changed YAML/lost lease. Timeout/process-group semantics remain entirely client-local; see `docs/jobs.md`.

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

No executable GC, password-change surface, general storage-staging recovery beyond the bounded startup cases above, daemonization or install/release integration is included. Local/browser mutations emit the unchanged durable audit rows. The serial runtime can delay scheduled scans/cleanup while handling an active request; this preview is not an availability replacement for the asynchronous production server. Storage formats, ownership gates and schema/migration ledger remain unchanged. Blood itself is pre-alpha; successful interoperability is not a security audit or power-loss durability certification.

## Disposable interoperability and checks

Use the required Bun 1.4.2 binary and existing workspace dependencies:

```sh
bun=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
"$bun" blood-client/interop/server-schema.ts --check
"$bun" blood-client/interop/admin-assets.ts --check
# Playwright uses its installed Chromium, or an existing Nix browser via this optional variable:
# export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/nix/chromium
"$bun" blood-client/interop/server-admin.ts "$out/nanosync-server-preview"
"$bun" blood-client/interop/server-auth.ts "$out/nanosync-server-preview"
"$bun" blood-client/interop/server-storage.ts "$out/nanosync-server-preview"
(cd blood-client && nix develop path:. --command sh -ec 'blood test; blood check; blood lint')
```

The fixture provisions/enrolls through the real TypeScript server, stops it, then opens the same disposable deployment with Blood. The unchanged TypeScript `HttpRemote` and actual filesystem-backed `SyncRunner` authenticate, decrypt, download, upload and publish, including concurrent proposals and a two-parent merge. It checks legacy-to-Blood and Blood-to-TypeScript replay, restart replay, both object layouts, missing-object retry, and preservation of the schema and migration ledger.

The auth fixture uses real baseline bootstrap, `enrollServer`, registration persistence and `unlockVault` clients. It covers lost-enrollment-reply resume, both live local-owner approval and denial, fresh password-only setup, owner-only creation, renamed creation replay across runtimes, recovery-key decryption, access denial/revocation/deletion, persistent lockout, a populated v4-to-v6 upgrade (including the v5 table rebuild) retaining its administrator credential, real legacy Argon2id upgrade and TypeScript runtime handoff. Deterministic native tests exercise exact expiration/admission boundaries, pending/device/session caps, name reuse, transaction-time administrator checks, and injected approval/bootstrap/vault-creation failures. Failed vault metadata publication retains immutable ciphertext for a safe retry.

The admin fixture runs the real unchanged frontend in Chromium against Blood, including deep links/refresh, local encrypted receipt/lost-reply replay, approval/denial/revocation, rename, exact-name/password deletion, activity and logout. It compares every embedded asset byte and maintenance aggregate with the baseline; covers disabled routes, Host/Origin/CSRF, authority separation, duplicate/trailing JSON, admission/lockout/restart, symlink-blocked cleanup/retry with outside/unrelated data preserved, missing/corrupt repair and streaming 9 MiB opaque-frame integrity. Authenticated job APIs exercise validation, group takeover/isolation, queues, revocation, deleted vaults and restart. An unchanged baseline `runJobs` executes only disposable benign local argv jobs, checks changed-approval/unknown-group refusal and verifies timeout process-group shutdown via its injected timer, not sleeps. Deterministic Blood tests cover session idle/absolute/cap boundaries, admission rollover, job expiry/group/queue limits, retention UTC/calendar/protection and GC grace/reference/active-upload protections. Screenshot evidence is written to `/tmp/nanosync-server-admin-browser.png`; all processes and state are cleaned up.

A fixture-only abort trigger forces failure at the terminal metadata insert: revision/head changes roll back together, and failed upload cataloging can be retried after durable ciphertext publication. Negative cases cover absent/random/malformed/session/pending/revoked credentials, unavailable/deleted vaults, duplicate/unknown/trailing JSON, unsupported versions, malformed frames/checksums, idempotency reuse, unsafe object paths/permissions/links, missing/truncated ciphertext, storage contention, unsafe private state, unknown schema additions and abandoned staging. All processes/state are disposable and cleaned up. No sleeps or elapsed-time assertions select test boundaries.
