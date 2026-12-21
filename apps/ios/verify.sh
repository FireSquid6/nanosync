#!/usr/bin/env bash
# Only trust the temporary local server certificate inside a fresh simulator.
set -euo pipefail
cd "$(dirname "$0")/../.."
export IOS_SIMULATOR
IOS_SIMULATOR=$(xcrun simctl create NanosyncTest com.apple.CoreSimulator.SimDeviceType.iPhone-17e)
trap 'xcrun simctl delete "$IOS_SIMULATOR"' EXIT
xcrun simctl bootstatus "$IOS_SIMULATOR" -b
IOS_DISPOSABLE_TLS=$IOS_SIMULATOR bun apps/ios/simulator.ts
