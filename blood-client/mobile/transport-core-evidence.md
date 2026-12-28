# Shared HTTP transport slice

`nanosync_http.Native` is now a shareable Blood service with no default provider. Request and endpoint types have private fields and read-only provider accessors; the interface retains request validation, response bounds and protocol decoding. `nanosync_http_curl.Curl` is a bundle of a private Blood layer and its private shareable extern service. It owns C-string/header construction and curl error translation. `http.c` moved byte-for-byte, including the TLS, URL, checksum, header and thread-local cancel/peer descriptor checks. The CLI, daemon preview, interop fixture, and desktop roots still provide curl explicitly. Daemon tests use a test dependency and the replica's offline tests use a test-only layer. No mobile provider is supplied; this does not remove other native dependencies of sync or replica.

The normal shareable layer and daemon test-dependency graph passed `blood check` on 0.0.23. A scratch probe found that `priv` ops on a normal service are sealed against implementation in another package (`sealed_field_write`); the provider ops instead take privately constructed types. A scratch interface consuming its own external FFI provider via `test_deps` also failed `service_wiring` (no `.Ffi` capability), so the native transport tests live with the curl provider, not with the interface.

## Checks on macOS (Blood 0.0.23)

- In `blood-client`, `BLOOD_OFFLINE=1 blood check` passed, `BLOOD_OFFLINE=1 blood lint` reported zero findings, and `BLOOD_OFFLINE=1 blood test http --engine native` passed all 5 selected tests. A fresh `--db` outside the checkout was used for the workspace commands.
- The same 5 tests passed in a fresh scratch workspace containing only copies of `http/` and `protocol/`, with `Workspace { members: ["protocol", "http"], toolchain: "0.0.23" }`. `transport_tests.blood` provides a deterministic Blood-only layer, reads a head on a native worker and checks dispatch and input error boundaries without the curl provider in the graph.
- `git diff --check` and `git show HEAD:blood-client/http/http.c | cmp - blood-client/http-curl/http.c` passed.
- `BLOOD_OFFLINE=1 blood test http-curl --engine native` selected 6 tests and refused all before execution: the local compiler invocation could not find `openssl/evp.h`. With the installed OpenSSL include directory explicitly passed, `clang -I/opt/homebrew/opt/openssl/include -fsyntax-only blood-client/http-curl/http.c` reached the existing platform blocker at `http.c:40:36`, `use of undeclared identifier 'POLLRDHUP'`. No C or Darwin compatibility change was made. The Linux curl tests and builds below passed.
- Codehygiene does not support `.blood`; the C unit was moved unmodified.

## Independent cross-target and Linux checks

A scratch workspace with only `http`, `protocol`, and an injected test provider
built an arm64 iOS simulator archive and an AArch64 Android shared library.
Neither imported curl, OpenSSL, or libssl. An owned iOS 27.2 simulator ran the
probe, which decoded the expected head through the injected provider. Android was
a link-only check; no HTTP traffic was sent by either probe. The simulator and
scratch directory were removed. Local commands and output are in
`.cache/mobile-platform/transport-cross-probe.{sh,log}`.

In a clean disposable `minibox-one` checkout with the reviewed patch applied,
the pinned Linux shell ran:

```sh
blood test protocol http http-curl sync replica daemon cli mobile --engine native
blood check
blood lint http http-curl
blood build nanosync_interop.main -o "$out/nanosync-interop"
blood build nanosync_daemon_preview.main -o "$out/nanosync-daemon-preview"
```

All 225 native tests passed, including the six real curl tests and the daemon
and CLI suites. Workspace check, lint, and both builds passed. With Bun 1.4.2
and the frozen workspace dependencies, `bun blood-client/interop/real-server.ts
"$out/nanosync-interop"` passed live Linux loopback convergence, populated first
sync, durable import recovery, and unchanged-head skipping. The optional daemon
argument was not counted as a pass: at the unmodified `685e26a` baseline it
failed at `real-server.ts:409` (the immediate `lastSuccess` assertion). No
service or user state was left running; scratch was removed.

Native iOS/Android network providers and full mobile sync are still open.
