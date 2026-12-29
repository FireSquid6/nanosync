import CryptoKit
import Darwin
import Foundation
import SwiftUI

#if !NANOSYNC_ONBOARDING_SYNC
@main
struct LiveSyncApp: App {
    var body: some Scene {
        WindowGroup {
            Text("Nanosync simulator integration proof").task {
                let report = await Task.detached { Proof.run() }.value
                print(report)
                fflush(nil)
                exit(report.hasPrefix("PASS ") ? 0 : 1)
            }
        }
    }
}

#endif

let directoryFlags = O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC
let filename = "Étage.bin"
private let size = 4_206_649
private let digest = "a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567"

enum Refusal: Error {
    case input, namespace, locked, bytes, recovery, transport, io(Int32), anchor(Int, Int32), blood(Int32, Int32)
}

struct Identity: Codable, Equatable {
    let device: Int32
    let inode: UInt64
    let born: Int
    let nanos: Int

    init(_ info: stat) {
        device = info.st_dev
        inode = info.st_ino
        born = info.st_birthtimespec.tv_sec
        nanos = info.st_birthtimespec.tv_nsec
    }
}

#if !NANOSYNC_ONBOARDING_SYNC
private struct Credential: Codable {
    let device: UUID
    let token: String
}

private struct Bootstrap: Decodable {
    let vault: UUID
    let writer: Credential
    let reader: Credential
    var recovery: Data
    let wrap: Data
}
#endif

struct ProofBinding: Codable {
    let handle: UUID
    let slot: Identity
    let root: Identity
    let journal: Identity
    let port: UInt16
    let vault: UUID
    let uploader: UUID
    let device: UUID
}

enum Proof {
    #if !NANOSYNC_ONBOARDING_SYNC
    static func run() -> String {
        do {
            let args = Array(CommandLine.arguments.dropFirst())
            guard args.count == 2, let phase = UInt8(args[0]), phase <= 9,
                let port = UInt16(args[1]), port > 0 else { throw Refusal.input }
            umask(0o077)
            let raw = NSHomeDirectory()
            let homePath = raw.hasPrefix("/var/") || raw.hasPrefix("/tmp/") ? "/private" + raw : raw
            let home = try openHome(homePath)
            defer { close(home) }
            let library = try checked(openat(home, "Library", directoryFlags))
            defer { close(library) }
            let libraryPath = homePath + "/Library"
            try verifyPath(library, libraryPath)
            let info = try status(library)
            guard info.st_uid == geteuid(), info.st_mode & 0o022 == 0 else { throw Refusal.namespace }
            // The existing private anchor is locked before creating any proof state or consuming input.
            guard flock(library, LOCK_EX | LOCK_NB) == 0 else { throw Refusal.locked }
            defer { flock(library, LOCK_UN) }
            try verifyExclusive(home, library)
            var fixture = try readBootstrap(home)
            defer { wipe(&fixture.recovery) }
            var master = try unlock(fixture)
            defer { wipe(&master) }
            if phase == 0 {
                try create(library, "writer", fixture.writer.device, fixture.writer.device, fixture.vault, port, seed: true)
                try create(library, "reader", fixture.reader.device, fixture.writer.device, fixture.vault, port, seed: false)
            }
            if phase >= 3 {
                if phase == 3 || phase == 5 || phase == 7 || phase == 8 {
                    _ = try sync(library, libraryPath, fixture, master, port, phase, writer: false)
                }
                if phase != 5 {
                    _ = try sync(library, libraryPath, fixture, master, port, phase, writer: true)
                }
                return "PASS scenario=\(phase) pid=\(getpid())"
            }
            let first = try sync(library, libraryPath, fixture, master, port, phase, writer: phase == 0)
            if phase == 2 {
                let second = try sync(library, libraryPath, fixture, master, port, phase, writer: true)
                guard first == second else { throw Refusal.bytes }
            }
            return "PASS phase=\(phase) pid=\(getpid()) chunks=\(first) sha256=\(digest)"
        } catch let error as Refusal {
            return "FAIL \(error)"
        } catch {
            // Never describe arbitrary Foundation errors from the private bootstrap.
            return "FAIL native"
        }
    }

    private static func readBootstrap(_ home: Int32) throws -> Bootstrap {
        var input = try privateRead(home, ".live-sync-bootstrap", consume: true)
        defer { wipe(&input) }
        return try JSONDecoder().decode(Bootstrap.self, from: input)
    }

    private static func unlock(_ fixture: Bootstrap) throws -> Data {
        guard fixture.writer.device != fixture.reader.device, fixture.recovery.count == 70,
              (1...4096).contains(fixture.wrap.count) else { throw Refusal.input }
        let vault = bytes(fixture.vault)
        var master = Data(count: 32)
        let wrap = [UInt8](fixture.wrap)
        let unlocked = master.withUnsafeMutableBytes { key in
            fixture.recovery.withUnsafeBytes { recovery in
                nanosync_ios_recovery_unlock(recovery.bindMemory(to: UInt8.self).baseAddress, recovery.count,
                    wrap, wrap.count, vault, vault.count, key.bindMemory(to: UInt8.self).baseAddress, key.count)
            }
        }
        guard unlocked == NANOSYNC_RECOVERY_UNLOCKED else {
            wipe(&master)
            throw Refusal.recovery
        }
        return master
    }
    #endif

    static func create(_ library: Int32, _ record: String, _ device: UUID, _ uploader: UUID, _ vault: UUID,
                       _ port: UInt16, seed: Bool) throws {
        let handle = UUID()
        let slot = try makeDirectory(library, handle.uuidString)
        defer { close(slot) }
        let root = try makeDirectory(slot, "files")
        defer { close(root) }
        let journal = try makeDirectory(slot, "journal")
        defer { close(journal) }
        if seed {
            let payload = Data((0..<size).map { UInt8(truncatingIfNeeded: $0 * 31 + $0 / 251) })
            try privateWrite(root, filename, payload)
        }
        let binding = try ProofBinding(handle: handle, slot: Identity(status(slot)), root: Identity(status(root)),
                                       journal: Identity(status(journal)), port: port, vault: vault,
                                       uploader: uploader, device: device)
        try privateWrite(library, record, JSONEncoder().encode(binding))
    }

    #if !NANOSYNC_ONBOARDING_SYNC
    private static func sync(_ library: Int32, _ libraryPath: String, _ fixture: Bootstrap,
                             _ masterKey: borrowing Data, _ port: UInt16, _ phase: UInt8,
                             writer: Bool) throws -> String {
        let record = writer ? "writer" : "reader"
        let credential = writer ? fixture.writer : fixture.reader
        let data = try privateRead(library, record, consume: false)
        let binding = try JSONDecoder().decode(ProofBinding.self, from: data)
        guard binding.port == port, binding.vault == fixture.vault, binding.uploader == fixture.writer.device,
              binding.device == credential.device, credential.token.utf8.count == 43,
              credential.token.wholeMatch(of: /[A-Za-z0-9_-]{43}/) != nil else { throw Refusal.input }
        let slotName = binding.handle.uuidString
        let slot = try checked(openat(library, slotName, directoryFlags))
        defer { close(slot) }
        let root = try checked(openat(slot, "files", directoryFlags))
        defer { close(root) }
        let stage = try checked(openat(slot, "journal", directoryFlags))
        defer { close(stage) }
        let slotPath = libraryPath + "/" + slotName
        let rootPath = slotPath + "/files"
        let stagePath = slotPath + "/journal"
        func verify() throws {
            try verifyDirectory(library, slotName, slot, slotPath, binding.slot)
            try verifyDirectory(slot, "files", root, rootPath, binding.root)
            try verifyDirectory(slot, "journal", stage, stagePath, binding.journal)
            guard binding.root.device == binding.journal.device, binding.slot.device == binding.root.device
                else { throw Refusal.namespace }
        }
        try verify()
        if phase == 3 || phase == 8 {
            try editFile(root, writer: writer)
            if !writer { return "" }
        }
        if phase == 1 {
            var entry = stat()
            guard fstatat(root, filename, &entry, AT_SYMLINK_NOFOLLOW) == -1, errno == ENOENT else {
                throw Refusal.bytes
            }
        }
        let host = "http://127.0.0.1:\(port)"
        guard let scope = IOSHTTP(baseURL: host, developmentLoopbackPort: port) else { throw Refusal.transport }
        let roots = Array(rootPath.utf8)
        let state = Array(stagePath.utf8)
        let origin = Array(host.utf8)
        var token = Array(credential.token.utf8)
        defer { _ = token.withUnsafeMutableBytes { $0.initializeMemory(as: UInt8.self, repeating: 0) } }
        let vault = bytes(binding.vault)
        let device = bytes(binding.device)
        let uploader = bytes(binding.uploader)
        var ids = [UInt8](repeating: 0, count: 128)
        let entered = nanosync_ios_live_blood_thread_enter()
        guard entered == 0 else { throw Refusal.blood(0, entered) }
        defer { nanosync_ios_live_blood_thread_leave() }
        let result = scope.run {
            masterKey.withUnsafeBytes { master in
                if phase >= 3 {
                    return nanosync_ios_live_scenario(roots, roots.count, state, state.count, origin, origin.count,
                        token, token.count, vault, vault.count, device, device.count,
                        master.bindMemory(to: UInt8.self).baseAddress, master.count, stage, phase)
                }
                return nanosync_ios_live_pass(roots, roots.count, state, state.count, origin, origin.count,
                    token, token.count, vault, vault.count, device, device.count, uploader, uploader.count,
                    master.bindMemory(to: UInt8.self).baseAddress, master.count, stage, phase, &ids, ids.count)
            }
        }
        let trap = nanosync_ios_live_blood_last_trap_code()
        guard result == 0, trap == 0 else { throw Refusal.blood(result ?? -1, trap) }
        try verify()
        if phase >= 3 { return "" }
        try verifyFile(root)
        return [ids[..<64], ids[64...]].map { String(decoding: $0, as: UTF8.self) }.joined(separator: ",")
    }

    private static func editFile(_ root: Int32, writer: Bool) throws {
        try verifyFile(root)
        let fd = try checked(openat(root, filename, O_WRONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC))
        let file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        defer { try? file.close() }
        try file.seek(toOffset: 128)
        try file.write(contentsOf: Data(writer ? [0x00, 0xfe, 0x80, 0x01] : [0x00, 0xff, 0x81, 0x02]))
        try file.synchronize()
    }
    #endif

    static func verifyFile(_ root: Int32) throws {
        let descriptor = try checked(openat(root, filename, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC))
        let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
        defer { try? file.close() }
        let info = try status(descriptor)
        guard info.st_mode & S_IFMT == S_IFREG, info.st_mode & 0o100 == 0, info.st_uid == geteuid(),
              info.st_nlink == 1, info.st_size == size, let bytes = try file.read(upToCount: size + 1),
              bytes.count == size, SHA256.hash(data: bytes).map({ String(format: "%02x", $0) }).joined() == digest
        else { throw Refusal.bytes }
    }
}

#if !NANOSYNC_ONBOARDING_SYNC
@_cdecl("nanosync_ios_live_advance_checkpoint")
func advanceCheckpoint(_ payload: UnsafePointer<UInt8>, _ length: Int, _ phase: UInt8) {
    let digest = SHA256.hash(data: UnsafeRawBufferPointer(start: payload, count: length))
    let hash = digest.map { String(format: "%02x", $0) }.joined()
    let marker = phase == 8 ? "POST_ACCEPT" : "ADVANCE"
    print("\(marker) phase=\(phase) pid=\(getpid()) sha256=\(hash)")
    fflush(nil)
    if phase == 8 {
        while true { _ = pause() }
    }
    if phase == 3 {
        kill(getpid(), SIGKILL)
        _exit(99)
    }
}

private func wipe(_ data: inout Data) { data.resetBytes(in: 0..<data.count) }
#endif

func bytes(_ uuid: UUID) -> [UInt8] { Array(uuid.uuidString.lowercased().utf8) }

func checked(_ result: Int32) throws -> Int32 {
    guard result >= 0 else { throw Refusal.io(errno) }
    return result
}

func status(_ descriptor: Int32) throws -> stat {
    var info = stat()
    _ = try checked(fstat(descriptor, &info))
    return info
}

func verifyDirectory(_ parent: Int32, _ leaf: String, _ fd: Int32,
                             _ path: String, _ identity: Identity) throws {
    var attached = stat()
    _ = try checked(fstatat(parent, leaf, &attached, AT_SYMLINK_NOFOLLOW))
    let opened = try status(fd)
    for info in [attached, opened] {
        guard info.st_uid == geteuid(), info.st_mode & 0o170077 == 0o040000, Identity(info) == identity else {
            throw Refusal.namespace
        }
    }
    try verifyPath(fd, path)
}

func verifyPath(_ fd: Int32, _ expected: String) throws {
    var buffer = [UInt8](repeating: 0, count: Int(MAXPATHLEN))
    _ = try buffer.withUnsafeMutableBytes { try checked(fcntl(fd, F_GETPATH, $0.baseAddress!)) }
    guard buffer.prefix(while: { $0 != 0 }).elementsEqual(expected.utf8) else { throw Refusal.namespace }
}

func openHome(_ path: String) throws -> Int32 {
    let parts = path.dropFirst().split(separator: "/", omittingEmptySubsequences: false)
    guard path.hasPrefix("/"), parts.allSatisfy({ !$0.isEmpty && $0 != "." && $0 != ".." }) else {
        throw Refusal.namespace
    }
    var anchor = try checked(open("/", directoryFlags))
    do {
        for (depth, part) in parts.enumerated() {
            let child = openat(anchor, String(part), directoryFlags)
            guard child >= 0 else { throw Refusal.anchor(depth, errno) }
            close(anchor)
            anchor = child
        }
        try verifyPath(anchor, path)
        return anchor
    } catch {
        close(anchor)
        throw error
    }
}

func verifyExclusive(_ home: Int32, _ library: Int32) throws {
    let competing = try checked(openat(home, "Library", directoryFlags))
    defer { close(competing) }
    guard Identity(try status(competing)) == Identity(try status(library)),
          flock(competing, LOCK_EX | LOCK_NB) != 0, errno == EWOULDBLOCK else { throw Refusal.locked }
}

private func makeDirectory(_ parent: Int32, _ leaf: String) throws -> Int32 {
    _ = try checked(mkdirat(parent, leaf, 0o700))
    _ = try checked(fsync(parent))
    return try checked(openat(parent, leaf, directoryFlags))
}

func privateRead(_ parent: Int32, _ leaf: String, consume: Bool) throws -> Data {
    let descriptor = try checked(openat(parent, leaf, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC))
    let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
    defer { try? file.close() }
    let info = try status(descriptor)
    guard info.st_uid == geteuid(), info.st_mode & 0o170777 == 0o100600, info.st_nlink == 1,
          (1...8192).contains(info.st_size) else { throw Refusal.input }
    if consume {
        _ = try checked(unlinkat(parent, leaf, 0))
        guard try status(descriptor).st_nlink == 0 else { throw Refusal.input }
    }
    guard let data = try file.read(upToCount: 8193), data.count == info.st_size else { throw Refusal.input }
    return data
}

private func privateWrite(_ parent: Int32, _ leaf: String, _ data: Data) throws {
    let flags = O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC
    let fd = try checked(openat(parent, leaf, flags, 0o600))
    let file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
    defer { try? file.close() }
    try file.write(contentsOf: data)
    try file.synchronize()
    _ = try checked(fsync(parent))
}
