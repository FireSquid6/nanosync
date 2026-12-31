# Private staged exact-duplicate adapter — clean `386b024`

Native prerequisite only; **no active HTTP or native-to-Blood connection**. The coordinator passed one focused replay on the final source after adding explicit EINTR retry to match the existing buffered reader. Native/ASan+UBSan, fixed cap/layout, empty diagnostics and cleanup passed. Changes are limited to private `disk.c` publication, the existing stream fixture, a focused runner and this evidence. Buffered `Disk.put`, its native ABI/path, Blood final transaction, transport, pins, dependencies and capabilities are unchanged. No commits, push, agents, goals, deploy or mobile work.

## Contract / checklist

- [x] Read `stream_validation_publish`, staged ownership/disposal, `file_inspect`, private file/path guards, `Disk.put`, shared `upload_transaction`/`finalize_staged_upload`, existing stream tests and prior native/Blood evidence.
- [x] Only a real no-replace `linkat` failure with `errno == EEXIST` invokes comparison, **before releasing the verified stage fd/name**. The existing destination is opened relative to the bound parent with `O_NOFOLLOW|O_NONBLOCK|O_CLOEXEC`; no replacement, relink, path retry or stage reopen.
- [x] Existing fd must be a private regular single-link file owned by the effective UID with mode 0600. Before/after checks preserve destination descriptor/name identity, length and mtime/ctime; the original verified stage identity, private mode/link count, exact expected length, timestamps and staged-name identity are rechecked too. Stat/open/ownership failures remain operational errors, not conflicts or duplicates.
- [x] Two fixed **65,536-byte stack buffers** compare exact bytes using `pread` from the still-owned verified fd and existing fd. Equal-length inputs are consumed completely, even after a byte difference; both get an EOF probe. Positive short reads progress at explicit offsets; zero before the expected end is EIO. EINTR retries the same positioned read through the stop check; EAGAIN and other errors remain terminal errno. No whole-body allocation, additional hash, seeking or fd transfer in the adapter. Different lengths are conflict after guards/rechecks, without body reads.
- [x] Private return values: **0 `STREAM_STORED`, 1 `STREAM_IDENTICAL`, 2 `STREAM_CONFLICT`; negative errno means operational failure**, including cancellation or cleanup failure. Future Blood maps stored→`true`, identical→`false`, conflict→409 `CONFLICT`, negative→`Error.Storage` inside the existing final transaction callback. Do not treat every nonzero return as errno. No FFI/export is added. Consume the publication result once: later publish is EBADF after any nonnegative outcome; abort remains harmless and retains only operational errno.
- [x] Stop checks before link remain intact. Comparison checks stop between reads and before accepting a result. Once successfully linked, normal unlink/fsync/close still completes despite stop. Comparison closes its owned destination fd exactly once; terminal publication disposes the stage/parent exactly once, then ingress's existing disposal callback is harmless. Cleanup errors override nonnegative outcomes; primary operational errors remain sticky. Destination bytes/inode are never changed by publication.

Compatible exclusive storage ownership and a fixed-address/noncopyable stage owner remain mandatory through disposal. This does not support concurrent namespace mutation or writers. Prefix/count/digest remain evidence, not authorization. The fresh Blood auth/current-vault/replay/frame/checksum gate must still run before bind/publication; replay must dispose without publishing. SQLite rollback still cannot undo an already linked object.

## Focused verification

```sh
bash -n blood-client/interop/server-existing-duplicate-replay.sh
bash blood-client/interop/server-existing-duplicate-replay.sh
git diff --check
```

Pinned offline Nix shell, Clang **21.1.8**, C11 warnings-as-errors. Only `server-read-test.c --stream-only` executes, once native and once **ASan+UBSan**, with empty stderr and leak detection. No broad suite or Blood rebuild. There were **two build attempts**: the first stopped before runtime because the new fixture stat wrapper hid the libc declaration; adding `<sys/stat.h>` before the wrapper fixed it. `attempt-1-build.log` retains that failure. The second is the sole complete runtime replay.

Each variant runs 30 deterministic stream cases/endpoints, using the existing 70,003-byte opaque synthetic frame and 97-byte endpoints. New cases cover exact duplicate, equal-length last-byte difference, short positioned reads, existing/staged read EIO, premature EOF, one injected EINTR retried at the original offset, stop during comparison, final stat failure, private-mode failure, staged-byte mutation and existing-length change. Existing 3-byte different-length collision, pre-link stop, post-link stop, EOF/abort/deadline/append-error paths remain covered. Fixture-local changes are solely to owned synthetic files; no external target or adversarial workflow. Assertions retain original destination inode/content (except deliberate fixture changes), verify pread leaves offsets unchanged, enforce 64 KiB reads, terminal/idempotent disposal, empty staging, descriptor balance/reused-fd safety, no body heap or reply bytes.

```text
DISK_EXPORTED_SYMBOLS_UNCHANGED_PASS
PRIVATE_NET_PID_TMP_PASS
LAYOUT_EXACT_HEAP_CAP_UNCHANGED_PASS 70392 328 20824 304 16 8 312 16889256
stream-native_PASS_STDERR_EMPTY
stream-asan_PASS_STDERR_EMPTY
FIXTURE_TMP_CLEAN_PASS
OWNED_BUILD_SCRATCH_REMOVED_PASS
```

Runner compares protected files and buffered writer code byte-for-byte against `386b024`, compares disk exports and receive layouts, records toolchain/linkage/source hashes, and uses private net/PID namespaces, loopback only, tmpfs `/tmp`, read-only checkout and owned mode-0700 scratch. Build/runtime scratch was removed and absence checked. Outer timeouts are hang guards; fixtures use explicit synchronization/fake clocks, no sleeps. Scoped codehygiene diagnostics were reviewed: retained the clear paired fixed buffers and independent error/ownership assertions instead of adding abstractions for preview naming/duplication/layout flags.

Artifacts (ignored): `.cache/server-existing-duplicate-386b024/`, including build/ABI/hygiene, static/runtime logs, stdout/empty stderr, symbols and layouts. Final source hashes are in `build-abi-hygiene.log`.

Not checked: live native/Blood/HTTP integration, AEAD validity, crash-durability/cleanup-fault injection, concurrency/load, broader suites or deployment. No streaming/parity checklist gate closes. The adapter adds 128 KiB bounded compare stack scratch, not a new receive heap cap; no RSS/stack-budget claim. t41 must preserve owner/transaction/reply disposal when connecting this seam.
