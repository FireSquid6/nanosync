#!/bin/bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
unset CPATH LIBRARY_PATH C_INCLUDE_PATH CFLAGS CPPFLAGS LDFLAGS

src=$(cd -- "$(dirname -- "$0")" && pwd -P)
client=$(cd -- "$src/../../.." && pwd -P)
out=$(cd -- "${1:?provide a private scratch directory}" && pwd -P)
archive=${2:?provide the local pinned libunistring source archive}
sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
export SDKROOT="$sdk"

bash "$client/mobile/unicode/build.sh" "$out" "$archive" ios > "$out/unicode.log" 2>&1 || {
    tail -40 "$out/unicode.log" >&2
    exit 1
}
unicode=$(awk '/^Unicode proof build: / { sub(/^Unicode proof build: /, ""); print }' "$out/unicode.log")
prefix="$unicode/install/usr/local"
workspace="$out/folder-workspace"
member=mobile/ios/folder
app="$out/NanosyncFolderProof.app"
mkdir -p "$workspace/$member" "$workspace/mobile/ios/sync-crypto" "$workspace/mobile/unicode" "$app"
cp -R "$client/"{protocol,http,sync,sqlite,replica} "$workspace/"
mkdir "$workspace/sync-native"
cp "$client/sync-native/"*.blood "$workspace/sync-native/"
# The scanner does not use SQLite or install. As in the SQLite proof, omit their scratch native link inputs.
for pkg in sqlite replica; do
    grep -v 'common: Link' "$client/$pkg/package.blood" > "$workspace/$pkg/package.blood"
done
for pkg in ios/sync-crypto unicode; do
    cp "$client/mobile/$pkg/"*.blood "$workspace/mobile/$pkg/"
done
cp "$src/"*.blood "$workspace/$member/"
printf '%s\n' 'Workspace { members: ["protocol", "http", "sync", "sync-native", "sqlite", "replica", "mobile/ios/sync-crypto", "mobile/unicode", "mobile/ios/folder"], toolchain: "0.0.23" }' > "$workspace/workspace.blood"
(cd "$workspace" && blood --db "$out/folder-db" check &&
    blood --db "$out/folder-db" lint "$member" &&
    blood --db "$out/folder-db" build nanosync_ios_folder_proof --target ios-sim-arm64 --emit staticlib \
        --rt-prefix nanosync_ios_folder_blood --emit-header "$out/folder.h" -o "$out/folder.a")

xcrun --sdk iphonesimulator clang -target arm64-apple-ios18.0-simulator -Wall -Wextra -Werror \
    -I"$prefix/include" -c "$client/sync-native/unicode.c" -o "$out/unicode.o"
xcrun --sdk iphonesimulator swiftc -target arm64-apple-ios18.0-simulator -sdk "$sdk" -O \
    -swift-version 6 -warnings-as-errors -import-objc-header "$out/folder.h" \
    "$src/Authority.swift" "$src/ProofApp.swift" "$client/mobile/ios/sync-crypto/SyncCrypto.swift" \
    "$out/folder.a" "$out/unicode.o" "$prefix/lib/libunistring.a" -o "$app/NanosyncFolderProof"
cp "$src/Info.plist" "$app/Info.plist"
file "$app/NanosyncFolderProof"
xcrun vtool -show-build "$app/NanosyncFolderProof"
xcrun otool -L "$app/NanosyncFolderProof"
