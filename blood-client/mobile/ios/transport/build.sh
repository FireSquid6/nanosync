#!/bin/bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1

src=$(cd -- "$(dirname -- "$0")" && pwd)
client=$(cd -- "$src/../../.." && pwd)
out=$(cd -- "${1:?provide an existing private scratch directory}" && pwd)
workspace="$out/proof-workspace"
member=mobile/ios/transport
mkdir -p "$workspace/$member/proof"
cp -R "$client/http" "$client/protocol" "$workspace/"
cp "$src/package.blood" "$src/transport.blood" "$workspace/$member/"
cp "$src/proof/package.blood" "$src/proof/proof.blood" "$workspace/$member/proof/"
printf 'Workspace { members: ["protocol", "http", "%s", "%s/proof"], toolchain: "0.0.23" }\n' \
    "$member" "$member" > "$workspace/workspace.blood"

build_slice() {
    local sdk=$1 target=$2 triple=$3 dir="$out/$2" sysroot
    mkdir -p "$dir"
    sysroot=$(xcrun --sdk "$sdk" --show-sdk-path)
    local swift=(xcrun --sdk "$sdk" swiftc -target "$triple" -sdk "$sysroot" -O
        -swift-version 6 -warnings-as-errors -import-objc-header "$dir/proof_internal.h")
    (cd "$workspace" && blood --db "$out/blood-db" build nanosync_http_ios_proof \
        --target "$target" --emit staticlib --emit-header "$dir/proof_internal.h" \
        --rt-prefix nanosync_transport_blood -o "$dir/libblood.a")
    local sources=("$src/Endpoint.swift" "$src/Transport.swift" "$src/proof/Probe.swift" "$dir/libblood.a")
    if [[ $target == ios-sim-arm64 ]]; then
        "${swift[@]}" -D DEBUG "${sources[@]}" -o "$out/http-debug"
        "${swift[@]}" "${sources[@]}" -o "$out/http-release"
        xcrun vtool -show-build "$out/http-debug"
        xcrun lipo -archs "$out/http-debug"
    else
        "${swift[@]}" "${sources[@]}" -Xlinker -no_adhoc_codesign -o "$out/http-device-link-only"
        xcrun vtool -show-build "$out/http-device-link-only"
    fi
}

build_slice iphonesimulator ios-sim-arm64 arm64-apple-ios18.0-simulator
build_slice iphoneos ios-arm64 arm64-apple-ios18.0
