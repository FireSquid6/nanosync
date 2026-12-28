#!/bin/bash
# Sourced by ../build.sh --sync-crypto. This proof must not resolve network dependencies.
[[ $# == 1 && $1 == --offline ]] || { echo 'Use --sync-crypto --offline' >&2; exit 1; }
export BLOOD_OFFLINE=1
umask 077
export GRADLE_USER_HOME="$out/gradle" ANDROID_USER_HOME="$out/android" TMPDIR="$out/tmp"
[[ -d "$GRADLE_USER_HOME/caches/modules-2" ]] || { echo 'Copy the existing offline Gradle cache to scratch first' >&2; exit 1; }
mkdir -p "$ANDROID_USER_HOME" "$TMPDIR"
project=$(mktemp -d "$out/sync-crypto-build.XXXXXXXX")
echo "Sync crypto build: $project"
exec > >(tee "$project/build.log") 2>&1
crypto="$src/sync-crypto"
member=mobile/android/sync-crypto
workspace="$project/proof-workspace"
main="$project/src/main"
kotlin="$main/java/dev/blood/mobile"
libs="$main/jniLibs/arm64-v8a"
test_src="$project/src/androidTest/java/dev/blood/mobile/synccrypto"
mkdir -p "$workspace/$member/proof" "$workspace/sync-native" "$kotlin/synccrypto" "$libs" "$test_src"
cp -R blood-client/{protocol,http,sync} "$workspace/"
# Resolve sync's test adapter without linking or copying the desktop C sources.
cp blood-client/sync-native/*.blood "$workspace/sync-native/"
cp "$crypto/"{package.blood,crypto.blood,provider.c,provider.h} "$workspace/$member/"
cp "$crypto/proof/"{package.blood,proof.blood,bounds.c} "$workspace/$member/proof/"
printf 'Workspace { members: ["protocol", "http", "sync", "sync-native", "%s", "%s/proof"], toolchain: "0.0.23" }\n' \
    "$member" "$member" > "$workspace/workspace.blood"
cp "$crypto/SyncCrypto.kt" "$kotlin/synccrypto/"
cp "$crypto/proof/CryptoCheck.kt" "$test_src/"
cp "$runtime/platforms/android/src/main/java/dev/blood/mobile/Binary.kt" "$kotlin/"
patch --batch --forward --fuzz=0 -d "$kotlin" -p0 < "$src/recovery/binary-hkdf.patch"
printf '<manifest />\n' > "$main/AndroidManifest.xml"
{
    grep -v '^rootProject.name ' "$runtime/platforms/android/settings.gradle"
    printf "rootProject.name = 'NanosyncSyncCrypto'\n"
} > "$project/settings.gradle"
awk '/^    implementation / { next }
     { sub("dev.blood.mobile.DiscoveryCheck", "dev.blood.mobile.synccrypto.CryptoCheck");
       sub("org.nanosync.blood.discovery.android", "org.nanosync.blood.synccrypto.android"); print }' \
    "$src/discovery/build.gradle" > "$project/build.gradle"

api_clang="$ndk_bin/aarch64-linux-android28-clang"
for source in "$crypto/provider.c" "$crypto/proof/bounds.c"; do
    "$api_clang" -Wall -Wextra -Werror -fsyntax-only "$source"
done
(cd "$workspace" && blood --db "$project/blood-db" check &&
    blood --db "$project/blood-db" lint "$member" &&
    blood --db "$project/blood-db" build nanosync_sync_android_proof --target aarch64-linux-android \
        --emit cdylib --emit-header "$project/proof_internal.h" \
        --rt-prefix nanosync_sync_crypto_blood -o "$libs/libsync_crypto.so")
"$api_clang" -shared -fPIC -Wall -Wextra -Werror -Wl,-z,max-page-size=16384 -Wl,--no-undefined \
    -I"$project" -L"$libs" "$crypto/proof/bootstrap.c" -lsync_crypto -o "$libs/libsync_crypto_jni.so"
"$gradle" -p "$project" --offline --no-daemon -Pandroid.useAndroidX=true -Pandroid.builder.sdkDownload=false \
    assembleDebug assembleDebugAndroidTest
apk="$project/build/outputs/apk/debug/NanosyncSyncCrypto-debug.apk"
test_apk="$project/build/outputs/apk/androidTest/debug/NanosyncSyncCrypto-debug-androidTest.apk"
for package in "$apk" "$test_apk"; do
    "$build_tools/aapt" dump badging "$package" > "$package.badging"
    "$build_tools/aapt" dump xmltree "$package" AndroidManifest.xml > "$package.manifest"
    if grep -E 'E: (uses-permission|activity|service|provider|receiver)' "$package.manifest"; then exit 1; fi
    "$build_tools/apksigner" verify --verbose "$package" > "$package.signing"
done
grep -Fx "native-code: 'arm64-v8a'" "$apk.badging"
grep -Fx "sdkVersion:'28'" "$apk.badging"
unzip -Z1 "$apk" | grep -E '^lib/.*\.so$' > "$project/apk-libs.log"
printf 'lib/arm64-v8a/%s\n' libsync_crypto.so libsync_crypto_jni.so | diff - "$project/apk-libs.log"
unzip -j "$apk" 'lib/arm64-v8a/*.so' -d "$project/packaged"
"$ndk_bin/llvm-readelf" -Whld --dyn-syms "$project/packaged/"*.so > "$project/abi.log"
[[ $(grep -c 'Machine:.*AArch64' "$project/abi.log") == 2 ]]
if grep 'NEEDED' "$project/abi.log" | grep -Ev '\[(libc|libdl|libsync_crypto)\.so\]'; then exit 1; fi
if grep -Ei 'curl|libssl|libcrypto|openssl|crypto_memcmp|unistring|uninorm_|u8_(normalize|tolower)' \
    "$project/abi.log"; then exit 1; fi
printf 'Verified sync crypto APK: %s\n' "$apk"
