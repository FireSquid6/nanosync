#!/bin/bash
# Sourced only by the opt-in bridge status acceptance run.

status_snapshot() {
    # Read only the owned replica; don't open SQLite or inspect the secure store.
    # shellcheck disable=SC2016
    local journal='
        slot=$(head -c 32 onboarding)
        [ "${#slot}" -eq 32 ]
        case "$slot" in *[!0-9a-f]*) exit 1 ;; esac
        stat -c "%n %f %u %g %i %h %s %y %z" onboarding
        sha256sum onboarding
        find "$slot" -exec stat -c "%n %f %u %g %i %h %s %y %z" {} +
        find "$slot" -type f -exec sha256sum {} +
    '
    on_avd shell -T "run-as $app sh -ec '$journal'" | LC_ALL=C sort
}

onboarding_status() {
    local expected=$1 before after result marker pid reverses
    owned && absent || return 1
    reverses=$(on_avd reverse --list) && [[ -z $reverses ]] || return 1
    if [[ $expected == published ]]; then
        if lsof -nP -iTCP:"$live_port" -sTCP:LISTEN -Fn 3<&- >/dev/null; then return 1; fi
        before=$(status_snapshot) || return 1
    else
        no_replica_binding || return 1
    fi
    result=$(adb_timeout=120 on_avd shell -T am instrument -w -r -e status "$expected" "$runner" 3<&- 2>/dev/null) || return 1
    grep -Ex 'FAIL check=(launch|status-(tap|frame|back|network))' <<< "$result" >&2 || :
    grep -Fxq 'INSTRUMENTATION_CODE: -1' <<< "$result" || return 1
    marker=$(grep -Ex "PASS status=$expected pid=[1-9][0-9]* taps=2 uid-network-delta=0" <<< "$result") || return 1
    [[ $marker != *$'\n'* ]] || return 1
    pid=${marker#* pid=}
    pid=${pid%% *}
    await_onboarding_stop "$pid" && absent && bridge_packets "$pid" || return 1
    if [[ $expected == published ]]; then
        after=$(status_snapshot) && [[ $after == "$before" ]] || return 1
        printf 'PASS offline replica namespace, journal and sidecars unchanged\n'
    else
        no_replica_binding || return 1
    fi
    printf '%s\n' "$marker"
}
