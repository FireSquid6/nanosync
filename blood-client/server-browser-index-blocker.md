# Real-browser queued index follow-up — stopped, documentation only

Next [bounded header candidate from clean `ad524c5`](server-browser-header-candidate-blocker.md) stopped at `FAIL_BUILD` while compiling its queued C test. Candidate archived in ignored cache; no browser run, retry or source/test integration. t41 verification pending.

Subsequent [one-run fixed-phase diagnostic from clean `723ec87`](server-browser-phase-diagnostic.md): cached Chromium launch and actual idle Blood `/admin` commit/exact body passed; after positive guard and old raw checks, the held navigation was observed and parsed, with unchanged classifier deferral for unknown headers. Stopped at held commit; no allowance reconstructed or code integrated. t41 verification pending.

Started clean at `45abc15649476d0af2a167d45e876b25d5afaa88`. `git merge --ff-only origin/blood-rewrite` returned already up to date; no fetch/freshness claim. Read [index evidence](server-egress-index-evidence.md), exact transport parser/classifier and both handoffs, guarded file fixture, browser route/asset implementation, and [cached Chromium administration evidence](server-admin-verification-evidence.md).

## First blocker / disposition

**The attempted guarded real-browser run exited 1 before the required Chromium main-document completion marker. Stopped at that first integration blocker.** The fixture suppressed the exception payload, so this run does not localize the cause to request classification, browser response handling, or another assertion. No successful browser admission or deterministic guarded document proof is claimed.

The existing raw-index checks completed while the positively held file was pending. Safe markers present:

```text
exact embedded 468-byte index/full headers/EOF before and pending file; Host/Origin rejection retained
large-read fixture failed at synchronized queued file + health/capabilities/head/session; details intentionally suppressed
owned scratch removed; fixture runtimes stopped/reaped
```

The attempted browser completion marker was absent. There is **no** browser-main-document headers/body-complete-before-release result, exact released-file/EOF result for this attempt, full-page/assets/bootstrap responsiveness result, or graceful guarded SIGTERM result. Failure cleanup closed the client and killed/reaped the owned server instead of completing the normal release path.

A temporary candidate allowed only the observed extra names on exact `/admin`, with per-name duplicate tracking, empty/control/non-ASCII deferral, fixed semantic values and narrow Connection handling. It retained actual `0 < index size <= 4096`, existing body/query/authority/no-store gates and deferred routes. Native tests passed, but that did not establish actual browser compatibility. **All three candidate source/test files were restored byte-for-byte to HEAD. No code integration or allowance broadening remains.** No retry, diagnosis-driven widening, or remaining runtime regression was attempted after the blocker. The candidate is not retained as an approved patch or reproducible artifact; its build results below are exploratory, not validation of a shipped change.

## Initial header-name measurement

Required cached tools were present: the already-authorized Nix Chromium **159.0.8154.107**, workspace Playwright **1.65.1**, Bun **1.4.2**, and bwrap **0.11.1**. No download/install, proxy, browser-argument workaround, public network or host browser/profile was used.

The **first browser operation** measured the actual initial top-level navigation with a private kernel-loopback HTTP listener. Only sorted request header **names** escaped:

```text
accept
accept-encoding
accept-language
connection
host
sec-ch-ua
sec-ch-ua-mobile
sec-ch-ua-platform
sec-fetch-dest
sec-fetch-mode
sec-fetch-site
sec-fetch-user
upgrade-insecure-requests
user-agent
```

No request header, URL, credential or state values were logged. A separate private synthetic-listener preflight served the unchanged embedded index and withheld every non-index request. `page.goto(..., {waitUntil: 'commit'})` followed by `response.body()` returned exact embedded bytes and emitted `MAIN_DOCUMENT_BODY_EVENT_PASS` without waiting for page load/assets. **That preflight was not the Blood server or the held-file proof.** It cannot substitute for the failed integration run.

## Checks reached before stopping

- Fresh pinned offline C compilation: four standalone fixtures, native and ASan; all eight passed without sanitizer diagnostics in private kernel namespaces. Old cases remained enabled. Exploratory new tests covered the finite navigation set, per-name duplicate/empty/control/non-ASCII cases, unrelated/mutable/semantic fields still deferring, plus existing index boundaries/routes/ownership checks.
- Fresh pinned native Blood: **24 picked/executed/passed, zero failed/skipped/refused**. Preview/CLI entry check passed; scoped lint reported zero findings; both binaries built.
- Private preflight verified distinct kernel net/PID namespaces, only `lo`, empty private `/sys`, and bidirectional real TCP loopback. No interface configuration was needed. Native heap formula stayed **16,889,256 bytes**, plus existing 16 KiB read scratch. Defined global native transport symbols were identical to HEAD.
- Existing real ingress/body/decode/shutdown fixture passed, including lease/listener cleanup.
- The guarded browser preview invocation then failed as described above. **CLI runtime, observer runtime, final TS/assets/hygiene gates were not reached.** No claims for those commands, fresh complete regression coverage, t41 verification, deployment, proxy/TLS, mobile, release or parity gates.

## Exact tool and isolation setup

Commands ran from repository root. Actual owned OUT: `/tmp/ns-browser-index.V0r2Ko`, removed after recording this evidence. Shell helper for native/runtime checks:

```sh
OUT=/tmp/ns-browser-index.V0r2Ko
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
CHROMIUM=/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium
sandbox() {
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s "$@"
}
```

The two browser-only preflights instead used the same bwrap masks with no OUT bind, `HOME=/tmp/home`, private tmpfs and a 90-second outer hang guard. Initial measurement command:

```sh
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" --tmpfs /tmp --tmpfs /sys \
 --proc /proc --dev /dev --clearenv --setenv HOME /tmp/home --setenv PATH /usr/bin:/bin \
 --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 90s "$BUN" -e '
import {createServer} from "node:http";
import {chromium} from "@playwright/test";
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
mkdirSync(process.env.HOME,{recursive:true});
let browser; let names;
const server=createServer((req,res)=>{
 names=req.rawHeaders.filter((_,i)=>i%2===0).map(n=>n.toLowerCase()).sort();
 res.writeHead(200,{"Content-Type":"text/html","Connection":"close"});
 res.end("<!doctype html><title>probe</title>");
});
try {
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 browser=await chromium.launch({headless:true,executablePath:
  "/nix/store/swyvvpx6r2hn4vi0g17bry5sjniafbi9-chromium-159.0.8154.107/bin/chromium"});
 const page=await browser.newPage();
 const response=await page.goto(`http://127.0.0.1:${server.address().port}/admin`,{waitUntil:"commit"});
 assert(response && response.status()===200); await response.body();
 assert(names); console.log(names.join("\n"));
} catch {console.log("HEADER_MEASUREMENT_BLOCKED");process.exitCode=1;}
finally {await browser?.close(); await new Promise(r=>server.close(r));}
'
```

Build commands executed against the subsequently discarded candidate (no CPU/target override):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
git show 45abc15:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
 set -eu
 blood --version; clang --version
 for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
  for variant in native asan; do
   flags=""; if [ "$variant" = asan ]; then flags="-fsanitize=address -fno-omit-frame-pointer"; fi
   clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs \
    -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture-$variant"
  done
 done
 for guard in server-ingress-recv server-queued-health server-egress-observer; do
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC "interop/$guard.c" -ldl -o "$1/$guard.so"
 done
 for version in before after; do
  source="$1/transport-before.c"; if [ "$version" = after ]; then source=server-storage/transport.c; fi
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -Iserver-storage -c "$source" -o "$1/transport-$version.o"
  nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
 done
 blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
 blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
 blood --db "$1/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood
 blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
 blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT") > "$OUT/build.log" 2>&1
diff -u "$OUT/symbols-before" "$OUT/symbols-after"
for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
 for variant in native asan; do sandbox "$OUT/$fixture-$variant"; done
done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/server-ingress-recv.so"
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" \
 NS_TEST_INDEX_CHROMIUM="$CHROMIUM" "$BUN" blood-client/interop/server-large-read.ts \
 "$OUT/server-preview" > "$OUT/guarded.log" 2>&1
# Last command returned 1. Remaining planned commands were not executed.
```

Build/runtime child logs stayed in owned scratch; only fixed safe markers were extracted. No raw exception or browser tracing was published. Scratch logs were deleted, not preserved as diagnostic state.

## ABI and cleanup

Linux `7.0.0-48-generic`, x86_64. Blood **0.0.23**, `304e45c1`, store vintage `ce5d0f30`; pinned Clang **21.1.8**. Both discarded candidate binaries were stripped dynamic ELF64 x86-64 PIE, GNU/Linux **3.10.0** ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Dependencies observed with `ldd`: glibc **2.44-25**, llhttp **9.4.3**, OpenSSL **3.5.8**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2**. Preview imported `poll@GLIBC_2.2.5`, `__poll_chk@GLIBC_2.16`, `send@GLIBC_2.2.5`; the guard was unchanged. Not a portability/platform-floor claim.

For attribution only, discarded candidate SHA-256 digests (`sha256sum "$OUT/server-preview" "$OUT/nanosync"`):

- Preview: `7577e09462bac20457d44e2f8ec209973fca42a13157edf682c09ecf801dddd2`
- CLI: `f84d51544aa64634974d84b126bbc0193b7f2b44cec42aaf7131ba5cfece84c1`

ABI commands: `uname -srmo`, `file "$OUT/server-preview" "$OUT/nanosync"`, `readelf -l "$OUT/server-preview" | grep interpreter`, `ldd "$OUT/server-preview"`, `nm -D "$OUT/server-preview" | grep -E 'poll|send'`. Cached Bun/Playwright and bwrap versions were queried directly.

Candidate restoration:

```sh
git restore -- blood-client/server-storage/transport.c blood-client/interop/server-queued-test.c blood-client/interop/server-queued-health.ts
```

Owned namespaces exited; PID namespace teardown removes remaining browser descendants/listeners and private tmp/HOME state. The fixture reported scratch removal and child reaping. An exact-owned-binary process probe found no survivors. OUT/store/builds/logs/HOME/scripts were removed and absence checked. No agents, goals, staging, commits, pushes, dependency/default/pin/host-service/Linux-desktop/mobile/release changes. Only this blocker evidence and its index-evidence link remain. t41 independently reran the documented isolated names-only measurement: exact same 14 names, exit 0, empty stderr and owned wrapper removed. The discarded guarded candidate was not rerun; no root cause is inferred. The original classifier still defers real Chromium's extra index headers; the follow-up is **blocked**, not complete.
