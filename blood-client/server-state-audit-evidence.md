# One legacy-format SERVER rename/audit slice at clean 2dd54c8

**PASS for one compatible local mutation on Linux. t41 independently reran the exact fixture and payload-free socket checks after requiring private-file metadata before each audit query.**
Not release migration, data/journal preservation, complete audit retention or
rollback evidence. No Server or Release checklist checkbox closes.

## Boundary and source review

Started clean at `2dd54c8efd34c35011ae2eafd92d017fe6b78009`, equal to locally
recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite`
reported already up to date. No fetch or remote-freshness claim. Read the
[forward-vault fixture/evidence](cli-linux-parity-evidence.md#bounded-forward-add-vault-compatibility-base-b004f6e),
`interop/cli-offline.py`, baseline `packages/cli/src/main.ts` init/create/view/rename
callers, `packages/server-core/src/owner-operations.ts` and
`packages/server-metadata/src/{migrations,vault-repository}.ts`; also Blood
`cli/server.blood`, `server-storage/{owner,vaults,browser,schema}.blood` owner,
rename and audit paths. Baseline `recentActivity` selects six public fields,
filters six owner actions, and orders newest-first by audit sequence, limit 100.
Both local rename paths update the name and transactionally append
`vault.renamed` with server-local origin, null actor and the vault UUID target.
Audit sequence and vault sequence are separate values.

`git diff --exit-code fe20891 -- packages bun.lock package.json` passes. Only
`interop/cli-offline.py`, this evidence and the Server checklist note change.
No runtime/schema/default/dependency/pin/service/mobile changes. The unresolved
full auth-stderr fixture was **not invoked**; this pass says nothing about it.

## Small opt-in and one actual execution

New `--server-audit` reuses normal legacy init, exactly one synthetic legacy
human create, copied-prefix Blood execution and existing exact human/JSON
legacy/Blood/legacy view checks. No new provisioning implementation or direct
state seed. The shared password delivery now uses exclusive creation and sets
0600 before writing. Other opt-ins/default command selection remain unchanged;
they were not rerun in this bounded slice.

Inside fresh private scratch, ordinary commands were:

```text
legacy: server --server-dir <scratch>/bun-server --non-interactive init --password-file <scratch>/synthetic-password --json
legacy: server --server-dir <scratch>/bun-server --non-interactive vaults create --name presentation-False-create-dumb --recovery-output <scratch>/bun-False-create-dumb-recovery
legacy/Blood/legacy: server --server-dir <scratch>/bun-server --non-interactive vaults view [--json]
Blood: server --server-dir <scratch>/bun-server --non-interactive vaults rename --vault 604e816f-5b4d-47f7-a9cf-f094f3ed62d6 --name audit-renamed-synthetic --json
legacy/Blood/legacy: server --server-dir <scratch>/bun-server --non-interactive vaults view [--json]
```

Init, create, rename and all **12** view status/stream checks passed. Each command
exited 0 with empty stderr. Create's exact human progress/result was checked
privately, not retained. All public view bytes are constructed from the original
create UUID and expected names/sequence, not accepted from a post-mutation
snapshot. The reused phase labels `legacy-before`, `blood`, `legacy-after` mean
positions within each three-reader round; the second entire round is **after**
rename, and its first legacy reader already confirms the new name without repair.

Exact JSON view stdout before rename (one line plus LF):

```json
{"ok":true,"code":"OK","data":{"vaults":[{"vaultId":"604e816f-5b4d-47f7-a9cf-f094f3ed62d6","name":"presentation-False-create-dumb","sequence":1}]}}
```

Exact Blood rename stdout (one line plus LF):

```json
{"ok":true,"code":"OK","data":{"vaultId":"604e816f-5b4d-47f7-a9cf-f094f3ed62d6","name":"audit-renamed-synthetic"}}
```

Exact JSON view stdout after rename (one line plus LF):

```json
{"ok":true,"code":"OK","data":{"vaults":[{"vaultId":"604e816f-5b4d-47f7-a9cf-f094f3ed62d6","name":"audit-renamed-synthetic","sequence":1}]}}
```

Both human rounds exactly match `Server vaults\nVaults:\n  Record 1:\n`, then
`    Vault ID: <UUID>\n    Name: <expected name>\n    Sequence: 1\n`.
The ID is canonical and unchanged; exactly one vault remains at sequence 1.

## Selected public audit projection only

The collector opens only the fresh owned `metadata.sqlite` using SQLite
`mode=ro` and `PRAGMA query_only=ON`. Its SELECT exactly matches baseline
`recentActivity` (literal 100 rather than a bound limit). No other columns,
audit details, credential tables or metadata dump. It does not issue DML,
repair, migration, checkpoint, recovery or maintenance commands.

After normal init the selected projection was empty. After legacy create,
exactly this expected record was present:

```json
{"sequence":1,"action":"vault.created","occurredAtMs":1798671531862,"origin":"server-local","actorId":null,"targetId":"604e816f-5b4d-47f7-a9cf-f094f3ed62d6"}
```

After Blood rename, exactly this newest-first projection was present:

```json
[{"sequence":2,"action":"vault.renamed","occurredAtMs":1798671532841,"origin":"server-local","actorId":null,"targetId":"604e816f-5b4d-47f7-a9cf-f094f3ed62d6"},{"sequence":1,"action":"vault.created","occurredAtMs":1798671531862,"origin":"server-local","actorId":null,"targetId":"604e816f-5b4d-47f7-a9cf-f094f3ed62d6"}]
```

Assertions require **all six previous fields unchanged**, exactly one new row,
next audit sequence, expected action/target/origin/null actor, no extra selected
rows, and identical projection after final views. Timestamps must be baseline
safe nonnegative integers; no elapsed-time or wall-clock ordering assertion.
These facts concern this selected projection, not hidden audit columns, excluded
actions, expiry/pruning behavior, long-term retention or complete history.

## Offline build, isolation and gates

Private 0700 OUT retained for t41: **`/tmp/ns-server-audit.i9G0Qb`**. Exact executed
scratch runners are `build.sh`, `gates.sh`, `run.sh`, `runtime.py`, `selfcheck.py`
and `verify.py`. Reproduction uses the same isolation pattern as the linked
forward-vault evidence, with this new opt-in only:

```sh
bash /tmp/ns-server-audit.i9G0Qb/build.sh > /tmp/ns-server-audit.i9G0Qb/build.log 2>&1
bash /tmp/ns-server-audit.i9G0Qb/gates.sh > /tmp/ns-server-audit.i9G0Qb/gates.log 2>&1
# selfcheck.py passed with pinned Python in networkless read-only-host bwrap
bash /tmp/ns-server-audit.i9G0Qb/run.sh
# verify.py passed with pinned Python in networkless read-only-host bwrap
```

`build.sh` freshly builds normal `nanosync_cli.main` with `BLOOD_OFFLINE=1`,
`BLOOD_DAEMON=0`, `BLOOD_CPU=generic`, a new private store and copied cached
packages, under networkless bwrap and `nix develop --offline path:.`. No source,
lock, target, ELF patch or fallback changes. Cached pinned tools: Blood 0.0.23
`#304e45c1` / store vintage `#ce5d0f30`, Clang 21.1.8, Bun 1.4.2, Python 3.14.7,
Nix 2.35.6. AST parse, ELF/ldd and 49-path Nix runtime closure verification pass.
Stripped Linux x86-64 dynamic PIE, GNU/Linux 3.10.0 note, x86-64-baseline ISA;
Nix glibc 2.44-25 interpreter, direct GLIBC requirements through 2.42. Linked
llhttp 9.4, OpenSSL 3, SQLite, curl, unistring and libc resolve; no missing library.
This is a Nix-host preview, not portable release or minimum-CPU/OS certification.

Fresh ELF SHA-256:
`b2606667c1ea4026749613ab2736e40f0a5f0b57d66394bd9e68a6e68a40010e`.
Fixture SHA-256:
`2b683bfb04338b3a9d8a2141b640510540f84dd6bd8828db8b5d88d7e1ef0a96`.
Only public artifact/source hashes; no whole-database or secret hashes.

Before runtime, a disposable AST-based self-check compared the actual SQL literal
to unchanged baseline source, checked read-only options, and exercised the actual
rename verifier with **one positive / 15 negative** mocked projections. Changed
prior fields, missing/extra/reordered rows, wrong new sequence/action/actor/target/
origin and invalid timestamp fail. No database was opened by this self-check.
Offline codehygiene exits 0; one new cramped-layout finding and existing matrix
nesting/layout findings were reviewed without a broad refactor. Not a clean
hygiene claim; no tool update.

`run.sh` uses `bwrap --unshare-all --new-session --clearenv`, private proc/dev/tmpfs,
only the verified read-only Nix runtime closure, read-only legacy packages/node_modules
and fixture, and the inert ELF input. No host HOME, host tmp, etc, writable checkout,
Nix socket or credentials exposed. CLI copied into a fresh prefix with spaces;
cwd outside checkout; fresh HOME/XDG, explicit child environments, native-only
PATH and absent legacy fallback. Password passed by private file, never argv/env.
Owned root/server/HOME are 0700. Protected-file metadata is checked by lstat:
DB/pepper/password/recovery are owned, single-link regular 0600. DB/pepper/recovery
device/inode/mode/owner/link-count metadata is unchanged across mutation and views;
password metadata is also unchanged across rename. No pepper/password/recovery contents
read by the collector; normal first-party app access only. Recovery never logged,
hashed or retained. Output is emitted only after exact safe expectations pass;
failed captured streams would be discarded, not inspected or saved.

One runtime invocation passed with empty outer stderr. `runtime.py` checked exit,
12 views, one creation/rename, scratch absence and unchanged private `/proc` PID
inventory after the fixture returned. `verify.py` independently checked retained
public output and payload-free network traces: exactly three namespace setup calls
(AF_UNIX datagram socket, AF_NETLINK route socket and its bind), **no application
socket/connect/listen/accept**, no AF_INET/AF_INET6. No listener or service started.
No read/write/send/recv payload tracing. Timeouts are failure guards, not timing tests.

## Teardown and limits

The fixture waited/reaped every subprocess, removed its private state/password/
recovery/prefix/HOME/XDG TemporaryDirectory, and the wrapper confirmed absence
before namespace exit. Runtime tmpfs is gone. Build store/package-cache/HOME/XDG
were then removed; only inactive ELF, source runners, safe public output and
build/ABI/closure/hygiene/socket-metadata verification evidence remain in OUT for
t41. Rebuilding requires recreating the private compiler/cache/HOME/XDG directories;
retained `run.sh` can use the inactive ELF as is. Remove only this exact OUT after
independent review.

Final gates: unchanged `fe20891` packages/lock/package.json; unchanged production
Blood/schema/flakes/locks; empty index, unchanged base, scoped three-file diff;
`git diff --check` pass. No staging, commit, push, agents or goals.

Not rerun: full/default auth-stderr, migration-only, CLI matrices or other opt-ins,
workspace/native suites, installer/VM, mobile or public network. One rename is not
an installed upgrade, schema downgrade, rollback rehearsal, repair/recovery test,
object/credential/registration preservation or complete audit-retention guarantee.
Existing unresolved failures and all broader Server/Release gates remain open.
