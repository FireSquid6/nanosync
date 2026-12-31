#!/bin/bash
set -euo pipefail

src=$(cd -- "$(dirname -- "$0")" && pwd)
root=$(cd -- "$src/../../.." && pwd)
cd "$root"
out="$root/.cache/mobile-android"

[[ $(uname -sm) == 'Darwin arm64' ]] || { echo 'Requires Apple Silicon macOS' >&2; exit 1; }
runtime=$(nix eval --offline --no-write-lock-file --raw path:./blood-client/mobile#lib.runtimeSource.outPath)
shell="path:$runtime#devShells.aarch64-darwin.default"
export ANDROID_HOME JAVA_HOME
ANDROID_HOME=$(nix eval --offline --no-write-lock-file --raw "$shell.ANDROID_HOME")
JAVA_HOME=$(nix eval --offline --no-write-lock-file --raw "$shell.JAVA_HOME")
gradle=$(nix eval --offline --no-write-lock-file --inputs-from "path:$runtime" --raw 'nixpkgs#gradle_9.outPath')/bin/gradle
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
ndk_bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"
build_tools="$ANDROID_HOME/build-tools/36.0.0"

need() {
    [[ -x "$1" ]] || { printf 'Required realized tool missing: %s\n' "$1" >&2; exit 1; }
}
