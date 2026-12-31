#!/bin/bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
unset CPATH LIBRARY_PATH C_INCLUDE_PATH CFLAGS CPPFLAGS LDFLAGS SDKROOT

src=$(cd -- "$(dirname -- "$0")" && pwd)
client=$(cd -- "$src/../.." && pwd)
out=$(cd -- "${1:?provide an existing private scratch directory}" && pwd -P)
platform=${2:?use ios or android}
scope=${3:?use typed or replica}
case "$scope" in typed|replica) ;; *) exit 2 ;; esac
slice=$(mktemp -d "$out/$platform-$scope.XXXXXXXX")
printf 'SQLite proof build: %s\n' "$slice"
workspace="$slice/workspace"
mkdir -p "$workspace/proof"
cp -R "$client/sqlite" "$workspace/"
# These files are source templates for a scratch-only package, not part of mobile's package.
cp "$src/sqlite.blood.in" "$workspace/proof/sqlite.blood"
members='"sqlite", "proof"'
deps='Dep { name: "nanosync_sqlite", source: .Path { path: "../sqlite" }, allow_ffi: true, caps: [] }'
extra=()
symbols='"sqlite_proof", "sqlite_proof_version", "sqlite3_libversion_number"'
caps=''
if [[ $scope == replica ]]; then
    cp -R "$client/replica" "$client/protocol" "$client/http" "$client/sync" "$workspace/"
    # Resolve the replica/sync test dependency, but do not compile the desktop providers.
    mkdir "$workspace/sync-native"
    cp "$client/sync-native/"*.blood "$workspace/sync-native/"
    cp "$src/journal.blood.in" "$workspace/proof/journal.blood"
    members+=', "replica", "protocol", "http", "sync", "sync-native"'
    deps+=', Dep { name: "nanosync_replica", source: .Path { path: "../replica" }, allow_ffi: true, caps: [.Fs, .Random] }'
    deps+=', Dep { name: "nanosync_protocol", source: .Path { path: "../protocol" }, caps: [] }'
    symbols+=', "journal_proof"'
    caps='.Fs, .Random'
    extra=(-DJOURNAL)
fi
printf 'Workspace { members: [%s], toolchain: "0.0.23" }\n' "$members" > "$workspace/workspace.blood"
printf 'Package { name: "nanosync_sqlite_proof", caps: [%s], deps: [%s], ffi: Ffi { symbols: [%s] } }\n' \
    "$caps" "$deps" "$symbols" > "$workspace/proof/package.blood"

case "$platform" in
    ios)
        export SDKROOT
        SDKROOT=$(xcrun --sdk iphonesimulator --show-sdk-path)
        compiler=("$(xcrun --sdk iphonesimulator --find clang)" -target arm64-apple-ios18.0-simulator)
        target=ios-sim-arm64
        emit=staticlib
        library="$slice/blood.a"
        link=("$workspace/sqlite/sqlite.c" "$library" -lsqlite3)
        # The simulator linker supplies the unchanged shim and SDK library.
        grep -v 'common: Link' "$client/sqlite/package.blood" > "$workspace/sqlite/package.blood"
        if [[ $scope == replica ]]; then
            grep -v 'common: Link' "$client/replica/package.blood" > "$workspace/replica/package.blood"
            link+=("$workspace/replica/install.c")
        fi
        ;;
    android)
        archive=${4:?provide the pinned SQLite source archive}
        expected=sha256-u4C/ijv/wZJBzoq6WkvHTpw5gAE8sLXw8JdqmVFpQq8=
        [[ $(nix hash file --type sha256 "$archive") == "$expected" ]] || {
            echo 'Source archive does not match the blood-client nixpkgs SQLite pin' >&2; exit 1;
        }
        export ANDROID_NDK_HOME=${ANDROID_NDK_HOME:?set ANDROID_NDK_HOME to the installed NDK}
        bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"
        compiler=("$bin/aarch64-linux-android28-clang")
        target=aarch64-linux-android
        emit=cdylib
        library="$slice/libnanosync_sqlite_proof.so"
        link=(-L"$slice" -lnanosync_sqlite_proof "-Wl,-rpath,\$ORIGIN")
        native="$workspace/sqlite/native"
        mkdir "$slice/gen" "$native"
        unzip -q "$archive" -d "$slice"
        (cd "$slice/gen" && ../sqlite-src-3530300/configure --disable-tcl --disable-shared &&
            "${MAKE:-make}" -j "${JOBS:-4}" sqlite3.c)
        cp "$slice/gen/sqlite3.h" "$native/"
        "${compiler[@]}" -O2 -fPIC -DSQLITE_THREADSAFE=1 -DSQLITE_OMIT_LOAD_EXTENSION \
            -c "$slice/gen/sqlite3.c" -o "$slice/sqlite3.o"
        "$bin/llvm-ar" rcs "$native/libsqlite3.a" "$slice/sqlite3.o"
        awk '/common: Link/ { sub(/libs:/, "include_dirs: [\"native\"], lib_dirs: [\"native\"], libs:") } 1' \
            "$client/sqlite/package.blood" > "$workspace/sqlite/package.blood"
        ;;
    *) echo 'Use ios or android' >&2; exit 2 ;;
esac
(cd "$workspace" && blood --db "$slice/db" check && blood --db "$slice/db" lint proof &&
    blood --db "$slice/db" build nanosync_sqlite_proof --target "$target" --emit "$emit" \
        --rt-prefix nanosync_sqlite_blood --emit-header "$slice/proof.h" -o "$library")
"${compiler[@]}" -Wall -Wextra -Werror ${extra[@]+"${extra[@]}"} -I"$slice" "$src/probe.c" "${link[@]}" -o "$slice/sqlite-check"
printf 'SQLite proof executable: %s\n' "$slice/sqlite-check"
