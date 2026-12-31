# Bounded audit-retention / compatible-state gate at 2874644

**PASS on Linux for the one native boundary test and one paired password-success
fixture. No measured parity bug; no production, schema or policy change. The coordinator checked the frozen fixture and ELF
and independently replayed the paired runtime and verifier once.** This does not close a broader
Server/Release checklist item.

## Source boundary

Started clean at `2874644c0e3f71310fdd6e8b9b53a841b62068cc`. Read baseline
`packages/server-metadata/src/auth-repository.ts`, its auth-service/route callers,
`migrations.ts`, owner `recentActivity`, Blood `server-storage/{password,auth,
auth_routes,enrollment,browser,server,schema}.blood`, existing auth/enrollment
fixtures and [server-state-audit evidence](server-state-audit-evidence.md).

Both cleanup implementations delete audit rows with the strict predicate
`occurred_at_ms < max(0, time - 31_536_000_000)` (365 days, not calendar years).
They also expire password sessions at `<= time` and remove orphan non-initial
pending devices. Cleanup is inside login-failure, login-success and enrollment
transactions, not the health/capabilities read paths. Browser password failure
reaches login-failure cleanup; successful owner-password-only verification does
not itself mint a session or run login-success cleanup. No change to these paths.

Schema uses AUTOINCREMENT audit sequence, safe nonnegative integer timestamps,
immutable UPDATE protection, and the existing v6 origin/actor/target additions.
Sequence order is independent of timestamp order. Baseline owner recentActivity
selects six fields and filters owner actions; this fixture deliberately projects
**all** events into those same six fields so it also checks the new login event.
It does not change the production recentActivity filter.

## Deterministic native boundary

Added one test in `server-storage/auth_tests.blood`, using the existing in-memory
migrated `auth_database` and `audit_auth` helpers. Fixed time is
`1_790_640_000_000`; cutoff is exactly that time minus `31_536_000_000`.
Insertion sequence is deliberately not timestamp order:

| Audit sequence | Time | Expected after existing `login_failed(database, time)` |
|---|---|---|
| 1 | cutoff+1 | unchanged |
| 2 | cutoff−1 | pruned |
| 3 | exactly cutoff | unchanged |
| 4 | fixed time | ordinary `login.failure` appended |

The test does **not** call cleanup directly or add a clock hook to product code.
It asserts exact count, newest-sequence-first `[4,3,1]`, all six fields of each
retained/new row, no extra row and AUTOINCREMENT high-water mark 4. The real
transactional login-failure path invokes cleanup. Runtime below separately covers
the ordinary successful-password HTTP path with the real product clock.

Native result: picked/executed/passed **1/1/1**, failed/skipped/refused **0/0/0**.
Scoped Blood check passes; scoped lint has zero findings. An initial test
preparation refused an untyped integer-list literal; explicitly annotating the
sequence vector fixed it before execution. No CLI build ran on that refused
attempt. Exactly one successful normal CLI build was performed.

## Focused paired runtime

New opt-in runner: `interop/server-audit-retention.py` (no existing/default fixture
selection changed). Fixed phases:

1. Normal legacy owner init with an exclusive-created 0600 synthetic password
   file. One normal legacy startup/health/stop provisions its bootstrap file
   **before** measured copies; initial audit and sessions are empty.
2. Copy that disposable legacy-format directory separately for legacy and Blood.
   While each copy is stopped, insert only these matching synthetic audit rows:
   sequence 1 `vault.deleted` at 0; sequence 2 `vault.created` and sequence 3
   `vault.renamed` at `8_640_000_000_000_000` (valid far-future JS date). The latter
   controls cannot age across the cutoff during a normal test run. Explicit
   sequences exist only in test seeding, never product timestamp/sequence code.
3. Start each normal CLI server. Compare state immediately after the actual
   readiness marker, then GET `/v1/health` and `/v1/capabilities`; compare again.
   All seeded rows remain, with no table or schema changes. This is a startup /
   public-read observation, not an elapsed-time idle/maintenance certification.
4. Exactly one ordinary POST `/v1/auth/password` per measured implementation,
   body `{protocolVersion:1,password:<synthetic private value>}`. Require HTTP 200,
   exact response keys, protocol/status and a valid 32-byte base64url token.
5. SIGTERM and wait/reap. Require only old sequence 1 removed, exact controls
   retained, new `login.success` at sequence 4, descending order `[4,3,2]` and
   high-water mark 4. Require one new unbound session for the existing principal,
   32-byte digest, and expiry exactly creation+600000 matching the response.
6. Reopen each result using ordinary legacy `server vaults view --json
   --non-interactive`: exact empty-vault output and unchanged post-login snapshot.
   Remove all disposable state, password, copied prefix and HOME/XDG.

Each command includes `--server-dir <copy> --non-interactive --json`. Serving uses
`server run --host 127.0.0.1 --port <reserved-private-port>`; native serving runs
only a copied normal `nanosync_cli.main` ELF from `copied prefix with spaces`.
No preview/disposable-init executable, legacy fallback in native PATH, injected
clock, replayed product timestamp or direct credential/state repair.

The retained control six-tuples are exactly:

```text
(3, vault.renamed, 8640000000000000, browser,
  22222222-2222-4222-8222-222222222222, 11111111-1111-4111-8111-111111111111)
(2, vault.created, 8640000000000000, server-local,
  null, 11111111-1111-4111-8111-111111111111)
```

New row is exactly `(4, login.success, <session creation time>, server-local,
null, null)`. The real time is checked as a safe integer in a broad valid clock
domain, not against elapsed time or a moving 365-day boundary. Fixed-clock native
coverage, not runtime seeding, proves the exact millisecond cutoff.

Full schema and all other SQLite tables, including account/verifier, rate-limit,
device, enrollment, vault/revision and migration state, are compared exactly in
memory before/after and after legacy reopen. No values/dumps/credential hashes
are printed or retained. Session rows and audit sequence have the explicit
expected changes above. DB/pepper/bootstrap ownership, 0600 mode, single-link
regular-file identity remain unchanged; pepper/bootstrap size/mtime also remain
unchanged. This is not populated-vault/object preservation evidence. Hidden audit
columns are outside the six-field retention assertion.

## Commands, offline toolchain, ABI and isolation

Private retained OUT: **`/tmp/ns-audit-retention.Qxkm3e`**. `build.sh`, `run.sh`,
`verify.py`, frozen runtime/native test sources, inactive ELF, tool/ABI and safe
verification output remain for one t41 replay. From the checkout:

```sh
# Executed once through the successful build phase (do not rebuild for replay):
bash /tmp/ns-audit-retention.Qxkm3e/build.sh > /tmp/ns-audit-retention.Qxkm3e/build.log 2>&1
# Successful focused runtime execution:
bash /tmp/ns-audit-retention.Qxkm3e/run.sh
# Verification was run with pinned Python in networkless read-only-host bwrap:
OUT=/tmp/ns-audit-retention.Qxkm3e
/usr/bin/bwrap --unshare-all --die-with-parent --ro-bind / / --tmpfs /tmp \
  --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --chdir /home/firesquid/worktrees/nanosync/parity-cli \
  -- "$(<"$OUT/python-path")" "$OUT/verify.py"
```

Build runner uses a new private Blood DB and copied cached packages,
`BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic`, `nix develop --offline path:.`,
and `bwrap --unshare-all --new-session`, private proc/dev/tmpfs and HOME/XDG.
Pinned Blood 0.0.23 `#304e45c1` / store vintage `#ce5d0f30`, Clang 21.1.8,
Bun 1.4.2, Python 3.14.7, Nix 2.35.6. Existing GitHub flake/package pins unchanged.
Exact inner commands in retained `build.sh`:

```sh
blood --db "$OUT/store" test server-storage/auth_tests.blood -k "audit retention prunes strictly" --engine native
blood --db "$OUT/store" check server-storage/auth_tests.blood
blood --db "$OUT/store" lint server-storage/auth_tests.blood
blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync-generic"
```

ELF SHA-256 `e149c29943d8f37d0b2c0bc670f64b9ec44a24b39a32f1bd461968f451831356`.
Coordinator replay runner SHA-256 `9f7f6091cb253b4ba750664178fc28ef908c70059f63b21d6ae842583680c775`.
Linux x86-64 stripped dynamic PIE, x86-64-baseline ISA note, GNU/Linux 3.10.0 note;
Nix glibc 2.44-25 interpreter, direct GLIBC symbol requirements through 2.42.
llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, curl 8.22.0, unistring 1.4.2 and
transitive libraries resolve. Verified 49-path read-only runtime closure; no
missing library. Nix-host ABI preview only, not portable/minimum-host validation.

Runtime runner uses `bwrap --unshare-all --die-with-parent --new-session
--clearenv`, actual private net/PID namespaces and tmpfs `/tmp`, private proc/dev,
only the runtime closure plus read-only baseline packages/node_modules, frozen
fixture and inert ELF. No host HOME/tmp, writable checkout, Nix socket or
credentials. App environments explicitly set HOME/XDG, locale, native-only PATH
and required Nix library paths. All mutable state is disposable tmpfs.

Payload-free socket metadata verification found exactly three loopback listeners
(one setup, two measured), seven loopback client connects and no IPv6/non-loopback
address. Only AF_UNIX/AF_NETLINK namespace setup accompanies AF_INET loopback.
No payload tracing or app raw logs. Private process streams are captured in
memory, never emitted on failure. Safe failure output is phase-only.

AST / actual projection-verifier selfcheck passes **1 positive / 9 negative**
cases, including every changed retained field, old-row survival, missing and
reordered rows. Offline codehygiene passes after whitespace-only phase spacing
and line wrapping; final AST/selfcheck also passes. One initial runtime harness
attempt failed in preflight because `Path.open` does not accept `opener`; fixed
to exclusive `os.open` before any server/state setup. The next focused pair
passed; no broader fixture or build rerun. Post-pass cosmetic changes do not
alter fixture behavior; t41 replays the final frozen runner.

## Teardown and limits

Each child is terminated and waited/reaped, including readiness-failure cleanup;
the TemporaryDirectory is absent after return, and namespace tmpfs disappears on
exit. Owned build store/cache/HOME/XDG and raw payload-free trace files were removed
by retained `cleanup.sh` after verification (safe verification summary retained).
No synthetic DB, password, session token, pepper or bootstrap bytes survive in OUT.
Only safe summaries, sources, inactive ELF and build/ABI evidence remain.

For t41: `bash /tmp/ns-audit-retention.Qxkm3e/run.sh`, then the verification command
above; `run.sh` uses the retained frozen fixture, not a mutable fixture path.
Verification expects fresh payload-free trace files from that invocation.
Remove only this exact OUT after independent replay/integration. Rebuilding would
require recreating the removed build scratch/cache; it is not needed for replay.

Codehygiene reported an available 0.8.0 update (installed 0.5.0); no tool update
was performed.

Final diff: native test, opt-in runtime fixture and this evidence only. Baseline
packages, product Blood, schema, dependencies and pins unchanged; empty index;
`git diff --check` passes. No mobile, agents, goals, staging, commits, push or
public deployment. No full auth-stderr/native/workspace/CLI matrix rerun,
registration/enrollment retry, populated migration, expiry/orphan-device boundary,
long-idle or complete-history guarantee. Coordinator replay matched the paired safe output, teardown, projection-verifier 1 positive/9 negative, empty stderr and loopback-only socket metadata. No rebuild or broad rerun. Owned scratch removed; ignored `.cache/server-audit-retention-2874644/` retains scripts, ABI/closure and safe verification metadata only.
