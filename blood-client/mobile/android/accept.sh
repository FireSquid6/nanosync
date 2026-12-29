#!/bin/bash
set -euo pipefail
discovery=no
enrollment=no
recovery=no
transport=no
sync_crypto=no
live_port=
vault_id=
vault_uuid='[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
if [[ ${1:-} == --vault || ${1:-} == --enrollment ]]; then
    if [[ $1 == --vault ]]; then vault_id=required; fi
    enrollment=yes
    discovery=yes
    shift
elif [[ ${1:-} == --discovery || ${1:-} == --recovery || ${1:-} == --transport || ${1:-} == --sync-crypto ]]; then
    discovery=yes
    if [[ $1 == --recovery ]]; then recovery=yes; fi
    if [[ $1 == --transport ]]; then transport=yes; fi
    if [[ $1 == --sync-crypto ]]; then sync_crypto=yes; fi
    shift
fi
if [[ $transport == yes && ${1:-} == --live-loopback-port ]]; then
    echo 'Transport acceptance is guest-only' >&2
    exit 1
fi
if [[ $recovery == yes && ${1:-} == --live-loopback-port ]]; then
    echo 'Recovery acceptance is offline only' >&2
    exit 1
fi
if [[ $sync_crypto == yes && ${1:-} == --live-loopback-port ]]; then
    echo 'Sync crypto acceptance is offline only' >&2
    exit 1
fi
if [[ $discovery == yes && ${1:-} == --live-loopback-port ]]; then
    live_port=${2:-}
    if [[ ! $live_port =~ ^[1-9][0-9]{0,4}$ || $live_port -gt 65535 ]]; then
        echo 'Live loopback port must be in 1..65535' >&2
        exit 1
    fi
    shift 2
fi
if [[ -n $vault_id ]]; then
    vault_id=${2:-}
    if [[ -z $live_port || ${1:-} != --vault-id || ! $vault_id =~ ^$vault_uuid$ ]]; then
        echo 'Use --vault --live-loopback-port PORT --vault-id canonical-uuid APK [CONSOLE_PORT ADB_PORT]' >&2
        exit 1
    fi
    shift 2
fi
live_enrollment=no
if [[ $enrollment == yes && -n $live_port ]]; then
    live_enrollment=yes
    [[ -p /dev/fd/0 ]] || { echo 'Live enrollment requires a non-tty stdin pipe' >&2; exit 1; }
    exec 3<&0 </dev/null
    unset ADB_TRACE
fi
apk=${1:?Pass the build.sh APK path}
source "$(dirname -- "$0")/tools.sh"
if [[ $discovery == yes ]]; then
    app_id=org.nanosync.blood.discovery.android
    if [[ $recovery == yes ]]; then app_id=org.nanosync.blood.recovery.android; fi
    if [[ -n $vault_id ]]; then app_id=org.nanosync.blood.vault.android; fi
    test_apk="$(dirname -- "$apk")/../androidTest/debug/NanosyncDiscovery-debug-androidTest.apk"
    if [[ $transport == yes ]]; then
        app_id=org.nanosync.blood.transport.android
        test_apk="$(dirname -- "$apk")/../androidTest/debug/NanosyncTransport-debug-androidTest.apk"
    fi
    if [[ $sync_crypto == yes ]]; then
        app_id=org.nanosync.blood.synccrypto.android
        test_apk="$(dirname -- "$apk")/../androidTest/debug/NanosyncSyncCrypto-debug-androidTest.apk"
        out=$(cd -- "${NANOSYNC_SYNC_CRYPTO_OUT:?provide an existing private scratch directory}" && pwd)
        need /usr/bin/sandbox-exec
    fi
else
    need "$(command -v python3)"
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
if [[ -n $live_port ]]; then
    if [[ $live_enrollment == yes ]]; then
        need "$(command -v python3)"
        if ! lsof -nP -a -iTCP:"$live_port" -sTCP:LISTEN -Fn | grep -Fx "n127.0.0.1:$live_port" >/dev/null; then
            echo 'Expected an existing exact IPv4 loopback fixture listener' >&2
            exit 1
        fi
    elif ! lsof -nP -iTCP@127.0.0.1:"$live_port" -sTCP:LISTEN >/dev/null; then
        echo 'Live loopback forward is not listening' >&2
        exit 1
    fi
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
if [[ $recovery == yes ]]; then avd="NanosyncRecovery_${run##*.}"; fi
if [[ $transport == yes ]]; then avd="NanosyncTransport_${run##*.}"; fi
if [[ $sync_crypto == yes ]]; then avd="NanosyncSyncCrypto_${run##*.}"; fi
if [[ -n $vault_id ]]; then avd="NanosyncVault_${run##*.}"; fi
serial="emulator-$port"
export HOME="$run/home" ANDROID_AVD_HOME="$run/home/avd" ANDROID_USER_HOME="$run/home/.android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME" ANDROID_PREFS_ROOT="$HOME" ANDROID_SDK_HOME="$HOME"
export ANDROID_ADB_SERVER_PORT="$server_port" ADB_USB=0 ADB_MDNS=0 ADB_MDNS_AUTO_CONNECT=0
# The emulator registers directly on our adb port; do not scan for other AVDs.
export ADB_LOCAL_TRANSPORT_MAX_PORT=5553
unset ADB_SERVER_SOCKET ADB_VENDOR_KEYS ANDROID_SERIAL
mkdir -p "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME"
if [[ $sync_crypto == yes ]]; then
    export TMPDIR="$HOME/tmp"
    mkdir -p "$TMPDIR"
    unset ADB_TRACE
fi
export PATH="$ANDROID_HOME/platform-tools:$PATH"

on_avd() { timeout "${adb_timeout:-30}" "$adb_bin" -P "$server_port" -s "$serial" "$@" 3<&-; }

owns_avd() {
    local name
    [[ ${owned:-} == yes ]] && kill -0 "$emu_pid" &&
        lsof -a -p "$adb_pid" -iTCP:"$server_port" -sTCP:LISTEN >/dev/null || return 1
    name=$(on_avd emu avd name | tr -d '\r') && [[ $name == "$avd"$'\nOK' ]]
}

live_reverse_target() {
    on_avd reverse --list | tr -d '\r' | awk -v endpoint="tcp:$live_port" '$2 == endpoint {print $3}'
}

add_live_reverse() {
    local target
    owns_avd
    target=$(live_reverse_target)
    [[ -z $target ]] # Never take over an existing mapping.
    reverse_pending=yes
    on_avd reverse --no-rebind "tcp:$live_port" "tcp:$live_port"
    target=$(live_reverse_target)
    [[ $target == "tcp:$live_port" ]]
}

remove_live_reverse() {
    local target
    owns_avd || return 1
    on_avd reverse --remove "tcp:$live_port" || echo 'adb reverse removal failed; checking absence' >&2
    target=$(live_reverse_target) && [[ -z $target ]] || return 1
    reverse_pending=no
    echo 'CLEANUP: live adb reverse verified absent'
}

input_absent() {
    local path=".enrollment-check-$1"
    on_avd shell -T "run-as $app_id sh -c 'test ! -e $path && test ! -L $path'"
}

read_live_line() {
    python3 - "$@" <<'PY'
import os
import re
import select
import sys
import time

recovery = sys.argv[1:] == ["recovery"]
approval = sys.argv[1].encode("ascii") if len(sys.argv) == 2 and not recovery else None
limit = len(approval) if approval is not None else 70 if recovery else 1024
label = "recovery key" if recovery else "exact owner approval confirmation" if approval else "disposable password"
deadline = time.monotonic() + (300 if approval is not None else 60)
line = bytearray()
try:
    while len(line) <= limit:
        remaining = deadline - time.monotonic()
        if remaining <= 0 or not select.select([3], [], [], remaining)[0]:
            raise SystemExit(f"Timed out waiting for {label}")
        byte = os.read(3, 1)
        if not byte:
            raise SystemExit(f"Unterminated {label}")
        if byte == b"\n":
            break
        line.extend(byte)
    else:
        raise SystemExit(f"Oversized {label}")
    if approval is not None:
        if line != approval:
            raise SystemExit("Owner approval confirmation must name the exact pending UUID")
    else:
        if recovery:
            if not re.fullmatch(rb"(?:[a-z2-7]{5}-){11}[a-z2-7]{4}", line):
                raise SystemExit("Invalid recovery key display")
        else:
            if not line or b"\0" in line or b"\r" in line:
                raise SystemExit("Invalid password input")
            try:
                line.decode("utf-8")
            except UnicodeDecodeError:
                raise SystemExit("Invalid password encoding") from None
        sys.stdout.buffer.write(line)
        sys.stdout.buffer.flush()
finally:
    line[:] = bytes(len(line))
PY
}

live_phase() {
    local phase=$1 status=$2 result marker pid
    local id_pattern='[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
    local args=(-e phase "$phase" -e liveLoopbackPort "$live_port")
    if [[ -n $vault_id ]]; then args+=(-e vaultId "$vault_id"); fi
    if [[ $status == UNLOCKED || $status == RECOVERED ]]; then id_pattern=$vault_uuid; fi
    owns_avd
    if ! result=$(on_avd shell -T am instrument -w -r "${args[@]}" "$runner" 2>/dev/null) ||
        ! grep -Fxq 'INSTRUMENTATION_CODE: -1' <<< "$result" || grep -q '^FAIL:' <<< "$result"; then
        echo "FAIL: $phase instrumentation did not succeed" >&2
        return 1
    fi
    marker=$(grep -Ex "$status $id_pattern" <<< "$result")
    pid=$(grep -Ex 'PID [1-9][0-9]*' <<< "$result")
    [[ $marker =~ ^$status\ $id_pattern$ && $pid =~ ^PID\ [1-9][0-9]*$ ]]
    live_id=${marker#* }
    live_pid=${pid#* }
    printf '%s\n%s\n' "$marker" "$pid" > "$run/enrollment-$phase.log"
}

stop_live_target() {
    local pid=$1 processes
    owns_avd
    on_avd shell -T am force-stop "$app_id"
    processes=$(on_avd shell -T ps -A -o PID,NAME)
    if awk -v pid="$pid" -v app="$app_id" '$1==pid || $2==app || index($2, app ":")==1 { found=1 } END { exit !found }' <<< "$processes"; then
        echo 'FAIL: enrollment target did not stop' >&2
        return 1
    fi
}

live_vault_check() {
    local classpath=$1 approved_pid=$live_pid unlock_pid
    input_absent recovery
    echo 'READY: send recovery key'
    recovery_pending=yes
    if ! read_live_line recovery | adb_timeout=90 on_avd shell -T \
        "run-as $app_id env CLASSPATH=$classpath app_process /system/bin dev.blood.mobile.enrollment.LivePasswordInput recovery" \
        >/dev/null 2>&1; then
        echo 'FAIL: recovery key handoff failed' >&2
        return 1
    fi
    live_phase live-unlock UNLOCKED
    [[ $live_id == "$vault_id" ]]
    input_absent recovery
    recovery_pending=no
    unlock_pid=$live_pid
    remove_live_reverse
    stop_live_target "$unlock_pid"
    live_phase live-offline RECOVERED
    [[ $live_id == "$vault_id" && $live_pid != "$unlock_pid" && $live_pid != "$approved_pid" ]]
    echo "RECOVERED $live_id"
}

live_enrollment_check() {
    local test_path app_path pending start_pid
    owns_avd
    on_avd shell -T pm list instrumentation "$app_id" |
        grep -Fx "instrumentation:$runner (target=$app_id)" >/dev/null
    test_path=$(on_avd shell -T pm path "$app_id.test")
    app_path=$(on_avd shell -T pm path "$app_id")
    # Only a single installed base APK path per package can enter the fixed remote command.
    local base_apk='^package:/data/app/[a-zA-Z0-9._/+=~-]+/base\.apk$'
    [[ $test_path =~ $base_apk && $app_path =~ $base_apk ]]
    input_absent password
    add_live_reverse >/dev/null
    echo 'READY: send disposable password'
    password_pending=yes
    local classpath="${test_path#package:}:${app_path#package:}"
    if ! read_live_line | adb_timeout=90 on_avd shell -T \
        "run-as $app_id env CLASSPATH=$classpath app_process /system/bin dev.blood.mobile.enrollment.LivePasswordInput" \
        >/dev/null 2>&1; then
        echo 'FAIL: disposable password handoff failed' >&2
        return 1
    fi
    live_phase live-start PENDING
    input_absent password
    password_pending=no
    pending=$live_id
    start_pid=$live_pid
    stop_live_target "$start_pid"
    echo 'PASS: enrollment target process absent after force-stop' > "$run/process.log"
    echo "PENDING $pending"
    read_live_line "APPROVED $pending"
    live_phase live-resume APPROVED
    [[ $live_id == "$pending" && $live_pid != "$start_pid" ]] || {
        echo 'FAIL: fresh process did not approve the exact pending UUID' >&2
        return 1
    }
    echo "APPROVED $live_id"
    if [[ -n $vault_id ]]; then live_vault_check "$classpath"; fi
}

cleanup() {
    local status=$? secret
    trap - EXIT
    set +e
    {
        for secret in password recovery; do
            if [[ $secret == password && ${password_pending:-} != yes ||
                  $secret == recovery && ${recovery_pending:-} != yes ]]; then continue; fi
            if owns_avd && on_avd shell -T run-as "$app_id" rm -f ".enrollment-check-$secret" && input_absent "$secret"; then
                echo "CLEANUP: one-shot $secret input verified absent"
            else
                echo "FAIL: could not confirm $secret input removal" >&2
                status=1
            fi
        done
        if [[ ${reverse_pending:-} == yes ]] && ! remove_live_reverse; then
            echo 'FAIL: could not confirm live adb reverse removal' >&2
            status=1
        fi
        if [[ ${owned:-} == yes ]] && { [[ -z $live_port && $recovery == no && $transport == no && $sync_crypto == no ]] || owns_avd; }; then
            for app in "$app_id.test" "$app_id"; do
                if on_avd shell pm path "$app" | grep -q '^package:'; then
                    printf 'Uninstall %s: ' "$app"
                    on_avd uninstall "$app" || status=1
                fi
            done
        elif [[ ${owned:-} == yes && $sync_crypto == yes ]]; then
            echo 'FAIL: could not confirm AVD ownership for uninstall' >&2
            status=1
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
    if [[ $live_enrollment == yes ]]; then
        local check_kind=enrollment
        if [[ -n $vault_id ]]; then check_kind=vault; fi
        if [[ $status == 0 && ${live_done:-} == yes ]]; then
            echo "PASS: live Android $check_kind (fresh process; cleanup verified)"
        else
            printf 'FAIL: live Android %s; inspect %s/cleanup.log\n' "$check_kind" "$run" >&2
            status=1
        fi
    fi
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
if [[ $live_enrollment == yes || $sync_crypto == yes ]]; then trap 'exit 129' HUP; fi

printf 'AVD: %s\nSerial: %s\nADB server port: %s\nImage: %s\n' "$avd" "$serial" "$server_port" "$image" > "$run/target.log"
"$emulator" -version > "$run/emulator-version.log" 2>&1
printf 'no\n' | "$avdmanager" create avd -n "$avd" -k "$image" > "$run/avd.log" 2>&1
"$adb_bin" -P "$server_port" nodaemon server 3<&- > "$run/adb-server.log" 2>&1 &
adb_pid=$!
# Avoid client commands until our server owns the port (adb otherwise auto-starts a daemon).
timeout 15 bash -c 'until lsof -a -p "$1" -iTCP:"$2" -sTCP:LISTEN >/dev/null; do
    kill -0 "$1" || exit 1; sleep 0.2; done' _ "$adb_pid" "$server_port"
emulator_cmd=("$emulator")
if [[ $sync_crypto == yes ]]; then
    # Block non-loopback egress from the emulator, including during guest boot.
    emulator_cmd=(/usr/bin/sandbox-exec -p '(version 1) (allow default) (deny network-outbound) (allow network-outbound (remote ip "localhost:*"))'
        "$emulator" -crash-report-mode disabled)
fi
"${emulator_cmd[@]}" -avd "$avd" -port "$port" -no-window -no-audio -no-snapshot -no-metrics -gpu swiftshader \
    3<&- > "$run/emulator.log" 2>&1 &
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
    if [[ $recovery == yes || $transport == yes || $sync_crypto == yes ]]; then owns_avd; fi
    if [[ $sync_crypto == yes ]]; then grep -Fxq 37 "$run/device-abi.log"; fi
    on_avd shell svc wifi disable
    on_avd shell svc data disable
    on_avd install -t "$apk" | tee "$run/install.log"
    on_avd install -t "$test_apk" | tee -a "$run/install.log"
    instrument=(shell am instrument -w -r)
    if [[ $sync_crypto == yes ]]; then
        adb_timeout=90 on_avd "${instrument[@]}" "$app_id.test/dev.blood.mobile.synccrypto.CryptoCheck" | tee "$run/check.log"
        grep -Fx 'PASS: Android shared sync crypto' "$run/check.log"
        grep -Fx 'INSTRUMENTATION_CODE: -1' "$run/check.log"
        exit
    fi
    if [[ $transport == yes ]]; then
        adb_timeout=100 on_avd "${instrument[@]}" "$app_id.test/dev.blood.mobile.transport.TransportCheck" | tee "$run/check.log"
        grep -Fx 'PASS: Android shared transport' "$run/check.log"
        grep -Fx 'INSTRUMENTATION_CODE: -1' "$run/check.log"
        exit
    fi
    if [[ $recovery == yes ]]; then
        on_avd "${instrument[@]}" "$app_id.test/dev.blood.mobile.RecoveryCheck" | tee "$run/check.log"
        grep -Fx 'PASS: Android Blood + JCA legacy recovery and rejection isolation' "$run/check.log"
        grep -Fx 'INSTRUMENTATION_CODE: -1' "$run/check.log"
        exit
    fi
    if [[ $enrollment == yes ]]; then
        runner="$app_id.test/dev.blood.mobile.enrollment.EnrollmentCheck"
        if [[ -n $vault_id ]]; then runner="$app_id.test/dev.blood.mobile.enrollment.VaultCheck"; fi
        if [[ $live_enrollment == yes ]]; then
            live_enrollment_check
            live_done=yes
            exit
        fi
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
        add_live_reverse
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
for label in 'Nanosync mobile platform preview' 'Android platform gaps' 'iOS platform gaps' 'Sync status preview'; do
    grep -qF "text=\"$label\"" "$run/overview.xml"
done
on_avd exec-out screencap -p > "$run/overview.png"
[[ $(file -b "$run/overview.png") == 'PNG image data,'* ]]
read -r status_x status_y < <(python3 - "$run/overview.xml" "$app_id" <<'PY'
import re
import sys
from xml.etree import ElementTree

path, package = sys.argv[1:]
button, = (node for node in ElementTree.parse(path).iter("node")
           if node.get("package") == package and node.get("text") == "Sync status preview")
match = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", button.attrib["bounds"])
left, top, right, bottom = map(int, match.groups())
assert left < right and top < bottom
print((left + right) // 2, (top + bottom) // 2)
PY
)
on_avd shell input tap "$status_x" "$status_y"
on_avd shell uiautomator dump /data/local/tmp/nanosync-preview.xml >> "$run/ui-dump.log"
on_avd exec-out cat /data/local/tmp/nanosync-preview.xml > "$run/status.xml"
for label in 'Sample data only' 'Up to date' 'Syncing: 2 of 5 files' 'Needs attention'; do
    grep -qF "$label" "$run/status.xml"
done
on_avd exec-out screencap -p > "$run/status.png"
[[ $(file -b "$run/status.png") == 'PNG image data,'* ]]
on_avd logcat -d -s NanosyncPreviewJNI NanosyncPreview AndroidRuntime > "$run/native.log"
grep -F 'Blood dispatch returned a packet' "$run/native.log"
grep -F 'Nanosync read-only frame accepted' "$run/native.log"
if grep -E 'Blood dispatch trapped|Nanosync preview rejected|could not load JNI|FATAL EXCEPTION' "$run/native.log"; then
    exit 1
fi
