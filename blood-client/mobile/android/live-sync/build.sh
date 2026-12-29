#!/bin/bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
unset CPATH LIBRARY_PATH C_INCLUDE_PATH CFLAGS CPPFLAGS LDFLAGS SDKROOT
src=$(cd -- "$(dirname -- "$0")" && pwd -P)
folder="$src/../folder"
# shellcheck source=../folder/tools.sh
source "$folder/tools.sh"
out=$(cd -- "${1:?private scratch directory}" && pwd -P)
unicode_archive=${2:?pinned libunistring source archive}
sqlite_archive=${3:?pinned SQLite source archive}
cache=${4:?offline Gradle cache directory}
mode=${5:-}
[[ -z $mode || $mode == --onboarding || $mode == --bridge-sync || $mode == --hydration-stop ]]
hold=no
if [[ $mode == --hydration-stop ]]; then
    hold=yes
    mode=--onboarding
fi
bridge=no
if [[ $mode == --bridge-sync ]]; then
    bridge=yes
    mode=--onboarding
    export BLOOD_PKG_CACHE="${BLOOD_PKG_CACHE:-$HOME/.cache/blood/v1/pkgs}"
fi
onboarding="$src/../onboarding-sync"
gradle=$(nix eval --offline --no-write-lock-file --inputs-from "path:$runtime" --raw 'nixpkgs#gradle_9.outPath')/bin/gradle
compiler="$ndk_bin/aarch64-linux-android28-clang"
for tool in "$gradle" "$compiler" "$build_tools/aapt" "$build_tools/apksigner" "$(command -v blood)"; do need "$tool"; done
export GRADLE_USER_HOME="$out/gradle" ANDROID_USER_HOME="$out/android" TMPDIR="$out/tmp" HOME="$out/home"
mkdir -p "$GRADLE_USER_HOME/caches" "$ANDROID_USER_HOME" "$TMPDIR" "$HOME"
cp -cR "$cache/modules-2" "$GRADLE_USER_HOME/caches/"
rm -f "$GRADLE_USER_HOME/caches/modules-2/modules-2.lock"
client="$root/blood-client"
android="$client/mobile/android"
workspace="$out/workspace"
member=mobile/android/live-sync
package="$workspace/$member"
project="$out/project"
main="$project/src/debug"
kotlin="$main/java/dev/blood/mobile"
libs="$main/jniLibs/arm64-v8a"
checks="$project/src/androidTest/java/dev/blood/mobile/livesync"
mkdir -p "$package/native" "$workspace/sync-native" "$libs" "$main/res/xml" "$checks" "$project/src/main" \
    "$kotlin/transport" "$kotlin/synccrypto"

# Reuse the pinned source preparation and native SQLite link inputs from the journal proof.
bash "$client/mobile/sqlite/build.sh" "$out" android replica "$sqlite_archive" > "$out/sqlite.log" 2>&1 || {
    tail -40 "$out/sqlite.log" >&2; exit 1;
}
sqlite=$(awk '/^SQLite proof build: / { sub(/^SQLite proof build: /, ""); print }' "$out/sqlite.log")
cp -R "$sqlite/workspace/"{protocol,http,sync,sqlite,replica} "$workspace/"
cp "$client/sync-native/"*.blood "$workspace/sync-native/"
bash "$client/mobile/unicode/build.sh" "$out" "$unicode_archive" android > "$out/unicode.log" 2>&1 || {
    tail -40 "$out/unicode.log" >&2; exit 1;
}
unicode=$(awk '/^Unicode proof build: / { sub(/^Unicode proof build: /, ""); print }' "$out/unicode.log")/install/usr/local
cp -R "$unicode/include" "$unicode/lib" "$package/native/"
cp "$client/sync-native/unicode.c" "$package/"
for pkg in mobile/unicode mobile/recovery mobile/android/transport mobile/android/sync-crypto mobile/android/recovery; do
    mkdir -p "$workspace/$pkg"
    cp "$client/$pkg/"*.blood "$workspace/$pkg/"
    for native in "$client/$pkg/"*.{c,h}; do
        [[ ! -f $native ]] || cp "$native" "$workspace/$pkg/"
    done
done
mkdir -p "$workspace/mobile/ios/recovery"
cp "$client/mobile/ios/recovery/recovery.h" "$workspace/mobile/ios/recovery/"
# The exact same live oracle, with only the package, exported symbol and native layers changed.
android_oracle() {
    sed -e 's/nanosync_ios_live/nanosync_android_live/g' \
        -e 's/nanosync_ios_onboarding/nanosync_android_onboarding/g' \
        -e 's/nanosync_http_ios/nanosync_http_android/g' -e 's/nanosync_sync_ios/nanosync_sync_android/g' \
        -e 's/\.IOS/\.Android/g' "$1"
}
for input in pass.blood package.blood; do
    android_oracle "$client/mobile/ios/live-sync/$input" > "$package/$input"
done
if [[ $mode == --onboarding ]]; then
    android_oracle "$client/mobile/ios/onboarding-sync/hydrate.blood.in" > "$package/hydrate.blood"
    awk 'NR == 1 || keep || (keep = /^@export\("nanosync_android_http_proof_bind"\)/)' \
        "$src/scope.blood.in" > "$package/scope.blood"
else
    android_oracle "$client/mobile/ios/live-sync/scenario.blood" > "$package/scenario.blood"
    cp "$src/scope.blood.in" "$package/scope.blood"
    cp "$src/checkpoint.c" "$package/"
fi
if [[ $bridge == yes ]]; then
    fixture="$client/mobile/ios/bridge-sync"
    android_oracle "$fixture/read-status.blood.in" | sed 's/nanosync_ios_read_status/nanosync_android_read_status/g' \
        > "$package/read_status.blood"
    patch --batch --forward --fuzz=0 -d "$workspace/sqlite" -p0 < "$fixture/SQLite.patch"
fi
if [[ $hold == yes ]]; then
    replica="$workspace/replica"
    mv "$replica/install.c" "$replica/proof-install.c"
    cp "$onboarding/rename-checkpoint.c" "$replica/install.c"
    cp "$onboarding/rename-scope.blood.in" "$package/rename_scope.blood"
    patch --batch --forward --fuzz=0 -d "$package" -p0 < "$onboarding/resume.patch"
fi
python3 - "$package/package.blood" "$mode" "$bridge" "$hold" <<'PY'
import json
from pathlib import Path
import sys
path = Path(sys.argv[1])
original = 'symbols: ["nanosync_android_live_pass"]'
text = path.read_text()
assert text.count(original) == 1
symbols = ["nanosync_android_live_pass", "nanosync_android_http_proof_bind",
           "nanosync_android_live_crypto_enter", "nanosync_android_live_crypto_leave"]
sources = ["unicode.c"]
if sys.argv[3] == "yes":
    symbols.append("nanosync_android_read_status")
if sys.argv[2] == "--onboarding":
    symbols.append("nanosync_android_onboarding_hydrate")
    if sys.argv[4] == "yes":
        symbols += ["nanosync_android_hydration_hold", "nanosync_android_set_hydration_hold"]
else:
    symbols += ["nanosync_android_live_scenario", "nanosync_android_live_checkpoint_scope",
                "nanosync_android_live_set_checkpoint_stage", "nanosync_android_live_advance_checkpoint"]
    sources.append("checkpoint.c")
path.write_text(text.replace(original, f'''symbols: {json.dumps(symbols)}
        common: Link {{ c_sources: {json.dumps(sources)}, include_dirs: ["native/include"], lib_dirs: ["native/lib"], libs: ["unistring"] }}'''))
PY
printf '%s\n' 'Workspace { members: ["protocol", "http", "sync", "sync-native", "sqlite", "replica", "mobile/unicode", "mobile/recovery", "mobile/android/transport", "mobile/android/recovery", "mobile/android/sync-crypto", "mobile/android/live-sync"], toolchain: "0.0.23" }' > "$workspace/workspace.blood"
(cd "$workspace" && blood --db "$out/db" check && blood --db "$out/db" lint "$member" &&
    blood --db "$out/db" build nanosync_android_live_sync --target aarch64-linux-android --emit cdylib \
        --rt-prefix nanosync_android_transport_blood --emit-header "$out/proof_internal.h" -o "$libs/liblive.so" &&
    blood --db "$out/db" build nanosync_android_recovery --target aarch64-linux-android --emit cdylib \
        --rt-prefix nanosync_recovery_blood --emit-header "$out/recovery_internal.h" -o "$libs/librecovery.so")
cc=("$compiler" -shared -fPIC -Wall -Wextra -Werror '-Wl,-z,max-page-size=16384' '-Wl,--no-undefined' -I"$out" -L"$libs")
if [[ $mode == --onboarding ]]; then cc+=(-DNANOSYNC_ONBOARDING_SYNC); fi
if [[ $bridge == yes ]]; then cc+=(-DNANOSYNC_BRIDGE_SYNC); fi
if [[ $hold == yes ]]; then cc+=(-DNANOSYNC_HYDRATION_STOP); fi
"${cc[@]}" "$src/worker.c" -llive -o "$libs/liblive_jni.so"
"${cc[@]}" "$android/recovery/bootstrap.c" -lrecovery -o "$libs/librecovery_jni.so"
cp "$android/transport/"*.kt "$kotlin/transport/"
cp "$android/sync-crypto/SyncCrypto.kt" "$kotlin/synccrypto/"
cp "$android/recovery/Recovery.kt" "$kotlin/"
cp "$runtime/platforms/android/src/main/java/dev/blood/mobile/Binary.kt" "$kotlin/"
patch --batch --forward --fuzz=0 -d "$kotlin" -p0 < "$android/recovery/binary-hkdf.patch"
name=NanosyncLiveSync
runner=dev.blood.mobile.livesync.LiveCheck
app=org.nanosync.blood.livesync.android
extra_symbol=nanosync_android_live_scenario
if [[ $mode == --onboarding ]]; then
    name=NanosyncOnboardingSync
    runner=dev.blood.mobile.onboardingsync.OnboardingCheck
    app=org.nanosync.blood.onboardingsync.android
    extra_symbol=nanosync_android_onboarding_hydrate
    cp "$onboarding/OnboardingCheck.kt" "$checks/"
    cp "$android/enrollment/"{EnrollmentWorker,EnrollmentTransport}.kt "$android/recovery/VaultRecovery.kt" "$kotlin/"
    upstream="$runtime/platforms/android/src/main/java/dev/blood/mobile"
    cp "$upstream/"{Services,Folders}.kt "$kotlin/"
    {
        printf 'package dev.blood.mobile\n\n'
        grep -E '^internal (class HostFailure|fun failHost)\(' "$upstream/MobileRuntime.kt"
    } > "$kotlin/HostFailure.kt"
else
    cp "$src/LiveCheck.kt" "$checks/"
fi
awk '{ sub("<application ", "<application android:allowBackup=\"false\" "); print }' \
    "$android/transport/proof/AndroidManifest.xml" > "$main/AndroidManifest.xml"
cp "$android/transport/proof/network.xml" "$main/res/xml/transport_network.xml"
printf '<manifest />\n' > "$project/src/main/AndroidManifest.xml"
{
    grep -v '^rootProject.name ' "$runtime/platforms/android/settings.gradle"
    printf "rootProject.name = '%s'\n" "$name"
} > "$project/settings.gradle"
awk -v mode="$mode" -v runner="$runner" -v app="$app" '
     /^    implementation / && mode == "" { next }
     { sub("dev.blood.mobile.DiscoveryCheck", runner);
       sub("org.nanosync.blood.discovery.android", app); print }' \
    "$android/discovery/build.gradle" > "$project/build.gradle"
if [[ $bridge == yes ]]; then
    # shellcheck source=../bridge-sync/build.sh
    source "$android/bridge-sync/build.sh"
fi
# The disposable debug key is generated only in scratch.
"$gradle" -p "$project" --offline --no-daemon -Pandroid.useAndroidX=true -Pandroid.builder.sdkDownload=false \
    assembleDebug assembleDebugAndroidTest
cp "$project/build/outputs/apk/debug/$name-debug.apk" "$out/app.apk"
cp "$project/build/outputs/apk/androidTest/debug/$name-debug-androidTest.apk" "$out/test.apk"
for apk in "$out/"{app,test}.apk; do
    "$build_tools/apksigner" verify "$apk"
    "$build_tools/aapt" dump xmltree "$apk" AndroidManifest.xml > "$apk.manifest"
    if [[ $bridge == no || $apk == "$out/test.apk" ]]; then
        if grep -E 'E: (activity|provider|receiver|service)' "$apk.manifest"; then exit 1; fi
    else
        verify_bridge_manifest "$apk.manifest"
    fi
done
unzip -Z1 "$out/app.apk" | grep -E '^lib/.*\.so$' > "$out/apk-libs.log"
expected_libs=(liblive.so liblive_jni.so librecovery.so librecovery_jni.so)
symbols=(nanosync_android_live_pass "$extra_symbol")
if [[ $hold == yes ]]; then symbols+=(nanosync_android_hydration_hold); fi
if [[ $bridge == yes ]]; then
    expected_libs+=(libandroidx.graphics.path.so libbridge.so libmobile.so)
    symbols+=(Java_dev_blood_mobile_MobileBridge_step mobile_dispatch nanosync_android_bridge_blood_last_trap_code
        Java_dev_blood_mobile_BridgeActivity_readStatus nanosync_android_read_status)
fi
printf 'lib/arm64-v8a/%s\n' "${expected_libs[@]}" | LC_ALL=C sort | diff - "$out/apk-libs.log"
abi_libs="$libs"
if [[ $bridge == yes ]]; then
    abi_libs="$out/packaged"
    mkdir "$abi_libs"
    unzip -jq "$out/app.apk" 'lib/arm64-v8a/*.so' -d "$abi_libs"
fi
"$ndk_bin/llvm-readelf" -h -d --dyn-syms "$abi_libs/"*.so > "$out/abi.log"
[[ $(grep -c 'Machine:.*AArch64' "$out/abi.log") == "${#expected_libs[@]}" ]]
if [[ $bridge == no ]] && grep -E 'nanosync_android_read_status|BridgeActivity_readStatus' "$out/abi.log"; then exit 1; fi
for symbol in "${symbols[@]}"; do
    grep -E " (GLOBAL|WEAK) +DEFAULT +[0-9]+ +$symbol$" "$out/abi.log" >/dev/null
done
if [[ $mode == --onboarding ]] && grep -E 'live_(scenario|checkpoint|advance_checkpoint)|livesync_LiveCheck' "$out/abi.log"; then exit 1; fi
if grep -E 'NEEDED.*\[(libcurl|libssl|libcrypto|libsqlite)' "$out/abi.log"; then exit 1; fi
printf 'PASS packaged AArch64 JNI, shared Android HTTP/JCA, pinned SQLite/Unicode and install\n'
