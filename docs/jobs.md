# Vault jobs

Put `nanosync-jobs.yaml` at the vault root:

```yaml
jobs:
  dev:
    - name: build
      command: [bun, run, build]
      timeoutMs: 60000
      file:
        pattern: '^src/.*\.ts$'
        events: [create, update, delete]

    - name: manual-check
      command: [bun, test]

  reports:
    - name: daily-report
      command: [python3, scripts/report.py]
      cron: '0 9 * * *'
```

`jobs` maps group names to job arrays. Job names must be unique within a group;
the same name may appear in different groups. Group and job names are 1–128 ASCII
letters, digits, dots, underscores or hyphens, starting with a letter or digit.
The previous flat `jobs: [...]` format is no longer accepted: move that list under
a named group and approve the configuration again.

Every job can be triggered manually. `file` and `cron` are optional and may coexist.
Optional `timeoutMs` limits each run's execution time in milliseconds (integer
1–2147483647). On expiry, its process group is killed with SIGKILL and the timeout
is logged; other jobs and the runner continue. Omit it for no timeout. Timeout
changes require local approval again, like any configuration change.
Commands are argument arrays, not shell strings; use an explicit shell if needed.
They run as the runner's user in the vault root, with inherited environment and
terminal output (on stderr with `--json`). `NANOSYNC_JOB`, `NANOSYNC_EVENT` (`create`, `update`, `delete`,
`cron`, `manual`), and `NANOSYNC_PATH` (vault-relative path, empty for non-file
triggers) are available to subprocesses.

Cron uses **the runner's local system timezone**, never a forced UTC timezone.
Croner supplies cron parsing and daylight-saving behavior. Moving runner ownership
to another timezone changes when jobs run. Missed cron occurrences are not replayed.

## Commands

From a connected vault (or with `--path /path/to/vault`):

```sh
nanosync job approve                   # explicitly approve this entire YAML
nanosync job run --group dev           # claim only the dev group
nanosync job run --group reports       # another client may run reports independently
nanosync job trigger build --group dev # from any client, not only the runner
```

A client enrolled with the server need not bind or download the vault to trigger:

```sh
nanosync job trigger build --group dev --server my-server --vault <vault-uuid>
```

`run` and `trigger` require a group (`--group` in scripts; otherwise prompted).
A runner claims exactly one group, scheduling and executing only its jobs. It never
claims other groups as a side effect. Each manual trigger targets one group and job.
`approve --yes --non-interactive` is available for deliberate scripted approval.
Approvals are private, local, and per binding: they are not synced. Any YAML change
(including comments) stops the runner and its current process groups; review,
approve again, and restart it. Invalid configurations cannot be approved.

**Security:** approval grants subprocess execution as your user. Any authenticated
client can request approved jobs. Approving a command that executes a synced script
also trusts edits to that script; YAML approval is not a sandbox or a script hash.
Do not approve commands in vaults whose writers you do not trust.

Run `nanosync client daemon` separately with the sync point enabled to receive other clients'
file changes. File triggers observe regular files in the runner's local vault;
symlinks are not followed. Paths use `/` and JavaScript regular expressions. Existing
files at startup do not fire create events. File changes produced by jobs can trigger
other jobs, so avoid feedback loops in your patterns.

## Ownership and delivery

There is one runner lease per **vault and group**. Different groups may run on
different clients concurrently. Starting another runner for the same group replaces
only that group's lease; other groups remain registered. The old runner stops when
its next server request detects takeover. Runners
heartbeat and poll approximately every second; the server expires a lease after
30 seconds without a heartbeat. A failed request stops the runner rather than
silently reclaiming ownership. SIGINT/SIGTERM stops schedules, kills active job
process groups, and releases the lease. Processes that deliberately detach from
their process group cannot be controlled this way.

Each trigger starts a subprocess; runs can overlap, including runs of the same
job. Nonzero exits are logged, with no automatic retry. Commands should tolerate
concurrency when their triggers can arrive close together.

Current limits and delivery semantics:

- Up to 100 groups and 100 jobs per group; configuration is at most 64 KiB.
- File events compare metadata snapshots approximately once per second. Rapid
  intermediate changes, including create-then-delete between scans, may be missed.
- Manual requests queue at the server (maximum 100 per vault/group), including while no
  runner is present. Only names advertised by that group's runner are dequeued; unknown
  names remain queued. A full queue returns an error.
- Server leases and manual queues are in memory and disappear on server restart.
  Use a single server process, not multiple independent replicas.
- Manual delivery is at-most-once: a lost poll response or runner crash can lose
  dequeued requests. This is not a durable task queue or an exactly-once executor.
- Lease takeover is cooperative, not instantaneous fencing of arbitrary operating
  system processes; brief overlap during takeover is possible.
