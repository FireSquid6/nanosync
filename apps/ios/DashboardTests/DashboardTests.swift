import XCTest

final class DashboardTests: XCTestCase {
    @MainActor
    func testConnectedDashboard() throws {
        guard let identifier = ProcessInfo.processInfo.environment["NANOSYNC_FIXTURE"] else {
            throw XCTSkip("Run verify.sh for a connected disposable server and vault")
        }
        guard identifier.hasPrefix("org.nanosync.fixture.x") else { return XCTFail("Expected a disposable fixture") }
        continueAfterFailure = false
        let app = XCUIApplication(bundleIdentifier: identifier)
        app.launch()
        defer { app.terminate() }
        XCTAssertTrue(app.staticTexts["Simulator"].exists)
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Conflict:'")).firstMatch.exists)
        XCTAssertTrue(app.buttons["Resume"].exists)
        app.buttons["Sync now"].firstMatch.tap()
        XCTAssertTrue(app.buttons["Resume"].exists)
        app.buttons["Resume"].tap()
        XCTAssertFalse(app.staticTexts["Paused · manual sync available"].exists)
    }

    @MainActor
    func testOnboardingAndOriginValidation() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        app.alerts["Use cellular data?"].buttons["Wi-Fi only"].tap()
        app.buttons["Add server"].tap()
        let origin = app.textFields["https://sync.example.com"]
        origin.tap()
        origin.typeText("http://127.0.0.1:8080")
        let password = app.secureTextFields["Owner password"]
        password.tap()
        password.typeText("fixture")
        app.buttons["Enroll"].tap()
        let warning = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'HTTPS required'"))
        XCTAssertTrue(warning.firstMatch.exists)
        app.buttons["Cancel"].tap()
        app.terminate()
        app.launch()
        XCTAssertFalse(app.alerts["Use cellular data?"].exists)
        XCTAssertEqual(app.switches["Allow cellular by default"].value as? String, "0")
    }
}
