# Registry ownership feasibility

Latest: [retained coordinator lease at clean `44ca20e`](#retained-coordinator-lease-at-clean-44ca20e-source-stop), stopped before implementation on off-owner preparation requirements. The historical lease-release audit below remains separate.

## Registry / replica lease split: stopped on writer authority

## Boundary

Audit started with empty `git status --short` at
`004891a9943410ff32be37cd29fef3aad4a3cfd1` on `parity-cli`.
Locally recorded `origin/blood-rewrite` equals that revision;
`git merge --ff-only origin/blood-rewrite` reported `Already up to date.`
No fetch or remote-freshness claim. `git diff --quiet fe20891 HEAD -- packages bun.lock package.json`
returned 0. This is a source-audit stop, not an implementation or runtime verification result.

## First concrete blocker: legacy move repair

`packages/cli/src/connections.ts:136-160` exports `repairConnection` and
implements move repair through `withConnectionRegistry` only. In particular:

- `withConnectionRegistry` at lines 199-203 takes the legacy-compatible
  `registry-lock/.sync-owner` gate.
- `repairLocked` validates the destination and its marker, loads the original
  record, and requires the old saved root to be absent for a move.
- It then replaces `connections/<original connectionId>.json` with the new root,
  retaining the same connection ID and journal identity.
- Neither the wrapper nor the move branch acquires the corresponding
  `replicas/<connectionId>/.sync-owner` lease. `replaceFile` checks the file's
  private inode identity; it does not check replica ownership.

Consequently, if an active root is renamed with its original marker, releasing
only the registry gate lets this writer change the captured binding's saved
root while the full pass still holds the replica lease. A root rename is not a
new implementation assumption: the existing move tests explicitly perform it.
Destination/marker validation and the old-root-absent condition do not reject
that case merely because the replica is owned. The lease split therefore lacks
the requested invariant that every conflicting supported writer is blocked by
the replica lease or cannot invalidate the captured binding.

This is an exported, tested legacy writer, not a claimed production CLI/RPC
route. Repository-wide `rg -n '\brepairConnection\b'` found its definition and
callers only in `packages/cli/tests/connections.test.ts`. Tests at lines 64-79
and 95-106 establish move repair with the original connection ID after renaming
the root. `packages/cli/README.md:51` also describes registry serialization of
repair. No assumption that absence of a current CLI caller removes that
writer's authority was used to justify a production change.

By contrast, legacy disconnect at `connections.ts:219-257` explicitly acquires
all affected replica leases before changing markers, bindings, or journal/cache
state. Its protection cannot be inferred for move repair.

## Blood lifetime context read before stopping

Read the complete current `daemon/bound_run.blood`, `worker.blood`,
`registration.blood`, `bound_worktree.blood`, `vault_key.blood`, and
`ownership.blood`:

- `run_bound_io` nests registry then replica ownership around validation, owned
  remote credentials, the callback-borrowed key, stage directory, database/cache,
  and the complete synchronous pass. Both leases currently cover local-mutation
  drain. Root/marker checks reject copied or unsafe bindings before entry.
- Key bytes are decoded locally and zeroed on callback exit. Stage and database
  handles close within that callback. Remote credentials are owned strings.
- The worker transfers no key/database/directory handle across threads and
  returns completion only after `run_bound_io` returns.
- Existing linear `OwnerLease`, `acquire_owner`, and `close_owner` primitives
  exist; successful `close_owner` propagates ownership release errors. Their
  presence is not proof that the requested lifetime transfer is safe under Blood
  0.0.23, and no such proof or compiler experiment was attempted after this
  authority blocker.

## Scope and verification limits

Stopped at this first concrete blocker as requested. Did not finish auditing
all remaining Blood/baseline writers, CLI paths, or marker/key/remote lifetimes;
this is not a complete authority certification. No legacy tightening,
production seam change, new RPC admission, fixture expectation change, policy,
persistence, pin, host, mobile, or release change. Existing historical scheduler
and cancellation/replay/disjoint-removal evidence remains unchanged.

No fresh Blood build/check, ABI check, owned kernel-loopback/PID/tmp runtime
fixture, or sync/cancel/replay/drain test was run: those implementation gates
were not reached. No daemon/server/proxy/listener/lease/build store was created,
so there is no runtime teardown to claim. The temporary source-search output
was removed. No agents, goals, staging, commit, or push. t41 verification is
limited to source review: t41 independently checked the move-repair branch, the registry-only lease and unchanged baseline/package scope. No runtime test or supported legacy entry point was verified.

Read-only evidence commands (from repository root):

```sh
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
git diff --quiet fe20891 HEAD -- packages bun.lock package.json
rg -n '\brepairConnection\b' --glob '!bun.lock' .
rg -n 'repair|move' packages/cli/README.md
```

Final docs-only scope and whitespace validation:

```sh
git diff --check
git status --short
```

## Retained coordinator lease at clean 44ca20e: source stop

Retaining the same exclusive registry lease throughout the worker's run would
still exclude the legacy registry-only move writer. Directly moving acquisition
to the coordinator was rejected: `ownership.blood::recover_owner` can enumerate
and verify the entire staging directory before deciding whether an existing
two-link owner record is live. Hoisting acquisition moves unbounded filesystem
work onto the control owner; skipping that recovery would weaken safety.

A worker-side handoff also cannot reuse `Started(Action)`: it is sent before
`run_bound_io` takes the registry lease or reads the active binding and remote
registration. Even deletion of an unrelated server file changes the servers
directory ctime that `registration.blood` checks across the read. Disjoint
selection itself uses the existing uncapped registration/binding inventories;
a direct UUID unlink would skip ambiguity and attachment checks.

A safe design needs worker-side acquisition and selection, an explicit
lease/token/binding/read-complete handoff, and retention through drain, failed
sends and shutdown. Other controls and uncertain or same-scope work still defer.
Inline runs keep their own lease. Blood 0.0.23's offline `blood guide concurrency`
confirms linear channel payloads and `close_drain`; no compiler impossibility
or runtime result was inferred. Existing production code, fixtures and pins were
checked unchanged (`git diff --exit-code -- blood-client/daemon blood-client/interop
packages flake.nix flake.lock blood-client/flake.nix blood-client/flake.lock
blood-client/package.lock bun.lock package.json`). `git diff --check` passed.
No build, fixture process or new concurrency claim.
