#!/bin/bash
# Sourced by ../build.sh for opt-in instrumentation checks.
kind=discovery
if [[ $recovery == yes ]]; then kind=recovery; fi
if [[ $vault == yes ]]; then kind=vault; fi
project=$(mktemp -d "$out/$kind-build.XXXXXXXX")
echo "Instrumentation build: $project"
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
if [[ $recovery == no ]]; then
    cp "$discovery_src/AndroidManifest.xml" "$debug/"
    cp "$discovery_src/discovery_network.xml" "$debug/res/xml/"
fi
upstream="$android/src/main/java/dev/blood/mobile"
cp "$upstream/"{Services,Folders,Binary}.kt "$kotlin/"
# Folders needs these declarations, but not the UI/effect runtime.
{
    printf 'package dev.blood.mobile\n\n'
    grep -E '^internal (class HostFailure|fun failHost)\(' "$upstream/MobileRuntime.kt"
} > "$kotlin/HostFailure.kt"
if [[ $recovery == yes || $vault == yes ]]; then
    recovery_src="$src/recovery"
    cp "$recovery_src/Recovery.kt" "$kotlin/"
    patch --batch --forward --fuzz=0 -d "$kotlin" -p0 < "$recovery_src/binary-hkdf.patch"
else
    cp "$discovery_src/CapabilityDiscovery.kt" "$kotlin/"
fi
if [[ $recovery == yes ]]; then
    cp "$recovery_src/RecoveryCheck.kt" "$test_src/"
    awk '{ sub("dev.blood.mobile.DiscoveryCheck", "dev.blood.mobile.RecoveryCheck");
           sub("org.nanosync.blood.discovery.android", "org.nanosync.blood.recovery.android"); print }' \
        "$discovery_src/build.gradle" > "$project/build.gradle"
elif [[ $enrollment == yes ]]; then
    cp "$src/enrollment/"Enrollment{Worker,Transport}.kt "$kotlin/"
    cp "$src/enrollment/EnrollmentCheck.kt" "$test_src/"
    runner=EnrollmentCheck
    app_kind=discovery
    if [[ $vault == yes ]]; then
        cp "$recovery_src/VaultRecovery.kt" "$kotlin/"
        cp "$recovery_src/VaultCheck.kt" "$test_src/"
        runner=VaultCheck
        app_kind=vault
    fi
    awk -v runner="$runner" -v kind="$app_kind" '{
        sub("dev.blood.mobile.DiscoveryCheck", "dev.blood.mobile.enrollment." runner);
        sub("org.nanosync.blood.discovery.android", "org.nanosync.blood." kind ".android"); print }' \
        "$discovery_src/build.gradle" > "$project/build.gradle"
elif [[ $recovery == no ]]; then
    cp "$discovery_src/"{DiscoveryCheck,LoopbackFixture}.kt "$test_src/"
fi

printf 'Runtime: %s\nSDK: %s\nNDK: %s\nJDK: %s\nGradle: %s\n' \
    "$runtime" "$ANDROID_HOME" "$ANDROID_NDK_HOME" "$JAVA_HOME" "$gradle"
blood --version
cc=("$ndk_bin/aarch64-linux-android28-clang" -shared -fPIC -Wall -Wextra -Werror
    -Wl,-z,max-page-size=16384 -Wl,--no-undefined -I"$project" -L"$libs")
if [[ $recovery == yes || $vault == yes ]]; then
    (cd blood-client && blood --db "$project/blood-db" build nanosync_android_recovery \
        --target aarch64-linux-android --emit cdylib --emit-header "$project/recovery_internal.h" \
        --rt-prefix nanosync_recovery_blood -o "$libs/librecovery.so")
    "${cc[@]}" "$recovery_src/bootstrap.c" -lrecovery -o "$libs/librecovery_jni.so"
    native_libs=(librecovery.so librecovery_jni.so)
    symbols=(Java_dev_blood_mobile_Recovery_bind nanosync_android_recovery_stage
        nanosync_android_recovery_bind nanosync_recovery_blood_last_trap_code)
else
    (cd blood-client && blood --db "$project/blood-db" build nanosync_mobile --target aarch64-linux-android \
        --emit cdylib --emit-header "$project/android.h" -o "$libs/libmobile.so")
    "${cc[@]}" "$discovery_src/discovery.c" -lmobile -o "$libs/libdiscovery.so"
    native_libs=(libdiscovery.so libmobile.so)
    symbols=(Java_dev_blood_mobile_CapabilityDecoder_decode nanosync_decode_capabilities blood_last_trap_code)
fi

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
if [[ $recovery == yes ]] && grep -E 'E: uses-permission' "$apk.manifest" "$test_apk.manifest"; then
    echo 'Unexpected permission in recovery APKs' >&2
    exit 1
fi
grep -Fx "native-code: 'arm64-v8a'" "$apk.badging"
unzip -Z1 "$apk" | grep -E '^lib/.*\.so$' > "$project/apk-libs.log"
printf 'lib/arm64-v8a/%s\n' "${native_libs[@]}" | diff - "$project/apk-libs.log"
unzip -j "$apk" 'lib/arm64-v8a/*.so' -d "$project/packaged"
"$ndk_bin/llvm-readelf" -h -l -d --dyn-syms "$project/packaged/"*.so > "$project/abi.log"
[[ $(grep -c 'Machine:.*AArch64' "$project/abi.log") == 2 ]]
for symbol in "${symbols[@]}"; do
    grep -Eq "DEFAULT +[0-9]+ $symbol\$" "$project/abi.log"
done
printf 'Verified %s APK: %s\n' "$kind" "$apk"
