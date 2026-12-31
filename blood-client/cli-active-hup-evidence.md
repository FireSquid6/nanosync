# Active hidden-prompt input withdrawal — `fe444db`

**Characterized, not parity-closed. Product decision needed; defaults unchanged.**
Started clean at `fe444dba4ad75c9ebb49a5c031b5c76896999fa1`.
Only this report and `interop/cli-active-hup.py` are added. No product, oracle,
lockfile, dependency, host, goal, agent, commit or push changes. Existing offline
workspace dependencies were preserved. The coordinator independently verified source, ELF and runner hashes and ran the final four-case replay once. Its trace checker confirmed both kernel calibration modes, the distinct runtime read outcomes, zero application socket operations and no surviving traced children.

## Focused result

Normal built/copied Blood CLI versus pinned Bun legacy, both human and `--json`:

| Implementation | Actual input operation observed | Completion / diagnostic |
| --- | --- | --- |
| Blood, both modes | Pending `read(0, ..., 1)` returns **−1 EIO** | Normal **exit 2**, `OPERATION_FAILED`, `Could not read terminal input.` |
| Bun, both modes | Input duplicate **fd 9** reads **0 bytes**; subsequent stdin terminal-restoration ioctl returns **EIO** | **No observed completion** before the 5-second observation guard. Stderr: `error: setRawMode failed with errno: 5`, with the exact pinned runtime source/stack diagnostic asserted. |

Blood human complete output is exactly:

```text
Owner password: \r\nError [OPERATION_FAILED]: Could not read terminal input.\r\n
```

It is on stdout; stderr is empty. Blood JSON stdout is empty; stderr is exactly:

```text
Owner password: \r\n{"ok":false,"code":"OPERATION_FAILED","message":"Could not read terminal input.","exitCode":2}\r\n
```

Bun's post-withdrawal stdout is empty in both modes. Its diagnostic is on stderr
in **both** modes, not a normal CLI error envelope. The fixture strips ANSI CSI
and normalizes CRLF to LF, then asserts the **entire** diagnostic against
`BUN_DIAGNOSTIC`, including `node:tty:32:42`, `_setRawMode`, `close`, `ontermend`,
`emit`, and `endReadableNT` frames. The safe summary prints only the error line;
no raw prompt capture is retained. Post-withdrawal output was 719 terminal bytes.

Blood waitid is `CLD_EXITED=1`, status **2**, with no guard. Bun's reported CLI
exit is **null**, not zero or 130. Its guard triggers **cleanup only**: direct
SIGKILL, `CLD_KILLED=2`, status **9**, Python cleanup returncode **−9**. This is
neither a passing completion nor proof of an indefinite hang. No signal is
translated into a CLI error. No parity is inferred from noncompletion.

## Terminal and kernel boundary

Each command is the ordinary `server --server-dir <empty-owned-dir> init [--json]`.
No helper entry, altered oracle, preload, noninteractive flag or credential source.
No input bytes at all: neither Ctrl-D, Ctrl-C, newline nor password. This stops
at the **first owner-password prompt**, before any synthetic owner can be set up.

Four distinct real PTYs serve stdin, stdout, stderr and controlling tty. Child
`setsid` + `TIOCSCTTY` assigns **only the fourth slave** as controlling tty, with
foreground group checked through `/dev/tty`; fd 0/1/2 are verified terminals with
distinct device identities. Popen closes unpassed descriptors. Parent alone owns
the input master. Output masters and the independent controlling master stay
open throughout observation and cleanup. Closing the input master therefore
neither withdraws the controlling terminal nor destroys diagnostic output.
The trace contains **no SIGHUP**. Full output/control termios snapshots remain
unchanged. The withdrawn input's `tcgetattr` actually returns EIO; restoration
there is **unobservable**, not claimed successful or silently repaired.

Withdrawal waits for the real `Owner password` label **and** ECHO/ECHONL off,
with native canonical mode / Bun raw mode positively observed. Both have VMIN 1.
The fixture also snapshots matching input descriptor device identities through
private `/proc`; Bun fd 9 matches stdin. No guessed startup sleep is used.
Pidfd/select drives completion observation; deadlines are hang guards only.

A separate forked kernel calibration, for **canonical and raw VMIN=1**, confirms
a pending slave read through `/proc/<pid>/syscall` before closing the sole
master. On this Linux x86-64 kernel **7.0.0-48-generic**, each pending read gets
**EIO**, the next read gets **zero**, poll reports **25 = IN|ERR|HUP**, and
`tcgetattr` gets EIO. Reverse-end calibration (close slave, read master) gets
**EIO**, not EOF. These are distinct operations, not interchangeable meanings
of “hangup”. The CLI observations themselves are additionally checked in
payload-free strace: raw read/ioctl arguments/results, no read buffer decoding,
write tracing, exec/environment or terminal payloads. Blood's EIO is not called
a zero read; Bun's zero read is not called an input-read EIO. The later Bun
restoration EIO is separate.

The zero-read branch of Blood's C helper maps zero to generic interruption;
negative EIO maps to `OPERATION_FAILED` through `prompts.blood`. This run exercises
the latter. It does **not** prove Blood active zero-read parity or replace the
already-EOF pipe / raw Ctrl-D evidence. Bun's different raw/async path observes
zero and fails restoration. Matching its bounded noncompletion would not be a
justified root fix. **Choose an explicit active EOF/hangup product contract
before changing defaults**; no workaround, indefinite wait or signal emulation
was added.

## Isolation, artifacts and commands

Private retained OUT: `/tmp/ns-cli-active-hup.YmUsnH` (0700). Network-disabled,
offline pinned build, separate compiler DB/package cache and HOME/XDG. Runtime
uses `bwrap --unshare-all --die-with-parent --new-session --clearenv`, private
net/PID/proc/dev/tmp, only the 49 verified Nix closure paths, read-only packages/
node_modules/fixture and input ELF. No host HOME/tmp/etc, writable checkout or
Nix socket is exposed. Inside, the fixture copies the normal ELF to an installed
prefix with spaces and runs outside the checkout with disposable HOME/all XDG,
PATH containing only that prefix and absent legacy fallback. All four server
directories, HOME/XDG/CWD stay empty; copied prefix inventory stays unchanged.
No credentials, credential files, server/listener/daemon, auth or real state.

Tools: Blood **0.0.23 #304e45c1**, store **ce5d0f30**; Bun **1.4.2**;
pinned Python **3.14.7**, existing host bwrap/strace. No tools were installed.
Build from checkout root (fresh OUT on reproduction):

```sh
umask 077
OUT=$(mktemp -d /tmp/ns-cli-active-hup.XXXXXX)
mkdir "$OUT"/{home,config,cache,data,state,runtime}
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/pkg-cache"
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
(cd blood-client && BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic BLOOD_PKG_CACHE="$OUT/pkg-cache" \
 /usr/bin/bwrap --unshare-net --die-with-parent --ro-bind / / --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --setenv HOME "$OUT/home" --setenv XDG_CONFIG_HOME "$OUT/config" --setenv XDG_CACHE_HOME "$OUT/cache" \
 --setenv XDG_DATA_HOME "$OUT/data" --setenv XDG_STATE_HOME "$OUT/state" --setenv XDG_RUNTIME_DIR "$OUT/runtime" \
 -- nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
```

Retained `run.sh` contains the exact minimal-closure runtime command, 180-second
outer guard and raw read/ioctl plus socket trace selectors. `verify.py` checks all
four observations, calibrations, native pending EIO results, Bun input fd 9 zero
reads and restoration EIO, no SIGHUP, empty outer stderr, no live traced owned PID,
and socket activity limited to **seven namespace-setup operations by bwrap**
(two sockets, bind, two loopback netlink send/receive pairs); no application socket
operation. Those setup netlink messages contain no application data.

```sh
# Successful focused author check and evidence checker:
bash /tmp/ns-cli-active-hup.YmUsnH/run.sh worker
# Next: t41 independently runs exactly once; not run/claimed by this author:
bash /tmp/ns-cli-active-hup.YmUsnH/run.sh t41
```

The final author fixture run completed all four observations; its checker initially
had stale zero-EOF / exit-130 expectations, then a three-call rather than seven-call
bwrap socket expectation. Corrected checker passes against the retained trace.
Earlier harness-development attempts stopped safely at calibration/stream guards:
initial calibration wrongly expected pending zero; Bun's runtime diagnostic was
initially unexpected on human stderr, then on JSON's prompt stderr. These are
**not acceptance runs or extra parity passes**. All children were reaped. Final
post-run edits only wrap layout and clarify a failure label / equivalent argument
construction; final fixture AST and scoped hygiene ran, with two remaining dense
matrix-summary lines retained. Hygiene 0.5.0 advertises 0.8.0; no update.

ELF SHA-256:
`d3708bf76eb648b7a1db3e22a42692bdba133c314e77e7a7d46d10afd2e7e612`.
Final fixture SHA-256:
`f83ac914bb8fa5ecdc446d75393bb8c4ceb5d632a733124b1bc7f9831925b38b`.
`abi.log` has file/readelf/ldd: stripped dynamic x86-64 PIE, baseline ISA note,
GNU/Linux 3.10 annotation, direct GLIBC symbols through **2.42**, Nix glibc
2.44-25 loader. All dependencies resolved. Checkout output-lib RUNPATH is absent
inside runtime. **Nix-host copied preview, not a portable/release ABI claim.**

Owned application scratch is removed before namespace exit; tmpfs dies with it.
Compiler DB/cache/HOME/XDG removed after collection; only inactive ELF, runner,
checker, build/ABI/closure/hash/hygiene metadata and safe summaries/traces remain
in OUT for verification. After the coordinator replay, only safe metadata and the replay scripts were copied to ignored `.cache/cli-active-hup-fe444db/` on minibox-one; the owned OUT, executable and raw traces were removed. To reproduce there, rebuild the executable into fresh OUT as above, copy `run.sh`, `verify.py` and `runtime-closure` from that cache into OUT, then run `bash "$OUT/run.sh" replay`.
No broad suites, Blood tests/check/lint (no Blood change), other prompt modes,
installed release, other platforms or mobile checks. No broader CLI gate closes.
