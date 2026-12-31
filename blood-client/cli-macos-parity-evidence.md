# CLI parity: native macOS arm64 build blocked

The full `nanosync_cli.main` at `374bcbce13088194af267e605fbe619920831d2f`
(clean Mac worktree, matching local `origin/blood-rewrite`) **does not build** on
Darwin arm64, macOS 27.2.1 (26B131). The locked project Nix shell and all 13 offline
Blood package receipts worked. Blood 0.0.23 (`#d1b78d0b`, store `#ce5d0f30`) is a
native arm64 Mach-O; Nix is 2.36.0 and shell Clang is 21.1.8 (`arm64-apple-darwin`).
The build had no explicit Blood `--target` or CPU override. The compiler selected
`arm64-apple-macosx15.0` on that host; this was a native build attempt, not a
cross-link or a test on macOS 15.

## Bounded first-TU follow-up at clean `dbf4ed8`

**Stopped without a source patch.** The first blocker is still
[`cli/native.c:122`](cli/native.c#L122): no supported Darwin atomic close-on-exec
Unix stream socket creation was found in the pinned build environment. Plain
`socket()` followed by `fcntl(F_SETFD, FD_CLOEXEC)` leaves a spawn inheritance
window; `F_DUPFD_CLOEXEC` only protects the duplicate, not the original socket.
Setting `O_NONBLOCK` separately does not address that window.

- **RPC:** [`main.run`](cli/main.blood#L119) routes standalone RPC separately
  from desktop launch, jobs and service entry points; client enroll/connect
  also call [`exchange`](cli/rpc.blood#L68). `exchange` validates the private
  socket path, calls `Rpc.open`, and defers `Rpc.close` on success. At the C ABI,
  open returns an `int64_t` handle or negative native errno, line returns an
  `int32_t` length/EOF/negative errno, and close closes the fd and wipes the
  allocation. The send keeps `MSG_NOSIGNAL`; open errors clean up locally.
- **Why standalone sequencing is insufficient:** `exchange` is public and
  `Rpc` is a shareable FFI provider. [Desktop setup](desktop/setup.blood#L71)
  already calls it from a [worker](desktop/main.blood#L380); the host also has
  [`Process.run_status` subprocess paths](desktop/client.blood#L155). The current
  UI serializes its own work with `busy`; this is not a process-wide guarantee
  on the exported provider. A host can call `exchange` on one thread while
  another spawns a child that inherits open fds. Neither `Rpc.open` nor the
  public API coordinates with such a spawn. No race was measured in the desktop.
- **Secret file:** enroll, connect and server init reach
  [`secret`](cli/prompts.blood#L69); prepared recovery also uses the durable
  branch from [`provision`](cli/provision.blood#L97). Both C symbols return an
  `int32_t` byte count or negative native errno. The reader uses atomic
  `O_CLOEXEC` and real `O_NOFOLLOW`, checks regular file/mode/owner/link count and
  bounds, verifies identity, size and mtime to nanosecond precision, and closes
  its fds. The durable branch also syncs the file and opens its parent with
  `O_NOFOLLOW | O_DIRECTORY` for directory sync. The Blood wrapper wipes the
  staging buffer and maps read failure to `OPERATION_FAILED`. No checks were
  removed or changed; Darwin exposes real `O_NOFOLLOW` with `_DARWIN_C_SOURCE`
  and names the timestamp `st_mtimespec`.

One pinned offline native invocation reproduced the blocker (Blood 0.0.23
`#d1b78d0b`, store `#ce5d0f30`; Clang 21.1.8, `arm64-apple-darwin`). Used the
scratch environment and locked Nix shell below, with the existing absolute
`blood` executable saved as `BLOOD_BIN` before changing HOME. In that shell:

```sh
"$BLOOD_BIN" pkg fetch --offline
"$BLOOD_BIN" build nanosync_cli.main -o "$OUT/nanosync"
"$BLOOD_CC" --target=arm64-apple-macosx15.0 -D_DARWIN_C_SOURCE -fsyntax-only cli/native.c
```

Fetch exited 0. Build exited 1 (`error: native link failed for nanosync_cli.main`,
`cli/native.c: clang exited 1`); no executable. Clang reported undeclared
`SOCK_CLOEXEC`/`SOCK_NONBLOCK` at `122:45`/`122:60`, undeclared `O_NOFOLLOW` at
`381:48`/`406:69`, and four missing `st_mtim` members at
`417:16`/`417:40`/`417:65`/`417:90`. The focused syntax probe exited 1 with just
those two socket and four timestamp errors: both `O_NOFOLLOW` errors cleared.
The owned `/private/tmp/nanosync-cli-mac-dbf4ed8.UglFaOrL` directory (including
logs, cache, DB, packages, HOME, and TMPDIR) was removed. No native fixture,
CLI, service or UI was run.

**Next requirement:** find a supported atomic descriptor primitive or establish
process-wide spawn exclusion for the shared RPC provider before changing this
TU. The earlier independent `cli/jobs.c` condition-clock diagnostic below was
not rechecked and is not a newly observed build failure. No parity gate closed.

## Exact failure and reproduction

From the repository root, with the existing Blood 0.0.23 on `PATH` and cached Nix
inputs and Blood packages. `OUT` is disposable; the only input copied from HOME
is the offline Blood package cache. The build does not use a resident Blood daemon.

```sh
umask 077
OUT=$(mktemp -d /private/tmp/nanosync-cli-mac-374bcbc.XXXXXXXX)
mkdir "$OUT/home" "$OUT/tmp"
cp -R "$HOME/.cache/blood/v1/pkgs" "$OUT/packages"
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_DB="$OUT/db" \
  BLOOD_CACHE_DIR="$OUT/cache" BLOOD_PKG_CACHE="$OUT/packages" TMPDIR="$OUT/tmp/"
cd blood-client
nix develop path:. --offline --no-write-lock-file --command \
  env HOME="$OUT/home" XDG_CACHE_HOME="$OUT/home/.cache" sh -ec \
  'blood --version; "$BLOOD_CC" --version; blood pkg fetch --offline' \
  > "$OUT/toolchain.log" 2>&1
nix develop path:. --offline --no-write-lock-file --command \
  env HOME="$OUT/home" XDG_CACHE_HOME="$OUT/home/.cache" \
  blood build nanosync_cli.main -o "$OUT/nanosync" > "$OUT/build.log" 2>&1
```

The preflight exited **0**; the build exited **1** with `error: native link failed
for nanosync_cli.main` and `cli/native.c: clang exited 1`. The first failing unit is
[`cli/native.c`](cli/native.c#L107), not the previously reported curl/daemon units:

| Location | Exact Clang diagnostic |
| --- | --- |
| `107:45`, `107:60` | `use of undeclared identifier 'SOCK_CLOEXEC'`; `use of undeclared identifier 'SOCK_NONBLOCK'` |
| `212:48`, `237:69` | `use of undeclared identifier 'O_NOFOLLOW'` |
| `248:16`, `248:40`, `248:65`, `248:90` | `no member named 'st_mtim' in 'struct stat'` |

The Nix wrapper warned about `arm64-apple-macosx15.0 != arm64-apple-darwin`; Clang
warned that the target overrides `-mmacos-version-min=14.0`. Compilation reached
the source and reported eight errors. No final executable existed at `OUT/nanosync`.

## Downstream source trace and native Clang diagnostics

[`cli/main.blood`](cli/main.blood#L143) supplies native CLI RPC, server storage,
daemon and curl services in one entry, with common translation units in the
[CLI](cli/package.blood), [daemon](daemon/package.blood),
[server storage](server-storage/package.blood) and [curl](http-curl/package.blood)
manifests. The following are **independent syntax checks**, not the order in which
Blood would report further errors, nor link or runtime results.

| Unit | Exit | Source path and finding |
| --- | --- | --- |
| [`cli/native.c`](cli/native.c#L107) | 1 | [`exchange`](cli/rpc.blood#L64) calls the private Unix RPC client. The flags are used for nonblocking, close-on-exec RPC; the other errors are in protected secret-file operations, not help rendering. |
| [`cli/jobs.c`](cli/jobs.c#L60) | 1 | `60:13`: `call to undeclared function 'pthread_condattr_setclock'`; local job watchers use an absolute `CLOCK_MONOTONIC` deadline. |
| [`daemon/control_socket.c`](daemon/control_socket.c#L12) | 1 | `13:18`: `variable has incomplete type 'struct ucred'`; `15:36`: `use of undeclared identifier 'SO_PEERCRED'`. [`client daemon`](cli/main.blood#L32) reaches the real foreground service and the [private control listener](daemon/control_socket.blood#L10), which binds via `/proc/self/fd` and checks accepted peer identity. |
| [`daemon/rpc_http.c`](daemon/rpc_http.c#L134) | 1 | `134:47`, `160:48`: `use of undeclared identifier 'MSG_DONTWAIT'` in daemon control HTTP reads/writes. |
| [`daemon/foreground.c`](daemon/foreground.c#L15) | 1 | `17:48`, `73:40`: `use of undeclared identifier 'POLLRDHUP'`; `33:9`: `call to undeclared function 'pipe2'`. The [foreground loop](daemon/foreground.blood#L33) wires cancellation into HTTP and serves the validated listener. |
| [`http-curl/http.c`](http-curl/http.c#L31) | 1 | `40:36`: `use of undeclared identifier 'POLLRDHUP'` in curl transfer cancellation. The CLI explicitly provides `nanosync_http_curl.Curl`; the mobile transport proof is not this provider. |
| [`server-storage/transport.c`](server-storage/transport.c#L75) | 1 | `75:55`: `use of undeclared identifier 'SOCK_CLOEXEC'`; `205:55`, `237:48`: `use of undeclared identifier 'MSG_DONTWAIT'`. [`server run`](cli/server.blood#L109) enters the embedded server, not a separate executable. |
| `cli/jobs_pattern.c`, `server-storage/{disk,password,assets}.c`, `replica/install.c`, `sqlite/sqlite.c`, `sync-native/{unicode,crypto_native}.c` | 0 each | Syntax only; no link, platform-semantics, durability or runtime claim. |

The diagnostic commands, from `blood-client` with the same scratch setup:

```sh
nix develop path:. --offline --no-write-lock-file --command sh -c '
for unit in cli/native.c cli/jobs.c cli/jobs_pattern.c daemon/control_socket.c daemon/rpc_http.c daemon/foreground.c http-curl/http.c server-storage/disk.c server-storage/transport.c server-storage/password.c server-storage/assets.c replica/install.c sqlite/sqlite.c sync-native/unicode.c sync-native/crypto_native.c; do
    printf "\n=== %s ===\n" "$unit"
    "$BLOOD_CC" --target=arm64-apple-macosx15.0 -fsyntax-only "$unit"
    printf "syntax_exit=%s\n" "$?"
done
' > "$OUT/syntax.log" 2>&1
nix develop path:. --offline --no-write-lock-file --command sh -c '
for unit in cli/native.c cli/jobs.c daemon/rpc_http.c server-storage/transport.c; do
    printf "\n=== %s ===\n" "$unit"
    "$BLOOD_CC" --target=arm64-apple-macosx15.0 -D_DARWIN_C_SOURCE -fsyntax-only "$unit"
    printf "syntax_exit=%s\n" "$?"
done
printf "\n=== Darwin errno ===\n"
printf "#include <errno.h>\n" | "$BLOOD_CC" --target=arm64-apple-macosx15.0 -dM -E -x c - | grep -E "^#define (EAGAIN|ECANCELED) "
test ! -e /proc/self/stat && printf "no /proc/self/stat\n"
' > "$OUT/darwin-diagnostics.log" 2>&1
```

The feature-macro probe made `O_NOFOLLOW` visible in `cli/native.c` and
`MSG_DONTWAIT` in both transports. It left CLI socket flags, `st_mtim`, the job
condition-clock API and the server socket flag unresolved; only `daemon/rpc_http.c`
of those four passed. No flags were added to the full build.

Even if C compilation succeeds, the [server setup](server-storage/setup.blood#L48),
[server serve](server-storage/server.blood#L89) and private daemon listener require
[`with_daemon_owner`](daemon/ownership.blood#L8). Lease publication reads
`/proc/self/stat` (absent on this host); stale recovery reads `/proc/$pid` and
`/proc/self/fd/$raw/stat`. Server accept handling compares Linux `-11`/`-125`
([source](server-storage/server.blood#L153)), while the same Darwin compiler headers
report `EAGAIN=35`, `ECANCELED=89`. These are source/runtime blockers, not executed
server or daemon regressions. A small CLI-only change cannot unblock the full build
and preserve those workflows. See the [earlier macOS server-preview evidence](mobile/mac-server-evidence.md)
for its separate build attempt.

## Installed-prefix status and cleanup

No installed prefix was made. The existing [offline CLI smoke](interop/cli-offline.py)
(help, missing operands, absent daemon/desktop, and non-secret PTYs) and
[command matrix](interop/cli-matrix.ts) were not run: both require the full executable.
No partial binary, substitute provider, legacy invocation, network listener, user
state, package installation or service was used. No source, tooling, pins, signing,
installer, or defaults changed. The prior [Linux x86-64 Nix-backed prefix evidence](cli-linux-parity-evidence.md)
still applies only to its tested builds. Darwin x86-64, Linux arm64, cross-linking,
other OS versions and portable installer/update behavior were not verified here.

Run directory: `/private/tmp/nanosync-cli-mac-374bcbc.jbPR6Px4`. Removed the scratch
DB, package copy, build cache, HOME and TMPDIR. Only `toolchain.log`, `build.log`,
`build.exit`, `syntax.log` and `darwin-diagnostics.log` remain for parent review.
After review, remove that owned directory with
`rm -rf -- /private/tmp/nanosync-cli-mac-374bcbc.jbPR6Px4`. No checklist gate is closed.
