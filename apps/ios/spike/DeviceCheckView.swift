import SwiftUI

struct DeviceCheckView: View {
    @State private var filesStatus = "No sample file prepared."
    @State private var origin = ""
    @State private var networkStatus = "Not checked."
    @State private var checkingNetwork = false
    private let fixture = VaultFixture(documents: .documentsDirectory)

    var body: some View {
        NavigationStack {
            Form {
                Section("Edit a vault file in place") {
                    Text("""
                        In Files, open On My iPhone → Nanosync Probe → Probe Vault. In an external text \
                        editor, open edit-me.txt from that folder, append ‘Edited in place’ on its own \
                        line, and save to the same file. Do not export a copy.
                        """)
                    Button("Prepare sample file") { prepareFixture() }
                    Button("Read original path") { verifyEdit() }
                    Text("Optional: replace only the edited sample file, then read it back at the same path.")
                    Button("Replace edited sample and read back") { replaceFixture() }
                    Text(filesStatus)
                }
                Section("LAN HTTPS") {
                    Text("Use your LAN server’s HTTPS origin with a certificate trusted by this iPhone. No credentials are sent.")
                    TextField("https://nanosync.example.com", text: $origin)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .disabled(checkingNetwork)
                        .onChange(of: origin) { networkStatus = "Not checked." }
                    Button("Check server") { startNetworkCheck() }
                        .disabled(checkingNetwork || origin.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    Text(networkStatus)
                }
            }
            .navigationTitle("Device checks")
        }
    }

    private func prepareFixture() {
        do {
            try fixture.prepare()
            filesStatus = "Sample file ready. Existing contents were not overwritten."
        } catch {
            filesStatus = "Could not prepare sample file: \(error.localizedDescription)"
        }
    }

    private func verifyEdit() {
        do {
            filesStatus = try fixture.verifiesEdit()
                ? "Pass: found the edit at the original vault path."
                : "Not verified: the expected line is missing at the original vault path."
        } catch {
            filesStatus = "Could not read original path: \(error.localizedDescription)"
        }
    }

    private func replaceFixture() {
        do {
            filesStatus = try fixture.replaceVerifiedEdit()
                ? "Pass: replaced the edited sample and verified it at the original path."
                : "Pass: the replacement is already verified at the original path. No changes made."
        } catch {
            filesStatus = "Files write check failed: \(error.localizedDescription)"
        }
    }

    private func startNetworkCheck() {
        let input = origin
        checkingNetwork = true
        networkStatus = "Checking…"
        Task {
            defer { checkingNetwork = false }
            do {
                try await LANProbe.check(input)
                networkStatus = "Pass: reached a Nanosync v1 server over trusted HTTPS."
            } catch {
                networkStatus = "HTTPS check failed: \(error.localizedDescription)"
            }
        }
    }
}
