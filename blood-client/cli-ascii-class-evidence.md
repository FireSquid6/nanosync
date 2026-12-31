# Bounded normal-entry ASCII-class attempt after 470d520

**Blocked before compilation; no live verification or parity claim.** The checkout
was clean at `470d52077c8cff97c5154622b08f3977fba58040`, equal to fetched
`origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already
up to date. An initial ff-only attempt against `origin/main` refused divergence
without changing HEAD. No merge/rebase, staging, commit or push followed.

## Archived opt-in fixture (not integrated or verified)

`interop/cli-server.ts --file-ascii-class` reuses the existing normal CLI entry,
paired Blood/legacy enrollment, approval, group, native argv marker and
update/create/delete sequence. The sole pattern is bare `[Z]`, with no flags.
The no-match relative path has fifteen 230-byte `a` directory components and a
234-byte `a…a.txt` basename: **3,699 bytes**, actually created through ordinary
recursive mkdir/write APIs if the fixture reaches it. Each component is <255
bytes; assertions require each absolute path <4,096 bytes. Matching source/create
basenames use 180 `a` bytes followed by `Z-source.txt` / `Z-created.txt`
(**192 / 193 bytes**). Marker expectations use those exact relative paths, with
no replacement/normalization. Oracle assertions require positive matching paths
and negative no-match components, configuration/binding and unrelated markers.

Existing ready/update/create/delete successful-exit barriers, exact complete
marker contents, diagnostics multiplicity, other-group absence, repeated source
absence and clean-stop assertions remain in place. Default and other opt-in modes
retain their original paths and patterns. These describe the proposed assertions,
**not observed results**. No prior-engine probe was run and no old live failure is
claimed; the 12,000-byte synthetic probe evidence at 470d520 does not establish
failure on this representable filesystem path.

## Attempt, blocker and cleanup

Private 0700 OUT: `/tmp/ns-cli-ascii-class.W9Rkl3`. Existing pinned tools only:
Blood store path `pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23`, Bun 1.4.2
store path `216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2`, project Nix flake and
lock unchanged. No install, dependency update, host change or production edit.

A real bwrap preflight passed with private network/PID namespaces, private tmpfs
`/tmp`, read-only host, private proc/dev, and loopback `IFF_UP` checked via ioctl.
This was **not** an application run.

The retained `build.sh` specifies `BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BLOOD_CPU=generic`, copied private `BLOOD_PKG_CACHE`, private Blood `--db`, and
fresh `nanosync_cli.main`. Its later helper compile, strict TypeScript check,
ABI/hash commands were never reached. Actual invocation from checkout root:

```sh
umask 077
OUT=$(mktemp -d /tmp/ns-cli-ascii-class.XXXXXX)
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
# build.sh derives OUT from its own path and uses the pinned PATH above.
/usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --tmpfs /tmp --bind "$OUT" "$OUT" \
  --proc /proc --dev /dev -- /bin/bash "$OUT/build.sh"
```

Exit **1** at the first `nix develop --offline path:.` invocation:

```text
error: opening lock file "/home/firesquid/.cache/nix/fetcher-locks/4e175e4bc4e5864a18b7afbe47aa0e8cf87891afec0a782fe6a9bcec726be1bb.lock": Read-only file system
```

Stopped there, without retry or isolation relaxation. Needed for a future bounded
attempt: a writable **owned** Nix fetcher cache supplied before the build starts;
this attempt did not configure or validate it. No fresh CLI/helper, ABI result,
private live server/job, kernel socket observation, marker comparison, probe,
TypeScript or hygiene result exists. No credential-bearing state/output was
created or captured. Only the fixed safe build diagnostic and inert build script
are retained for independent t41 inspection, not a t41 verification claim.

Cleanup removed the owned copied package cache, any private store/build artifacts,
and temporary OUT pointer, with absence assertions. Build/preflight processes
were synchronous and returned; their namespaces ended. There was no live fixture
scratch to remove. No installed/release artifact, hardware, other platform,
mobile, agent, goal or broader suite work was performed. No checklist gate closes.

## Coordinator cache-boundary check

In a second fresh mode-0700 directory, t41 copied the same script and pinned package cache, created an empty private `fetcher-locks` directory, and added only `--bind "$OUT/fetcher-locks" "$HOME/.cache/nix/fetcher-locks"` to the existing networkless build namespace. The rest of the host filesystem and cache remained read-only. The build again returned exit 1 in `build-cli.log`, but its diagnostic did not match the safe read-only-filesystem, TypeScript, uncached-input or permission-denied labels. The raw log was discarded; no root cause is attributed to this second stop and no runtime or ABI check was reached. The temporary directory was removed and verified absent. No retry after that check.

t41 archived the unchanged draft (`7bd55a1d9746eb9aa2051ddd9d16a2ee8f87dd3eef6c7e611544e772aac02933`) and original build script under ignored `.cache/cli-ascii-class-470d520/`, then restored the tracked fixture byte-for-byte to HEAD. This integrates evidence only. A future attempt needs a known-good pinned build environment with owned writable cache state and safe phase/error reporting, rather than broadening host access.

## Verified normal job runners at clean d3d8b2b

The archived candidate hash remained `7bd55a1d9746eb9aa2051ddd9d16a2ee8f87dd3eef6c7e611544e772aac02933`. An additional attempt moved Nix shell evaluation outside bwrap and kept compilation inside the networkless read-only mount tree. The shell reached the compiler-start checkpoint but returned 1 before the build checkpoints; diagnostic streams were discarded. Owned scratch was removed. No cause is inferred from that attempt.

The existing **pinned offline host build** then passed, separately from the kernel-isolated application tests. Fresh mode-0700 scratch, copied Blood package cache, fresh store, generic CPU, no dependency or lock changes. The build used the existing offline flags and cached inputs; unlike runtime it was not in a private network namespace. Exact build commands from repository root, with `OUT` set to the new owned directory and `BLOOD_PKG_CACHE="$OUT/pkg-cache"` (copied as above):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache"
nix develop --offline --no-write-lock-file path:./blood-client --command bash -ec '
  blood --version | grep -q 0.0.23
  clang --version | grep -q 21.1.8
  (cd blood-client && blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync")
  clang -Wall -Wextra -Werror -O2 blood-client/interop/job-fixture.c -o "$1/job-fixture"
' bash "$OUT"
```

CLI SHA-256 `81d1e18e4fd2a516d0d0c8dda0661ba7b642a18acd1dae54d7a463f851c42063`; native marker helper SHA-256 `3469c43e8c0fa72cfe18d4b965a2f491e6370d18b49f10db86e234896193cee4`. The CLI was checked with `readelf -h -l -n`: ELF64, x86-64-baseline ISA note, `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2` interpreter. Pinned Bun 1.4.2 path as above. This is a Nix-backed standalone build and normal CLI invocation, not a supported portable or released installation.

For each execution, used the following namespace prefix; the first invocation adds `--ro-bind "$PWD/.cache/cli-ascii-class-470d520/cli-server.ts" "$PWD/blood-client/interop/cli-server.ts"` after the repository bind. For the second, copied the exact same bytes to the tracked path and dropped the overlay. Each invocation checked strict TypeScript and ran the live fixture using that same source:

```sh
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --tmpfs /sys --proc /proc --dev /dev --ro-bind "$OUT" "$OUT" \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin --chdir "$PWD" "$@"
}
sandbox "$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext \
  --module ESNext --moduleResolution Bundler --allowImportingTsExtensions \
  --esModuleInterop --skipLibCheck --strict --noUncheckedIndexedAccess --types bun \
  blood-client/interop/cli-server.ts
sandbox /usr/bin/timeout --signal=TERM --kill-after=10s 200s \
  "$BUN" blood-client/interop/cli-server.ts "$OUT/nanosync" "$OUT/job-fixture" --file-ascii-class
```

The actual live invocation used a Python guard between timeout and Bun, requiring distinct network and PID namespace identities, only kernel interface `lo` and a successful TCP bind/connect/accept/byte exchange on `127.0.0.1`, then executing Bun in the same namespace. No sleeps or timing acceptance criteria were added. The guard and fixture used no external network access. The build directory/root/overlay were read-only at runtime and `/tmp` was fresh and disposable.

Both strict TS checks and both complete fixture runs exited 0. Both legacy and Blood matched the exact `[Z]` update/create/delete marker sequence and paths in group `dev`. Each mutated the 3,699-byte nonmatching relative path with zero job starts; the unchanged matching file did not restart in later gated scans, and the other group never ran. Each job runner reported clean stop; fixture child/state teardown assertions passed. Child output stayed in captured memory; only fixed results were returned. Outer fixture stderr was **not empty** (2,151 bytes in each invocation, discarded and not attributed). The owned build directory and private namespaces were removed. The integrated fixture is byte-identical to the passing overlay. No pre-change live failure or hardware/installed-release parity is claimed.
