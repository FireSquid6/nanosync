# Opt-in iOS Blood Mobile preview

This separate SwiftUI app renders the existing `nanosync_mobile` read-only bridge.
It does not enroll, migrate, sync, access files or credentials, or run background
work. It does not replace the existing Nanosync iOS app.

## Build and verify

From the repo root on Apple Silicon macOS, use Blood 0.0.23, Nix, and an already
configured Xcode with iOS and Simulator SDKs, Clang 16+, and the installed general
iOS 27.2 simulator runtime. This procedure does not install tools, accept licenses,
change Xcode selection, or configure signing.

```sh
(cd blood-client && blood pkg fetch) # verifies the existing lock; add --offline if fully cached
bash blood-client/mobile/ios/build.sh
bash blood-client/mobile/ios/accept.sh
```

`build.sh` resolves the existing runtime lock and applies `Runtime.patch` to a
copy of the pinned Swift runtime in `.cache/mobile-ios/`. The patch fixes the app
selection to `nanosync` and removes the demo's effect execution, persistence,
and background registration. The host checks for Blood traps and rejects effectful,
persistent, or unsupported frames before committing the in-memory route. The
pinned `Mobile.swift` SwiftUI renderer builds unchanged. The app links the
actual `ios-sim-arm64` `nanosync_mobile` static library with its generated C
header, targets iOS 18, and uses the unique bundle ID `org.nanosync.blood.preview`.
The `ios-arm64` archive and header are also built and linked into an unsigned C
ABI probe; the device probe is for link/ABI inspection, not installation.

`accept.sh` creates an iPhone 17 in a fresh private device set, waits for it to
boot, installs and launches the app, runs the simulator C ABI probe, captures
logs and a screenshot, and deletes only that simulator UUID on exit. It does
not open Simulator.app or select an existing device. Inspect `overview.png`
under the printed evidence path: it should show “Nanosync mobile platform
preview”, the read-only warning, the two platform-gap buttons, and **Sync status preview**. The bridge log
must show an accepted frame and no rejected transitions. The probe checks the
iOS, standalone sync status, and Back routes at the ABI, not by tapping SwiftUI buttons. If the script is
forcibly killed before cleanup, recover its owned UUID from the evidence path's
`udid` file and delete it with `xcrun simctl --set "$run/device-set" delete "$udid"`,
where `run` is that exact evidence path.

See [verification evidence](../ios-evidence.md) for the native results and limits.

### Native Sync status taps (fixture checkpoint)

On `d19a0c2`, one XCUITest passed on an owned iPhone 17 simulator (iOS 27.2,
24B8117, Xcode 27.3). It tapped **Sync status preview**, checked the sample-only
notice and all three rows (Notes up to date, Photos syncing 2 of 5, Projects
needs attention), then tapped **Back** and verified the overview returned.

From the repo root, rerun against the existing simulator app from `build.sh`:

```sh
bash .cache/mobile-ios/preview-ui/run.sh
```

The scratch Xcode project, test, and script live in that ignored directory; they
are not in a fresh checkout. The script installs only the preview and targets
only the UUID it creates. Xcode rejected the private-set option, so the test used
an explicit default-set UUID with parallel testing disabled. The run deleted
its guest and verified the UUID was absent; the previously booted device list
was unchanged.

Local evidence: `.cache/mobile-ios/preview-ui/t41.XFuY401L/` contains
`PreviewUI.xcresult`, `summary.json`, `xcodebuild.log`, three PNG attachments
(see `screenshots/manifest.json`), and `cleanup.log`. An independent rebuild and
rerun on simulator `011BC5FB-B2F8-4065-9212-C66F6481CB0E` passed the same test
and verified cleanup; see `.cache/mobile-ios/preview-ui/t41.LzCgP6NN/`.
No live sync or physical-device behavior was tested.
