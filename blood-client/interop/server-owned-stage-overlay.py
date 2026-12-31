"""Apply only to an archived disposable blood-client source tree."""
from pathlib import Path
import os


def replace(path, old, new, count=1):
    target = Path(path)
    text = target.read_text()
    assert text.count(old) == count, (path, old, text.count(old))
    target.write_text(text.replace(old, new))


# Only this archived opt-in fixture can admit the single oversized manifest.
if os.environ.get("NS_TEST_LARGE_MANIFEST") == "true":
    replace("server-storage/transport.c", "static int admission_headers_end(llhttp_t *parser) {", """#define PREVIEW_MANIFEST_LENGTH UINT64_C(9437292)
#define PREVIEW_STAGE_MAX UINT64_C(10485760)
_Static_assert(PREVIEW_STAGE_MAX <= UINT32_MAX - 32768, "private capacity and header budget fit");
_Static_assert(PREVIEW_MANIFEST_LENGTH <= PREVIEW_STAGE_MAX, "bounded private frame");
static enum request_parse_result preview_stream_feed(struct request_parse *state,
    const char *input, size_t size) {
    const size_t budget = PREVIEW_MANIFEST_LENGTH + 32768;
    if (state->total > budget || size > budget - state->total) return REQUEST_REFUSED;
    state->total += size;
    llhttp_errno_t result = llhttp_execute(&state->parser, input, size);
    if (result == HPE_PAUSED && llhttp_get_error_pos(&state->parser) == input + size)
        return REQUEST_COMPLETE;
    return result == HPE_OK ? REQUEST_NEEDS_INPUT : REQUEST_REFUSED;
}
static int admission_headers_end(llhttp_t *parser) {
    struct server_connection *conn = parser->data;
    uint64_t length = parser->content_length;
    if (length > BODY_LIMIT && length <= PREVIEW_STAGE_MAX && length <= UINT32_MAX &&
        length == PREVIEW_MANIFEST_LENGTH && llhttp_get_method(parser) == HTTP_PUT &&
        object_path(conn->fields[PATH]) && !strncmp(conn->fields[PATH], "/v1/objects/manifest/", 21) &&
        !strcmp(conn->fields[CONTENT_LENGTH], "9437292") &&
        !strcmp(conn->fields[IDEMPOTENCY_KEY], "large-stage-opaque")) {
        // Run every ordinary framing check, then pause before any body callback.
        parser->content_length = 0;
        int result = headers_end(parser);
        parser->content_length = length;
        if (result) return result;
        conn->body_capacity = (uint32_t)length;
        return admission_candidate(parser) ? HPE_PAUSED : HPE_USER;
    }""")
    replace("server-storage/transport.c",
            ": request_parse_feed(&slot->parse, handoff->input, (size_t)size);",
            """: (sink->expected == PREVIEW_MANIFEST_LENGTH
            ? preview_stream_feed(&slot->parse, handoff->input, (size_t)size)
            : request_parse_feed(&slot->parse, handoff->input, (size_t)size));""")
    replace("server-storage/transport.c", "    if (conn->body_length > conn->body_capacity ||",
            "    if (conn->body_capacity > BODY_LIMIT || conn->body_length > conn->body_capacity ||")
    replace("server-storage/objects.blood",
            "    let maximum = if kind == .Chunk { nanosync_protocol.CHUNK_SIZE + 96 } else { OBJECT_LIMIT }",
            """    let private_manifest = request.method == "PUT" && kind == .Manifest &&
        !request.path.contains("?") &&
        request.idempotency_key == "large-stage-opaque" && length == 9_437_292
    let maximum = if private_manifest { 10_485_760 } else {
        if kind == .Chunk { nanosync_protocol.CHUNK_SIZE + 96 } else { OBJECT_LIMIT }
    }""")

replace("server-storage/package.blood",
        'c_sources: ["disk.c", "transport.c", "password.c", "assets.c"]',
        'c_sources: ["owned-stage.c", "password.c", "assets.c"]')
symbols = ["open", "ingress", "next", "field", "fd", "stage", "step", "reply", "evidence",
           "length", "publish", "release", "close", "defer"]
replace("server-storage/package.blood", "symbols: [",
        "symbols: [" + "".join(f'"ns_preview_{name}", ' for name in symbols))
replace("server-storage/server.blood", "    pub host: str = \"127.0.0.1\"",
        '    pub preview_staged: bool = false\n    pub host: str = "127.0.0.1"')
replace("server-storage/server.blood",
        "needs { Native, nanosync_sqlite.Native, nanosync_sync.NativeCrypto, std.os.Libc,",
        "needs { Native, PreviewStage, nanosync_sqlite.Native, nanosync_sync.NativeCrypto, std.os.Libc,")
replace("server-storage/server.blood",
        "needs { Native, nanosync_sqlite.Native, nanosync_sync.NativeCrypto, std.sys.Stdio }",
        "needs { Native, PreviewStage, nanosync_sqlite.Native, nanosync_sync.NativeCrypto, std.sys.Stdio }")
replace("server-storage/server.blood", """    let ingress = Native.ingress_open(listener) ?? fail Error.Storage
    defer Native.ingress_close(ingress)""", """    let preview: Option<std.ffi.Ptr<u8>> = if options.preview_staged { PreviewStage.open(listener) } else { .None }
    if options.preview_staged && preview.is_none() { fail Error.Storage }
    let ingress = if preview is .Some(owner) { PreviewStage.ingress(owner) } else {
        Native.ingress_open(listener) ?? fail Error.Storage
    }
    defer {
        if preview is .Some(owner) { PreviewStage.close(owner) } else { Native.ingress_close(ingress) }
    }""")
replace("server-storage/server.blood", "        let received = Native.ingress_next(ingress, mut result)",
        """        let received = if preview is .Some(owner) { PreviewStage.next(owner, mut result) } else {
            Native.ingress_next(ingress, mut result)
        }""")
replace("server-storage/server.blood", "        if fd < 0 { fail Error.Storage }", """        if fd == -115 {
            let .Some(owner) = preview else { fail Error.Storage }
            defer PreviewStage.release(owner)
            let reply = preview_upload(owner, database, disk, pepper, mut state) catch {
                Error.Api { status, code } => error_reply(status, code),
                Error.Limited { milliseconds } => limited_reply(milliseconds),
                Error.Storage | Error.Unsafe => error_reply(500, "INTERNAL"),
            }
            let socket = PreviewStage.fd(owner)
            if socket >= 0 { let _ = write_reply(socket, move reply) ?? false } else { reply.close() }
            continue
        }
        if fd < 0 { fail Error.Storage }""")
replace("server-preview/main.blood", "provide { nanosync_server_storage.Native,",
        "provide { nanosync_server_storage.PreviewStage, nanosync_server_storage.Native,")
replace("server-preview/main.blood", '(args.len() == 5 && args[4] != "--web-ui")',
        '(args.len() == 5 && args[4] != "--web-ui" && args[4] != "--staged-upload-test")')
replace("server-preview/main.blood", "nanosync_server_storage.serve(args[1], port.to_u16(), args.len() == 5)",
        """nanosync_server_storage.serve(args[1], port.to_u16(), args.len() == 5 && args[4] == "--web-ui",
            nanosync_server_storage.ListenOptions { preview_staged: args.len() == 5 && args[4] == "--staged-upload-test" })""")
