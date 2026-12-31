# Opt-in live capability discovery

These commands add one unauthenticated `GET /v1/capabilities` to the existing
synthetic discovery checks. Before running them, have the authorized disposable
Blood preview fixture (Linux HEAD `2bb1097`) already forwarded to a listening
Mac IPv4 loopback port. Set `PORT` to that decimal port (1–65535, no leading
zeros). The probes require the shared Blood decoder to return `8388608` for
`maximumObjectCiphertextBytes`. No credentials or other server calls are needed.
Neither script creates or closes the Mac forward.

From the repository root, with the pinned builds and SDKs available:

```sh
# iOS: use an existing private scratch directory; remove it when done.
bash blood-client/mobile/ios/discovery/build.sh "$scratch"
python3 blood-client/mobile/ios/discovery/accept.py "$scratch" --live-loopback-port "$PORT"

# Android: set project to the path printed after "Discovery build: ".
bash blood-client/mobile/android/build.sh --discovery --offline
bash blood-client/mobile/android/accept.sh --discovery --live-loopback-port "$PORT" \
  "$project/build/outputs/apk/debug/NanosyncDiscovery-debug.apk" 5582 15061
```

The iOS runner boots and deletes its own simulator. It runs the release and debug
synthetic checks first. On an already booted **owned** simulator, the live-only
standalone form is:

```sh
xcrun simctl --set "$device_set" spawn "$udid" "$scratch/discovery-debug" \
  --live-loopback-port "$PORT"
```

Use free console/ADB server ports for Android. The script checks the Mac listener,
then waits for its private arm64 AVD and ADB server and verifies ownership before
adding the one reverse mapping. It installs only the discovery APKs, keeps Wi-Fi
and mobile data disabled, and verifies reverse removal before reporting success.
On failure, cleanup also checks removal before tearing down the owned AVD. Check
`check.log` for the live capability pass, and stdout or `cleanup.log` for
`CLEANUP: live adb reverse verified absent`.

Omit `--live-loopback-port "$PORT"` to run the original synthetic checks only;
Android uses no host listener or reverse mapping by default.

## Verified against the live Blood preview

On `minibox-one`, built and initialized the Linux preview from a fresh private
checkout at `2bb109705119966cf258e8a91c362bcb033a6842` with Blood 0.0.23 and the
[pinned Linux fixture commands](mac-server-evidence.md#linux-fallback-for-the-test-fixture-only).
The server announced `127.0.0.1:43991` and advertised browser administration as
unavailable. The Mac used the existing SSH identity and verified host key; its
only listener was IPv4 localhost (`127.0.0.1:50278`). The essential forwarding
options were `-N -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=yes
-o GatewayPorts=no -L 127.0.0.1:50278:127.0.0.1:43991`. A Mac loopback request
confirmed the live response before either guest ran.

| Target | Result |
| --- | --- |
| Owned iPhone 17, iOS 27.2 Simulator | Both arm64 probes built. Synthetic checks passed, then the debug probe fetched live capabilities through the Mac listener. Shared Blood decoded `maximumObjectCiphertextBytes=8388608`. Log: `.cache/mobile-platform/ios-live-blood.log`. |
| Owned Android API 37 arm64-v8a emulator | Test APKs built offline (`discovery-build.69aIwMaR`, ELF64/AArch64 JNI and Blood libraries). All guest synthetic checks passed, then the live check through `adb reverse --no-rebind tcp:50278 tcp:50278` also decoded `8388608`. Instrumentation returned `-1` (success). Logs: `.cache/mobile-android/accept.urJlWHLo/{check,native,cleanup}.log`. |

The iOS run removed its private simulator and device set. Android verified the
reverse mapping absent before uninstalling both APKs, reaping its emulator and
private adb server, and deleting its scratch home. Closed the owned SSH master
and verified no remaining listeners on Mac ports `50278`, `5574`, `5575`, or
`15075`. Sent SIGTERM only to the verified Linux fixture process; it exited 0,
released its storage lease, and left neither a listener nor a scratch directory.

Verified unauthenticated capability discovery only. No public listener, real
state, user credentials, enrollment, file sync, TLS, or physical-device work.
