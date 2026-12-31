"""Apply only to an archived disposable blood-client source tree."""
from pathlib import Path


def replace(path, old, new, count=1):
    target = Path(path)
    text = target.read_text()
    assert text.count(old) == count, (path, old, text.count(old))
    target.write_text(text.replace(old, new))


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
