# Experimental native Blood desktop

A separate native `pkg/ui` dashboard, **not a replacement** for `apps/desktop`.
Requires Blood **0.0.23**; `package.lock` pins the upstream v0.0.23 UI packages.
Nothing here implements synchronization, encryption, daemon IPC, or CLI state storage.

## Build and run (Linux x86-64)

Install Blood 0.0.23 with its matching std-store first. The local Nix shell supplies
Clang 21, native UI headers/libraries, wgpu-native **29.0.1.1**, and Python for the
optional test fixture. It does not install tools globally or modify the parent flake.

```sh
cd blood-client/desktop
nix develop "path:$PWD"
blood --version
blood test
blood check
blood lint
blood build -o .blood/nanosync-desktop

export NANOSYNC_CLI_PATH=/absolute/path/to/nanosync
# Optional; unset means the CLI's default, not a GUI-selected directory:
export NANOSYNC_CLIENT_DIRECTORY=/absolute/path/to/client-state
.blood/nanosync-desktop
```

`NANOSYNC_CLI_PATH` is mandatory and must be an absolute executable path. There is
no PATH search, bundled CLI assumption, legacy/new CLI detection, or fallback to
another executable. Missing/relative/NUL-containing configuration displays an error
without launching any CLI. Missing executable/permissions display execution errors.
The executable may be either implementation, provided it implements the contract below.
Trust this executable: it runs as your user with your inherited environment.

`NANOSYNC_CLIENT_DIRECTORY` is optional. When present it must be nonempty and is
passed unchanged as one argument. Prefer absolute paths; relative paths resolve
against the GUI launch directory. No tilde or environment expansion is performed.
The app never reads client-state files itself.

Start `client daemon` separately using that same executable and directory. Opening
or closing the GUI does not start, stop, install, or configure a daemon/service.

### Native runtime

A Wayland or X11 session, usable Vulkan loader/ICD, fonts/Fontconfig, and the native
UI shared libraries are required. Keep the Nix development environment active when
launching the binary. This is not a standalone release artifact. On non-NixOS hosts,
the host GPU driver must be compatible with the loader; for a reproducible software
renderer (also used for ADM verification):

```sh
VK_DRIVER_FILES="$NANOSYNC_DESKTOP_SOFTWARE_ICD" .blood/nanosync-desktop
```

The shell exports the pinned Mesa software ICD path without forcing software
rendering for ordinary launches. Missing/incompatible Vulkan can **abort inside
upstream wgpu**, not merely return a window-open error.

Blood 0.0.23's FFI confinement recognizes a compiler's own include tree, but not
arbitrary Nix-store SDK paths. `flake.nix` copies the pinned SDK headers into that
compiler tree (no escaped symlinks). Its wrapper enables GNU assembly only for the
UI's five native translation units that emit allowlisted `.deplibs` declarations;
normal package confinement remains enabled. Do not reuse this wrapper as a general
untrusted-package compiler. No upstream package or compiler files are modified.

## Dashboard

- Manual refresh on startup and via **Refresh**, independent errors for each section.
- Server aliases, URLs, server/device identifiers and enrollment status/code.
- Local vault bindings, paths, vault/server identifiers, and daemon state joined by
  `connectionId` (not by list order).
- Counts of sync points, paused points and points needing attention.
- Watching/paused/syncing/error states and last-success epoch milliseconds.
- Select a folder, then **Sync Now**, **Pause** or **Resume**, each with explicit
  confirmation. Sync/resume warnings mention local/remote changes and deletions.
- Background worker keeps the native window responsive; one operation at a time.
  Actions disappear while busy or if binding/status data is missing or invalid.
  Confirmation is invalidated by selection changes and refresh.
- Refreshes all views after mutations, including failed/uncertain mutations. Failed
  refresh sections do not preserve old actionable data. No optimistic success state.
- Sanitized, code-based errors: arbitrary CLI stderr and sync error details are never
  displayed. No secret forms, persistent dashboard snapshots, or real-CLI logs.

## CLI integration contract

Every invocation is an argument vector, **never shell text**. Every command appends
`--json --non-interactive`, then `--client-dir VALUE` only when configured. No
`--yes`, `--force`, daemon startup, or setup commands are issued.

| Operation | Command before common flags |
| --- | --- |
| Status | `client status` |
| Servers/enrollments | `client connections view` |
| Local bindings | `client vaults view` |
| Manual sync | `client sync --path EXACT_ROOT` |
| Pause/resume | `client vaults pause|resume --path EXACT_ROOT` |

Success requires exit 0 and exactly one valid JSON document on stdout:
`{"ok":true,"code":"OK","data":...}`. Nonzero exits use the v1 JSON error on
stderr: `{"ok":false,"code":"DAEMON_UNAVAILABLE",...}`. Extra diagnostic text
falls back to a safe malformed-response error. Mutations accept any JSON `data`;
the subsequent reads supply displayed state. Reads expect these existing v1 shapes
(extra object fields are ignored):

```text
status.data = { points: [
  { connectionId: string, paused: boolean, running: boolean,
    error: string|null, lastSuccess: integer|null }
] }
connections.data = {
  connections: [{ serverId, alias, url, deviceId, status }],
  pending: [{ alias, url, deviceId, deviceName, status,
              verificationCode?: string, administrationUrl?: string|null }]
}
vaults.data = { bindings: [
  { connectionId: string, serverId: string, vaultId: string,
    root: absolute-path-string, serverAlias?: string|null }
] }
```

The fields without annotations in connection/enrollment summaries are strings.
Null/missing optional error and timestamp fields mean no error/no successful sync.
Read/control commands have 5-second process deadlines; sync has 45 seconds. A timeout
is an **uncertain outcome**, not proof the daemon stopped its work. Refresh before
retrying. The three sequential reads are not an atomic daemon snapshot. The CLI
remains responsible for authorization, locks, path safety and concurrent state changes.

## Checks and runtime evidence

Run the Blood commands above from this directory. `blood test --engine vm` is also
available for the pure contract/state tests without native GUI dependencies.
Tests cover configuration and shell-safe argument boundaries, nullable legacy JSON,
malformed envelopes/nonzero exits/timeouts, stale or absent status, running-sync
exclusion, confirmation, one-shot submission and refresh invalidation.

`fixture-cli.py` is an **opt-in local test double**, not a real client. It requires
`NANOSYNC_DESKTOP_FIXTURE_DIRECTORY` pointing to an existing test directory containing
`state.json` (initially `{}`). It writes `calls.jsonl` and its fake state only there.
Use that same directory for `NANOSYNC_CLIENT_DIRECTORY`, and set `NANOSYNC_CLI_PATH`
to the fixture's absolute executable path. Modes in `state.json`: `offline`,
`malformed`, `empty`, or omitted for populated data. No real vaults are accessed.

Verified in isolated ADM/Sway with software Vulkan: populated dashboard/enrollment,
folder selection, no mutation before confirmation, pause, manual sync preserving
pause, resume, command vectors and post-action refresh, offline/malformed/empty
states, and missing CLI configuration. Screenshots are in `.blood/evidence/`
(ignored local artifacts). The ADM workspace is destroyed after testing.

## Deliberate limits

- No enrollment mutations, linking/unlocking, recovery-key entry, disconnect/remove,
  service management, file/browser opening, tray, notifications or auto-refresh.
  Use the CLI for setup and destructive operations.
- No in-flight cancellation; closing the window joins the bounded worker and can
  leave the process alive for up to roughly 60 seconds. It does not kill the daemon.
- A 2 MiB per-document limit is checked **after** process capture. This is not an
  output-memory sandbox for a malicious executable.
- Basic scrollable desktop layout; very long single-line paths/URLs can clip.
  No localized dates. Linux accessibility/screen-reader behavior is not validated
  (ADM returned an empty accessibility tree).
- Real CLI/daemon interoperability and real file synchronization were **not tested**;
  the independent Blood CLI must honor the documented v1 shapes and flags.
  macOS, Windows, physical GPU drivers and release packaging are unverified.
