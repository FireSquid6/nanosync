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

## Darwin job watchdog at clean `8b70d00`

**Diagnostic overlay only; not integrated.** To isolate subsequent Darwin
behavior, a temporary overlay excluded the Linux watchdog and refused timed
jobs before spawn (`-ENOTSUP`). The overlay compiled, but dropping timed jobs
would not meet the baseline. The production source is unchanged.

The SDK declares `int pthread_cond_timedwait_relative_np(pthread_cond_t *,
 pthread_mutex_t *, const struct timespec *)` (macOS 10.4+, libsystem_pthread).
[Apple libpthread](https://github.com/apple-oss-distributions/libpthread/blob/42d026df5b07825070f60134b980a1ec2552dfee/src/pthread_cond.c#L152-L158)
uses normalized seconds/nanoseconds as a relative interval, without converting
through realtime. With a valid mutex it reacquires the lock before returning;
a signal or spurious wake can return 0, timeout returns `ETIMEDOUT`, and invalid
input can return `EINVAL`. A zero interval expires immediately. Recomputing from
one absolute expiry handles those successful wakes, **but not system resume**:
[psynch](https://github.com/apple-oss-distributions/libpthread/blob/42d026df5b07825070f60134b980a1ec2552dfee/kern/kern_synch.c#L1266-L1278)
and [ulock](https://github.com/apple-oss-distributions/xnu/blob/f6217f891ac0bb64f3d375211650a4c1ff8ca1ea/bsd/kern/sys_ulock.c#L723-L748)
use [Mach absolute-time kernel deadlines](https://github.com/apple-oss-distributions/xnu/blob/f6217f891ac0bb64f3d375211650a4c1ff8ca1ea/osfmk/kern/clock.c#L1656-L1677).
The SDK `clock_gettime(3)` documents that this clock omits system sleep, while
Darwin `CLOCK_MONOTONIC` includes it. Resume need not signal the condition,
so the watchdog could leave the job running after its monotonic expiry. No
relative or realtime fallback was enabled; there is no Darwin expiry/wake
behavior to test in this branch.

Native macOS 27.2.1 arm64 (26B131), project-locked Clang 21.1.8 and Nix Apple
SDK 14.4, target `arm64-apple-macosx15.0`. From `blood-client` with the diagnostic
overlay applied (archived locally as `.cache/darwin-job-watchdog-8b70d00/jobs-probe.patch`):

```sh
nix develop path:. --offline --no-write-lock-file --command sh -e <<'SH'
umask 077; ulimit -c 0
OUT=$(mktemp -d /private/tmp/nanosync-darwin-jobs.XXXXXXXX)
trap 'rm -rf -- "$OUT"' EXIT
cc() { "$BLOOD_CC" --target=arm64-apple-macosx15.0 -Wall -Wextra -Werror -Wno-overriding-option "$@"; }
cc -pthread -c cli/jobs.c -o "$OUT/jobs.o"
file "$OUT/jobs.o"
nm -gU "$OUT/jobs.o" | grep nanosync_cli_job_
cc -pthread -x c - -x none "$OUT/jobs.o" -o "$OUT/refusal" <<'C'
#include <assert.h>
#include <errno.h>
#include <stdint.h>
#include <sys/wait.h>
int32_t nanosync_cli_job_start(const char *, const char *, const char *, const char *, const char *, uint64_t, int32_t, uint64_t);
int main(void) {
    const char argv[] = "/usr/bin/true";
    assert(nanosync_cli_job_start("/dev/null", "test", "manual", "", argv, sizeof(argv), 0, 1) == -ENOTSUP);
    assert(waitpid(-1, 0, WNOHANG) == -1 && errno == ECHILD);
}
C
"$OUT/refusal"
SH
```

Production-mode Mach-O arm64 object exports `_nanosync_cli_job_{start,kill,reap}`;
refusal/no-child assertions passed without sleeps or elapsed-time thresholds.
The existing group fixture did **not** pass its untimed reap assertion on Darwin:
a scratch diagnostic reported `job_reap=-1` and used `waitpid(pid, ..., 0)` to
reap the SIGKILLed leader; the fixture pipe reached EOF. That path is unchanged
and was not fixed here. Scratch directories were removed and no fixture process
remained. No Linux runtime, full CLI build, RPC, or Darwin job support is claimed.
The host SDK exposes `NOTE_MACH_CONTINUOUS_TIME` for `EVFILT_TIMER`; a cancellable
continuous-clock timer is a candidate, not verified against the pinned SDK or at runtime.

## Continuous-clock watchdog probe at clean `2763847`

**Timer probe passed; production integration stopped at group cleanup.** No
change to `cli/jobs.c` on either platform, and no relative/realtime fallback or
Darwin timeout refusal was integrated.

- **Clock and range:** Apple SDK 14.4 `sys/event.h` declares `kevent64` with
  signed 64-bit `data`. `NOTE_ABSOLUTE | NOTE_MACHTIME | NOTE_MACH_CONTINUOUS_TIME`
  takes an absolute `mach_continuous_time()` deadline in Mach ticks, not
  milliseconds, nanoseconds, or the wall-clock epoch (continuous + absolute
  **without** `NOTE_MACHTIME` still uses the wall-clock epoch). The SDK
  `mach_time.h` documents that the clock advances during sleep;
  [XNU timer validation and arming](https://github.com/apple-oss-distributions/xnu/blob/f6217f891ac0bb64f3d375211650a4c1ff8ca1ea/bsd/kern/kern_event.c#L1399-L1658)
  use that same clock and arm a continuous one-shot. The overlay rounds up
  `ms * 1,000,000 * denom / numer`, adds the current tick count in 128-bit
  arithmetic and rejects values above `INT64_MAX` before narrowing. The
  public max (`INT32_MAX` ms) fit; `UINT64_MAX` ms was rejected by the helper.
- **Inheritance:** [XNU creates the kqueue fd](https://github.com/apple-oss-distributions/xnu/blob/f6217f891ac0bb64f3d375211650a4c1ff8ca1ea/bsd/kern/kern_event.c#L3052-L3080)
  with `FP_CLOEXEC | FP_CLOFORK` and `FG_CONFINED` before publishing it;
  [fd table copying](https://github.com/apple-oss-distributions/xnu/blob/f6217f891ac0bb64f3d375211650a4c1ff8ca1ea/bsd/kern/kern_descrip.c#L949-L978)
  excludes it. The native probe observed `FD_CLOEXEC` in the parent and
  `EBADF` in an actual fork child and a `posix_spawn` exec child.
- **Timer and finish:** The harness saw a real `EVFILT_TIMER` delivery after
  rearming to a past Mach tick and observed `SIGKILL` on the owned leader
  (`WNOWAIT`) plus pipe EOF from the two-member group. The other case saw
  `EVFILT_USER` delivery on finish, joined, verified the queue was closed and
  the leader still alive, then released it through its gate pipe. Both cases
  join before `waitpid`; the candidate leaves the existing public reap order
  (observe without reaping, join, group cleanup, reap) intact.
- **Untimed diagnostic, separately:** A synchronized, owned single-leader
  group reproduced the previous group fixture's `job_reap=-1` at the
  zombie-only boundary. The first explicit group kill succeeded. In the
  subsequent public reap, `waitid(P_PID, ..., WEXITED | WNOWAIT)` succeeded
  and returned the expected `si_pid`; the **second** `kill(-pid, SIGKILL)`
  returned `EPERM` (1), so `job_reap` returned `-1` **before** `waitpid`.
  The harness reaped the retained leader directly after recording this.
  [XNU group kill](https://github.com/apple-oss-distributions/xnu/blob/f6217f891ac0bb64f3d375211650a4c1ff8ca1ea/bsd/kern/kern_sig.c#L1675-L1720)
  skips zombies and can return `EPERM` when nobody was signaled. That errno
  alone does not establish a safe empty group; do not blanket-ignore it or
  release the leader PID before group cleanup. The prior fixture itself was
  not rerun; the timer result does not clear the job reap gate.
- **First full CLI blocker:** Still `cli/native.c:122`, atomic nonblocking,
  close-on-exec Unix RPC socket creation. Not retried; no full CLI build,
  runtime, or parity claim.

Reproduce locally for t41 from `blood-client` with the retained, ignored
`.cache/darwin-job-watchdog-2763847/{jobs.c,jobs-probe.patch,probe.c}` at the
repo root. `jobs-probe.patch` applies to `2763847` but was **not** applied to
tracked sources. One locked offline shell on macOS 27.2.1 arm64 (26B131), Clang
21.1.8, SDK 14.4, target `arm64-apple-macosx15.0`:

```sh
nix develop path:. --offline --no-write-lock-file --command sh -e <<'SH'
umask 077; ulimit -c 0
OUT=$(mktemp -d /private/tmp/nanosync-darwin-jobs.XXXXXXXX)
trap 'rm -rf -- "$OUT"' EXIT
PROBE=../.cache/darwin-job-watchdog-2763847
cc() { "$BLOOD_CC" --target=arm64-apple-macosx15.0 -Wall -Wextra -Werror -Wno-overriding-option -O2 -pthread "$@"; }
cc -c "$PROBE/jobs.c" -o "$OUT/jobs.o"
file "$OUT/jobs.o"
nm -gU "$OUT/jobs.o" | grep nanosync_cli_job_
cc "$PROBE/probe.c" -o "$OUT/probe"
"$OUT/probe"
SH
```

Exit 0, arm64 Mach-O object with all three job ABI exports. Diagnostic line:
`untimed: waitid_errno=0 si_pid_matches=1 cleanup_kill_errno=1 reap_result=-1`.
The harness expects this diagnostic, not a passing public reap. No sleeps,
latency assertions, suspend test, or Linux rerun. Temporary binaries were
removed; only the local probe sources/patch and this evidence were retained.
The coordinator independently built and ran only `probe.c` once with the same
flags and locked shell. Mach-O arm64 PIE, all four fixed probe results, the
same reap diagnostic and scratch cleanup matched.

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
