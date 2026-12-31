# Private read-preverification cursor from c894b0a — t41 independently verifies

Started clean at `c894b0a4f538fa946c1f8ceaaef6b33a7f0e5ccf`, matching locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. **t41 independently rebuilt and reran the ASan native inspection fixture and preview large-read regression.** No agents, goals, staging, commit/push, new tools/dependencies, pins/defaults, host settings, mobile or public-network work.

Read Blood/Ponytail/codehygiene guidance, `disk.c` inspector/openers, both inspector callers (`maintenance.blood:inspect_catalog`, `objects.blood:download_existing`), storage FFI declarations, [file-write cursor evidence](server-transport-egress-evidence.md) and [large-read evidence](server-large-read-evidence.md). Only `server-storage/disk.c`, `interop/server-read-test.c`, this evidence and a checklist annotation change. No Blood/transport/FFI/exports/allowlist/caller edits.

## Narrow factoring and preserved contract

Private caller-owned `file_inspect` holds the same borrowed fd/output, initial stat, expected/observed lengths, EVP context, terminal result/done flag and one fixed **65,536-byte inline buffer**. `file_inspect_init` performs the original initial fstat/exact-length check and existing OpenSSL SHA-256 initialization. `file_inspect_step` issues at most **one bounded read** per nonterminal call; EINTR returns without advancing, positive short reads advance only by their observed bytes, and the first 80 bytes are collected across arbitrary short reads. A final one-byte EOF probe is retained when expected bytes have been consumed. Nothing reopens, duplicates, seeks or transfers the fd.

EOF/excess bytes follow the original digest finalization and descriptor rechecks: private owned regular file, effective UID, 0600, one link; stable dev/inode/size/mtime/ctime including nanoseconds. Stat/private-check failure remains -EIO, metadata instability -EBADMSG; read errors preserve negative errno. EVP init/update/final/length failures remain -EIO. The final output is still **80 stored prefix bytes + 32 full SHA-256 bytes**. This is existing integrity API use only, not cryptographic analysis.

Importantly, an initial stat-length mismatch still returns actual nonnegative size without touching output; an injected early EOF still finalizes the bytes actually read and returns their count, not a new error classification. Maintenance compares that count with catalog length; `read_open` still converts a nonnegative mismatch to -EBADMSG. No behavior was widened by changing these semantics. The private cursor's done/result latch prevents further I/O after terminal success/error.

`file_inspect_close` releases/nulls EVP state, is idempotent, and also supports **close then discard** of an unfinished private cursor (stepping an abandoned cursor is not supported). It never closes the borrowed fd. The inline buffer has automatic cursor lifetime, no heap allocation/destructor or new cleansing guarantee. `inspect_file` remains a synchronous adapter: init, loop until done, close EVP state, return the existing result. `nanosync_server_inspect` still closes its opened fd on every path. `nanosync_server_read_open` still closes failures and returns ownership of the exact verified fd on success; Blood closes it on digest/range/error or transfers it to the existing Reply owner.

No success header or range selection occurs before full verification/catalog checksum comparison. Current queue/yield/deadline/status/cap policies are unchanged. No scheduling behavior changed. The buffer and output remain valid only for their owning inspection lifetime; neither pointer may be retained independently.

## Executed deterministic checks

- Existing C fixture retained: sparse zero objects at 8 MiB+1, 9,437,292 and 64 MiB, pinned known SHA-256 values, positioned full/range/final-byte transfers with shared fd position at EOF, refusal/error/deadline/cancellation/partial-write tests and descriptor cleanup.
- Added benign private synthetic **70,003 nonzero bytes**. Ordinary synchronous inspect output equals explicit cursor output; first 80 bytes equal known source bytes, full digest equals existing one-shot OpenSSL API over that source. Forced <=37-byte reads split the prefix and span many steps; each live step issues exactly one read, terminal steps none. EINTR does not move count/fd offset. Observed fd position equals consumed bytes throughout.
- Deterministically injected EOF before any bytes and after 65,536 bytes, EIO and EAGAIN, plus initial expected-length mismatch. The partial-EOF digest/prefix equal the known consumed source prefix; no live file mutation, race, abuse, attack or wall-clock success assertion. Terminal retries remain inert. EVP pointer is null after success/error; explicit abandon after progress and double cleanup release EVP without closing the borrowed fd. Scanner/read-open injected failures restore baseline descriptor count; read-open early EOF remains -EBADMSG. Scratch removal is asserted by rmdir.
- Pinned offline C11 `-Wall -Wextra -Werror` compilation and ASan execution pass without diagnostics. Before/after disk object global symbol type/name lists are identical.
- **23/23 native Blood tests**, zero failed/skipped/refused; scoped preview/CLI check, storage/objects/maintenance lint (0 findings), fresh preview and CLI builds pass.
- Unchanged normal isolated large-read fixture passes in **preview and ordinary CLI modes**: exact full/range bytes for 99, 8,388,608, 8,388,609, 9,437,292 and 67,108,864 bytes; 67,108,865 remains 503/exact UNAVAILABLE. Existing 416, missing/corrupt, checksum/content-length/range/capability/health assertions pass. Opaque large objects establish framing/checksum only, **not AEAD/decryption**. CLI human/JSON exact streams, completed capabilities barriers, SIGTERM exit 0, listener/lease release, child reaping and owned scratch removal pass.
- Offline codehygiene ran twice. Added phase spacing and replaced a nested test ternary. No diagnostics in the new production cursor functions; untouched disk diagnostics stay out of scope. Fixture warnings on fixed 80-byte prefix/duplicate explicit lifecycle assertions are retained rather than adding abstraction that hides distinct cases. Early-preview codehygiene 0.5.0 advertises 0.8.0; no install/update.

## Commands, ABI and teardown

Repository root. Actual owned OUT `/tmp/ns-preverify.hBiaVK`; all fixed-label logs were inspected before removal. Cached pinned offline tools only, no CPU/target override. The shell command blocks below reproduce the successful final checks; the C fixture was recompiled/reexecuted after extending partial-EOF and wrapper-cleanup assertions, with production source unchanged since the successful Blood/runtime checks.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-preverify.XXXXXX)
chmod 700 "$OUT"
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
git show HEAD:blood-client/server-storage/disk.c > "$OUT/disk-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  command -v blood clang python3; python3 -c "import numpy"
  blood --version; clang --version
  for version in before after; do
    source="$1/disk-before.c"
    if [ "$version" = after ]; then source=server-storage/disk.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/disk-$version.o"
    nm -g --defined-only "$1/disk-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
  diff -u "$1/symbols-before" "$1/symbols-after"
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-read-test.c -lcrypto -lllhttp -o "$1/read-test"
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsanitize=address -fno-omit-frame-pointer interop/server-read-test.c -lcrypto -lllhttp -o "$1/read-asan"
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/storage.blood server-storage/objects.blood server-storage/maintenance.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT")
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s "$@"
}
sandbox "$OUT/read-test"
sandbox "$OUT/read-asan"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/disk.c" "$PWD/interop/server-read-test.c" --json)
uname -sm
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
ldd "$OUT/server-preview"
sha256sum "$OUT/server-preview" "$OUT/nanosync"
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-preverify-current
```

Linux x86_64, Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Clang **21.1.8**, Python **3.14.7**, pinned Bun **1.4.2**. Preview and CLI remain stripped dynamic ELF64 PIE with GNU/Linux 3.10.0 ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview links glibc **2.44-25**, OpenSSL **3.5.8**, llhttp **9.4.3**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2**. No ABI/export/allowlist change or portable/support-floor claim. SHA-256: preview `af31f6e77e193ea66d2021cd63552c180dddbb360f325f837636f8517c40615b`; CLI `72f43a47af2ce29280e500280dd65d3e9587a54a931532331cb851b7a44fcf64`.

All runtime tests used private network/PID/tmp namespaces, namespace loopback, cleared environment, hidden home, host/checkout read-only and only owned OUT writable. Timeout is an outer safety guard, never a correctness deadline. Fixture output contains fixed status/byte-count labels, not disposable credentials/object IDs/raw child streams. All owned runtime children stopped/reaped and listener/lease/scratch assertions passed. OUT/build store/binaries/logs/disposable HOME and the temporary pointer were removed; changes remain unstaged/uncommitted.

## Next safe boundary — not implemented

A private per-read step is only an enabling seam. The wrapper still completes **all verification synchronously before response construction**, so ordinary disk latency still blocks the owner, even for tiny ranges. Regular-file read/final stat can block; this is not asynchronous I/O, cancellation/deadline-bounded storage or a concurrency result. Before a later async handoff, independently review owning fd/EVP/buffer/output lifetime, abort cleanup, authority/catalog freshness, admission/resource bounds and owner/maintenance scheduling. Do not yield this borrowed stack cursor or emit headers from partial verification. Preserve the existing private immutable/cooperative-writer assumption; no hostile concurrent same-UID mutation guarantee.

No memory benchmark, load/general concurrency, 64 GiB support, cap increase, new scheduling/queue/deadline/status policy, browser/proxy/TLS/service/release/installed parity or mobile claim. Existing caps stay 8 MiB advertised/upload and 64 MiB read ceiling. No parity checkbox closes. Parser/ingress/broad browser suites were not rerun; this slice changes no parser/transport code.
