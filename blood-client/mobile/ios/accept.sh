#!/bin/bash
set -euo pipefail

root=$(cd -- "$(dirname -- "$0")/../../.." && pwd)
build="$root/.cache/mobile-ios/simulator"
app="$build/NanosyncPreview.app"
[[ -x "$app/NanosyncPreview" && -x "$build/abi-check" ]] || {
    echo 'Build the simulator app and ABI probe first with build.sh' >&2
    exit 1
}

run=$(mktemp -d "$root/.cache/mobile-ios/accept.XXXXXXXX")
echo "Evidence: $run"
mkdir "$run/device-set"
sim() { xcrun simctl --set "$run/device-set" "$@"; }

sim_runtime=com.apple.CoreSimulator.SimRuntime.iOS-27-2
device_type=com.apple.CoreSimulator.SimDeviceType.iPhone-17
bundle=org.nanosync.blood.preview
udid=$(sim create "Nanosync Blood Preview $(basename "$run")" "$device_type" "$sim_runtime")
cleanup() {
    local status=$?
    trap - EXIT
    # Delete only the UUID returned by this script's create command.
    if ! sim delete "$udid" > "$run/cleanup.log" 2>&1; then
        echo "Could not delete owned simulator $udid; see $run/cleanup.log" >&2
        exit 1
    fi
    printf 'Deleted owned simulator %s\n' "$udid" >> "$run/cleanup.log"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
printf '%s\n' "$udid" > "$run/udid"

sim boot "$udid"
sim bootstatus "$udid" > "$run/boot.log" 2>&1
sim install "$udid" "$app"
sim launch --stdout="$run/app.stdout" --stderr="$run/app.stderr" "$udid" "$bundle" | tee "$run/launch.log"
sim spawn "$udid" "$build/abi-check" | tee "$run/abi.log"
sim spawn "$udid" log show --predicate "subsystem == \"$bundle\"" > "$run/bridge.log"
sim io "$udid" screenshot "$run/overview.png"
grep -F 'Nanosync read-only frame accepted' "$run/bridge.log"
! grep -F 'Nanosync preview rejected a transition' "$run/bridge.log"
