#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
[[ $# == 1 ]] || { echo 'Usage: desktop.sh <native-electrobun-bundle>' >&2; exit 1; }
[[ $(uname -s)-$(uname -m) == Linux-x86_64 ]] || { echo 'Desktop packaging is validated only on native Linux x86-64.' >&2; exit 1; }
bundle="$(realpath "$1")"
[[ -x "$bundle/bin/launcher" && -f "$bundle/Resources/build.json" ]] || { echo 'Expected a complete Electrobun bundle.' >&2; exit 1; }
[[ -x dist/nanosync ]] || { echo 'Build the CLI first: bash build/binary.sh' >&2; exit 1; }
mkdir -p dist
stage="$(mktemp -d dist/.desktop.XXXXXXXX)"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/bin" "$stage/lib/nanosync-desktop/bundle" "$stage/share/doc/nanosync"
cp dist/nanosync "$stage/bin/nanosync"
cp -R "$bundle/." "$stage/lib/nanosync-desktop/bundle/"
cp packages/admin-ui/PAPER-UI-NOTICE.md "$stage/share/doc/nanosync/"
cat > "$stage/lib/nanosync-desktop/nanosync-desktop" <<'LAUNCHER'
#!/bin/sh
set -eu
here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
export NANOSYNC_CLI_PATH="${NANOSYNC_CLI_PATH:-$here/../../bin/nanosync}"
exec "$here/bundle/bin/launcher" "$@"
LAUNCHER
chmod 755 "$stage/lib/nanosync-desktop/nanosync-desktop"
tar -czf dist/nanosync-desktop-linux-x64.tar.gz -C "$stage" .
