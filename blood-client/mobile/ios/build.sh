#!/bin/bash
set -euo pipefail

src=$(cd -- "$(dirname -- "$0")" && pwd)
root=$(cd -- "$src/../../.." && pwd)
cd "$root"
out="$root/.cache/mobile-ios"

if [[ $(uname -sm) != 'Darwin arm64' || ! $(blood --version) =~ ^blood\ 0\.0\.23\  ]]; then
    echo 'Requires Apple Silicon macOS and Blood 0.0.23' >&2
    exit 1
fi
runtime=$(nix eval --no-write-lock-file --raw path:./blood-client/mobile#lib.runtimeSource.outPath)/platforms/ios

build_abi() {
    local dir="$out/$1" sdk=$2 target=$3 triple=$4
    shift 4
    mkdir -p "$dir"
    (cd blood-client && blood build nanosync_mobile --target "$target" --emit staticlib \
        --emit-header "$dir/mobile.h" -o "$dir/libnanosync_mobile.a")
    xcrun --sdk "$sdk" clang -target "$triple" -isysroot "$(xcrun --sdk "$sdk" --show-sdk-path)" \
        -std=c11 -Wall -Wextra -Werror -I "$dir" "$src/abi.c" "$dir/libnanosync_mobile.a" \
        "$@" -o "$dir/abi-check"
    xcrun vtool -show-build "$dir/abi-check"
    xcrun lipo -archs "$dir/libnanosync_mobile.a"
    xcrun nm -gU "$dir/libnanosync_mobile.a" | grep -E ' (_mobile_(dispatch|step)|_blood_last_trap_code)$'
}

build_abi simulator iphonesimulator ios-sim-arm64 arm64-apple-ios18.0-simulator
sim="$out/simulator"
app="$sim/NanosyncPreview.app"
mkdir -p "$app"
install -m 0644 "$runtime/Runtime.swift" "$sim/Runtime.swift"
patch --batch --forward --fuzz=0 -d "$sim" -p0 < "$src/Runtime.patch"
cp "$src/Info.plist" "$app/Info.plist"
plutil -lint "$app/Info.plist"
xcrun --sdk iphonesimulator swiftc -target arm64-apple-ios18.0-simulator \
    -sdk "$(xcrun --sdk iphonesimulator --show-sdk-path)" -parse-as-library \
    -import-objc-header "$sim/mobile.h" "$sim/Runtime.swift" "$runtime/Mobile.swift" \
    "$sim/libnanosync_mobile.a" -o "$app/NanosyncPreview"
xcrun vtool -show-build "$app/NanosyncPreview"

build_abi device iphoneos ios-arm64 arm64-apple-ios18.0 -Wl,-no_adhoc_codesign
