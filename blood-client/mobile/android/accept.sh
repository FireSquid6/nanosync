#!/bin/bash
set -euo pipefail
discovery=no
enrollment=no
live_port=
if [[ ${1:-} == --enrollment ]]; then
    enrollment=yes
    discovery=yes
    shift
elif [[ ${1:-} == --discovery ]]; then
    discovery=yes
    shift
    if [[ ${1:-} == --live-loopback-port ]]; then
        live_port=${2:-}
        if [[ ! $live_port =~ ^[1-9][0-9]{0,4}$ || $live_port -gt 65535 ]]; then
            echo 'Live loopback port must be in 1..65535' >&2
            exit 1
        fi
        shift 2
    fi
fi
apk=${1:?Pass the build.sh APK path}
source "$(dirname -- "$0")/tools.sh"
if [[ $discovery == yes ]]; then
    app_id=org.nanosync.blood.discovery.android
    test_apk="$(dirname -- "$apk")/../androidTest/debug/NanosyncDiscovery-debug-androidTest.apk"
else
    app_id=org.nanosync.blood.preview.android
    test_apk="$(dirname -- "$apk")/../androidTest/debug/BloodMobile-debug-androidTest.apk"
fi
[[ -f "$apk" && -f "$test_apk" ]] || { echo 'Build both APKs with build.sh first' >&2; exit 1; }
port=${2:-5580}
server_port=${3:-15059}
[[ $port =~ ^55[0-9][02468]$ && $port -ge 5554 && $port -le 5584 &&
    $server_port =~ ^[1-9][0-9]{4}$ && $server_port -ge 10000 && $server_port -le 65535 ]] || {
    echo 'Use a free even console port in 5554..5584 and a free adb server port in 10000..65535' >&2
    exit 1
}
for bind_port in "$port" "$((port + 1))" "$server_port"; do
    if lsof -nP -iTCP:"$bind_port" -sTCP:LISTEN; then
        echo "Port already in use: $bind_port" >&2
        exit 1
    fi
done
if [[ -n $live_port ]] && ! lsof -nP -iTCP@127.0.0.1:"$live_port" -sTCP:LISTEN >/dev/null; then
    echo 'Live loopback forward is not listening' >&2
    exit 1
fi
adb_bin="$ANDROID_HOME/platform-tools/adb"
emulator="$ANDROID_HOME/emulator/emulator"
avdmanager="$ANDROID_HOME/cmdline-tools/23.0/bin/avdmanager"
for tool in "$adb_bin" "$emulator" "$avdmanager" "$JAVA_HOME/bin/java" "$(command -v timeout)"; do
    need "$tool"
done
image='system-images;android-37.0;google_apis;arm64-v8a'
[[ -f "$ANDROID_HOME/system-images/android-37.0/google_apis/arm64-v8a/system.img" ]]
"$build_tools/aapt" dump badging "$apk" | grep -F "package: name='$app_id'"
"$build_tools/aapt" dump badging "$test_apk" | grep -F "package: name='$app_id.test'"

run=$(mktemp -d "$out/accept.XXXXXXXX")
echo "Evidence: $run"
avd="NanosyncPreview_${run##*.}"
if [[ $discovery == yes ]]; then avd="NanosyncDiscovery_${run##*.}"; fi
if [[ $enrollment == yes ]]; then avd="NanosyncEnrollment_${run##*.}"; fi
serial="emulator-$port"
export HOME="$run/home" ANDROID_AVD_HOME="$run/home/avd" ANDROID_USER_HOME="$run/home/.android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME" ANDROID_PREFS_ROOT="$HOME" ANDROID_SDK_HOME="$HOME"
export ANDROID_ADB_SERVER_PORT="$server_port" ADB_USB=0 ADB_MDNS=0 ADB_MDNS_AUTO_CONNECT=0
# The emulator registers directly on our adb port; do not scan for other AVDs.
export ADB_LOCAL_TRANSPORT_MAX_PORT=5553
unset ADB_SERVER_SOCKET ADB_VENDOR_KEYS ANDROID_SERIAL
mkdir -p "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME"
export PATH="$ANDROID_HOME/platform-tools:$PATH"

on_avd() { timeout 30 "$adb_bin" -P "$server_port" -s "$serial" "$@"; }

owns_avd() {
    local name
    [[ ${owned:-} == yes ]] && kill -0 "$emu_pid" &&
        lsof -a -p "$adb_pid" -iTCP:"$server_port" -sTCP:LISTEN >/dev/null || return 1
    name=$(on_avd emu avd name | tr -d '\r') && [[ $name == "$avd"$'\nOK' ]]
}

live_reverse_target() {
    on_avd reverse --list | tr -d '\r' | awk -v endpoint="tcp:$live_port" '$2 == endpoint {print $3}'
}

remove_live_reverse() {
    local target
    owns_avd || return 1
    on_avd reverse --remove "tcp:$live_port" || echo 'adb reverse removal failed; checking absence' >&2
    target=$(live_reverse_target) && [[ -z $target ]] || return 1
    reverse_pending=no
    echo 'CLEANUP: live adb reverse verified absent'
}

cleanup() {
    local status=$?
    trap - EXIT
    set +e
    {
        if [[ ${reverse_pending:-} == yes ]] && ! remove_live_reverse; then
            echo 'FAIL: could not confirm live adb reverse removal' >&2
            status=1
        fi
        if [[ ${owned:-} == yes ]] && { [[ -z $live_port ]] || owns_avd; }; then
            for app in "$app_id.test" "$app_id"; do
                if on_avd shell pm path "$app" | grep -q '^package:'; then
                    printf 'Uninstall %s: ' "$app"
                    on_avd uninstall "$app" || status=1
                fi
            done
        fi
        if [[ -n ${emu_pid:-} ]]; then
            if kill -0 "$emu_pid" 2>/dev/null; then
                kill "$emu_pid" || status=1
            fi
            wait "$emu_pid"
            echo "Owned emulator PID $emu_pid reaped"
        fi
        if [[ -n ${adb_pid:-} ]]; then
            if kill -0 "$adb_pid" 2>/dev/null; then
                kill "$adb_pid" || status=1
            fi
            wait "$adb_pid"
            echo "Isolated adb PID $adb_pid reaped"
        fi
        if rm -rf -- "$HOME" && [[ ! -e "$HOME" ]]; then
            printf 'Deleted isolated AVD and adb home: %s\n' "$HOME"
        else
            status=1
        fi
        for bind_port in "$port" "$((port + 1))" "$server_port"; do
            if lsof -nP -iTCP:"$bind_port" -sTCP:LISTEN; then status=1; fi
        done
        printf 'Exit: %s\n' "$status"
    } > "$run/cleanup.log" 2>&1
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

printf 'AVD: %s\nSerial: %s\nADB server port: %s\nImage: %s\n' "$avd" "$serial" "$server_port" "$image" > "$run/target.log"
"$emulator" -version > "$run/emulator-version.log" 2>&1
printf 'no\n' | "$avdmanager" create avd -n "$avd" -k "$image" > "$run/avd.log" 2>&1
"$adb_bin" -P "$server_port" nodaemon server > "$run/adb-server.log" 2>&1 &
adb_pid=$!
# Avoid client commands until our server owns the port (adb otherwise auto-starts a daemon).
timeout 15 bash -c 'until lsof -a -p "$1" -iTCP:"$2" -sTCP:LISTEN >/dev/null; do
    kill -0 "$1" || exit 1; sleep 0.2; done' _ "$adb_pid" "$server_port"
"$emulator" -avd "$avd" -port "$port" -no-window -no-audio -no-snapshot -no-metrics -gpu swiftshader \
    > "$run/emulator.log" 2>&1 &
emu_pid=$!

timeout 180 "$adb_bin" -P "$server_port" -s "$serial" wait-for-device
console_name=$(on_avd emu avd name | tr -d '\r')
printf 'Console: %s\n' "$console_name" >> "$run/target.log"
[[ $console_name == "$avd"$'\nOK' ]]
owned=yes
# Wait for the guest's boot event; the outer timeout is only for stuck infrastructure.
timeout 180 "$adb_bin" -P "$server_port" -s "$serial" shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
on_avd shell getprop ro.product.cpu.abi | tee "$run/device-abi.log" | grep -Fx arm64-v8a
on_avd shell getprop ro.build.version.sdk >> "$run/device-abi.log"
if [[ $discovery == yes ]]; then
    on_avd shell svc wifi disable
    on_avd shell svc data disable
    on_avd install -t "$apk" | tee "$run/install.log"
    on_avd install -t "$test_apk" | tee -a "$run/install.log"
    instrument=(shell am instrument -w -r)
    if [[ $enrollment == yes ]]; then
        runner="$app_id.test/dev.blood.mobile.enrollment.EnrollmentCheck"
        on_avd "${instrument[@]}" -e phase start "$runner" | tee "$run/enrollment-start.log"
        grep -Fx 'PASS: enrollment start (reply lost)' "$run/enrollment-start.log"
        grep -Fx 'INSTRUMENTATION_CODE: -1' "$run/enrollment-start.log"
        on_avd shell am force-stop "$app_id"
        processes=$(on_avd shell ps -A -o NAME | tr -d '\r')
        if grep -Fxq "$app_id" <<< "$processes"; then exit 1; fi
        echo 'PASS: enrollment target process absent after force-stop' | tee "$run/process.log"
        on_avd "${instrument[@]}" -e phase resume "$runner" | tee "$run/enrollment-resume.log"
        grep -Fx 'PASS: enrollment resume (fresh process)' "$run/enrollment-resume.log"
        grep -Fx 'INSTRUMENTATION_CODE: -1' "$run/enrollment-resume.log"
        exit
    fi
    if [[ -n $live_port ]]; then
        owns_avd
        target=$(live_reverse_target)
        [[ -z $target ]] # Never take over an existing mapping.
        reverse_pending=yes
        on_avd reverse --no-rebind "tcp:$live_port" "tcp:$live_port"
        target=$(live_reverse_target)
        [[ $target == "tcp:$live_port" ]]
        printf 'READY: live adb reverse tcp:%s to Mac loopback\n' "$live_port"
        instrument+=(-e liveLoopbackPort "$live_port")
    fi
    on_avd "${instrument[@]}" "$app_id.test/dev.blood.mobile.DiscoveryCheck" | tee "$run/check.log"
    if [[ -n $live_port ]]; then
        remove_live_reverse
        grep -Fx 'PASS: live Blood maximumObjectCiphertextBytes=8388608' "$run/check.log"
    fi
    on_avd logcat -d -s NanosyncDiscovery AndroidRuntime > "$run/native.log"
    grep -Fx 'Nanosync Android capability discovery passed' "$run/check.log"
    grep -Fx 'INSTRUMENTATION_CODE: -1' "$run/check.log"
    exit
fi
on_avd shell input keyevent KEYCODE_WAKEUP
on_avd shell wm dismiss-keyguard
on_avd install "$apk" | tee "$run/install.log"
on_avd install -t "$test_apk" | tee -a "$run/install.log"
on_avd shell am instrument -w -r "$app_id.test/dev.blood.mobile.PreviewCheck" | tee "$run/check.log"
grep -F 'Nanosync JNI preview checks passed' "$run/check.log"
grep -Fx 'INSTRUMENTATION_CODE: -1' "$run/check.log"
on_avd shell am start -W -n "$app_id/dev.blood.mobile.PreviewActivity" | tee "$run/launch.log"
grep -Fx 'Status: ok' "$run/launch.log"
on_avd shell uiautomator dump /data/local/tmp/nanosync-preview.xml > "$run/ui-dump.log"
on_avd exec-out cat /data/local/tmp/nanosync-preview.xml > "$run/overview.xml"
for label in 'Nanosync mobile platform preview' 'Android platform gaps' 'iOS platform gaps'; do
    grep -qF "text=\"$label\"" "$run/overview.xml"
done
on_avd exec-out screencap -p > "$run/overview.png"
[[ $(file -b "$run/overview.png") == 'PNG image data,'* ]]
on_avd logcat -d -s NanosyncPreviewJNI NanosyncPreview AndroidRuntime > "$run/native.log"
grep -F 'Blood dispatch returned a packet' "$run/native.log"
grep -F 'Nanosync read-only frame accepted' "$run/native.log"
if grep -E 'Blood dispatch trapped|Nanosync preview rejected|could not load JNI|FATAL EXCEPTION' "$run/native.log"; then
    exit 1
fi
