import CryptoKit
import Foundation

struct Failure: LocalizedError {
    let text: String
    init(_ text: String) { self.text = text }
    var errorDescription: String? { text }
}

typealias JSON = [String: Any]

func object(_ text: String) throws -> JSON {
    guard let value = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? JSON else {
        throw Failure("Invalid message")
    }
    return value
}

func encode(_ value: Any) throws -> String {
    String(decoding: try JSONSerialization.data(withJSONObject: value), as: UTF8.self)
}

private func checked(_ result: Int32) throws -> Int32 {
    guard result >= 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
    return result
}

private func identity(_ info: stat) -> String { "\(info.st_dev):\(info.st_ino)" }
private let directoryFlags = O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC

struct Folder: Codable, Sendable {
    let name: String
    let key: String
    let bookmark: Data?
    let original: String?

    init(_ url: URL, external: Bool) throws {
        let descriptor = try checked(open(url.path, directoryFlags))
        defer { close(descriptor) }
        var info = stat()
        var home = stat()
        _ = try checked(fstat(descriptor, &info))
        _ = try checked(lstat(URL.applicationSupportDirectory.path, &home))
        let properties = try url.resourceValues(forKeys: [.isUbiquitousItemKey, .volumeIsLocalKey])
        guard info.st_dev == home.st_dev, properties.isUbiquitousItem != true, properties.volumeIsLocal == true else {
            throw Failure("Choose an on-device folder, not iCloud or removable storage.")
        }
        key = identity(info)
        name = url.lastPathComponent
        bookmark =
            external
            ? try url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil) : nil
        original = external ? url.resolvingSymlinksInPath().path : nil
    }

    func resolve() throws -> URL {
        guard let bookmark else { return URL.documentsDirectory.appending(component: name) }
        var stale = false
        let url = try URL(resolvingBookmarkData: bookmark, bookmarkDataIsStale: &stale)
        guard !stale, url.resolvingSymlinksInPath().path == original else {
            throw Failure("Folder moved or permission expired. Restore it before syncing.")
        }
        return url
    }
}

// A single actor serializes file operations and checkpoints, including during cancellation.
actor VaultFiles {
    let root: URL
    let key: String
    let storage: URL
    private let chunk = 4 * 1024 * 1024
    private var closed = false

    func closeRun() { closed = true }
    private let manager = FileManager.default

    init(root: URL, key: String, storage: URL) {
        self.root = root
        self.key = key
        self.storage = storage
    }

    func perform(_ method: String, _ text: String) throws -> String {
        guard !closed else { throw CancellationError() }
        let args = try object(text)
        if method == "capacity" {
            let stats = try manager.attributesOfFileSystem(forPath: storage.path)
            guard let available = stats[.systemFreeSize] as? NSNumber else { throw Failure("Cannot check storage capacity") }
            return try encode(["availableBytes": available])
        }
        if ["stageRead", "stageDigest", "stageDelete", "stageWrite"].contains(method) {
            return try encode(stage(method, args))
        }
        guard let path = args["path"] as? String else { throw Failure("Missing path") }
        let write = ["stageCommit", "remove", "mkdir"].contains(method)
        guard !write || !path.isEmpty else { throw Failure("Cannot replace vault root") }
        return try coordinated(write: write) { try self.access($0, path, method, args) }
    }

    private nonisolated func coordinated(write: Bool, operation: (URL) throws -> String) throws -> String {
        var error: NSError?
        var result: Result<String, Error>?
        let coordinator = NSFileCoordinator()
        func access(_ url: URL) { result = Result { try operation(url) } }
        if write {
            coordinator.coordinate(writingItemAt: root, options: .forMerging, error: &error, byAccessor: access)
        } else {
            coordinator.coordinate(readingItemAt: root, options: .withoutChanges, error: &error, byAccessor: access)
        }
        if let error { throw error }
        guard let result else { throw Failure("Folder unavailable") }
        return try result.get()
    }

    private func access(_ url: URL, _ path: String, _ method: String, _ args: JSON) throws -> String {
        let components = path.isEmpty ? [] : path.components(separatedBy: "/")
        guard components.allSatisfy({ !["", ".", ".."].contains($0) && !$0.contains("\\") && !$0.contains("\0") }) else {
            throw Failure("Invalid local path")
        }
        var parent = try checked(open(url.path, directoryFlags))
        defer { close(parent) }
        var info = stat()
        _ = try checked(fstat(parent, &info))
        guard identity(info) == key else { throw Failure("Vault folder replaced; restore the original folder.") }
        for component in components.dropLast() {
            let next = try checked(openat(parent, component, directoryFlags))
            close(parent)
            parent = next
        }
        let name = components.last ?? "."
        let current = try metadata(parent, name, path)
        if method == "stat" { return try encode(current ?? ["missing": true]) }
        guard current?["symlink"] as? Bool != true else { throw Failure("Unsafe entry: \(path)") }
        switch method {
        case "listDirectory":
            let directory = try checked(openat(parent, name, directoryFlags))
            guard let stream = fdopendir(directory) else {
                close(directory)
                throw Failure("Cannot enumerate \(path)")
            }
            defer { closedir(stream) }
            var children: [JSON] = []
            while true {
                errno = 0
                guard let item = readdir(stream) else {
                    if errno != 0 { throw Failure("Incomplete inventory: \(path)") }
                    break
                }
                let bytes = withUnsafeBytes(of: item.pointee.d_name) { Data($0.prefix(Int(item.pointee.d_namlen))) }
                guard let child = String(data: bytes, encoding: .utf8) else { throw Failure("Invalid filename") }
                if child == "." || child == ".." { continue }
                guard let entry = try metadata(directory, child, path.isEmpty ? child : path + "/" + child) else {
                    throw Failure("Folder changed during scan")
                }
                children.append(entry)
            }
            return try encode(children)
        case "read", "digest":
            guard let current, current["directory"] as? Bool == false else { throw Failure("Missing file: \(path)") }
            let descriptor = try checked(openat(parent, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK))
            let handle = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
            defer { try? handle.close() }
            _ = try checked(fstat(descriptor, &info))
            guard identity(info) == current["fileKey"] as? String else { throw Failure("File changed: \(path)") }
            let content = try read(handle, method, args)
            try verify(current, try metadata(parent, name, path), path)
            return try encode(current.merging(content) { _, value in value })
        case "mkdir":
            _ = try checked(mkdirat(parent, name, 0o700))
        case "remove", "stageCommit":
            guard let expected = args["expected"] as? JSON else { throw Failure("Missing destination guard") }
            try verify(expected, current, path)
            if method == "remove" {
                guard let current else { throw Failure("Missing destination") }
                _ = try checked(unlinkat(parent, name, current["directory"] as? Bool == true ? AT_REMOVEDIR : 0))
            } else {
                let file = try stageURL(args)
                // Keep the verified stage until the applied head is durable. Clone on APFS.
                let copy = storage.appending(component: "replacement")
                try manager.copyItem(at: file, to: copy)
                let replacement = try FileHandle(forWritingTo: copy)
                try replacement.synchronize()
                try replacement.close()
                try verify(expected, try metadata(parent, name, path), path)
                let flags = current == nil ? UInt32(RENAME_EXCL) : 0
                _ = try checked(renameatx_np(AT_FDCWD, copy.path, parent, name, flags))
            }
        default: throw Failure("Unknown file operation")
        }
        return "{}"
    }

    private func metadata(_ parent: Int32, _ name: String, _ path: String) throws -> JSON? {
        var info = stat()
        if fstatat(parent, name, &info, AT_SYMLINK_NOFOLLOW) != 0 {
            if errno == ENOENT { return nil }
            throw Failure("Cannot inspect \(path)")
        }
        let type = info.st_mode & S_IFMT
        let modified = info.st_mtimespec.tv_sec * 1_000_000 + info.st_mtimespec.tv_nsec / 1000
        return [
            "path": path, "directory": type == S_IFDIR, "size": info.st_size, "modified": modified,
            "fileKey": identity(info), "symlink": type != S_IFDIR && (type != S_IFREG || info.st_nlink != 1),
        ]
    }

    private func verify(_ expected: JSON, _ actual: JSON?, _ path: String) throws {
        if expected["missing"] as? Bool == true && actual == nil { return }
        guard let actual, let key = expected["fileKey"] as? String, key == actual["fileKey"] as? String,
            expected["size"] as? NSNumber == actual["size"] as? NSNumber,
            expected["modified"] as? NSNumber == actual["modified"] as? NSNumber
        else { throw Failure("Local path changed: \(path)") }
    }

    private func stageURL(_ args: JSON) throws -> URL {
        guard let id = args["id"] as? String, UUID(uuidString: id) != nil else { throw Failure("Invalid stage") }
        return storage.appending(component: id)
    }

    private func stage(_ method: String, _ args: JSON) throws -> JSON {
        let url = try stageURL(args)
        if method == "stageDelete" {
            if unlink(url.path) != 0 && errno != ENOENT { throw Failure("Cannot remove stage") }
            return [:]
        }
        if method == "stageWrite" {
            guard let offset = args["offset"] as? UInt64 else { throw Failure("Invalid stage offset") }
            let source: FileHandle?
            let length: Int
            let bytes: Data?
            if let id = args["sourceId"] as? String {
                let path = try stageURL(["id": id])
                guard path != url, let count = args["length"] as? Int, (1...chunk).contains(count) else {
                    throw Failure("Invalid cached chunk")
                }
                let input = try checked(open(path.path, O_RDONLY | O_NOFOLLOW))
                source = FileHandle(fileDescriptor: input, closeOnDealloc: true)
                guard try source?.seekToEnd() == UInt64(count) else { throw Failure("Invalid cached chunk size") }
                try source?.seek(toOffset: 0)
                length = count
                bytes = nil
            } else {
                guard let encoded = args["dataBase64"] as? String, let data = Data(base64Encoded: encoded), data.count <= chunk
                else { throw Failure("Invalid stage write") }
                bytes = data
                length = data.count
                source = nil
            }
            let descriptor = try checked(open(url.path, O_WRONLY | O_CREAT | O_NOFOLLOW, 0o600))
            let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
            defer { try? file.close() }
            guard try file.seekToEnd() >= offset else { throw Failure("Missing stage data") }
            try file.truncate(atOffset: offset)
            try file.seek(toOffset: offset)
            if let bytes { try file.write(contentsOf: bytes) }
            if let source {
                var remaining = length
                while remaining > 0 {
                    try Task.checkCancellation()
                    guard let data = try source.read(upToCount: min(remaining, 256 * 1024)), !data.isEmpty else {
                        throw Failure("Short cached chunk")
                    }
                    try file.write(contentsOf: data)
                    remaining -= data.count
                }
            }
            try file.synchronize()
            return [:]
        }
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        return try read(file, method, args)
    }

    private func read(_ file: FileHandle, _ method: String, _ args: JSON) throws -> JSON {
        if method == "read" || method == "stageRead" {
            guard let offset = args["offset"] as? UInt64, let length = args["length"] as? Int, (0...chunk).contains(length)
            else { throw Failure("Invalid read") }
            let size = try file.seekToEnd()
            try file.seek(toOffset: offset)
            let bytes = try file.read(upToCount: length) ?? Data()
            return ["size": size, "dataBase64": bytes.base64EncodedString()]
        }
        var hash = SHA256()
        var size = 0
        while let bytes = try file.read(upToCount: 256 * 1024), !bytes.isEmpty {
            size += bytes.count
            hash.update(data: bytes)
        }
        return ["size": size, "sha256": hash.finalize().map { String(format: "%02x", $0) }.joined()]
    }
}
