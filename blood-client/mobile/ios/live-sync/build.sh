#!/bin/bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
unset CPATH LIBRARY_PATH C_INCLUDE_PATH CFLAGS CPPFLAGS LDFLAGS

src=$(cd -- "$(dirname -- "$0")" && pwd -P)
client=$(cd -- "$src/../../.." && pwd -P)
out=$(cd -- "${1:?provide a private scratch directory}" && pwd -P)
archive=${2:?provide the local pinned libunistring archive}
export SDKROOT
SDKROOT=$(xcrun --sdk iphonesimulator --show-sdk-path)
target=arm64-apple-ios18.0-simulator
member=mobile/ios/live-sync
workspace="$out/workspace"
app="$out/NanosyncLiveSync.app"
mkdir -p "$workspace/$member" "$workspace/sync-native" "$app"
cp -R "$client/"{protocol,http,sync,sqlite,replica} "$workspace/"
cp "$client/sync-native/"*.blood "$workspace/sync-native/"
# Use the same C shims, explicitly compiled with the simulator SDK at the final link.
for pkg in sqlite replica; do
    grep -v 'common: Link' "$client/$pkg/package.blood" > "$workspace/$pkg/package.blood"
done
for pkg in ios/transport ios/sync-crypto unicode; do
    mkdir -p "$workspace/mobile/$pkg"
    cp "$client/mobile/$pkg/"*.blood "$workspace/mobile/$pkg/"
done
cp "$src/"{package,pass}.blood "$workspace/$member/"
extra_swift=()
symbols=(nanosync_ios_live_pass)
if [[ ${3:-} == --onboarding ]]; then
    onboarding="$src/../onboarding-sync"
    # Keep the extra ABI out of Blood's default workspace source discovery.
    cp "$onboarding/hydrate.blood.in" "$workspace/$member/hydrate.blood"
    symbols+=(nanosync_ios_onboarding_hydrate)
    bundle=org.nanosync.blood.onboardingsync
    entitlement="$out/Simulator.entitlements"
    printf '<?xml version="1.0"?><plist version="1.0"><dict><key>application-identifier</key><string>%s</string></dict></plist>\n' "$bundle" > "$entitlement"
    extra_swift=(-D NANOSYNC_ONBOARDING_SYNC -D NANOSYNC_VAULT_RECOVERY "$onboarding/Onboarding.swift"
        "$src/../enrollment/EnrollmentWorker.swift" "$src/../recovery/VaultRecovery.swift"
        -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __entitlements -Xlinker "$entitlement")
else
    cp "$src/scenario.blood" "$workspace/$member/"
    symbols+=(nanosync_ios_live_scenario nanosync_ios_live_advance_checkpoint)
fi
# Android still consumes the original pass and manifest.
python3 - "$workspace/$member/package.blood" "${symbols[@]}" <<'PY'
from pathlib import Path
import json
import sys

manifest = Path(sys.argv[1])
text = manifest.read_text()
original = 'symbols: ["nanosync_ios_live_pass"]'
assert text.count(original) == 1
manifest.write_text(text.replace(original, 'symbols: ' + json.dumps(sys.argv[2:])))
PY
printf '%s\n' 'Workspace { members: ["protocol", "http", "sync", "sync-native", "sqlite", "replica", "mobile/ios/transport", "mobile/ios/sync-crypto", "mobile/unicode", "mobile/ios/live-sync"], toolchain: "0.0.23" }' > "$workspace/workspace.blood"
(cd "$workspace" && blood --db "$out/db" check && blood --db "$out/db" lint "$member" &&
    blood --db "$out/db" build nanosync_ios_live_sync --target ios-sim-arm64 --emit staticlib \
        --rt-prefix nanosync_ios_live_blood --emit-header "$out/live.h" -o "$out/live.a")
if [[ ${3:-} == --blood-only ]]; then exit 0; fi

bash "$client/mobile/unicode/build.sh" "$out" "$archive" ios > "$out/unicode.log" 2>&1 || {
    tail -40 "$out/unicode.log" >&2
    exit 1
}
unicode=$(awk '/^Unicode proof build: / { sub(/^Unicode proof build: /, ""); print }' "$out/unicode.log")
prefix="$unicode/install/usr/local"
bash "$src/../recovery/build.sh" "$out" --simulator-only

clang=(xcrun --sdk iphonesimulator clang -target "$target" -Wall -Wextra -Werror)
"${clang[@]}" -I"$prefix/include" -c "$client/sync-native/unicode.c" -o "$out/unicode.o"
"${clang[@]}" -c "$client/sqlite/sqlite.c" -o "$out/sqlite.o"
"${clang[@]}" -c "$client/replica/install.c" -o "$out/install.o"
printf '#include "live.h"\n#include "ios-sim-arm64/recovery.h"\n' > "$out/bridge.h"
xcrun --sdk iphonesimulator swiftc -target "$target" -sdk "$SDKROOT" -O -D DEBUG \
    -swift-version 6 -warnings-as-errors -import-objc-header "$out/bridge.h" \
    ${extra_swift[@]+"${extra_swift[@]}"} "$src/"*.swift "$src/../sync-crypto/SyncCrypto.swift" "$src/../transport/"{Endpoint,Transport}.swift \
    "$out/"{live.a,unicode.o,sqlite.o,install.o} "$prefix/lib/libunistring.a" \
    "$out/ios-sim-arm64/libnanosync_ios_recovery.a" -lsqlite3 -o "$app/NanosyncLiveSync"
cp "$src/Info.plist" "$app/Info.plist"
if [[ ${3:-} == --onboarding ]]; then
    /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $bundle" "$app/Info.plist"
    codesign -s - -f "$app"
fi
file "$app/NanosyncLiveSync"
xcrun vtool -show-build "$app/NanosyncLiveSync"
xcrun otool -L "$app/NanosyncLiveSync"
xcrun nm -U "$app/NanosyncLiveSync" > "$out/symbols.txt"
for symbol in "${symbols[@]}" nanosync_ios_recovery_unlock nanosync_install_rename \
    nanosync_install_link nanosync_ios_http_request; do
    grep -E "_${symbol}$" "$out/symbols.txt"
done
