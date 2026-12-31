#!/bin/bash
set -euo pipefail
umask 077

folder=$(cd -- "$(dirname -- "$0")" && pwd -P)
scratch=$(cd -- "${1:?provide a private scratch directory}" && pwd -P)
archive=${2:?provide the local pinned libunistring archive}
# shellcheck source=tools.sh
source "$folder/tools.sh"
gradle=$(nix eval --offline --no-write-lock-file --inputs-from "path:$runtime" --raw 'nixpkgs#gradle_9.outPath')/bin/gradle
export BLOOD_OFFLINE=1 GRADLE_USER_HOME="$scratch/gradle" ANDROID_USER_HOME="$scratch/android" TMPDIR="$scratch/tmp"
unset CPATH LIBRARY_PATH C_INCLUDE_PATH CFLAGS CPPFLAGS LDFLAGS SDKROOT
[[ -d "$GRADLE_USER_HOME/caches/modules-2" ]] || { echo 'Copy the existing offline Gradle cache to scratch first' >&2; exit 1; }
mkdir -p "$ANDROID_USER_HOME" "$TMPDIR"
compiler="$ndk_bin/aarch64-linux-android28-clang"
for tool in "$gradle" "$compiler" "$build_tools/aapt" "$build_tools/apksigner" "$ndk_bin/llvm-readelf" "$(command -v blood)"; do
    need "$tool"
done

project=$(mktemp -d "$scratch/folder-build.XXXXXXXX")
exec > >(tee "$project/build.log") 2>&1
client="$root/blood-client"
member=mobile/android/folder
workspace="$project/workspace"
crypto="$client/mobile/android/sync-crypto"
main="$project/src/main"
kotlin="$main/java/dev/blood/mobile"
libs="$main/jniLibs/arm64-v8a"
checks="$project/src/androidTest/java/dev/blood/mobile/folder"
package="$workspace/$member"
mkdir -p "$package/native/lib" "$workspace/mobile/android/sync-crypto" "$workspace/mobile/unicode" \
    "$workspace/sync-native" "$kotlin/synccrypto" "$libs" "$checks"

bash "$client/mobile/unicode/build.sh" "$project" "$archive" android > "$project/unicode.log" 2>&1 || {
    tail -40 "$project/unicode.log" >&2
    exit 1
}
unicode=$(awk '/^Unicode proof build: / { sub(/^Unicode proof build: /, ""); print }' "$project/unicode.log")
prefix="$unicode/install/usr/local"
cp -R "$prefix/include" "$package/native/"
cp "$prefix/lib/libunistring.a" "$package/native/lib/"
cp "$client/sync-native/unicode.c" "$package/"
cp -R "$client/"{protocol,http,sync,sqlite,replica} "$workspace/"
cp "$client/sync-native/"*.blood "$workspace/sync-native/"
# Neither SQLite nor install is reached. Omit their native link inputs in scratch only.
for pkg in sqlite replica; do
    grep -v 'common: Link' "$client/$pkg/package.blood" > "$workspace/$pkg/package.blood"
done
cp "$crypto/"{package.blood,crypto.blood,provider.c,provider.h} "$workspace/mobile/android/sync-crypto/"
cp "$client/mobile/unicode/"{package.blood,unicode.blood} "$workspace/mobile/unicode/"
cp "$folder/"{package.blood,scan.blood} "$package/"
printf '%s\n' 'Workspace { members: ["protocol", "http", "sync", "sync-native", "sqlite", "replica", "mobile/unicode", "mobile/android/sync-crypto", "mobile/android/folder"], toolchain: "0.0.23" }' > "$workspace/workspace.blood"
(cd "$workspace" && blood --db "$project/db" check && blood --db "$project/db" lint "$member" &&
    blood --db "$project/db" build nanosync_android_folder_proof --target aarch64-linux-android \
        --emit cdylib --rt-prefix nanosync_android_folder_blood \
        --emit-header "$project/folder.h" -o "$libs/libfolder.so")
"$compiler" -shared -fPIC -Wall -Wextra -Werror -Wl,-z,max-page-size=16384 -Wl,--no-undefined \
    -I"$project" -L"$libs" "$folder/folder.c" -lfolder -o "$libs/libfolder_jni.so"

cp "$crypto/SyncCrypto.kt" "$kotlin/synccrypto/"
cp "$runtime/platforms/android/src/main/java/dev/blood/mobile/Binary.kt" "$kotlin/"
patch --batch --forward --fuzz=0 -d "$kotlin" -p0 < "$folder/../recovery/binary-hkdf.patch"
cp "$folder/FolderCheck.kt" "$checks/"
printf '<manifest><application android:allowBackup="false" xmlns:android="http://schemas.android.com/apk/res/android" /></manifest>\n' > "$main/AndroidManifest.xml"
{
    grep -v '^rootProject.name ' "$runtime/platforms/android/settings.gradle"
    printf "rootProject.name = 'NanosyncFolder'\n"
} > "$project/settings.gradle"
awk '/^    implementation / { next }
     { sub("dev.blood.mobile.DiscoveryCheck", "dev.blood.mobile.folder.FolderCheck");
       sub("org.nanosync.blood.discovery.android", "org.nanosync.blood.folder.android"); print }' \
    "$folder/../discovery/build.gradle" > "$project/build.gradle"
"$gradle" -p "$project" --offline --no-daemon -Pandroid.useAndroidX=true -Pandroid.builder.sdkDownload=false \
    assembleDebug assembleDebugAndroidTest
cp "$project/build/outputs/apk/debug/NanosyncFolder-debug.apk" "$project/app.apk"
cp "$project/build/outputs/apk/androidTest/debug/NanosyncFolder-debug-androidTest.apk" "$project/test.apk"
for apk in "$project/"{app,test}.apk; do
    "$build_tools/aapt" dump xmltree "$apk" AndroidManifest.xml > "$apk.manifest"
    if grep -E 'E: (uses-permission|activity|service|provider|receiver)' "$apk.manifest"; then exit 1; fi
    "$build_tools/apksigner" verify --verbose "$apk" > "$apk.signing"
done
"$build_tools/aapt" dump badging "$project/app.apk" > "$project/app.badging"
grep -Fx "native-code: 'arm64-v8a'" "$project/app.badging"
grep -Fx "sdkVersion:'28'" "$project/app.badging"
unzip -Z1 "$project/app.apk" | grep -E '^lib/.*\.so$' > "$project/apk-libs.log"
printf 'lib/arm64-v8a/%s\n' libfolder.so libfolder_jni.so | diff - "$project/apk-libs.log"
"$ndk_bin/llvm-readelf" -Whlnd --dyn-syms "$libs/"*.so > "$project/abi.log"
[[ $(grep -c 'Machine:.*AArch64' "$project/abi.log") == 2 ]]
if grep 'NEEDED' "$project/abi.log" | grep -Ev '\[(libc|libdl|libfolder)\.so\]'; then exit 1; fi
printf 'Verified folder APK directory: %s\n' "$project"
