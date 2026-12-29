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

- [ ] Re-run the documented command/flag/help/JSON/exit-code matrix on each supported release build, including PTYs, prompts, redirected output, noninteractive use, and cancellation. Existing Linux comparisons cover the baseline command surface; interactive prompt presentation still differs. Match it where required or document an accepted difference.
- [ ] Close job compatibility gaps or explicitly narrow the supported configuration: legacy date and YAML coercion, regex resource limits, and deadlines/timer behavior when I/O blocks or the wall clock changes. Test both accepted and rejected cases against the old runner. The historical [two-clock characterization](cli-linux-parity-evidence.md#fourth-slice-two-clock-timer-characterization-after-ee725bc) is superseded for tested static timer decisions by the [32-case timer-state evidence](cli-linux-parity-evidence.md#fifth-slice-bounded-monotonic-timer-parity-after-d847537). The [blocked-I/O characterization after b0e9276](cli-linux-parity-evidence.md#sixth-slice-blocked-io-characterization-after-b0e9276) shows the remaining service-availability gap with actual scheduler functions, not full runner concurrency or a runtime fix. This gate remains open.
- [ ] Verify the full standalone install/update path for all documented CLI targets. The [offline Linux x86-64 real-artifact installer preview](cli-linux-install-evidence.md) proves first install, owned rerun, distinct dev/optimized-build replacement, checksums, installed help/errors and bounded ownership guards through the unchanged installer. Both same-revision artifacts require Nix store paths; synthetic release tags are not a portable release or cross-version migration. Other targets and supported-release installation remain open.

Sources: [CLI baseline](parity-baseline.md#cli), [bounded Linux command/PTY and installed-prefix rerun](cli-linux-parity-evidence.md), [native macOS arm64 build blocked; installed smoke not reached](cli-macos-parity-evidence.md), [Linux arm64 blocked by missing cached emulator/guest and cross tooling; no build/runtime pass](cli-linux-arm64-parity-evidence.md), [bounded one-shot grammar slice (compact offsets/exact end-of-day; remaining gaps retained)](cli-linux-parity-evidence.md#second-slice-one-shot-timestamp-grammar-after-2e1b04b), [CLI client evidence](cli-client-evidence.md), [CLI server evidence](cli-server-evidence.md), [job configuration gaps](job-configuration-parity.md#specific-remaining-gaps).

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
