#!/usr/bin/env bash
# One offline private native transport replay; no product server or authority/stage hook.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
export PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
ARTIFACT=${1:-"$ROOT/.cache/server-handoff-53672d6"}
mkdir -p -- "$ARTIFACT"
ARTIFACT=$(realpath "$ARTIFACT")
OUT=$(mktemp -d /tmp/ns-handoff.XXXXXX)
chmod 700 "$OUT"
export OUT
cleanup() { rm -rf -- "$OUT"; test ! -e "$OUT"; }
trap cleanup EXIT
mkdir -m700 "$OUT/home"
readlink /proc/self/ns/net > "$OUT/host-net"
readlink /proc/self/ns/pid > "$OUT/host-pid"
git show 53672d6:blood-client/server-storage/transport.c > "$OUT/base.c"
git diff --exit-code 53672d6 -- blood-client/server-storage/{storage,request,auth,objects,server}.blood \
    blood-client/server-storage/{disk.c,package.blood} blood-client/{flake.nix,flake.lock} \
    > "$ARTIFACT/static.log"
echo BLOOD_FFI_POLICY_STAGE_PINS_UNCHANGED_PASS >> "$ARTIFACT/static.log"
(cd blood-client && nix develop --offline --no-write-lock-file path:. --command \
    /usr/bin/timeout --signal=TERM --kill-after=10s 120s /usr/bin/bwrap \
    --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
    --ro-bind /home/firesquid/.pi/agent/skills/codehygiene /tmp/codehygiene \
    --setenv HOME "$OUT/home" --setenv TMPDIR /tmp --chdir "$ROOT/blood-client" \
    bash -eu -c '
clang --version
for variant in native asan; do
    flags=()
    if [ "$variant" = asan ]; then flags=(-fsanitize=address,undefined -fno-omit-frame-pointer); fi
    for fixture in parse ingress handoff; do
        clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument "${flags[@]}" "interop/server-$fixture-test.c" -lcrypto -lllhttp -o "$OUT/$fixture-$variant"
    done
done
for source in "$OUT/base.c" server-storage/transport.c; do
    name=$(basename "$source" .c)
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -Iserver-storage -c "$source" -o "$OUT/$name.o"
    nm -g --defined-only "$OUT/$name.o" | awk "{print \$2, \$3}" > "$OUT/$name.symbols"
done
cmp "$OUT/base.symbols" "$OUT/transport.symbols"
echo EXPORTED_SYMBOLS_UNCHANGED_PASS
cat > "$OUT/layout.c" <<"SOURCE"
#include <stddef.h>
#include TRANSPORT_SOURCE
#include "assets.c"
int main(void) {
    printf("%zu %zu %zu %zu %zu %zu %zu %zu\n", sizeof(struct ingress),
        sizeof(struct receive_slot), sizeof(struct server_connection), sizeof(struct request_parse),
        offsetof(struct ingress, slots), offsetof(struct receive_slot, parse),
        offsetof(struct receive_slot, deadline), RECEIVE_HEAP_LIMIT);
}
SOURCE
for source in "$OUT/base.c" "$PWD/server-storage/transport.c"; do
    name=$(basename "$source" .c)
    clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument -Iserver-storage "-DTRANSPORT_SOURCE=\"$source\"" "$OUT/layout.c" -lcrypto -lllhttp -o "$OUT/layout-$name"
done
file "$OUT/handoff-native" "$OUT/handoff-asan"
ldd "$OUT/handoff-native"
sha256sum server-storage/transport.c interop/server-handoff-test.c interop/server-handoff-replay.sh flake.lock
python3 /tmp/codehygiene server-storage/transport.c interop/server-handoff-test.c --json
') > "$ARTIFACT/build-abi-hygiene.log" 2>&1
/usr/bin/timeout --signal=TERM --kill-after=10s 120s /usr/bin/bwrap \
    --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
    --setenv ASAN_OPTIONS detect_leaks=1:abort_on_error=1 \
    --setenv UBSAN_OPTIONS halt_on_error=1 --chdir "$ROOT" \
    /bin/bash -eu -c '
    test "$(readlink /proc/self/ns/net)" != "$(< "$1/host-net")"
    test "$(readlink /proc/self/ns/pid)" != "$(< "$1/host-pid")"
    test "$(stat -f -c %T /tmp)" = tmpfs
    test "$(awk -F: "NR>2 {gsub(/ /, \"\", \$1); print \$1}" /proc/net/dev)" = lo
    echo PRIVATE_NET_PID_TMP_PASS
    "$1/layout-base" > "$1/base.layout"
    "$1/layout-transport" > "$1/transport.layout"
    cmp "$1/base.layout" "$1/transport.layout"
    echo "LAYOUT_EXACT_HEAP_CAP_UNCHANGED_PASS $(< "$1/transport.layout")"
    for binary in parse-native parse-asan ingress-native ingress-asan handoff-native handoff-asan; do
        "$1/$binary" > "$1/$binary.stdout" 2> "$1/$binary.stderr"
        test ! -s "$1/$binary.stderr"
        case "$binary" in
            parse-*) grep -qx "PRIVATE_ADMISSION_OFFSETS_RESUME_ONCE_EOF_TOTAL_GUARDS_PASS" "$1/$binary.stdout" ;;
            ingress-*) grep -qx "two receive slots: partial barrier, second/first handoff, tick, EOF, expiry, stop/close/failure cleanup; heap cap=16889256 plus 16 KiB read scratch" "$1/$binary.stdout" ;;
            handoff-*) grep -qx "PRIVATE_SOCKET_HANDOFF_RESUME_ABORT_STOP_DEADLINE_CAP_PASS" "$1/$binary.stdout" ;;
        esac
        printf "%s_PASS_STDERR_EMPTY\n" "$binary"
    done
    test -z "$(find /tmp -mindepth 1 -maxdepth 1 ! -path "$1")"
    echo FIXTURE_TMP_CLEAN_PASS
    ' replay "$OUT" > "$ARTIFACT/runtime.log" 2> "$ARTIFACT/runtime.stderr"
test ! -s "$ARTIFACT/runtime.stderr"
cp "$OUT"/handoff-*.stdout "$OUT"/handoff-*.stderr "$OUT"/*.symbols "$OUT"/*.layout "$ARTIFACT/"
git diff --check
git diff --cached --exit-code
cleanup
trap - EXIT
printf 'OWNED_BUILD_SCRATCH_REMOVED_PASS\n' >> "$ARTIFACT/runtime.log"
printf 'Focused replay passed; evidence: %s\n' "$ARTIFACT"
