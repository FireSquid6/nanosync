# Existing-window activation options — base `c7fdc14`

Research observed **2026-12-29 UTC**, for goal `my8e7bsr-d2x107`; no parity gate is passed by this note. The [installed evidence](desktop-installed-evidence.md) and [lifecycle evidence](desktop-lifecycle-evidence.md) remain authoritative for their actual walkthroughs. Duplicate refusal, launch success, token delivery, urgency and keyboard focus are different outcomes.

## Recommendation

**Do not upgrade Blood merely to solve activation:** current official non-prerelease **v0.0.26** still lacks the required supported public existing-surface activation/token API and independently configurable desktop app ID. Keep the approved pin unchanged. Prefer a maintained upstream implementation of those two operations if one becomes available; no upstream issue/post was created here.

If activation must be implemented before that exists, the smallest maintained toolkit alternative is **GTK4 + GtkApplication, with a small native C/Blood FFI boundary**, not GApplication around the existing Blood surface. It is a frontend migration, not an activation shim. Approve a disposable project-local GTK SDK/proof first, not a production rewrite based on this research. **Actual focus cannot be certified in unmodified ADM Sway's default policy:** accepted existing-window activation requests normally produce urgency there.

## Official Blood releases after the approved pin

The official [latest release API](https://api.github.com/repos/anomalyco/blood/releases/latest) returned `v0.0.26`, published `2026-12-28T19:13:20Z`, `draft=false`, `prerelease=false`. Release/tag refs agree on:

| Version | Exact upstream commit | Relevant result |
| --- | --- | --- |
| [v0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) | `f3fc22cb0beab5bef698feaf274a7d472deb61af` | Existing approved package source; no activation. |
| [v0.0.24](https://github.com/anomalyco/blood/releases/tag/v0.0.24) | `41b020de0f8213cccfbd1d538d937ca0eb4b9c1a` | Compiler/UI dependency and ABI/linking changes, not an activation operation. |
| [v0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25) | `427981f4d5a53da52eaa1f70b75170bd23c2de46` | Targeted regression fixes on .24, no new activation API. |
| [v0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) | `5e39bf1df33b6f948a10ad29dc8060682bf0233d` | Broader breaking changes, still no activation/token operation. |

Inspected release notes and each tag's Runner, Window core/shell/surface, host ABI/header and Linux Wayland implementation. Additionally downloaded the exact .26 source archive and searched the complete `pkg/ui` subtree for `xdg_activation`, activation tokens, startup IDs and app-ID setters, then inspected the matching implementation and public interfaces. No dependency was fetched into the project package cache, installed, upgraded or repinned.

Concrete .26 source findings:

- [`wayland_linux.c`](https://github.com/anomalyco/blood/blob/5e39bf1df33b6f948a10ad29dc8060682bf0233d/pkg/ui/linux/wayland_linux.c#L1379): `app_id_of` still derives identity from the opening title; `create_toplevel` calls `xdg_toplevel_set_app_id` with that derived value. The ID is stable across subsequent title changes **within that window**, but there is no independent public application/desktop-entry ID option. Choosing a magic opening title is not the missing supported identity API.
- [`Window` surface options](https://github.com/anomalyco/blood/blob/5e39bf1df33b6f948a10ad29dc8060682bf0233d/pkg/ui/window/surface.blood), [`host ABI`](https://github.com/anomalyco/blood/blob/5e39bf1df33b6f948a10ad29dc8060682bf0233d/pkg/ui/host/abi.blood), [`native header`](https://github.com/anomalyco/blood/blob/5e39bf1df33b6f948a10ad29dc8060682bf0233d/pkg/ui/ui_host_abi.h) and [`Runner`](https://github.com/anomalyco/blood/blob/5e39bf1df33b6f948a10ad29dc8060682bf0233d/pkg/ui/app/runner.blood) expose no supported operation consuming an activation token on an existing Wayland surface. Host handles remain opaque; visibility/presentation is not token activation. Linux still does not bind `xdg_activation_v1`.
- New [`WaylandOptions` / `Window.open_layer`](https://github.com/anomalyco/blood/blob/5e39bf1df33b6f948a10ad29dc8060682bf0233d/pkg/ui/wayland.blood) supports layer-shell panels/HUDs. `Exclusive` keyboard mode can take focus, but changes the role/security semantics; it is **not** ordinary existing-toplevel activation and is not an acceptable workaround. `hide_to_app` is likewise not the requested API.

The release notes require migrations and enumerate breaking changes (.24 UI dependencies, .26 `WindowKind`, `app.Size`, `std.Storable`, etc.). This is not a verified drop-in SDK upgrade. No claim about unreleased HEAD behavior or upgrade compatibility is needed for the stable-release decision.

## GTK4: supported route, but not a wrapper for the current surface

Reference implementation inspected: official GTK **4.22.0**, tag peeled to commit **`ba06c30a98b1597cf6aa6dd2684e7c585fc50e80`**. This is a source/API assessment, not a local GTK runtime test or a new project dependency selection.

The maintained path is:

1. A focused launcher receives a real mouse/keyboard gesture. A GDK app-launch context requests a token with the genuine seat/input serial and requesting surface: [`gdkapplaunchcontext-wayland.c:69–110`](https://github.com/GNOME/gtk/blob/ba06c30a98b1597cf6aa6dd2684e7c585fc50e80/gdk/wayland/gdkapplaunchcontext-wayland.c#L69). Launch the target through GIO with that context; do not invent serials/tokens or infer them from `adm exec`.
2. GtkApplication forwards startup platform data on remote activation: [`gtkapplication.c:390–410`](https://github.com/GNOME/gtk/blob/ba06c30a98b1597cf6aa6dd2684e7c585fc50e80/gtk/gtkapplication.c#L390). Its Wayland backend receives `activation-token` (legacy fallback `desktop-startup-id`) before dispatch: [`gtkapplication-wayland.c:172–184`](https://github.com/GNOME/gtk/blob/ba06c30a98b1597cf6aa6dd2684e7c585fc50e80/gtk/gtkapplication-wayland.c#L172).
3. The primary application's `activate` handler presents **the same existing GtkApplicationWindow**, not a replacement. [`gtk_window_present`](https://docs.gtk.org/gtk4/method.Window.present.html) and [`GdkToplevel.set_startup_id`](https://docs.gtk.org/gdk4/method.Toplevel.set_startup_id.html) are public. The [Wayland implementation](https://github.com/GNOME/gtk/blob/ba06c30a98b1597cf6aa6dd2684e7c585fc50e80/gdk/wayland/gdktoplevel-wayland.c#L2330) consumes the startup ID and issues `xdg_activation_v1_activate` on its own surface. A tokenless present may request a token using its own seat state; that is **not evidence of authentic initiating-launcher authority**.
4. [GtkApplication](https://docs.gtk.org/gtk4/class.Application.html) supplies a stable application ID; public [`gdk_wayland_toplevel_set_application_id`](https://github.com/GNOME/gtk/blob/ba06c30a98b1597cf6aa6dd2684e7c585fc50e80/gdk/wayland/gdktoplevel-wayland.c#L2512) independently sets the Wayland identity. Match the stable visual ID to the approved desktop-entry basename, not the mutable window title. The [Desktop Entry activation spec](https://specifications.freedesktop.org/desktop-entry-spec/latest/dbus.html) defines token platform data; receiving Activate is not proof of focus.

This cannot operate on pkg/ui's private native window. No foreign surface accessor, private struct offset, cache patch, hide/show trick or layer-shell replacement is proposed.

### Reducer and ownership compatibility

Current [`main.blood`](desktop/main.blood) has reusable `State`, `Msg`, validation, `accept` and CLI-worker orchestration, but `update` takes **`ui.Cmds<Msg>`**, `draw` takes **`ui.View<Msg>`**, timers and invalidation come from `ui.app.Runner`. A GTK port can retain state/domain decisions and existing CLI/daemon operations, but must adapt the quit effect, event/timer dispatch, worker-completion marshaling onto GLib's main context, rendering, and lifecycle cleanup. It cannot simply reuse the Runner/draw loop unchanged or run blocking CLI work inside GTK callbacks. Native C GTK callbacks through a small explicit FFI boundary avoid adding Python GI, GJS, Rust or another UI framework; the boundary and packaging would still require review and tests.

[`instance.blood`](desktop/instance.blood) already keys ownership by canonical client directory plus normalized display identity in a private runtime directory. Preserve its no-follow/owner/mode/inode checks and lifetime flock (never unlink the sentinel). GApplication's default one-ID-per-session-bus uniqueness is **not** that contract: a single global ID would collapse independent directories/displays; `NON_UNIQUE` would not forward duplicates.

Smallest candidate: use a deterministic, valid application/bus identity derived from the **same directory/display key**, while explicitly keeping the visual Wayland/desktop-entry ID stable. Route an ordinary launch through the installed CLI so it computes the correct instance identity; a single globally D-Bus-activated desktop entry cannot encode arbitrary client directories. Primary registration/lock ordering must permit secondaries to forward a token instead of failing at the present early Busy return, without weakening ownership or releasing the lock before workers/windows close. Validate registration failures, concurrent first launches, symlink aliases, different directories/displays, no session bus and close/reopen races. Do not replace the guard with bus registration alone. These are proposed integration requirements, not implemented/verified behavior.

## Owned ADM Sway: valid request does not imply focus

Created only **`n-nanosync-activation-options`**, private directory `/tmp/awi-1000/n-nanosync-activation-options`, 1280×900, using existing ADM **0.1.0**. Through `adm exec` ran read-only `sway --version`, `swaymsg -t get_version`, `swaymsg -t get_config`. Actual compositor: **Sway 1.12**. Its complete configuration:

```text
xwayland disable
output HEADLESS-1 mode 1280x900 scale 1 pos 0 0
output * bg #202020 solid_color
seat seat0 fallback true
focus_follows_mouse no
default_border none
```

Official Sway **1.12**, tag peeled to **`88869399f421d9180dd8b6ed0b5a1f4a3585d252`**:

- [`sway/config.c:257`](https://github.com/swaywm/sway/blob/88869399f421d9180dd8b6ed0b5a1f4a3585d252/sway/config.c#L257) defaults `focus_on_window_activation` to **`FOWA_URGENT`**; owned configuration does not override it.
- [`sway/xdg_activation_v1.c`](https://github.com/swaywm/sway/blob/88869399f421d9180dd8b6ed0b5a1f4a3585d252/sway/xdg_activation_v1.c) routes an existing mapped target and a focused-client/seat-authorized token to `view_request_activate`; tokens without that authority may only request urgency (or be ignored). Unmapped startup notification follows a separate path and cannot prove existing-window focus.
- [`sway/tree/view.c:477–507`](https://github.com/swaywm/sway/blob/88869399f421d9180dd8b6ed0b5a1f4a3585d252/sway/tree/view.c#L477) handles `FOWA_URGENT` with `view_set_urgent`, **not seat focus**. Thus even successful genuine gesture/token forwarding is insufficient for the requested focus checkpoint in this unmodified environment. This conclusion is runtime version/config plus upstream code, **not an observed GTK activation result**.

No compositor focus command, policy override or bypass was used. The [XDG protocol](https://gitlab.freedesktop.org/wayland/wayland-protocols/-/blob/1.45/staging/xdg-activation/xdg-activation-v1.xml) explicitly leaves activation decisions to compositor policy.

## Exact blocker, approval and future acceptance

Existing project-local shell probes:

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
nix develop path:./blood-client/desktop --command sh -c '
  command -v cc clang pkg-config python3
  pkg-config --modversion gtk4
  python3 -c "import gi"'
# gtk4.pc not found; ModuleNotFoundError: gi
nix develop path:./blood-client/desktop --command sh -c '
  printf "#include <gtk/gtk.h>\n" | "$BLOOD_CC" -x c -fsyntax-only -
  pkg-config --modversion gio-2.0
  blood --version'
# fatal error: gtk/gtk.h not found; GIO 2.88.3; Blood 0.0.23
```

The second shell's last command returned success; **the GTK header probe failed** and is not counted as a successful compile. GTK runtime use by Zenity does not supply the development headers/pkg-config integration or validate a custom binding. No Python GI substitution or handwritten GTK ABI/dlopen declarations were attempted.

**No GTK model/proof was possible with the allowed existing SDK.** Required approval: a disposable project-local shell extension supplying GTK4 development headers/pkg-config/native libraries (and a confined Blood FFI include tree for an actual Blood binding), using the existing pinned upstream nixpkgs rather than changing pins or global packages. A C-only toolkit proof needs no Python GI. Separate approval is required for any frontend/launcher/package implementation or upstream contribution; none is included here.

After that approval, a bounded owned-ADM proof could establish same-window token forwarding, stable app ID, second-process exit, urgency, reducer effects and directory/display independence. For **actual focus**, also require an explicitly approved isolated supported compositor environment whose normal activation policy honors the gesture; do not silently alter ADM policy or substitute urgency. Observe protocol token/activate traffic, pre/post target window identity, GTK `is-active` and compositor focused-window state with an independent foreground window. Check one-shot token handling and prevent inheritance to unrelated children. `adm click` may provide the real launcher input; `adm exec`/`gio launch` alone does not. No public listener is needed: use only the private session bus and private evidence files. The installed Nanosync launcher chain must then preserve the token all the way to the owning GUI and be retested; a standalone GTK proof alone is not parity.

## Verification, artifacts and cleanup

Only tracked changes: this note and its checklist source link. No code, pin/lock, cache, goal/task, defaults, services, staging, commit, push, external post or additional agent changed/created. Relevant repository instructions, research/Blood/ADM/Herdr skills and prior evidence were read. Initial missing `adm` on PATH was resolved using the already documented Nix profile PATH, not an installation.

Ignored artifacts: `desktop/.blood/evidence/desktop-activation-options/` contains official API responses/source snapshots, full .26 source archive and extracted UI, `tools.log`, `gtk-header.log`, `adm-policy.log`, `sway.conf`, and `cleanup.json`. No prototype executable or GUI was launched, no screenshot/visual/focus pass is claimed, no public network listener was opened. Only official source GET requests were made.

`adm destroy n-nanosync-activation-options` returned `{"ok":true}`. Directory removal asserted. All recorded owned PIDs **1001913, 1001914, 1001915, 1001920, 1001923, 1001944** were absent under `/proc` afterward (`cleanup.json`); no workspace/process was left running. No human desktop or other ADM workspace was used. `git diff --check` passed. Blood tests/builds were not rerun for documentation-only edits; existing installed-workflow evidence is preserved, not relabeled as rerun. Report sent to parent `mac-mini/t41`; parent owns verification/integration/push.
