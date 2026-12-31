#!/usr/bin/env bash
# Focused coordinator replay; no server/HTTP runtime or dependency downloads.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
export PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
ARTIFACT=${1:-"$ROOT/.cache/server-staged-write-272e3b8"}
mkdir -p -- "$ARTIFACT"
ARTIFACT=$(realpath "$ARTIFACT")
OUT=$(mktemp -d /tmp/ns-staged-write.XXXXXX)
chmod 700 "$OUT"
export OUT
cleanup() {
    rm -rf -- "$OUT"
    test ! -e "$OUT"
}
trap cleanup EXIT
mkdir -m700 "$OUT/home"
readlink /proc/self/ns/net > "$OUT/host-net"
readlink /proc/self/ns/pid > "$OUT/host-pid"
(cd blood-client && nix develop --offline path:. --command bash -eu -c '
clang --version
for variant in native asan; do
    flags=()
    if [ "$variant" = asan ]; then flags=(-fsanitize=address,undefined -fno-omit-frame-pointer); fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument "${flags[@]}" interop/server-staged-write-test.c -Wl,--wrap=fchmod -lcrypto -o "$OUT/staged-$variant"
    clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument "${flags[@]}" interop/server-write-stop-test.c server-storage/disk.c -Wl,--wrap=write,--wrap=fsync,--wrap=close,--wrap=linkat,--wrap=unlinkat,--wrap=fchmod -lcrypto -lllhttp -o "$OUT/stop-$variant"
done
clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-staging-test.c -lcrypto -o "$OUT/staging-guards"
clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c server-storage/disk.c -o "$OUT/disk.o"
nm -g --defined-only "$OUT/disk.o"
file "$OUT/staged-native" "$OUT/stop-native"
readelf -l "$OUT/staged-native"
ldd "$OUT/staged-native"
sha256sum "$OUT"/staged-* "$OUT"/stop-* server-storage/disk.c interop/server-staged-write-test.c
python3 /home/firesquid/.pi/agent/skills/codehygiene server-storage/disk.c interop/server-staged-write-test.c --json
') > "$ARTIFACT/build-abi-hygiene.log" 2>&1
/usr/bin/timeout --signal=TERM --kill-after=10s 120s /usr/bin/bwrap \
    --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --setenv ASAN_OPTIONS detect_leaks=1:abort_on_error=1 \
    --setenv UBSAN_OPTIONS halt_on_error=1 --chdir "$ROOT" \
    /bin/bash -eu -c '
    test "$(readlink /proc/self/ns/net)" != "$(< "$1/host-net")"
    test "$(readlink /proc/self/ns/pid)" != "$(< "$1/host-pid")"
    test "$(ls /sys/class/net 2>/dev/null || true)" = ""
    test "$(stat -f -c %T /tmp)" = tmpfs
    test "$(awk -F: "NR>2 {gsub(/ /, \"\", \$1); print \$1}" /proc/net/dev)" = lo
    echo PRIVATE_NET_PID_TMP_PASS
    for binary in staged-native staged-asan stop-native stop-asan staging-guards; do
        "$1/$binary" > "$1/$binary.stdout" 2> "$1/$binary.stderr"
        test ! -s "$1/$binary.stderr"
        case "$binary" in
            staged-*) expected=STAGED_WRITE_MULTI_APPEND_EXACT_LENGTH_ABORT_NO_REPLACE_CLEANUP_PASS ;;
            stop-*) expected=WRITE_STOP_SIGTERM_SIGINT_BOUNDARIES_CLEANUP_POST_LINK_NORMAL_REOPEN_PASS ;;
            *) expected="staging synthetic guards passed; owned scratch removed" ;;
        esac
        printf "%s\n" "$expected" > "$1/expected"
        cmp "$1/expected" "$1/$binary.stdout"
        printf "%s_PASS_STDERR_EMPTY\n" "$binary"
    done
    test -z "$(find /tmp -mindepth 1 -maxdepth 1 ! -path "$1")"
    echo FIXTURE_TMP_CLEAN_PASS
    ' replay "$OUT" > "$ARTIFACT/runtime.log" 2> "$ARTIFACT/runtime.stderr"
test ! -s "$ARTIFACT/runtime.stderr"
git diff --check
git diff --cached --exit-code
cleanup
trap - EXIT
printf 'OWNED_BUILD_SCRATCH_REMOVED_PASS\n' >> "$ARTIFACT/runtime.log"
printf 'Focused replay passed; evidence: %s\n' "$ARTIFACT"
