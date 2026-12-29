#!/bin/bash
set +x
set -euo pipefail
umask 077
[[ -p /dev/fd/0 ]]
# Reserve the bootstrap pipe before inspecting the tools; they never need this input.
exec 3<&0 </dev/null
src=$(cd -- "$(dirname -- "$0")" && pwd -P)
folder="$src/../folder"
# shellcheck source=../folder/tools.sh
source "$folder/tools.sh" 3<&-
need "$(command -v timeout)"
need "$(command -v python3)"
apks=${1:?directory of built app.apk and test.apk}
live_port=${2:?exact loopback SSH listener port}
console=${3:?unused even emulator console port}
adb_port=${4:?unused isolated adb server port}
snapshots=${5:-}
vault=${6:-}
hydration=${7:-}
post_accept=''
hydration_hold=''
case ${8:-} in
    '') ;;
    --post-accept) [[ -n $snapshots && -z $vault && -z $hydration ]]; post_accept=$8 ;;
    --before-rename|--after-rename) [[ $hydration == --hydrate && -n $vault ]]; hydration_hold=$8 ;;
    *) exit 2 ;;
esac
[[ -z $hydration || ( -n $vault && ( $hydration == --hydrate || $hydration == --bridge-sync ||
    $hydration == --bridge-status ) ) ]]
bridge=no
if [[ $hydration == --bridge-sync || $hydration == --bridge-status ]]; then bridge=yes; fi
if [[ $hydration == --bridge-status ]]; then
    # shellcheck source=../bridge-sync/status.sh
    source "$src/../bridge-sync/status.sh"
fi
[[ -z $snapshots || -d $snapshots ]]
[[ $live_port =~ ^[1-9][0-9]{0,4}$ && $live_port -le 65535 ]]
lsof -nP -a -iTCP:"$live_port" -sTCP:LISTEN -Fn 3<&- | grep -Fx "n127.0.0.1:$live_port" >/dev/null
app=org.nanosync.blood.livesync.android
runner="$app.test/dev.blood.mobile.livesync.LiveCheck"
endpoint="tcp:$live_port"
input=.live-sync-bootstrap
if [[ -n $vault ]]; then
    [[ -n $snapshots && $vault =~ ^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$ ]]
    app=org.nanosync.blood.onboardingsync.android
    if [[ $bridge == yes ]]; then app=org.nanosync.blood.bridgesync.android; fi
    runner="$app.test/dev.blood.mobile.onboardingsync.OnboardingCheck"
    input=.onboarding-input
    # shellcheck source=../onboarding-sync/guest.sh
    source "$src/../onboarding-sync/guest.sh"
fi

owned() {
    kill -0 "$emu_pid" && [[ $(on_avd emu avd name | tr -d '\r') == "$avd"$'\nOK' ]]
}

mapping() {
    local listing
    listing=$(on_avd reverse --list) || return 1
    printf '%s\n' "$listing" | tr -d '\r' | awk -v endpoint="$endpoint" '$2 == endpoint {print $3}'
}

absent() {
    on_avd shell -T "run-as $app sh -c 'test ! -e $input && test ! -L $input'"
}

payload_cleanup() {
    local result=$? target
    trap - EXIT
    set +e
    if ! owned; then echo 'FAIL lost AVD ownership during cleanup' >&2; exit 1; fi
    if [[ $reverse == yes ]]; then
        target=$(mapping) || result=1
        if [[ $target == "$endpoint" ]]; then
            on_avd reverse --remove "$endpoint" || result=1
        fi
        if target=$(mapping) && [[ -z $target ]]; then
            printf 'CLEANUP verified reverse absent: %s\n' "$endpoint"
        else
            echo 'FAIL reverse still present or unverifiable' >&2; result=1
        fi
    fi
    if [[ $installed == yes ]]; then
        on_avd shell -T am force-stop "$app" || result=1
        on_avd shell -T run-as "$app" rm -f "$input" && absent || result=1
    fi
    for package in "$app.test" "$app"; do
        target=$(on_avd shell -T pm list packages "$package") || result=1
        if grep -Fxq "package:$package" <<< "$target"; then on_avd uninstall "$package" || result=1; fi
    done
    target=$(on_avd shell -T pm list packages "$app") || result=1
    [[ -z $target ]] || result=1
    if ((result == 0)); then printf 'CLEANUP removed installed app, test and private state\n'; fi
    exit "$result"
}

# Slot IDs stay inside the run-as shell and its private snapshot stream.
# shellcheck disable=SC2016
slot_script='
    slot_handle() {
        handle=$(head -c 32 "$1")
        [ "${#handle}" -eq 32 ] || return 1
        case "$handle" in *[!0-9a-f]*) return 1 ;; esac
        printf "%s" "$handle"
    }
    writer=$(slot_handle writer)
    reader=$(slot_handle reader)
    [ "$writer" != "$reader" ]
'

snapshot() {
    local phase=$1
    # Only copy with the worker stopped or held before engine return; never open the guest DB.
    # shellcheck disable=SC2016
    local archive='
        phase=$1
        set -- writer reader
        for slot in "$writer" "$reader"; do
            set -- "$@" "$slot/files" "$slot/journal/local.sqlite"
            if [ -f "$slot/journal/local.sqlite-wal" ]; then
                set -- "$@" "$slot/journal/local.sqlite-wal"
            fi
        done
        case $phase in
            3|8-live|8) set -- "$@" "$writer/journal/.advance-frozen" ;;
            4) set -- "$@" "$writer/journal/.advance-replay" ;;
            9) if [ -f "$writer/journal/.advance-replay" ]; then
                   set -- "$@" "$writer/journal/.advance-replay"
               fi ;;
        esac
        exec tar -cf - "$@"
    '
    on_avd exec-out "run-as $app sh -ec '$slot_script $archive' proof $phase" > "$snapshots/$phase.tar"
}

require_stopped() {
    local pid=$1 package_processes deadline=$((SECONDS + 30))
    # Activity Manager can return before the kernel has reaped the stopped process.
    while ((SECONDS < deadline)); do
        package_processes=$(on_avd shell -T ps -A -o PID,NAME) || return 1
        if awk -v pid="$pid" -v app="$app" '
            $1==pid || $2==app || index($2, app ":")==1 {found=1}
            END {if (found) exit 75}' <<< "$package_processes"; then
            return 0
        else
            [[ $? == 75 ]] || return 1
        fi
        sleep 0.2
    done
    echo "FAIL app process still present after stop: pid=$pid" >&2
    return 75
}

phase_run() {
    local phase=$1 capture=${2:-} wire result marker pid status=0
    owned
    absent
    IFS= read -r wire <&3
    [[ ${#wire} -ge 1 && ${#wire} -le 8192 ]]
    # run-as writes directly into the owned debug app's cwd; no adb push or shared guest file.
    printf '%s' "$wire" | on_avd shell -T \
        "run-as $app sh -c 'umask 077; set -C; cat >$input'" 3<&-
    unset wire
    if [[ $phase == 8 ]]; then
        post_accept_phase "$capture"
        return
    fi
    result=$(adb_timeout=120 on_avd shell -T am instrument -w -r -e phase "$phase" -e port "$live_port" "$runner" 3<&- 2>/dev/null) || status=$?
    grep -Ex "FAIL phase=$phase check=(launch|anchor(--[0-9]+)?|input|recovery|transport|blood--?[0-9]+)" \
        <<< "$result" >&2 || :
    if [[ $phase == 3 ]]; then
        grep -Fxq 'INSTRUMENTATION_RESULT: shortMsg=Process crashed.' <<< "$result"
        grep -Fxq 'INSTRUMENTATION_CODE: 0' <<< "$result"
        pid=$(on_avd shell -T "run-as $app sh -ec '$slot_script head -n 1 \"\$writer/journal/.advance-frozen\"'")
        [[ $pid =~ ^[1-9][0-9]*$ ]]
        marker="STOPPED phase=3 pid=$pid pre-send; instrumentation adb=$status code=0"
    else
        [[ $status == 0 ]]
        grep -Fxq 'INSTRUMENTATION_CODE: -1' <<< "$result"
        if ((phase < 3)); then
            marker=$(grep -Ex "PASS phase=$phase pid=[1-9][0-9]* chunks=[0-9a-f]{64},[0-9a-f]{64} sha256=[0-9a-f]{64}" <<< "$result")
        else
            marker=$(grep -Ex "PASS scenario=$phase pid=[1-9][0-9]*" <<< "$result")
        fi
        [[ $marker != *$'\n'* ]]
        pid=${marker#* pid=}
        pid=${pid%% *}
        on_avd shell -T am force-stop "$app"
    fi
    absent
    require_stopped "$pid"
    if [[ -n $snapshots && $phase -ge 2 ]]; then snapshot "$phase"; fi
    printf '%s\n' "$marker"
}

held_process() {
    local pid=$1
    owned
    # shellcheck disable=SC2016
    on_avd shell -T "run-as $app sh -ec '$slot_script
        pid=\$1
        [ \"\$(head -n 1 \"\$writer/journal/.advance-frozen\")\" = \"\$pid\" ]
        [ \"\$(tr -d \"\\000\" < \"/proc/\$pid/cmdline\")\" = \"\$2\" ]' proof $pid $app"
}

post_accept_phase() {
    local capture=$1 instrumentation pid release
    adb_timeout=240 on_avd shell -T am instrument -w -r -e phase 8 -e port "$live_port" "$runner" \
        3<&- 2>/dev/null | grep -Fx -e 'INSTRUMENTATION_RESULT: shortMsg=Process crashed.' \
            -e 'INSTRUMENTATION_CODE: 0' > "$capture" &
    instrumentation=$!
    # shellcheck disable=SC2016
    pid=$(adb_timeout=60 on_avd shell -T "run-as $app sh -ec '$slot_script
        while [ ! -f \"\$writer/journal/.advance-frozen\" ]; do sleep 0.2; done
        head -n 1 \"\$writer/journal/.advance-frozen\"'")
    [[ $pid =~ ^[1-9][0-9]*$ ]]
    absent
    held_process "$pid"
    snapshot 8-live
    held_process "$pid"
    printf 'HELD phase=8 pid=%s post-accept\n' "$pid"
    IFS= read -r -t 120 release <&3
    [[ $release == "KILL $pid" ]]
    held_process "$pid"
    on_avd shell -T am force-stop "$app"
    wait "$instrumentation"
    grep -Fxq 'INSTRUMENTATION_RESULT: shortMsg=Process crashed.' "$capture"
    grep -Fxq 'INSTRUMENTATION_CODE: 0' "$capture"
    absent
    require_stopped "$pid"
    snapshot 8
    printf 'STOPPED phase=8 pid=%s post-accept; instrumentation adb=0 code=0\n' "$pid"
}

live_payload() (
    local action=$1 dir=$2 run=${3:-} reverse=no installed=no kind expected target
    if [[ $action == preflight ]]; then
        for kind in app test; do
            "$build_tools/apksigner" verify "$dir/$kind.apk" >/dev/null
            expected=$app
            if [[ $kind == test ]]; then expected=$app.test; fi
            "$build_tools/aapt" dump badging "$dir/$kind.apk" | grep -F "package: name='$expected' " >/dev/null
        done
        exit 0
    fi
    trap payload_cleanup EXIT
    trap 'exit 129' HUP
    trap 'exit 130' INT
    trap 'exit 143' TERM
    owned
    "${local_only[@]}" python3 - 3<&- <<'PY'
import errno
import socket

# These are documentation IPs; permission denial must happen before routing.
for family, address in [(socket.AF_INET, "192.0.2.1"), (socket.AF_INET6, "2001:db8::1")]:
    with socket.socket(family) as probe:
        probe.setblocking(False)
        if probe.connect_ex((address, 9)) not in (errno.EPERM, errno.EACCES):
            raise SystemExit("expected the boot sandbox to deny non-loopback egress")
print("PASS boot sandbox denies non-loopback IPv4 and IPv6")
PY
    adb_timeout=90 on_avd install "$dir/app.apk"
    installed=yes
    adb_timeout=90 on_avd install "$dir/test.apk"
    on_avd shell -T pm list instrumentation "$app" | grep -Fx "instrumentation:$runner (target=$app)" >/dev/null
    if [[ $hydration == --bridge-status ]]; then onboarding_status empty; fi
    target=$(mapping)
    [[ -z $target ]]
    on_avd reverse --no-rebind "$endpoint" "$endpoint"
    reverse=yes
    target=$(mapping)
    [[ $target == "$endpoint" ]]
    if [[ -n $vault || -n $post_accept ]]; then
        [[ $(on_avd reverse --list | awk 'NF {count++} END {print count+0}') == 1 ]]
    fi
    printf 'READY verified reverse %s to Mac IPv4 loopback; %s emulator PID=%s private adb port=%s PID=%s\n' \
        "$endpoint" "$serial" "$emu_pid" "$adb_port" "$adb_pid"
    local phase
    if [[ -n $vault ]]; then
        for phase in 0 1 2 3; do onboarding_phase "$phase"; done
        if [[ $hydration == --bridge-status ]]; then
            local release
            IFS= read -r -t 120 release <&3
            [[ $release == 'STATUS published' ]]
            owned
            [[ $(mapping) == "$endpoint" ]]
            on_avd reverse --remove "$endpoint"
            printf 'CLEANUP removed publish reverse %s before offline status\n' "$endpoint"
            onboarding_status published
        fi
        if [[ $bridge == yes ]]; then return; fi
        if [[ $hydration == --hydrate ]]; then
            onboarding_phase 4
            if [[ -n $hydration_hold ]]; then
                [[ $(on_avd shell -T getenforce) == Enforcing ]]
                onboarding_rename_stop "$run/rename.instrumentation"
                onboarding_phase 9
            else
                onboarding_phase 5
            fi
        fi
        onboarding_phase 6
        return
    fi
    for phase in 0 1 2; do phase_run "$phase"; done
    if [[ -n $snapshots ]]; then
        # Each new one-shot input releases exactly the next phase after the host oracle checks.
        if [[ -n $post_accept ]]; then
            phase_run 8 "$run/phase8.instrumentation"
            phase_run 9
        else
            for phase in 3 4; do phase_run "$phase"; done
        fi
        for phase in 5 6 7; do phase_run "$phase"; done
    fi
)

source "$folder/../../unicode/accept-android.sh" "$apks" "$console" "$adb_port" live_payload
