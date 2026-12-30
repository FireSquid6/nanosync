# Measuring sync performance

Run `bun run bench:sync` on Linux after `bun install --frozen-lockfile`. The benchmark creates disposable clients and a real loopback server under `TMPDIR`. It needs Linux process ownership locks. No existing vault is opened. Use an owner-only scratch volume with space for every copy, the server, and temporary stages.

```sh
bun run bench:sync --files 10000             # small files, no-op, one edit
bun run bench:sync --files 1 --mib 1024     # additional 1 GiB of random data
bun run bench:sync --files 10 --edits 100   # reader offline for 100 revisions
bun run bench:sync --files 100 --readers 4  # concurrent downloads and catch-up
```

Each JSON line reports a scenario, elapsed time and process CPU milliseconds (server and clients combined), and per-client counts. The benchmark checks revision convergence, not timing thresholds. The mobile test host runs the shared engine and simulates native file and network calls. It does not reproduce WebView scheduling, physical storage durability costs, mobile radio use or battery drain. `nativeCopies` counts requests to copy verified cached chunks into private stages instead of sending a second Base64 payload.

## Local comparison

Three alternating runs of the 100-file default workload on the same arm64 Linux VM, Bun 1.4.5, tmpfs, versus `fe20891`. Times are medians in milliseconds. These small, warm, loopback runs are useful for spotting repeated work, not predicting performance on a phone or over the internet.

| Scenario | Wall before → after | CPU before → after | HTTP requests before → after |
| --- | ---: | ---: | ---: |
| Import | 290 → 170 | 321 → 187 | 129 → 115 |
| Unchanged full pass | 16 → 7 | 23 → 9 | 12 → 6 |
| Initial download | 142 → 112 | 160 → 117 | 110 → 108 |
| One edit | 39 → 25 | 56 → 32 | 20 → 13 |
| Reader catch-up | 30 → 17 | 40 → 21 | 17 → 11 |

An unchanged pass now fetches one manifest rather than four, lists the root once rather than twice, and writes no journal checkpoints. It still hashes all 100 files: mobile provider metadata alone cannot reliably prove content is unchanged. Full server publication still checks **every** referenced object, including old ones. A missing or damaged object must not become authoritative just because a parent once referenced it.

## Energy checks

Compare the same devices, vault, network and screen state before and after each change. Measure 30 minutes idle separately from a fixed transfer and one local edit. Record wakeups, CPU time, bytes read/written, network traffic, peak memory and time to convergence. On Linux use process I/O counters and `perf stat`; on Android use a physical device with Perfetto or Battery Historian; on iOS use Instruments on a physical device. Report energy separately from speed. Include a lost watcher event, offline recovery and local-only edits when checking idle behavior.
