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
