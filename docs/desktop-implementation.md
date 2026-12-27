# Linux desktop implementation checklist

Each step has a check that must pass before it is done. The implementation is in place; any unchecked verification is called out below. A **sync point** is one local folder bound to one remote vault. The daemon owns sync; the CLI and Electrobun app control the same daemon and use the same client state. The desktop is optional. macOS, server administration, and vault jobs are out of scope. Keep Linux filesystem and systemd code outside the shared scheduler and client protocol so a macOS port can supply its own adapters.

## 1. Prove the Linux launcher and packaging assumptions

- [x] Pin Electrobun in the repository and prove a minimal local window can launch from `nanosync desktop`. Resolve the companion from the installed package, not the working directory. A second launch focuses the existing window.
- **Verify:** Launch the probe in an isolated ADM Wayland workspace, close it, and reopen it from the command. Check the launcher in a CLI-only build with no display or GUI dependencies: it prints `desktop app not installed` and exits nonzero. Record runtime dependencies and tested Linux environments before committing to release targets.

## 2. Move client control behind a headless daemon

- [x] Add `nanosync client daemon` as a foreground process. Use a private Unix socket tied to the selected client state directory, with one daemon per state directory. Reuse the existing registrations, pending enrollment, keys, binding metadata, sync runner and locks. Expose typed operations for enrollment, vaults, sync points, and status. Keep credentials out of ordinary responses and logs. Remove `client sync --watch`; `client sync` requests one pass and waits. If the daemon is down, show how to start it rather than running sync locally. Leave `nanosync server` and `nanosync job` unchanged.
- **Verify:** With temporary state and no display, start the daemon, reject a second daemon for that state, and make real CLI requests over the socket. Verify socket permissions, rejection of malformed requests, redacted results, graceful shutdown, and restart after an unclean exit. With no daemon, verify `client sync` fails with the start hint; verify `--watch` is no longer accepted.

## 3. Schedule and manage multiple sync points

- [x] Start existing bindings paused; enable newly confirmed points automatically. Persist Pause/Resume. Observe local edits and poll for remote changes. Permit multiple non-overlapping points, even for the same vault. Serialize passes per point: Sync Now works while paused without unpausing; a request during an active pass queues one follow-up, and repeated requests share that follow-up's result. Expose running/paused/error status and last success. Keep one point's failures from stopping the others. Preserve existing non-empty-folder confirmation, unsynced-work checks, and file-preserving disconnect semantics while coordinating removal with active sync.
- **Verify:** Use deterministic scheduler tests for request coalescing, pause persistence, and failure isolation. With a disposable server and two folders linked to one vault, confirm bidirectional convergence and verify a server deletion or offline error for one point does not stop another healthy point. Test restart with an existing paused binding, overlap rejection, non-empty confirmation, and refused versus explicitly forced disconnect without deleting local files.

## 4. Add opt-in systemd setup

- [x] `nanosync client daemon --make-systemd` installs a per-user unit using the packaged CLI and prints `systemctl --user enable --now nanosync.service`. It does not enable or start the unit, enable lingering, or overwrite a customized unit. Share setup logic with the desktop's **Quick Setup**, which explicitly asks permission to install, enable, and start the unit, then checks daemon readiness. When the user manager isn't reachable, offer the foreground command instead. Do not silently start a daemon when opening the app.
- **Verify:** Test unit generation and refusal to overwrite a customized unit in temporary state. In a disposable Linux session with an actual systemd user manager, verify CLI installation leaves the service disabled/inactive, desktop Quick Setup enables/starts it, and a new login starts it. In an environment without a user manager, verify the app offers the working foreground path.

- **Remaining verification:** Unit generation, consent, and service-manager commands were exercised in tests. Real enable/start and login persistence in a disposable systemd user session have not been exercised.

## 5. Complete the Electrobun client

- [x] Build a dashboard grouped by server with status, last successful sync, and actionable errors. Support every interactive `nanosync client` workflow: add/list/remove servers, show and resume mobile-style device enrollment (including the verification code and `/admin` link when available), select and unlock vaults, link/list/disconnect folders, pause/resume, and Sync Now. Offer explicit confirmation for forced removal or disconnect when pending state could be discarded. Add **Open Folder**, daemon-down guidance, and Quick Setup. Closing or quitting the window leaves the daemon running. Keep privileged desktop actions in the native side and don't load server pages in the application WebView.
- **Verify:** Use ADM to complete onboarding against a disposable server: approve via `/admin`, resume enrollment, connect two sync points and sync real files. Change settings from each front end and observe them from the other. Close the app, confirm a subsequent edit syncs, then reopen with `nanosync desktop` and check status. Exercise daemon-down/recovery and destructive confirmations, save screenshots, and destroy the test workspace. Use explicit readiness and sync completion signals, not sleeps.

## 6. Package, document, and gate the release

- [x] Build and document both variants for Nix and standalone Linux downloads: CLI-only (`.#nanosync`, still the default) and CLI + desktop (`.#nanosync-desktop`). Both use the same CLI entry point, daemon, and state. Update the CLI and first-sync docs for daemon setup, paused existing bindings, and removal of `--watch`. Document service stop/disable and non-systemd use. Add both variants to the release checks.
- **Verify:** Run `bun test`, `bun run typecheck`, and clean-install smoke tests for both variants in both distribution channels. The headless variant runs daemon and real sync without a GUI; the bundled variant launches from `nanosync desktop` and completes the two-folder journey from the installed artifact. Check the service uses the installed CLI, not a source checkout. Record native runtime evidence for advertised Linux targets; a cross-build alone doesn't count.
- **Remaining verification:** Both Nix outputs and both standalone prefixes passed the installed CLI sync journey. The packaged Nix GUI passed the native ADM journey using private XWayland. The unpatched standalone GUI and remote native release gates remain to run in CI; no assets have been published.
