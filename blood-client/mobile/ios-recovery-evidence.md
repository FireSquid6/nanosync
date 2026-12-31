# iOS native recovery: offline verification

Built on Apple Silicon with Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`), Xcode 27.3 (`27C47`), the iOS 27.3 SDKs and an owned iOS 27.2 iPhone 18 Pro simulator. The deployment target of both slices is iOS 18.0. The SDK's `_string.h` declares `timingsafe_bcmp` available on iOS since 10.1.

The optional `mobile/recovery` Blood package depends only on `nanosync_protocol`. The supported entry point is `nanosync_ios_recovery_unlock` in `mobile/ios/recovery/recovery.h`. It accepts a borrowed 70-byte display (the shared decoder accepts only its ASCII UTF-8 subset), the existing bounded wrap JSON, and an exact canonical 36-byte UUID. The output is a disjoint caller-owned 32-byte span. Rejection and a Blood trap leave it unchanged; the C shim inspects the thread's trap code immediately and publishes only on authenticated success. Use the Swift/Xcode linker for the archive. The generated `recovery_internal.h` is for the shim and test only. The archive is not wired into either preview or either legacy app.

Blood wipes its mutable decode, derived-key and master buffers on structured exits. Swift wipes the mutable plaintext it receives from CryptoKit, and the C shim wipes staging even after a Blood trap. CryptoKit's opaque internal storage and compiler/runtime copies are not under the shim's control; Blood `defer` is not a trap cleanup guarantee. The caller must erase its recovery and output buffers. No fixture bytes are printed by the check.

## Reproduce the simulator and device builds

From the repository root (the original scratch path was `/tmp/nanosync-recovery-t6h`):

```sh
set -eu
out=$(mktemp -d /tmp/nanosync-ios-recovery.XXXXXXXX)
sim=
mkdir "$out/devices"
simctl() { xcrun simctl --set "$out/devices" "$@"; }
cleanup() {
    if [ -n "$sim" ]; then
        simctl delete "$sim" || return
    fi
    rm -rf -- "$out"
}
trap cleanup EXIT
sim=$(simctl create 'Nanosync Recovery' com.apple.CoreSimulator.SimDeviceType.iPhone-17 \
    com.apple.CoreSimulator.SimRuntime.iOS-27-2)
bash blood-client/mobile/ios/recovery/build.sh "$out"
simctl bootstatus "$sim" -b
simctl spawn "$sim" "$out/ios-sim-arm64/recovery-check"
xcrun nm -u "$out/ios-sim-arm64/recovery-check" | grep '_timingsafe_bcmp$'
xcrun nm -gU "$out/ios-sim-arm64/libnanosync_ios_recovery.a" | grep '_nanosync_ios_recovery_unlock$'
! xcrun otool -l "$out/ios-arm64/recovery-check" | grep LC_CODE_SIGNATURE
```

The same build script produced `ios-sim-arm64/{libnanosync_ios_recovery.a,recovery.h,recovery-check}` for IOSSIMULATOR and `ios-arm64/{libnanosync_ios_recovery.a,recovery.h,recovery-check}` for IOS. `vtool` and `lipo` confirmed the platforms and arm64 architecture. The iOS device probe was linked unsigned and was not installed or run.

The optimized simulator probe passed: exact master bytes from the existing legacy TypeScript display/wrap/master vector mirrored in `sync/recovery_tests.blood`; a valid wrong recovery key, valid wrong vault, bad checksum, bad tag, invalid UTF-8, malformed JSON, unsupported wrap version, noncanonical UUID, lengths, nulls and overlap. It also passed a canary test where the simulator's test-only shim first stages a real CryptoKit-authenticated key, then triggers a real Blood entry trap before publication. The ordinary unlock still passed afterward. The provider implements seal for the service contract, but this slice does not expose wrapping and did not run a mobile seal round trip.

## Regression checks

Run these before cleaning up `$out` and `$sim` above:

```sh
(
    cd blood-client
    blood --db "$out/gates-db" check
    blood --db "$out/gates-db" lint protocol/recovery.blood mobile/recovery/recovery.blood
    blood --db "$out/gates-db" test protocol --engine native
    blood --db "$out/gates-db" test mobile --engine native
)
preview="$out/preview"
mkdir -p "$preview"
(cd blood-client && blood --db "$out/gates-db" build nanosync_mobile \
    --target ios-sim-arm64 --emit staticlib --emit-header "$preview/mobile.h" \
    -o "$preview/libnanosync_mobile.a")
xcrun nm -u "$preview/libnanosync_mobile.a" > "$preview/undefined.txt"
! grep -E 'nanosync_(kit_|ios_recovery_)|timingsafe_bcmp' "$preview/undefined.txt"
xcrun --sdk iphonesimulator clang -target arm64-apple-ios18.0-simulator \
    -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -std=c11 -Wall -Wextra -Werror \
    -I "$preview" blood-client/mobile/ios/abi.c "$preview/libnanosync_mobile.a" -o "$preview/abi-check"
simctl spawn "$sim" "$preview/abi-check"
git diff --check
```

Workspace check and Blood lint passed. Protocol tests passed 14/14, mobile tests 7/7, and the unchanged iOS preview ABI check passed. The Mac isolation command in `mobile/recovery-core-evidence.md` also passed 20/20 with `nix develop --offline`, `blood --db "$scratch/db" test --engine native`, and the same copied sources/manifests. Codehygiene (`python3 ~/.pi/agent/skills/codehygiene blood-client/mobile/ios/recovery/{recovery.h,unlock.c,check.c} --check --no-color`, with the local Nix Python 3.13 NumPy on `PYTHONPATH`) reported one naming false positive for the generated Blood trap function call, left as-is. It does not cover Swift or Blood.

The owned simulator (`2F2E669B-82AF-4449-96D1-56E0084C92CD`) was deleted. The independent rerun linked both slices and passed the same recovery probe on another owned simulator (`35D26623-C968-410A-BA07-24845EBFDB34`), then deleted it and verified its private device set empty. A disposable `minibox-one` checkout with the patch applied passed 120 native protocol/HTTP/sync/replica/mobile tests and workspace check. No live endpoints, licensing, signing credentials or device deployments were used. Android and legacy apps were not rebuilt.
