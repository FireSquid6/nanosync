# Bounded server administration verification at `317fd0b`

## Scope and starting state

Started clean at `317fd0b5968db8a87b5f8d25bde9b0f223b656bc`, equal to locally recorded `origin/blood-rewrite`. `git merge --ff-only origin/blood-rewrite` reported `Already up to date.` No fetch or remote-freshness claim. No public network, real accounts, agents launched, goals, staging, commit or push. **t41 independently rebuilt the identical preview ELF and reran the unchanged fixture to completion.** The coordinator independently verified private loopback bind/connect/accept and instructed continuation after the historical preflight below.

Read the [preview README](server-preview/README.md), [historical CLI server/browser evidence](cli-server-evidence.md), server checklist, prior isolated large-read commands, pinned development shell and all of unchanged `interop/server-admin.ts`. No product/test/configuration/pin or expectation changes. Existing benign refusal assertions only; no additional security experiments. Only this evidence and its server-checklist link change.

## Realized results

**Fresh pinned offline preview build passed. The unchanged documented `server-admin.ts` ran exactly once and exited 0**, using the README's optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` route to existing Nix Chromium. No browser arguments or sandbox workarounds were added. Runtime had a private network/PID namespace, private temporary HOME/tmp, cleared inherited environment, read-only checkout and no host browser/profile.

Only these fixed runtime labels were emitted, after capturing child output in memory:

```text
BUILD_PASS
FIXTURE_JOBS_PASS
FIXTURE_MAINTENANCE_9MIB_PASS
FIXTURE_COMPLETE_PASS
FIXTURE_EXIT_0
NAMESPACE_EXIT_0
TEARDOWN_OWNED_OUTPUT_REMOVED
```

The success labels correspond to the fixture's existing assertions, not new tests:

- Real unchanged embedded frontend: deep link/refresh, owner login, runtime cookie/session checks, encrypted local creation receipt, recovery acknowledgement, lost-response replay, approval/denial/revocation, rename, exact-name/password-confirmed deletion, activity, mobile overflow, destructive-focus behavior, logout and restart.
- Byte-exact embedded assets and expected headers; existing disabled-route, Origin/CSRF/authority-separation and bounded refusal cases, admission/lockout/restart assertions.
- Existing authenticated job validation, group isolation/takeover, queue, revocation, deleted-vault and restart checks. Unchanged baseline local runner executes only disposable benign argv jobs, including injected-timeout shutdown and approval/group refusals.
- Baseline-equal maintenance aggregates, read-only GC, missing/corrupt repair, unchanged migration ledger and **HTTP 200 plus exact full bytes for the `9 * 1024 * 1024 + 108` byte opaque manifest frame**. This is framing/checksum/read evidence, not large-manifest decryption or general large-transfer compatibility.
- Existing deletion cleanup/retry assertions retain outside/unrelated disposable sentinel data.

This is the preview executable, not normal CLI/frontend deployment certification. No schema/assets standalone check, native suite, broad client suite, load, TLS/proxy, service or release matrix was run.

## Versions and ABI

| Component | Observed result |
| --- | --- |
| Host | Linux `7.0.0-48-generic`, x86_64 GNU/Linux; host glibc **2.43** |
| Blood | `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood`: **0.0.23**, `304e45c1`, store vintage `ce5d0f30` |
| Bun | `/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`: **1.4.2** |
| Nix / compiler | Nix **2.35.6**; pinned shell Clang **21.1.8**, target `x86_64-unknown-linux-gnu`, POSIX threads |
| Playwright | Existing workspace `@playwright/test` **1.65.1** |
| Browser actually used | `/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium`: **159.0.8154.107** |
| Default browser not used | Playwright expects revision **1255**, browser **159.0.8154.6**; its default cached executable is absent. Older cached revisions were not substituted. README's explicit optional Nix executable was used. |
| Isolation tools | bubblewrap **0.11.1**; unshare from util-linux **2.41.3** |
| Fresh preview ABI | Stripped dynamic ELF64 PIE, x86-64, SYSV, GNU/Linux **3.10.0** ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2` |
| Preview dependencies observed | glibc **2.44-25** (libc/dl/pthread/m), llhttp **9.4.3**, OpenSSL libcrypto **3.5.8**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2** |
| Preview SHA-256 | `dd004d5ef6511b3035d69aebd874cb48410bc710369a11c1c7ac6d26a17d3b72` |

No CPU/target override, installation, restoration, update or download. This Nix-backed host run does not certify portable artifacts or a supported CPU/libc/platform floor.

## Commands

From repository root. Two fresh offline builds used owned OUT directories `/tmp/ns-admin-verify.5WAf3t` and `/tmp/ns-admin-verify.beRtJp`; both produced the digest above and were removed. The first namespace command failed before starting Bun because masking `/home` also hid the checkout; the successful command below restores only the checkout read-only. This was sandbox path setup, not a browser/fixture failure or rerun. No fixture expectations or browser arguments changed. The outer 240-second timeout is a safety guard, not a correctness assertion.

```sh
set -eu
OUT=$(mktemp -d /tmp/ns-admin-verify.XXXXXX)
chmod 700 "$OUT"
trap 'rm -rf -- "$OUT"; test ! -e "$OUT" && printf "TEARDOWN_OWNED_OUTPUT_REMOVED\n"' EXIT
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
if (cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/nanosync-server-preview") >"$OUT/build.log" 2>&1; then printf 'BUILD_PASS\n'; else printf 'BUILD_BLOCKED\n'; exit 1; fi
sha256sum "$OUT/nanosync-server-preview"
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --clearenv --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
 --setenv PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH /nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium \
 --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 240s \
 /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun -e '
const child=Bun.spawn([process.execPath,"blood-client/interop/server-admin.ts",process.argv[1]],{stdin:"ignore",stdout:"pipe",stderr:"pipe"});
const [code,out,err]=await Promise.all([child.exited,new Response(child.stdout).text(),new Response(child.stderr).text()]);
const labels=[
["server-admin jobs: unchanged local approval/argv/group/timeout runner passed","FIXTURE_JOBS_PASS"],
["server-admin maintenance: baseline-equal reports, read-only GC, missing/corrupt repair, streaming 9MiB integrity and unchanged ledger passed","FIXTURE_MAINTENANCE_9MIB_PASS"],
["server-admin: authenticated maintenance, opt-in byte-exact assets, real browser encrypted receipt/replay, approval/denial/revocation, rename/confirmed deletion/activity, session separation/logout/restart, bounded isolated volatile jobs passed","FIXTURE_COMPLETE_PASS"]];
for(const [text,label] of labels)if(out.split("\n").includes(text))console.log(label);
console.log(code===0?"FIXTURE_EXIT_0":"FIXTURE_BLOCKED");
if(code!==0){
for(const [text,label] of [["browserType.launch","BLOCKER_BROWSER_LAUNCH"],["Operation not permitted","DIAGNOSTIC_OPERATION_NOT_PERMITTED"],["No usable sandbox","DIAGNOSTIC_NO_USABLE_SANDBOX"],["error while loading shared libraries","DIAGNOSTIC_MISSING_SHARED_LIBRARY"],["Executable doesn","DIAGNOSTIC_EXECUTABLE_MISSING"],["Target page, context or browser has been closed","DIAGNOSTIC_BROWSER_CLOSED"]])if(err.includes(text))console.log(label);
const match=err.match(/server-admin\.ts:(\d+):(\d+)/);if(match)console.log("FIXTURE_SOURCE_LINE_"+match[1]);
}
process.exit(code===0?0:1);
' "$OUT/nanosync-server-preview"
printf 'NAMESPACE_EXIT_0\n'
```

ABI/version commands also executed:

```sh
uname -srmo
getconf GNU_LIBC_VERSION
blood --version
/nix/var/nix/profiles/default/bin/nix --version
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun --version
/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium --version
file "$OUT/nanosync-server-preview"
readelf -l "$OUT/nanosync-server-preview" | grep interpreter
ldd "$OUT/nanosync-server-preview"
(cd blood-client && nix develop --offline path:. --command clang --version)
```

## Historical preflight — superseded interpretation

Initial namespace-only `bwrap ... /bin/true` exited 0. The following explicit interface-configuration probes returned `RTNETLINK answers: Operation not permitted`:

```sh
/usr/bin/bwrap --unshare-user --unshare-net --unshare-pid \
 --die-with-parent --new-session --ro-bind / / \
 --tmpfs /home --tmpfs /tmp --proc /proc --dev /dev \
 --clearenv --setenv PATH /usr/bin:/bin /bin/sh -ec \
 'ip link set lo up; ip -brief address show lo'
/usr/bin/bwrap --unshare-user --unshare-net --unshare-pid \
 --cap-add CAP_NET_ADMIN --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --tmpfs /tmp --proc /proc --dev /dev \
 --clearenv --setenv PATH /usr/bin:/bin /bin/sh -ec \
 'ip link set lo up; exec setpriv --bounding-set=-all /bin/sh -ec "ip -brief address show lo; grep Cap /proc/self/status"'
```

`setpriv` was never reached. **The original inference that this blocked usable private loopback was incorrect.** Coordinator t41 independently verified bind/connect/accept with standard `bwrap --unshare-net --unshare-pid`, without explicit user-namespace, interface or capability changes. The successful fixture run above confirms usable private loopback in that setup. No host interface/settings or browser sandbox options were changed.

## Secrecy, cleanup and remaining gates

Child stdout/stderr stayed in wrapper memory; only fixed labels escaped. No raw browser traces, credentials, profiles, downloaded recovery delivery, server/client databases or screenshot were copied out. The unchanged fixture writes `/tmp/nanosync-server-admin-browser.png`; it existed only in private namespace tmpfs and disappeared at namespace exit. It was neither inspected nor retained, so no screenshot/visual-review claim.

The fixture's awaited server stops, browser/context close and scratch removal completed on exit 0. Namespace teardown additionally removes its remaining PIDs/listeners and all private HOME/tmp state. Both owned build/store/log directories were removed with absence checks. No fixture output or private state remains for independent review; safe labels, versions, digest and commands are retained here.

`git diff --check`, fixture/product unchanged checks, empty-index check and evidence-link existence checks pass. The coordinator rerun checked all three exact completion labels, discarded raw child output and removed its own build directory. All browser deployment, TLS/proxy, compatibility, sustained-operation, object-transfer and release/cutover gates remain open. This bounded success does not authorize replacing the default server.
