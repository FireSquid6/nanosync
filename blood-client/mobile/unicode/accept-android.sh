#!/bin/bash
set -euo pipefail
umask 077

unicode_payload() {
    local phase=$1 exe_dir=$2
    if [[ $phase == preflight ]]; then
        [[ -x "$exe_dir/unicode-check" && -f "$exe_dir/libnanosync_unicode_proof.so" ]]
        return
    fi
    local run=$3 guest=/data/local/tmp/nanosync-unicode-proof
    on_avd shell -T mkdir -m 700 "$guest"
    on_avd push "$exe_dir/unicode-check" "$exe_dir/libnanosync_unicode_proof.so" "$guest/"
    on_avd shell -T chmod 700 "$guest/unicode-check"
    if ! on_avd shell -T "$guest/unicode-check" > "$run/probe.stdout" 2> "$run/probe.stderr"; then
        tail -30 "$run/probe.stdout" "$run/probe.stderr" >&2
        exit 1
    fi
    cmp -s "$run/probe.stdout" <(printf 'Shared Unicode proof passed (libunistring 1.4.2, Unicode 17.0)\n')
    test ! -s "$run/probe.stderr"
    on_avd shell -T "rm -rf '$guest' && test ! -e '$guest'"
    printf 'Shared Unicode proof passed (libunistring 1.4.2, Unicode 17.0)\n'
}

# Other proofs may source this runner in a subshell with a payload function.
payload=unicode_payload
if [[ ${BASH_SOURCE[0]} != "$0" ]]; then
    payload=${4:?provide an Android payload function}
    declare -F "$payload" >/dev/null
fi
exe_dir=$(cd -- "${1:?provide the Android proof executable directory}" && pwd)
port=${2:-5570}
server_port=${3:-15073}
[[ $port =~ ^55[0-9][02468]$ && $port -ge 5554 && $port -le 5584 &&
    $server_port =~ ^[1-9][0-9]{4}$ && $server_port -ge 10000 && $server_port -le 65535 ]] || {
    echo 'Use an even console port in 5554..5584 and an adb server port in 10000..65535' >&2
    exit 2
}
ports=("$port" "$((port + 1))" "$server_port")
for bind_port in "${ports[@]}"; do
    if lsof -nP -iTCP:"$bind_port" -sTCP:LISTEN; then
        echo "Port already in use: $bind_port" >&2
        exit 1
    fi
done

sdk=${ANDROID_HOME:?set ANDROID_HOME to the installed SDK}
export ANDROID_SDK_ROOT="$sdk" PATH="${JAVA_HOME:?set JAVA_HOME to the installed JDK}/bin:$PATH"
adb_bin="$sdk/platform-tools/adb"
emulator="$sdk/emulator/emulator"
avdmanager="$sdk/cmdline-tools/23.0/bin/avdmanager"
image='system-images;android-37.0;google_apis;arm64-v8a'
for tool in "$adb_bin" "$emulator" "$avdmanager" "$JAVA_HOME/bin/java" /usr/bin/sandbox-exec; do
    [[ -x $tool ]] || { echo "Required installed tool missing: $tool" >&2; exit 1; }
done
[[ -f "$sdk/system-images/android-37.0/google_apis/arm64-v8a/system.img" ]]
"$payload" preflight "$exe_dir"

run=$(mktemp -d "${TMPDIR:-/tmp}/nanosync-unicode-avd.XXXXXXXX")
avd="NanosyncUnicode_${run##*.}"
serial="emulator-$port"
adb_pid='' emu_pid=''
cleanup() {
    local status=$? pid bind_port cleanup_failed=0
    trap - EXIT
    for pid in "$emu_pid" "$adb_pid"; do
        [[ -n $pid ]] || continue
        if kill -0 "$pid" 2>/dev/null; then kill "$pid" || cleanup_failed=1; fi
        wait "$pid" 2>/dev/null || :
        if kill -0 "$pid" 2>/dev/null; then cleanup_failed=1; fi
    done
    rm -rf -- "$run" && [[ ! -e $run ]] || cleanup_failed=1
    for bind_port in "${ports[@]}"; do
        if lsof -nP -iTCP:"$bind_port" -sTCP:LISTEN; then cleanup_failed=1; fi
    done
    if ((cleanup_failed)); then
        printf 'CLEANUP %s failed: %s\n' "$avd" "$run" >&2
        status=1
    else
        printf 'CLEANUP %s: private scratch and control sockets removed (status %s)\n' "$avd" "$status"
    fi
    exit "$status"
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

export HOME="$run/home" TMPDIR="$run/tmp"
export ANDROID_AVD_HOME="$HOME/avd" ANDROID_USER_HOME="$HOME/.android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME" ANDROID_PREFS_ROOT="$HOME" ANDROID_SDK_HOME="$HOME"
export ANDROID_ADB_SERVER_PORT="$server_port" ADB_USB=0 ADB_MDNS=0 ADB_MDNS_AUTO_CONNECT=0
export ADB_LOCAL_TRANSPORT_MAX_PORT=5553
unset ADB_SERVER_SOCKET ADB_VENDOR_KEYS ANDROID_SERIAL ADB_TRACE
mkdir -p "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME" "$TMPDIR"

# Allow only loopback TCP control sockets; block guest egress even during boot.
local_only=(/usr/bin/sandbox-exec -p '(version 1) (allow default)
    (deny network-outbound) (allow network-outbound (remote ip "localhost:*"))
    (deny network-bind (local ip "*:*")) (allow network-bind (local ip "localhost:*"))')
# A sourced payload may reserve fd 3 for private input; Android tools never need it.
printf 'no\n' | "${local_only[@]}" "$avdmanager" create avd -n "$avd" -k "$image" 3<&-
"${local_only[@]}" "$adb_bin" -P "$server_port" nodaemon server 3<&- > "$run/adb.log" 2>&1 &
adb_pid=$!
# A client can otherwise auto-start an adb daemon before the private one is ready.
server_ready() { lsof -nP -a -p "$adb_pid" -iTCP:"$server_port" -sTCP:LISTEN >/dev/null; }
# shellcheck disable=SC2016
if ! timeout 15 bash -c 'until lsof -a -p "$1" -iTCP:"$2" -sTCP:LISTEN >/dev/null; do
    kill -0 "$1" || exit 1; sleep 0.2; done' _ "$adb_pid" "$server_port"; then
    tail -30 "$run/adb.log" >&2
    exit 1
fi
on_avd() {
    server_ready && timeout "${adb_timeout:-30}" "${local_only[@]}" "$adb_bin" -P "$server_port" -s "$serial" "$@" 3<&-
}

"${local_only[@]}" "$emulator" -avd "$avd" -port "$port" -no-window -no-audio \
    -no-snapshot -no-metrics -crash-report-mode disabled -gpu swiftshader 3<&- > "$run/emulator.log" 2>&1 &
emu_pid=$!
if ! adb_timeout=180 on_avd wait-for-device; then
    tail -50 "$run/emulator.log" >&2
    exit 1
fi
[[ $(on_avd emu avd name | tr -d '\r') == "$avd"$'\nOK' ]]
server_ready
lsof -nP -a -p "$adb_pid,$emu_pid" -iTCP -sTCP:LISTEN -Fn |
    awk '/^n/ { print; if ($0 !~ /^n(127\.0\.0\.1|\[::1\]):/) bad = 1 } END { exit bad }'
# shellcheck disable=SC2016
adb_timeout=180 on_avd shell -T 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
abi=$(on_avd shell -T getprop ro.product.cpu.abi)
api=$(on_avd shell -T getprop ro.build.version.sdk)
[[ $abi == arm64-v8a && $api == 37 ]]
printf 'AVD %s: %s SDK %s\n' "$avd" "$abi" "$api"
on_avd shell -T svc wifi disable
on_avd shell -T svc data disable

"$payload" run "$exe_dir" "$run"
