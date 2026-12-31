import Darwin
import Foundation
import SwiftUI

@main
struct FolderProofApp: App {
    @State private var result = "Checking the shared replica scanner…"

    var body: some Scene {
        WindowGroup {
            Text(result).padding().task {
                result = await Task.detached { FolderProof.result }.value
            }
        }
    }
}

private enum ProofMismatch: Error {
    case failed(String)
}

private enum FolderProof {
    private static let resultPrefix = "SCAN rows=3 paths=[root,docs,docs/Étage.txt] bytes=21 executable=false chunks=1"
    private static let digest = "sha256=da1c79a7d07629ae57dd97b5dfab62b162c57ac147338a5bb27b205b920e7025"
    private static let object = "object=824e2c4eee04e4ee77686fc05498fed2449dd653d893247df97e45d267bed17d"

    static let result = run()

    private static func run() -> String {
        let args = Array(CommandLine.arguments.dropFirst())
        let phase = args.first == "reopen" ? "reopen" : "register"
        let report: String
        do {
            if args == ["register"] {
                try register()
            } else if args == ["reopen"] {
                let binding = try Data(contentsOf: bindingDirectory.appending(path: "selection"))
                guard binding.count == 36 else { throw ProofMismatch.failed("private consumer binding") }
                try reopen(String(decoding: binding, as: UTF8.self))
            } else {
                throw ProofMismatch.failed("arguments")
            }
            let checks = phase == "register" ? "exclusive-create,overlap" :
                "unknown-handle,containment,entry-symlink,non-NFC,missing-root,replaced-root,root-symlink,noncanonical,restored"
            report = "PASS \(phase) pid=\(getpid()) checks=\(checks)\n\(resultPrefix) \(digest) \(object)\n"
        } catch ProofMismatch.failed(let check) {
            report = "FAIL \(phase) check=\(check)\n"
        } catch let error as FolderRefusal {
            report = "FAIL \(phase) authority=\(error)\n"
        } catch {
            let native = error as NSError
            report = "FAIL \(phase) native=\(native.domain):\(native.code)\n"
        }
        let result = URL(fileURLWithPath: NSTemporaryDirectory()).appending(path: "folder-\(phase).txt")
        do {
            try Data(report.utf8).write(to: result, options: .atomic)
        } catch {
            return "FAIL writing result"
        }
        return report.hasPrefix("PASS ") ? "Shared replica scan verified (\(phase))" : report
    }

    // Fixture only: absolute sandbox paths are never passed to the authority or Blood.
    private static var root: URL { URL.documentsDirectory.appending(path: "Nanosync Folder Proof") }

    private static var bindingDirectory: URL { URL.applicationSupportDirectory.appending(path: "folder-proof-consumer") }

    private static func register() throws {
        let files = FileManager.default
        try files.createDirectory(at: root, withIntermediateDirectories: false)
        let sentinel = root.appending(path: "keep.txt")
        let original = Data("existing user data".utf8)
        try original.write(to: sentinel, options: .withoutOverwriting)
        try refuse("exclusive-create", .io(EEXIST)) { _ = try FolderAuthority.register() }
        try require(try Data(contentsOf: sentinel) == original, "existing content")
        try files.removeItem(at: root)
        let handle = try FolderAuthority.register().uuidString
        try refuse("overlap", .alreadyBound) { _ = try FolderAuthority.register() }
        try seed()
        try require(try FolderAuthority.scan(handle: handle) == .verified, "initial exact scan")
        try files.createDirectory(at: bindingDirectory, withIntermediateDirectories: false,
                                  attributes: [.posixPermissions: 0o700])
        try Data(handle.utf8).write(to: bindingDirectory.appending(path: "selection"), options: .atomic)
    }

    private static func seed() throws {
        try FileManager.default.createDirectory(at: root.appending(path: "docs"), withIntermediateDirectories: false)
        // Foundation file URLs can decompose the filename. Seed the exact NFC bytes.
        try writeFixture(root.path + "/docs/Étage.txt", "portable chunk vector")
        try Data("not inventoried".utf8).write(to: root.appending(path: "ignored.txt"), options: .withoutOverwriting)
    }

    private static func writeFixture(_ path: String, _ content: String) throws {
        let descriptor = open(path, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0o600)
        guard descriptor >= 0 else { throw ProofMismatch.failed("create raw filename fixture") }
        let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
        try file.write(contentsOf: Data(content.utf8))
        try file.close()
    }

    private static func reopen(_ handle: String) throws {
        try require(try FolderAuthority.scan(handle: handle) == .verified, "fresh process exact scan")
        try refuse("unknown opaque handle", .invalidHandle) {
            _ = try FolderAuthority.scan(handle: "00000000-0000-0000-0000-000000000000")
        }
        for path in [root.path, root.appending(path: "docs").path, "../Library", URL.documentsDirectory.path] {
            try refuse("containment", .invalidHandle) { _ = try FolderAuthority.scan(handle: path) }
        }

        let files = FileManager.default
        let outside = URL.libraryDirectory.appending(path: "outside.txt")
        try Data("outside private fixture".utf8).write(to: outside, options: .withoutOverwriting)
        let link = root.appending(path: "docs/escape.txt")
        try files.createSymbolicLink(at: link, withDestinationURL: outside)
        try require(try FolderAuthority.scan(handle: handle) == .unsafeEntry, "shared scanner rejects entry symlink")
        try files.removeItem(at: link)
        try require(try Data(contentsOf: outside) == Data("outside private fixture".utf8), "outside content")
        let decomposed = root.path + "/docs/De\u{301}mo.txt"
        try writeFixture(decomposed, "noncanonical filename")
        try require(try FolderAuthority.scan(handle: handle) == .unsafeEntry, "shared scanner rejects non-NFC entry")
        try require(unlink(decomposed) == 0, "remove non-NFC fixture")

        let saved = URL.documentsDirectory.appending(path: "Saved Folder")
        try files.moveItem(at: root, to: saved)
        try refuse("missing root", .staleRoot) { _ = try FolderAuthority.scan(handle: handle) }
        try files.createDirectory(at: root, withIntermediateDirectories: false)
        try seed()
        try refuse("replacement with same content", .staleRoot) { _ = try FolderAuthority.scan(handle: handle) }
        try files.removeItem(at: root)
        try files.createSymbolicLink(at: root, withDestinationURL: saved)
        try refuse("root symlink to original", .staleRoot) { _ = try FolderAuthority.scan(handle: handle) }
        try files.removeItem(at: root)
        let alias = URL.documentsDirectory.appending(path: "nanosync folder proof")
        try files.moveItem(at: saved, to: alias)
        do {
            _ = try FolderAuthority.scan(handle: handle)
            throw ProofMismatch.failed("noncanonical root")
        } catch FolderRefusal.noncanonical {
            // Case-insensitive filesystem: lookup succeeded but the name was not canonical.
        } catch FolderRefusal.staleRoot {
            // Case-sensitive filesystem: the canonical name no longer exists.
        }
        try files.moveItem(at: alias, to: saved)
        try files.moveItem(at: saved, to: root)
        try require(try FolderAuthority.scan(handle: handle) == .verified, "restored exact scan")
    }

    private static func require(_ condition: @autoclosure () throws -> Bool, _ check: String) throws {
        if try !condition() { throw ProofMismatch.failed(check) }
    }

    private static func refuse(_ check: String, _ expected: FolderRefusal, _ action: () throws -> Void) throws {
        do {
            try action()
        } catch let error as FolderRefusal where error == expected {
            return
        }
        throw ProofMismatch.failed(check)
    }
}
