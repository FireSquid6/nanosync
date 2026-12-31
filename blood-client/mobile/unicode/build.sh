#!/bin/bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
unset CPATH LIBRARY_PATH C_INCLUDE_PATH CFLAGS CPPFLAGS LDFLAGS SDKROOT

src=$(cd -- "$(dirname -- "$0")" && pwd)
client=$(cd -- "$src/../.." && pwd)
out=$(cd -- "${1:?provide an existing private scratch directory}" && pwd)
archive=$(cd -- "$(dirname -- "${2:?provide the pinned libunistring source archive}")" && pwd)/$(basename -- "$2")
platform=${3:?use ios or android}
case "$platform" in
    ios)
        SDKROOT=$(xcrun --sdk iphonesimulator --show-sdk-path)
        export SDKROOT
        compiler=("$(xcrun --sdk iphonesimulator --find clang)" -target arm64-apple-ios18.0-simulator)
        ar=$(xcrun --sdk iphonesimulator --find ar)
        ranlib=$(xcrun --sdk iphonesimulator --find ranlib)
        host=aarch64-apple-ios
        target=ios-sim-arm64
        ;;
    android)
        export ANDROID_NDK_HOME=${ANDROID_NDK_HOME:?set ANDROID_NDK_HOME to the installed NDK}
        bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"
        compiler=("$bin/aarch64-linux-android28-clang")
        ar="$bin/llvm-ar"
        ranlib="$bin/llvm-ranlib"
        host=aarch64-linux-android
        target=aarch64-linux-android
        ;;
    *) echo 'Use ios or android' >&2; exit 2 ;;
esac

# The exact flat source hash from the existing blood-client nixpkgs pin.
expected=sha256-6CZksXAGTmIzGWISayWdRS1Tsie7SpOrIAQNhG/sAdg=
if [[ $(nix hash file --type sha256 "$archive") != "$expected" ]]; then
    echo 'Source archive does not match the pinned libunistring 1.4.2 hash' >&2
    exit 1
fi

slice=$(mktemp -d "$out/$platform.XXXXXXXX")
printf 'Unicode proof build: %s\n' "$slice"
workspace="$slice/workspace"
member=mobile/unicode
mkdir -p "$slice/build" "$workspace/$member/proof" "$workspace/sync-native"
tar -xzf "$archive" -C "$slice"
libsrc="$slice/libunistring-1.4.2"
(cd "$slice/build" && CC="${compiler[*]}" AR="$ar" RANLIB="$ranlib" CONFIG_SITE=/dev/null \
    "$libsrc/configure" --build="$("$libsrc/build-aux/config.guess")" --host="$host" \
        --prefix=/usr/local --disable-shared --enable-static --without-libiconv-prefix &&
    "${MAKE:-make}" -j "${JOBS:-4}" -C lib install DESTDIR="$slice/install")

cp -R "$client/protocol" "$client/http" "$client/sync" "$workspace/"
# Blood resolves the desktop test dependency but never links it into this proof.
cp "$client/sync-native/"*.blood "$workspace/sync-native/"
cp "$src/"{package.blood,unicode.blood} "$workspace/$member/"
cp "$src/proof/"{package.blood,proof.blood} "$workspace/$member/proof/"
printf 'Workspace { members: ["protocol", "http", "sync", "sync-native", "%s", "%s/proof"], toolchain: "0.0.23" }\n' \
    "$member" "$member" > "$workspace/workspace.blood"
prefix="$slice/install/usr/local"
if [[ $platform == android ]]; then
    # Blood supports Android cdylibs, not staticlibs. Supply native inputs only in the scratch proof.
    proof="$workspace/$member/proof"
    mkdir -p "$proof/native/lib"
    cp -R "$prefix/include" "$proof/native/"
    cp "$prefix/lib/libunistring.a" "$proof/native/lib/"
    cp "$client/sync-native/unicode.c" "$src/proof/version.c" "$proof/"
    awk '/^    ffi:/ {
        sub(/ }$/, ", common: Link {")
        print
        print "        c_sources: [\"unicode.c\", \"version.c\"]"
        print "        include_dirs: [\"native/include\"], lib_dirs: [\"native/lib\"], libs: [\"unistring\"]"
        print "    } }"
        next
    } 1' "$src/proof/package.blood" > "$proof/package.blood"
    emit=cdylib
    library="$slice/libnanosync_unicode_proof.so"
    link=(-L"$slice" -lnanosync_unicode_proof "-Wl,-rpath,\$ORIGIN")
else
    emit=staticlib
    library="$slice/blood.a"
    link=(-I"$prefix/include" "$client/sync-native/unicode.c" "$src/proof/version.c"
          "$library" "$prefix/lib/libunistring.a")
fi
(cd "$workspace" && blood --db "$slice/db" check &&
    blood --db "$slice/db" lint "$member" &&
    blood --db "$slice/db" build nanosync_unicode_proof --target "$target" --emit "$emit" \
        --rt-prefix nanosync_unicode_blood --emit-header "$slice/proof.h" -o "$library")
"${compiler[@]}" -Wall -Wextra -Werror -I"$slice" "$src/proof/probe.c" "${link[@]}" -o "$slice/unicode-check"
printf 'Unicode proof executable: %s\n' "$slice/unicode-check"
