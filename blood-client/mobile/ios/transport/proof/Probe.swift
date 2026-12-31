import Darwin
import Foundation

private func require(_ condition: @autoclosure () -> Bool, _ label: String) {
    guard condition() else {
        FileHandle.standardError.write(Data("FAIL: \(label)\n".utf8))
        exit(1)
    }
}

private func blood(_ base: String, _ scenario: UInt32, _ fd: Int32 = -1) -> Bool {
    let result = Array(base.utf8).withUnsafeBufferPointer {
        nanosync_ios_http_proof($0.baseAddress, $0.count, scenario, fd)
    }
    require(nanosync_transport_blood_last_trap_code() == 0, "Blood trap")
    return result == 1
}

@main
struct Probe {
    static func main() {
        guard CommandLine.arguments.count == 3, let port = UInt16(CommandLine.arguments[1]), port != 0 else { exit(2) }
        let signalFIFO = CommandLine.arguments[2]
        let origin = "http://127.0.0.1:\(port)"
        let base = origin + "/sync"
        let completion = DispatchSemaphore(value: 0)
        let production = IOSHTTP(baseURL: "https://example.test")
        require(production != nil && production?.run({ true }) == nil, "main-thread scope must refuse")
        DispatchQueue.global().async {
            #if DEBUG && targetEnvironment(simulator)
            debugProbe(origin: origin, base: base, port: port, signalFIFO: signalFIFO)
            #else
            require(IOSHTTP(baseURL: base, developmentLoopbackPort: port) == nil, "release loopback scope")
            require(production?.run({ blood(base, 11) }) == true, "release Blood loopback rejection")
            print("PASS: release refuses loopback despite opt-in")
            #endif
            completion.signal()
        }
        completion.wait()
    }

    #if DEBUG && targetEnvironment(simulator)
    static func debugProbe(origin: String, base: String, port: UInt16, signalFIFO: String) {
        require(IOSHTTP(baseURL: base) == nil, "loopback requires explicit port opt-in")
        require(blood(base, 14), "unscoped worker rejected")
        guard let transport = IOSHTTP(baseURL: base + "/", developmentLoopbackPort: port) else {
            require(false, "debug scope setup")
            return
        }
        require(transport.run {
            require(blood(base, 0), "canonicalization and registration")
            require(blood(origin + "/other", 10), "path prefix confinement")
            require(blood("https://127.0.0.1:\(port)/sync", 10), "scheme confinement")
            require(blood(origin + "/sync/%2e%2e", 10), "encoded traversal")
            require(blood(origin + "/sync%2Fescape", 10), "encoded separator")
            for suffix in ["..;param", "..%3bparam", "%3f", "%23"] {
                require(blood(base + "/v1/" + suffix, 10), "reject remapped path delimiter")
            }
            let rejected = [
                "http://localhost:\(port)", "http://127.1:\(port)", "http://[::1]:\(port)",
                "http://127.0.0.1:0\(port)", "http://127.0.0.1:0", "http://127.0.0.1",
                "http://user@127.0.0.1:\(port)", base + "?", base + "#", base + "\\escape",
            ]
            for address in rejected { require(blood(address, 11), "exact opted-in IPv4 authority") }
            descriptorProbe(base)
            require(blood(base, 16, 0) && blood(base, 16, 120_001), "deadline input bounds")
            print("PASS: reject out-of-range deadlines without sending")
            let cases: [(UInt32, String)] = [
                (1, "shared get_head"), (2, "shared JSON 401 decoder"), (3, "redirect not followed"),
                (3, "reject wrong JSON MIME"), (4, "declared response limit"), (4, "streamed response limit"),
                (15, "reject non-TLS credential challenge without replay"), (5, "shared JSON POST"),
                (6, "shared frame GET"), (6, "shared frame GET without Content-Length"),
                (7, "reject wrong object MIME"),
                (7, "reject wrong protocol version"), (7, "reject wrong object version"),
                (7, "reject wrong object kind"), (7, "reject wrong checksum header"),
                (7, "reject duplicate checksum header"), (7, "reject duplicate declared object length"),
                (7, "reject wrong declared object length"),
                (7, "reject wrong streamed object length"), (8, "shared frame PUT"),
                (9, "reject invalid upload SHA256 before sending"),
            ]
            for (scenario, label) in cases {
                require(blood(base, scenario), label)
                print("PASS: \(label)")
            }
            return true
        } == true, "scoped worker")
        require(blood(base, 14), "scope cleared after worker returns")
        inFlightCancellation(transport, base: base, signalFIFO: signalFIFO)
    }

    private static func descriptorProbe(_ base: String) {
        var descriptors: [Int32] = [-1, -1]
        require(pipe(&descriptors) == 0, "descriptor fixture setup")
        let reader = descriptors[0], writer = descriptors[1]
        require(blood(base, 12, reader), "inactive cancellation descriptor rejected")
        var signal: UInt8 = 1
        require(write(writer, &signal, 1) == 1, "descriptor signal")
        require(blood(base, 12, reader), "signaled cancellation descriptor rejected")
        require(read(reader, &signal, 1) == 1, "descriptor bytes untouched by adapter")
        require(close(writer) == 0, "fixture writer closed")
        require(blood(base, 13, reader), "closed-peer descriptor rejected")
        require(close(reader) == 0, "fixture reader closed")
        print("PASS: scope/URL policy and borrowed descriptor rejection")
    }

    private static func inFlightCancellation(_ transport: IOSHTTP, base: String, signalFIFO: String) {
        let signalled = DispatchSemaphore(value: 0)
        DispatchQueue.global().async {
            let fifo = open(signalFIFO, O_RDONLY)
            require(fifo >= 0, "fixture signal receiver")
            var event: UInt8 = 0
            require(read(fifo, &event, 1) == 1 && event == 1, "fixture saw in-flight GET")
            require(close(fifo) == 0, "fixture signal receiver closed")
            transport.cancel()
            signalled.signal()
        }
        let outcome = transport.run {
            require(blood(base, 14), "Blood receives cancellation, not response")
            return true
        }
        signalled.wait()
        require(outcome == nil && transport.run({ true }) == nil, "cancelled result and reuse refused")
        print("PASS: event-driven in-flight cancellation and no result publication")
    }
    #endif
}
