# Blood daemon reverse-sync failure — continuation after `2692438`

This fixes only the real daemon/replica failure recorded in
[desktop sync evidence, gap 2](desktop-sync-evidence.md#gaps--nonclaims).
Second-launch activation and live GUI Queue Sync verification remain separate.
No desktop code, server code, production defaults, migration ledger, wire format,
release output, service activation or goal was changed. No delegation, staging,
commit or push was used.

## Reproduction and root cause

Disposable native Blood CLI/server/daemon, two independent bindings of **one
registration**, one vault, private HOME/client/server state and no legacy/helper
executable on the client PATH. No display is necessary: the failure reproduces
without a GUI. The requested ADM skill was read; no ADM workspace was created or
borrowed.

The scenario replays the preceding concurrent `note.txt` edits, real conflict
copy and its byte-exact contents, deliberate conflict-copy deletion, daemon
restart, real server outage and recovery. A stable loopback test proxy forwards
normal requests to the real Blood server. Restart uses a fresh ephemeral backend
port: immediate reuse of the preview listener's port can fail during TCP teardown;
no server transport change or timed wait was introduced for that unrelated issue.

- Sequential explicit first→second→first passes **passed unchanged**. This was not
  treated as reproduction of the documented failure.
- The original file-visible sequence **failed on unchanged binaries**: automatic
  first→second transfer makes `after-close.txt` visible, then the test writes a new
  second-root file immediately. Explicit CLI retry returns `OPERATION_FAILED`.
  Sanitized journal diagnostics show second **Accepted=6, Applied=5, Observed=6**;
  the first replica is **Accepted=Applied=6**. Source plaintext survives.
- A temporary diagnostic build emitted only the literal error category
  `PreflightError.UnexpectedPath`, never the pathname, server body, credentials or
  journal contents. This instrumentation was removed; daemon code has no diff.
- The permanent integration regression makes the same boundary deterministic.
  A second incoming file has a distinct chunk and installs after `after-close.txt`.
  Its real HTTP GET is an explicit barrier: the proxy first asserts the earlier
  file is visible, then writes the reverse file before serving the later chunk.
  No sleeps, elapsed-time deadlines or filesystem-event scheduling guesses select
  the boundary. The fixture **fails against the original `2692438` native CLI**.

Incoming installation publishes a filesystem name before whole-tree apply
verification/commit. A user can legitimately create an unrelated file in that
interval. The exact branch verifier correctly refused that unaccounted file, but
left Accepted ahead of Applied with a durable running apply. Every subsequent
sync retried the same apply and refused the same new file. This is an apply
finalization/recovery bug, not registration identity, UI ownership or a server
reverse-transfer defect.

## Small shared fix and retained invariants

Only `replica/{apply_execute,branch_inventory,branch_verify}.blood` and the new
`replica/apply_additions.blood` change runtime behavior.

After all incoming child operations are accounted for, the stationary apply
records new local regular files in its **existing private apply plan**, in an
optional `local_additions` field. Each observation freezes path, device/inode,
size, SHA-256 and executable mode before finalization. Older pending plans without
this field can recover the reported failure. No table/schema/migration change. Older Blood binaries may fail closed on the new
private plan field; downgrade compatibility for these journals is not claimed.

- Initial acceptance still requires the exact previous inventory; a pre-existing
  unexpected file cannot enter this path. Ordinary branch/proposal/merge
  verification and public `finish_verified_apply` remain strict.
- Target and previous paths, including tombstones, evictions and moved-away paths,
  are reserved using component-wise Unicode collision keys. They cannot be
  relabeled as additions. New directories remain refused; this is intentionally
  the smallest fix for the reported **new-file** failure.
- The unchanged safe scanner rejects symlinks, hardlinks, unsafe entries and
  ambiguous names. Frozen additions must still match identity, size, full hash
  and executable mode. A changed/replaced/missing frozen addition is refused,
  without replacing its observation or deleting its plaintext. Additional new
  files may be appended on retry only after existing observations verify.
- Final verification checks the complete authenticated target **and** every frozen
  local observation, followed by the existing whole-snapshot freshness check.
  No blanket ignore rule or permissive unexpected-path catch is used.
- Accepted/head identity, complete running child batch, target content and atomic
  inventory/Applied/operation completion checks remain intact. Only authenticated
  target entries enter the applied inventory and suppression records. Additions
  stay untracked/dirty for the next ordinary publication, never masquerading as
  remote entries or being moved out of the user's folder.
- A change arriving after the observation/freshness boundary still causes a safe
  retry; it is not silently adopted. This does not make arbitrary edits to tracked
  files during a frozen apply acceptable.

## Deterministic regression

`interop/daemon-bidirectional.ts` uses only the native Blood CLI/server for the
application runtime; pinned Bun **1.4.2** is the disposable test driver/proxy and
journal oracle/failure injector. It checks both:

1. Continuous bidirectional convergence when the reverse file is written inside
   incoming apply; text and binary plaintext remain byte-identical, the source
   inode is unchanged, the resolved conflict stays absent, heads converge,
   proposal/operation journals clear, and repeated idle passes publish nothing.
2. A deterministic failed final transaction followed by daemon restart. At the
   download barrier, the fixture installs a trigger into its own disposable open
   database to abort completion. The local observation is durably present while
   Applied remains behind. The trigger is removed before another replica open;
   schema validation is never bypassed. Changing the frozen local file then
   causes a real CLI failure with unchanged pending plans and intact changed
   plaintext. Restoring its exact bytes and restarting completes apply and normal
   publication without relocating the file. This is injected SQL rollback plus
   restart, **not** a power-loss or SIGKILL claim.

The three new Blood tests separately cover strict pre-acceptance/strict-finalizer
refusal, durable plan round-trip, changed frozen contents/mode, corrupted incoming
contents, forged target-path additions, unchanged authenticated inventory,
new-directory refusal, replacement identity and unsafe symlink refusal. Unicode
aliases cannot disguise tombstone, evicted or prior paths as new additions.

## Verification

All Blood gates/builds and live fixture families used the **desktop Nix SDK**:

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
cd blood-client
nix develop path:./desktop --command sh -ec '
  blood test --all-reaching
  blood check
  blood lint
  blood build nanosync_cli.main -o desktop/.blood/nanosync-reverse-final
  blood build nanosync_daemon_preview.main -o desktop/.blood/nanosync-daemon-reverse-final
  blood build nanosync_server_preview.main -o desktop/.blood/nanosync-server-reverse-final
  blood build nanosync_desktop.main -o desktop/.blood/nanosync-desktop-reverse-final
  blood build nanosync_interop.main -o desktop/.blood/nanosync-interop-reverse-final'
```

- Blood **0.0.23**, Linux x86-64: **256 passed**, zero failures/skips/refusals
  (22 cached); clean check, **0 lint findings**; all five native builds passed.
  `/tmp/ns-reverse-final-gates.log`.
- Native same-registration regression passed on final artifacts, and failed on the
  original artifacts at the intended unexpected-path boundary.
  `/tmp/ns-reverse-regression-{red,green}.log`.
- `real-server.ts` with the new interop and daemon binaries passed populated
  import, history/ancestry refusal, layout, hydration, restore, SIGKILL recovery,
  exact proposal replay, convergence and cleanup. `daemon-scheduler.ts` passed
  stepped full-pass counts, real observation, retries, pause/manual/restart,
  cancellation and local-mutation draining. `/tmp/ns-reverse-core-fixtures.log`.
- `daemon-bindings.ts` and `cli-client.ts` passed on final daemon/CLI/server builds,
  including conflict resolution/restart, repair/removal guards, enrollment,
  PTYs, two replicas and plaintext preservation with helper executables absent.
  `/tmp/ns-reverse-client-fixtures.log`.
- After adding the final reserved-path/mode regressions and rebuilding, all five
  fixture families above passed again in one desktop-SDK invocation on those
  final binaries: `/tmp/ns-reverse-final-fixtures.log` (exit **0**).
- New TypeScript fixture passed strict/noUncheckedIndexedAccess typechecking.
  Scoped codehygiene was run and whitespace/line-wrap findings addressed in two
  passes. Two remaining `cramped_layout` warnings mark the cohesive changed-byte
  injection/rejection sequence; reviewed, not a clean codehygiene claim. Blood is
  unsupported by that tool. Installed 0.5.0 advertised 0.8.0; no update performed.
- `git diff --check` passed. No production data or installed user service was used.

Early diagnostic builds/tests and fixture development failures are not final
passes. In particular, attempting to preinstall a persistent test trigger was
correctly refused by schema validation; the final fixture installs its abort only
inside the already-open pass and removes it before reopening.

## Sanitization, cleanup and limits

The fixture checks captured native outputs against its actual owner password,
pending password-session token, recovery key, registration bearer token and cached
master key. Retained diagnostics contain only fixed categories, counts and
sequence values; no credentials, state snapshots, manifests, chunk bytes or raw
journals are retained. Text logs live under the ignored
`desktop/.blood/evidence/daemon-reverse-sync/` directory.

Every owned server/daemon exits **0** on SIGTERM; daemon socket removal is asserted.
The proxy is stopped and disposable state removed in `finally`, including expected
red runs. The scratch directory from an early failed teardown was explicitly
removed after its owned daemon exited. All verification Herdr terminals are
collected/removed; unrelated agents, displays and services are untouched.

No new GUI walkthrough, second-launch activation, live Queue Sync, systemd/login,
other operating system/architecture/mobile, release packaging or power-loss
certification. New files remain dirty after incoming apply and may require a
subsequent ordinary pass to publish; no scheduler timing/default was changed.
