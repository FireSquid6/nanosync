import CryptoKit
import Darwin
import Foundation

private let digestSize = 32
private let nonceSize = 12
private let tagSize = 16
private let chunkSize = 4_194_304 // nanosync_protocol.CHUNK_SIZE
private let hkdfInfoLimit = 32_768 // Pinned desktop OpenSSL EVP_PKEY_HKDF info limit

private func validSpan(_ pointer: UnsafeRawPointer?, _ count: Int) -> Bool {
    guard count >= 0 else { return false }
    guard count != 0 else { return true }
    guard let pointer else { return false }
    return !UInt(bitPattern: pointer).addingReportingOverflow(UInt(count)).overflow
}

private func borrow(_ pointer: UnsafeRawPointer?, _ count: Int) -> UnsafeRawBufferPointer? {
    guard validSpan(pointer, count) else { return nil }
    return UnsafeRawBufferPointer(start: pointer, count: count)
}

private func wipe(_ output: UnsafeMutableRawPointer?, _ count: Int) {
    if let output, count > 0 { _ = memset_s(output, count, 0, count) }
}

private func writeDigest<T: ContiguousBytes>(_ value: T, to output: UnsafeMutableRawPointer) {
    value.withUnsafeBytes { bytes in
        output.copyMemory(from: bytes.baseAddress!, byteCount: digestSize)
    }
}

@_cdecl("nanosync_ios_sync_crypto_digest")
func syncDigest(_ input: UnsafeRawPointer?, _ length: Int,
                _ output: UnsafeMutableRawPointer?, _ capacity: Int) -> Int32 {
    guard capacity == digestSize, let output, validSpan(output, capacity),
          let input = borrow(input, length) else { return 0 }
    writeDigest(SHA256.hash(data: input), to: output)
    return 1
}

private final class DigestContext {
    var hash: SHA256? = SHA256()
}

// One retain per begin; final ends updates but the owner still calls free.
@_cdecl("nanosync_ios_sync_crypto_digest_begin")
func syncDigestBegin() -> UnsafeMutableRawPointer {
    Unmanaged.passRetained(DigestContext()).toOpaque()
}

@_cdecl("nanosync_ios_sync_crypto_digest_update")
func syncDigestUpdate(_ context: UnsafeRawPointer?, _ input: UnsafeRawPointer?, _ length: Int) -> Int32 {
    guard let context, let input = borrow(input, length) else { return 0 }
    let state = Unmanaged<DigestContext>.fromOpaque(context).takeUnretainedValue()
    guard state.hash != nil else { return 0 }
    if !input.isEmpty { state.hash?.update(bufferPointer: input) }
    return 1
}

@_cdecl("nanosync_ios_sync_crypto_digest_final")
func syncDigestFinal(_ context: UnsafeRawPointer?, _ output: UnsafeMutableRawPointer?, _ capacity: Int) -> Int32 {
    guard let context, capacity == digestSize, let output, validSpan(output, capacity) else { return 0 }
    let state = Unmanaged<DigestContext>.fromOpaque(context).takeUnretainedValue()
    guard let digest = state.hash?.finalize() else { return 0 }
    state.hash = nil
    writeDigest(digest, to: output)
    return 1
}

@_cdecl("nanosync_ios_sync_crypto_digest_free")
func syncDigestFree(_ context: UnsafeRawPointer?) {
    if let context { Unmanaged<DigestContext>.fromOpaque(context).release() }
}

@_cdecl("nanosync_ios_sync_crypto_hmac")
func syncHmac(_ key: UnsafeRawPointer?, _ keyLength: Int, _ input: UnsafeRawPointer?, _ length: Int,
              _ output: UnsafeMutableRawPointer?, _ capacity: Int) -> Int32 {
    guard capacity == digestSize, let output, validSpan(output, capacity),
          let key = borrow(key, keyLength), let input = borrow(input, length) else { return 0 }
    writeDigest(HMAC<SHA256>.authenticationCode(for: input, using: SymmetricKey(data: key)), to: output)
    return 1
}

@_cdecl("nanosync_ios_sync_crypto_hkdf")
func syncHkdf(_ key: UnsafeRawPointer?, _ keyLength: Int, _ salt: UnsafeRawPointer?, _ saltLength: Int,
              _ info: UnsafeRawPointer?, _ infoLength: Int, _ output: UnsafeMutableRawPointer?, _ capacity: Int) -> Int32 {
    guard capacity == digestSize, let output, validSpan(output, capacity),
          keyLength <= Int32.max, saltLength <= Int32.max, infoLength <= Int32.max,
          let key = borrow(key, keyLength), let salt = borrow(salt, saltLength),
          let info = borrow(info, infoLength) else { return 0 }
    guard infoLength <= hkdfInfoLimit else {
        wipe(output, capacity)
        return 0
    }
    let derived = HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: key),
                                         salt: salt, info: info, outputByteCount: digestSize)
    writeDigest(derived, to: output)
    return 1
}

@_cdecl("nanosync_ios_sync_crypto_compare")
func syncCompare(_ left: UnsafeRawPointer?, _ leftLength: Int, _ right: UnsafeRawPointer?, _ rightLength: Int,
                 _ length: Int) -> Int32 {
    guard length >= 0, length <= leftLength, length <= rightLength,
          validSpan(left, leftLength), validSpan(right, rightLength) else { return 1 }
    if length == 0 { return 0 }
    guard let left, let right else { return 1 }
    return timingsafe_bcmp(left, right, length)
}

@_cdecl("nanosync_ios_sync_crypto_aes_gcm")
func syncAesGcm(_ encrypt: Int32, _ key: UnsafeRawPointer?, _ keyLength: Int,
                _ nonce: UnsafeRawPointer?, _ nonceLength: Int, _ aad: UnsafeRawPointer?, _ aadLength: Int,
                _ input: UnsafeRawPointer?, _ inputLength: Int, _ output: UnsafeMutableRawPointer?, _ capacity: Int) -> Int32 {
    guard encrypt == 0 || encrypt == 1, keyLength == digestSize, nonceLength == nonceSize,
          aadLength <= Int32.max, (0...(chunkSize + tagSize)).contains(inputLength) else { return 0 }
    let payload = encrypt == 1 ? inputLength : inputLength - tagSize
    guard (0...chunkSize).contains(payload), capacity == (encrypt == 1 ? payload + tagSize : payload),
          validSpan(output, capacity), let input = borrow(input, inputLength),
          let key = borrow(key, keyLength), let nonce = borrow(nonce, nonceLength),
          let aad = borrow(aad, aadLength) else { return 0 }
    var published = false
    defer { if !published { wipe(output, capacity) } }
    do {
        let iv = try AES.GCM.Nonce(data: nonce)
        let symmetricKey = SymmetricKey(data: key)
        if encrypt == 1 {
            guard let output else { return 0 }
            let box = try AES.GCM.seal(input, using: symmetricKey, nonce: iv, authenticating: aad)
            box.ciphertext.copyBytes(to: output.assumingMemoryBound(to: UInt8.self), count: payload)
            box.tag.copyBytes(to: output.advanced(by: payload).assumingMemoryBound(to: UInt8.self), count: tagSize)
        } else {
            let box = try AES.GCM.SealedBox(nonce: iv,
                ciphertext: UnsafeRawBufferPointer(rebasing: input[..<payload]),
                tag: UnsafeRawBufferPointer(rebasing: input[payload...]))
            var plaintext = try AES.GCM.open(box, using: symmetricKey, authenticating: aad)
            let copied = plaintext.withUnsafeMutableBytes { (bytes: UnsafeMutableRawBufferPointer) in
                defer { wipe(bytes.baseAddress, bytes.count) }
                guard bytes.count == payload else { return false }
                if payload == 0 { return true }
                guard let source = bytes.baseAddress, let output else { return false }
                output.copyMemory(from: source, byteCount: payload)
                return true
            }
            guard copied else { return 0 }
        }
        published = true
        return 1
    } catch {
        return 0
    }
}
