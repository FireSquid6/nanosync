# Full parity checklist

Compare the Blood rewrite against [`fe20891`](parity-baseline.md) and the documented user workflows. This checklist starts from `1518f78`. An unchecked item may be missing, narrower than the old version, or implemented but not yet verified in a supported release environment. Existing preview evidence counts for the behavior it actually exercised; it does not count as a production or physical-device pass.

**Done means:** the supported workflow works with the Blood implementation through the normal entry point, preserves compatible state and observable behavior, and has reproducible evidence on the relevant target. An intentional difference needs an explicit product decision and updated docs; it is not silently counted as parity.

## Mobile — Android and iOS

- [ ] Build a normal connected-app workflow around the shared Blood engine: settings and network policy, multiple servers and vaults, enrollment/approval/resume, link and unlock a vault, and disconnect/remove without deleting user files. The current live proofs exercise parts of this flow with disposable, app-private replicas.
- [ ] Support the old folder workflows in place: Android primary shared-storage folder selection with the required permission; iOS Files-visible Documents and supported external Files folders. Verify persistent access, safe root re-identification, replacement and revoked-grant handling, overlap checks, and descriptor-relative reads and writes. Do not weaken the root-identity check when the filesystem does not provide the needed metadata.
- [ ] Show real per-vault progress, errors, conflicts, and the last successful local sync time. The current read-only screen is reachable on both opt-in apps and shows applied revision and conflict state, but the journal does not store a success timestamp. Record a truthful success time in the normal app flow and retain it after unsuccessful attempts and relaunches.
- [ ] Match pause/resume and manual Sync Now, including one-time cellular exceptions where supported. Verify the normal Wi-Fi/cellular/HTTP opt-in policies, platform TLS, and safe handling of network changes.
- [ ] Match native background delivery and ownership: Android foreground sync/notifications and scheduled or reboot fallback; iOS background processing and expiration/drain. Verify conflict behavior and cancellation without duplicate workers or lost local files.
- [ ] Match pinned-vault widgets and deep links on both platforms, including stale, removed, and never-synced states. The widget must not start sync.
- [ ] Verify legacy upgrade and recovery with existing device identities, credentials, vault keys, and files. Exercise interruption during download/apply and restart with real installed apps. The Android before/after rename test draft builds, but neither stop boundary has a verified runtime result.
- [ ] Run the workflow matrix on authorized physical Android and iOS devices. Record permissions, background scheduling, widget behavior, upgrade/recovery, and native launch results separately from simulator/emulator results.

Sources: [legacy inventory](mobile/inventory.md), [current native evidence](mobile/README.md), [Android hydration draft](mobile/android-hydration-stop-evidence.md).

## Desktop — Linux

- [x] **Approved existing-window activation exception:** a second launch for the same canonical client directory and display refuses the duplicate with an explicit diagnostic; it does **not** focus the existing window. The user accepted manual switching ("yeah that’s fine. Keep working" in response to "already open; switch to it yourself"). Installed-entry evidence verifies one existing window remaining unfocused; the direct companion exits 3. The detached CLI's `launched:true` means spawned, not focused. Activation is not claimed or required for this accepted disposition.
- [x] Verify the exercised native installed-app workflow against the real Blood daemon: enrollment/approval/resume, vault link/unlock, dashboard status and real conflicts, Sync Now, pause/resume, Open Folder with a real file manager, disconnect with local files preserved, and close/reopen/Quit with the daemon still reachable ([installed evidence](desktop-installed-evidence.md)). Retain the separate real active-pass Queue Sync Cancel/Confirm and exactly-one-follow-up proof ([queue evidence](desktop-queue-evidence.md)) and repeated reopened Quit exits ([lifecycle evidence](desktop-lifecycle-evidence.md)); these were not all rerun in the installed walkthrough. Quick Setup consent, Cancel and truthful no-user-manager failure were exercised, not successful service activation. The historical blank-on-Quit cause remains undiagnosed, not declared fixed.
- [x] Verify the opt-in **Nix-backed extracted preview** companion and desktop entry from outside the checkout: paths with spaces, missing companion (`DESKTOP_NOT_INSTALLED`, exit 2), and no legacy/Bun runtime fallback ([installed evidence](desktop-installed-evidence.md)). This is not the normal portable release artifact or release certification.
- [x] Verify successful GUI-triggered Quick Setup enable/start/readiness for the Nix-backed installed preview with a real private user systemd manager ([networkless VM evidence](desktop-quick-setup-evidence.md)): Cancel leaves no unit; GUI Confirm enables/starts the installed CLI service; real status RPC and rendered success establish readiness; GUI exit leaves the daemon reachable; explicit stop/disable removes ownership/socket before ADM/guest teardown. The earlier host-ADM run verified only no-manager failure. Supported-release certification and installed service/login/reboot coverage remain under the **Client daemon** and **Release and cutover** gates below.

The approved activation exception closes that desktop behavior requirement without a GTK/frontend change. Portable packaging remains under **Release and cutover → Build and exercise all supported installed artifacts**, not closed by the extracted preview: retain Nix dependencies/GC closure, normal installer/launcher integration, signing/distribution and licensing, supported display/GPU/accessibility coverage, and existing-state upgrade/rollback gates. No default build/install route or cutover approval changes.

Sources: [desktop preview](desktop/README.md), [installed native preview](desktop-installed-evidence.md), [installed GUI/user-manager proof](desktop-quick-setup-evidence.md), [queue evidence](desktop-queue-evidence.md), [lifecycle and activation](desktop-lifecycle-evidence.md), [stable upstream / GTK activation options](desktop-activation-options.md).

## CLI

- [ ] Verify the documented command/flag/help/JSON/exit-code matrix on each supported release build, including PTYs, redirected output, noninteractive use and cancellation; resolve or explicitly approve remaining prompt differences.
- [ ] Close job compatibility gaps or explicitly approve a narrower contract, including grammar/resource bounds and timer/deadline behavior during blocked I/O. Retain accepted and rejected oracle cases; bounded evidence below does not close this gate.
- [ ] Verify the full standalone install/update path for all documented CLI targets with portable supported artifacts and real cross-version migration/rollback.

Current bounded Linux x86-64 evidence at `037e3f9` (historical runs, not rerun for this rollup):

| Evidence class | Verified scope / reference commands and limits |
| --- | --- |
| Command matrix / PTYs | [2,551-case driver total](cli-linux-parity-evidence.md#bounded-live-cli-regression-at-df9be98), not 2,551 paired workflows; [public-helper PTYs](cli-linux-parity-evidence.md#third-slice-public-non-secret-prompts-after-3689ab7). Real CLI [selection + eight exact-name deletion refusals](cli-linux-parity-evidence.md#bounded-real-server-selectiondeletion-refusal-at-955a49b-t41) preserve all files; no deletion performed. [Hidden owner-init PTYs](cli-linux-parity-evidence.md#bounded-real-hidden-owner-initialization-at-b02c582-t41): 12 cases plus distinct durable rerun, echo suppression/restoration, mismatch/success/Ctrl-C; no broader secret-flow claim. |
| Deterministic configuration / timers | [Standard-string YAML group tags](cli-linux-parity-evidence.md#bounded-standard-string-yaml-group-keys-after-2572df6-t41): **526 equality, 25 explicit refusals, one range difference**, not 552 equivalences. [Date-only strings](cli-linux-parity-evidence.md#bounded-date-only-job-configuration-characterization-at-208d6ec) are rejected by both actual configuration paths, not missing midnight acceptance. [32 injected two-clock cases](cli-linux-parity-evidence.md#fifth-slice-bounded-monotonic-timer-parity-after-d847537) certify static timer decisions, not real clock jumps or live blocked-I/O equivalence. |
| Production workers / injected safeguards | Standalone Curl periodic/admission heartbeat and snapshot workers are wired; [actual-owner native tests](cli-job-backlog-evidence.md#standalone-curl-admission-heartbeat-at-903224c--t41) cover join/stop, fresh approval, pending/skipped callbacks, failures and cleanup. Generic HTTP heartbeat, poll/claim/release, and approval reads remain serial; stuck I/O can delay join/stop. |
| Ordinary live, not held I/O | [Admission/manual/cron/approval regression](cli-job-backlog-evidence.md#ordinary-live-admission-regression-at-4553dca--t41); [paired Blood/Bun file update/create/delete](cli-job-backlog-evidence.md#paired-production-file-triggers-at-cf1ae73--t41). [Paired configured 2000 ms deadline](cli-job-backlog-evidence.md#real-configured-cli-timeout-at-1894db3--t41-opt-in-paired-observation) observes group death/reaping and stopped JSON, but stderr start/readiness order differs; no blocked-owner/watchdog-only attribution. |
| Single held fixtures, not general concurrency | [Held admission HB 2](cli-job-backlog-evidence.md#one-held-live-admission-fresh-exact-approval-at-7c484a7): mutate exact YAML after buffered 200; fresh approval refuses, no candidate child/retry/replay. [Separate held periodic HB 3 follow-up](cli-job-backlog-evidence.md#requested-follow-up-existing-periodic-probe-regression-unchanged-source): owner reaps child before response release. Each ran once; Thread.join is source-correlated. Neither holds poll or certifies live backlog/saturation/deadlines. |
| Installed offline captured Nix closure | [Complete fresh networkless guest installer](cli-linux-install-evidence.md#t41-current-result--guest-owned-artifact-inputs-at-6271f2e): **13 installer invocations** (four successes/nine refusals), **24 installed runtime checks**, seven copied-prefix checks and linked captured 21-path application closure. Unchanged installer, real same-source dev/optimized ELFs, synthetic tags; no portable release, GC-retention or cross-version claim. |

Remaining CLI gates:
- Resolve or explicitly approve [prompt presentation and Enter-selection defaults](cli-linux-parity-evidence.md#differences-deliberately-left-open), unverified EOF equality, and the observed deadline stderr ordering above. [Standalone prompt SIGTERM](cli-linux-parity-evidence.md#standalone-prompt-sigterm-cleanup-and-signal-death-based-on-2bb1e0e) now matches real signal death/no envelope in the tested cases while retaining terminal restoration. No selection default changed.
- Resolve or explicitly support/document deliberate [strict ISO/YAML grammar, timestamp/search/timezone and RegExp/parser resource bounds](job-configuration-parity.md#specific-remaining-gaps); no silent normalization, relaxed limits or blanket YAML coercion claim.
- **Poll follow-up blocked on policy/design:** [keep destructive poll serial](cli-job-backlog-evidence.md#destructive-poll-characterization-at-832aeda--t41-no-production-change). Server dequeue precedes reply; heartbeat-style join can discard a successful consumed batch on owner-service failure/stop and change approval/parse/error precedence. Require a reviewed completion/error policy and deterministic gates before implementation; no retry/replay or held-poll proof exists.
- Portable supported artifacts, release-build matrices, real cross-version upgrade/rollback and broader blocked-I/O/clock/platform certification remain open. Defer Linux arm64/macOS only through [handoff tracking](LINUX-AGENT-HANDOFF.md), not a formal objective or completed-gate change.

Sources: [CLI baseline](parity-baseline.md#cli), [CLI client evidence](cli-client-evidence.md), [CLI server evidence](cli-server-evidence.md).

## Server

- [ ] Match baseline concurrent request handling and transport interoperability under load. The Blood preview is serial, buffers bodies, and closes HTTP/1.1 connections. Verify concurrent clients and administration, slow clients, and the documented deployment/proxy path.
- [ ] Match the existing object-size and transfer contract or make a deliberate compatibility decision. The preview caps individual encrypted objects at 8 MiB; files are chunked, but existing larger encrypted objects must remain readable during an upgrade.
- [ ] Match restart recovery for abandoned storage staging and verify import/upgrade of disposable copies of existing deployments, retaining credentials, registrations, vaults, objects, and audit state.
- [ ] Exercise the deployed server through the normal CLI and administration frontend, with old and new clients. Cover provisioning, enrollment decisions, vault sync, maintenance reports, and jobs. Verify supported proxy/TLS configuration, service lifecycle, and sustained operation before replacing the default server.

Sources: [server preview and limits](server-preview/README.md), [CLI server evidence](cli-server-evidence.md).

## Client daemon

- [ ] Match concurrent removal of disjoint batches and baseline responsiveness of registry operations during active sync, or explicitly document the narrower behavior. Verify controls, cancellation, draining, and rollback without dropping other points' work.
- [ ] Re-run the real-daemon compatibility matrix for idle head polling, change-triggered passes, retries, queue coalescing, pause/resume, and explicit sync. Verify that a head-only poll does not advance `lastSuccess`, and that a failed sync preserves the previous successful timestamp.
- [ ] Verify installed systemd lifecycle and login/reboot behavior on supported distributions. Existing VM evidence covers install-only behavior, explicit start/stop/restart, and stale-owner recovery; it does not establish login persistence or installed-release parity.

Sources: [daemon behavior and gaps](daemon/README.md#explicit-gaps--differences), [bidirectional/restart evidence](daemon-reverse-sync-evidence.md).

## Release and cutover

- [ ] Rehearse upgrade and rollback for real legacy-format server, desktop/daemon, and mobile state. Verify old and new clients against both server versions where the compatibility contract requires it. Check for re-enrollment, lost plaintext, changed journal state, duplicate publications, and recoverability.
- [ ] Build and exercise all supported installed artifacts from outside the checkout. Verify signing/distribution where applicable, dependency licensing, platform launchers and services, and the absence of any unintended Bun or legacy executable fallback in the rewritten runtimes. Native OS adapters and the existing browser frontend are not themselves parity failures.
- [ ] Publish supported-platform, upgrade, downgrade/rollback, and known-limit documentation. Switch default builds and install routes only after the applicable gates above are closed. Keep the legacy fallback available until the replacement and rollback have been verified.

Sources: [wire, disk, and release baseline](parity-baseline.md#wire-disk-and-release-compatibility), [handoff release gates](MACOS-HANDOFF.md).
