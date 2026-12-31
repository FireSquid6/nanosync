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
extra_lib=()
extra_headers=()
member_suffix=''
symbols=(nanosync_ios_live_pass)
mode=${3:-}
if [[ $mode == --onboarding || $mode == --bridge-sync ]]; then
    onboarding="$src/../onboarding-sync"
    # Keep the extra ABI out of Blood's default workspace source discovery.
    cp "$onboarding/hydrate.blood.in" "$workspace/$member/hydrate.blood"
    symbols+=(nanosync_ios_onboarding_hydrate)
    bundle=org.nanosync.blood.onboardingsync
    if [[ $mode == --bridge-sync ]]; then bundle=org.nanosync.blood.bridgesync; fi
    entitlement="$out/Simulator.entitlements"
    printf '<?xml version="1.0"?><plist version="1.0"><dict><key>application-identifier</key><string>%s</string></dict></plist>\n' "$bundle" > "$entitlement"
    extra_swift=(-D NANOSYNC_ONBOARDING_SYNC -D NANOSYNC_VAULT_RECOVERY "$onboarding/Onboarding.swift"
        "$src/../enrollment/EnrollmentWorker.swift" "$src/../recovery/VaultRecovery.swift"
        -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __entitlements -Xlinker "$entitlement")
    if [[ $mode == --bridge-sync ]]; then
        fixture="$src/../bridge-sync"
        # Use the tracked framework pin and lock unchanged; only the scratch package gets the new export.
        {
            printf 'Lock { deps: [LockedDep {\n'
            sed -n '/^      name: "mobile"$/,/^    }$/p' "$client/package.lock"
            printf '] }\n'
        } > "$workspace/package.lock"
        sed 's/symbols: \[.*\]/symbols: ["mobile_dispatch"]/' "$client/mobile/package.blood" > "$workspace/mobile/package.blood"
        cp "$fixture/bridge.blood.in" "$workspace/mobile/bridge.blood"
        patch --batch --forward --fuzz=0 -d "$workspace/mobile" -p0 < "$fixture/StatusBridge.patch"
        cp "$client/mobile/sync_status.blood" "$workspace/mobile/"
        cp "$fixture/read-status.blood.in" "$workspace/$member/read_status.blood"
        symbols+=(nanosync_ios_read_status)
        member_suffix=', "mobile"'
        runtime=$(nix eval --no-write-lock-file --raw "path:$client/mobile#lib.runtimeSource.outPath")/platforms/ios
        install -m 0644 "$runtime/Runtime.swift" "$out/Runtime.swift"
        patch --batch --forward --fuzz=0 -d "$out" -p0 < "$src/../Runtime.patch"
        patch --batch --forward --fuzz=0 -d "$out" -p0 < "$fixture/Runtime.patch"
        extra_swift+=(-D NANOSYNC_BRIDGE_SYNC "$out/Runtime.swift" "$runtime/Mobile.swift" "$fixture/Fixture.swift")
        extra_headers+=('#include "mobile.h"')
        extra_lib+=("$out/mobile.a")
    fi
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
printf 'Workspace { members: ["protocol", "http", "sync", "sync-native", "sqlite", "replica", "mobile/ios/transport", "mobile/ios/sync-crypto", "mobile/unicode", "mobile/ios/live-sync"%s], toolchain: "0.0.23" }\n' "$member_suffix" > "$workspace/workspace.blood"
if [[ $mode == --bridge-sync ]]; then
    (cd "$workspace" && blood --db "$out/db" test mobile/bridge.blood && blood --db "$out/db" lint mobile/bridge.blood &&
        blood --db "$out/db" build nanosync_mobile --target ios-sim-arm64 --emit staticlib \
            --emit-header "$out/mobile.h" -o "$out/mobile.a")
fi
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
sqlite_c="$client/sqlite/sqlite.c"
if [[ $mode == --bridge-sync ]]; then
    cp "$sqlite_c" "$out/sqlite.c"
    patch --batch --forward --fuzz=0 -d "$out" -p0 < "$fixture/SQLite.patch"
    sqlite_c="$out/sqlite.c"
fi
"${clang[@]}" -c "$sqlite_c" -o "$out/sqlite.o"
"${clang[@]}" -c "$client/replica/install.c" -o "$out/install.o"
printf '%s\n' '#include "live.h"' '#include "ios-sim-arm64/recovery.h"' ${extra_headers[@]+"${extra_headers[@]}"} > "$out/bridge.h"
xcrun --sdk iphonesimulator swiftc -target "$target" -sdk "$SDKROOT" -O -D DEBUG \
    -swift-version 6 -warnings-as-errors -import-objc-header "$out/bridge.h" \
    ${extra_swift[@]+"${extra_swift[@]}"} "$src/"*.swift "$src/../sync-crypto/SyncCrypto.swift" "$src/../transport/"{Endpoint,Transport}.swift \
    "$out/"{live.a,unicode.o,sqlite.o,install.o} "$prefix/lib/libunistring.a" \
    "$out/ios-sim-arm64/libnanosync_ios_recovery.a" ${extra_lib[@]+"${extra_lib[@]}"} -lsqlite3 -o "$app/NanosyncLiveSync"
cp "$src/Info.plist" "$app/Info.plist"
if [[ $mode == --bridge-sync ]]; then
    /usr/libexec/PlistBuddy -c 'Set :CFBundleName Nanosync Sync Proof' "$app/Info.plist"
    symbols+=(mobile_dispatch blood_last_trap_code nanosync_ios_live_blood_thread_enter
        nanosync_ios_live_blood_last_trap_code nanosync_recovery_blood_last_trap_code)
fi
if [[ $mode == --onboarding || $mode == --bridge-sync ]]; then
    /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $bundle" "$app/Info.plist"
    codesign -s - -f "$app"
fi
file "$app/NanosyncLiveSync"
xcrun vtool -show-build "$app/NanosyncLiveSync"
xcrun otool -L "$app/NanosyncLiveSync"
xcrun nm -U "$app/NanosyncLiveSync" > "$out/symbols.txt"
if [[ $mode == --bridge-sync ]]; then
    if grep -Eq ' (_mobile_step|_nanosync_ios_live_(scenario|advance_checkpoint))$' "$out/symbols.txt"; then
        echo 'Bridge proof unexpectedly links a preview or synthetic scenario export' >&2
        exit 1
    fi
    shasum -a 256 "$app/NanosyncLiveSync"
    wc -c < "$app/NanosyncLiveSync"
fi
for symbol in "${symbols[@]}" nanosync_ios_recovery_unlock nanosync_install_rename \
    nanosync_install_link nanosync_ios_http_request; do
    grep -E "_${symbol}$" "$out/symbols.txt"
done
