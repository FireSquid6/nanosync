import CryptoKit
import Darwin
import Foundation

private let keySize = 32
private let nonceSize = 12
private let tagSize = 16

private func keyAt(_ bytes: UnsafeRawPointer) -> SymmetricKey {
    SymmetricKey(data: UnsafeRawBufferPointer(start: bytes, count: keySize))
}

@_cdecl("nanosync_native_compare")
func recoveryCompare(_ left: UnsafeRawPointer, _ right: UnsafeRawPointer, _ count: Int) -> Int32 {
    timingsafe_bcmp(left, right, count) == 0 ? 1 : 0
}

@_cdecl("nanosync_native_sha256")
func recoveryDigest(_ input: UnsafeRawPointer, _ count: Int, _ digest: UnsafeMutableRawPointer) -> Int32 {
    var hash = SHA256()
    hash.update(bufferPointer: UnsafeRawBufferPointer(start: input, count: count))
    hash.finalize().withUnsafeBytes { digest.copyMemory(from: $0.baseAddress!, byteCount: keySize) }
    return 1
}

@_cdecl("nanosync_native_hkdf")
func recoveryDerive(
    _ key: UnsafeRawPointer, _ salt: UnsafeRawPointer, _ saltCount: Int,
    _ info: UnsafeRawPointer, _ infoCount: Int, _ derived: UnsafeMutableRawPointer
) -> Int32 {
    let result = HKDF<SHA256>.deriveKey(
        inputKeyMaterial: keyAt(key), salt: Data(bytes: salt, count: saltCount),
        info: Data(bytes: info, count: infoCount), outputByteCount: keySize
    )
    result.withUnsafeBytes { derived.copyMemory(from: $0.baseAddress!, byteCount: keySize) }
    return 1
}

@_cdecl("nanosync_native_seal")
func recoverySeal(
    _ key: UnsafeRawPointer, _ nonce: UnsafeRawPointer, _ aad: UnsafeRawPointer, _ aadCount: Int,
    _ master: UnsafeRawPointer, _ output: UnsafeMutableRawPointer
) -> Int32 {
    do {
        let iv = try AES.GCM.Nonce(data: Data(bytes: nonce, count: nonceSize))
        // The borrowed plaintext remains owned by Blood throughout the synchronous call.
        let plaintext = Data(bytesNoCopy: UnsafeMutableRawPointer(mutating: master),
                             count: keySize, deallocator: .none)
        let sealed = try AES.GCM.seal(plaintext, using: keyAt(key), nonce: iv,
                                      authenticating: Data(bytes: aad, count: aadCount))
        sealed.ciphertext.copyBytes(to: output.assumingMemoryBound(to: UInt8.self), count: keySize)
        sealed.tag.copyBytes(to: output.advanced(by: keySize).assumingMemoryBound(to: UInt8.self), count: tagSize)
        return 1
    } catch {
        return 0
    }
}

@_cdecl("nanosync_native_open")
func recoveryOpen(
    _ key: UnsafeRawPointer, _ nonce: UnsafeRawPointer, _ aad: UnsafeRawPointer, _ aadCount: Int,
    _ ciphertext: UnsafeRawPointer, _ master: UnsafeMutableRawPointer
) -> Int32 {
    do {
        let box = try AES.GCM.SealedBox(
            nonce: AES.GCM.Nonce(data: Data(bytes: nonce, count: nonceSize)),
            ciphertext: Data(bytes: ciphertext, count: keySize),
            tag: Data(bytes: ciphertext.advanced(by: keySize), count: tagSize)
        )
        var plaintext = try AES.GCM.open(box, using: keyAt(key), authenticating: Data(bytes: aad, count: aadCount))
        return plaintext.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) in
            guard let source = bytes.baseAddress else { return 0 }
            defer { _ = memset_s(source, bytes.count, 0, bytes.count) }
            guard bytes.count == keySize else { return 0 }
            master.copyMemory(from: source, byteCount: keySize)
            return 1
        }
    } catch {
        return 0
    }
}
