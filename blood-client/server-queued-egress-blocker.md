# Queued file egress: historical authority-ordering stop

**Scope clarification after `c98e684`:** the follow-up explicitly preserves independent local metadata transactions and the existing future-request revocation contract. It prohibits only new in-process handler/maintenance interleaving during a queued file response. The stronger global exclusion evaluated below is **not** a requirement for that follow-up. See [the implementation and its bounded evidence](server-queued-egress-evidence.md); this historical stop is not an outstanding blocker for the narrower slice.

## Baseline and result

Inspected clean `6a93717f9c514236d0ae1450bcafcb1ffd070576`.
`git merge --ff-only origin/blood-rewrite` reported already up to date; both
HEAD and that locally recorded ref resolve to this commit. No fetch or remote
freshness claim. **No implementation attempted after the authority blocker was
confirmed.** This file is design evidence only, not queued-egress verification.
t41 independently checked the owner dispatch, transaction sites and documented revocation contract.

The requested guard is no authorization/SQLite/vault mutation interleaving while
one verified file reply is active. A server-local active flag, deferred ingress
completions and gated timer maintenance cannot enforce that guard: supported
local owner commands deliberately bypass the serving process's ownership lease
and independently commit authority changes to the same SQLite database.

## Concrete caller and authority evidence

- `cli/server.blood:3`: `owner_call` calls `owner_request` directly. Device
  approve/deny/revoke and vault rename/delete use this path. Preview
  `--disposable-owner` also reaches it via `offline` in `setup.blood`.
- `server-storage/setup.blood:62`: `owner_request` takes the exclusive
  `with_daemon_owner` path only for setup, createVault and offline reports.
  All other operations open metadata and call `owner_operation` directly.
- `server-storage/owner.blood`: `decide`, `revoke`, `renameVault` and
  `deleteVault` dispatch actual mutations, not read-only reports.
- `server-storage/enrollment.blood:138`: `revoke_device` uses its own
  `BEGIN IMMEDIATE`/`COMMIT`, revokes the credential and deletes password
  sessions. `server-storage/vaults.blood:80,94`: rename and deletion each use
  their own transaction; deletion publishes a tombstone for later cleanup.
- `server-storage/open.blood:26`: opening metadata validates private files and
  schema and enables WAL/FULL/busy_timeout, but does not acquire a runtime or
  response-lifetime authority gate. SQLite transaction serialization is not a
  whole-response exclusion mechanism.
- This is intentional existing behavior: `blood-client/README.md:48` and
  `blood-client/server-preview/README.md:30` explicitly permit metadata-only
  owner operations alongside serving. `docs/clients-and-operations.md:178`
  also documents live device decisions/revocation and vault rename/deletion.

The current serial file-write path already permits independent metadata owner
transactions; this inspection does **not** claim a newly introduced regression,
attack or immediate-revocation guarantee. It establishes that the requested
stronger exclusion is absent. Merely retaining a verified file descriptor
protects file identity/lifetime, not authorization freshness or mutation order.

The documented revocation guarantee is rejection of **future requests**
([requirements](../docs/requirements.md), [security](../docs/security.md)),
not cancellation of an already authorized response. A narrower follow-up could
preserve that existing cross-process contract and prohibit only *new*
interleaving of in-process handlers and maintenance. That is distinct from the
stronger exclusion evaluated here. It would still need explicit fd/header
ownership and ordering tests; no queue or authority-policy change is implied.

## Verified lifetime path and bounded local seam

Preview and CLI both call `serve` -> `with_daemon_owner` -> `serve_owned`.
That owner retains database/disk/listener/ingress lifetimes. `server.blood`
authorizes object GET before `objects.blood:106` reads the catalog.
`download_existing` alone handles existing objects above 8 MiB through 64 MiB:
`read_open` in `disk.c` returns the same private descriptor after bounded full
inspection; Blood compares the catalog digest before constructing success.
The catalog statement is finished when `download` returns; no transaction or
writer reservation spans response output.

`Reply` is linear and owns that fd. `write_reply` owns a local header string,
borrows header/file to `nanosync_server_file_reply`, and defers `Reply.close`.
The native fixed cursor borrows socket/file/header, performs at most one send
or bounded pread per step, and has one absolute deadline. Blood closes the
connection separately. Ingress owns only its two pending slots until handoff.
Stop/fatal poll paths clear pending ownership; outer defers close the ingress,
listener, disk, database and runtime lease. No queue/transfer API exists today.

A bounded private header plus one cursor and atomic success-only ownership
transfer would address the *local* lifetime seam. Retaining other completions
in existing slots, allowing only exact complete ordinary `GET /v1/health` to
reach the existing Blood route, and suppressing scan/cleanup could exclude
in-process handlers and disk writers. None of those changes would exclude the
independent authority writers above. No duplicate native health route, borrowed
header retention, descriptor reopen, integrity weakening or partial-response
JSON fallback was introduced.

## Exact blocker / scope boundary

There is no shared response-lifetime authority gate used by both serving and
all supported local metadata writers. Enforcing the requested exclusion would
require changing their coordination and specifying how live administrative
operations wait/refuse during a response, including cancellation and lock
ordering. That is an authority/API behavior change beyond a small internal
file-transfer ownership slice, not something to silently add or weaken here.
Holding a SQLite writer transaction across network output is not assumed safe:
it changes contention/publication behavior and needs separate design/review.

Stopped rather than implementing a queue with an unenforced guard. No source,
ABI, request/reply cardinality, caps, defaults, pins, dependencies, host or
mobile changes. No agents, goals, staging, commit/push, public network access,
runtime processes, disposable data or test artifacts were created.

## Checks actually performed

Read current egress/ingress and large-read evidence, transport cursor/scheduler,
request/reply ownership, object download, database opening, owner dispatch and
mutation implementations, preview/CLI entrypoints and runtime ownership code.
Repository commands: `git status --short`, `git log -5 --oneline`,
`git show --stat HEAD`, `git merge --ff-only origin/blood-rewrite`,
`git rev-parse HEAD origin/blood-rewrite`, and focused `rg`/file reads.

No C/ASan/native tests, preview/CLI builds, loopback barriers or range/size
regressions were run: there is no implementation to validate. Previous evidence
is not counted as a fresh pass. No teardown was needed because no runtime or
fixture was launched. Only documentation whitespace/scope checks apply to this
stopped slice.

## Second ordinary download: source-only stop at `c9c0461`

Two bounded file writers alone cannot safely admit a second authenticated chunk
GET. `transport.c` can check the exact method/path/headers, but the stored
size is only known after the authorized catalog query in `objects.blood`.
The same route can select the buffered path or the larger existing-file path.
`ingress_take` transfers the request to Blood permanently, so it cannot defer
one of these cases back to ingress. Even an ordinary chunk can block the owner
inside the synchronous `read_open` verification before it starts egress.

A safe next design needs an explicit deferred-request handoff after catalog
classification and a verification strategy that can yield to the pending write.
Preserve re-authorization on deferred work, original exceptional responses,
verification before success headers, and independent file ownership/deadlines.
No extra writer, early success, rejection rule, test run or concurrency claim
was added.
