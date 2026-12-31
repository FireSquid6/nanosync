# Nanosync Blood Mobile iOS preview evidence

## Toolchain and commands

Verified on Apple Silicon (`Darwin arm64`, macOS 27.2.1 build `26B131`), Blood
0.0.23 (`d1b78d0b`, store `ce5d0f30`), and Xcode 27.3 (`27C47`, selected at
`/Applications/Xcode.app/Contents/Developer`). Device and simulator SDKs were
27.3. The simulator used the general iOS 27.2 runtime (`24B8117`), not the
separate device-specific 27.2 runtime. The Nix runtime source resolved from the
existing lock at Blood Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`, the same
revision as the framework package. No pin changed.

```sh
# From the repository root:
(cd blood-client && blood pkg fetch)
(cd blood-client && blood test mobile && blood test mobile --engine native && blood check mobile && blood lint mobile)
bash blood-client/mobile/ios/build.sh
bash blood-client/mobile/ios/accept.sh
```

The initial offline fetch failed on missing cached Git objects; regular fetch
verified all 13 locked dependencies without editing the lock. VM checks passed
4/4 from cache; macOS native tests ran and passed 4/4. Check and lint passed.
ShellCheck and targeted CodeHygiene 0.5.0 (`abi.c`) passed. Scripts and expected
screen are documented in [the preview README](ios/README.md).

## Native results

| Target | Result | Artifacts under `.cache/mobile-ios/` |
| --- | --- | --- |
| Apple Silicon simulator | Blood archive is arm64 Mach-O (`LC_BUILD_VERSION` platform 7, min 17.4). SwiftUI app and C probe link as `IOSSIMULATOR`, min 18.0. The app links `_mobile_dispatch` and `_blood_last_trap_code`. | `simulator/{libnanosync_mobile.a,mobile.h,abi-check,NanosyncPreview.app}`, `build.log`, `abi-artifacts.log` |
| iPhone device ABI **only** | Blood archive is arm64 Mach-O (platform 2, min 17.4). `nm` finds `_mobile_dispatch`, `_mobile_step` and `_blood_last_trap_code`. The generated header is byte-identical to the simulator header. The device SDK linked the C probe as `IOS`, min 18.0, with no `LC_CODE_SIGNATURE`. Not run on a device. | `device/{libnanosync_mobile.a,mobile.h,abi-check}`, `build.log`, `abi-artifacts.log` |
| iOS 27.2 simulator execution | Installed and launched `org.nanosync.blood.preview` (PID 83791) on a new private-set iPhone 17. Unified log recorded “Nanosync read-only frame accepted”; no rejected transitions and empty app stdout/stderr. Visually inspected the 1206×2622 PNG: it shows the Nanosync title, read-only warning, and both platform-gap buttons, not a demo. The separate C probe executed on the same simulator and passed short-buffer retry, iOS route, Back, no persistence/effects or value echo, demo rejection and legacy `mobile_step`. | `accept.jmiUXbM7/{overview.png,boot.log,launch.log,bridge.log,app.stdout,app.stderr,abi.log}` |

Cleanup: the acceptance trap deleted only owned simulator
`77FE1C69-6AF0-4ED6-BFAF-C4149CBED0C7` (`accept.jmiUXbM7/cleanup.log`); listing that
private device set afterward confirmed it was empty. The first acceptance attempt
stopped before creation because the private set directory did not yet exist; the
script now creates it before calling `simctl create`. Independent verification
caught a read-only cached `Runtime.swift` on rebuild. After copying it with a
writable mode, two consecutive builds passed, and a fresh acceptance run
(`accept.3TBE0ifl`) reproduced the screen, ABI output, and accepted-frame log.
Cleanup deleted `0CF2E20A-E340-439E-B7AA-EA6907E6CB90`; the private set was empty.
No Simulator GUI, existing simulator, physical device, signing identity or SDK
license change was used.

No button taps were automated; Back and the iOS route were tested through the
native ABI. This is not evidence of physical-device behavior, mobile sync,
Android integration, migration, backgrounds/widgets, release signing, or cutover.
Existing apps, build defaults and production routing were not touched.
