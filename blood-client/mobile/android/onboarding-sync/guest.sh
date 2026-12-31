#!/bin/bash
# Sourced only by the opted-in live Android runner.

secure_entry=no
audit_needles=''

# shellcheck disable=SC2016
onboarding_slot='
    slot=$(head -c 32 onboarding)
    [ "${#slot}" -eq 32 ]
    case "$slot" in *[!0-9a-f]*) exit 1 ;; esac
'

onboarding_snapshot() {
    local cache=no
    if [[ -n $hydration_hold && ( $1 == 4 || ${2:-} == with-cache ) ]]; then cache=yes; fi
    # shellcheck disable=SC2016
    local archive='
        cache=$1
        set -- onboarding "$slot/files" "$slot/journal/local.sqlite"
        if [ "$cache" = yes ]; then set -- "$@" "$slot/journal/chunks"; fi
        if [ -f "$slot/journal/local.sqlite-wal" ]; then set -- "$@" "$slot/journal/local.sqlite-wal"; fi
        exec tar -cf - "$@"
    '
    on_avd exec-out "run-as $app sh -ec '$onboarding_slot $archive' proof $cache" > "$snapshots/$1.tar"
}

rename_snapshot() {
    local name=$1 leaf=$2
    onboarding_snapshot "$name" with-cache
    # Only nonsecret stat values; never use host extraction inodes as guest identity.
    # shellcheck disable=SC2016
    on_avd shell -T "run-as $app sh -ec '$onboarding_slot
        id -u
        stat -c \"%d %i\" \"\$slot/files\"
        stat -c \"%d %i %u %h %a %s\" \"\$slot/files/\$1\"' proof '$leaf'" > "$snapshots/$name.stat"
}

held_rename() {
    local pid=$1
    owned
    # shellcheck disable=SC2016
    on_avd shell -T "run-as $app sh -ec '$onboarding_slot
        read -r pid phase birth < \"\$slot/journal/.rename-held\"
        [ \"\$pid\" = \"\$1\" ] && [ \"\$phase\" = \"\$2\" ]
        [ \"\$(tr -d \"\\000\" < \"/proc/\$pid/cmdline\")\" = \"\$3\" ]' proof $pid $2 $app"
}

onboarding_rename_stop() {
    local capture=$1 phase=7 marker pid release instrumentation leaf
    leaf=.nanosync-hydrate-b79273ca-9ae9-4b6d-9efc-1366d1d31274
    if [[ $hydration_hold == --after-rename ]]; then phase=8; leaf=Étage.bin; fi
    owned
    absent
    IFS= read -r -t 120 release <&3
    [[ $release == "NEXT $phase" ]]
    adb_timeout=240 on_avd shell -T am instrument -w -r -e phase "$phase" -e port "$live_port" \
        -e vault "$vault" "$runner" 3<&- 2>/dev/null |
        grep -Ex 'INSTRUMENTATION_RESULT: shortMsg=Process crashed\.|INSTRUMENTATION_CODE: [0-9-]+|FAIL check=blood--?[0-9]+' > "$capture" &
    instrumentation=$!
    # shellcheck disable=SC2016
    if ! marker=$(adb_timeout=60 on_avd shell -T "run-as $app sh -ec '$onboarding_slot
        while ! read -r line 2>/dev/null < \"\$slot/journal/.rename-held\"; do sleep 0.2; done
        printf \"%s\\n\" \"\$line\"'"); then
        grep -Ex 'FAIL check=blood--?[0-9]+' "$capture" >&2 || :
        echo "FAIL phase=$phase rename marker absent" >&2
        return 1
    fi
    [[ $marker =~ ^([1-9][0-9]*)\ $phase\ ([1-9][0-9]{0,18})$ ]]
    pid=${BASH_REMATCH[1]}
    local birth=${BASH_REMATCH[2]}
    held_rename "$pid" "$phase"
    rename_snapshot "$phase-held" "$leaf"
    held_rename "$pid" "$phase"
    printf 'HELD rename phase=%s pid=%s birth_ns=%s\n' "$phase" "$pid" "$birth"
    IFS= read -r -t 120 release <&3
    [[ $release == "KILL $pid" ]]
    held_rename "$pid" "$phase"
    await_onboarding_stop "$pid"
    wait "$instrumentation"
    grep -Fxq 'INSTRUMENTATION_RESULT: shortMsg=Process crashed.' "$capture"
    grep -Fxq 'INSTRUMENTATION_CODE: 0' "$capture"
    absent
    rename_snapshot "$phase-stopped" "$leaf"
    printf 'STOPPED rename phase=%s pid=%s Activity Manager code=0\n' "$phase" "$pid"
}

await_onboarding_stop() {
    local pid=$1 deadline=$((SECONDS + 15)) status
    on_avd shell -T am force-stop "$app" || return 1
    # ActivityManager can return before the force-stopped process is reaped.
    while ((SECONDS < deadline)); do
        if require_stopped "$pid"; then return 0; else status=$?; fi
        [[ $status == 75 ]] || return 1
        sleep 0.1
    done
    return 1
}

audit_private_files() {
    local target=$1 expected=$2
    [[ -n $audit_needles ]] || return 1
    # Re-pipe within the app UID; grep opens its pattern FD rather than reading the adb-owned pipe directly.
    printf '%s' "$audit_needles" | on_avd shell -T \
        "run-as $app sh -c 'unset patterns; patterns=\$(cat) && test -n \"\$patterns\" || exit 2
        print -r -- \"\$patterns\" | grep -arF -f /proc/self/fd/0 $target >/dev/null 2>&1
        test \$? -eq $expected'" 3<&-
}

onboarding_refusal() {
    local result marker pid
    absent || return 1
    result=$(adb_timeout=120 on_avd shell -T am instrument -w -r -e phase 0 -e port "$live_port" \
        -e vault "$vault" -e input empty "$runner" 3<&- 2>/dev/null) || return 1
    grep -Ex 'FAIL check=(launch|bridge-run|native-bounds|native-submit|native-result|refusal-frame)' <<< "$result" >&2 || :
    grep -Fxq 'INSTRUMENTATION_CODE: -1' <<< "$result" || return 1
    marker=$(grep -Ex 'REFUSED native-empty pid=[1-9][0-9]*' <<< "$result") || return 1
    [[ $marker != *$'\n'* ]] || return 1
    pid=${marker##*=}
    await_onboarding_stop "$pid" && absent && no_replica_binding && bridge_packets "$pid" || return 1
    printf '%s\n' "$marker"
}

bridge_packets() {
    local packets
    packets=$(on_avd logcat -d --pid="$1" -s NanosyncBridgeJNI:I | grep -Fc 'Blood dispatch returned a packet') &&
        [[ $packets == 3 ]]
}

no_replica_binding() {
    on_avd shell -T "run-as $app sh -c 'test ! -e onboarding && test ! -L onboarding'"
}

onboarding_phase() {
    local phase=$1 release wire='' result marker pid status=0 secret_shape chunk_shape='' encoded
    local variant console_log
    local -a input_mode=()
    export -n wire encoded result variant console_log audit_needles
    local uuid='[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
    owned || { echo "FAIL phase=$phase AVD ownership" >&2; return 1; }
    absent || { echo "FAIL phase=$phase prior input" >&2; return 1; }
    IFS= read -r -t 120 release <&3 || return 1
    if [[ $bridge == yes && $phase == 0 && $release == 'EMPTY 0' ]]; then
        secure_entry=yes
        onboarding_refusal || { echo 'FAIL native empty refusal' >&2; return 1; }
        IFS= read -r -t 120 release <&3 || return 1
    fi
    if [[ $release != "NEXT $phase" ]]; then
        echo "FAIL phase=$phase host release" >&2
        return 1
    fi
    if [[ $phase == 0 || $phase == 2 ]]; then
        secret_shape='^[A-Za-z0-9_-]{48}$'
        if [[ $phase == 2 ]]; then secret_shape='^([a-z2-7]{5}-){11}[a-z2-7]{4}$'; fi
        if ! IFS= read -r -t 20 wire <&3 || [[ ! $wire =~ $secret_shape ]]; then
            echo "FAIL phase=$phase invalid private input" >&2
            return 1
        fi
        if ! printf '%s' "$wire" | on_avd shell -T \
            "run-as $app sh -c 'umask 077; set -C; cat >$input'" 3<&- 2>/dev/null; then
            echo "FAIL phase=$phase private input handoff" >&2
            return 1
        fi
        if [[ $secure_entry == yes ]]; then
            input_mode=(-e input native)
            encoded=$(printf '%s' "$wire" | base64) || return 1
            audit_needles+="$wire"$'\n'"$encoded"$'\n'
            audit_private_files "$input" 0 || { echo 'FAIL private scan positive control' >&2; return 1; }
        fi
    fi
    result=$(adb_timeout=120 on_avd shell -T am instrument -w -r -e phase "$phase" -e port "$live_port" \
        -e vault "$vault" ${input_mode[@]+"${input_mode[@]}"} "$runner" 3<&- 2>/dev/null) || status=$?
    if [[ -n $wire && $result == *"$wire"* ]]; then
        echo 'FAIL private input in instrumentation output' >&2
        return 1
    fi
    unset wire
    grep -Ex 'FAIL check=(launch|bridge-run|native-(bounds|inject|submit|result)|anchor(--?[0-9]+)?|pending|wrong_key|recovered|published|evicted|downloaded|reopened|transport|blood--?[0-9]+)' \
        <<< "$result" >&2 || :
    if [[ $status != 0 ]] || ! grep -Fxq 'INSTRUMENTATION_CODE: -1' <<< "$result"; then
        echo "FAIL phase=$phase instrumentation status (adb=$status)" >&2
        return 1
    fi
    if [[ $phase == 3 || $phase == 6 ]]; then chunk_shape=' chunks=[0-9a-f]{64},[0-9a-f]{64}'; fi
    if ! marker=$(grep -Ex "PASS phase=$phase pid=[1-9][0-9]* device=$uuid$chunk_shape" <<< "$result") ||
        [[ $marker == *$'\n'* ]]; then
        echo "FAIL phase=$phase native marker absent or duplicate" >&2
        return 1
    fi
    pid=${marker#* pid=}
    pid=${pid%% *}
    if ! await_onboarding_stop "$pid"; then
        echo "FAIL phase=$phase target not verified stopped" >&2
        return 1
    fi
    absent || { echo "FAIL phase=$phase unconsumed input" >&2; return 1; }
    if [[ $secure_entry == yes ]]; then
        console_log=$(on_avd logcat -b all -d --pid="$pid") || return 1
        while IFS= read -r variant; do
            [[ $result != *"$variant"* && $console_log != *"$variant"* ]] || {
                echo 'FAIL private input in guest diagnostics' >&2; return 1;
            }
        done <<< "${audit_needles%$'\n'}"
        audit_private_files . 1 || { echo 'FAIL app-private scan did not prove absence' >&2; return 1; }
        if [[ $phase == 3 ]]; then unset audit_needles; fi
        printf 'PASS raw and encoded inputs absent from captured guest diagnostics and app-private files phase=%s\n' "$phase"
        if [[ ${#input_mode[@]} != 0 ]]; then
            printf 'PASS native field injection followed by separate touchscreen submit phase=%s\n' "$phase"
        fi
    fi
    if ((phase < 3)); then
        if ! no_replica_binding; then
            echo "FAIL phase=$phase early replica binding" >&2
            return 1
        fi
    elif [[ -n $hydration_hold && ( $phase == 9 || $phase == 6 ) ]]; then
        rename_snapshot "$phase" Étage.bin || { echo "FAIL phase=$phase rename snapshot" >&2; return 1; }
    elif ! onboarding_snapshot "$phase"; then
        echo "FAIL phase=$phase private snapshot" >&2
        return 1
    fi
    if [[ $bridge == yes ]]; then
        bridge_packets "$pid" || { echo "FAIL phase=$phase JNI packet count" >&2; return 1; }
        if [[ $phase == 3 ]]; then
            on_avd exec-out run-as "$app" cat files/bridge-published.png > "$snapshots/bridge-published.png" || return 1
        fi
        printf 'PASS owned guest touchscreen tap, three JNI packets and Compose result phase=%s\n' "$phase"
    fi
    printf '%s\n' "$marker"
}
