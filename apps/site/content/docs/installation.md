# Installation

**No published downloads yet.** Install from a checkout. The release commands below are for future use only. There is no published AUR package.

| Target | Install today |
| --- | --- |
| Linux x86-64 | [Nix](#nix-preferred-for-nix-users) or [standalone build](#build-the-standalone-executable) |
| Android 12+ | [Debug APK](#android-validation-build) |
| iOS 18+ | [Xcode source build](#ios-source-build) |

## Nix (preferred for Nix users)

```sh
# Linux x86-64, with Nix flakes enabled
git clone https://github.com/FireSquid6/nanosync.git
cd nanosync
nix build .#nanosync
./result/bin/nanosync --help
nix profile install .#nanosync
```

- `.#nanosync` is CLI-only. For the Linux desktop app and CLI, install `.#nanosync-desktop` and run `nanosync desktop`. Both use the same client state.
- Use the packaged launcher, not the internal ELF binary. It sets up the system libraries.
- Update through Nix, not the release installer. Use `nix develop` for source development.

## Build the standalone executable

**Requires:** Linux x86-64, Git, and Bun. Bun 1.4.2 is verified; avoid 1.3.3 (SQLite close failures).

```sh
git clone https://github.com/FireSquid6/nanosync.git
cd nanosync
bun install
bun run build:binary
./dist/nanosync --help
```

- `dist/nanosync` bundles the CLI, server, admin UI, and Bun. It needs standard Linux libraries, not an adjacent checkout, `node_modules`, or Bun install.
- Cross-build explicitly with `bash build/binary.sh TARGET OUTPUT`, e.g. `bash build/binary.sh linux-arm64 dist/nanosync-linux-arm64`. Use target suffixes from the asset table below. Cross-building does not validate runtime support.
- Before copying to `~/.local/bin`, check `command -v nanosync` and the destination. Don't overwrite unknown files, symlinks, or package-managed copies. Source builds have no release-installer receipt.
- For development, replace `nanosync` in examples with `bun packages/cli/src/main.ts` from the checkout root.

## Android validation build

```sh
# From the checkout root
nix develop .#android-build
bun install --frozen-lockfile
bun run build:android
```

- **Output:** `apps/android/app/build/outputs/apk/debug/app-debug.apk`. Use the [Android build guide](https://github.com/FireSquid6/nanosync/tree/main/apps/android#build-with-nix) for installation and device checks.
- **Signing:** debug only. Different signing keys can block updates. Don't clear app data to force installation. Production signing requires separate keys and fails if they're absent.
- **Release plan:** `nanosync-android-debug.apk` and `.sha256`, separate from the CLI installer. Release build and lint checks don't validate emulator or physical-device runtime behavior.

## iOS source build

- **Requires:** Apple Silicon Mac, Xcode, and Bun. Follow the [iOS build and signing guide](https://github.com/FireSquid6/nanosync/tree/main/apps/ios#build-and-run-headlessly).
- **Support:** targets iOS 18+. Sync was exercised on the iOS 27.2 simulator. Signed device installation, external editors, and background scheduling still need hardware validation.
- **Distribution:** no published build or App Store release. Start with a disposable vault.

Next: [connect the mobile app](mobile.md) or [try your first Linux sync](first-sync.md).

## State is separate from the executable

| State | Location |
| --- | --- |
| Server | `--server-dir DIRECTORY` or interactive selection. No default. |
| Client credentials, keys, journals, replica state | `~/.nanosync` by default. Use the same `--client-dir DIRECTORY` for all commands against custom state. |

- State directories: real, owned by the executing user, mode 0700. Secret files: owned regular files, mode 0600, without symlinks or hard links.
- Keep state and recovery material outside sync roots. Use the same dedicated, unprivileged OS user for the server and local administration.

## Start the Linux client

Run `nanosync client daemon` in a terminal, or install and start a systemd user service:

```sh
nanosync client daemon --make-systemd
systemctl --user enable --now nanosync.service
```

`--make-systemd` only installs the unit. The desktop app's **Quick Setup** asks before installing, enabling, and starting it. Closing the app leaves sync running. Use `systemctl --user disable --now nanosync.service` to stop the service and prevent startup at login. Setup does not enable running after logout.

## Existing installations

Existing CLI folder bindings start paused on first use of the daemon. Resume them from the desktop or with `nanosync client vaults resume --path DIRECTORY`.

**No supported migration from legacy commands or older setup state.**

1. Preserve old metadata, objects, client state, plaintext files, and recovery keys.
2. Create fresh server and client directories and explicitly import a separate plaintext copy.
3. Don't reuse an old `.nanosync` marker or delete your only copy. Replacing the binary does not migrate state.

## Release installer (after assets are published)

**Not available yet.** Check [GitHub Releases](https://github.com/FireSquid6/nanosync/releases) before running these examples. The installer needs all eight CLI assets and has no source-build fallback.

| Platform | Executable | Planned validation before publication |
| --- | --- | --- |
| Linux x86-64 | `nanosync-linux-x64` | Native runtime and standalone checks |
| Linux ARM64 | `nanosync-linux-arm64` | Native runtime and standalone checks |
| macOS Intel | `nanosync-darwin-x64` | Build only; runtime untested |
| macOS Apple Silicon | `nanosync-darwin-arm64` | Build only; runtime untested |

Each executable has a matching `.sha256` file. These are CLI assets, not desktop or mobile apps.

**Requires:** Bash 3.2+, `curl`, `sha256sum` or `shasum -a 256`, and standard system utilities. No `sudo`; the installer does not install dependencies or edit startup files.

```bash
# After publication: install or update to the latest stable tag
curl -fsSL https://raw.githubusercontent.com/FireSquid6/nanosync/main/build/install.sh | bash

# Or pin a published tag (v1.2.3 is an example)
curl -fsSL https://raw.githubusercontent.com/FireSquid6/nanosync/main/build/install.sh | NANOSYNC_VERSION=v1.2.3 bash
```

- Set `NANOSYNC_VERSION` or `NANOSYNC_INSTALL_DIR` on **Bash**, not `curl`. The default destination is `~/.local/bin/nanosync`.
- The default excludes prereleases; an explicit pin can select a published prerelease. The installer resolves one tag for both the binary and checksum.

### PATH and updates

```sh
# For this shell if the default install directory isn't on PATH
export PATH="$HOME/.local/bin:$PATH"
command -v nanosync
nanosync --help
```

| Case | Action |
| --- | --- |
| Unchanged installer-owned copy | Rerun the installer. It stages and verifies on the destination filesystem before atomic replacement. Failure before replacement leaves the old binary intact. |
| Old installer copy, no receipt | Inspect its origin before `--adopt-existing`. Adoption warns because the previous version can't be inferred. Later downgrades need `--allow-downgrade`. |
| Package-managed, modified, unknown, or symlink | Follow the diagnostic. Update package-managed copies through their package manager. Don't delete receipts or files to bypass protections. |

- Pass options after `bash -s --`. Receipts store destination, version, and hash under `${XDG_STATE_HOME:-$HOME/.local/state}/nanosync-installer`.
- **Restart running clients and servers yourself.** The installer only updates the executable and receipt. It doesn't touch app state, credentials, running processes, or services, and there is no self-updater.

### Verification and trust

- A SHA-256 checksum fetched over HTTPS detects corruption, not publisher compromise. Releases aren't independently signed. The piped script also trusts `main`; you can download and inspect it first.
- `--no-verify` explicitly skips the published checksum comparison, not HTTPS, local hashing, or ownership protection. Hash tooling is still required. Verification failures never trigger an automatic unverified retry.

```bash
# After publication, only if you accept skipping the published checksum
curl -fsSL https://raw.githubusercontent.com/FireSquid6/nanosync/main/build/install.sh | bash -s -- --no-verify
```

## Manual download (after assets are published)

**Not available yet.** Replace the example tag and asset with a published pair. Download into a new temporary directory and verify before running:

```bash
version=v1.2.3
asset=nanosync-linux-x64
download_dir=$(mktemp -d) || exit 1
(
  set -e
  cd "$download_dir"
  base="https://github.com/FireSquid6/nanosync/releases/download/$version"
  curl -fLSs --proto '=https' --proto-redir '=https' -o "$asset" "$base/$asset"
  curl -fLSs --proto '=https' --proto-redir '=https' -o "$asset.sha256" "$base/$asset.sha256"
  checksum=$(cat "$asset.sha256")
  [[ $checksum =~ ^[0-9a-f]{64}\ \ $asset$ ]] || { echo 'Invalid checksum file' >&2; exit 1; }
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "$asset.sha256"
  else
    shasum -a 256 -c "$asset.sha256"
  fi
  chmod 755 "$asset"
  "./$asset" --help
)
```

- Stop on any failure. Publisher-trust limits still apply.
- Run from `$download_dir` or inspect the destination and its ownership before copying. The example overwrites nothing and creates no installer receipt.
- Remove the temporary directory yourself when finished.

## Linux desktop download (after assets are published)

Download `nanosync-desktop-linux-x64.tar.gz` and its matching `.sha256` from the same release, verify with `sha256sum -c nanosync-desktop-linux-x64.tar.gz.sha256`, and extract into a new directory you own. Run `bin/nanosync desktop` and keep `bin` and `lib` together. The archive requires GTK/WebKitGTK and X11 or XWayland; the Nix desktop package supplies the library dependencies. The script installer only installs the CLI.
