# Shared replica install native probe

`fixtures/replica-install-probe.c` links the actual `replica/install.c` and
operates on two distinct directory descriptors. No-replace returns `EEXIST`
for an occupied destination, leaving both original device/inode pairs and
contents intact. A rename to an absent leaf removes the source name and keeps
its identity and contents. Exchange swaps both identities and contents across
the two directories. The probe runs with assertions enabled, from `/`, and
expects two empty scratch directories as arguments.

| Target | Result |
| --- | --- |
| macOS arm64 | Probe passed. |
| iOS 27.2 headless arm64 simulator | Probe passed in an owned iPhone 17 simulator. SDK 27.3, deployment target iOS 18.0. |
| iOS arm64 device target | Compile and link passed; `vtool` confirmed `IOS`, min OS 18.0, SDK 27.3. No deployment. |
| Android arm64, NDK `28.2.13676358`, API 28 | Adapter object and probe executable compiled and linked. `llvm-readelf` reported ELF64/AArch64 and `NT_ANDROID_TYPE_IDENT`; `llvm-nm -u` showed `syscall` and no `renameat2` import. |
| Android headless arm64 emulator | The API 28 binary passed as `adb shell` on the installed API 37 Google APIs image (emulator `37.2.13.0`, kernel `6.12.81-android16-6-g4f69fc7b210c-ab16167562-4k`). No API 28 system image was installed or downloaded. |

## Commands

From the repository root, with fresh temporary directories (`work` on each
host run; `work/staging` and `work/destination` for iOS simulator; `remote`
under `/data/local/tmp` for the owned Android guest):

```bash
adapter=blood-client/replica/install.c
probe=blood-client/mobile/fixtures/replica-install-probe.c
xcrun --sdk macosx clang -std=c11 -Wall -Wextra -Werror "$adapter" "$probe" -o "$work/probe-macos"
(cd / && "$work/probe-macos" "$work/mac-staging" "$work/mac-destination")
for sdk in iphoneos iphonesimulator; do
    target=arm64-apple-ios18.0
    if [[ $sdk == iphonesimulator ]]; then target+=-simulator; fi
    xcrun --sdk "$sdk" clang -target "$target" -isysroot "$(xcrun --sdk "$sdk" --show-sdk-path)" \
        -std=c11 -Wall -Wextra -Werror "$adapter" "$probe" -o "$work/probe-$sdk"
    xcrun vtool -show-build "$work/probe-$sdk"
done
sim=(xcrun simctl --set "$work/devices")
udid=$("${sim[@]}" create 'Nanosync Replica Install Probe' \
    com.apple.CoreSimulator.SimDeviceType.iPhone-17 com.apple.CoreSimulator.SimRuntime.iOS-27-2)
timeout 180 "${sim[@]}" bootstatus "$udid" -b
(cd / && timeout 30 "${sim[@]}" spawn "$udid" "$work/probe-iphonesimulator" "$work/staging" "$work/destination")
```

```bash
runtime=$(nix eval --offline --no-write-lock-file --raw path:./blood-client/mobile#lib.runtimeSource.outPath)
shell="path:$runtime#devShells.aarch64-darwin.default"
ANDROID_HOME=$(nix eval --offline --no-write-lock-file --raw "$shell.ANDROID_HOME")
JAVA_HOME=$(nix eval --offline --no-write-lock-file --raw "$shell.JAVA_HOME")
export ANDROID_HOME JAVA_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"
ndk_bin="$ANDROID_HOME/ndk/28.2.13676358/toolchains/llvm/prebuilt/darwin-x86_64/bin"
"$ndk_bin/aarch64-linux-android28-clang" -std=c11 -Wall -Wextra -Werror -fPIC -c "$adapter" -o "$work/install.o"
"$ndk_bin/aarch64-linux-android28-clang" -std=c11 -Wall -Wextra -Werror "$probe" "$work/install.o" -o "$work/probe"
"$ndk_bin/llvm-readelf" -h -n "$work/probe"
"$ndk_bin/llvm-nm" -u "$work/probe"
```

With private AVD/adb homes and USB, mDNS and adb local scanning disabled (as
in `android/accept.sh`), the Android run used these launch/probe commands.
The private adb listener PID was checked before clients connected, and
`emu avd name` was matched to the new AVD before running guest commands.

```bash
printf 'no\n' | "$ANDROID_HOME/cmdline-tools/23.0/bin/avdmanager" create avd -n "$avd" \
    -k 'system-images;android-37.0;google_apis;arm64-v8a'
"$ANDROID_HOME/platform-tools/adb" -P 15065 nodaemon server &
"$ANDROID_HOME/emulator/emulator" -avd "$avd" -port 5584 -no-window -no-audio \
    -no-snapshot -no-metrics -gpu swiftshader &
adb=("$ANDROID_HOME/platform-tools/adb" -P 15065 -s emulator-5584)
timeout 180 "${adb[@]}" wait-for-device
"${adb[@]}" emu avd name
timeout 180 "${adb[@]}" shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
"${adb[@]}" shell svc wifi disable
"${adb[@]}" shell svc data disable
"${adb[@]}" shell getprop ro.product.cpu.abi
"${adb[@]}" shell getprop ro.build.version.sdk
"${adb[@]}" shell uname -r
"${adb[@]}" shell mkdir -p "$remote/staging" "$remote/destination"
"${adb[@]}" push "$work/probe" "$remote/probe"
"${adb[@]}" shell "cd / && '$remote/probe' '$remote/staging' '$remote/destination'"
```

Both temporary device trees and binaries were removed. The iOS simulator was
shut down and deleted before removing its otherwise empty private device set;
the Android emulator and private adb PIDs were reaped and ports 5584, 5585 and
15065 were free after cleanup. No app, physical device, or public endpoint was
used. The independent rerun reproduced the iOS simulator pass, both Apple target
links, and the successful API 28-built AArch64 executable on a new owned API 37
arm64 emulator. The independent Android log is
`.cache/mobile-platform/verify-android-install.log`; ports 5572, 5573, and 15072
were free after cleanup. A disposable checkout on `minibox-one` passed the same
C probe, `blood check`, and all 122 native protocol/HTTP/sync/replica/mobile tests
with the patch applied.

This verifies the native adapter, not app sandbox/storage-provider behavior,
API 28 runtime behavior, or end-to-end sync and durability.
