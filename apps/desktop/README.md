# Optional Linux desktop

The CLI stays headless. `nanosync desktop` resolves its companion from the **real installed CLI**, never the working directory:

```text
<prefix>/bin/nanosync                   # or libexec/nanosync behind a wrapper
<prefix>/lib/nanosync-desktop/nanosync-desktop
<prefix>/lib/nanosync-desktop/bundle/bin/{launcher,bun,*.so,...}
<prefix>/lib/nanosync-desktop/bundle/Resources/...
```

The companion runs `bundle/bin/launcher`. Preserve `NANOSYNC_CLI_PATH` (the installed wrapper/CLI) and `NANOSYNC_CLIENT_DIRECTORY` (absolute selected client directory). Electrobun's embedded main process does not preserve launcher argv; the directory must also travel through the environment. Opening the app never starts a daemon. Closing it never stops a daemon.

## Build

Electrobun is pinned to **2.0.8** in both `package.json` and `hutch.config.ts`; `bun.lock` pins the npm bootstrap integrity. Its matching runtime pins Bun **1.4.4**. The bootstrap downloads digest-verified toolchain assets into the user's Hutch cache and projects SDK types into `.hutch/devkit` (ignored). This is not a system/global installation. Offline builds require those exact artifacts already available; release packaging supplies them explicitly.

```sh
bun install --frozen-lockfile
bun run build:desktop                         # development bundle
bun run --cwd apps/desktop build --env=stable  # release bundle
bun run --cwd apps/desktop typecheck          # prepares SDK before tsc
bun test packages/cli/tests/desktop-launcher.test.ts apps/desktop/src
```

Use the repository's pinned Bun dev environment for CLI/daemon tests; Bun 1.3.3 on the probe host failed SQLite close operations. Electrobun's embedded Bun is independently pinned.

Native build trees are `build/dev-linux-x64/Nanosync-dev` and `build/stable-linux-x64/Nanosync`. Keep the entire `bin/` and `Resources/` tree together. **Electrobun recreates `artifacts/`, even across channels. Do not save evidence or custom runtime staging there.** Use ignored `.evidence/` instead.

## Native boundary

`src/rpc.ts` defines `DesktopBridge` and the Electrobun wire schema; `src/bridge.ts` is its browser adapter. Native `src/bun/index.ts` calls only the typed `daemonRequest`, `DaemonParams<M>`, and `DaemonResult<M>` interface from `packages/cli/src/daemon-rpc.ts`. It does not read registrations, credentials, bindings, or sync journals. Daemon errors retain their error codes across the bridge.

Native-only operations are folder selection, opening an existing absolute folder, opening credential-free HTTP(S) links in the external browser, and explicitly consented Quick Setup through `daemon-service.ts`. The WebView accepts only bundled `views://main/*` navigation. Server administration pages never load in it. Quick Setup waits for the real Unix socket and a typed status reply, with cancellation, instead of sleeping or assuming `systemctl` completion means daemon readiness.

One desktop window per client directory/display is enforced by a private runtime socket plus the existing Linux process-identity ownership lock. Another launch requests activation; a crashed owner can be recovered on reopen. Native readiness markers are `NANOSYNC_DESKTOP_READY`, `NANOSYNC_DESKTOP_VIEW_READY`, and `NANOSYNC_DESKTOP_FOCUSED` when launching the bundle directly. CLI success means the companion process spawned, not that the WebView is ready; startup errors remain on stderr.

## Runtime requirements and verified environment

Electrobun 2.0.8's Linux native wrapper **forces X11**. A Wayland session therefore needs XWayland and a valid `DISPLAY`; pure Wayland without XWayland is not supported. Native libraries include GTK3, WebKitGTK **4.1**, JavaScriptCoreGTK 4.1, libsoup3, Ayatana AppIndicator3, X11, GLib/GIO, Cairo/Pango, and their transitive libraries. `libasar.so` and Electrobun core/wrapper libraries ship beside the launcher. CEF is not bundled. The Nix desktop package supplies/pins the closure and ELF interpreter/RPATHs. An unpatched download still needs compatible distribution libraries.

Tested on **Ubuntu 26.04 LTS, x86_64, Linux 7.0.0-44**, ADM 0.1.0, headless Sway with software rendering, and private rootful XWayland 24.1.15. The Nix runtime closure used glibc 2.44 and WebKitGTK 2.54.3 (4.1 ABI). This is native Linux evidence for that environment only, not certification of every Linux distribution, ARM, GPU, compositor, or scaling mode.

### ADM recipe (no host changes)

```sh
export PATH="$HOME/.nix-profile/bin:$PATH"
adm create --name nanosync-probe
# Keep the returned id/directory. For the recorded run: n-nanosync-probe.
# ADM disables compositor-managed XWayland. Run a visible, rootful X server
# as an ordinary app INSIDE the owned workspace, not on the human display.
adm exec "$id" /absolute/nix/xwayland/bin/Xwayland :194 \
  -geometry 1280x720 -ac -noreset -nolisten tcp
adm wait-window "$id" --title Xwayland
adm exec "$id" env DISPLAY=:194 GDK_BACKEND=x11 \
  WEBKIT_DISABLE_COMPOSITING_MODE=1 \
  /absolute/installed/prefix/bin/nanosync desktop --client-dir "$directory/state/client"
# Readiness: wait for the actual native window, then inspect a screenshot.
DISPLAY=:194 xdotool search --sync --onlyvisible --name '^Nanosync$'
adm screenshot "$id" /absolute/evidence/dashboard.png
# Copy logs/evidence before destroying only this owned workspace.
adm destroy "$id"
```

The fixed display number above is an example; choose a free private X display. The probe's `-ac` rootful X server was local-only (`-nolisten tcp`) and existed only for the disposable ADM session. ADM screenshot/click worked. ADM's virtual-keyboard text entry was corrupted by rootful XWayland's keymap; private X11 clipboard paste with explicit `DISPLAY=:194` was used instead. No human display or global input tool was used. Send `WM_PROTOCOLS/WM_DELETE_WINDOW` for a normal close when no X11 window manager is present; `xdotool windowclose` destroys the X window and is not a valid graceful-close test here.

Before the Nix package was available, a copied development bundle was probed without modifying the host: obtain WebKitGTK4.1 and Ayatana closures with `nix-store -qR`; join their existing `lib/` paths; use `patchelf --set-rpath '$ORIGIN:<closure paths>'` on dynamic `bin/*` ELF files and `--set-interpreter <matching-glibc>/lib/ld-linux-x86-64.so.2` on executables. Do not patch static tools or the compiled CLI. Plain `LD_LIBRARY_PATH` was insufficient because the Nix WebKit required a newer glibc. Installed Nix artifact testing subsequently needed no manual patch or extra library path.

### Recorded native evidence

Ignored `.evidence/` contains screenshots, logs, and assertion-based probe scripts from the local run:

- `reopened-pending.png`: real persisted enrollment and verification code; the code matched authenticated `/admin/api/devices`. Approval used the real browser-admin API outside the app WebView.
- `approved.png`, `first-linked.png`, `two-linked.png`: native UI resumed enrollment, unlocked the vault, and linked two folders to the same real vault through typed RPC.
- `convergence.json`: after normal desktop close exited its process, the independent daemon transferred a newly written file first→second and another second→first, automatically, without a successful-run `client sync` request. Completion used filesystem events plus content assertions, not sleeps. Fixture files must be owner-writable only; a first 0664 test file was correctly rejected, then repaired to 0600.
- `nix-installed.png`, `nix-reopened.png`: the installed Nix desktop prefix reopened the same daemon's one-server/two-point dashboard with successful sync and no errors. UI Pause was independently visible in installed `client status --json`; installed `client vaults resume --path ... --json` returned `paused:false`, and native Refresh restored Watching (`ui-paused.png`, `recovered-watching.png`).
- `focus-proof.txt`: a second installed command produced an actual X11 `FocusIn` on the original window, with no second visible Nanosync window. `nix-closed.png` records normal close before reopen.
- CLI-only installed Nix prefix, with `DISPLAY` and `WAYLAND_DISPLAY` unset: `Error [DESKTOP_NOT_INSTALLED]: desktop app not installed`, exit **2**.

The installed Nix prefixes tested were `/nix/store/nfg42017yvg8dvkl45pl6l5vchlprz3l-nanosync-desktop-0.1.0-unstable` and `/nix/store/mxik0knixx96fikbpdk6zi03gyf77m33-nanosync-0.1.0-unstable`. These paths identify local evidence, not dependency pins or portable release instructions.

Not claimed here: real systemd user-manager login/startup, native file-manager/browser integration, GPU behavior, or the standalone GUI on a clean distribution install. The app's non-systemd foreground guidance was visible; service behavior has separate deterministic tests.
