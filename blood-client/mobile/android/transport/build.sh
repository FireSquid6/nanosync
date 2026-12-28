#!/bin/bash
# Sourced by ../build.sh --transport; uses only the existing realized toolchain.
project=$(mktemp -d "$out/transport-build.XXXXXXXX")
echo "Transport build: $project"
exec > >(tee "$project/build.log") 2>&1
transport="$src/transport"
member=mobile/android/transport
workspace="$project/proof-workspace"
debug="$project/src/debug"
libs="$debug/jniLibs/arm64-v8a"
test_src="$project/src/androidTest/java/dev/blood/mobile/transport"
mkdir -p "$workspace/$member/proof" "$project/src/main" "$debug/java/dev/blood/mobile/transport" \
    "$debug/res/xml" "$libs" "$test_src"
cp -R blood-client/http blood-client/protocol "$workspace/"
cp "$transport/"{package.blood,transport.blood,provider.c} "$workspace/$member/"
cp "$transport/proof/"{package,proof}.blood "$workspace/$member/proof/"
printf 'Workspace { members: ["protocol", "http", "%s", "%s/proof"], toolchain: "0.0.23" }\n' \
    "$member" "$member" > "$workspace/workspace.blood"
cp "$transport/"*.kt "$debug/java/dev/blood/mobile/transport/"
cp "$transport/proof/"*.kt "$test_src/"
cp "$transport/proof/AndroidManifest.xml" "$debug/"
cp "$transport/proof/network.xml" "$debug/res/xml/transport_network.xml"
printf '<manifest />\n' > "$project/src/main/AndroidManifest.xml"
{
    grep -v '^rootProject.name ' "$runtime/platforms/android/settings.gradle"
    printf "rootProject.name = 'NanosyncTransport'\n"
} > "$project/settings.gradle"
awk '/^    implementation / { next }
     { sub("dev.blood.mobile.DiscoveryCheck", "dev.blood.mobile.transport.TransportCheck");
       sub("org.nanosync.blood.discovery.android", "org.nanosync.blood.transport.android"); print }' \
    "$src/discovery/build.gradle" > "$project/build.gradle"

(cd "$workspace" && BLOOD_OFFLINE=1 blood --db "$project/blood-db" build nanosync_http_android_proof \
    --target aarch64-linux-android --emit cdylib --emit-header "$project/proof_internal.h" \
    --rt-prefix nanosync_android_transport_blood -o "$libs/libtransport.so")
"$ndk_bin/aarch64-linux-android28-clang" -shared -fPIC -Wall -Wextra -Werror \
    -Wl,-z,max-page-size=16384 -Wl,--no-undefined -I"$project" -L"$libs" \
    "$transport/proof/bootstrap.c" -ltransport -o "$libs/libtransport_jni.so"
"$gradle" -p "$project" --no-daemon -Pandroid.useAndroidX=true -Pandroid.builder.sdkDownload=false \
    "$@" assembleDebug assembleDebugAndroidTest
apk="$project/build/outputs/apk/debug/NanosyncTransport-debug.apk"
test_apk="$project/build/outputs/apk/androidTest/debug/NanosyncTransport-debug-androidTest.apk"
for package in "$apk" "$test_apk"; do
    "$build_tools/aapt" dump badging "$package" > "$package.badging"
    "$build_tools/apksigner" verify --verbose "$package" > "$package.signing"
done
grep -Fx "native-code: 'arm64-v8a'" "$apk.badging"
unzip -Z1 "$apk" | grep -E '^lib/.*\.so$' > "$project/apk-libs.log"
printf 'lib/arm64-v8a/%s\n' libtransport.so libtransport_jni.so | diff - "$project/apk-libs.log"
unzip -j "$apk" 'lib/arm64-v8a/*.so' -d "$project/packaged"
"$ndk_bin/llvm-readelf" -h -d --dyn-syms "$project/packaged/"*.so > "$project/abi.log"
[[ $(grep -c 'Machine:.*AArch64' "$project/abi.log") == 2 ]]
if grep -Ei 'curl|libssl|libcrypto' "$project/abi.log"; then exit 1; fi
printf 'Verified transport APK: %s\n' "$apk"
