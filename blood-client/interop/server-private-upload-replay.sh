#!/usr/bin/env bash
# Private source-overlay selector only. Never modifies the serving package/manifest.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
export PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/libexec/blood/blood
BASE=8a6e5b4e8bec9e0d8ed29cc6b8b167a68181888c
ARTIFACT=${1:-"$ROOT/.cache/server-private-upload-8a6e5b4"}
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
test "$(git rev-parse HEAD)" = "$BASE"
git diff --exit-code "$BASE" -- blood-client/server-storage blood-client/server-preview \
    blood-client/sync blood-client/protocol blood-client/sqlite blood-client/{flake.nix,flake.lock,package.lock} \
    ':!blood-client/server-storage/objects.blood' ':!blood-client/server-storage/upload_final_tests.blood' \
    ':!blood-client/server-storage/disk.c'
mkdir "$OUT/src"
git archive "$BASE" blood-client | tar -x -C "$OUT/src"
cp "$OUT/src/blood-client/server-storage/disk.c" "$OUT/base-disk.c"
cp blood-client/server-storage/{disk.c,objects.blood,upload_final_tests.blood} "$OUT/src/blood-client/server-storage/"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$BLOOD_PKG_CACHE"
cp blood-client/interop/server-private-upload.c "$OUT/src/blood-client/server-storage/private-upload.c"
cp blood-client/interop/server-private-upload-tests.blood.in "$OUT/src/blood-client/server-storage/private_upload_tests.blood"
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
    test "$("$BLOOD" --version)" = "blood 0.0.23 (#304e45c1, store vintage #ce5d0f30)"
    "$BLOOD" --version
    "$BLOOD_CC" --version > "$OUT/clang-version"
    grep -Fx "clang version 21.1.8" "$OUT/clang-version"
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
    for source in "$OUT/base-disk.c" server-storage/disk.c; do
        name=$(basename "$source" .c)
        "$BLOOD_CC" -O2 -Wall -Wextra -Werror -Wno-unused-command-line-argument -Iserver-storage -c "$source" -o "$OUT/$name.o"
        nm -g --defined-only "$OUT/$name.o" | awk "{print \$2, \$3}" > "$OUT/$name.symbols"
    done
    cmp "$OUT/base-disk.symbols" "$OUT/disk.symbols"
    echo DISK_EXPORTED_SYMBOLS_UNCHANGED_PASS
    "$BLOOD_CC" -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/private-upload.c
    "$BLOOD_CC" -Wno-unused-command-line-argument -S -emit-llvm -O0 server-storage/private-upload.c -o "$OUT/bridge.ll"
    grep -E "^define .*@ns_fixture_" "$OUT/bridge.ll"
    python3 - <<"PY"
import os, re
from pathlib import Path
text = Path(os.environ["OUT"], "bridge.ll").read_text()
expected = {
    "open": ("ptr", "ptr i64 ptr i64 ptr i64"),
    "field": ("i32", "ptr i32 ptr i64"), "stage": ("i32", "ptr ptr i64"),
    "evidence": ("i32", "ptr ptr i64"), "publish": ("i32", "ptr ptr ptr i64"),
    "calls": ("i32", "ptr"), "inspections": ("i32", "ptr"), "length": ("i64", "ptr"),
    "reply": ("i32", "ptr ptr i64 ptr i64 i32 i64 i64 i64"), "close": ("i32", "ptr"),
}
actual = {}
for result, name, args in re.findall(r"^define (\w+) @ns_fixture_(\w+)\(([^)]*)\)", text, re.M):
    assert name not in actual
    actual[name] = (result, " ".join(arg.split()[0] for arg in args.split(",")))
assert actual == expected, actual
assert "target triple = \"x86_64-unknown-linux-gnu\"" in text
PY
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
cp "$OUT/disk.symbols" "$ARTIFACT/disk.symbols"
sha256sum blood-client/interop/server-private-upload{.c,-tests.blood,-replay.sh} \
    blood-client/server-storage/{disk.c,objects.blood,upload_final_tests.blood} \
    blood-client/{flake.nix,flake.lock,package.lock} > "$ARTIFACT/source.sha256"
git diff --check
cleanup
trap - EXIT
printf 'OWNED_BUILD_SCRATCH_REMOVED_PASS\n' | tee "$ARTIFACT/cleanup.log"
grep '_PASS$' "$ARTIFACT/focused.log"
