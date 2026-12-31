# Private native/Blood vertical upload fixture — base `1d884cc`

Historical evidence below. Current receipt/lazy-evidence ordering, changed-body replay, ABI and runner accounting: [clean `a5da395` follow-up](server-staged-replay-evidence.md).

**Implementing run and one independent coordinator replay passed. Not a serving option or production qualification.** Started clean at `1d884cc2a397141e03d67f89280dccf47995d44e`. Only three interop fixture files and this evidence document are added. No original Blood/C source, manifests, pins, receive/egress defaults, schema, or exported production API changes. No agents, goals, installs, host changes, public network, signing/mobile/deployment, commits or pushes.

## Deliberate private selector

```sh
bash -n blood-client/interop/server-private-upload-replay.sh
bash blood-client/interop/server-private-upload-replay.sh
# Optional separate output directory for t41:
# bash blood-client/interop/server-private-upload-replay.sh "$PWD/.cache/t41-private-upload"
git diff --check
```

The **runner itself is the test-only selector**. It archives the fixed base into owned scratch, copies `interop/server-private-upload.c` into that overlay as `server-storage/private-upload.c`, and injects `server-private-upload-tests.blood` as `private_upload_tests.blood`. Exact, asserted manifest replacements in the overlay alone add eight fixture FFI symbols and replace separate `disk.c`/`transport.c` compilation with the fixture amalgam including those same unchanged files. This is necessary to reach their private native owners without widening production exports. Nothing is injected into this checkout or enabled in `serve` or `server-preview`.

One focused native Blood test is selected. No preview serving process, broader suites, general config, new dependency or alternate auth/crypto implementation. The ordinary two-slot allocator, caps, scratch, deadlines, and default egress code are included unchanged, **not replaced by a one-slot implementation**. Serial fixture use does not test their concurrency/fairness.

## Safe phases and actual coupled path

1. **Offline/isolation:** exact existing Nix-store Blood 0.0.23 (`#304e45c1`, store vintage `#ce5d0f30`), existing locked Blood package cache and unchanged `blood-client` Nix flake/locks, Clang 21.1.8. Missing inputs stop the runner. `nix develop --offline --no-write-lock-file`; private net/PID namespaces, tmpfs `/tmp`, loopback-only interface check, read-only host/checkout and owned writable scratch. No interface changes or external endpoints.
2. **Real enrollment and frame:** migrated in-memory SQLite with foreign keys; production `create_account` computes its real Argon2 verifier; production `password_login` verifies it and generates the random session token. Production `create_enrollment`/`decide_enrollment` activate that credential; production `credential` confirms the device. No fabricated password-session rows, credential digests, or admitted identities. Only the live vault metadata row is fixture-seeded; this does not qualify complete vault bootstrap. Known disposable pepper/password/master/plaintext belong solely to this test.
3. **Genuine normal object:** existing OpenSSL-backed `nanosync_sync.encrypt_chunk` encrypts exactly 4,194,304 plaintext bytes; resulting ordinary frame is 4,194,400 bytes. Existing `decrypt_object` checks reference/checksum/AEAD/identifier round-trip before use. No opaque-frame or `X-opaque` fallback; no new crypto or frame constructor.
4. **Real owned wire/header pause:** each exchange binds an ephemeral `127.0.0.1` listener in the private network namespace. A forked client writes exact supplied HTTP bytes over TCP. A pipe confirms header plus 512 genuine frame bytes are queued before native ingress begins. The actual native header pause retains the received suffix (0–512 bytes, depending on TCP fragmentation) in its unchanged handoff scratch; the fixture never forces a receive boundary. Earlier passing attempts also asserted and observed the full 512-byte tail. The final bound avoids a scheduling-dependent exact-size assertion. No connection pointer, socket fd, scratch pointer or body buffer escapes into Blood. Client waits on a pipe before sending the remaining body; no sleeps or elapsed-time assertions.
5. **Fresh pre-body auth before stage:** field-copy operations decode the actual paused request into Blood `Request` (body empty). Existing `authorize`, target parser, method check and `upload_length` run on that request. Metadata snapshot must remain unchanged. Explicit `BEGIN IMMEDIATE`/`ROLLBACK` proves admission leaves no transaction open. **Only then** may the bridge create the unbound native `stream_validation` stage and install the sink. The pipe releases the remaining client body. `ingress_stream_step` resumes the very same parser/tail; `staged_write_append` receives the actual bytes. C contains no SQLite operations; no transaction surrounds this network receive/verification call. A second transaction-open check follows it.
6. **Same fd/evidence/final transaction:** native seal, inspector steps, checksum verification and one-shot take supply the actual first 80 bytes, digest and owner-reported received count. No reopening, reconstructed evidence, destination bind or publication. `finalize_staged_upload` then freshly authorizes the actual request and enters its existing shared transaction: current vault/replay precede body-frame/checksum validation and publisher invocation. The second-class publisher exclusively borrows the same native owner and binds only the supplied storage key, then invokes unchanged `stream_validation_publish`. A second publication attempt is forbidden by the fixture. Native `STREAM_STORED`/`STREAM_IDENTICAL`/`STREAM_CONFLICT` map to true/false/409; negative errors remain storage failures. No checksum, byte-compare, finalizer error ordering or default route is weakened.
7. **Commit before HTTP reply:** Blood checks exact status/body and catalog/result counts, then proves the transaction is closed before writing the response. Bridge response requires verified phase for PUT (or a complete bodyless GET); header-ready PUT cannot reply successfully. The child compares every response byte and exact EOF, including status, headers, lengths and full GET body. This is not an early acknowledgement or a test of only a policy helper.
8. **Lifetime/teardown:** a linear Blood `WireUpload` contains only the opaque heap-owner handle. Disk is borrowed and remains open until every fixture owner closes. Borrowed input arrays live for each FFI call; after fork the client has a separate COW snapshot and executes only C socket/pipe IO/comparison, never Blood callbacks. The native owner stays at its stable address. Handoff owns sink disposal after successful begin; otherwise the fixture aborts its stage. Close shuts retained request/socket/listener and pipe ends, aborts/removes the stage and reaps only its own child. Error exits kill/reap that child; assertions intentionally fail closed. Production `Reply.close` retains and closes read-file ownership. Final fixture-root checks and removal of the entire owned compiler/cache/source scratch follow.

The ABI is deliberately local to this disposable test, not a stable/public ABI: opaque pointers, scalar `u32/i32/u64`, slice pointer+`u64` lengths, CStr for the authorized key; no struct layouts or pointer casts to foreign ownership types. Clang's emitted x86_64 Linux target/data layout and all eight definitions are retained in `bridge-abi.txt`. Native test compilation/link/execution verifies the actual Blood/C declarations together.

## Verified assertions in the focused test

| Exchange | Exact wire result | Native publisher calls | Additional assertions |
|---|---|---:|---|
| First enrolled normal PUT | **201**, `{"protocolVersion":1,"status":"stored"}` | 1 | One new catalog row and terminal result; committed transaction |
| Authorized GET through real `handle` and existing file-reply path | **200**, exact 4,194,400 frame bytes | 0 | Real file-backed reply; exact expected checksum/type/version/length headers and EOF |
| Same-key same-request PUT | **200**, same `stored` JSON | **0** | Entire upload snapshot unchanged; still one object/result; verified stage disposed |
| Same bytes, new idempotency key | **200**, `alreadyPresent` JSON | 1 | Actual native no-replace EEXIST/byte-equal adapter; one object, two results |
| Freshly admitted PUT, device revoked **after native verification** | **401**, exact `UNAUTHORIZED` JSON | **0** | Actual production revocation; final fresh auth rejects, snapshot unchanged; held stage disposed |

The stored bytes are compared again at the end. Every PUT uses a fresh native owner and the real header pause, tail, sink, verifier, Blood finalizer and response/close path. The negative exchange does not synthesize an authorization failure in C.

## Results / retained evidence

Final runner output:

```text
OWNED_BUILD_SCRATCH_REMOVED_PASS
PRIVATE_NET_PID_TMP_PASS
PRIVATE_OVERLAY_ONLY_PASS
BRIDGE_ABI_PASS
COUPLED_NATIVE_WIRE_PASS
FOCUSED_CHECK_PASS
FOCUSED_LINT_PASS
FIXTURE_TMP_CLEAN_PASS
```

Blood: **1 picked/executed/passed, 0 failed/skipped/refused**, scoped check passed, scoped lint **0 findings**. Five exact-client completions (GET first because it closes within first PUT's scope), with `publications/staged`: **0/0, 1/1, 0/1, 1/1, 0/1**. The syntax-only C gate passes `-Wall -Wextra -Werror`; the separate unoptimized diagnostic LLVM emission produces the existing Nix `_FORTIFY_SOURCE requires optimization` warning, not a test/build failure. C codehygiene 0.5.0: **0 squiggles** after layout fixes (it advertises 0.8.0; not installed). Bash syntax and `git diff --check` pass.

Ignored artifacts: `.cache/server-private-upload-1d884cc/{focused.log,bridge-abi.txt,source.sha256,cleanup.log,hygiene.log,attempt-1.log,...,attempt-6.log}`. No runtime server, child, listener, fixture root or build/cache scratch is retained. Only logs, hashes and ABI text remain.

**Execution accounting:** seven focused runner invocations, not one clean first try. Attempts 1–2 stopped before Blood execution (Nix wrapper's unused linker arguments under syntax `-Werror`, then bridge field type/call arity). Attempt 3 reached the coupled runtime and failed its fixture revocation setup/expected status. Attempts 4–5 passed; review then tightened bridge phase/body-size/one-publication bounds, reformatted C, enabled captured client output, and replaced the older seeded-password-session test helper with actual account creation/password login. Attempt 6 passed with genuine production login/enrollment. Final review replaced the exact 512-byte tail assertion with a fragmentation-safe 0–512 bound; attempt 7 is the final full pass above. Each invocation's scratch was exit-trap removed. No disconnected component suite was run; every runtime invocation selected just this coupled test.

## Limits / t41 handoff

This satisfies a **private interoperability fixture**, not a live serving binding. Enrollment/login execute real production functions in process; only PUT/GET traverse TCP. SQLite is real but in-memory, the vault row is seeded, there is no daemon-root ownership acquisition, and the client is an isolated fork inheriting fixture bytes. This is **not production concurrency qualification**, nor evidence for concurrent revoke/vault-delete races, worker cancellation/fairness, stalled readers/writers, durability/crash recovery, fault injection, broad compatibility, load, public release or full bootstrap. Existing disk/SQLite synchronous latency and post-link orphan behavior remain unchanged.

Do not enable streaming serving or expose these symbols based on this fixture. The coordinator inspected the fixture, reran it once in fresh owned evidence scratch, confirmed all eight emitted fixture ABI definitions, unchanged production surfaces, exact coupled test/check/lint labels and cleanup, then removed that scratch. No broader reruns. No parity/release checkbox closes here.
