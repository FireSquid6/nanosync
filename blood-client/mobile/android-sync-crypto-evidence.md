# Optional Android sync crypto

A Blood root can depend on `nanosync_sync_android` with `allow_ffi: true` and
`caps: [.Random]` (required by shared sync, not used by this provider), then
`provide { nanosync_sync_android.Android }` around existing sync calls. Compile
`SyncCrypto.kt` alongside the pinned Blood Mobile `Binary.kt` with the existing
`android/recovery/binary-hkdf.patch` applied to a scratch copy. This exposes the
existing RFC 5869 helper with its mutable scratch wipes; no key enters the blob
registry. Preserve `SyncCrypto`'s JNI-visible methods if minifying. The proof
is not a host API. No app routes through this provider, and it does not supply
`UnicodeNames` or replace the recovery provider.

A host JNI entry wraps the synchronous Blood operation with exported calls to
`nanosync_sync_android.JniScope.enter` and `.leave`, as in `proof/bootstrap.c`.
Pass the entering `JNIEnv` and the `SyncCrypto` class. Check the caller's
prefixed Blood trap status immediately after each export, call `leave` even
when the operation returns with a trap, and then leave the Blood thread
runtime. Do not cross a thread, suspend, or return to Java while in scope.
Only that JNI frame and thread own the borrowed refs and byte spans. The caller
must supply live storage with a disjoint mutable output; native validation
cannot check the allocation behind a pointer.

Each `Sha256.start()` owns a stream until `close`, even if update or finish
fails. Use `defer digest.close()` immediately after start. `finish` retires
JCA state; malformed lengths do not consume a live stream. Do not reuse a
closed handle or let it escape that scope. Scope exit releases any outstanding
JNI digest refs and native handles, including after a returned Blood trap; this
does not certify Blood trap unwinding or cleanup after process death.

SHA-256 (including streams), HmacSHA256 and AES/GCM use JCA; equal-length
prefix comparisons use `MessageDigest.isEqual`, after validating both spans
and the requested length. Empty HMAC keys use the equivalent zero-padded
form because `SecretKeySpec` rejects a zero-length key. GCM uses AES-256, 12-byte
nonces, a 16-byte appended tag, and at most 4 MiB of payload. Decrypt uses only
`doFinal` before copying authenticated plaintext. HKDF derives 32 bytes and
accepts at most 32,768 bytes of info, matching the desktop limit. Malformed
spans leave outputs untouched; validated AES failures or HKDF over-limit
rejections wipe the exact output span. Mutable adapter arrays are wiped best
effort. The adapter cannot wipe opaque JCA/VM copies or caller-owned input and
successful output. It emits no key material, plaintext, or exception text.

## Reproduce

Apple Silicon macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), pinned Blood Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`,
NDK `28.2.13676358`, Build Tools `36.0.0`, Gradle `9.8.2`, JDK 21. Use the already
realized SDK/emulator and Gradle cache. From the repository root:

```bash
(
  set -euo pipefail
  export BLOOD_OFFLINE=1
  scratch=$(mktemp -d /private/tmp/nanosync-android-sync.XXXXXXXX)
  export NANOSYNC_SYNC_CRYPTO_OUT="$scratch"
  trap 'rm -rf -- "$scratch"; test ! -e "$scratch"' EXIT
  mkdir "$scratch/gradle"
  cp -cR "${GRADLE_USER_HOME:-$HOME/.gradle}/caches" "$scratch/gradle/"
  (cd blood-client && blood --db "$scratch/gates-db" check &&
    blood --db "$scratch/gates-db" lint mobile/android/sync-crypto &&
    nix develop --offline path:. --no-write-lock-file --command \
      blood --db "$scratch/gates-db" test protocol http sync --engine native)
  bash blood-client/mobile/android/build.sh --sync-crypto --offline | tee "$scratch/build.stdout"
  apk=$(awk '/^Verified sync crypto APK: / {sub(/^Verified sync crypto APK: /, ""); print}' "$scratch/build.stdout")
  bash blood-client/mobile/android/accept.sh --sync-crypto "$apk" 5574 15079
  for run in "$scratch"/accept.*; do
    grep -Fx 'Exit: 0' "$run/cleanup.log"
    test ! -e "$run/home"
  done
  for port in 5574 5575 15079; do
    if lsof -nP -iTCP:"$port" -sTCP:LISTEN; then exit 1; fi
  done
  git diff --check
)
```

The two APKs have no requested permissions or app components; only the test
APK declares instrumentation. The private arm64 Android 37 Google APIs AVD
runs with non-loopback emulator egress blocked from boot and Wi-Fi and cellular
data disabled before install. USB and ADB discovery are disabled; no network
fixture, forwarding, reverse, or physical device is used. The build puts
Gradle state and its disposable debug signing key in scratch.

## Results

Workspace and isolated proof Blood check and scoped lint passed. All 64 native
protocol/HTTP/sync host tests passed. Android C compiled with `-Wall -Wextra
-Werror`, both APKs passed `apksigner`, and the shell scripts passed syntax
checks and ShellCheck 0.11.0 at warning level (following the sourced build).
The packaged AArch64 ELF pair targets API 28, has `0x4000` load alignment,
and needs only `libc.so`, `libdl.so` and the sibling `libsync_crypto.so` from
the bootstrap. There were no libcrypto/OpenSSL, curl or desktop Unicode
imports. The isolated workspace did not contain the desktop provider C sources.

Emulator `37.2.13.0` (`16740729`), AVD `NanosyncSyncCrypto_K43c6wEI`, reported
`arm64-v8a` and SDK 37. The actual shared Blood calls matched the exact Web Crypto
SHA-256/HMAC/HKDF/AES fixtures and exact legacy TypeScript chunk frame and
checksum, including decrypting the legacy frame. The proof checked an interleaved
empty/nonempty digest, post-final rejection, empty primitives, exact HKDF and
GCM caps, bad AAD, tampered ciphertext and tag, compare prefixes/lengths,
malformed pointers/lengths and output canaries. It checked the JNI scope missing
or failing to bind, and reclaimed an abandoned digest after a real Blood ABI
trap, then reran the shared vectors successfully in a fresh scope.
Instrumentation printed only status, including `PASS: Android shared sync crypto`
and `INSTRUMENTATION_CODE: -1` (success).

Cleanup uninstalled both packages, reaped the owned emulator and isolated ADB,
removed the private AVD/ADB home, and verified ports 5574, 5575 and 15079 were
free. The entire scratch tree (including all build and run logs and the debug
key) was removed. The independent rebuild and rerun passed all 64 host tests,
shared vectors, and five ABI checks in a new AVD `NanosyncSyncCrypto_dRpPWBld`.
Both APKs were uninstalled, the private AVD and scratch were removed, and
ports 5572, 5573, and 15081 were free. Sanitized output:
`.cache/mobile-platform/android-sync-crypto-review.log`.

The minimum remains API 28; runtime verification was API 37 only. No timing or memory-erasure measurement, physical-device runtime,
production app routing or live sync was tested.
