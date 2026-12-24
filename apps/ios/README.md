# Nanosync for iOS

A native SwiftUI dashboard for existing vaults. The deployment target is iOS 18; only the iOS 27.2 simulator has been exercised. This is a source build, not a signed release. Start with a **disposable vault**. See [acceptance and remaining checks](../../docs/ios-implementation.md).

## Build and run headlessly

Install Xcode with an iOS simulator runtime on Apple Silicon. From the repo root:

```sh
nix develop
bun install --frozen-lockfile
xcrun simctl list devices available
export IOS_SIMULATOR=YOUR_SIMULATOR_UUID
xcrun simctl bootstatus "$IOS_SIMULATOR" -b
output=$(mktemp -d)
bash apps/ios/build.sh "$output"
xcrun simctl install "$IOS_SIMULATOR" "$output/Build/Products/Debug-iphonesimulator/Nanosync.app"
xcrun simctl launch "$IOS_SIMULATOR" org.nanosync.ios
```

For an iPhone, use a development team that supports App Groups and a trusted, unlocked device in Developer Mode. Register `group.$BUNDLE_ID` and enable it on both `$BUNDLE_ID` and `$BUNDLE_ID.widget` in the team's signing configuration. Set `NANOSYNC_BUNDLE_ID` (not `PRODUCT_BUNDLE_IDENTIFIER`) so the app, widget, and group use the same base ID. Export `NANOSYNC_BUN=$(command -v bun)` in the shell launching Xcode or set the build setting to an absolute Bun path. No JavaScript is fetched at runtime.

```sh
export NANOSYNC_BUN=$(command -v bun)
output=$(mktemp -d)
xcodebuild -project apps/ios/Nanosync.xcodeproj -scheme Nanosync -configuration Debug \
  -destination "platform=iOS,id=$DEVICE_UDID" -derivedDataPath "$output" \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM_ID" NANOSYNC_BUNDLE_ID="$BUNDLE_ID" build
xcrun devicectl device install app --device "$DEVICE_UDID" \
  "$output/Build/Products/Debug-iphoneos/Nanosync.app"
xcrun devicectl device process launch --device "$DEVICE_UDID" "$BUNDLE_ID"
```

## Connect and operate

1. Choose a cellular default, then tap **Add server**. Enter a dedicated HTTPS origin (no path), owner password and device name, then tap **Enroll**. For a local HTTP test server only, first enable **Allow insecure local HTTP** under **Settings** (gear icon). HTTP exposes passwords and tokens. System TLS and App Transport Security still apply.
2. Compare the verification code before approving the device in `/admin` or via the CLI. Tap **Check approval / resume**, even after restarting the app. A denied or expired request requires removing that server and enrolling again.
3. **Connect existing vault**, select the vault, and enter its recovery key. By default, files appear under **Files → On My iPhone → Nanosync**. The experimental picker accepts writable local folders; existing non-ignored content is uploaded and reconciled. Avoid iCloud, third-party providers, and folders with unsaved edits. An unavailable or replaced root blocks sync; restore it rather than clearing app data.
4. Edit files in place. Foreground reconciliation runs on activation and periodically while open. Tap the vault to see its status and controls. **Pause** stops automatic runs. **Sync now** (the refresh button) and **Sync once with cellular** leave preferences unchanged. **Background sync** requests best-effort iOS processing, not continuous transfers. Return to the foreground to resume deferred work.
5. Conflicts preserve both versions. Read any recovery instructions before modifying a partially applied folder or changing `.nanosyncignore`. If the server deletes a vault, sync stops without deleting local files. Disconnect forgets private state, not the visible folder; it does not revoke the device on the server.

During any sync, the vault shows a progress bar. Download progress is for the current file; phases without a known total show an animated bar.

Files and staging are plaintext on the device. Use a passcode and retain recovery keys outside the app. **Uninstalling deletes app-owned folders, including any unsynced edits.**

### Home-screen widget

Tap **Pin to widget** on a connected vault, then add Nanosync's small **Pinned vault** widget from the Home Screen widget picker. Every copy shows the same vault; pin another vault to switch, or use **Unpin from widget** to clear it. Tapping the widget opens the vault. The widget displays the vault name, last recorded status and last successful sync on your Home Screen. Refresh is best-effort and the widget does not run sync.

## Verification

```sh
bun x tsc -p apps/ios/tsconfig.json
bash apps/ios/verify.sh
# Alternative: run just the interop tests over opt-in loopback HTTP on an already booted simulator
IOS_SIMULATOR=YOUR_SIMULATOR_UUID bun apps/ios/simulator.ts
```

`verify.sh` creates and removes a disposable iPhone 17e simulator, including its temporary TLS trust entry. It needs Xcode's simulator runtime, Bun and OpenSSL. The test provisions a temporary server with production handlers, an independent mobile-engine peer and a unique fixture app. It reports directory listing and file hashing counts and timings separately for a sync with no changes. The counts are checked; timings are diagnostic, not performance thresholds. The `SIMULATOR_TEST` launch driver and interruption hooks are excluded from normal builds. Do not manually set `IOS_DISPOSABLE_TLS` on a personal simulator.

## Standalone diagnostic probe

The older `spike/` target is separate. It uses no real vault files or credentials. The commands below are for the **probe**, not the sync app.

### Run the probe on an iPhone

Connect and unlock the iPhone, trust the Mac, and enable Developer Mode if prompted. Xcode needs a signed-in Apple Account and a development team (a Personal Team is fine). Use your team's ID, a unique bundle identifier, and the physical iPhone's UDID from `xcrun devicectl list devices`. Ignore simulator entries.

```sh
export NANOSYNC_BUN=$(command -v bun)
bundle=org.example.nanosync-probe # Replace with your own unique identifier.
output=$(mktemp -d)
xcodebuild -project apps/ios/spike/Probe.xcodeproj -scheme WebKitProbe \
  -destination "platform=iOS,id=$DEVICE_UDID" -derivedDataPath "$output" \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  DEVELOPMENT_TEAM="$TEAM_ID" PRODUCT_BUNDLE_IDENTIFIER="$bundle" build
xcrun devicectl device install app --device "$DEVICE_UDID" \
  "$output/Build/Products/Debug-iphoneos/WebKitProbe.app"
xcrun devicectl device process launch --device "$DEVICE_UDID" "$bundle"
```

In **Device checks**:

1. Tap **Prepare sample file**, then **Read original path**. It should say the edit is not verified. In Files, find **On My iPhone → Nanosync Probe → Probe Vault → edit-me.txt**. Use an external editor that opens Files documents in place, append `Edited in place` on its own line, then save without exporting a copy. Return to the probe and tap **Read original path**. Expect **Pass**.
2. Tap **Replace edited sample and read back**. Expect **Pass**, then reopen the same path in the editor and confirm it now includes `Replaced by Nanosync Probe`. Tap the button again; expect **No changes made**. The probe refuses to replace files with unexpected contents. To repeat from scratch, delete just `edit-me.txt` in the probe's sample folder and prepare again. Record the iOS version and editor used; these checks cover the synthetic sample, not production sync or every Files provider.
3. On the same LAN as the server, enter its HTTPS origin (for example `https://sync.example.com:8443`) and tap **Check server**. The hostname must resolve to the LAN endpoint on the iPhone and match a certificate it already trusts. Grant local-network access if prompted. Expect **Pass** only if the server returns HTTP 200 and advertises Nanosync's v1 protocol and formats. Try plain HTTP (rejected before sending) and, if iOS shows a local-network permission for the app, turn it off in Settings and repeat against the LAN endpoint (must fail). For a meaningful LAN check, use an endpoint inaccessible from outside that LAN. The probe does not bypass TLS warnings or follow redirects.
4. Open **WebKit** and check that the crypto vector and full-size chunk round trip passed.

## Simulator WebKit check

```sh
output=$(mktemp -d)
bash apps/ios/spike/build.sh "$output"
xcrun simctl list devices booted
```

Set `device` to the UUID of a booted simulator, then run:

```sh
bundle=org.nanosync.ios.webkit-probe
xcrun simctl install "$device" "$output/WebKitProbe.app"
container=$(xcrun simctl get_app_container "$device" "$bundle" data)
report="$container/Library/Application Support/webkit-probe.json"
rm -f "$report"
xcrun simctl launch --terminate-running-process "$device" "$bundle"
```

Check the **WebKit** tab or run `plutil -p "$report"` after the probe finishes. Expect `ok => true`. This uses a bundled `file:` page with the Android engine's restrictive Content Security Policy.

## macOS checks for the device probe

```sh
output=$(mktemp -d)
xcrun swiftc -swift-version 6 apps/ios/spike/DeviceChecks.swift \
  apps/ios/spike/DeviceChecksTest.swift -o "$output/device-checks"
"$output/device-checks"
```

These checks exercise fixture preparation, coordinated reads and atomic replacement at the original path, and HTTPS input and response validation. They do not test another app, phone permissions, or a real LAN connection.
