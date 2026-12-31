# Bounded real-server daemon checkpoint at 410a1ef — BUILD BLOCKED

Started clean at `410a1efd5850953932ce236fae0016008692e08b`. One attempted build invocation, no retry. **No runtime pass, ABI result, or installed-daemon claim.** Stopped at `fresh-build`; the captured build command returned nonzero before either output binary existed. The runner discarded its captured streams, so this attempt does not identify whether Nix setup, version checks, or the interop build failed. No further build investigation was attempted.

## Contract review and proposed oracle correction

The old optional assertion at `interop/real-server.ts:409` required numeric `lastSuccess` immediately after `ready`. That is not a completion barrier:

- `daemon/coordinator.blood:85–100` announces readiness before collecting worker completions and scheduling initial work.
- `daemon/README.md`, Behavior and security: only a successfully persisted full pass **in this scheduler instance** authorizes equal-head skips. Equal revision AND sequence preserve `lastSuccess`, without another schedule save.
- `daemon/scheduler.blood`, `Scheduler.start`, `head_done`, `succeeded`: an already-converged persisted replica does not itself authorize an initial head-only skip. A fresh scheduler has no `last_full`; successful full completion saves a numeric timestamp. Head-only resolution does not call that persistence path.
- Legacy `packages/cli/src/sync-scheduler.ts:226–247` uses the same distinction: `lastFull` must exist, an equal-head return does not persist, and an actual successful full run persists `this.now()`. A loaded null timestamp forces a full pass, not a head-only skip.

Thus **neither unconditional null nor unconditional numeric at readiness is a valid corrected oracle**. The candidate moves the numeric requirement behind the existing successful explicit ordinary `sync` RPC, while paused, retaining the nested target and actual remote publication/content assertions. It additionally requires a safe nonnegative integer, null error, drained/not-queued status, and an exact persisted `{paused: true, lastSuccess}` entry both immediately and after shutdown. It does not manufacture a timestamp, accept null after full sync, or use a delay. No new head-only runtime case or barrier is claimed: this startup is not proven head-only, and readiness must not be relabeled as its completion. Existing head-only and failed-full-sync historical evidence remains separate in `daemon-scheduler-verification-evidence.md`.

**These edits are unverified candidates**, not observed successful full-sync persistence. All existing downstream manual-sync/nested-target, vault list, unlock refusal/idempotency, nonempty connect refusal, successful connect, conflicting-key preservation, daemon exit and owner/socket teardown assertions remain. The final selected schedule assertion is strengthened to include the successful timestamp. No genuine legacy fixture/server assertion or production source was edited.

## Entry ABI

Candidate invocation:

```sh
"$BUN" blood-client/interop/real-server.ts "$OUT/interop" "$OUT/nanosync" --cli-daemon
```

The flag selects the normal CLI argv `nanosync client daemon --json --non-interactive --client-dir <disposable-client>`. It validates the exact stderr readiness announcement, the exact final stdout JSON stopped result, and EOF of the readiness stream. Without the flag, the optional **preview ABI** remains `DAEMON_BINARY --client-dir <disposable-client>`, stdout `ready\n`, empty stderr. Neither path is an installation claim. Neither was executed here.

## Exact attempt and retained runner

From repository root:

```sh
/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 \
  .cache/daemon-interop-410a1ef/run.py
# exit 1; sole output: BLOCKED fresh-build unknown
```

Retained runner: `.cache/daemon-interop-410a1ef/run.py`, SHA-256 `ed1714080597dc0049d6d174d658344734fb388bc63c140341e49759598d8623`.
Candidate fixture SHA-256: `ff154b19add55d2095ec881bb69b91b3b513c26bb1cda54fe015d6bf89c79ca3`.
The runner is retained briefly for a single independent t41 verification; **there are no binaries to retain**. Its next use would be a new attempt, not confirmation of an existing successful build. Before retrying, review the runner's deliberately coarse build diagnostic; it cannot locate a failed subcommand from this attempt.

Runner constants:

```sh
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
NIX=/nix/var/nix/profiles/default/bin/nix
OUT="$PWD/.cache/daemon-interop-410a1ef"
PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_PKG_CACHE="$OUT/pkg-cache"
```

The source preflight, pinned Bun `1.4.2`, and capture/report self-checks passed before entering the build phase. A fresh package-cache copy and fresh DB destination were used. No CPU or target override. Flake/package locks unchanged: GitHub nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa` and quickjs `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`.

Exact attempted build argv, with all streams captured in memory:

```sh
"$NIX" develop --offline --no-write-lock-file path:./blood-client --command \
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
 --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
 --setenv TMPDIR /tmp --setenv HOME /tmp/home \
 bash -ec 'set -eu; blood --version | grep -q 0.0.23; clang --version | grep -q 21.1.8; cd blood-client; blood --db "$1/store" build nanosync_interop.main -o "$1/interop"; blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"' \
 bash "$OUT"
```

Since this command failed, actual entry into its inner bwrap and version checks is **not established**. The separate intended runtime namespace preflight, focused strict TypeScript check, real-server invocation, stream whitelist, and ELF/library checks in the runner were **not reached**. Its 300-second runtime timeout would be a hang guard only, never a test assertion. No arbitrary delay, secrets, raw child logs, screenshots, public network runtime, user service, agents, staging, commits, pushes, goals or mobile work.

## Cleanup / remaining checklist

- [x] Stopped after first build failure; no runtime retry or broader issue chase.
- [x] Owned `store` and copied `pkg-cache` removed and absence checked.
- [x] Neither `interop` nor `nanosync` exists; no host process has either exact owned binary argv entry.
- [x] No raw build output or runtime credentials retained. No runtime fixture was started.
- [x] `git diff --check` passed.
- [ ] Fresh correct builds, actual ABI checks, strict TypeScript and full two-binary real-server runtime: **blocked/not run**.
- [ ] Independent t41 verification: not performed by this run.

An offline codehygiene inspection ran after the blocker, not as a behavior gate. Its touched-range findings at lines 433/435 are existing-style dense assertion lines; no cleanup rewrite was made. Installed 0.5.0 advertised 0.8.0; no update. No clean-hygiene or typecheck claim. Production, installed-service, release, and full-parity gates remain open.

## Coordinator follow-up: normal daemon workflows passed

Built the same two pinned targets once from `cp -a blood-client "$OUT/source"` in a private `/tmp` directory with the locked offline shell: `(cd "$OUT/source"; nix develop --offline --no-write-lock-file path:. --command blood --db "$OUT/store" build TARGET -o "$OUT/NAME")`, for `nanosync_interop.main:interop` and `nanosync_cli.main:nanosync`. This passed; the initial opaque build failure was not diagnosed. Both binaries were stripped x86-64 dynamic ELF PIE with the glibc 2.44-25 loader. Final build digests: interop `59b1a2e007fb6f5bcbf70412c8067a6c0d7a4a2ae0f7429ec4fd9653478d4003`, CLI `ca95b5af5a9267f3014f6bea30ceb1ba1236524ffa64a875ff1bc1ff53ff083d`.

The strict TypeScript check flagged a test of `queued`, an internal field not in the public `PointStatus`. Removed that test; the public no-running, pause and exact persisted success assertions remain. The first actual runtime then reached the new-folder byte check (`491:20`): the existing oracle tried to read immediately after `points.connect`. Both implementations register the binding and schedule hydration, rather than waiting for it in the connect response. The fixture still requires the binding marker, exact list item and exact hydrated bytes; it now pauses and explicitly syncs the new point, requiring the same remote revision and sequence before reading the file.

Final fixture digest `88c48b68e883231398ba8baf766b33071722dc4fc0ac82299ee738d2b31a8f37`. The final run reused the built artifacts and archived runtime function with only `OUT` redirected. Under bwrap private net/PID/tmp, the strict TypeScript check passed, the child `real-server.ts` exited **0**, and namespace scratch/child cleanup passed. The normal CLI daemon's exact readiness/stop streams, manual publication to the real legacy server, non-null persisted success, unlock and conflicting-key checks, nonempty connect refusal, explicit hydration and ownership/socket teardown all therefore passed. The external wrapper itself exited **1** at `fixture-streams`: it required one stdout line and empty stderr for the entire interop driver, which also executes other reporting fixtures. The discarded streams were not independently classified. This is not a claim that the outer runner passed or that the overall fixture streams matched.

Exact outer runtime: `bwrap --unshare-net --unshare-pid --die-with-parent --new-session --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" --tmpfs /tmp --ro-bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev --clearenv --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin --chdir "$PWD" /usr/bin/timeout --kill-after=5s 270s "$PYTHON" "$OUT/run.py" --runtime "$(readlink /proc/self/ns/net)" "$(readlink /proc/self/ns/pid)"`, with `run.py` copied from the archived runner and the `OUT =` assignment changed to the private build path. Final labels `STRICT_TYPESCRIPT_PASS`, `NAMESPACE_CLEANUP_PASS`, `BLOCKED fixture-streams unknown`. Removed all coordinator build/cache and namespace scratch; no child stream retained. No installed service, system reboot, second legacy daemon run, release artifact or broader end-of-goal regression verification.
