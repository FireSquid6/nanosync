# Opt-in Android Nanosync preview

This debug APK hosts the **Nanosync** `nanosync_mobile` Blood reducer in
Jetpack Compose. It does not run the upstream `sync` demo or the legacy app.
The only UI actions are the two platform notes, a read-only sync status
screen, and Back; the session is held only in memory. The preview has no services, effect executor, app
permissions or persistence. It cannot enroll, migrate or sync. Keep using the
existing Android app. See [verification evidence](../android-evidence.md).

## Build on Apple Silicon macOS

Use Blood 0.0.23 and the **already realized** SDK referenced by the pinned
Blood Mobile flake. The script evaluates both source and SDK paths offline;
it does not enter the upstream shell, install/update SDK components, or accept
licenses. Required SDK contents: NDK `28.2.13676358`, Build Tools `36.0.0`,
API 37, platform-tools, cmdline-tools `23.0`, emulator `37.2.13` and
`system-images;android-37.0;google_apis;arm64-v8a`. The scripts also resolve the
already realized Zulu JDK 21.0.11 and Gradle 9.8.2 from the pinned flake and its
Nixpkgs input. Do not replace missing SDK components with unapproved downloads.

```sh
# From repo root; --offline uses existing Maven/Gradle caches.
bash blood-client/mobile/android/build.sh --offline
```

If the JVM dependencies are not cached, omit `--offline` to resolve the pinned
Gradle plugins and declared Maven dependencies (not SDK components).
`build.sh` prints a fresh `.cache/mobile-android/build.*` path. It copies the
Compose renderer, wire models, Gradle settings and JNI bridge from the locked
source, applies `bridge.patch` in that scratch directory, and compiles
`blood build nanosync_mobile --target aarch64-linux-android` with a generated
C header. It checks the merged preview manifest, debug signatures, packaged
ABI, JNI entry point and Blood exports. The debug APK and instrumentation APK
are disposable; the legacy and production paths do not use them.

## Run focused native acceptance

```sh
# Replace BUILD with the exact directory printed above.
bash blood-client/mobile/android/accept.sh "$PWD/.cache/mobile-android/BUILD/build/outputs/apk/debug/BloodMobile-debug.apk"
```

The script creates a fresh private AVD and adb home, uses `emulator-5580`
with a private adb server on port `15059`, and checks the console's AVD name
before installing or launching anything. If either port is occupied, supply a
free even console port (`5554`–`5584`, with its successor also free) and a free
private adb server port (`10000`–`65535`) as the second and third arguments.
No existing AVD or physical device is a valid target. This is headless; do not
open the emulator GUI.

The instrumentation test uses real JNI calls to check the platform and sync status routes, Back,
lifecycle, fresh-session reset, rejection without state changes, short-buffer
retry, demo rejection and fail-closed handling of persistence/effects or an
invalid packet length. It uses no clocks or sleeps. The acceptance script
waits for emulator readiness separately, launches the actual Activity, checks
its accessibility hierarchy, records `overview.png`, taps **Sync status preview**,
and checks the no-local-result state before recording `status.png`. It captures JNI
and Activity logs without event or frame payloads. `cleanup.log` records uninstall,
process shutdown and deletion of the isolated AVD/adb home. The build and
acceptance outputs remain under ignored `.cache/mobile-android/`.
