#!/bin/bash
# Sourced only by the opted-in live Android runner.

secure_entry=no
audit_needles=''

onboarding_snapshot() {
    # shellcheck disable=SC2016
    local archive='
        slot=$(head -c 32 onboarding)
        [ "${#slot}" -eq 32 ]
        case "$slot" in *[!0-9a-f]*) exit 1 ;; esac
        set -- onboarding "$slot/files" "$slot/journal/local.sqlite"
        if [ -f "$slot/journal/local.sqlite-wal" ]; then set -- "$@" "$slot/journal/local.sqlite-wal"; fi
        exec tar -cf - "$@"
    '
    on_avd exec-out "run-as $app sh -ec '$archive'" > "$snapshots/$1.tar"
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
