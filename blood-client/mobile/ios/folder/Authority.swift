import Darwin
import Foundation

private let directoryFlags = O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC

private func checked(_ result: Int32) throws -> Int32 {
    guard result >= 0 else { throw FolderRefusal.io(errno) }
    return result
}

private func info(_ descriptor: Int32) throws -> stat {
    var result = stat()
    _ = try checked(fstat(descriptor, &result))
    return result
}

private func requirePath(_ descriptor: Int32, _ expected: String) throws {
    var buffer = [UInt8](repeating: 0, count: Int(MAXPATHLEN))
    _ = try buffer.withUnsafeMutableBytes { try checked(fcntl(descriptor, F_GETPATH, $0.baseAddress!)) }
    guard buffer.prefix(while: { $0 != 0 }).elementsEqual(expected.utf8) else {
        throw FolderRefusal.noncanonical
    }
}

enum FolderRefusal: Error, Equatable {
    case invalidHandle, alreadyBound, staleRoot, noncanonical, unsafeState, changed
    case io(Int32), bloodTrap(Int32), scanFailed(Int32)
}

enum FolderScan: Int32 {
    case unsafeEntry = 1
    case verified = 4
}

// shortcut: one native slot; add a checked registry before supporting multiple roots.
enum FolderAuthority {
    private static let leaf = "Nanosync Folder Proof"
    private static let recordName = "nanosync-folder-authority-v1.json"
    private static let recordLimit = 1024

    private struct Identity: Codable, Equatable {
        let device: Int32
        let inode: UInt64
        let birthSeconds: Int
        let birthNanoseconds: Int

        init(_ status: stat) {
            device = status.st_dev
            inode = status.st_ino
            birthSeconds = status.st_birthtimespec.tv_sec
            birthNanoseconds = status.st_birthtimespec.tv_nsec
        }
    }

    private struct Record: Codable {
        let version: Int
        let handle: UUID
        let root: Identity
    }

    static func register() throws -> UUID {
        try withAnchors(createSupport: true) { documents, support, path in
            guard try load(support) == nil else { throw FolderRefusal.alreadyBound }
            let handle = UUID()
            let stage = "folder-\(handle.uuidString).pending"
            _ = try checked(mkdirat(support, stage, 0o700))
            var published = false
            defer { if !published { _ = unlinkat(support, stage, AT_REMOVEDIR) } }
            let created = try checked(openat(support, stage, directoryFlags))
            defer { close(created) }
            let identity = Identity(try info(created))
            _ = try checked(renameatx_np(support, stage, documents, leaf, UInt32(RENAME_EXCL)))
            published = true
            let attached = try openRoot(documents, path, identity)
            defer { close(attached) }
            _ = try checked(fsync(documents))
            try save(support, Record(version: 1, handle: handle, root: identity))
            return handle
        }
    }

    static func scan(handle input: String) throws -> FolderScan {
        guard let handle = UUID(uuidString: input), input.utf8.elementsEqual(handle.uuidString.utf8) else {
            throw FolderRefusal.invalidHandle
        }
        return try withAnchors(createSupport: false) { documents, support, path in
            guard let record = try load(support), record.handle == handle else { throw FolderRefusal.invalidHandle }
            let leased = try openRoot(documents, path, record.root)
            defer { close(leased) }
            let before = try info(leased)
            // Give Blood its own cursor while the worker retains ownership of both descriptors.
            let scanRoot = try checked(openat(leased, ".", directoryFlags))
            defer { close(scanRoot) }
            let result = try scanWithBlood(scanRoot)
            let after = try withAnchors(createSupport: false) { currentDocuments, _, currentPath in
                let attached = try openRoot(currentDocuments, currentPath, record.root)
                defer { close(attached) }
                return try info(attached)
            }
            guard after.st_ctimespec.tv_sec == before.st_ctimespec.tv_sec,
                after.st_ctimespec.tv_nsec == before.st_ctimespec.tv_nsec,
                after.st_mtimespec.tv_sec == before.st_mtimespec.tv_sec,
                after.st_mtimespec.tv_nsec == before.st_mtimespec.tv_nsec
            else { throw FolderRefusal.changed }
            return result
        }
    }

    private static func scanWithBlood(_ descriptor: Int32) throws -> FolderScan {
        let entered = nanosync_ios_folder_blood_thread_enter()
        guard entered == 0 else { throw FolderRefusal.bloodTrap(entered) }
        defer { nanosync_ios_folder_blood_thread_leave() }
        let result = nanosync_ios_folder_scan(descriptor)
        let trap = nanosync_ios_folder_blood_last_trap_code()
        guard trap == 0 else { throw FolderRefusal.bloodTrap(trap) }
        guard let status = FolderScan(rawValue: result) else { throw FolderRefusal.scanFailed(result) }
        return status
    }

    private static func openRoot(_ parent: Int32, _ path: String, _ expected: Identity) throws -> Int32 {
        let descriptor = openat(parent, leaf, directoryFlags)
        guard descriptor >= 0 else { throw FolderRefusal.staleRoot }
        do {
            let status = try info(descriptor)
            guard status.st_uid == geteuid(), Identity(status) == expected,
                status.st_dev == (try info(parent)).st_dev else { throw FolderRefusal.staleRoot }
            try requirePath(descriptor, path)
            return descriptor
        } catch {
            close(descriptor)
            throw error
        }
    }

    private static func withAnchors<T>(createSupport: Bool, _ work: (Int32, Int32, String) throws -> T) throws -> T {
        let systemHome = NSHomeDirectory()
        // Only recognize Darwin's fixed preboot aliases for the OS-provided container path.
        let home = systemHome.hasPrefix("/var/") || systemHome.hasPrefix("/tmp/") ? "/private" + systemHome : systemHome
        let parts = home.dropFirst().split(separator: "/", omittingEmptySubsequences: false)
        guard home.hasPrefix("/"), parts.allSatisfy({ !$0.isEmpty && $0 != "." && $0 != ".." }) else {
            throw FolderRefusal.noncanonical
        }
        var anchor = try checked(open("/", directoryFlags))
        defer { close(anchor) }
        for part in parts {
            let child = try checked(openat(anchor, String(part), directoryFlags))
            close(anchor)
            anchor = child
        }
        try requirePath(anchor, home)
        let documents = try checked(openat(anchor, "Documents", directoryFlags))
        defer { close(documents) }
        let library = try checked(openat(anchor, "Library", directoryFlags))
        defer { close(library) }
        if createSupport && mkdirat(library, "Application Support", 0o700) != 0 && errno != EEXIST {
            throw FolderRefusal.io(errno)
        }
        let support = try checked(openat(library, "Application Support", directoryFlags))
        defer { close(support) }
        let status = try info(support)
        guard status.st_uid == geteuid(), status.st_mode & 0o022 == 0 else { throw FolderRefusal.unsafeState }
        try requirePath(documents, home + "/Documents")
        try requirePath(support, home + "/Library/Application Support")
        return try work(documents, support, home + "/Documents/" + leaf)
    }

    private static func load(_ support: Int32) throws -> Record? {
        let descriptor = openat(support, recordName, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC)
        if descriptor < 0 && errno == ENOENT { return nil }
        _ = try checked(descriptor)
        let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
        let status = try info(descriptor)
        guard status.st_mode & S_IFMT == S_IFREG, status.st_mode & 0o077 == 0,
            status.st_uid == geteuid(), status.st_nlink == 1, (1...recordLimit).contains(Int(status.st_size)),
            let bytes = try file.read(upToCount: recordLimit + 1), bytes.count == status.st_size,
            let record = try? JSONDecoder().decode(Record.self, from: bytes), record.version == 1
        else { throw FolderRefusal.unsafeState }
        return record
    }

    private static func save(_ support: Int32, _ record: Record) throws {
        let temporary = "record-\(record.handle.uuidString).pending"
        let descriptor = try checked(openat(support, temporary, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0o600))
        defer { _ = unlinkat(support, temporary, 0) }
        let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
        try file.write(contentsOf: JSONEncoder().encode(record))
        try file.synchronize()
        try file.close()
        _ = try checked(renameatx_np(support, temporary, support, recordName, UInt32(RENAME_EXCL)))
        _ = try checked(fsync(support))
    }
}
