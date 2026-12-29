#!/usr/bin/env bash
set -euo pipefail
[[ $# == 2 ]] || { echo 'Usage: package-test.sh <blood-cli> <blood-desktop>' >&2; exit 2; }
script=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cli=$(realpath "$1")
desktop=$(realpath "$2")
state=$(mktemp -d)
trap 'rm -rf "$state"' EXIT
bash "$script/package.sh" "$cli" "$desktop" "$state/preview.tar.gz"
mkdir "$state/prefix with spaces"
tar -xzf "$state/preview.tar.gz" -C "$state/prefix with spaces"
prefix="$state/prefix with spaces"
[[ -x "$prefix/bin/nanosync" && -x "$prefix/lib/nanosync-desktop/native" ]]
[[ -x "$prefix/lib/nanosync-desktop/nanosync-desktop" ]]
cmp "$cli" "$prefix/bin/nanosync"
cmp "$desktop" "$prefix/lib/nanosync-desktop/native"
grep -qx 'Exec=nanosync desktop' "$prefix/share/applications/nanosync-blood.desktop"
bash -n "$prefix/lib/nanosync-desktop/nanosync-desktop"
if bash "$script/package.sh" "$cli" "$desktop" "$state/preview.tar.gz"; then
    echo 'Existing output must not be overwritten.' >&2
    exit 1
fi
rm "$prefix/lib/nanosync-desktop/nanosync-desktop"
cd "$state"
set +e
"$prefix/bin/nanosync" desktop --json --client-dir "$state/client with spaces" > result.json 2> error.json
result=$?
set -e
[[ $result == 2 && ! -s result.json ]]
grep -q 'DESKTOP_NOT_INSTALLED' error.json
[[ ! -e "$state/client with spaces" ]]
echo 'Package layout, identical native payloads, spaces, overwrite refusal and missing companion passed.'
