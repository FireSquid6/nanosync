#!/usr/bin/env bash
# Opt-in Nix-backed native package; does not change the default release route.
set -euo pipefail
[[ $# == 3 ]] || { echo 'Usage: package.sh <blood-cli> <blood-desktop> <output.tar.gz>' >&2; exit 2; }
[[ $(uname -s)-$(uname -m) == Linux-x86_64 ]] || { echo 'Requires Linux x86-64.' >&2; exit 2; }
cli=$(realpath "$1")
desktop=$(realpath "$2")
output=$(realpath -m "$3")
[[ -x $cli && -x $desktop && ! -e $output ]] || { echo 'Need executable inputs and a new output path.' >&2; exit 2; }
: "${LD_LIBRARY_PATH:?Run inside the desktop Nix shell}"
: "${FONTCONFIG_FILE:?Run inside the desktop Nix shell}"
helpers=''
for helper in zenity gio xdg-open systemctl; do
    directory=$(dirname "$(command -v "$helper")")
    helpers="${helpers:+$helpers:}$directory"
done
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/bin" "$stage/lib/nanosync-desktop" "$stage/share/applications" "$stage/share/doc/nanosync"
cp "$cli" "$stage/bin/nanosync"
cp "$desktop" "$stage/lib/nanosync-desktop/native"
{
    printf '#!%s\nset -euo pipefail\n' "$(command -v bash)"
    printf 'export LD_LIBRARY_PATH=%q\n' "$LD_LIBRARY_PATH"
    printf 'export FONTCONFIG_FILE=%q\n' "$FONTCONFIG_FILE"
    printf 'export PATH=%q:"$PATH"\n' "$helpers"
    printf 'here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)\n'
    printf 'exec "$here/native" "$@"\n'
} > "$stage/lib/nanosync-desktop/nanosync-desktop"
chmod 755 "$stage/lib/nanosync-desktop/nanosync-desktop"
cat > "$stage/share/applications/nanosync-blood.desktop" <<'ENTRY'
[Desktop Entry]
Type=Application
Name=nanosync (Blood preview)
Comment=Experimental native synchronization client
Exec=nanosync desktop
Terminal=false
Categories=Utility;Network;
ENTRY
cat > "$stage/share/doc/nanosync/DESKTOP-PREVIEW.txt" <<'NOTICE'
Opt-in Linux x86-64 Blood preview, not a standalone distribution or default release.
Requires the build machine's Nix store runtime paths to remain available.
Extract into a private prefix and put its bin directory on PATH before launching
share/applications/nanosync-blood.desktop. No service is installed or started.
Existing-window activation is blocked by the approved upstream UI pin.
NOTICE
tar -czf "$output" -C "$stage" .
