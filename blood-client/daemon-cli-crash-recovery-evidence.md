# Installed normal CLI automatic service recovery — clean 986e651

**PASS: one isolated implementing guest invocation and one independent
coordinator replay, with no retries.** Started from clean `986e651`. The
coordinator applied only the verified fixture patch.
Private evidence root: `.cache/daemon-cli-recovery-986e651/` (0700).

## Handoff/checklist

- [x] Read `daemon-cli-login-evidence.md`, two-login evidence, existing standalone
  `daemon-service-vm.py`/daemon README SIGKILL proof and cached closure preflights.
- [x] Fresh optimized generic ordinary CLI from this checkout; private compiler
  store/copied package cache, read-only host/checkout, private `/tmp/compiler`,
  PID/network namespace, corrected private TMPDIR. No daemon/compiler service.
- [x] Exact offline dry-runs reviewed before builds; no fetchers/package builds.
- [x] Two real agetty/login PAM/logind tty sessions, no direct manager activation,
  fake bus/manager, linger, guest reboot or host service/PAM operation.
- [x] CLI-generated untouched unit; enable only/inactive first login; full natural
  logout barrier; second-login automatic start. One manager-directed main-PID
  SIGKILL; automatic `Restart=on-failure`, unmodified `RestartSec=5`.
- [x] Actual manager MainPID/NRestarts, dead PID, stale lease/socket identities,
  refused stale socket, replacement lease/proc start ticks, listener SO_PEERCRED,
  exact exe/argv/UID/cgroup, raw HTTP status RPC and ordinary CLI status before/after.
- [x] Graceful stop exit 0, human success output, disable, unit/reload/client/private
  prefix removal; second full natural logout and absent sessions/manager/runtime/
  bus/IPC; same boot ID throughout; owned QEMU group reaped and images removed.
- [x] AST/import/host-refusal selfchecks, narrow offline hygiene, evidence selfcheck,
  `git apply --check fixture.patch`, `git diff --check`. No broad tests or second VM.
- [x] Independent verification: checked the worker hash inventory, replayed the exact closure in fresh scratch, and ran the same verifier. Both genuine logins, one automatic restart, exact status before/after, poweroff and cleanup passed. No rebuild, preview rerun or overall gate closure.

`draft/` contains exact tested fixtures (Nix uses the absolute checkout flake only
for scratch evaluation of the unchanged pinned input). `handoff/` has identical
Python/helper bytes and restores only the original relative flake lookup in Nix.
`fixture.patch` applies to tracked `interop/daemon-login-vm.{nix,py}`; the helper
is unchanged. New `serviceRecovery ? false` requires `normalCli = true` and adds
only the explicit `service-recovery` guest argument. Both existing modes/defaults
keep their invocation and readiness semantics. No runtime/dependency/pin changes.
Do not copy the scratch absolute flake lookup into the repository.

## Observed guest evidence

Boot ID `e8b6e9c7-87b1-46dc-abb7-28b725026a32` before both logins, recovery and
final pass. First session **1**, leader **704**, manager **754**; generated unit
inode **232**, UID 1000/mode 0600, enable only with MainPID=0, no IPC/client state
before creating the empty private client root. First full logout barrier passed.
Second session **3**, leader **833**, manager **838**, same unit inode.

Private installed executable `/home/verifier/private %$/bin/nanosync`; client path
includes space, percent, dollar, double quote, backslash and apostrophe. Exact
escaped ExecStart and actual `client daemon --client-dir <path>` argv checked.
No executed daemon start/restart/`enable --now`; the generator's printed advice
was not executed. Only root controller starts were the two test gettys.

Autostart PID **849**, owner **849:10896**, invocation
`ec922bd5aa2843028036987eb2007da4`, NRestarts **0**. Before kill:
HTTP 200 `{"ok":true,"result":{"points":[]}}`, ordinary copied CLI
`client status --client-dir <path> --json` exit 0 with exactly
`{"ok":true,"code":"OK","data":{"points":[]}}`, listener peer `(849,1000,100)`.

Exactly `systemctl --user kill --kill-whom=main --signal=SIGKILL nanosync.service`.
Journal-driven manager barrier observed MainPID **0**, SubState **auto-restart**,
ExecMainCode **2**, ExecMainStatus **9**, Result **signal**, NRestarts **0**, and
`/proc/849` absent. Unchanged dead lease and socket inodes/contents remained;
socket connection refused. Held read-only/O_PATH descriptors prevent inode reuse
from masquerading as replacement. The fixture does not unlink or synthesize stale
state, change restart policy, or use a foreground/manual-restart substitute.

Automatic replacement **874**, owner **874:11667**, invocation
`35c6fcbe49394516984da58276485b15`, distinct owner/socket inodes. MainPID **874**,
active/running, NRestarts **1**. Same raw HTTP and ordinary CLI success envelopes;
listener peer `(874,1000,100)`; exact executable/argv/UID/cgroup and lease start ticks
match. Same user manager **838**, boot ID and generated unit bytes/inode.
No elapsed-time success assertion or sleep: readiness consumes journal records,
manager properties, actual listener credentials, lease and RPC. If the stale-state
window is missed on a future loaded run, the verifier fails at the explicit
replacement-before-stale-barrier assertion, rather than claiming recovery proof.

Graceful stop: inactive, ExecMainStatus=0, Result=success, PID/owner/socket absent;
exact human output `Client daemon`, `Stopped: true`. Disable reports disabled;
unit removed, reload MainPID=0; client and private executable/prefix removed.
Second full logout barrier passed, then `DAEMON_LOGIN_VM_PASS` and
`reboot: Power down` (poweroff, not reboot). No runtime directory, bus, linger,
session, user manager or daemon IPC survived the guest barriers.

## Cached preflights, exact commands and closure

Nix **2.35.6**, GitHub nixpkgs revision
`c59305bab2065cfecc4944690d9eedbb56f3a9fa`, unchanged project locks.
Shell plan: **1** local environment-export derivation / **10** cached boundary
DRVs. Recovery plan: **11** local config/copy/closure DRVs / **176** cached boundary
DRVs. Original tracked preview plan: **10** local config/closure DRVs / **172**
cached boundary DRVs, reviewed but **not built or booted**. Every plan: zero
missing boundary outputs, no fetch list. Complete derivations, builders, source
existence/output-hash checks, command bodies and reviews retained in
`{shell,normal,prior}/`. Only reviewed text/symlink, binary copy and closure metadata
builders admitted; no compiler/bootstrap/source-fetch package derivations.

From repository root (preparation used umask 077 and fresh directories):

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
R=.cache/daemon-cli-recovery-986e651
$NIX build --dry-run --offline --no-write-lock-file \
  path:./blood-client#devShells.x86_64-linux.default > "$R/shell/nix-dry-run.log" 2>&1
python3 "$R/check-dry-run.py" shell
# Read shell/dry-run-review.json before allowing this exact reviewed build:
bash "$R/build.sh"
$NIX build --dry-run --offline --no-write-lock-file --impure \
  --file "$R/draft/daemon-login-vm.nix" --argstr binary "$PWD/$R/nanosync" \
  --arg normalCli true --arg serviceRecovery true > "$R/normal/nix-dry-run.log" 2>&1
python3 "$R/check-dry-run.py" normal
$NIX build --dry-run --offline --no-write-lock-file --impure \
  --file blood-client/interop/daemon-login-vm.nix \
  --argstr binary "$PWD/.cache/daemon-login-two-vm/daemon-preview" \
  > "$R/prior/nix-dry-run.log" 2>&1
python3 "$R/check-dry-run.py" prior
# Review complete normal/prior derivations and proposed launcher before build:
$NIX build --offline --no-write-lock-file --impure \
  --file "$R/draft/daemon-login-vm.nix" --argstr binary "$PWD/$R/nanosync" \
  --arg normalCli true --arg serviceRecovery true --out-link "$R/result" \
  > "$R/nix-build.log" 2>&1
# Exact launcher/proposed launcher, copied binary and fixture equality checked.
python3 "$R/run.py"                     # THE ONLY guest invocation
python3 "$R/verify.py" > "$R/verification.json"
git apply --check "$R/fixture.patch"    # no application/integration
```

`build.sh` retains the exact compiler command, env, scratch creation and EXIT
cleanup (not a reconstructed command). Core command inside the namespace:
`blood --db /tmp/compiler/store build nanosync_cli.main -o /tmp/compiler/nanosync`,
with BLOOD_CPU=generic, BLOOD_OFFLINE=1, BLOOD_DAEMON=0 and copied package cache.
`bwrap --unshare-net --unshare-pid --die-with-parent --new-session --ro-bind / /`
plus private `/tmp`, owned scratch mounted at `/tmp/compiler`, TMPDIR=/tmp,
private proc/dev. Explicit network-namespace inequality asserted. All compiler
writes are private; cache fallback messages target private `/tmp/blood-cache-1000`,
not host caches. Successful build scratch/store/cache removed and absence checked.
Host Nix evaluation/build preparation is offline/cached-boundary-reviewed, not
kernel-network-isolated; no public networking/fetcher was launched.

Executed VM closure: `/nix/store/9bjqy702vf5bm1icqvkvnmig14359v4g-nixos-vm`.
Launcher is byte-identical to reviewed `launcher-preflight.sh`: `-nic none`, no
host store/shares/certificates/virtiofs exports/persistent disk; copied read-only
EROFS closure, tmpfs root/home/state. Guest Nix disabled. NixOS 26.11pre-git,
Linux 6.18.54, systemd 261.3, Python 3.14.7, QEMU 11.1.1. KVM permission denied;
unmodified `kvm:tcg` fallback used TCG, no host permission change.

## Artifact ABI, cleanup and limitations

Fresh CLI SHA-256:
`f39ece8099fc31056068f40877a92851f1d1347a86fc565241f95a985aaa66da`.
Blood **0.0.23** `#304e45c1`, store vintage `#ce5d0f30`; Clang **21.1.8**,
x86_64-unknown-linux-gnu. `abi.txt` retains exact `file`/`readelf -h -l -d -n`:
Linux x86-64 ELF64 little-endian PIE, System V ABI 0, x86-64-baseline ISA,
GNU/Linux ABI 3.10.0; interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
NEEDED: libm.so.6, libllhttp.so.9.4, libpthread.so.0, libcrypto.so.3,
libsqlite3.so, libcurl.so.4, libunistring.so.5, libc.so.6.
Exact RUNPATH in `abi.txt`, including checkout `outputs/out/lib` (not shared into
guest), Nix llhttp 9.4.3, SQLite 3.53.3, curl 8.22.0, OpenSSL 3.5.8,
libunistring 1.4.2, glibc 2.44-25 and GCC 16.2.0 paths. No patching or portable/
minimum supported CPU/distro ABI claim.

Runner PID/QEMU **2396215**, exit **0**, no hang guard fired. Owned new process
group, stdin DEVNULL, exact minimal PATH/HOME/TMPDIR/USE_TMPDIR/QEMU_OPTS env.
540-second wait is only a hang guard under the 600-second tool guard. Finally
kills/reaps only its owned group, scans `/proc` for that group and removes its
0700 runtime (including store.img/xchg and empty launcher temp). `cleanup.json`:
remaining_process_group=[], runtime_absent=true, launcher_absent=true; current
`verify.py` rechecks these plus no owned binary/runner process, build scratch or
root image. No external writable disk was created. Before coordinator verification: scripts, binary and closure
link are retained inert for t41, not installed profiles/services.

Narrow hygiene used cached Python env and only draft login Python; exit 0,
duplicate before/after assertion and layout/dense-line findings retained to keep
exact passed bytes (no post-pass refactor). Preview tool 0.8.0 available vs 0.5.0;
no update/install. `sha256.txt` covers evidence, scripts, fixtures and logs.
No broad tests, original preview or prior normal-CLI guest rerun, mobile/desktop,
host service/PAM, public network, dependencies/pins, agents/goals, commits/pushes
during the worker run. The coordinator removed its temporary replay directory and the worker’s copied executable, closure symlink and guest console capture after verification; original hashes and safe proof metadata remain. No supported distribution/release/reboot/linger/parity closure.
