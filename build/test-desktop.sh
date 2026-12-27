#!/usr/bin/env bash
# Run inside a disposable X11 display (e.g. xvfb-run -a), never the user's desktop.
set -euo pipefail
[[ $# == 1 ]] || { echo 'Usage: test-desktop.sh <installed-bin/nanosync>' >&2; exit 1; }
binary="$(realpath "$1")"
root="$(mktemp -d)"
trap 'rm -rf "$root"' EXIT
export HOME="$root" XDG_CONFIG_HOME="$root/config" XDG_DATA_HOME="$root/data" XDG_STATE_HOME="$root/state"
export WEBKIT_DISABLE_COMPOSITING_MODE=1
unset NANOSYNC_CLI_PATH NANOSYNC_CLIENT_DIRECTORY
cd "$root"
"$binary" desktop --client-dir "$root/client"
window=$(xdotool search --sync --onlyvisible --name '^Nanosync$')
[[ $(printf '%s\n' "$window" | wc -l) == 1 ]]
NANOSYNC_CLI_PATH="$binary" NANOSYNC_CLIENT_DIRECTORY="$root/client" \
  "$(dirname "$binary")/../lib/nanosync-desktop/nanosync-desktop"
[[ $(xdotool search --onlyvisible --name '^Nanosync$') == "$window" ]]
xdotool windowclose "$window"
echo 'Installed desktop smoke passed: native window and second-launch focus'
