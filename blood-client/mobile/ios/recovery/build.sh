#!/bin/bash
set -euo pipefail
umask 077

src=$(cd -- "$(dirname -- "$0")" && pwd)
client=$(cd -- "$src/../../.." && pwd)
out=$(cd -- "${1:?provide an existing private scratch directory}" && pwd)
mode=${2:-all}
if [[ $# -gt 2 || ( $mode != all && $mode != --simulator-only ) ]]; then
    printf 'Usage: %s OUT [--simulator-only]\n' "$0" >&2
    exit 2
fi

build_slice() {
    local sdk=$1 target=$2 triple=$3 dir="$out/$2" sysroot
    shift 3
    mkdir -p "$dir"
    sysroot=$(xcrun --sdk "$sdk" --show-sdk-path)
    local clang=(xcrun --sdk "$sdk" clang -target "$triple" -isysroot "$sysroot"
        -std=c11 -D__STDC_WANT_LIB_EXT1__=1 -O2 -Wall -Wextra -Werror -I "$dir")
    local swift=(xcrun --sdk "$sdk" swiftc -target "$triple" -sdk "$sysroot")

    (cd "$client" && blood --db "$out/blood-db" build nanosync_mobile_recovery \
        --target "$target" --emit staticlib --emit-header "$dir/recovery_internal.h" \
        --rt-prefix nanosync_recovery_blood -o "$dir/libblood.a")
    "${clang[@]}" -c "$src/unlock.c" -o "$dir/unlock.o"
    "${swift[@]}" -Xcc -D__STDC_WANT_LIB_EXT1__=1 -O -parse-as-library -warnings-as-errors \
        -module-name NanosyncRecovery -c "$src/RecoveryCrypto.swift" -o "$dir/RecoveryCrypto.o"
    xcrun --sdk "$sdk" libtool -static -o "$dir/libnanosync_ios_recovery.a" \
        "$dir/libblood.a" "$dir/unlock.o" "$dir/RecoveryCrypto.o"
    cp "$src/recovery.h" "$dir/recovery.h"

    "${clang[@]}" -Dnanosync_ios_recovery_unlock=recovery_unlock_trap_check \
        -Dnanosync_mobile_recovery_stage=recovery_stage_with_trap -c "$src/unlock.c" -o "$dir/unlock-trap.o"
    "${clang[@]}" -c "$src/check.c" -o "$dir/check.o"
    "${swift[@]}" "$dir/check.o" "$dir/unlock-trap.o" "$dir/libnanosync_ios_recovery.a" "$@" \
        -o "$dir/recovery-check"
    xcrun vtool -show-build "$dir/recovery-check"
    xcrun lipo -archs "$dir/libnanosync_ios_recovery.a"
}

build_slice iphonesimulator ios-sim-arm64 arm64-apple-ios18.0-simulator
if [[ $mode == all ]]; then
    build_slice iphoneos ios-arm64 arm64-apple-ios18.0 -Xlinker -no_adhoc_codesign
fi
