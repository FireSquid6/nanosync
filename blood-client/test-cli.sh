#!/usr/bin/env bash
set -euo pipefail

blood_cli=$(realpath -- "${1:?usage: bash blood-client/test-cli.sh BLOOD_CLI LEGACY_CLI}")
legacy_cli=$(realpath -- "${2:?expected an existing nanosync CLI executable}")
work=$(mktemp -d /tmp/nanosync-blood.XXXXXX)
legacy_pid=
cleanup() {
  if [[ -n $legacy_pid ]]; then
    kill "$legacy_pid" 2>/dev/null || true
    wait "$legacy_pid" 2>/dev/null || true
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT

run() { "$1" "${@:2}" --client-dir "$work/client" --json; }
check_error() {
  local expected=$1 status=0
  shift
  run "$blood_cli" "$@" >"$work/out" 2>"$work/err" || status=$?
  [[ $status == 2 && ! -s $work/out ]]
  local actual
  actual=$(jq -r '.code' "$work/err")
  if [[ $actual != "$expected" ]]; then
    printf 'Expected %s, got %s for %s\n' "$expected" "$actual" "$*" >&2
    return 1
  fi
}
check_error DAEMON_UNAVAILABLE client status

mkfifo "$work/daemon-log"
"$legacy_cli" client daemon --client-dir "$work/client" >"$work/daemon-log" 2>"$work/daemon-err" &
legacy_pid=$!
exec 3<"$work/daemon-log"
if ! IFS= read -r -t 30 ready <&3 || [[ $ready != 'Client daemon listening at '* ]]; then
  printf 'Daemon failed to start: %s\n' "${ready:-<no readiness message>}" >&2
  exit 1
fi

for command in 'status' 'connections view' 'vaults view'; do
  read -r -a words <<< "$command"
  run "$legacy_cli" client "${words[@]}" >"$work/expected"
  run "$blood_cli" client "${words[@]}" >"$work/out"
  diff -u <(jq -S . "$work/expected") <(jq -S . "$work/out")
done
check_error NOT_FOUND client vaults pause --path "$work/no-such-point"
check_error NOT_FOUND client vaults resume --path "$work/no-such-point"
check_error NOT_FOUND client connections remove --server missing
check_error OPERATION_FAILED client vaults disconnect --path "$work/no-such-point"
check_error OPERATION_FAILED client sync --path "$work/no-such-point"

chmod 0755 "$work/client/daemon/control.sock"
check_error OPERATION_FAILED client status
chmod 0600 "$work/client/daemon/control.sock"

NANOSYNC_LEGACY_CLI="$legacy_cli" "$blood_cli" server --help >"$work/out"
"$legacy_cli" server --help >"$work/expected"
diff -u "$work/expected" "$work/out"
mkdir "$work/bin"
cp -- "$blood_cli" "$work/bin/nanosync"
mkfifo "$work/launch-env"
export NANOSYNC_TEST_LAUNCH_ENV="$work/launch-env"
cat >"$work/bin/nanosync-desktop" <<'EOF'
#!/bin/sh
printf '%s\n' "$NANOSYNC_CLI_PATH" "$NANOSYNC_CLIENT_DIRECTORY" >"$NANOSYNC_TEST_LAUNCH_ENV"
EOF
chmod +x "$work/bin/nanosync-desktop"
timeout 30 head -n 2 "$work/launch-env" >"$work/launched" &
reader=$!
run "$work/bin/nanosync" desktop | jq -e '.data.launched == true' >/dev/null
wait "$reader"
printf '%s\n' "$work/bin/nanosync" "$work/client" >"$work/expected"
diff -u "$work/expected" "$work/launched"
printf 'Blood CLI interoperability passed.\n'
