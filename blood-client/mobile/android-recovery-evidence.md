# Android native recovery: offline verification

Opt in with `build.sh --recovery` and `accept.sh --recovery`. This builds only a debug instrumentation pair (`org.nanosync.blood.recovery.android` and `.test`); neither APK requests permissions. The default Android and iOS previews, previous apps, and release routing do not use it.

`nanosync_protocol` still owns the recovery display, wire format, canonical AAD, and derivation inputs. Android and iOS share the Blood stage and C publication gate. The Android-only leaf links its `c_sources` into the Blood arm64 `cdylib`; Blood 0.0.23 keeps direct C JNI exports out of the dynamic symbol table, so a small NDK bootstrap DSO resolves the Blood-exported registration entry and registers the two debug native methods. There is no Android static archive.

The Android provider uses JCA SHA-256, `MessageDigest.isEqual` for equal lengths, and `AES/GCM/NoPadding` with a 128-bit tag. The scratch APK build patches the pinned Blood Mobile `Binary.kt` copy with zero fuzz to expose its existing RFC 5869 routine internally and wipe its mutable PRK and expansion buffers. It does not change HKDF, use the blob registry for keys, or alter the pin or upstream sources.

The JNI call borrows caller-owned arrays synchronously (the caller must not mutate them concurrently). Native copies into bounded scratch accept only a 70-byte display, 1–8,388,608 wrap bytes, a 36-byte vault ID and a separate 32-byte output. Validation and JCA failures reject with `0`; Blood traps return `-1`. Only authenticated success without a trap publishes the 32-byte master and returns `1`. Mutable native copies, JNI staging, Kotlin provider arrays and the shared Blood buffers are wiped best effort. Blood defers do not guarantee trap cleanup, and opaque JCA/VM/internal copies are not under the adapter's control. The caller must wipe its own display and output. The probe emits status only, not fixture bytes or exception messages.

## Reproduce on Apple Silicon

Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`), pinned Blood Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`, NDK `28.2.13676358`, Build Tools `36.0.0`, Gradle `9.8.2`, JDK 21. From the repository root with the pinned tools already realized:

```sh
bash blood-client/mobile/android/build.sh --recovery --offline
apk="$PWD/.cache/mobile-android/recovery-build.ZUUYMM7c/build/outputs/apk/debug/NanosyncDiscovery-debug.apk"
# Replace the scratch path above with the one printed by this build.
bash blood-client/mobile/android/accept.sh --recovery "$apk" 5582 15061
```

The two APKs were debug-signature verified. The target APK contained only `arm64-v8a/librecovery.so` and `arm64-v8a/librecovery_jni.so`; `abi.log` confirmed ELF64 AArch64, `0x4000` load alignment, stage/bind/trap and JNI bootstrap symbols, and the bootstrap dependency on `librecovery.so`. The final run used emulator `37.2.13.0` (`16740729`), a newly created `NanosyncRecovery_O110mPkg` AVD with `system-images;android-37.0;google_apis;arm64-v8a`, serial `emulator-5582`, and isolated adb port `15061`. Wi-Fi and mobile data were disabled before installing either APK; no forwarding or server was used.

`accept.O110mPkg/check.log` recorded `PASS: Android Blood + JCA legacy recovery and rejection isolation` and `INSTRUMENTATION_CODE: -1` (Android's success code, distinct from the JNI trap result). Exact legacy master bytes matched after a real late Blood trap with an already authenticated key in scratch. Rejection tests checked the output canary for the valid wrong display (also checked by the existing TypeScript decoder), valid wrong vault, bad checksum/tag, unsupported version, malformed JSON/UTF-8, noncanonical UUID, nulls, short/long sizes, oversized wrap and aliased output. Inputs remained unchanged. `cleanup.log` recorded both uninstalls, the emulator and adb processes reaped, the isolated home deleted and exit `0`; all three ports were free afterward.

## Regression checks

```sh
db=$(mktemp -d)
(cd blood-client && blood --db "$db" check &&
    blood --db "$db" lint mobile/recovery/recovery.blood mobile/android/recovery/recovery.blood &&
    blood --db "$db" test protocol --engine native && blood --db "$db" test mobile --engine native)
rm -rf -- "$db"
bash blood-client/mobile/android/build.sh --offline
bash blood-client/mobile/android/build.sh --discovery --offline
bash -n blood-client/mobile/android/{build,accept,discovery/build}.sh
git diff --check
```

Workspace check/lint passed, and native Blood tests passed (14 protocol, 7 mobile). The default Android preview built with no recovery libraries or added symbol references, and discovery APKs rebuilt. The iOS default simulator slice built and linked the ABI check without recovery imports. The iOS recovery regression from `ios-recovery-evidence.md` linked both arm64 slices; the unchanged CryptoKit fixture and trap check passed on a fresh owned iOS 27.2 simulator (`62769B8D-6EDA-467C-A170-642FB0634566`), then the simulator and scratch set were deleted. `codehygiene` on touched C and headers reported naming false positives for ABI symbols and status constants; it does not support Kotlin or Blood.

The independent rerun rebuilt both APKs with matching hashes
(`recovery-build.2aWVPKGt`), repeated the same pass in an owned arm64 emulator
(`accept.nStQPdXS`), and cleaned up both packages, private processes and AVD.
The iOS regression also passed independently on simulator
`02F67692-F272-41DD-82EF-10E4FB86A2CF`, which was deleted with its private set.
A disposable Linux checkout passed all 120 native protocol/HTTP/sync/replica/mobile
checks plus workspace check with the patch applied.

No Android API 28 runtime, physical devices, mobile seal round trip, live server, or releases were tested. The Android build targets API 28+, but runtime evidence here is only API 37 arm64.
