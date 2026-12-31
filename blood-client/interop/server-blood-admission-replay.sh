#!/usr/bin/env bash
# One coordinator replay: focused Blood core, no serving process or streaming opt-in.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
export PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BLOOD=$(readlink -f /home/firesquid/.nix-profile/bin/blood)
test "$BLOOD" = /nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/libexec/blood/blood
ARTIFACT=${1:-"$ROOT/.cache/server-blood-admission-8796761"}
mkdir -p -- "$ARTIFACT"
ARTIFACT=$(realpath "$ARTIFACT")
OUT=$(mktemp -d /tmp/ns-blood-admission.XXXXXX)
chmod 700 "$OUT"
export OUT BLOOD
export BLOOD_PKG_CACHE="$OUT/pkg-cache"
cleanup() { rm -rf -- "$OUT"; test ! -e "$OUT"; }
trap cleanup EXIT
cp -a /home/firesquid/.cache/blood/v1/pkgs "$BLOOD_PKG_CACHE"
mkdir -m700 "$OUT/home" "$OUT/tmp"
readlink /proc/self/ns/net > "$OUT/host-net"
readlink /proc/self/ns/pid > "$OUT/host-pid"
(cd blood-client && nix develop --offline --no-write-lock-file path:. --command \
    /usr/bin/timeout --signal=TERM --kill-after=10s 240s /usr/bin/bwrap \
    --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
    --setenv HOME "$OUT/home" --setenv TMPDIR "$OUT/tmp" --chdir "$ROOT/blood-client" \
    bash -eu -c '
    test "$(readlink /proc/self/ns/net)" != "$(< "$OUT/host-net")"
    test "$(readlink /proc/self/ns/pid)" != "$(< "$OUT/host-pid")"
    test "$(stat -f -c %T /tmp)" = tmpfs
    test "$(awk -F: "NR>2 {gsub(/ /, \"\", \$1); print \$1}" /proc/net/dev)" = lo
    echo PRIVATE_NET_PID_TMP_PASS
    "$BLOOD" --version
    clang --version
    "$BLOOD" --db "$OUT/store" test --engine native server-storage/upload_admission_tests.blood server-storage/server_tests.blood server-storage/vault_tests.blood
    echo FOCUSED_NATIVE_PASS
    "$BLOOD" --db "$OUT/store" check server-storage/objects.blood server-storage/server.blood server-storage/auth_routes.blood
    echo FOCUSED_CHECK_PASS
    "$BLOOD" --db "$OUT/store" lint server-storage/objects.blood server-storage/server.blood server-storage/auth_routes.blood server-storage/upload_admission_tests.blood
    echo FOCUSED_LINT_PASS
    test -z "$(find /tmp -mindepth 1 -maxdepth 1 ! -path "$OUT")"
    echo FIXTURE_TMP_CLEAN_PASS
    ') > "$ARTIFACT/focused.log" 2>&1
for label in PRIVATE_NET_PID_TMP_PASS FOCUSED_NATIVE_PASS FOCUSED_CHECK_PASS FOCUSED_LINT_PASS FIXTURE_TMP_CLEAN_PASS; do
    grep -qx "$label" "$ARTIFACT/focused.log"
    printf '%s\n' "$label"
done
# No C/FFI/schema/package/pin changes: byte-compare against the requested base.
for path in blood-client/server-storage/{storage.blood,request.blood,auth.blood,transport.c,disk.c,package.blood,schema.blood} blood-client/{flake.nix,flake.lock,package.lock}; do
    git show "8796761:$path" > "$OUT/base"
    cmp "$OUT/base" "$path"
done
printf 'NATIVE_FFI_SCHEMA_CAPS_PINS_UNCHANGED_PASS\n'
sha256sum blood-client/server-storage/{objects,server,auth_routes,upload_admission_tests}.blood \
    blood-client/interop/server-blood-admission-replay.sh blood-client/{flake.nix,flake.lock,package.lock} > "$ARTIFACT/source.sha256"
git diff --check
git diff --cached --exit-code
cleanup
trap - EXIT
printf 'OWNED_BUILD_SCRATCH_REMOVED_PASS\n'
