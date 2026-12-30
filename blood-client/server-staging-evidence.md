# Bounded server staging recovery comparison at d58a37c

Independent pre-mobile evidence slice; **t41 independently reran both startup cases**. Server restart-recovery and every CLI gate remain open. No server/production patch, default/pin/install/host change, release claim, mobile work, agent, Git staging/commit/push or persistent goal.

## Scope and classification

Started with a clean worktree at `d58a37c0326c8b1956746471e372fd1f6d90d01f` (also the locally recorded `origin/blood-rewrite`). Offline `git merge --ff-only origin/blood-rewrite` reported already up to date; no remote freshness fetch is claimed. The following baseline paths have **no diff from `fe20891`**: `packages/server-core`, `packages/server-metadata`, `packages/server-object-storage`, and CLI `server.ts`, `server-ownership.ts`, `security.ts`. In particular, `LocalFilesystem.reclaimAbandonedStaging` is unchanged.

- **Unit/library evidence:** existing `packages/server-object-storage/tests/local-filesystem.test.ts:405` restart fixture, one selected test, four expectations, 21 others filtered out. Reopening a `LocalFilesystem` is not ordinary server startup or ownership evidence.
- **Ordinary startup evidence:** new bounded [fixture](interop/server-staging.ts) uses unchanged legacy `runServer`, the same production entry function used by the CLI and existing [server-storage interop fixture](interop/server-storage.ts), and a freshly compiled Blood preview through `--disposable-existing`. Real loopback HTTP `/v1/health` must return 200. This is **not** an installed CLI/service/browser/deployment test. Blood CLI `server run` was traced, not executed.
- The broader existing interop fixture was read, **not run**: its nonconforming `unknown` staging case and other negative safeguards do not answer this normal abandoned-UUID question, and its attack-path cases are outside this slice.

Each of two separate private deployments starts as an empty baseline deployment through normal legacy startup. No owner password, client enrollment, token, vault key or real deployment copy is needed. Legacy creates synthetic bootstrap/pepper state internally; it remains only in private namespace scratch and is deleted, never printed, passed as argv/env, or retained in evidence. No database or content dumps are made.

A synthetic immutable `chunks/published` is seeded with `LocalFilesystem.putIfAbsent` **while holding normal `acquireServerStorage` ownership**. It has no catalog row and is not an authenticated encrypted-object/API publication test. Normal Blood startup succeeds on this clean state before residue is added. Both runtimes are stopped, and `.sync-owner` must be absent before fixture residue is constructed:

1. One owned regular mode-0600 abandoned legacy staging file named `12345678-1234-4234-9234-123456789abc`, link count 1.
2. Separately, one staging hardlink with that name to the owned, normally published fixture path, link count 2. This safely reuses the existing restart unit fixture's stopped-publication residue shape. It is **constructed residue**, not an observed interrupted upload, killed writer, injected power failure, or claim of power-loss durability. No other path is linked or targeted.

No symlink, malformed name, live/stale lock experiment, lock removal/bypass, arbitrary target, real state or secret is tested. All directories are owned mode 0700; stage ownership, regular type, mode and link counts are asserted. No sleeps, real-time deadlines or elapsed-time assertions select a boundary. Legacy's config rejects port 0. The committed fixture uses port 7337 only inside the fresh loopback namespace, avoiding reservation/rebind races. Blood preview accepts port 0.

## Observed result

| Case | Clean Blood control | Blood with residue | Legacy with same residue | Blood after legacy recovery |
| --- | --- | --- | --- | --- |
| Regular UUID file | URL + HTTP 200 | Exit 2, no stdout URL, stderr matches `refused`; stage stats and bytes unchanged | Ready + HTTP 200; staging empty | Ready + HTTP 200 |
| Publication staging hardlink | URL + HTTP 200 | Exit 2, no stdout URL; stage stats/bytes unchanged, published inode retained and link count still 2 | Ready + HTTP 200; staging empty; published same device/inode, bytes and mode 0600, link count restored to 1 | Ready + HTTP 200 |

The regular case also preserves the unrelated published device/inode, bytes, mode and single-link invariant. These are two cases / **10 ordinary startup attempts**: four healthy legacy starts, four healthy Blood starts, two Blood refusals. Healthy runtimes have `.sync-owner` present. Every stopped/refused runtime leaves `.sync-owner` absent; no lock is manually removed. Each Blood success is SIGTERM-stopped and must exit 0 with exactly one URL line and empty stderr; each child is awaited with stdout/stderr drained. Legacy `stop()` is awaited in `finally`. Owned scratch is removed and absence asserted. The separate network/PID namespace exits after the fixture, removing its listeners and any surviving namespace processes; no host network listener is used.

Final runtime summary:

```text
regular: clean Blood ready; staged Blood refused/preserved; legacy reclaimed/healthy; inode retained; Blood healthy after recovery; owners released
publication-link: clean Blood ready; staged Blood refused/preserved; legacy reclaimed/healthy; inode retained; Blood healthy after recovery; owners released
owned state removed; all awaited runtimes stopped
```

Selected existing unit: **1 pass, 0 fail**. New fixture strict TypeScript check passed. Fresh Blood preview build, entry check and scoped preview-main lint passed. Offline codehygiene on the new fixture reports no squiggles after wrapping its summary line (installed preview 0.5.0 notes 0.8.0 available; no update).

The first fixture attempt stopped before any listener because legacy config rejects port 0. An initial successful run reserved and released a port; t41 changed the fixture to a fixed private-namespace port and reran both cases and strict TypeScript successfully with the same preview ELF. The first setup error is not a staging result.

## Ownership and shared disk-open trace

Primary sources (paths relative to repository root):

- `packages/cli/src/server.ts:54–149`: `runServer` first acquires storage ownership; `startOwnedServer` then validates config/pepper, provisions bootstrap, opens metadata, constructs `LocalFilesystem`, and awaits `existsBatch([])` to await initialization/reclamation **before** starting HTTP/scanner/cleanup. Failure releases ownership; successful stop drains server/cleanup/scanner, closes DB, then releases ownership.
- `packages/server-object-storage/src/index.ts:333–389`: initialize validates root/temp directories then reclaims staging. Legacy UUID names rely on exclusive startup ownership; PID-prefixed names additionally check another process's liveness, and in-process active paths are skipped. Validated abandoned entries are unlinked and the staging directory fsynced. The existing hardlink fixture exercises the normal link-then-stage-unlink publication interval. Only the normal stopped cases above were executed here.
- `blood-client/server-storage/server.blood:89–139`: both preview and CLI serving enter `serve` → `with_daemon_owner` → `serve_owned`. Private-file validation and metadata open/validation precede `Disk.open`; pepper/bootstrap reads and listener binding/readiness follow it. `daemon/ownership.blood:8–18` releases the published lease on success or error. Thus occupied staging fails before a Blood listener or ready URL, while unwinding disk/metadata and ownership.
- `blood-client/server-storage/storage.blood:40–45` → `disk.c:49–88`: `Disk.open` calls `nanosync_server_disk_open`. The C function validates/open root, existing objects and private staging directory (creating the latter if absent), scans for any entry other than `.`/`..`, and closes descriptors/refuses if occupied. It never removes these entries. Ownership is a caller responsibility, not acquired inside C disk-open.
- `blood-client/server-preview/main.blood` calls `serve` for `--disposable-existing`. `blood-client/cli/server.blood:49–78,107–114` uses the **same `serve`/disk-open**, but CLI listen options request metadata upgrade and allow the separately configured deployment flags. The preview existing path does not silently migrate; this runtime slice used only preview existing-state startup.

Shared and nonshared local surfaces:

| Blood surface | Storage ownership / disk-open path (source trace, not runtime coverage here) |
| --- | --- |
| Offline `storage`, `retention-dry-run`, `gc-dry-run`, `scan`, `diagnostics` | CLI `owner_call` / preview owner stdin → `setup.blood:owner_request` → `with_daemon_owner` → `owned_request` → `open_metadata` → **same `Disk.open`**. Scan updates integrity metadata; these report surfaces must not acquire new implicit staging-deletion behavior accidentally. |
| Local `createVault` | Same owned request and **same `Disk.open`**. CLI `provision.blood:provision` holds `with_daemon_owner` before calling `owned_request` directly. |
| Preview owner `setup` | Exclusive `with_daemon_owner`, metadata only; no `Disk.open`. |
| Metadata-only pending/devices/vault lists, enrollment decisions, revocation, rename/delete marking | `owner_request` opens metadata and calls `owner_operation`, without disk-open or storage lease. These are allowed alongside the serving owner. |
| Preview explicit init/upgrade; CLI server init | Owned metadata setup/upgrade, **no `Disk.open`**. Directory initialization is a separate operation; a metadata `ready` response is not storage-serving readiness. |
| Online HTTP/browser administration and reports | Reuse the disk already opened by `serve_owned`; no per-request disk-open. |
| Native server-storage tests | Direct `Disk.open` callers in admin, vault and maintenance tests; not ordinary lifecycle evidence. |

Legacy `localAdminReport` (`packages/cli/src/server.ts:34–51`) also holds ownership and awaits `LocalFilesystem` readiness, and therefore can reclaim staging. This slice does not decide whether that side effect must be copied to Blood's offline reports.

### Smallest safe next seam — design only, no implementation

Keep generic `Disk.open` occupied-staging refusal unchanged. The narrow follow-up is a **separate explicit startup recovery operation** invoked only inside `serve_owned`, after ownership plus private-file/schema validation and before ordinary `Disk.open` / listener readiness. Do not attach deletion to generic disk-open: that would silently affect offline reports, vault creation and direct tests. Do not call recovery from a read-only/admin surface merely because it owns storage. Decide any baseline offline-report recovery compatibility separately.

A reviewed implementation would need existing descriptor/private-state safeguards, validated normal legacy UUID and owner-prefixed abandonment rules, preservation of active uploads and unrelated publications, directory durability/error handling, and explicit readiness/teardown tests at that lifecycle seam. This two-case residue comparison is not sufficient evidence for arbitrary hardlinks, concurrent writers, interruption or filesystem failure. No safeguard relaxation, recovery helper, new mode, product decision or production change is authorized here.

## Exact commands and ABI

Run from repository root, with cached tools only. Recorded output directory: `/tmp/ns-server-staging.ThKUnP`; all retained logs contain only build/check/summary/ABI data. Existing runtime state was in namespace-private `/tmp`, **not** retained there. No dependency fetching or package installation occurred.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-staging.XXXXXX)
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir -m 700 "$OUT/home"
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
git diff --exit-code fe20891 -- packages/server-core packages/server-metadata packages/server-object-storage packages/cli/src/server.ts packages/cli/src/server-ownership.ts packages/cli/src/security.ts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" "$@"
}
sandbox "$BUN" blood-client/interop/server-staging.ts "$OUT/server-preview" > "$OUT/runtime.log" 2>&1
sandbox "$BUN" test packages/server-object-storage/tests/local-filesystem.test.ts -t 'restart reclaims legacy staging and an interrupted publication hard link' > "$OUT/unit.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-staging.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main) > "$OUT/blood-check.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-preview/main.blood) > "$OUT/blood-lint.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/interop/server-staging.ts" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview"; readelf -l "$OUT/server-preview"; ldd "$OUT/server-preview"; sha256sum "$OUT/server-preview" packages/cli/src/server.ts packages/server-object-storage/src/index.ts blood-client/server-storage/disk.c; } > "$OUT/abi.txt" 2>&1
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store" "$OUT/home"
```

The runtime environment is cleared (no inherited credentials); `/home` is hidden except for the read-only checkout; host filesystem mounts are read-only except owned output. Loopback exists only in a fresh network namespace. PID namespace `/proc` matches ownership PID/start-time records. Namespace teardown, child reaping and scratch deletion are separate from crash recovery and do not simulate power loss.

ABI: Linux x86_64, Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2** (`744846f84`). Unmodified pinned `blood-client/flake.nix`: nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. No CPU/target override. Fresh preview is stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ELF ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Nix linkage includes glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, libunistring 1.4.2, zlib 1.3.2. This is a pinned Nix-backed development preview, **not portable ABI/support-floor certification**.

SHA-256 of the exercised preview: `fd76bd0e7b47e8b9b016881928f7bc32afebd1c3f6f05b3b81a1e5b783ea729e`.

Remaining: actual interrupted legitimate writer/publication and broader restart recovery; deployment import/upgrade retaining registrations, credentials, vaults, objects and audit state; supported installed lifecycle, load/transport and large-object gates. No checklist checkbox is closed by this evidence.
