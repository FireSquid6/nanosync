#!/bin/bash
# The existing Android tools.sh resolves relative to $0 (its sibling runners).
root=$(cd -- "$folder/../../../.." && pwd -P)
[[ $(uname -sm) == 'Darwin arm64' ]] || { echo 'Requires Apple Silicon macOS' >&2; exit 1; }
runtime=$(nix eval --offline --no-write-lock-file --raw "path:$root/blood-client/mobile#lib.runtimeSource.outPath")
android_shell="path:$runtime#devShells.aarch64-darwin.default"
ANDROID_HOME=$(nix eval --offline --no-write-lock-file --raw "$android_shell.ANDROID_HOME")
JAVA_HOME=$(nix eval --offline --no-write-lock-file --raw "$android_shell.JAVA_HOME")
export ANDROID_HOME JAVA_HOME
export ANDROID_SDK_ROOT="$ANDROID_HOME" ANDROID_NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
ndk_bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"
build_tools="$ANDROID_HOME/build-tools/36.0.0"

need() {
    [[ -x "$1" ]] || { printf 'Required realized tool missing: %s\n' "$1" >&2; exit 1; }
}
