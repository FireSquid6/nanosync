# Native sync status: local source audit

Baseline: `6f904ef`. This is a source audit, not a new sync or native runtime test.

| Host | What exists now | What the preview can see today |
| --- | --- | --- |
| iOS | The installed opt-in live-sync and onboarding hosts open their bound private `journal/local.sqlite` through the shared replica package. Their worker receives the shared sync result and closes the DB. See [`ios/live-sync/pass.blood`](ios/live-sync/pass.blood), [`ios/live-sync/Proof.swift`](ios/live-sync/Proof.swift), and [`ios/onboarding-sync/Onboarding.swift`](ios/onboarding-sync/Onboarding.swift). | `org.nanosync.blood.preview` is a separate app sandbox. It has no replica binding or existing sync result of its own. |
| Android | The installed opt-in live-sync and onboarding hosts use the same shared journal and pass in their own sandbox. The native worker validates its private root and journal binding before invoking Blood. See [`android/live-sync/worker.c`](android/live-sync/worker.c) and the [`live-sync build`](android/live-sync/build.sh). | `org.nanosync.blood.preview.android` is also a separate sandbox. It has no replica binding or existing sync result of its own. |

## What the shared engine actually knows

- [`SyncPassResult`](../replica/sync_pass.blood) reports `Applied`, `Unchanged` or `Deferred` for a current pass. This is a return value, not a persisted run history. The observer cannot recover an earlier outcome from that enum after restart.
- The [journal schema](../replica/schema.blood) stores monotonically tracked observed, accepted and applied heads. A positive applied sequence means a revision is locally applied; it does **not** mean the device is currently caught up, online, or free of unsynced edits. A zero or missing applied head is not evidence of a completed sync. An accepted-but-unapplied revision is local pending work, not live progress.
- [`open_conflict_count`](../replica/status.blood) reads the durable count of open conflicts. Operation and transfer rows are journal work records; even `running` rows are not proof that an app worker is currently active. Do not infer progress percentages from them. Preserve only the limited status needed by the UI; do not send revision IDs, path names, operation details, or raw errors into frames.
- **Last successful sync time is unavailable on both Blood mobile hosts.** Neither the journal nor the hosts record it, and an `Unchanged` pass need not move the applied head. A remote revision's `created_at` (the live proof even supplies a fixed fixture value), cache access time, or the database's modification time describes something else. The Linux daemon's [`lastSuccess` schedule](../daemon/README.md) and legacy mobile apps' timestamps are written by other apps and are not valid sources for these native Blood hosts. Reading a local result must not start another pass merely to produce a timestamp.

## Read-only integration boundary

Project a few values from an already-owned replica journal, with a consistent read and with existing ownership/binding checks intact: applied sequence, accepted sequence if needed to show pending work, and open conflict count. [`Database.open_existing`](../sqlite/sqlite.blood) supports read-only mode if a new reader is necessary; do not use [`open_replica`](../replica/open.blood) just to display status because it can create files, set journal options and migrate. A read may only target the app's authorized local replica. Do not add a cross-app file search, an import of personal or legacy journals, or a new persistence format. Prefer an existing owned DB handle when available. With no bound replica (including the normal preview launch), show no local sync result. With a readable journal but no success timestamp, show that the time was not recorded, not “Never” or a fabricated date.

Native verification needs two distinct cases: the standalone preview with no source, and an opt-in host or test harness reading a disposable journal genuinely written by the shared engine. A seeded test row can verify a presentation branch, but does not prove the host has a real local result source. Neither case needs a status-specific network request.
