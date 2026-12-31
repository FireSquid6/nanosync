import Darwin

@main
struct Probe {
    static func main() {
        nanosync_sync_crypto_blood_thread_enter()
        let vectors = nanosync_ios_sync_proof()
        let trap = nanosync_sync_crypto_blood_last_trap_code()
        nanosync_sync_crypto_blood_thread_leave()
        guard trap == 0 else { exit(10) }
        guard vectors == 4 else { exit(vectors == 0 ? 11 : vectors) }
        guard digestAndCompare() else { exit(5) }
        guard emptyAndLimit() else { exit(6) }
        guard gcmRejections() else { exit(7) }
        guard gcmLimit() else { exit(8) }
        print("iOS sync crypto proof passed")
    }

    private static func digestAndCompare() -> Bool {
        withUnsafeTemporaryAllocation(of: UInt8.self, capacity: 32) { bytes in
            bytes.initialize(repeating: 0xa5)
            let output = bytes.baseAddress!
            let context = syncDigestBegin()
            defer { syncDigestFree(context) }
            guard syncDigest(nil, 1, output, 32) == 0,
                  syncDigest(UnsafeRawPointer(bitPattern: -8), 16, output, 32) == 0,
                  syncDigest(output, -1, output, 32) == 0,
                  syncDigest(output, 32, nil, 32) == 0,
                  syncDigestFinal(context, output, 31) == 0,
                  syncDigestUpdate(context, nil, 1) == 0,
                  bytes.allSatisfy({ $0 == 0xa5 }) else { return false }
            guard syncDigestUpdate(context, output, 32) == 1,
                  syncDigestFinal(context, output, 32) == 1,
                  syncDigestFinal(context, output, 32) == 0 else { return false }
            let other = output.advanced(by: 1)
            output[0] = 0x11
            other[0] = 0x12
            other[1] = 0x11
            return syncCompare(nil, 0, nil, 0, 0) == 0 &&
                syncCompare(output, 2, output, 2, 2) == 0 &&
                syncCompare(output, 2, other, 2, 1) != 0 &&
                syncCompare(output, 2, other.advanced(by: 1), 1, 1) == 0 &&
                syncCompare(output, 1, other, 2, 2) != 0 &&
                syncCompare(output, 2, other, 1, 2) != 0 &&
                syncCompare(output, 2, output, 2, -1) != 0 &&
                syncCompare(nil, 1, output, 2, 0) != 0
        }
    }

    private static func emptyAndLimit() -> Bool {
        withUnsafeTemporaryAllocation(of: UInt8.self, capacity: 32_769 + 32 + 1) { bytes in
            bytes.initialize(repeating: 0xa5)
            let info = bytes.baseAddress!
            let output = info.advanced(by: 32_769)
            let result = bytes.dropLast().suffix(32)
            guard syncHmac(nil, 0, nil, 0, output, 31) == 0,
                  syncHmac(nil, 1, nil, 0, output, 32) == 0,
                  syncHkdf(info, 1, nil, 1, nil, 0, output, 32) == 0,
                  syncHkdf(info, 1, nil, 0, info, Int(Int32.max) + 1, output, 32) == 0,
                  result.allSatisfy({ $0 == 0xa5 }) else { return false }
            guard syncHkdf(info, 1, nil, 0, info, 32_769, output, 32) == 0,
                  result.allSatisfy({ $0 == 0 }), output[-1] == 0xa5, output[32] == 0xa5 else { return false }
            guard syncHmac(nil, 0, nil, 0, output, 32) == 1,
                  result.elementsEqual([0xb6, 0x13, 0x67, 0x9a, 0x08, 0x14, 0xd9, 0xec,
                                        0x77, 0x2f, 0x95, 0xd7, 0x78, 0xc3, 0x5f, 0xc5,
                                        0xff, 0x16, 0x97, 0xc4, 0x93, 0x71, 0x56, 0x53,
                                        0xc6, 0xc7, 0x12, 0x14, 0x42, 0x92, 0xc5, 0xad]),
                  syncHkdf(nil, 0, nil, 0, nil, 0, output, 32) == 1,
                  result.elementsEqual([0xeb, 0x70, 0xf0, 0x1d, 0xed, 0xe9, 0xaf, 0xaf,
                                        0xa4, 0x49, 0xee, 0xe1, 0xb1, 0x28, 0x65, 0x04,
                                        0xe1, 0xf6, 0x23, 0x88, 0xb3, 0xf7, 0xdd, 0x4f,
                                        0x95, 0x66, 0x97, 0xb0, 0xe8, 0x28, 0xfe, 0x18]) else { return false }
            return syncHkdf(info, 1, nil, 0, info, 32_768, output, 32) == 1
        }
    }

    private static func gcmRejections() -> Bool {
        withUnsafeTemporaryAllocation(of: UInt8.self, capacity: 32 + 12 + 1 + 17 + 3) { bytes in
            bytes.initialize(repeating: 0xa5)
            let key = bytes.baseAddress!
            let nonce = key.advanced(by: 32)
            let plaintext = nonce.advanced(by: 12)
            let sealed = plaintext.advanced(by: 1)
            let output = sealed.advanced(by: 18) // Leave one canary on either side.
            guard syncAesGcm(1, key, 32, nonce, 12, nil, 0, plaintext, 1, sealed, 17) == 1,
                  syncAesGcm(0, key, 32, nonce, 12, nil, 0, sealed, 17, output, 1) == 1,
                  output.pointee == plaintext.pointee else { return false }
            output.pointee = 0x55
            guard syncAesGcm(0, key, 32, nonce, 12, nil, 0, sealed, 15, output, 0) == 0 &&
                syncAesGcm(0, key, 32, nonce, 12, nil, 0, sealed, 17, output, 2) == 0 &&
                syncAesGcm(0, key, 32, nonce, 12, nil, 0, sealed, 17, nil, 1) == 0 &&
                syncAesGcm(2, key, 32, nonce, 12, nil, 0, sealed, 17, output, 1) == 0 &&
                syncAesGcm(0, key, 31, nonce, 12, nil, 0, sealed, 17, output, 1) == 0 &&
                syncAesGcm(0, key, 32, nonce, 11, nil, 0, sealed, 17, output, 1) == 0 &&
                syncAesGcm(0, key, 32, nonce, 12, nil, 1, sealed, 17, output, 1) == 0 &&
                syncAesGcm(0, key, 32, nonce, 12, key, Int(Int32.max) + 1, sealed, 17, output, 1) == 0 &&
                output[-1] == 0xa5 && output[0] == 0x55 && output[1] == 0xa5 else { return false }
            sealed[16] ^= 1
            return syncAesGcm(0, key, 32, nonce, 12, nil, 0, sealed, 17, output, 1) == 0 &&
                output[-1] == 0xa5 && output[0] == 0 && output[1] == 0xa5
        }
    }

    private static func gcmLimit() -> Bool {
        let limit = 4_194_304
        let inputSize = limit + 1
        let outputSize = inputSize + 16
        let bytes = UnsafeMutableBufferPointer<UInt8>.allocate(capacity: inputSize + outputSize)
        defer { bytes.deallocate() }
        bytes.initialize(repeating: 0xa5)
        let input = bytes.baseAddress!
        let output = input.advanced(by: inputSize)
        guard syncAesGcm(1, input, 32, input, 12, nil, 0, input, inputSize, output, outputSize) == 0,
              bytes.suffix(outputSize).allSatisfy({ $0 == 0xa5 }) else { return false }
        return syncAesGcm(1, input, 32, input, 12, nil, 0, input, limit, output, outputSize - 1) == 1 &&
            bytes.last == 0xa5
    }
}
