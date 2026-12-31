#!/bin/bash
set -euo pipefail
source "$(dirname -- "$0")/tools.sh"

need "$(command -v blood)"
need "$JAVA_HOME/bin/java"
need "$gradle"
need "$ndk_bin/aarch64-linux-android28-clang"
need "$build_tools/aapt"
need "$build_tools/apksigner"
[[ $(blood --version) =~ ^blood\ 0\.0\.23\  ]] || { echo 'Requires Blood 0.0.23' >&2; exit 1; }

if [[ ${1:-} == --sync-crypto ]]; then
    shift
    out=$(cd -- "${NANOSYNC_SYNC_CRYPTO_OUT:?provide an existing private scratch directory}" && pwd)
    # shellcheck source=sync-crypto/build.sh
    source "$src/sync-crypto/build.sh"
    exit
fi
mkdir -p "$out"
if [[ ${1:-} == --transport ]]; then
    shift
    # shellcheck source=transport/build.sh
    source "$src/transport/build.sh"
    exit
fi
if [[ ${1:-} == --discovery || ${1:-} == --enrollment || ${1:-} == --recovery || ${1:-} == --vault ]]; then
    enrollment=no
    recovery=no
    vault=no
    if [[ $1 == --vault ]]; then vault=yes; fi
    if [[ $1 == --enrollment || $vault == yes ]]; then enrollment=yes; fi
    if [[ $1 == --recovery ]]; then recovery=yes; fi
    shift
    # shellcheck source=discovery/build.sh
    source "$src/discovery/build.sh"
    exit
fi
project=$(mktemp -d "$out/build.XXXXXXXX")
echo "Build: $project"
exec > >(tee "$project/build.log") 2>&1
android="$runtime/platforms/android"
main="$project/src/main"
kotlin="$main/java/dev/blood/mobile"
libs="$main/jniLibs/arm64-v8a"
mkdir -p "$kotlin" "$libs" "$main/res/drawable" "$project/src/androidTest/java/dev/blood/mobile"
cp "$android/settings.gradle" "$project/"
cp "$src/build.gradle" "$project/"
cp "$src/AndroidManifest.xml" "$main/"
cp "$src/PreviewActivity.kt" "$android/src/main/java/dev/blood/mobile/MobileScreen.kt" "$kotlin/"
cp "$android/src/main/res/drawable/ic_folder.xml" "$main/res/drawable/"
cp "$src/PreviewCheck.kt" "$project/src/androidTest/java/dev/blood/mobile/"
# Reuse the upstream wire models and JNI declaration, not its service-owning runtime.
{
    printf 'package dev.blood.mobile\n\nimport org.json.JSONObject\n\n'
    awk '/^internal object MobileBridge / { copy = 1 } /^@MainThread$/ { exit } copy' \
        "$android/src/main/java/dev/blood/mobile/MobileRuntime.kt"
} > "$kotlin/Wire.kt"
cp "$android/bridge.c" "$project/bridge.c"
patch --batch --forward --fuzz=0 -d "$project" -p0 < "$src/bridge.patch"

printf 'Runtime: %s\nSDK: %s\nNDK: %s\n' "$runtime" "$ANDROID_HOME" "$ANDROID_NDK_HOME"
blood --version
"$JAVA_HOME/bin/java" -version
"$gradle" --version
(cd blood-client && blood test mobile && blood build nanosync_mobile --target aarch64-linux-android \
    --emit cdylib --emit-header "$project/android.h" -o "$libs/libmobile.so")
"$ndk_bin/aarch64-linux-android28-clang" -shared -fPIC -Wall -Wextra -Werror \
    -Wl,-z,max-page-size=16384 -Wl,--no-undefined "$project/bridge.c" \
    -L"$libs" -lmobile -llog -o "$libs/libbridge.so"

# SDK auto-download is disabled even when Gradle is allowed to resolve Maven dependencies.
"$gradle" -p "$project" --no-daemon -Pandroid.useAndroidX=true -Pandroid.builder.sdkDownload=false \
    "$@" assembleDebug assembleDebugAndroidTest
apk="$project/build/outputs/apk/debug/BloodMobile-debug.apk"
test_apk="$project/build/outputs/apk/androidTest/debug/BloodMobile-debug-androidTest.apk"
for package in "$apk" "$test_apk"; do
    "$build_tools/aapt" dump badging "$package" > "$package.badging"
    "$build_tools/aapt" dump xmltree "$package" AndroidManifest.xml > "$package.manifest"
    "$build_tools/apksigner" verify --verbose "$package" > "$package.signing"
    shasum -a 256 "$package"
done
if grep -E 'E: (uses-permission|service|provider|receiver)' "$apk.manifest"; then
    echo 'Unexpected SDK permission or component in preview APK' >&2
    exit 1
fi
grep -Fx "native-code: 'arm64-v8a'" "$apk.badging"
unzip -Z1 "$apk" | grep -E '^lib/.*\.so$' > "$project/apk-libs.log"
for lib in libbridge.so libmobile.so; do
    grep -Fx "lib/arm64-v8a/$lib" "$project/apk-libs.log"
done
mkdir "$project/packaged"
unzip -j "$apk" 'lib/arm64-v8a/*.so' -d "$project/packaged"
"$ndk_bin/llvm-readelf" -h -l -d --dyn-syms "$project/packaged/"*.so > "$project/abi.log"
[[ $(grep -c 'Machine:.*AArch64' "$project/abi.log") == "$(wc -l < "$project/apk-libs.log" | tr -d ' ')" ]]
for symbol in Java_dev_blood_mobile_MobileBridge_step mobile_dispatch mobile_step blood_last_trap_code; do
    grep -Eq "DEFAULT +[0-9]+ $symbol\$" "$project/abi.log"
done
grep -E 'Class:|Machine:|Java_dev_blood_mobile_MobileBridge_step| mobile_(step|dispatch)$| blood_last_trap_code$' "$project/abi.log"
printf 'Verified preview APK: %s\n' "$apk"
