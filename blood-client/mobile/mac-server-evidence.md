# Blood server fixture for macOS mobile tests

**The macOS-native preview did not build.** The Linux fixture described below
passed independently; native mobile reachability has not been tested.

On Apple Silicon (`Darwin arm64`, macOS 27.2.1 / 26B131), the pinned shell and dependency fetch worked at checkout `954982c`, but the unchanged Blood server preview did not produce an executable. No server process, state directory, listener announcement, or HTTP probe was reached. This is host evidence only, not mobile networking or sync evidence.

Read [macOS handoff](../MACOS-HANDOFF.md) and [server preview](../server-preview/README.md). `nix --version` returned `2.36.0`; `blood --version` returned `0.0.23` (`d1b78d0b`, store `ce5d0f30`). `nix flake metadata path:. --no-write-lock-file --json` from `blood-client` exited 0: nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`.

## Reproduce the build failure

Run from the repository root with Blood 0.0.23 on `PATH`:

```sh
(
  set -eu
  umask 077
  scratch=$(mktemp -d /private/tmp/nanosync-mac-preview.XXXXXXXX)
  trap 'rm -rf -- "$scratch"' EXIT
  cd blood-client
  export BLOOD_PKG_CACHE="$scratch/packages" BLOOD_CACHE_DIR="$scratch/cache" BLOOD_DAEMON=0
  export GIT_TERMINAL_PROMPT=0 GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
  nix develop path:. --no-write-lock-file --command blood pkg fetch
  nix develop path:. --no-write-lock-file --command \
    blood --db "$scratch/db" build nanosync_server_preview.main -o "$scratch/nanosync-server-preview"
)
```

| Step | Observed result |
| --- | --- |
| Initial pinned-shell build without `pkg fetch` | Exit 1: missing/invalid provenance receipt for `abi`. |
| `blood pkg fetch` with a fresh package cache | Exit 0: 13 verified dependencies. No lock changes. |
| `blood ... build nanosync_server_preview.main` after verified fetch | Exit 1 in native link step: Clang exits 1 compiling `daemon/control_socket.c` (`struct ucred` incomplete, `SO_PEERCRED` undeclared). The Nix wrapper also warned about target/minimum version flags, but compilation reached the C source and reported missing APIs. |
| `--disposable-init "$scratch/state"` | Not run: no executable. |
| `--disposable-existing "$scratch/state" --port 0`, `/v1/health`, `/v1/capabilities` | Not run: gated on build, init, and a valid listener announcement. |

An independent rerun in the same pinned shell verified all 13 cached dependencies with `blood pkg fetch --offline` and reproduced exit 1 at `SO_PEERCRED` and the incomplete `struct ucred`. The local Docker CLI was also present, but `docker info` could not connect to the default Unix socket (`/var/run/docker.sock` does not exist); no container runtime was started or installed.

The runs removed their owned scratch trees. No credentials were read or printed, no personal state or alternate server was used, and no global installation or SDK/license changes were made.

## Platform blockers and smallest next change

In the same pinned shell, `"$BLOOD_CC" --target=arm64-apple-macosx15.0 -fsyntax-only "$unit"` per file confirmed these results (exit codes are Clang's):

| Unit | Exit | Evidence |
| --- | --- | --- |
| [`daemon/control_socket.c`](../daemon/control_socket.c#L12) | 1 | Linux `SO_PEERCRED` and `struct ucred`. [`daemon/package.blood`](../daemon/package.blood#L8) includes the control socket in common C sources even though the preview needs the daemon for storage ownership, not IPC. |
| [`daemon/rpc_http.c`](../daemon/rpc_http.c#L134) | 1 | `MSG_DONTWAIT` hidden with existing feature macros. A syntax-only rerun with `-D_DARWIN_C_SOURCE` exited 0. |
| [`daemon/foreground.c`](../daemon/foreground.c#L15) | 1 | `POLLRDHUP` and `pipe2` unavailable with the current source/SDK. |
| [`server-storage/transport.c`](../server-storage/transport.c#L75) | 1 | `SOCK_CLOEXEC` unavailable; `MSG_DONTWAIT` hidden. `-D_DARWIN_C_SOURCE` exposes `MSG_DONTWAIT`, but the syntax check still exits 1 on `SOCK_CLOEXEC`. `MSG_NOSIGNAL` was already exposed with the current feature macros. |
| `server-storage/disk.c`, `server-storage/password.c`, `replica/install.c`, `sqlite/sqlite.c`, `sync/unicode.c`, `sync/crypto_native.c` | 0 each | Syntax only; no link, storage/durability, or runtime inference. |

A compile-only fix is insufficient. `test -e /proc/self/stat` exited 1 on this Mac. [`daemon/ownership.blood`](../daemon/ownership.blood#L41) reads that file before publishing `.sync-owner`; stale recovery uses `/proc/$pid` and `/proc/self/fd/$raw/stat`. Both [`setup.blood`](../server-storage/setup.blood#L48) (init, after allocating private files, before opening/migrating metadata) and [`server.blood`](../server-storage/server.blood#L89) (serve, before opening validated storage or listening) require `with_daemon_owner`. Do not run a partially initialized directory or replace ownership with PID-only checks.

For the next authorized slice, share the existing lease and private-directory/stamp checks (also in [`daemon/schedule_file.blood`](../daemon/schedule_file.blood#L93)) through a small ownership package used by server storage and daemon. Keep unrelated daemon IPC/foreground C sources out of the preview's link rather than porting the full daemon. Add a Darwin process-identity adapter (e.g. vetted `libproc` PID/UID and process generation/start identity) while preserving hardlink publication, inode rechecks and fail-closed stale recovery. Distinguish Darwin records from Linux PID/tick records; reject unknown or foreign record formats and ambiguous lookups. Do not change Linux record behavior.

In server transport, expose the Darwin socket flags and preserve close-on-exec with checked descriptor setup where atomic `SOCK_CLOEXEC` is unavailable. Keep no-SIGPIPE and nonblocking I/O with the existing deadlines and llhttp validation. Translate accept retry/stop to portable statuses at the C/Blood boundary: [`server.blood`](../server-storage/server.blood#L153) compares Linux `-11` and `-125`, while the pinned Darwin `<errno.h>` preprocessed to `EAGAIN=35` and `ECANCELED=89`. Without that change even an idle timeout or SIGTERM would take the wrong branch. Leave schema, private-file, no-follow, integrity and staging checks unchanged.

## Live acceptance after the adapters land (not run here)

- Use a fresh private canonical parent (`/private/tmp`, not the `/tmp` alias). Run `"$scratch/nanosync-server-preview" --disposable-init "$scratch/state" </dev/null`; require exit 0 and the `ready` JSON. Use only state created by that successful init.
- Launch `"$scratch/nanosync-server-preview" --disposable-existing "$scratch/state" --port 0 </dev/null` without `--web-ui`. With an owned child and a bounded stdout read, wait for its actual first line `http://127.0.0.1:<nonzero-port>`; timeout, EOF, non-loopback, or child exit is failure. No sleep-based readiness or known port assumptions.
- Against that exact URL, `curl -q --noproxy '*' -fsS --max-time 5 "$url/v1/health"` must return HTTP 200 and `{"protocolVersion":1,"status":"ok"}`; apply the same probe to `/v1/capabilities` and check protocol v1 and disabled web administration. Check that a second instance refuses the live lease (exit 3). SIGTERM and reap only the owned child; require clean exit and release of `.sync-owner` before restart/cleanup. Test stale and malformed ownership and storage validation separately before relying on the adapter.

## Linux fallback for the test fixture only

The `blood-rewrite` agent on `minibox-one` and an independent rerun each built
`nanosync_server_preview.main` from clean disposable checkouts at `fe0bd08`,
under the pinned Linux shell with Blood 0.0.23 (`304e45c1`, store `ce5d0f30`).
The original worktree, private state, and production routing stayed unchanged.

```sh
# From blood-client, with SCRATCH an absolute fresh mode-0700 directory:
nix develop path:. --no-write-lock-file --command \
  blood build nanosync_server_preview.main -o "$SCRATCH/server"
"$SCRATCH/server" --disposable-init "$SCRATCH/state" </dev/null
"$SCRATCH/server" --disposable-existing "$SCRATCH/state" --port 0 </dev/null
```

Native initialization returned protocol v1 `ready`. The server bound an
OS-selected `127.0.0.1` port. Local health returned HTTP 200 with protocol v1
and `status: ok`, capabilities advertised protocol v1 and disabled browser
administration, and `/admin` returned 404. The object limit was 8 MiB and the
chunk size 4 MiB. Both checks sent SIGTERM to the owned child, confirmed exit 0
and lease release, and deleted the disposable fixture.

No network forwarding, native transport, authentication, or sync was tested.
The installed `hc` has no `forward` command; the existing private SSH peer has
a pinned host key. A separately authorized loopback-only SSH local forward
could route Mac traffic to the Linux fixture; Android would also need a mapping
on the specific owned emulator. This is test infrastructure, not a production
fallback. Do not widen listeners or production ATS/Android cleartext policy.
