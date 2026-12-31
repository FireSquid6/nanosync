import Darwin
import Foundation
import SwiftUI

#if !NANOSYNC_BRIDGE_SYNC
@main
struct OnboardingSyncApp: App {
    var body: some Scene {
        WindowGroup {
            Text("Nanosync onboarding sync proof").task {
                await Onboarding.run()
            }
        }
    }
}
#endif

enum Phase: UInt8 {
    case pending, approved, recovered, published, evicted, downloaded, reopened
}

@MainActor
enum Onboarding {
    #if !NANOSYNC_BRIDGE_SYNC
    static func run() async {
        do {
            let args = Array(CommandLine.arguments.dropFirst())
            guard args.count == 3, let rawPhase = UInt8(args[0]), let phase = Phase(rawValue: rawPhase),
                  String(rawPhase) == args[0], let port = UInt16(args[1]), port > 0, String(port) == args[1],
                  let vault = UUID(uuidString: args[2]), vault.uuidString.lowercased() == args[2] else {
                throw Refusal.input
            }
            let device = try await runPhase(phase, port: port, vault: vault)
            print("PASS phase=\(rawPhase) pid=\(getpid()) device=\(device.uuidString.lowercased())")
            fflush(nil)
            exit(0)
        } catch let error as Refusal {
            print("FAIL \(error)")
        } catch let error as EnrollmentFailure {
            print("FAIL enrollment \(error)")
        } catch let error as VaultRecoveryFailure {
            print("FAIL vault \(error)")
        } catch {
            print("FAIL native")
        }
        fflush(nil)
        exit(1)
    }
    #endif

    static func runPhase(_ phase: Phase, port: UInt16, vault: UUID) async throws -> UUID {
        try await runPhase(phase, port: port, vault: vault, input: .fixture)
    }

    #if NANOSYNC_BRIDGE_SYNC
    static func runNativePhase(_ phase: Phase, port: UInt16, vault: UUID, submitted: String?) async throws -> UUID {
        guard (submitted != nil) == (phase == .pending || phase == .recovered) else { throw Refusal.input }
        return try await runPhase(phase, port: port, vault: vault, input: .native(submitted))
    }
    #endif

    private enum Input {
        case fixture
        #if NANOSYNC_BRIDGE_SYNC
        case native(String?)
        #endif

        @MainActor
        func enroll(_ worker: EnrollmentWorker, home: Int32) async throws -> EnrollmentReceipt {
            switch self {
            case .fixture:
                return try await worker.startProofEnrollment(home: home)
            #if NANOSYNC_BRIDGE_SYNC
            case .native(let password):
                guard let password else { throw Refusal.input }
                return try await worker.start(password: password, deviceName: "iOS onboarding proof")
            #endif
            }
        }

        @MainActor
        func recover(_ worker: EnrollmentWorker, vault: String, home: Int32) async throws {
            switch self {
            case .fixture:
                try await worker.recoverProofVault(vault, home: home)
            #if NANOSYNC_BRIDGE_SYNC
            case .native(let display):
                guard let display, try !worker.hasRecoveredKey(vault) else { throw Refusal.recovery }
                var bytes = Data(display.utf8)
                defer { wipeBytes(&bytes) }
                try await worker.recoverVault(vault, recovery: bytes)
                guard try worker.hasRecoveredKey(vault) else { throw Refusal.recovery }
            #endif
            }
        }
    }

    private static func runPhase(_ phase: Phase, port: UInt16, vault: UUID, input: Input) async throws -> UUID {
        umask(0o077)
        let anchor = try Anchor.open()
        defer { anchor.close() }
        let replica = OnboardingReplica(anchor: anchor, phase: phase, port: port, vault: vault.uuidString.lowercased())
        let worker = try EnrollmentWorker(origin: replica.origin, developmentLoopbackPort: port)
        return try await step(worker, replica, anchor.home, vault, phase, port, input)
    }

    private static func step(_ worker: EnrollmentWorker, _ replica: OnboardingReplica, _ home: Int32,
                             _ vault: UUID, _ phase: Phase, _ port: UInt16, _ input: Input) async throws -> UUID {
        let vaultID = vault.uuidString.lowercased()
        switch phase {
        case .pending:
            let receipt = try await input.enroll(worker, home: home)
            guard receipt.status == .pending else { throw Refusal.input }
            try await worker.checkProofRecoveryRejection(vaultID, pending: true)
            return receipt.deviceID
        case .approved, .recovered:
            let receipt = try await worker.resume()
            guard receipt.status == .approved else { throw Refusal.input }
            if phase == .approved {
                try await worker.checkProofRecoveryRejection(vaultID, pending: false)
            } else {
                try await input.recover(worker, vault: vaultID, home: home)
            }
            return receipt.deviceID
        case .published, .evicted, .downloaded, .reopened:
            let otherPort: UInt16 = port == 1 ? 2 : 1
            let other = try EnrollmentWorker(origin: "http://127.0.0.1:\(otherPort)", developmentLoopbackPort: otherPort)
            let otherVault = vaultID == "00000000-0000-4000-8000-000000000001"
                ? "00000000-0000-4000-8000-000000000002" : "00000000-0000-4000-8000-000000000001"
            guard try !other.hasRecoveredKey(vaultID), try !worker.hasRecoveredKey(otherVault) else {
                throw Refusal.recovery
            }
            return try await worker.syncProofVault(replica)
        }
    }

    #if NANOSYNC_BRIDGE_SYNC
    nonisolated static func readLocalStatus() throws -> [UInt64]? {
        let anchor = try Anchor.open()
        defer { anchor.close() }
        let binding = try JSONDecoder().decode(ProofBinding.self,
            from: privateRead(anchor.library, "onboarding", consume: false))
        guard binding.port != 0, binding.uploader == binding.device else { throw Refusal.input }
        return try OnboardingReplica.withOwnedReplica(anchor, binding) { _, _, journal, journalPath, verify in
            let leaf = "local.sqlite"
            let path = journalPath + "/" + leaf
            let file = try checked(openat(journal, leaf, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC))
            defer { close(file) }
            let identity = Identity(try status(file))
            func verifyJournal() throws {
                var entry = stat()
                _ = try checked(fstatat(journal, leaf, &entry, AT_SYMLINK_NOFOLLOW))
                guard Identity(entry) == identity, entry.st_uid == geteuid(),
                      entry.st_mode & 0o170177 == 0o100000, entry.st_nlink == 1 else { throw Refusal.namespace }
                try verifyPath(file, path)
                try verifyCheckpointed(journal, leaf)
            }
            try verifyJournal()
            let uri = Array((URL(fileURLWithPath: path).absoluteString + "?immutable=1").utf8)
            let vault = bytes(binding.vault), device = bytes(binding.device)
            var report = [UInt8](repeating: 0, count: 24)
            guard nanosync_ios_live_blood_thread_enter() == 0 else { return nil }
            defer { nanosync_ios_live_blood_thread_leave() }
            let result = nanosync_ios_read_status(uri, uri.count, vault, vault.count, device, device.count,
                                                  &report, report.count)
            guard result == 0, nanosync_ios_live_blood_last_trap_code() == 0 else { return nil }
            try verify()
            try verifyJournal()
            return report.withUnsafeBytes { buffer in
                stride(from: 0, to: buffer.count, by: MemoryLayout<UInt64>.size).map { offset in
                    UInt64(littleEndian: buffer.loadUnaligned(fromByteOffset: offset, as: UInt64.self))
                }
            }
        }
    }

    private nonisolated static func verifyCheckpointed(_ journal: Int32, _ leaf: String) throws {
        // SQLite may leave an empty WAL and its SHM index at close. Neither holds unapplied pages.
        for suffix in ["-wal", "-shm", "-journal"] {
            var entry = stat()
            let found = fstatat(journal, leaf + suffix, &entry, AT_SYMLINK_NOFOLLOW)
            if found == -1 && errno == ENOENT { continue }
            guard found == 0, suffix != "-journal", suffix == "-shm" || entry.st_size == 0,
                  entry.st_uid == geteuid(), entry.st_mode & 0o170177 == 0o100000, entry.st_nlink == 1 else {
                throw Refusal.namespace
            }
        }
    }
    #endif
}

private struct Anchor: Sendable {
    let home: Int32
    let library: Int32
    let path: String

    static func open() throws -> Anchor {
        let raw = NSHomeDirectory()
        let path = raw.hasPrefix("/var/") || raw.hasPrefix("/tmp/") ? "/private" + raw : raw
        let home = try openHome(path)
        do {
            let library = try checked(openat(home, "Library", directoryFlags))
            do {
                let libraryPath = path + "/Library"
                try verifyPath(library, libraryPath)
                let info = try status(library)
                guard info.st_uid == geteuid(), info.st_mode & 0o022 == 0 else { throw Refusal.namespace }
                guard flock(library, LOCK_EX | LOCK_NB) == 0 else { throw Refusal.locked }
                try verifyExclusive(home, library)
                return Anchor(home: home, library: library, path: libraryPath)
            } catch {
                Darwin.close(library)
                throw error
            }
        } catch {
            Darwin.close(home)
            throw error
        }
    }

    func close() {
        Darwin.close(library)
        Darwin.close(home)
    }
}

struct OnboardingReplica: Sendable {
    fileprivate let anchor: Anchor
    fileprivate let phase: Phase
    fileprivate let port: UInt16
    let vault: String
    var origin: String { "http://127.0.0.1:\(port)" }

    func run(device: UUID, token: String, master: borrowing Data) throws {
        let library = anchor.library
        guard let vaultID = UUID(uuidString: vault) else { throw Refusal.input }
        if phase == .published {
            try Proof.create(library, "onboarding", device, device, vaultID, port, seed: true)
        }
        let binding = try JSONDecoder().decode(ProofBinding.self, from: privateRead(library, "onboarding", consume: false))
        guard binding.port == port, binding.vault == vaultID, binding.uploader == device, binding.device == device else {
            throw Refusal.input
        }
        try Self.withOwnedReplica(anchor, binding) { root, rootPath, journal, journalPath, verify in
            if phase == .downloaded { try requireAbsent(root) }
            try pass(rootPath: rootPath, journalPath: journalPath, journal: journal, device: device, token: token, master: master)
            try verify()
            if phase == .evicted { try requireAbsent(root) } else { try Proof.verifyFile(root) }
        }
    }

    fileprivate static func withOwnedReplica<T>(_ anchor: Anchor, _ binding: ProofBinding,
        _ body: (Int32, String, Int32, String, () throws -> Void) throws -> T) throws -> T {
        let library = anchor.library
        let slotName = binding.handle.uuidString
        let slot = try checked(openat(library, slotName, directoryFlags))
        defer { close(slot) }
        let root = try checked(openat(slot, "files", directoryFlags))
        defer { close(root) }
        let journal = try checked(openat(slot, "journal", directoryFlags))
        defer { close(journal) }
        let slotPath = anchor.path + "/" + slotName
        let rootPath = slotPath + "/files"
        let journalPath = slotPath + "/journal"
        func verify() throws {
            try verifyDirectory(library, slotName, slot, slotPath, binding.slot)
            try verifyDirectory(slot, "files", root, rootPath, binding.root)
            try verifyDirectory(slot, "journal", journal, journalPath, binding.journal)
            guard binding.slot.device == binding.root.device, binding.root.device == binding.journal.device else {
                throw Refusal.namespace
            }
        }
        try verify()
        return try body(root, rootPath, journal, journalPath, verify)
    }

    private func requireAbsent(_ root: Int32) throws {
        var entry = stat()
        guard fstatat(root, filename, &entry, AT_SYMLINK_NOFOLLOW) == -1, errno == ENOENT else { throw Refusal.bytes }
    }

    private func pass(rootPath: String, journalPath: String, journal: Int32, device: UUID, token: String,
                      master: borrowing Data) throws {
        guard !Thread.isMainThread, let scope = IOSHTTP(baseURL: origin, developmentLoopbackPort: port) else {
            throw Refusal.transport
        }
        let rootBytes = Array(rootPath.utf8), journalBytes = Array(journalPath.utf8), originBytes = Array(origin.utf8)
        let vaultBytes = Array(vault.utf8), deviceBytes = bytes(device)
        var bearer = Data(token.utf8)
        defer { wipeBytes(&bearer) }
        let entered = nanosync_ios_live_blood_thread_enter()
        guard entered == 0 else { throw Refusal.blood(0, entered) }
        defer { nanosync_ios_live_blood_thread_leave() }
        let result = scope.run {
            bearer.withUnsafeBytes { (session: UnsafeRawBufferPointer) in
                master.withUnsafeBytes { (key: UnsafeRawBufferPointer) in
                    let sessionBytes = session.bindMemory(to: UInt8.self)
                    let masterBytes = key.bindMemory(to: UInt8.self)
                    if phase == .evicted || phase == .downloaded {
                        return nanosync_ios_onboarding_hydrate(rootBytes, rootBytes.count, journalBytes, journalBytes.count,
                            originBytes, originBytes.count, sessionBytes.baseAddress, sessionBytes.count,
                            vaultBytes, vaultBytes.count, deviceBytes, deviceBytes.count, masterBytes.baseAddress,
                            masterBytes.count, phase == .downloaded ? 1 : 0)
                    }
                    var ids = [UInt8](repeating: 0, count: 128)
                    return nanosync_ios_live_pass(rootBytes, rootBytes.count, journalBytes, journalBytes.count,
                        originBytes, originBytes.count, sessionBytes.baseAddress, sessionBytes.count,
                        vaultBytes, vaultBytes.count, deviceBytes, deviceBytes.count, deviceBytes, deviceBytes.count,
                        masterBytes.baseAddress, masterBytes.count, journal, phase == .published ? 0 : 2, &ids, ids.count)
                }
            }
        }
        let trap = nanosync_ios_live_blood_last_trap_code()
        guard result == 0, trap == 0 else { throw Refusal.blood(result ?? -1, trap) }
    }
}
