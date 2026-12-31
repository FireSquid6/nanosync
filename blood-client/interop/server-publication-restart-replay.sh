#!/usr/bin/env bash
set -euo pipefail
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$ROOT"
BASE=3381883cac26722ea866ea7c874a541ba2e1b377
git merge-base --is-ancestor "$BASE" HEAD
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
ARTIFACT=${1:-"$ROOT/.cache/server-publication-restart-3381883/run1"}
mkdir -p -m700 "$(dirname "$ARTIFACT")"
mkdir -m700 "$ARTIFACT"
ARTIFACT=$(realpath "$ARTIFACT")
test -d "$ARTIFACT"
OUT=$(mktemp -d /tmp/ns-publication-restart.XXXXXX)
chmod 700 "$OUT"
export OUT
STEP=PREPARE
cleanup() {
  result=$?
  rm -rf -- "$OUT"
  test ! -e "$OUT"
  if test "$result" -ne 0; then printf '%s_FAIL\n' "$STEP" >> "$ARTIFACT/gate-safe.log"; fi
}
trap cleanup EXIT
export BLOOD_PKG_CACHE="$OUT/pkg-cache"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$BLOOD_PKG_CACHE"
mkdir -m700 "$OUT/home"
cp -a blood-client "$OUT/source"
readlink /proc/self/ns/net > "$OUT/host-net"
readlink /proc/self/ns/pid > "$OUT/host-pid"
git diff --exit-code "$BASE" -- blood-client/server-storage blood-client/cli blood-client/daemon \
  blood-client/flake.nix blood-client/flake.lock blood-client/*/package.blood packages flake.nix flake.lock \
  > "$ARTIFACT/protected.log"
STEP=BUILD
(cd "$OUT/source" && nix develop --offline --no-write-lock-file path:. --command \
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
  --ro-bind /home/firesquid/.pi/agent/skills/codehygiene /tmp/codehygiene \
  --setenv HOME "$OUT/home" --setenv TMPDIR /tmp --chdir "$OUT/source" \
  /usr/bin/timeout --signal=TERM --kill-after=10s 300s bash -eu -c '
  blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-publication-hold.c -ldl -o "$OUT/post-link.so"
  blood --db "$OUT/store" check nanosync_cli.main
  blood --db "$OUT/store" lint cli/server.blood server-storage/objects.blood server-storage/server.blood
  blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
  file "$OUT/nanosync" "$OUT/post-link.so"
  readelf -l "$OUT/nanosync"
  readelf -Ws "$OUT/nanosync" | grep -E "UND.*linkat@"
  nm -D --defined-only "$OUT/post-link.so"
  ldd "$OUT/nanosync"; ldd "$OUT/post-link.so"
  sha256sum "$OUT/nanosync" "$OUT/post-link.so" server-storage/objects.blood
  sha256sum server-storage/disk.c flake.lock interop/server-publication-{hold.c,restart.ts,restart-replay.sh}
  python3 /tmp/codehygiene interop/server-publication-hold.c interop/server-publication-restart.ts --json
  ') > "$ARTIFACT/build-abi-lint.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$ROOT" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
STEP=TYPECHECK
sandbox "$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess \
  --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler \
  --allowImportingTsExtensions --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable \
  blood-client/interop/server-publication-restart.ts > "$ARTIFACT/typecheck.log" 2>&1
STEP=RUNTIME
# Only exact harness labels/statuses may leave private runtime scratch.
PHASES='SETUP|HARNESS_SELF_CHECK|STARTUP|READINESS|HEALTH|LEASE|UPLOAD|NATIVE_POST_LINK|KEEPALIVE|LINKED_DATA|PRECOMMIT_DB|KILL_REAP|KILLED_DATA|KILLED_DB|RESTART|RESTART_READINESS|RESTART_HEALTH|RESTART_LEASE|RESTART_STAGE_DATA|RESTART_DB|ORPHAN_READ|ORPHAN_REFUSAL|ORPHAN_DB|RETRY|RETRY_RESULT|COMMITTED_CATALOG|COMMITTED_KEY|UNRELATED_DB|RETRY_DATA|READBACK|READBACK_DATA|REPLAY|REPLAY_DB_DATA|STOP|STOP_DATA|CLEANUP'
SAFE="^(($PHASES)_(PASS|FAIL)|(HEALTH|RESTART_HEALTH|UPLOAD|ORPHAN_READ|RETRY|READBACK|REPLAY)_STATUS_[1-5][0-9]{2}|PRIVATE_NET_PID_TMP_LOOPBACK_ONLY_PASS|PRIVATE_TMP_CLEAN_PASS)$"
sandbox /bin/bash -eu -c '
  test "$(readlink /proc/self/ns/net)" != "$(< "$1/host-net")"
  test "$(readlink /proc/self/ns/pid)" != "$(< "$1/host-pid")"
  test "$(stat -f -c %T /tmp)" = tmpfs
  test "$(awk -F: "NR>2 {gsub(/ /, \"\", \$1); print \$1}" /proc/net/dev)" = lo
  echo PRIVATE_NET_PID_TMP_LOOPBACK_ONLY_PASS
  "$2" blood-client/interop/server-publication-restart.ts "$1/nanosync" "$1/post-link.so"
  test -z "$(find /tmp -mindepth 1 -maxdepth 1 ! -path "$1")"
  echo PRIVATE_TMP_CLEAN_PASS
  ' replay "$OUT" "$BUN" > "$OUT/runtime.stdout" 2> "$OUT/runtime.stderr" || {
    grep -Eh "$SAFE" "$OUT/runtime.stdout" "$OUT/runtime.stderr" > "$ARTIFACT/failure-safe.log" || true
    exit 1
  }
test ! -s "$OUT/runtime.stderr"
grep -Ex "$SAFE" "$OUT/runtime.stdout" > "$ARTIFACT/runtime-safe.log"
cmp -s "$OUT/runtime.stdout" "$ARTIFACT/runtime-safe.log"
{
  echo PRIVATE_NET_PID_TMP_LOOPBACK_ONLY_PASS
  for label in ${PHASES//|/ }; do
    case "$label" in
      HEALTH|RESTART_HEALTH|READBACK|REPLAY) echo "${label}_STATUS_200" ;;
      ORPHAN_READ) echo ORPHAN_READ_STATUS_404 ;;
      RETRY) echo RETRY_STATUS_200 ;;
    esac
    echo "${label}_PASS"
  done
  echo PRIVATE_TMP_CLEAN_PASS
} > "$OUT/expected-labels"
cmp -s "$OUT/expected-labels" "$ARTIFACT/runtime-safe.log"
STEP=FINAL_GATES
git diff --check
git diff --cached --exit-code
git diff --quiet "$BASE" -- blood-client/server-storage blood-client/cli blood-client/daemon packages
sha256sum blood-client/interop/server-publication-{hold.c,restart.ts,restart-replay.sh} > "$ARTIFACT/source.sha256"
cleanup
trap - EXIT
printf 'OWNED_BUILD_STORE_HOME_OUTPUT_REMOVED_PASS\n' >> "$ARTIFACT/runtime-safe.log"
printf 'PUBLICATION_RESTART_PASS\n'
