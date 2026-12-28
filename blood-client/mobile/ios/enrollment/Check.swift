import Darwin
import SwiftUI

@main
struct EnrollmentCheck: App {
    var body: some Scene {
        WindowGroup {
            Color.clear.task {
                do {
                    try await Self.check()
                    exit(0)
                } catch let failure as EnrollmentFailure {
                    print("FAIL: unexpected enrollment failure (\(failure))")
                    exit(1)
                } catch {
                    print("FAIL: unexpected check failure")
                    exit(1)
                }
            }
        }
    }

    @MainActor
    private static func check() async throws {
        let args = CommandLine.arguments
        #if DEBUG && targetEnvironment(simulator)
        #if NANOSYNC_VAULT_RECOVERY
        if args.count > 1, ["vault-reject", "vault-recover", "vault-reload"].contains(args[1]) {
            try await vaultCheck(args)
            return
        }
        #endif
        if args.count > 1, args[1] == "live-start" || args[1] == "live-resume" {
            try await liveCheck(args)
            return
        }
        #endif
        guard args.count == 3, let port = UInt16(args[2]), port > 0 else {
            print("FAIL: missing fixture arguments")
            exit(2)
        }
        let origin = "http://127.0.0.1:\(port)"
        for invalid in ["http://localhost:\(port)", "http://127.1:\(port)", "http://127.0.0.1",
                        "http://127.0.0.1.example.test:\(port)", "http://127.0.0.1:0\(port)",
                        "https://user:pass@example.test", "https://example.test/v1/auth/password",
                        "https://example.test:65536", "https://example.test:", "https://example.test?query",
                        "https://example.test/#fragment", "https://example.test\\@other.test",
                        "https://%65xample.test", origin + "/", origin + "?", origin + "#"] {
            try rejectsOrigin(invalid, port: port)
        }
        try rejectsOrigin(origin, port: nil)
        try rejectsOrigin(origin, port: port == 1 ? 2 : 1)
        _ = try EnrollmentWorker(origin: "HTTPS://Example.TEST:443/")
        _ = try EnrollmentWorker(origin: "https://[::1]:8443")

        switch args[1] {
        case "release":
            try rejectsOrigin(origin, port: port)
            print("PASS: release refused opted-in HTTP; invalid origins refused")
        case "start":
            let worker = try EnrollmentWorker(origin: origin, developmentLoopbackPort: port)
            await expect(.noRecord, "missing record") { try await worker.resume() }
            let password = "fixture-\u{00A3}"
            for failure in [EnrollmentFailure.http(202), .invalidReply, .invalidReply, .invalidReply, .redirect] {
                await expect(failure, "start") { try await worker.start(password: password, deviceName: "iOS fixture") }
            }
            _ = try await worker.start(password: password, deviceName: "iOS fixture")
            print("FAIL: start process was not terminated at the POST barrier")
            exit(1)
        case "resume":
            let worker = try EnrollmentWorker(origin: origin, developmentLoopbackPort: port)
            let other = port == 1 ? UInt16(2) : 1
            let wrongOrigin = try EnrollmentWorker(origin: "http://127.0.0.1:\(other)", developmentLoopbackPort: other)
            await expect(.noRecord, "wrong origin") { try await wrongOrigin.resume() }
            await expect(.alreadyRecorded, "duplicate start") {
                try await worker.start(password: "unused", deviceName: "unused")
            }
            for failure in [EnrollmentFailure.network, .invalidReply, .invalidReply, .invalidReply, .invalidReply,
                            .redirect, .bodySize, .bodySize, .invalidReply, .http(401)] {
                await expect(failure, "resume reply checks") { try await worker.resume() }
            }
            guard try await worker.resume().status == .pending else { exit(1) }
            print("PASS: fresh process resumed via Keychain without password; validated pending reply")
        default:
            exit(2)
        }
    }

    #if DEBUG && targetEnvironment(simulator)
    @MainActor
    private static func liveCheck(_ args: [String]) async throws {
        let starting = args[1] == "live-start"
        #if NANOSYNC_VAULT_RECOVERY
        let validCount = args.count == (starting ? 3 : 4) || (starting && args.count == 4)
        #else
        let validCount = args.count == (starting ? 3 : 4)
        #endif
        guard validCount else { throw EnrollmentFailure.input }
        let worker = try loopbackWorker(args[2])
        if starting {
            let receipt = try await worker.start(password: takePassword(), deviceName: "iOS fixture")
            guard receipt.status == .pending else { throw EnrollmentFailure.invalidReply }
            #if NANOSYNC_VAULT_RECOVERY
            if args.count == 4 { try await rejectRecovery(worker, vault: args[3], pending: true) }
            #endif
            print("PENDING \(receipt.deviceID.uuidString.lowercased())")
            return
        }
        let expected = args[3]
        guard expected.wholeMatch(of: /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/)
                != nil else { throw EnrollmentFailure.input }
        let receipt = try await worker.resume()
        guard receipt.status == .approved, receipt.deviceID.uuidString.lowercased() == expected else {
            throw EnrollmentFailure.invalidReply
        }
        print("APPROVED \(expected)")
    }

    private static func loopbackWorker(_ input: String) throws -> EnrollmentWorker {
        guard let port = UInt16(input), port > 0, input == String(port) else { throw EnrollmentFailure.input }
        return try EnrollmentWorker(origin: "http://127.0.0.1:\(port)", developmentLoopbackPort: port)
    }

    #if NANOSYNC_VAULT_RECOVERY
    private static func vaultCheck(_ args: [String]) async throws {
        guard args.count == 4 else { throw EnrollmentFailure.input }
        let worker = try loopbackWorker(args[2])
        let vault = args[3]
        switch args[1] {
        case "vault-reject":
            try await rejectRecovery(worker, vault: vault, pending: false)
            print("REJECTED \(vault)")
        case "vault-recover":
            guard try !worker.hasRecoveredKey(vault) else { throw VaultRecoveryFailure.invalidKey }
            let limit = Int(NANOSYNC_RECOVERY_DISPLAY_SIZE)
            var recovery = Data(count: limit + 1)
            defer { wipeBytes(&recovery) }
            try consumeInput(".enrollment-check-recovery", sizes: Int64(limit)...Int64(limit)) { fd, size in
                let count = recovery.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) in
                    read(fd, bytes.baseAddress!, bytes.count)
                }
                guard count == size else { throw EnrollmentFailure.input }
            }
            recovery.removeLast()
            try await worker.recoverVault(vault, recovery: recovery)
            print("STORED \(vault)")
        case "vault-reload":
            let otherOrigin = try loopbackWorker(args[2] == "1" ? "2" : "1")
            let otherVault = String(vault.dropLast()) + (vault.last == "0" ? "1" : "0")
            guard try worker.hasRecoveredKey(vault), try !otherOrigin.hasRecoveredKey(vault),
                  try !worker.hasRecoveredKey(otherVault) else { throw VaultRecoveryFailure.invalidKey }
            print("RECOVERED \(vault)")
        default:
            throw EnrollmentFailure.input
        }
    }

    private static func rejectRecovery(_ worker: EnrollmentWorker, vault: String, pending: Bool) async throws {
        // Valid display of the synthetic zero key from the existing ABI check.
        var wrong = Data("aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aajn3-izuq".utf8)
        defer { wipeBytes(&wrong) }
        do {
            try await worker.recoverVault(vault, recovery: wrong)
            throw VaultRecoveryFailure.invalidKey
        } catch EnrollmentFailure.http(401) where pending {
            guard try !worker.hasRecoveredKey(vault) else { throw VaultRecoveryFailure.invalidKey }
        } catch VaultRecoveryFailure.rejected where !pending {
            guard try !worker.hasRecoveredKey(vault) else { throw VaultRecoveryFailure.invalidKey }
        }
    }
    #endif

    private static func takePassword() throws -> String {
        try consumeInput(".enrollment-check-password", sizes: 1...1024) { fd, size in
            let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: false)
            guard let data = try handle.read(upToCount: 1025), data.count == size,
                  !data.contains(0), !data.contains(10), !data.contains(13),
                  let password = String(data: data, encoding: .utf8) else { throw EnrollmentFailure.input }
            return password
        }
    }

    private static func consumeInput<T>(_ name: String, sizes: ClosedRange<Int64>,
                                        body: (Int32, Int) throws -> T) throws -> T {
        let path = NSHomeDirectory() + "/" + name
        let fd = open(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC)
        guard fd >= 0 else { throw EnrollmentFailure.input }
        defer { close(fd) }
        var info = stat()
        guard fstat(fd, &info) == 0, info.st_mode & S_IFMT == S_IFREG,
              info.st_mode & 0o7777 == 0o600, info.st_uid == geteuid(), info.st_nlink == 1,
              sizes.contains(info.st_size) else { throw EnrollmentFailure.input }
        let size = Int(info.st_size)
        guard unlink(path) == 0, fstat(fd, &info) == 0, info.st_nlink == 0 else {
            throw EnrollmentFailure.input
        }
        return try body(fd, size)
    }
    #endif

    @MainActor
    private static func rejectsOrigin(_ origin: String, port: UInt16?) throws {
        do {
            _ = try EnrollmentWorker(origin: origin, developmentLoopbackPort: port)
            print("FAIL: out-of-scope origin was accepted")
            exit(1)
        } catch EnrollmentFailure.origin {}
    }

    @MainActor
    private static func expect(
        _ expected: EnrollmentFailure, _ label: String, _ work: () async throws -> EnrollmentReceipt
    ) async {
        do {
            _ = try await work()
        } catch let actual as EnrollmentFailure {
            if actual == expected { return }
            print("FAIL: \(label): expected \(expected), got \(actual)")
            exit(1)
        } catch {
            print("FAIL: \(label): non-enrollment error")
            exit(1)
        }
        print("FAIL: \(label): unexpectedly succeeded")
        exit(1)
    }
}
