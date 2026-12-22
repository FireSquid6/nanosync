#if SIMULATOR_TEST && targetEnvironment(simulator)
    import Foundation

    extension Client {
        func fixture() async {
            let input = URL.libraryDirectory.appending(component: "fixture.json")
            let report = URL.libraryDirectory.appending(component: "result.json")
            do {
                let args = try object(String(contentsOf: input, encoding: .utf8))
                try FileManager.default.removeItem(at: input)
                if let message { throw Failure(message) }
                let action = args["action"] as! String
                if action == "enroll" {
                    try update {
                        $0.cellular = true
                        $0.allowHTTP = args["allowHTTP"] as? Bool == true
                    }
                    try await enroll(args["origin"] as! String, password: args["password"] as! String, name: "Simulator")
                } else if let server = settings.servers.first {
                    switch action {
                    case "approve": try await resume(server)
                    case "connect", "overlap", "second":
                        let list = try await available(server)
                        guard let remote = list.first(where: { $0.id == args["vaultId"] as? String }) else {
                            throw Failure("No vaults returned")
                        }
                        var root: URL? = URL.documentsDirectory.appending(component: "Fixture")
                        if action == "second" { root = nil }
                        _ = try await connect(server, remote, recovery: args["recovery"] as! String, existing: root)
                    case "disconnect": try disconnect(server.id)
                    default:
                        guard let vault = settings.vaults.first else { throw Failure("No connection") }
                        if action == "pause" {
                            change(vault) {
                                $0.paused = true
                                $0.policy = .wifi
                            }
                        }
                        if action == "resume" {
                            try update {
                                $0.vaults[0].paused = false
                                $0.vaults[0].policy = .inherit
                            }
                        }
                        switch action {
                        case "pin": try update { $0.pinnedVaultID = vault.id }
                        case "once": await sync(vault.id, once: true, override: true)
                        case "wifi": await sync(vault.id, once: true)
                        case "background":
                            try update { $0.vaults[0].background = true }
                            await syncAll(background: true)
                        default: await syncAll()
                        }
                    }
                }
                if let message { throw Failure(message) }
                try JSONEncoder().encode(settings).write(to: report, options: .atomic)
            } catch {
                try? JSONEncoder().encode(["failure": error.localizedDescription]).write(to: report, options: .atomic)
            }
            exit(0)
        }
    }
#endif
