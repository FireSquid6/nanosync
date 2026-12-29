#!/bin/bash
# Sourced only by the opted-in live Android runner.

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

onboarding_phase() {
    local phase=$1 release wire='' result marker pid status=0 secret_shape chunk_shape=''
    local uuid='[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'
    owned || { echo "FAIL phase=$phase AVD ownership" >&2; return 1; }
    absent || { echo "FAIL phase=$phase prior input" >&2; return 1; }
    if ! IFS= read -r -t 120 release <&3 || [[ $release != "NEXT $phase" ]]; then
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
    fi
    result=$(adb_timeout=120 on_avd shell -T am instrument -w -r -e phase "$phase" -e port "$live_port" \
        -e vault "$vault" "$runner" 3<&- 2>/dev/null) || status=$?
    if [[ -n $wire && $result == *"$wire"* ]]; then
        echo 'FAIL private input in instrumentation output' >&2
        return 1
    fi
    unset wire
    grep -Ex 'FAIL check=(launch|anchor(--?[0-9]+)?|pending|wrong_key|recovered|published|evicted|downloaded|reopened|transport|blood--?[0-9]+)' \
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
    if ((phase < 3)); then
        if ! on_avd shell -T "run-as $app sh -c 'test ! -e onboarding && test ! -L onboarding'"; then
            echo "FAIL phase=$phase early replica binding" >&2
            return 1
        fi
    elif ! onboarding_snapshot "$phase"; then
        echo "FAIL phase=$phase private snapshot" >&2
        return 1
    fi
    if [[ $bridge == yes ]]; then
        local packets
        packets=$(on_avd logcat -d --pid="$pid" -s NanosyncBridgeJNI:I | grep -Fc 'Blood dispatch returned a packet') || return 1
        [[ $packets == 3 ]] || { echo "FAIL phase=$phase JNI packet count" >&2; return 1; }
        if [[ $phase == 3 ]]; then
            on_avd exec-out run-as "$app" cat files/bridge-published.png > "$snapshots/bridge-published.png" || return 1
        fi
        printf 'PASS owned guest touchscreen tap, three JNI packets and Compose result phase=%s\n' "$phase"
    fi
    printf '%s\n' "$marker"
}
