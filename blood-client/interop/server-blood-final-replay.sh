#!/usr/bin/env bash
# Focused private Blood transaction composition; no serving process or streaming selector.
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
export PATH=/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BLOOD=$(readlink -f /home/firesquid/.nix-profile/bin/blood)
test "$BLOOD" = /nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/libexec/blood/blood
ARTIFACT=${1:-"$ROOT/.cache/server-blood-final-a6a5c08"}
mkdir -p -- "$ARTIFACT"
ARTIFACT=$(realpath "$ARTIFACT")
OUT=$(mktemp -d /tmp/ns-blood-final.XXXXXX)
chmod 700 "$OUT"
export OUT BLOOD
export BLOOD_PKG_CACHE="$OUT/pkg-cache"
cleanup() { rm -rf -- "$OUT"; test ! -e "$OUT"; }
trap cleanup EXIT
cp -a /home/firesquid/.cache/blood/v1/pkgs "$BLOOD_PKG_CACHE"
mkdir -m700 "$OUT/home" "$OUT/tmp"
readlink /proc/self/ns/net > "$OUT/host-net"
readlink /proc/self/ns/pid > "$OUT/host-pid"
# Freeze all authority, wire, storage, policy and pin surfaces outside the private seam.
for path in blood-client/server-storage/{storage,request,auth,server,auth_routes,schema,package}.blood \
    blood-client/server-storage/{transport,disk}.c blood-client/{flake.nix,flake.lock,package.lock} \
    blood-client/interop/server-{read,staged-write}-test.c; do
    git show "a6a5c08:$path" > "$OUT/base"
    cmp "$OUT/base" "$path"
done
printf 'AUTH_WIRE_STORAGE_DEFAULTS_PINS_UNCHANGED_PASS\n' > "$ARTIFACT/static.log"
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
    "$BLOOD" --db "$OUT/store" build server-preview/main.blood -o "$OUT/server-preview"
    echo FOCUSED_BUILD_PASS
    "$BLOOD" --db "$OUT/store" test --engine native server-storage/upload_final_tests.blood server-storage/upload_admission_tests.blood server-storage/server_tests.blood server-storage/vault_tests.blood
    echo FOCUSED_NATIVE_PASS
    "$BLOOD" --db "$OUT/store" check server-storage/objects.blood server-storage/server.blood server-storage/auth_routes.blood
    echo FOCUSED_CHECK_PASS
    "$BLOOD" --db "$OUT/store" lint server-storage/objects.blood server-storage/upload_final_tests.blood server-storage/upload_admission_tests.blood
    echo FOCUSED_LINT_PASS
    sha256sum "$OUT/server-preview"
    # Blood may retain compiler scratch in TMPDIR; fixture owners must remove their directories.
    find "$OUT/tmp" -mindepth 1 -maxdepth 1 -printf "%f\n" > "$OUT/tmp-entries"
    test -z "$(find "$OUT/tmp" -mindepth 1 -maxdepth 1 -name "nanosync-*" -print -quit)"
    test -z "$(find /tmp -mindepth 1 -maxdepth 1 ! -path "$OUT")"
    echo FIXTURE_TMP_CLEAN_PASS
    ') > "$ARTIFACT/focused.log" 2>&1
for label in PRIVATE_NET_PID_TMP_PASS FOCUSED_BUILD_PASS FOCUSED_NATIVE_PASS FOCUSED_CHECK_PASS FOCUSED_LINT_PASS FIXTURE_TMP_CLEAN_PASS; do
    grep -qx "$label" "$ARTIFACT/focused.log"
    printf '%s\n' "$label"
done
cp "$OUT/tmp-entries" "$ARTIFACT/tmp-entries.log"
sha256sum blood-client/server-storage/{objects,upload_final_tests,upload_admission_tests}.blood \
    blood-client/interop/server-blood-final-replay.sh blood-client/{flake.nix,flake.lock,package.lock} > "$ARTIFACT/source.sha256"
git diff --check
git diff --cached --exit-code
cleanup
trap - EXIT
printf 'OWNED_BUILD_SCRATCH_REMOVED_PASS\n' | tee -a "$ARTIFACT/static.log"
