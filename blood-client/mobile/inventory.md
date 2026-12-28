# Mobile parity inventory — baseline `fe20891`

This is an inventory of the **existing apps**, not a completion checklist for
Blood. Reviewed against starting commit `d77b77f`; `git diff fe20891 -- apps/android
apps/ios docs/mobile.md docs/android-implementation.md docs/ios-implementation.md`
was empty. Platform-specific constraints and historical results below must not be
promoted into new native verification. This change adds only the read-only bridge
and pins described in [README](README.md).

## Workflows and their existing verification seams

| Workflow | Android baseline | iOS baseline | Existing evidence sources, not rerun native tests |
| --- | --- | --- | --- |
| Onboarding/settings | First-launch mobile-data choice; global default, global HTTP opt-in; Material 3/system dynamic light/dark colors | First-launch cellular choice; settings confirmation for HTTP; SwiftUI dashboard | Android `DashboardTest`, `MaterialThemeTest`; iOS `DashboardTests.testOnboardingAndOriginValidation` |
| Server enrollment | Multiple collapsible servers; dedicated canonical origin, device name/password; persist request identity/session before submitting enrollment; verification code; resume after lost replies, including approved-session recovery | Multiple servers; persist UUID/fingerprint and Keychain session before enrollment; check/resume; same verification code; denied/expired requires removal/re-enrollment | `SyncCoordinatorTest`, `SyncOwnershipTest.expiredEnrollmentSessionRecoversAnAlreadyApprovedCredential`; iOS `simulator.ts` enroll/approve across launches |
| Connect existing vault | Filter already connected vaults; explicit All Files Access plus supported primary-storage folder picker; recovery unwrap; one replica per server/vault, no overlapping roots | Filter connected vaults; recovery unwrap; app-owned Files-visible Documents folder by default, optional writable on-device folder/bookmark; overlap/root checks | `CoordinatorIntegrationTest`, `FolderAccessTest`; iOS simulator overlap/replaced-root/symlink checks |
| Dashboard/detail | Status/progress/download fraction, last success, pending counts, conflicts and actionable errors; back and settings | Status/progress/download fraction, last sync, conflicts/errors; back and settings | Android `MainActivity`; iOS `Dashboard.swift` and connected XCUITest |
| Sync/pause/manual | Pause both directions; one Sync Now while paused, with optional single-run mobile-data exception; no preference mutation | Pause automatic work; Sync Now/Sync once with cellular leave pause/background/policy unchanged | `SyncOwnershipTest`, `CoordinatorIntegrationTest`; iOS simulator and connected XCUITest |
| Network | Native server-scoped `/v1/` HTTP with bounded bodies, no redirects, normal TLS; global HTTP opt-in; inherit/allow/Wi-Fi-only; unknown VPN transport blocked conservatively, metered Wi-Fi allowed | Native ephemeral URLSession, bounded bodies, redirect refusal/system TLS; global HTTP opt-in subject to ATS; requires Wi-Fi/noncellular route when restricted | `NetworkPolicyTest`, `SyncCoordinatorTest`, engine transport host tests; iOS simulator HTTP/redirect/untrusted+trusted TLS checks |
| Files/sync semantics | In-place shared folder, no private authoritative mirror; complete non-ignored offline copy, local `.nanosyncignore`; populated import, stable rename identity, preserve-both conflicts, terminal deleted vault | Same portable sync orchestration and semantics; Files-visible root, no File Provider; extra NFD/uppercase collision preflight | `engine/interop.test.ts`, scanner/journal tests; iOS simulator import, rename/delete, conflict, multi-chunk and deleted-vault cases |
| Interrupted work | Recover journal/partial transfer/apply before new scan; metadata destination guards, capacity reservation, authenticated resume; unsafe/partial inventory blocks rather than deleting | Durable prompt-backed checkpoints; coordinated descriptor-relative no-follow file operations; root identity on every access; drain operations before releasing run | Android `EngineRuntimeTest`, `FolderAccessTest`, interop tests; iOS simulator kills at explicit chunk/commit/publication hooks |
| Background/lifecycle | Explicit per-vault opt-in, notification permission, visible dataSync foreground service; JobService fallback; boot/unlock schedules deferred work, not prohibited immediate service startup; quotas/timeouts/retry fairness | Foreground activation/periodic passes; opt-in BGProcessingTask; expiration cancels/drains; notification requests; no always-on service or independent background transfer | `ResumeReceiverTest`, `SyncServiceTest`, `SyncOwnershipTest`; iOS simulator calls background path directly, not proof of OS delivery |
| Independent ownership | One active writer per vault; bounded four-worker scheduling, policy generations, fair queue, timeout/cancellation I/O drain; jobs must not take live-service ownership | One engine per vault, up to two concurrent vault runs; actor-serialized file operations, cancellation drains before releasing folder | Android ownership tests; iOS simulator second vault progresses while first blocked |
| Disconnect/remove | Confirmation; stop/drain, durably queue private cleanup, remove credentials/unused keys; never delete shared files or remotely revoke device | Refuse while active/busy; durably queue cleanup; remove Keychain/private journals, retain visible folder; not remote revocation | Android coordinator/ownership tests; iOS simulator disconnect and XCUITest cancellation |
| Pinned widget | One selected vault for all widget instances; name/status/last success; tap navigates to vault; never syncs | Same selection semantics; App Group status file and WidgetKit extension; deep link opens vault; never syncs | Android `PinnedVaultWidgetTest`; iOS simulator group-file checks and XCUITest deep link/pin/unpin |

Primary source trees:
[`apps/android`](../../apps/android), [`apps/ios`](../../apps/ios).
Behavior/limitations: [Android guide](../../apps/android/README.md),
[mobile specification](../../docs/mobile.md),
[Android recorded acceptance](../../docs/android-implementation.md),
[iOS guide](../../apps/ios/README.md),
[iOS recorded acceptance](../../docs/ios-implementation.md).

Historical Android physical Pixel 9/Android 17, Doze/reboot and 50 GB acceptance
is **user-reported** in the baseline docs. Historical iOS full-client evidence is
simulator-only (iOS 27.2); minimum deployment is iOS 18, and physical acceptance,
signing/distribution, external-editor/bookmark behavior, real cellular/LAN and OS
background delivery remain open there. Neither history is a Blood Mobile result.

## Existing persisted formats / migration obligations

There is **no migration/importer in this preview**. Do not point a different
runtime at existing state or reset it to get past a mismatch.

### Android

Sources: [`AppStore.java`](../../apps/android/app/src/main/java/org/nanosync/mobile/AppStore.java),
[`EngineRuntime.java`](../../apps/android/app/src/main/java/org/nanosync/mobile/EngineRuntime.java),
[`FolderAccess.java`](../../apps/android/app/src/main/java/org/nanosync/mobile/FolderAccess.java),
[`journal.ts`](../../apps/android/engine/journal.ts).

- Private no-backup `nanosync/config.enc`, Android `AtomicFile` recovery including
  `.bak`. Envelope: byte `1`, 12-byte IV, AES-GCM ciphertext with 16-byte tag;
  Keystore alias and AAD both `nanosync.config.v1`. Corruption/key loss fails
  closed, not empty configuration. The JSON normalization has defaults, not a
  desktop SQLite migration ledger.
- Top-level `allowHttp`, `defaultMobile`, `mobilePrompted`, `servers`, optional
  `pinnedVaultId` and durable `cleanupJournals`. Each server has its own local
  `id`, separate `deviceId`, alias/origin/name/fingerprint, `sessionToken`,
  approved `token`, enrollment status/errors, nested vaults. Vault connection
  `id` is separate from remote `vaultId`; preserve root path, `masterKeyHex`,
  `background`, `paused`, `mobilePolicy` (`default`/`allow`/`wifi`), status,
  last success, conflicts/progress/pending counts, initial completion and
  terminal `serverDeleted`. Secrets belong only inside native protected storage,
  never Blood frames or ordinary preferences.
- Per-connection `nanosync/journals/<UUID>/state.json` is **JSON journal version
  1**, atomically written and file-synced. It carries observed/accepted/applied
  heads, exact frozen proposal request + standard-base64 encrypted manifest,
  prepared/accepted state + accepted sequence, reconciliation branch anchors,
  entries/metadata/hash/revision, conflicts, pending apply baselines/files/
  verified offsets/destination preconditions/removed paths/ignore policy,
  chunk-reference mappings, and durable garbage IDs. Empty `{}` initializes;
  a nonempty unsupported version is rejected. Preserve insertion order for the
  bounded FIFO cache and defaulted legacy `garbage`/`reconciliation` fields.
- `stages/<UUID>` contains bounded plaintext chunk/apply data. Private
  `commit-intent.json` version 1 records root, target, stage ID, random token,
  parent device/inode and (once created) temporary device/inode. Shared temporary
  names are `.nanosync-tmp-<token>.stage`; cleanup requires the durable identity
  mapping, never wildcard deletion. Private stages survive commit until the
  journal authorizes deletion. The ordinary-edit metadata guard is **not** an
  adversarial atomic compare-and-swap.
- Widget selection stays in protected config; the renderer reads only a redacted
  snapshot. Last-success handling accepts epoch milliseconds or ISO text. Shared
  plaintext roots are not desktop `.nanosync`/`local.sqlite` replicas.

### iOS

Sources: [`Client.swift`](../../apps/ios/Sources/Client.swift),
[`Files.swift`](../../apps/ios/Sources/Files.swift),
[`Engine.swift`](../../apps/ios/Sources/Engine.swift),
[`engine.ts`](../../apps/ios/engine.ts),
[`PinnedVault.swift`](../../apps/ios/WidgetShared/PinnedVault.swift).

- Application Support `settings.json`: native Codable Settings (no explicit
  schema version), atomic writes with
  `completeFileProtectionUntilFirstUserAuthentication`, excluded from backup.
  Contains servers (UUID is also enrollment device ID, origin/name/fingerprint/
  status), separate vaults (connection UUID, serverID, remote descriptor, Folder,
  pause/background/policy/deleted/date/conflicts/error), optional cellular choice,
  HTTP setting, cleanup queue and pinned UUID. Codable UUID/Data/Date encodings
  are not the Android config types (Data base64, default Swift Date seconds since
  2001-01-01).
- Session token per server UUID and master-key hex per vault UUID are generic
  password Keychain items, service = bundle identifier,
  `AfterFirstUnlockThisDeviceOnly`. Password/recovery text is not saved. A new
  bundle ID cannot assume access to the old app's Keychain or sandbox.
- Folder stores name, `dev:ino` identity, optional bookmark data and original
  resolved path. Only local same-volume folders are accepted, not iCloud or
  arbitrary providers. Security-scoped access is reacquired per run. Missing,
  replaced, stale or inaccessible roots block; they are not empty inventories.
- Application Support `<connection UUID>/journal` uses the **same version-1 JSON
  Journal** as Android via the shared portable engine; fresh journal is `{}`.
  Swift's hidden WKUIDelegate `prompt` reply acknowledges a checkpoint only
  after synchronizing `checkpoint` and renaming it to `journal`, retaining raw
  JSON order. Other bridge requests are asynchronous. UUID-named private stages
  are preserved until journal cleanup; `replacement` is the commit copy, cleaned
  before journal reads. Metadata uses microsecond mtime and `fileKey`, unlike
  Android millisecond mtime. Shared roots are not desktop SQLite journals.
- Widget App Group `Widget/pinned-vault.json`: Codable UUID/name/redacted status/
  optional Date, atomic protected write; deep-link scheme/group are derived from
  bundle settings. Do not reuse this public status file for credentials. App-owned
  Documents vaults are deleted on uninstall, including unsynced edits.

### Future migration must prove, not assume

Preserve pending enrollment identity and secret ownership; root authorization and
non-overlap; user pause/background/network policy; pinned-vault selection; exact
frozen proposals/accepted sequences; all head anchors, apply/stage ownership and
ignore-policy checkpoints. Authenticate resumed content and retain external edits
before any applied-head advance or cleanup. Tests must cover interrupted migration
and unsupported/corrupt input without changing the old state. A new store must
not interpret an unconverted JSON journal as empty or silently re-enroll. Desktop
version-7 SQLite compatibility is **not** mobile journal compatibility. Migration
and actual engine/platform adaptation are separate work, not implemented here.

## Pinned Blood Mobile: what exists and what is missing

Reviewed [upstream at `3a38d458aedd8ffe67a973c8a4335eb111914897`](https://github.com/FireSquid6/blood-mobile/tree/3a38d458aedd8ffe67a973c8a4335eb111914897):
README, CONTRACT, BINARY, framework view/effect/service/provider/files/binary APIs,
example bridge/tests, Android Gradle/manifest/JNI/tooling and iOS Runtime/tooling.
It is a prototype. Its `sync` example does enrollment/discovery/folder selection/
widget pinning, **not file synchronization**. Its engine-like example utilities
are not substitutes for Nanosync's shared engine.

| Boundary | Supplied upstream | Adapter/parity gap |
| --- | --- | --- |
| UI and ABI | Pure Event→Frame, stable keyed controls, C pointer/length ABI; opaque packet snapshot, commit-before-effects, lifecycle callbacks | Current preview implements only informational routes. No native `nanosync` launch selector, packaging, dashboard parity, accessibility or visual proof. Both upstream launchers allowlist four demos and compile `demo`. |
| Native effects | Async callback IDs, cancellation/replacement, HTTP, secure storage, prefs, permissions, folder handles, notification/widget/background operations | Effect batches are not sequential transactions; dependent actions require completion acknowledgements. No mobile Nanosync coordinator, durable journal service or drain/ownership adapter is wired. `caps`/providers are not a native permission sandbox. |
| Shared Blood engine | Existing `nanosync_protocol`/`nanosync_sync`/`nanosync_replica` already implement protocol, reconciliation and recovery | Reuse them, do not fork. Current replica expects SQLite `local.sqlite`, POSIX Fs/Libc, synchronous services, native install primitives; `nanosync_http.Native` links libcurl, crypto links OpenSSL, Unicode links libunistring. No native mobile SDK packaging/provider wiring or JSON-journal migration is supplied. `replica/install.c` rename implementation is Linux-only, returning ENOTSUP elsewhere; do not call the shared engine mobile-ready. |
| Transport | Platform TLS, no redirects, 16 MiB HTTP limit, progress/blob handles, Wi-Fi policy; debug cleartext only explicitly opted-in `127.0.0.1:<port>` | Baseline has scoped origin + `/v1/`, header/method/body limits (8 MiB), global HTTP opt-in beyond debug loopback. Need parity validation without relaxing TLS. iOS upstream cannot guarantee atomic Wi-Fi-only binding on wired handoff. Raw generic HTTP effects do not enforce Nanosync request authority. |
| Files | Opaque folder handles/private root; no-follow guarded reads, shallow listing, digest/capacity; 4 MiB chunks, same-root `.blood-stage-*`, atomic no-replace move/create commit | Native Files/All Files authorization and durable root identity must map correctly. Upstream opaque `version` guards and consumed same-root stages differ from baseline metadata guards and retained private stages. Listing caps at 4096 children and rejects reserved names; reconcile path/ignore/NFC/case rules without skipping user data. Generic primitives alone do not implement apply journaling or crash recovery. |
| Binary/crypto | Process-local blobs (16 MiB each, 64 MiB total, 1024 handles), native hash/HMAC/HKDF/AES-GCM, clocks/UUIDs | No durable blob identity or guaranteed zeroization. Must adapt established protocol operations with fixture/interop proof and bounded chunks; no whole 50 GB file in state/JSON. No crypto or new sync engine is added here. |
| Durable state/secrets | Plain preferences vs Keychain/Keystore-backed secure storage; only counter/todos example snapshots may persist | Not the Android config envelope or iOS Keychain namespace; no migration. `secure` only masks UI, does not protect state. Credentials must stay out of persisted/plain frames, prefs, logs, widgets and notifications. Current bridge emits no effects or secret values. |
| Background | Android persisted JobScheduler + foreground dataSync, iOS BGAppRefresh + finite foreground extension; headless runtime starts separately | Not Android's multi-vault fairness/service drain/reboot coordinator or iOS baseline BGProcessingTask. OS delivery/expiration, preference preservation, secret availability and durable per-vault ownership remain unproved. Never promise uninterrupted execution. |
| Native tooling | Android arm64-v8a API 28+ / target 37, NDK 28.2.13676358 + Gradle/JDK21; iOS arm64 simulator 17.4+ and WidgetKit script | Baseline Android min API 31 and Linux x86_64 emulator images; baseline iOS min 18. Upstream SDK flake only aarch64-darwin. Native libraries, architecture/SDK compatibility, launch allowlists, app IDs, entitlements and signing are not configured for this preview. See exact blocked-host evidence in README. |

No new native service, mobile-sync feature, schema conversion or release routing
is included. The native source pin is available for later **approved** platform
work; it is not evidence that native build/launch succeeded here.
