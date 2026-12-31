#!/bin/bash
set -euo pipefail
umask 077

folder=$(cd -- "$(dirname -- "$0")" && pwd -P)
apks=$(cd -- "${1:?provide the built APK directory}" && pwd -P)
port=${2:-5576}
server_port=${3:-15083}
# shellcheck source=tools.sh
source "$folder/tools.sh"
need "$(command -v timeout)"

folder_payload() {
    local phase=$1 dir=$2 run=${3:-}
    local app=org.nanosync.blood.folder.android
    local runner="$app.test/dev.blood.mobile.folder.FolderCheck"
    local kind expected
    if [[ $phase == preflight ]]; then
        for kind in app test; do
            "$build_tools/apksigner" verify "$dir/$kind.apk" >/dev/null
            expected=$app
            if [[ $kind == test ]]; then expected=$app.test; fi
            "$build_tools/aapt" dump badging "$dir/$kind.apk" | grep -F "package: name='$expected' " >/dev/null
        done
        return
    fi

    adb_timeout=90 on_avd install "$dir/app.apk"
    adb_timeout=90 on_avd install "$dir/test.apk"
    local first_pid='' pid installed
    for phase in register reopen; do
        if [[ $phase == register ]]; then
            expected='preexisting,duplicate,exact-scan,bound'
        else
            expected='exact-scan,wrong-handle,entry-link,non-nfc,wrong-bytes,missing-root,replaced-root,root-link,trap-fd,restored'
        fi
        if ! adb_timeout=90 on_avd shell -T am instrument -w -r -e phase "$phase" "$runner" > "$run/$phase.log" 2>&1 ||
            ! grep -Fxq 'INSTRUMENTATION_CODE: -1' "$run/$phase.log"; then
            grep -E "^FAIL $phase check=[a-z-]+$" "$run/$phase.log" >&2 || :
            echo "Instrumentation failed: $phase" >&2
            exit 1
        fi
        pid=$(awk -v phase="$phase" -v checks="checks=$expected" '
            NF == 4 && $1 == "PASS" && $2 == phase && $3 ~ /^pid=[1-9][0-9]*$/ && $4 == checks {
                print substr($3, 5)
            }' "$run/$phase.log")
        [[ $pid =~ ^[1-9][0-9]*$ && $pid != "$first_pid" ]]
        printf 'PASS %s pid=%s checks=%s\n' "$phase" "$pid" "$expected"
        on_avd shell -T am force-stop "$app"
        on_avd shell -T "! pidof '$app' >/dev/null"
        first_pid=$pid
    done

    on_avd uninstall "$app.test"
    on_avd uninstall "$app"
    installed=$(on_avd shell -T pm list packages "$app")
    [[ -z $installed ]]
    printf 'CLEANUP: both packages and app state removed\n'
}

# shellcheck source=../../unicode/accept-android.sh
source "$folder/../../unicode/accept-android.sh" "$apks" "$port" "$server_port" folder_payload
