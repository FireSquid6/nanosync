# Android read-only preview evidence

**Passed on an owned headless ARM64 emulator.** This is the opt-in Nanosync
Blood bridge, not a release or a sync client. See the [reproduction guide](android/README.md).

## Host and exact tools

- Darwin arm64, macOS 27.2.1 (`26B131`); Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`).
- `nix eval --offline --no-write-lock-file --raw path:./blood-client/mobile#lib.runtimeSource.outPath`
  → `/nix/store/ahdzcr4czx019sfikigw8w777lsa7h89-source` (Blood Mobile
  `3a38d458aedd8ffe67a973c8a4335eb111914897`).
- `nix eval --offline --no-write-lock-file --raw "path:$runtime#devShells.aarch64-darwin.default.ANDROID_HOME"`
  → `/nix/store/pkn4adh13l0fs48bx4sm0p589n0in30m-androidsdk/libexec/android-sdk`.
  Reused NDK `28.2.13676358`, Build Tools `36.0.0`, API 37, and emulator
  `37.2.13.0` (build `16740729`). No SDK download, upgrade, license acceptance
  or `nix develop`.
- Java: `/nix/store/29wzlxcif969gqk4k0hxyw2bn73bd2b3-zulu-ca-jdk-21.0.11`.
  Gradle: `/nix/store/2hxbfvhcq7mg83nmjcvr5v02p94s2ryw-gradle-9.8.2/bin/gradle`.

## Build and APK

```sh
bash blood-client/mobile/android/build.sh --offline
bash blood-client/mobile/android/accept.sh "$PWD/.cache/mobile-android/build.wVAmC48r/build/outputs/apk/debug/BloodMobile-debug.apk"
```

Local build directory: `.cache/mobile-android/build.wVAmC48r/`. `build.log`
records `blood build nanosync_mobile --target aarch64-linux-android`, the linked JNI
bridge and a successful Gradle `assembleDebug assembleDebugAndroidTest`. Gradle
reported deprecations for Gradle 10; the pinned 9.8.2 build passed. Both APKs
verified with `apksigner`, using debug signing only.

| Artifact/check | Result |
| --- | --- |
| `build/outputs/apk/debug/BloodMobile-debug.apk` | `org.nanosync.blood.preview.android`; min API 28, target 37; 22,749,082 bytes; SHA-256 `869ba9fc3a6428891208fc5cd054ebb02e43039e39cf99bdb60e0a732cf6aef0` |
| `build/outputs/apk/androidTest/debug/BloodMobile-debug-androidTest.apk` | `org.nanosync.blood.preview.android.test`; 116,688 bytes; SHA-256 `50ddccdcbd9322be8cd329e2dc54b0205622a7fb709b2f19c4aa0fd0f4d2cb83` |
| `apk-libs.log`, `abi.log`, APK `.badging` | Only `arm64-v8a`; all three packaged libraries ELF64/AArch64 (`libmobile.so`, `libbridge.so`, Compose's `libandroidx.graphics.path.so`). JNI exports `Java_dev_blood_mobile_MobileBridge_step`, links against `libmobile.so`, which defines `mobile_dispatch`, `mobile_step` and `blood_last_trap_code`. |
| APK `.manifest` | No permission requests, services, receivers or providers; backup disabled. |
| Host Blood checks | `blood test mobile` 4 passed (cached in build); `blood test mobile --engine native` 4 executed and passed on macOS; `blood check mobile` passed; `blood lint mobile` 0 findings. |
| Readability/syntax | Bash syntax and whitespace checks passed. `codehygiene` 0.5.0 on patched JNI C flagged only the required JNI symbol name; it does not analyze Kotlin. |

## Emulator launch and cleanup

Local acceptance directory: `.cache/mobile-android/accept.5NX10kpf/`.

- `target.log`: newly created `NanosyncPreview_5NX10kpf`, exact serial
  `emulator-5580`, private adb server port `15059`, console name matched.
  `device-abi.log`: Google APIs API 37, `arm64-v8a`. No human display, existing
  AVD or physical device was used.
- `check.log`: `Nanosync JNI preview checks passed`, `INSTRUMENTATION_CODE: -1`.
  The Android instrumentation exercises both reducer routes, Back, lifecycle,
  unpersisted fresh state, rejection without state changes, no short-buffer
  writes, demo rejection, and packet guards against effects and persistence.
- `launch.log`: `Status: ok`, `LaunchState: COLD`, Activity
  `org.nanosync.blood.preview.android/dev.blood.mobile.PreviewActivity`.
  `native.log`: the Activity process logged `Blood dispatch returned a packet`
  from JNI and `Nanosync read-only frame accepted` from Kotlin; no trap,
  rejected transition, linkage error or crash was logged by the acceptance filters.
- `overview.xml` and `overview.png`: visible **Nanosync mobile platform preview**,
  the read-only disclaimer and the Android/iOS platform-gaps controls.
  PNG 320×640, SHA-256 `efff120d57a490af2dc0a327367e4888dacec8847ecfec33f65aa58098b621d9`.
- `cleanup.log`: both packages uninstalled, emulator PID `86930` and private
  adb PID `86925` reaped, scratch AVD and adb home deleted, exit 0. Independently
  confirmed no remaining listeners on `5580`, `5581` or `15059`.

The independent rerun resolved JDK and Gradle from the pinned flake rather than
fixed store paths. `build.Yka1xY9P` reproduced both APK hashes, and
`accept.sgEoxD81` reproduced the instrumentation result, cold launch, visible
screen, and accepted-frame logs. Both packages were uninstalled, the private
processes were reaped, the scratch home was removed, and all three ports were free.

These ignored artifacts are local to this checkout; rerun the scripts to
regenerate them. Native proof covers this read-only bridge only. No physical
Android, release, enrollment, sync, migration, storage or background workflows
were tested, and no production default changed.
