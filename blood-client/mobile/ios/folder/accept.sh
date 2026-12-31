#!/bin/bash
set -euo pipefail
umask 077

out=$(cd -- "${1:?provide the private build directory}" && pwd -P)
app="$out/NanosyncFolderProof.app"
[[ -x "$app/NanosyncFolderProof" ]]
run=$(mktemp -d "$out/accept.XXXXXXXX")
printf 'Folder app evidence: %s\n' "$run"
mkdir "$run/device-set"
sim() { xcrun simctl --set "$run/device-set" "$@"; }
bundle=org.nanosync.blood.folderproof
udid=$(sim create "Nanosync Folder Proof ${run##*.}" \
    com.apple.CoreSimulator.SimDeviceType.iPhone-17 com.apple.CoreSimulator.SimRuntime.iOS-27-2)
cleanup() {
    local status=$?
    trap - EXIT
    if ! sim delete "$udid" || ! sim list devices > "$run/cleanup.log" || grep -qF "$udid" "$run/cleanup.log"; then
        echo "Could not verify deletion of owned simulator $udid" >&2
        exit 1
    fi
    printf 'Deleted owned simulator %s and its app data\n' "$udid" | tee -a "$run/cleanup.log"
    exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
printf '%s\n' "$udid" > "$run/udid"
sim boot "$udid"
sim bootstatus "$udid" > "$run/boot.log" 2>&1
sim install "$udid" "$app"
container=$(sim get_app_container "$udid" "$bundle" data)

phase() {
    local mode=$1
    sim launch --stdout="$run/$mode.stdout" --stderr="$run/$mode.stderr" "$udid" "$bundle" "$@" | tee "$run/$mode.launch"
    # Observe an atomic file publication, not an elapsed-time delay. Timeout only prevents a hung app from hanging cleanup.
    python3 - "$container/tmp" "folder-$mode.txt" <<'PY' | tee "$run/$mode.result"
import os
from pathlib import Path
import select
import sys

directory = Path(sys.argv[1])
report = directory / sys.argv[2]
fd = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
queue = select.kqueue()
try:
    watch = select.kevent(fd, filter=select.KQ_FILTER_VNODE, flags=select.KQ_EV_ADD | select.KQ_EV_CLEAR,
                          fflags=select.KQ_NOTE_WRITE)
    queue.control([watch], 0)
    while not report.exists():
        if not queue.control(None, 1, 60) and not report.exists():
            sys.exit('App did not publish a result')
    print(report.read_text(), end='')
finally:
    queue.close()
    os.close(fd)
PY
    grep -qE "^PASS $mode pid=[0-9]+ checks=[a-zA-Z,-]+$" "$run/$mode.result"
    grep -qxF 'SCAN rows=3 paths=[root,docs,docs/Étage.txt] bytes=21 executable=false chunks=1 sha256=da1c79a7d07629ae57dd97b5dfab62b162c57ac147338a5bb27b205b920e7025 object=824e2c4eee04e4ee77686fc05498fed2449dd653d893247df97e45d267bed17d' "$run/$mode.result"
}

phase register
register_pid=$(awk '/^PASS / { print $3 }' "$run/register.result")
sim terminate "$udid" "$bundle"
phase reopen
if grep -qF " $register_pid " "$run/reopen.result"; then
    echo 'Reopen did not use a fresh app process' >&2
    exit 1
fi
sim io "$udid" screenshot "$run/result.png"
sim terminate "$udid" "$bundle"
sim uninstall "$udid" "$bundle"
[[ ! -e $container ]]
