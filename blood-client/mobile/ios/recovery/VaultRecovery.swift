import Darwin
import Foundation
import Security

enum VaultRecoveryFailure: Error, Equatable {
    case rejected, trapped, invalidKey, keyMismatch
}

enum RecoveryEnvelope {
    static func wrap(from body: Data) throws -> Data {
        guard let text = String(data: body, encoding: .utf8),
              let envelope = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any],
              Set(envelope.keys) == ["protocolVersion", "recoveryWrap"],
              let version = envelope["protocolVersion"] as? NSNumber,
              CFGetTypeID(version) != CFBooleanGetTypeID(), version == 1,
              let wrap = envelope["recoveryWrap"] as? [String: Any],
              Set(wrap.keys) == ["version", "algorithm", "nonce", "ciphertext"] else {
            throw EnrollmentFailure.invalidReply
        }
        // Foundation collapses duplicate keys. Valid JSON of this shape has exactly six member colons.
        let members = text.matches(of: /"(?:[^"\\]|\\[\s\S])*"|:/).count(where: { $0.output == ":" })
        guard members == envelope.count + wrap.count else { throw EnrollmentFailure.invalidReply }
        // The ABI checks the exact wrap encoding, version, lengths and authentication.
        return try JSONSerialization.data(withJSONObject: wrap)
    }
}

struct VaultKeychain {
    let service: String
    let account: String
    private static let keySize = Int(NANOSYNC_RECOVERY_MASTER_SIZE)

    func unlock(recovery: borrowing Data, wrap: Data, vault: String) throws {
        let vaultBytes = Array(vault.utf8)
        try withUnsafeTemporaryAllocation(of: UInt8.self, capacity: Self.keySize) { master in
            defer { _ = memset_s(master.baseAddress!, master.count, 0, master.count) }
            let result = recovery.withUnsafeBytes { (display: UnsafeRawBufferPointer) in
                wrap.withUnsafeBytes { (wire: UnsafeRawBufferPointer) in
                    nanosync_ios_recovery_unlock(display.bindMemory(to: UInt8.self).baseAddress, display.count,
                                                wire.bindMemory(to: UInt8.self).baseAddress, wire.count,
                                                vaultBytes, vaultBytes.count, master.baseAddress, master.count)
                }
            }
            guard result == NANOSYNC_RECOVERY_UNLOCKED else {
                throw result == NANOSYNC_RECOVERY_TRAPPED ? VaultRecoveryFailure.trapped : .rejected
            }
            try addOrMatch(UnsafeRawBufferPointer(master))
        }
    }

    func exists() throws -> Bool {
        guard var key = try load() else { return false }
        defer { wipeBytes(&key) }
        guard key.count == Self.keySize else { throw VaultRecoveryFailure.invalidKey }
        return true
    }

    #if NANOSYNC_ONBOARDING_SYNC && DEBUG && targetEnvironment(simulator)
    func runProofReplica(_ replica: OnboardingReplica, device: UUID, token: String) throws {
        guard var key = try load() else { throw EnrollmentFailure.noRecord }
        defer { wipeBytes(&key) }
        guard key.count == Self.keySize else { throw VaultRecoveryFailure.invalidKey }
        try replica.run(device: device, token: token, master: key)
    }
    #endif

    private var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service,
         kSecAttrAccount as String: account,
         kSecAttrSynchronizable as String: false]
    }

    private func addOrMatch(_ master: UnsafeRawBufferPointer) throws {
        var item = query
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        item[kSecValueData as String] = Data(bytesNoCopy: UnsafeMutableRawPointer(mutating: master.baseAddress!),
                                             count: master.count, deallocator: .none)
        let status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecSuccess { return }
        guard status == errSecDuplicateItem, var saved = try load() else { throw EnrollmentFailure.keychain }
        defer { wipeBytes(&saved) }
        guard saved.count == master.count else { throw VaultRecoveryFailure.invalidKey }
        let matches = saved.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
            timingsafe_bcmp(bytes.baseAddress!, master.baseAddress!, master.count) == 0
        }
        guard matches else { throw VaultRecoveryFailure.keyMismatch }
    }

    private func load() throws -> Data? {
        var read = query
        read[kSecReturnData as String] = true
        read[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(read as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let key = result as? Data else { throw EnrollmentFailure.keychain }
        return key
    }
}

func wipeBytes(_ data: inout Data) {
    data.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) in
        if let base = bytes.baseAddress { _ = memset_s(base, bytes.count, 0, bytes.count) }
    }
}
