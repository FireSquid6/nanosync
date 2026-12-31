# CLI server port evidence — baseline `fe20891`

This is an opt-in Linux Blood implementation, **not a production/default cutover or a claim of complete job-language parity**. Changes are confined to `blood-client`; no desktop/mobile implementation, goal state, staging, commit or push was performed.

## Changed paths

- `cli/{args,command,help,main,output,prompts,rpc}.blood`: complete command/help/flag dispatch, native server/job routing, no legacy fallback, installed companion lookup and explicit state forwarding.
- `cli/{files,server,provision,jobs,jobs_config,jobs_run}.blood`, `cli/jobs.c`, `cli/native.c`: protected/durable files, owner commands, encrypted creation receipts, local approval/argv runner and native process-group/deadline handling.
- `cli/{args_tests,server_tests,jobs_tests}.blood`, `cli/package.blood`, `package.lock`: native regressions and pinned dependencies.
- `daemon/{foreground_sync,ownership,registration,schedule_file}.blood`: reuse validated binding/registration readers, return values through existing ownership, and expose the same protected/durable file primitives without weakening checks.
- `http/http.blood`, `protocol/canonical_revision.blood`: reuse scoped JSON transport and canonical persisted revision serialization.
- `server-storage/{browser,disk,package,request,server,setup,storage,transport}.{blood,c}` (existing matching files only): reusable owner result API, host/port listener, exact peer trust/Secure cookies, configured capability URL, and baseline owner-init/runtime bootstrap-secret lifecycle. Schema/migration SQL and embedded assets are unchanged.
- `interop/{cli-baseline,cli-matrix,cli-server}.ts`, `interop/cli-help.json`, `interop/{job-fixture,job-process-test}.c`: full CLI oracle, clean-runtime fixtures and synchronized native process tests.
- `README.md`, `server-preview/README.md`, this report: opt-in usage, checks and remaining limitations.

Blood packages `yaml`, `regex`, and `schedule` are locked to upstream `https://github.com/anomalyco/blood.git` revision `f3fc22cb0beab5bef698feaf274a7d472deb61af`. Existing Nix pins and production package/release definitions are unchanged.

## Verification

Final acceptance passed against the final executable, with the legacy executable absent:

| Check | Confirmed result / evidence |
| --- | --- |
| Full `blood test` | **208 passed**, 0 failed/skipped/refused (62 cached); `/tmp/ns-cli-server-tests-final.log` |
| Full `blood check` / `blood lint` | Passed; **0 lint findings**; `/tmp/ns-cli-server-{check,lint}-final.log` |
| Four Blood builds | `nanosync_cli.main`, `nanosync_server_preview.main`, `nanosync_daemon_preview.main`, `nanosync_interop.main`; all passed; `/tmp/ns-cli-server-build-*-final.log` |
| Complete command/flag matrix | **2,551 exact oracle comparisons**: every baseline command/help/group, scoped flags, missing operands, equals forms, duplicate flags and error streams; `/tmp/ns-cli-matrix-final.log` |
| Native server/job/launcher fixture | Passed, including CLI v4-to-v6 upgrade with original ledger/pepper preserved, protected receipt interoperability, active-group approval-change shutdown, exact-peer proxy checks and absent/nonexecutable/installed companion cases; `/tmp/ns-cli-server-fixture-final.log` |
| Clean client + PTY fixtures | Passed enrollment/recovery, two-replica sync, safeguards, service setup, explicit prompts and hidden-input restoration; `/tmp/ns-cli-server-client-final.log` |
| Native process/deadline fixture | Passed ordinary shutdown, pending deadline cancellation, injected independent expiry and grandchild/pipe cleanup; built with `clang -Wall -Wextra -Werror -O2 -pthread -DNANOSYNC_TESTS` |
| Affected real server fixtures | `server-auth.ts`, `server-storage.ts`, `server-admin.ts` all passed; `/tmp/ns-cli-server-{auth,storage,admin}-final.log`. Browser used the existing Nix Chromium, not a rewritten frontend. |
| Core/daemon real fixture | `real-server.ts` passed two-replica sync, unchanged-head optimization and history/layout/hydration/crash recovery; `/tmp/ns-cli-server-real-final.log` |
| Baseline artifacts / source | `server-schema.ts --check`, `admin-assets.ts --check` passed; baseline CLI `main.ts` and `jobs.ts` remain byte-identical to `fe20891` |
| TypeScript fixture check | Passed with strict/noUncheckedIndexedAccess and repository module conventions; `/tmp/ns-cli-server-tscheck-final.log` is empty |
| Repository hygiene | `git diff --check` passed; index remains empty; all 43 changed/new paths are under `blood-client` |

After review caught a vault creation failure at timestamps with trailing-zero fractions, provisioning now emits the protocol's exact `.dddZ` form before signing. A regression covers every millisecond plus sub-millisecond truncation; the final independent gate passed **209 tests**, clean check/lint, all four builds, native deadline tests and the disposable server/job/launcher fixture.

Artifacts: `/tmp/ns-server-cli`, `/tmp/ns-server-preview`, `/tmp/ns-server-daemon`, `/tmp/ns-server-interop`. These are Linux preview entrypoints, not installed production commands.

During final acceptance the supplied Bun store object disappeared. It was restored **at the exact same store path and version** using `nix-store --realise` from `cache.nixos.org`, then protected by a temporary test GC root. No alternate Bun/provider or project dependency/default change was used. The temporary root was removed after acceptance.

Commands use Blood 0.0.23 through `cd blood-client && nix develop path:. --command blood ...`. The TypeScript oracle is `/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`.

The CLI fixture copies the executable outside the checkout, sets PATH to its isolated bin directory, removes secret environment inputs, and points `NANOSYNC_LEGACY_CLI` at a nonexistent executable. Server/admin/approval/provisioning need no Bun, curl, jq, shell or legacy runtime helper. Only deliberately approved jobs and the launcher companion execute a separate benign native fixture; these are the selected applications, not CLI implementation helpers.

The native process test uses explicit pipe readiness and a test-only deadline injection, not sleeps or wall-clock assertions. It verifies ordinary group shutdown, cancellation of a pending deadline, independent deadline expiry while the caller is blocked, leader/grandchild termination, and complete pipe closure. Test-only injection is compiled with `NANOSYNC_TESTS`; it is absent from Blood release builds. Production deadlines use CLOCK_MONOTONIC condition variables and watchers joined before PID reaping/reuse.

The server fixture checks protected password input, no credential overwrite, no bootstrap proof on init, independent proof on run, native aggregate reports, live exact-UUID approval/denial/revocation, refused live provisioning/maintenance, explicit destructive confirmation, cross-version encrypted receipt replay and TypeScript decryption, interrupted-delivery replay, changed/insecure recovery-output refusal, local group-only argv execution, active process-group shutdown on changed YAML, proxy peer authorization/Secure cookies, forwarding-header refusal, a validated CLI metadata upgrade, and installed companion argv/environment forwarding.

## Concrete gaps / limits

1. **Job configuration is not fully baseline-compatible.** The job-only continuation from `3223473` added bounded DST-aware minute matching, narrow Croner syntax normalization and YAML last-key-wins handling. After `d5081d8`, standalone pinned QuickJS-NG libregexp replaces scalar matching: 98 in-budget regexp cases now agree with Bun on UTF-16 width and tested advanced syntax, without a JavaScript application/runtime fallback. After `75ca03d`, a bounded native adapter around the unchanged scheduler pin adds Croner seconds/years/calendar modifiers, local/offset ISO-with-seconds, impossible-date exhaustion and skipped-date behavior; safe scalar YAML keys now coerce and enumerate like JavaScript. After `d0563c8`, cached next-due timers replace cron polling, retaining one pending callback across blocked work without replay and supporting fractional one-shots; ordinary minute-only ISO forms reuse the strict parser. Synchronous I/O latency/clock-jump behavior, timestamp range, broader Date.parse syntax, unsafe/tagged YAML keys and regexp resource limits remain explicit differences. The original verification above predates these continuations; the current timing continuation reran all Blood gates, CLI/probe builds, the disposable CLI/server/job fixture (now including scheduled execution), native deadline tests and affected baseline job tests. See [current differential evidence, engine evaluation and concrete limits](job-configuration-parity.md).
2. **Inherited server-preview limits remain.** Serving is serial HTTP/1.1 with bounded buffers and an 8 MiB object limit, no built-in TLS or abandoned-staging recovery. The CLI reuses that server rather than secretly delegating to TypeScript. Unknown/partial/unsafe state fails closed; a pepper-only directory without initialized metadata is not implicitly completed. Existing canonical baseline deployments and explicit validated metadata upgrades are supported.
3. **Host verification is Linux x86-64 only.** The four builds are CLI, server-preview, daemon-preview and interop entrypoints, not four release-target certifications. ARM/macOS release artifacts, power-loss behavior, native desktop runtime and mobile devices are not certified here.
4. Existing native text/numbered/hidden prompts preserve explicit decisions and stream/secrecy boundaries, not Inquirer's styling/spinners. Shared prompt primitives passed the client PTYs; server-specific interactive selection/deletion flows were not separately PTY-certified. No production default or service activation changed.

Codehygiene was run twice on the touched supported C/TypeScript files using the existing Nix-shell Python/NumPy. It reported remaining dense-line/layout diagnostics in POSIX setup/error-check sequences and scenario assertions; explicit checks were retained rather than hiding errors or adding ceremony to satisfy the early-preview model. This is **not** a codehygiene-clean claim. Blood lint is independently clean, and codehygiene does not support `.blood`. An update notice advertises 0.8.0 (installed 0.5.0); no tool was updated.
