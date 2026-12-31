#!/bin/bash
set -euo pipefail
umask 077

verify_proof() {
    local scope=$1 work=$2 expected=$3 phase
    for phase in write reopen; do
        if ! check "$phase" > "$work/$scope-$phase.stdout" 2> "$work/$scope-$phase.stderr"; then
            tail -40 "$work/$scope-$phase.stdout" "$work/$scope-$phase.stderr" >&2
            return 1
        fi
        test ! -s "$work/$scope-$phase.stderr" || {
            tail -40 "$work/$scope-$phase.stderr" >&2; return 1;
        }
        grep -Ex "Shared SQLite $scope $phase passed \(sqlite $expected, pid [1-9][0-9]*\)" \
            "$work/$scope-$phase.stdout"
        test "$(wc -l < "$work/$scope-$phase.stdout")" -eq 1
    done
    [[ $(awk '{print $NF}' "$work/$scope-write.stdout") != $(awk '{print $NF}' "$work/$scope-reopen.stdout") ]]
}

sqlite_payload() {
    local phase=$1 scope guest
    local scopes=(typed)
    if [[ -n $replica ]]; then scopes+=(replica); fi
    if [[ $phase == preflight ]]; then
        for scope in "${scopes[@]}"; do
            [[ -x "${!scope}/sqlite-check" && -f "${!scope}/libnanosync_sqlite_proof.so" ]] || return 1
        done
        return 0
    fi
    local root=/data/local/tmp/nanosync-sqlite-proof log_dir=$3
    on_avd shell -T mkdir -m 700 "$root"
    for scope in "${scopes[@]}"; do
        guest="$root/$scope"
        on_avd shell -T mkdir -m 700 "$guest"
        on_avd push "${!scope}/sqlite-check" "${!scope}/libnanosync_sqlite_proof.so" "$guest/"
        on_avd shell -T chmod 700 "$guest/sqlite-check"
        check() { on_avd shell -T "$guest/sqlite-check" "$1" "$guest"; }
        verify_proof "$scope" "$log_dir" '3\.53\.3'
    done
    on_avd shell -T "rm -rf '$root' && test ! -e '$root'"
}

src=$(cd -- "$(dirname -- "$0")" && pwd -P)
out=$(cd -- "${1:?provide a private scratch directory}" && pwd -P)
platform=${2:?use ios or android}
typed=$(cd -- "${3:?provide the typed proof executable directory}" && pwd -P)
replica=''
if [[ -n ${4:-} ]]; then replica=$(cd -- "$4" && pwd -P); fi
work=$(mktemp -d "$out/accept-$platform.XXXXXXXX")
scopes=(typed)
if [[ -n $replica ]]; then scopes+=(replica); fi

case "$platform" in
    ios)
        mkdir "$work/devices"
        sim=''
        simctl() { xcrun simctl --set "$work/devices" "$@"; }
        cleanup() {
            if [[ -n $sim ]]; then simctl delete "$sim" || return 1; fi
            simctl list devices
        }
        trap cleanup EXIT
        sim=$(simctl create 'Nanosync SQLite' com.apple.CoreSimulator.SimDeviceType.iPhone-17 \
            com.apple.CoreSimulator.SimRuntime.iOS-27-2)
        printf 'Owned iOS simulator %s (standalone, no boot)\n' "$sim"
        for scope in "${scopes[@]}"; do
            mkdir "$work/$scope"
            check() {
                timeout 30 /usr/bin/sandbox-exec -p '(version 1) (allow default)
                    (deny network-bind (local ip "*:*")) (deny network-outbound (remote ip "*:*"))' \
                    xcrun simctl --set "$work/devices" spawn --standalone \
                    "$sim" "${!scope}/sqlite-check" "$1" "$work/$scope"
            }
            verify_proof "$scope" "$work" '[0-9]+\.[0-9]+\.[0-9]+'
            rm -rf -- "${work:?}/$scope"
        done
        ;;
    android)
        (
            export TMPDIR="$work"
            # shellcheck source-path=SCRIPTDIR
            source "$src/../unicode/accept-android.sh" "$typed" \
                "${SQLITE_EMULATOR_PORT:-5570}" "${SQLITE_ADB_PORT:-15073}" sqlite_payload
        )
        ;;
    *) echo 'Use ios or android' >&2; exit 2 ;;
esac
