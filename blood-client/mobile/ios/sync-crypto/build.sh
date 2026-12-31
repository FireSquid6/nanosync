#!/bin/bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1

src=$(cd -- "$(dirname -- "$0")" && pwd)
client=$(cd -- "$src/../../.." && pwd)
out=$(cd -- "${1:?provide an existing private scratch directory}" && pwd)
workspace="$out/proof-workspace"
member=mobile/ios/sync-crypto
mkdir -p "$workspace/$member/proof" "$workspace/sync-native"
cp -R "$client/protocol" "$client/http" "$client/sync" "$workspace/"
# Blood resolves sync's test dependency even though the proof doesn't build it.
cp "$client/sync-native/"*.blood "$workspace/sync-native/"
cp "$src/package.blood" "$src/crypto.blood" "$workspace/$member/"
cp "$src/proof/package.blood" "$src/proof/proof.blood" "$workspace/$member/proof/"
printf 'Workspace { members: ["protocol", "http", "sync", "sync-native", "%s", "%s/proof"], toolchain: "0.0.23" }\n' \
    "$member" "$member" > "$workspace/workspace.blood"

build_slice() {
    local sdk=$1 target=$2 triple=$3 dir="$out/$2" sysroot
    shift 3
    mkdir -p "$dir"
    sysroot=$(xcrun --sdk "$sdk" --show-sdk-path)
    (cd "$workspace" && blood --db "$out/blood-db" build nanosync_sync_ios_proof \
        --target "$target" --emit staticlib --emit-header "$dir/proof_internal.h" \
        --rt-prefix nanosync_sync_crypto_blood -o "$dir/libblood.a")
    xcrun --sdk "$sdk" swiftc -target "$triple" -sdk "$sysroot" -O \
        -swift-version 6 -warnings-as-errors -import-objc-header "$dir/proof_internal.h" \
        "$src/SyncCrypto.swift" "$src/proof/Probe.swift" "$dir/libblood.a" "$@" -o "$dir/sync-crypto-check"
    xcrun vtool -show-build "$dir/sync-crypto-check"
    xcrun lipo -archs "$dir/sync-crypto-check"
}

build_slice iphonesimulator ios-sim-arm64 arm64-apple-ios18.0-simulator
build_slice iphoneos ios-arm64 arm64-apple-ios18.0 -Xlinker -no_adhoc_codesign
