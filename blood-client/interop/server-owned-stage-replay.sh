#!/usr/bin/env bash
# Opt-in source overlay only: shipping packages and default two-slot ingress stay untouched.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
export PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/libexec/blood/blood
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
BASE=a4062d666b74f536651033f566b0fb8e6f5d9d5e
FIXTURE=server-owned-stage.ts
DEFAULT_ARTIFACT=server-owned-mixed-a4062d6
if [[ ${NS_TEST_LARGE_MANIFEST:-} == true ]]; then
    BASE=9e42db7a93a9d9da5f48f959eae1def5ba254860
    FIXTURE=server-large-read.ts
    DEFAULT_ARTIFACT=server-large-manifest-9e42db7
fi
export FIXTURE
ARTIFACT=${1:-"$ROOT/.cache/$DEFAULT_ARTIFACT"}
mkdir -p -- "$ARTIFACT"
ARTIFACT=$(realpath "$ARTIFACT")
OUT=$(mktemp -d /tmp/ns-owned-stage.XXXXXX)
chmod 700 "$OUT"
export OUT BLOOD BUN ROOT
export BLOOD_PKG_CACHE="$OUT/pkg-cache"
cleanup() { rm -rf -- "$OUT"; test ! -e "$OUT"; }
trap cleanup EXIT
test -x "$BLOOD" && test -x "$BUN" && test -x /usr/bin/bwrap
test -d /home/firesquid/.cache/blood/v1/pkgs
git merge-base --is-ancestor "$BASE" HEAD
git diff --exit-code "$BASE" -- blood-client/server-storage blood-client/server-preview \
    blood-client/sync blood-client/protocol blood-client/sqlite blood-client/{flake.nix,flake.lock,package.lock}
mkdir "$OUT/src"
git archive "$BASE" blood-client | tar -x -C "$OUT/src"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$BLOOD_PKG_CACHE"
cp blood-client/interop/server-owned-stage.c "$OUT/src/blood-client/server-storage/owned-stage.c"
cp blood-client/interop/server-owned-stage.blood.in "$OUT/src/blood-client/server-storage/owned_stage.blood"
# Archived .blood.in sources remain outside normal workspace discovery.
mkdir -m700 "$OUT/home" "$OUT/tmp"
readlink /proc/self/ns/net > "$OUT/host-net"
readlink /proc/self/ns/pid > "$OUT/host-pid"
(cd blood-client && nix develop --offline --no-write-lock-file path:. --command \
    /usr/bin/timeout --signal=TERM --kill-after=10s 300s /usr/bin/bwrap \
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
    "$BLOOD_CC" --version > "$OUT/clang-version"
    grep -Fx "clang version 21.1.8" "$OUT/clang-version"
    test "$("$BUN" --version)" = 1.4.2
    python3 "$ROOT/blood-client/interop/server-owned-stage-overlay.py"
    echo DISPOSABLE_OVERLAY_ONLY_PASS
    "$BLOOD_CC" -O2 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/owned-stage.c
    "$BLOOD_CC" -Wno-unused-command-line-argument -S -emit-llvm -O0 server-storage/owned-stage.c -o "$OUT/bridge.ll"
    python3 - <<"PY"
import os, re
from pathlib import Path
text = Path(os.environ["OUT"], "bridge.ll").read_text()
expected = {
    "open": ("ptr", "i32"), "ingress": ("ptr", "ptr"), "next": ("ptr", "ptr ptr i64"),
    "field": ("i32", "ptr i32 ptr i64"), "fd": ("i32", "ptr"),
    "stage": ("i32", "ptr ptr i64"), "step": ("ptr", "ptr ptr i64"),
    "reply": ("i32", "ptr ptr i64"), "evidence": ("i32", "ptr ptr i64"),
    "length": ("i64", "ptr"), "publish": ("i32", "ptr ptr ptr i64"),
    "release": ("void", "ptr"), "close": ("void", "ptr"), "defer": ("void", "ptr"),
}
actual = {}
for result, name, args in re.findall(r"^define (\w+) @ns_preview_(\w+)\(([^)]*)\)", text, re.M):
    assert name not in actual
    actual[name] = (result, " ".join(arg.split()[0] for arg in args.split(",")))
assert actual == expected, actual
assert "target triple = \"x86_64-unknown-linux-gnu\"" in text
PY
    echo OPAQUE_OWNER_ABI_PASS
    "$BLOOD_CC" -O2 -Wall -Wextra -Werror -Wno-unused-command-line-argument -Wno-trigraphs \
        -ffunction-sections -fdata-sections -Iserver-storage -x c \
        "$ROOT/blood-client/interop/server-owned-stage-reply-check.c.in" server-storage/assets.c \
        -Wl,--gc-sections -lllhttp -lcrypto -o "$OUT/reply-check"
    "$OUT/reply-check"
    (cd "$ROOT"; "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext \
        --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict \
        --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable "blood-client/interop/$FIXTURE")
    echo FOCUSED_TYPESCRIPT_PASS
    "$BLOOD" --db "$OUT/store" check nanosync_server_preview.main
    echo FOCUSED_CHECK_PASS
    "$BLOOD" --db "$OUT/store" lint server-storage/owned_stage.blood server-storage/server.blood server-storage/objects.blood server-preview/main.blood
    echo FOCUSED_LINT_PASS
    "$BLOOD" --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview"
    echo PINNED_OFFLINE_BUILD_PASS
    sha256sum "$OUT/server-preview"
    file "$OUT/server-preview" > "$OUT/binary-abi.txt"
    readelf -h -l -n "$OUT/server-preview" >> "$OUT/binary-abi.txt"
    ldd "$OUT/server-preview" >> "$OUT/binary-abi.txt"
    env -i HOME="$OUT/home" TMPDIR="$OUT/tmp" PATH="$PATH" \
        ${NS_TEST_LARGE_MANIFEST:+NS_TEST_LARGE_MANIFEST=$NS_TEST_LARGE_MANIFEST} \
        "$BUN" "$ROOT/blood-client/interop/$FIXTURE" "$OUT/server-preview" \
        > "$OUT/runtime.stdout" 2> "$OUT/runtime.stderr"
    test ! -s "$OUT/runtime.stderr"
    if [[ ${NS_TEST_LARGE_MANIFEST:-} == true ]]; then
        printf "%s\n" \
            OPAQUE_MANIFEST_DEFAULT_8MIB_SAME_HEADERS_413_EOF_NO_BODY_NO_AUTHORITY_PASS \
            OPAQUE_MANIFEST_9436780_STAGED_PREFIX_UNPUBLISHED_NO_AUTHORITY_NO_TRANSACTION_PASS \
            OPAQUE_MANIFEST_EXACT_201_EOF_CATALOG_IDEMPOTENCY_COMMITTED_PASS \
            OPAQUE_MANIFEST_AUTHENTICATED_EXACT_GET_9437292_READBACK_EOF_PASS \
            OPAQUE_MANIFEST_SIGTERM_ZERO_LEASE_RELEASED_PASS \
            "owned scratch removed; fixture runtimes stopped/reaped" > "$OUT/expected.stdout"
        cmp "$OUT/expected.stdout" "$OUT/runtime.stdout"
    fi
    cat "$OUT/runtime.stdout"
    echo REAL_OWNER_LOOPBACK_PASS
    # Only these tool caches may outlive their commands, inside this owned scratch.
    rm -rf -- "$OUT/tmp/blood-publish-$(id -u)" "$OUT/tmp/node-compile-cache"
    test -z "$(find "$OUT/tmp" -mindepth 1 -maxdepth 1 -print -quit)"
    test -z "$(find /tmp -mindepth 1 -maxdepth 1 ! -path "$OUT")"
    echo FIXTURE_TMP_CLEAN_PASS
    ') > "$ARTIFACT/focused.log" 2>&1
grep -E '^(target (datalayout|triple)|define .*@ns_preview_)' "$OUT/bridge.ll" > "$ARTIFACT/bridge-abi.txt"
cp "$OUT/binary-abi.txt" "$ARTIFACT/binary-abi.txt"
cp "$OUT/runtime.stdout" "$OUT/runtime.stderr" "$ARTIFACT/"
: > "$ARTIFACT/overlay.diff"
for source in server-storage/server.blood server-storage/package.blood server-preview/main.blood \
    server-storage/transport.c server-storage/objects.blood; do
    diff -u "$ROOT/blood-client/$source" "$OUT/src/blood-client/$source" >> "$ARTIFACT/overlay.diff" || test "$?" = 1
done
sha256sum blood-client/interop/server-large-read.ts \
    blood-client/interop/server-owned-stage{.c,.blood.in,.ts,-overlay.py,-replay.sh,-reply-check.c.in} \
    blood-client/server-storage/{server.blood,disk.c,transport.c,objects.blood,package.blood} \
    blood-client/server-preview/{main.blood,package.blood} \
    blood-client/{flake.nix,flake.lock,package.lock} > "$ARTIFACT/source.sha256"
git diff --check
cleanup
trap - EXIT
printf 'OWNED_BUILD_SCRATCH_REMOVED_PASS\n' | tee "$ARTIFACT/cleanup.log"
grep '_PASS$' "$ARTIFACT/focused.log"
