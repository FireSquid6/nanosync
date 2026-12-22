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
        app.staticTexts["Simulator"].tap()
        let detail = app.navigationBars["Simulator"]
        XCTAssertTrue(detail.exists)
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Conflict:'")).firstMatch.exists)
        XCTAssertTrue(app.buttons["Resume"].exists)
        detail.buttons["Sync now"].tap()
        XCTAssertTrue(app.buttons["Resume"].exists)
        app.buttons["Resume"].tap()
        XCTAssertTrue(app.buttons["Pause"].exists)
        XCTAssertFalse(app.staticTexts["Paused · manual sync available"].exists)

        detail.buttons.firstMatch.tap()
        app.buttons["Settings"].tap()
        XCTAssertTrue(app.navigationBars["Settings"].exists)
        let pinnedID = try XCTUnwrap(ProcessInfo.processInfo.environment["NANOSYNC_PINNED_VAULT"])
        try app.open(XCTUnwrap(URL(string: "\(identifier)://vault/\(pinnedID)")))
        XCTAssertTrue(detail.exists)
        let unpin = app.buttons["Unpin from widget"]
        if !unpin.isHittable { app.swipeUp() }
        XCTAssertTrue(unpin.isHittable)
        unpin.tap()
        app.buttons["Pin to widget"].tap()
        XCTAssertTrue(unpin.exists)

        let disconnect = app.buttons["Disconnect vault"]
        if !disconnect.isHittable { app.swipeUp() }
        disconnect.tap()
        let confirmation = app.alerts["Disconnect?"]
        XCTAssertTrue(confirmation.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Local files stay.'")).firstMatch.exists)
        confirmation.buttons["Cancel"].tap()
        XCTAssertTrue(detail.exists)
    }

    @MainActor
    func testOnboardingAndOriginValidation() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        app.alerts["Use cellular data?"].buttons["Wi-Fi only"].tap()
        app.buttons["Add server"].tap()
        let origin = app.textFields["Server URL"]
        origin.tap()
        origin.typeText("http://127.0.0.1:8080")
        let password = app.secureTextFields["Owner password"]
        password.tap()
        password.typeText("fixture")
        app.navigationBars["Add server"].buttons["Enroll"].tap()
        let warning = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'HTTPS required'"))
        XCTAssertTrue(warning.firstMatch.exists)
        app.navigationBars["Add server"].buttons["Cancel"].tap()
        app.terminate()
        app.launch()
        XCTAssertFalse(app.alerts["Use cellular data?"].exists)
        app.buttons["Settings"].tap()
        XCTAssertEqual(app.switches["Allow cellular by default"].value as? String, "0")
        let insecureHTTP = app.switches["Allow insecure local HTTP"]
        insecureHTTP.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)).tap()
        let warningAlert = app.alerts["Allow insecure HTTP?"]
        XCTAssertTrue(warningAlert.exists, app.debugDescription)
        XCTAssertTrue(warningAlert.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'HTTP exposes'")).firstMatch.exists)
        warningAlert.buttons["Cancel"].tap()
        XCTAssertEqual(insecureHTTP.value as? String, "0")
    }
}
