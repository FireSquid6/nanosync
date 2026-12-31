#!/bin/bash
set -euo pipefail
umask 077

src=$(cd -- "$(dirname -- "$0")" && pwd)
client=$(cd -- "$src/../../.." && pwd)
out=$(cd -- "${1:?provide an existing private scratch directory}" && pwd)
if [[ $(uname -sm) != 'Darwin arm64' || ! $(blood --version) =~ ^blood\ 0\.0\.23\  ]]; then
    echo 'Requires Apple Silicon macOS and Blood 0.0.23' >&2
    exit 1
fi
runtime=$(nix eval --offline --no-write-lock-file --raw "path:$client/mobile#lib.runtimeSource.outPath")/platforms/ios
(cd "$client" && blood --db "$out/blood-db" build nanosync_mobile \
    --target ios-sim-arm64 --emit staticlib --emit-header "$out/mobile.h" -o "$out/libnanosync_mobile.a")
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
compile() {
    local name=$1
    shift
    xcrun --sdk iphonesimulator swiftc -target arm64-apple-ios18.0-simulator -sdk "$sdk" \
        -warnings-as-errors -parse-as-library -import-objc-header "$out/mobile.h" \
        "$runtime/Services.swift" "$runtime/Binary.swift" "$runtime/Folders.swift" \
        "$src/CapabilityDiscovery.swift" "$src/Probe.swift" "$out/libnanosync_mobile.a" "$@" -o "$out/$name"
    xcrun vtool -show-build "$out/$name"
    xcrun nm -gU "$out/$name" | grep -E ' (_nanosync_decode_capabilities|_blood_last_trap_code)$'
}
compile discovery-debug -D DEBUG
compile discovery-release -O
