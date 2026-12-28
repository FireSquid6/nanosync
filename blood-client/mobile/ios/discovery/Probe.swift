import Darwin
import Foundation

// Pinned Folders.swift normally gets this type from the UI runtime.
struct HostError: Error {
    let code: String
    init(_ code: String) { self.code = code }
}

@main
struct Probe {
    @MainActor
    static func main() async {
        let arguments = Array(CommandLine.arguments.dropFirst())
        if arguments.count == 2, arguments[0] == "--live-loopback-port" {
            #if DEBUG && targetEnvironment(simulator)
            let portText = arguments[1]
            guard let port = UInt16(portText), port != 0, String(port) == portText else {
                fail("live loopback port must be in 1..65535")
            }
            await verifyLive(port)
            return
            #else
            fail("live loopback requires a debug simulator probe")
            #endif
        }
        guard arguments.count == 1,
              let port = UInt16(arguments[0]), port != 0 else { fail("fixture port") }
        let origin = "http://127.0.0.1:\(port)"
        let path = "/v1/capabilities"
        let endpoint = origin + path
        await rejects("opt-in required", .outsideScope) { try await discoverCapabilities(at: endpoint) }
        #if DEBUG
        let otherPort = port == UInt16.max ? port - 1 : port + 1
        let outsideScope = [
            "https://127.0.0.1:\(port)" + path, "http://localhost:\(port)" + path,
            "http://127.0.0.1" + path, "http://127.0.0.1:\(otherPort)" + path,
            "http://127.0.0.%31:\(port)" + path, "http://[::1]:\(port)" + path,
            origin + "/other", origin + "/v1/%63apabilities", endpoint + "?", endpoint + "#",
            "http://@127.0.0.1:\(port)" + path, origin + "/x/.." + path
        ]
        for candidate in outsideScope {
            await rejects("outside request scope", .outsideScope) {
                try await discoverCapabilities(at: candidate, developmentLoopbackPort: port)
            }
        }
        print("PASS: only exact opted-in loopback capability URL is allowed")

        await rejects("Blood trap", .bloodTrap) { try decodeCapabilityBody(nil, count: 1) }
        await rejects("ordinary Blood rejection after trap", .unsupportedBody) {
            try decodeCapabilityBody(nil, count: 0)
        }
        print("PASS: Blood trap is checked separately from decoder rejection")

        do {
            let objectBytes = try await discoverCapabilities(at: endpoint, developmentLoopbackPort: port)
            guard objectBytes == 4_194_412 else { fail("decoded peer limit") }
        } catch { fail("valid capability") }
        print("PASS: pinned native HTTP GET decoded by Blood")

        for (label, error) in [
            ("non-200", CapabilityDiscoveryError.status(201)),
            ("redirect", .status(302)),
            ("unsupported version", .unsupportedBody),
            ("malformed JSON", .unsupportedBody),
            ("invalid UTF-8", .unsupportedBody),
            ("empty body", .bodySize),
            ("oversize body", .bodySize)
        ] {
            await rejects(label, error) {
                try await discoverCapabilities(at: endpoint, developmentLoopbackPort: port)
            }
            print("PASS: rejected \(label)")
        }
        blood_thread_leave()
        #else
        await rejects("release loopback", .outsideScope) {
            try await discoverCapabilities(at: endpoint, developmentLoopbackPort: port)
        }
        print("PASS: release refuses loopback even with explicit opt-in")
        #endif
    }

    #if DEBUG && targetEnvironment(simulator)
    @MainActor
    private static func verifyLive(_ port: UInt16) async {
        let endpoint = "http://127.0.0.1:\(port)/v1/capabilities"
        defer { blood_thread_leave() }
        do {
            let objectBytes = try await discoverCapabilities(at: endpoint, developmentLoopbackPort: port)
            guard objectBytes == 8_388_608 else { fail("live Blood capability limit must be 8388608") }
        } catch { fail("live capability discovery") }
        print("PASS: live Blood maximumObjectCiphertextBytes=8388608")
    }
    #endif

    @MainActor
    private static func rejects(
        _ label: String, _ expected: CapabilityDiscoveryError, _ operation: @MainActor () async throws -> UInt64
    ) async {
        do {
            _ = try await operation()
            fail(label)
        } catch let error as CapabilityDiscoveryError where error == expected {
            return
        } catch { fail(label) }
    }

    private static func fail(_ label: String) -> Never {
        print("FAIL: \(label)")
        exit(1)
    }
}
