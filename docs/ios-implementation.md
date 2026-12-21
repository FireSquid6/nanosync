# iOS client implementation and acceptance

The [client and build instructions](../apps/ios/README.md) are in `apps/ios/`. The SwiftUI app is distinct from `spike/`. It builds for an iOS simulator and as an unsigned arm64 device Release. **Simulator-tested, not device-accepted or distributed.**

## Implemented

- Multiple servers and vaults, saved pending enrollment and verification code, existing-vault unlock, progress and last success, conflicts, pause, manual sync, per-vault cellular policy, one-run override, terminal deletion and non-destructive disconnect. Sessions and master keys are in Keychain; the password and recovery text are not saved.
- Swift owns Files storage, coordinated directory access, descriptor-relative no-follow operations, staging, replacement, and private journals. The default root is an app-owned Documents subfolder; other local folders use bookmarks. Root identity is checked on every access. Ignored files are not uploaded. There is no File Provider extension.
- `engine.ts` imports the same portable orchestration used by Android. The only shared engine change is an optional filename-collision check before applying. WebKit loads bundled content with a restrictive CSP and no web network access. Native `URLSession` enforces request scope, refuses redirects, and checks Wi-Fi policy. Local HTTP requires explicit opt-in; HTTPS trust checks are unchanged.
- Instead of changing the sync core's journal API, the iOS worker uses the private page's `prompt` delegate for synchronous checkpoints. No user prompt is shown. Swift replies after syncing the temporary journal and atomically renaming it. Other operations use async message replies. A failed checkpoint stops the run; cancellation drains file operations before releasing ownership.
- Opt-in `BGProcessingTask`, expiration cancellation, checkpoint recovery and optional notifications. Jobs use the same engine; transfers do not continue independently of iOS execution time.

## Evidence and limits

iOS 27.2 simulator tests use a disposable loopback server, real authentication and encrypted protocol traffic, and a second client running the Android engine with its filesystem test host. This is not a physical Android test or a Linux CLI run. The CLI's `/proc` ownership and descriptor checks require Linux.

- Passed HTTP opt-in, redirect refusal, untrusted certificate rejection and trusted HTTPS; enroll/approve across launches, recovery failure and unlock; populated-folder import, two-way edits, local ignores, rename/delete, concurrent conflicts, paused/manual runs, Wi-Fi policy on a simulated Wi-Fi route, and preference preservation.
- Passed overlapping-root refusal, replaced-root and symlink rejection, progress of a second vault while the first is blocked, multi-chunk transfer in both directions, recovery after interruption during download, replacement and publication, a direct call to the background reconciliation path, remote deletion, disconnect and local file preservation. The interruption harness exits the process at explicit checkpoints, not after a timer.
- XCUITest exercised first-run policy persistence, insecure-origin validation, the populated dashboard, conflict display, manual sync while paused and resume. The iOS and Android TypeScript checks and 16 portable Android host tests passed locally. The Android APK, Linux interoperability suite and Android device tests were not rerun on macOS.
- Physical checks outstanding: signed installation, minimum iOS version, Files and a genuine external editor, security-scoped picker reauthorization, real LAN permissions, cellular/VPN route changes, lock/reboot/low-memory behavior, actual OS background delivery/expiration, notification delivery and a 50 GB interrupted transfer. Only claim parity after those gates or documented sign-off on platform differences.

## Original implementation plan

The plan below records the initial design and proposed gates; the implementation status and deviations above supersede its early probe notes.

Build a separate native SwiftUI synchronization dashboard in `apps/ios`. Keep the [native Android app](mobile.md), its APK, UX, permissions, data and release pipeline intact. Both clients use the existing server and wire format; neither replaces the other. Swift owns the iOS UI, lifecycle, files, secrets and networking. The bundled sync engine is a worker, not a web UI.

The foreground beta is a milestone, not the parity release. Use [Android's documented behavior](../apps/android/README.md) as the acceptance baseline:

| Android capability | iOS plan |
| --- | --- |
| Multiple servers/vaults; resumable enrollment and admin approval; recovery keys; connect existing vaults | Same flows in the native dashboard |
| Complete non-ignored offline copies; populated-folder reconciliation; conflict preservation and reporting | Same sync semantics; one Files-visible replica per vault |
| Progress, last success, actionable errors, pause/resume, one-shot Sync now; non-destructive disconnect and remote deletion | Same controls and file-preservation guarantees |
| Global and per-vault mobile-data policy, Wi-Fi-only and a one-run exception | Same controls; enforce via the native transport |
| Select an existing shared local folder and edit in place | App-owned Files folder for beta; validate existing local folder selection for parity |
| Opt-in background sync, including initial sync, with visible status | Foreground only for beta; add best-effort native scheduling and visible status for parity. No Android-style always-running service promise |
| HTTPS including LAN, plus global opt-in for unencrypted HTTP | HTTPS only for beta; evaluate the Android-style HTTP opt-in before calling the release feature-complete |

## 1. Prove the platform choices first

- **Files:** Start with one app-owned, Files-visible `Documents` subfolder per vault, edited in place by other apps. This is the only plaintext replica; keep journals and staging out of `Documents`. Verify external edits with Files and a real editor, coordinated access and replacement, and how the app handles a moved or deleted root. iOS uninstallation removes app-owned folders; make that clear. Users can copy existing files into the Nanosync-owned folder through Files; the original folder stays outside sync. Verify populated-folder reconciliation before the first sync. Don't claim arbitrary Files/iCloud/provider support.
- **Engine:** Bundle the existing TypeScript engine with Bun at build time and try a locked-down `WKWebView` first. On the proposed minimum iOS version and current iOS, verify the local content origin actually provides WebCrypto, secure randomness and the other required web APIs; run real Nanosync crypto vectors and a chunk round trip, and test WebKit process termination. The Android host has synchronous `journalRead`/`journalWrite` calls that don't map directly to `WKScriptMessageHandler`. Make those bridge calls asynchronous end-to-end and await durable writes before proceeding; run Android regression tests. If secure local execution or memory use doesn't pass, stop and revisit the runtime choice before building the dashboard. Don't assume JavaScriptCore supplies browser APIs.
- **Transport and lifecycle:** On a physical iPhone, test native HTTPS to a public origin and to a LAN origin (including local-network permission denial), Wi-Fi-only behavior, and safe interruption on lock/suspend. Set the deployment target based on these results. Reject plain HTTP and retain normal system TLS validation.

**Progress:** A fresh [simulator probe](../apps/ios/README.md) run passed on iPhone 18 Pro (iOS 27.2): the fixed v1 vector and full-size chunk round trip passed through the native bridge. Xcode 27.3 also built the unsigned arm64 device target. This validates the bridge mechanism, not the full sync engine. The connected iPhone was eligible for deployment, but no installed provisioning profile matched the probe's bundle ID. Signed install, physical Files and HTTPS checks, the minimum iOS release, and device memory and process recovery remain unverified.

**Android regression baseline:** `bun run typecheck:android` passed; all 34 Android engine tests, including CLI interoperability, passed on Linux with the pinned project shell. Run interoperability on Linux: the test server's process ownership check relies on `/proc`. APK and device checks remain separate gates.

## 2. Build one real-server vertical slice

Reuse `packages/protocol` and `packages/sync-core` for wire validation, crypto and reconciliation; don't rewrite them in Swift or change the server. Once the spike passes, extract only the reusable orchestration from `apps/android/engine` that iOS needs. Keep platform entry points and adapters separate. Isolate any necessary Android bridge or build-wiring changes in a behavior-preserving refactor, gated by the existing Android host, APK build/lint and real-server acceptance checks.

Make journal persistence awaitable before moving the engine. Preserve Android's v1 journal and atomic replacement; acknowledge writes only after they are durable. Use deferred acknowledgments in tests to prove publication, file application, the applied head, and cache deletion cannot advance early. Keep the Linux journal implementation unchanged and rerun Android's real-server and lifecycle checks before extracting code.

Build a minimal Xcode target and Bun asset build step. Implement the Swift host: allowlisted messages from bundled code only, no remote navigation or WebView network access, origin-scoped `URLSession` requests that reject redirects, and bounded chunk I/O. Store tokens and vault keys in Keychain, with native private configuration, journal and stage storage. Validate paths under the vault root, reject symlinks and overlapping roots, and block if access or enumeration fails; never treat failure as an empty folder. Test case and Unicode name collisions before allowing destructive apply. Use coordinated reads and staged replacement with destination preconditions, capacity checks, and durable checkpoints. Give each vault one active writer; cancellation or runtime death must leave work resumable.

Ship the first slice as one foreground flow: enroll a device, display its verification code, resume after admin approval, select an existing vault, unlock it with its recovery key, and sync to a Files-visible folder. Prove edits made in Files or an external editor converge with the existing Linux client against a disposable server, in both directions. Kill the app during transfer and apply, then verify the next run recovers without losing an external edit or advancing the applied head early.

## 3. Complete the foreground dashboard

- Group independently managed vaults by server. Add progress, last success, actionable errors, conflict paths, pause/resume and **Sync now** while paused. Surface remote vault deletion as terminal without removing files. Disconnect/remove forgets private state and unneeded secrets but leaves the visible files. Keep the existing Field Guide palette with native accessibility and Dynamic Type.
- Add the global cellular default, per-vault inherit/allow/Wi-Fi-only choices, and a one-run manual override. Enforce policy in the native transport, including on route changes; disabling cellular by itself does not establish a Wi-Fi path. Report a blocked route separately from a sync failure.
- Reconcile on foreground entry for unpaused vaults and on manual request, including while paused. Stop foreground work safely when leaving the foreground and resume from the journal on the next eligible run. Do not schedule background processing or transfers in the first release.

## 4. Close the remaining Android parity gaps

- **Existing local folders:** Prototype the system folder picker with security-scoped access persisted across relaunch. Accept only local folders whose read/write access and coordinated replacement we can verify. Test populated folders, external edits, stale or revoked access, root moves and overlap with other vaults. If iOS cannot support a location safely, reject it visibly; if direct local linking proves infeasible, keep the copy-into-Files workflow and record the gap. Do not promise iCloud or arbitrary providers.
- **Background sync:** Add a per-vault opt-in and use `BGProcessingTask` for eligible reconciliation. Evaluate background `URLSession` for transfers that can be staged safely and reattached after relaunch; filesystem reconciliation and apply still require execution time. Reuse the foreground journal and single-writer rules. On expiration, stop or hand off safely and resume from checkpoints. Test initial sync, pause, network policy, lock, expiration, process termination and foreground recovery on a real device. Show enabled, active and deferred/blocked states; notify for actionable failures or conflicts with permission. iOS controls timing and may defer work until the next foreground launch, particularly after a force quit.
- **Optional plain HTTP:** Keep HTTPS as the default and leave system TLS validation unchanged. Check whether iOS App Transport Security configuration and the distribution policy allow the Android-style global opt-in for user-entered origins. If viable, warn that credentials can be exposed and enforce the opt-in in native transport before every HTTP request. If not, keep HTTPS-only and document that difference.

## 5. Release gates

- **Host/CI:** Reuse protocol and engine vectors and run Android host/build checks after extraction. Add a macOS simulator build and XCTest job for message validation, file operations, journal recovery and network-policy decisions. Document Xcode, Bun asset bundling, signing and simulator commands under `apps/ios/README.md`.
- **Interoperability:** Test with an unchanged server and second client: populated-folder reconciliation, `.nanosyncignore`, rename/delete, offline concurrent edits, conflicts, interrupted publication and apply, permission/enumeration failures, insufficient space, terminal remote deletion and non-destructive disconnect. Verify one blocked vault doesn't stall healthy vaults.
- **Physical iPhone:** Verify real external editing, LAN/cellular policy, process death and lock/suspend behavior on the minimum and current supported iOS versions. Complete a protocol-limit 50 GB transfer with interruption/resume on a device with enough capacity before claiming parity; small fixtures are not evidence for this. Distribute a signed TestFlight build once those gates pass, if distribution is in scope.

Ship the foreground beta as such. Before calling iOS feature-complete, demonstrate the parity items above against the same server and fixtures as Android, or get explicit sign-off on documented iOS limitations. Android distribution and upgrades remain independent of iOS signing or release readiness.

**Out of scope:** File Provider extension, selective/on-demand files, editor or file browser, vault creation, and server administration.
