# Bounded SERVER storage interoperability attempt at eda5b77

## Delegated attempt: setup/isolation failure; no fixture result

Started clean at `eda5b77dd6540b16a5551cb059f587eb5c180916`, equal to the locally recorded `origin/blood-rewrite`. `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. The independent coordinator result is below.

The actual safe wrapper's synthetic subprocess failure branch passed **before use**. One fresh pinned offline preview build and the ABI checks passed. The single namespace-wrapper invocation exited **1 before its kernel-preflight confirmation**. No retry, fixture rewrite, expectation change or alternate isolation method followed. No raw stdout/stderr, runtime paths, credentials or database contents were emitted or retained.

| Independent observation | Result |
| --- | --- |
| Synthetic failure through actual subprocess/report branch | Passed: child exit 7, validated synthetic fixture coordinate/classification; private sentinel and absolute path absent from report |
| Fresh offline preview build | Exit 0 |
| Pinned ABI checks | Passed |
| Namespace wrapper | Exit 1; private namespace command returned |
| Actual socket/kernel network/PID/tmp validation | **Not confirmed**; no preflight-success label |
| Unchanged fixture invocation / child exit | **Unconfirmed / not observed** |
| Fixed exact fixture success label | **Not observed**, not claimed |
| First safe fixture source coordinate | Unavailable; **setup/isolation, unresolved**, not a product/assertion finding |
| Fixture scratch/children assertions | Not reached/confirmed; no fixture-level teardown claim |
| Outer owned runtime-process check after return | No exact fixture/wrapper argv entries remained |
| Owned build/store/scratch removal | Passed; owned build-root prefix absent |
| Runner exit | 1 |

The expected label, compared byte-for-byte including final LF, was:

```text
server-storage: legacy HttpRemote + SyncRunner + both disk layouts + crypto + transactional rollback + accepted/stale restart replay + negative safeguards passed
```

This is an expected constant, **not observed success output**. The wrapper would report exit, exact-label match, discarded stderr line count, scratch absence and extra-process absence separately. Stderr has no benign allowlist. Failure coordinates must full-match the pinned fixture's absolute stack-frame form and validate row/column bounds; only the relative fixture coordinate and fixed assertion-seam/runtime-seam classification may be emitted. This identifies a seam, not root cause. Unrecognized diagnostics are discarded, never printed. Here no fixture coordinate was obtained, and the discarded setup diagnostics were not inspected to infer a cause.

## Read scope, not runtime evidence

Read the documented [preview interoperability contract](server-preview/README.md#disposable-interoperability-and-checks), the complete unchanged `interop/server-storage.ts`, actual legacy `runServer` lifetime, `HttpRemote`, filesystem-backed `SyncRunner`, object-key layout and Blood owned-serving entry. No cryptographic attack, weakness assessment or new negative scenario was developed.

The existing fixture normally initializes/bootstrap-enrolls synthetic current-v6 state through legacy `runServer`, publishes through `HttpRemote`, stops legacy, and opens that same state through preview `--disposable-existing ... --port 0`. It exercises real encrypted download/upload/publication, accepted/stale proposals and merge, filesystem-backed SyncRunner download and forward publication, Blood restart replay, then legacy reopen/replay/download. Singleton and vault-prefixed layouts are selected through existing `objectKey` behavior. The six-entry migration ledger and schema are compared unchanged: **current-v6 handoff**, not an upgrade/release-migration test.

Only the already-existing defensive validation assertions were authorized: credential/vault/method/version/framing/idempotency/limit refusals, missing-object repair, fixture-only transaction-abort trigger/rollback, owned synthetic file type/link/mode checks, private-state/startup contention/schema/staging refusal. All targets are fixture-owned synthetic resources. The fixture was not changed, split, bypassed or augmented. This attempt establishes none of those runtime outcomes.

Existing source anchors at this base: fixture `:129–208` legacy provisioning/publication and Blood open; `:250–370` publication/merge/missing-object/fixture-only rollback; `:462–482` actual SyncRunner; `:489–498` restart replay; `:501–562` startup guards, unchanged ledger/schema and TypeScript v6 handoff; `:564–567` existing final cleanup. The expected banner is printed before that final cleanup, so banner alone would not establish teardown. `packages/cli/src/server.ts:54–66` retains the ownership lease through stop; `sync-runner.ts:89–101` drains/closes/cleanses/unlocks; `packages/server-core/src/object-service.ts:241–242` selects both layouts. No production behavior changes.

## Commands, pins and ABI

Repository-root commands; `$WRAPPER` is a newly created owned scratch Python file and `$OUT` a fresh mode-0700 `mkdtemp` directory. Actual random scratch paths are deliberately omitted. All build streams were captured in memory and discarded. The executed wrapper's source SHA-256 was `37722f3f3cc683db26a4a65873f29c86605ac7da3ee4330e141af0cf75a3aabf`; it was removed after documentation. No logs or databases are retained.

```sh
git rev-parse HEAD
git status --porcelain
git rev-parse origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
# Invoke the same scratch wrapper for synthetic selfcheck, fresh build, ABI, and one sandbox attempt:
"$PYTHON" "$WRAPPER" 2>/dev/null
```

Exact existing executables and unchanged inputs:

- `PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3`
- `BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`; exact `--version` output `1.4.2\n` checked.
- `NIX=/nix/var/nix/profiles/default/bin/nix`
- Build PATH prefix `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin`; `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`; Blood 0.0.23 and Clang 21.1.8 checked before build.
- `blood-client/flake.nix`/lock unchanged: GitHub NixOS/nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`; quickjs-ng/quickjs `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. No local dependency pin or target/CPU override.

Exact build argv (working directory `blood-client`):

```sh
"$NIX" develop --offline --no-write-lock-file path:. --command bash -ec \
  'blood --version | grep -q "0.0.23"; clang --version | grep -q "21.1.8"; blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"' \
  bash "$OUT"
```

ABI observations were checked, not raw-dumped: Linux x86_64, ELF64 dynamic PIE; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. `readelf -h`, `readelf -l` and `ldd` verified glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, libunistring 1.4.2 and zlib 1.3.2. Preview SHA-256: `af31f6e77e193ea66d2021cd63552c180dddbb360f325f837636f8517c40615b`. This is a Nix-backed development ABI, not portable/support-floor certification.

Exact single sandbox argv, with host namespace IDs captured in memory using `readlink('/proc/self/ns/net')` and `readlink('/proc/self/ns/pid')`:

```sh
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --ro-bind "$OUT" /run/storage-rerun \
  --ro-bind "$WRAPPER" /run/storage-wrapper.py \
  --proc /proc --dev /dev --clearenv --setenv HOME /tmp/home \
  --setenv PATH /usr/bin:/bin --chdir "$PWD" \
  /usr/bin/timeout --signal=TERM --kill-after=10s 180s \
  "$PYTHON" /run/storage-wrapper.py --runtime /run/storage-rerun/server-preview \
  "$HOST_NET_NS" "$HOST_PID_NS"
```

The sandbox command's stderr was discarded. Timeout is an outer safety bound, not a correctness deadline. Intended preflight checks were distinct net/PID namespace identities, `socket.if_nameindex()==[(1,'lo')]`, namespace-local `/proc/net/dev` containing only loopback, private `/tmp`, and completed real loopback bind/listen/connect/accept/send/recv. **They did not produce a confirmation**, so sandbox validation and fixture execution cannot be asserted. The only fixture command in the wrapper, gated after all those assertions, was the unchanged:

```sh
"$BUN" blood-client/interop/server-storage.ts /run/storage-rerun/server-preview
```

Post-return host checks matched complete argv entries only for the owned wrapper/fixture, without printing process IDs, paths or command lines; none remained. Owned `shutil.rmtree(OUT)` completed and absence was checked. Namespace-private resources ended with the returned bwrap command. No fixture-level child/scratch check was observed. The owned wrapper was then unlinked and its absence checked successfully; the build-root absence check passed again. `git diff --check` passed, and fixture/production sources, dependencies and pins have no diff. Only this evidence and the Server checklist changed, unstaged.

## Limits

Documentation/checklist only; no agents, goals, dependency/pin/toolchain/default/host/network/mobile changes, staging, commit or push. No actual deployment, release migration, load, daemon, browser, portable ABI, 64 GiB transfer, power-loss, security-audit or parity-completion claim. All Server checkboxes remain open. The delegated setup failure did not alter fixture/runtime expectations.

## Independent coordinator result

The coordinator independently rebuilt the preview and obtained the same SHA-256 `af31f6e77e193ea66d2021cd63552c180dddbb360f325f837636f8517c40615b`. The standard known-good bwrap command used the same network/PID isolation and private `/tmp`, set `HOME=/tmp/home` and `TMPDIR=/tmp`, and mounted the fresh OUT read-only at its original path. The Python wrapper verified namespace IDs, `socket.if_nameindex() == [(1, "lo")]` and a completed loopback exchange before running the unchanged fixture once with pinned Bun 1.4.2. The original setup-wrapper failure was not diagnosed.

The fixture exited **0**, emitted the exact expected completion label, produced **zero stderr lines**, and left no owned fixture scratch or extra child. Raw streams stayed only in memory. Private namespace and the fresh build root were removed. This confirms the existing legacy-client/Blood/legacy storage interoperability fixture on current synthetic v6 state, including normal sync, restart replay, both layouts, and unchanged schema/ledger, not a historical release migration/downgrade, deployment, browser/service or full parity result.
