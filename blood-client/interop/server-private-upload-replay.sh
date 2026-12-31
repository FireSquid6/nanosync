#!/usr/bin/env bash
# Private source-overlay selector only. Never modifies the serving package/manifest.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
export PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/libexec/blood/blood
BASE=a5da39526932c3ae63cfe28e4c3ea89423d0e3e8
ARTIFACT=${1:-"$ROOT/.cache/server-private-upload-a5da395"}
mkdir -p -- "$ARTIFACT"
ARTIFACT=$(realpath "$ARTIFACT")
OUT=$(mktemp -d /tmp/ns-private-upload.XXXXXX)
chmod 700 "$OUT"
export OUT BLOOD
export BLOOD_PKG_CACHE="$OUT/pkg-cache"
cleanup() { rm -rf -- "$OUT"; test ! -e "$OUT"; }
trap cleanup EXIT
# Stop at missing tools/inputs; never install or fetch anything.
test -x "$BLOOD"
test -x /usr/bin/bwrap
test -d /home/firesquid/.cache/blood/v1/pkgs
git diff --exit-code "$BASE" -- blood-client/server-storage blood-client/server-preview \
    blood-client/sync blood-client/protocol blood-client/sqlite blood-client/{flake.nix,flake.lock,package.lock} \
    ':!blood-client/server-storage/objects.blood' ':!blood-client/server-storage/upload_final_tests.blood'
mkdir "$OUT/src"
git archive "$BASE" blood-client | tar -x -C "$OUT/src"
cp blood-client/server-storage/{objects.blood,upload_final_tests.blood} "$OUT/src/blood-client/server-storage/"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$BLOOD_PKG_CACHE"
cp blood-client/interop/server-private-upload.c "$OUT/src/blood-client/server-storage/private-upload.c"
cp blood-client/interop/server-private-upload-tests.blood "$OUT/src/blood-client/server-storage/private_upload_tests.blood"
# The pinned base now contains this fixture too; load only the injected copy.
rm "$OUT/src/blood-client/interop/server-private-upload-tests.blood"
mkdir -m700 "$OUT/home" "$OUT/tmp"
readlink /proc/self/ns/net > "$OUT/host-net"
readlink /proc/self/ns/pid > "$OUT/host-pid"
(cd blood-client && nix develop --offline --no-write-lock-file path:. --command \
    /usr/bin/timeout --signal=TERM --kill-after=10s 240s /usr/bin/bwrap \
    --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
    --setenv HOME "$OUT/home" --setenv TMPDIR "$OUT/tmp" --chdir "$OUT/src/blood-client" \
    bash -eu -c '
    test "$(readlink /proc/self/ns/net)" != "$(< "$OUT/host-net")"
    test "$(readlink /proc/self/ns/pid)" != "$(< "$OUT/host-pid")"
    test "$(stat -f -c %T /tmp)" = tmpfs
    test "$(awk -F: "NR>2 {gsub(/ /, \"\", \$1); print \$1}" /proc/net/dev)" = lo
    echo PRIVATE_NET_PID_TMP_PASS
    "$BLOOD" --version
    "$BLOOD_CC" --version
    python3 - <<"PY"
from pathlib import Path
path = Path("server-storage/package.blood")
text = path.read_text()
old = "c_sources: [\"disk.c\", \"transport.c\", \"password.c\", \"assets.c\"]"
assert text.count(old) == 1
text = text.replace(old, "c_sources: [\"private-upload.c\", \"password.c\", \"assets.c\"]")
old = "symbols: ["
assert text.count(old) == 1
symbols = ["open", "field", "stage", "evidence", "inspections", "publish", "calls", "length", "reply", "close"]
text = text.replace(old, old + "".join(f"\"ns_fixture_{symbol}\", " for symbol in symbols))
path.write_text(text)
PY
    echo PRIVATE_OVERLAY_ONLY_PASS
    "$BLOOD_CC" -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/private-upload.c
    "$BLOOD_CC" -Wno-unused-command-line-argument -S -emit-llvm -O0 server-storage/private-upload.c -o "$OUT/bridge.ll"
    grep -E "^define .*@ns_fixture_" "$OUT/bridge.ll"
    echo BRIDGE_ABI_PASS
    "$BLOOD" --db "$OUT/store" test --engine native --show-output server-storage/private_upload_tests.blood
    echo COUPLED_NATIVE_WIRE_PASS
    "$BLOOD" --db "$OUT/store" check server-storage/private_upload_tests.blood server-storage/upload_final_tests.blood
    echo FOCUSED_CHECK_PASS
    "$BLOOD" --db "$OUT/store" lint server-storage/private_upload_tests.blood server-storage/upload_final_tests.blood
    echo FOCUSED_LINT_PASS
    test -z "$(find "$OUT/tmp" -mindepth 1 -maxdepth 1 -name "nanosync-*" -print -quit)"
    test -z "$(find /tmp -mindepth 1 -maxdepth 1 ! -path "$OUT")"
    echo FIXTURE_TMP_CLEAN_PASS
    ') > "$ARTIFACT/focused.log" 2>&1
grep -E '^(target (datalayout|triple)|define .*@ns_fixture_)' "$OUT/bridge.ll" > "$ARTIFACT/bridge-abi.txt"
sha256sum blood-client/interop/server-private-upload{.c,-tests.blood,-replay.sh} \
    blood-client/server-storage/{objects.blood,upload_final_tests.blood} \
    blood-client/{flake.nix,flake.lock,package.lock} > "$ARTIFACT/source.sha256"
git diff --check
cleanup
trap - EXIT
printf 'OWNED_BUILD_SCRATCH_REMOVED_PASS\n' | tee "$ARTIFACT/cleanup.log"
grep '_PASS$' "$ARTIFACT/focused.log"
