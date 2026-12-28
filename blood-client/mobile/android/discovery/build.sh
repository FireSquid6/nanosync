#!/bin/bash
# Sourced by ../build.sh for the opt-in discovery and enrollment checks.
project=$(mktemp -d "$out/discovery-build.XXXXXXXX")
echo "Discovery build: $project"
exec > >(tee "$project/build.log") 2>&1
discovery_src="$src/discovery"
android="$runtime/platforms/android"
debug="$project/src/debug"
kotlin="$debug/java/dev/blood/mobile"
libs="$debug/jniLibs/arm64-v8a"
test_src="$project/src/androidTest/java/dev/blood/mobile"
mkdir -p "$project/src/main" "$kotlin" "$libs" "$debug/res/xml" "$test_src"
printf '<manifest />\n' > "$project/src/main/AndroidManifest.xml"
cp "$discovery_src/build.gradle" "$project/"
{
    grep -v '^rootProject.name ' "$android/settings.gradle"
    printf "rootProject.name = 'NanosyncDiscovery'\n"
} > "$project/settings.gradle"
cp "$discovery_src/AndroidManifest.xml" "$debug/"
cp "$discovery_src/discovery_network.xml" "$debug/res/xml/"
upstream="$android/src/main/java/dev/blood/mobile"
cp "$upstream/"{Services,Folders,Binary}.kt "$kotlin/"
# Folders needs these declarations, but not the UI/effect runtime.
{
    printf 'package dev.blood.mobile\n\n'
    grep -E '^internal (class HostFailure|fun failHost)\(' "$upstream/MobileRuntime.kt"
} > "$kotlin/HostFailure.kt"
cp "$discovery_src/CapabilityDiscovery.kt" "$kotlin/"
if [[ $enrollment == yes ]]; then
    cp "$src/enrollment/"Enrollment{Worker,Transport}.kt "$kotlin/"
    cp "$src/enrollment/EnrollmentCheck.kt" "$test_src/"
    awk '{ sub("dev.blood.mobile.DiscoveryCheck", "dev.blood.mobile.enrollment.EnrollmentCheck"); print }' \
        "$discovery_src/build.gradle" > "$project/build.gradle"
else
    cp "$discovery_src/"{DiscoveryCheck,LoopbackFixture}.kt "$test_src/"
fi

printf 'Runtime: %s\nSDK: %s\nNDK: %s\nJDK: %s\nGradle: %s\n' \
    "$runtime" "$ANDROID_HOME" "$ANDROID_NDK_HOME" "$JAVA_HOME" "$gradle"
blood --version
(cd blood-client && blood --db "$project/blood-db" build nanosync_mobile --target aarch64-linux-android \
    --emit cdylib --emit-header "$project/android.h" -o "$libs/libmobile.so")
"$ndk_bin/aarch64-linux-android28-clang" -shared -fPIC -Wall -Wextra -Werror \
    -Wl,-z,max-page-size=16384 -Wl,--no-undefined -I"$project" "$discovery_src/discovery.c" \
    -L"$libs" -lmobile -o "$libs/libdiscovery.so"

"$gradle" -p "$project" --no-daemon -Pandroid.useAndroidX=true -Pandroid.builder.sdkDownload=false \
    "$@" assembleDebug assembleDebugAndroidTest
apk="$project/build/outputs/apk/debug/NanosyncDiscovery-debug.apk"
test_apk="$project/build/outputs/apk/androidTest/debug/NanosyncDiscovery-debug-androidTest.apk"
for package in "$apk" "$test_apk"; do
    "$build_tools/aapt" dump badging "$package" > "$package.badging"
    "$build_tools/aapt" dump xmltree "$package" AndroidManifest.xml > "$package.manifest"
    "$build_tools/apksigner" verify --verbose "$package" > "$package.signing"
    shasum -a 256 "$package"
done
grep -Fx "native-code: 'arm64-v8a'" "$apk.badging"
unzip -Z1 "$apk" | grep -E '^lib/.*\.so$' > "$project/apk-libs.log"
printf '%s\n' lib/arm64-v8a/libdiscovery.so lib/arm64-v8a/libmobile.so | diff - "$project/apk-libs.log"
unzip -j "$apk" 'lib/arm64-v8a/*.so' -d "$project/packaged"
"$ndk_bin/llvm-readelf" -h -l -d --dyn-syms "$project/packaged/"*.so > "$project/abi.log"
[[ $(grep -c 'Machine:.*AArch64' "$project/abi.log") == 2 ]]
for symbol in Java_dev_blood_mobile_CapabilityDecoder_decode nanosync_decode_capabilities blood_last_trap_code; do
    grep -Eq "DEFAULT +[0-9]+ $symbol\$" "$project/abi.log"
done
printf 'Verified discovery APK: %s\n' "$apk"
