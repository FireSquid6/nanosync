# Optional iOS transport for `nanosync_http.Native`

`mobile/ios/transport` provides `nanosync_http_ios.IOS`, not a second sync engine.
An iOS Blood root can depend on `nanosync_http_ios` with `allow_ffi: true` and
`provide { nanosync_http_ios.IOS }` around the existing shared calls. Compile
`Endpoint.swift` and `Transport.swift` in the native host and link the caller's
Blood archive with the Swift linker. Use the caller's generated header and a
unique `--rt-prefix`; inspect its trap code immediately after each foreign
entry, on the same worker that entered Blood. The proof uses
`--rt-prefix nanosync_transport_blood`. The proof-only ABI is not part of the
provider. No preview or legacy target opts in.

## Boundary

Construct `IOSHTTP(baseURL:)` with the approved endpoint before giving Blood any
credentials. Call `run` around the synchronous Blood entry **on a native worker
thread**, not on the main thread, in an async/suspending closure, or across a
Blood worker hop. The approved scheme, host, effective port and base-path
prefix bind requests under `<base>/v1/`. Missing scope never sends. The scope
is removed on return. HTTP is allowed only when both `DEBUG` and
`targetEnvironment(simulator)` hold and the caller opts into the literal
`127.0.0.1` authority with the exact decimal port. There are no ATS exceptions
or TLS trust overrides. Ephemeral URLSession uses no cookies, credentials
cache or URL cache, declines redirects, and disables HTTP(S), SOCKS, PAC and
autodiscovery proxies in its debug loopback configuration. Non-server-trust
authentication challenges are cancelled rather than replaying bearer requests.
The standalone provider disables cellular access until the app supplies policy;
this is not a proof of Wi-Fi-only routing or policy changes during a run.
A Nanosync HTTP error response (including a plain JSON 401) is passed through
for the shared decoder, not converted from/into Apple error text. No bearer,
body, or URL is included in the provider's diagnostics.

The synchronous boundary uses a monotonic deadline plus request/resource
timeouts. The URLSession delegate keeps a bounded response buffer, never a
borrowed Blood pointer. Deadline or error cancels the task and publishes no
native response. `cancel()` can run on another thread and permanently closes
that `IOSHTTP` instance: it cancels any active task and suppresses publishing a
result if cancellation wins. Cancellation cannot undo a request already
received by the peer. This does not establish engine-wide cancellation semantics.
**Descriptor signaling is unsupported:** `Native.cancel_fd` and `Native.peer_fd`
record borrowed thread-local settings; any value other than `-1` refuses the
request before I/O with `HttpError.Transport { code: -5 }`, including an
unsignaled descriptor. The provider does not inspect, consume or close it.
Reset both descriptors to `-1` on the same worker before using native
cancellation. Do not wire existing descriptor-based workflows to this provider
without adapting that cancellation contract.

The adapter maps shared request inputs to bodyless GET, JSON POST and object
PUT and writes the corresponding headers. It verifies the PUT hash using platform CryptoKit SHA-256
before starting the request. Successful object GET requires exact MIME, both
version headers, kind, expected checksum header, optional matching
Content-Length and exact received length. The shared Blood caller still
validates the frame; the transport is not object authentication/decryption.
Swift emits only fixed transport failure codes, not Foundation NSError text.

## Reproduce and results

Apple Silicon macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), Xcode 27.3 (`27C47`), iOS 27.3 SDKs and iOS 27.2 Simulator
(`24B8117`). From the repo root with the existing offline Blood package cache:

```sh
(
  set -eu
  export BLOOD_OFFLINE=1
  out=$(mktemp -d /private/tmp/nanosync-ios-http.XXXXXXXX)
  trap 'rm -rf -- "$out"' EXIT
  (cd blood-client && blood --db "$out/gates-db" test protocol http --engine native &&
    blood --db "$out/gates-db" check && blood --db "$out/gates-db" lint mobile/ios/transport)
  bash blood-client/mobile/ios/transport/build.sh "$out"
  (cd "$out/proof-workspace" && blood --db "$out/blood-db" check && blood --db "$out/blood-db" lint)
  xcrun lipo -archs "$out/http-release"
  xcrun lipo -archs "$out/http-device-link-only"
  ! xcrun nm -u "$out/http-debug" | grep -Ei 'curl|openssl|ssl_'
  ! xcrun otool -l "$out/http-device-link-only" | grep LC_CODE_SIGNATURE
  python3 blood-client/mobile/ios/transport/proof/accept.py "$out"
  git diff --check
)
```

19/19 native host protocol + HTTP tests passed; workspace and isolated proof
checks and lints passed, as did ShellCheck 0.11.0 (`build.sh`) and CodeHygiene
0.5.0 (`proof/accept.py`, using the installed Nix Python 3.13 NumPy). Both
simulator executables were arm64 `IOSSIMULATOR`, and the unsigned device proof
linked as arm64 `IOS` (minimum target 18.0). The simulator linked Foundation and
CryptoKit, with no curl/OpenSSL imports, and used the generated header and
prefixed trap check. The unsigned device executable was not installed or run.

The release probe sent zero requests despite explicit opt-in. The debug probe
sent **21 exact requests** (method, path, authority, bearer, vault, upload
versions/digest/key, MIME and body checked, no proxy auth, cookie or redirect
follow). Cases: shared `get_head`, shared 401 error-envelope decode, redirect
refusal, JSON MIME rejection, declared and streaming body caps, cancellation
of non-TLS credential challenges without replay, JSON POST, object frame GET
with declared or chunked length, rejection for wrong MIME/protocol version/
object format version/kind/checksum, duplicate digest/length, wrong declared
or streamed length, and object PUT. Invalid PUT SHA-256, deadlines outside
1...120000 ms, unscoped and main-thread execution, origin/path escapes and
active borrowed descriptors sent no requests. The in-flight cancellation case
uses a FIFO event after the fixture reads the exact GET; Blood reports
cancellation, Swift discards the outcome and the server observes the socket
close. An unsignaled pipe, signaled pipe and closed peer all failed closed;
the proof confirmed the adapter did not consume or close the descriptor.
No sleeps or assertions on elapsed time.

Final run removed simulator `178FC084-A831-4714-9AA7-C9F4D5CE43CC`, verified
its private device set empty before removing it, closed the fixture thread and
listener (also checked with `lsof` on port 58929), and removed its FIFO and
build scratch. No other simulator or existing app state was used.

The independent rerun passed all host and proof checks and reproduced all 21
requests, including the held-request cancellation, on a fresh iOS 27.2 simulator
(`647F8584-86B7-443B-B8B1-ED9268FF1376`). It removed that simulator's private set,
FIFO, and scratch directory, and closed port 59059. Sanitized output:
`.cache/mobile-platform/ios-shared-transport-review.log`.
A subsequent regression also passed on a fresh simulator after rejecting raw and
percent-encoded path delimiters that a peer might reinterpret as path parameters,
queries, or fragments. Those cases sent no requests; the same 21 fixture requests
passed and the simulator, FIFO, and port 59216 were cleaned up.

This does not certify production TLS traffic, behavior under a managed proxy,
actual deadline expiry under network stalls, app integration, device runtime,
or sync/replay. No live server, tunnel, other remote endpoint, device, or
signing configuration was used.
