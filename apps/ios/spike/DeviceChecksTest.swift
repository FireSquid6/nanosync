import Foundation

@main
struct DeviceChecksTest {
    static func main() throws {
        let documents = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        try FileManager.default.createDirectory(at: documents, withIntermediateDirectories: false)
        defer { try! FileManager.default.removeItem(at: documents) }
        let fixture = VaultFixture(documents: documents)
        let folder = documents.appending(path: "Probe Vault")
        let original = folder.appending(path: "edit-me.txt")
        let copy = folder.appending(path: "copy.txt")
        let initial = Data("\(VaultFixture.heading)\n".utf8)
        let edited = Data("\(VaultFixture.heading)\n\(VaultFixture.marker)\n".utf8)
        let replaced = edited + Data("Replaced by Nanosync Probe\n".utf8)
        let files = FileManager.default

        try fixture.prepare()
        try edited.write(to: copy)
        try require(!fixture.verifiesEdit(), "An edited copy must not pass")
        try expectFailure { _ = try fixture.replaceVerifiedEdit() }
        try require(Data(contentsOf: original) == initial, "Unedited original must not change")
        try edited.write(to: original, options: .atomic)
        try fixture.prepare()
        try require(fixture.verifiesEdit(), "Preparing again must preserve the edit at the original path")
        try require(fixture.replaceVerifiedEdit(), "The edited fixture should be replaced")
        try require(Data(contentsOf: original) == replaced, "Readback must contain the replacement at the original path")
        let inode = try files.attributesOfItem(atPath: original.path)[.systemFileNumber] as? NSNumber
        try require(!fixture.replaceVerifiedEdit(), "A second press should only read back the replacement")
        let repeatedInode = try files.attributesOfItem(atPath: original.path)[.systemFileNumber] as? NSNumber
        try require(inode != nil && inode == repeatedInode, "A second press must not replace the file again")
        try require(Data(contentsOf: original) == replaced, "Repeated press must preserve the replacement")

        let editedWithCRLF = Data("\(VaultFixture.heading)\r\n\(VaultFixture.marker)".utf8)
        try editedWithCRLF.write(to: original)
        try require(fixture.replaceVerifiedEdit(), "An edit with CRLF and no final newline should pass")
        try require(Data(contentsOf: original) == replaced, "Both accepted edits must yield the same replacement")

        try files.removeItem(at: original)
        try expectFailure { _ = try fixture.verifiesEdit() }
        try expectFailure { _ = try fixture.replaceVerifiedEdit() }
        try require(!files.fileExists(atPath: original.path), "A missing original must not be recreated")
        try files.createSymbolicLink(at: original, withDestinationURL: copy)
        try expectFailure { _ = try fixture.verifiesEdit() }
        try expectFailure { _ = try fixture.replaceVerifiedEdit() }
        try require(files.destinationOfSymbolicLink(atPath: original.path) == copy.path, "The link must not change")
        try require(Data(contentsOf: copy) == edited, "The copied fixture must not change")
        try files.removeItem(at: original)
        try files.createDirectory(at: original, withIntermediateDirectories: false)
        try expectFailure { _ = try fixture.replaceVerifiedEdit() }
        try require(original.resourceValues(forKeys: [.isDirectoryKey]).isDirectory == true, "Directory must not change")
        try files.removeItem(at: original)

        let unexpected = edited + Data("Unrelated notes\n".utf8)
        let invalidUTF8 = Data([0xff])
        let oversized = Data(repeating: 65, count: VaultFixture.maximumBytes + 1)
        for contents in [unexpected, invalidUTF8, oversized] {
            try contents.write(to: original)
            try expectFailure { _ = try fixture.replaceVerifiedEdit() }
            try require(Data(contentsOf: original) == contents, "Unexpected contents must not change")
        }
        try expectFailure { _ = try fixture.verifiesEdit() }

        let movedFolder = documents.appending(path: "Moved Probe Vault")
        try edited.write(to: original)
        try files.moveItem(at: folder, to: movedFolder)
        try expectFailure { _ = try fixture.replaceVerifiedEdit() }
        try files.createSymbolicLink(at: folder, withDestinationURL: movedFolder)
        try expectFailure { _ = try fixture.replaceVerifiedEdit() }
        try require(Data(contentsOf: movedFolder.appending(path: "edit-me.txt")) == edited, "Moved fixture must not change")

        let url = try LANProbe.endpoint(" https://nanosync.local:8443/ ")
        try require(url.absoluteString == "https://nanosync.local:8443/v1/capabilities", "Wrong capabilities URL")
        for invalid in ["http://nanosync.local", "https://user@lan", "https://lan/prefix", "https://lan?x", "https://lan/#x"] {
            try expectFailure { _ = try LANProbe.endpoint(invalid) }
        }
        try LANProbe.validateCapabilities(Data(#"{"protocolVersions":[1],"revisionFormatVersions":[1],"objectFormatVersions":[1]}"#.utf8))
        try expectFailure { try LANProbe.validateCapabilities(Data("<html>Not Nanosync</html>".utf8)) }
        try expectFailure {
            try LANProbe.validateCapabilities(Data(#"{"protocolVersions":[2],"revisionFormatVersions":[1],"objectFormatVersions":[1]}"#.utf8))
        }
        print("Device check fixture and HTTPS validation tests passed.")
    }

    private static func require(_ condition: Bool, _ message: String) throws {
        guard condition else { throw ProbeFailure(message) }
    }

    private static func expectFailure(_ operation: () throws -> Void) throws {
        do { try operation() } catch { return }
        throw ProbeFailure("Expected operation to fail")
    }
}
