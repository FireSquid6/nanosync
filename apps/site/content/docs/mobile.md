# Mobile sync

Build the app for [Android](installation.md#android-validation-build) or [iOS](installation.md#ios-source-build). Start with a disposable vault. The apps sync files to local folders; edit those files in another app.

## Connect an existing vault

1. [Create a vault](server.md#initialize-private-storage) and save its recovery key.
2. [Set up HTTPS](server.md#https-reverse-proxy). Use a dedicated origin reachable from the phone, such as `https://sync.example.com`, with no path prefix. Don't expose raw HTTP.
3. In the app, choose a mobile-data default and add the server with its origin, owner password, and device name.
4. Compare verification codes. Approve the exact request in `/admin` or via the [server CLI](administration.md#review-devices-and-vaults), then check approval in the app.
5. Tap **Connect existing vault**, select the vault and folder, and enter the recovery key.

## Choose a local folder

| Platform | Where to sync | Limits |
| --- | --- | --- |
| Android 12+ | Dedicated folder on primary shared storage. Grant **All files access**; picker access alone isn't enough. | No protected `Android/` directories, removable volumes, or cloud providers. |
| iOS 18+ | **Files → On My iPhone → Nanosync** by default. | Writable local folder picker is experimental. Avoid iCloud and third-party providers. Uninstalling removes app-owned folders, including unsynced edits. |

- Use an empty folder to test downloads. Existing non-ignored files can upload; add [ignore rules](ignore-rules.md) before importing them.
- Local files are plaintext. Use a passcode and keep separate backups and recovery keys.
- If storage becomes unavailable or sync is interrupted, restore access and retry. Clearing app data loses the recovery journal.

## Sync and check progress

When a vault is idle, the app checks for server changes without rereading every local file. Local edits may wait for the next full scan: about 20 seconds while the Android sync service runs, or up to two minutes while iOS is open. The OS can delay background work. Use **Sync now** before switching devices if you need an edit to arrive sooner.

| Control | Behavior |
| --- | --- |
| **Sync now** | Runs once without changing pause or background settings. Check progress on the vault screen. |
| **Background sync** | Opt-in. The OS can defer or stop work. Verify the last successful sync before relying on a recent edit reaching another device. |
| **Pin to widget** | Add **Pinned vault** from the home-screen widget picker. It shows the last recorded status and opens the vault when tapped. It does not run sync. |
