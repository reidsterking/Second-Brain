// Location for "Don't Forget": where home is (asked once, when you set it) and permission for
import UserNotifications
// leave-home reminders. iOS watches for you leaving; Brain never tracks where you go.
import CoreLocation

@MainActor final class Locator: NSObject, CLLocationManagerDelegate {
    static let shared = Locator()
    private let mgr = CLLocationManager()
    private var authCont: CheckedContinuation<Void, Never>?
    private var locCont: CheckedContinuation<CLLocation, Error>?

    override init() { super.init(); mgr.delegate = self; mgr.desiredAccuracy = kCLLocationAccuracyNearestTenMeters }

    // MARK: Learn when you leave (opt-in, needs "Always")
    // Brain watches the home boundary itself so it can note the *time* you leave (never where you go).
    // That time goes to the web app, which sends the reminder 15 minutes before you usually head out.
    private let learnKey = "brain.learnLeave", itemKey = "brain.leaveItem"
    var learnOn: Bool { UserDefaults.standard.bool(forKey: learnKey) }
    var canLearn: Bool { learnOn && mgr.authorizationStatus == .authorizedAlways && CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) }
    var learnStatus: [String: Any] { ["on": learnOn, "always": mgr.authorizationStatus == .authorizedAlways, "active": canLearn] }
    func setLearn(_ on: Bool) async -> [String: Any] {
        UserDefaults.standard.set(on, forKey: learnKey)
        if on {
            _ = await request()
            if mgr.authorizationStatus == .authorizedWhenInUse {
                await withCheckedContinuation { c in
                    authCont = c; mgr.requestAlwaysAuthorization()
                    // iOS may not ask again (you already chose); don't wait forever.
                    DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in self?.authCont?.resume(); self?.authCont = nil }
                }
            }
        }
        if !on { stopWatching() }
        return learnStatus
    }
    /// Watch home for departures; the notification content is saved so it can be shown from the background.
    func watch(_ l: [String: Any], content: [String: String]) {
        guard let lat = (l["lat"] as? NSNumber)?.doubleValue, let lon = (l["lon"] as? NSNumber)?.doubleValue else { return }
        UserDefaults.standard.set(content, forKey: itemKey)
        let radius = max(100, min(500, (l["radius"] as? NSNumber)?.doubleValue ?? 150))
        let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lon), radius: radius, identifier: "brain.home")
        region.notifyOnEntry = false; region.notifyOnExit = true
        if let cur = mgr.monitoredRegions.first(where: { $0.identifier == "brain.home" }) as? CLCircularRegion,
           cur.center.latitude == lat, cur.center.longitude == lon, cur.radius == radius { return }
        mgr.startMonitoring(for: region)
    }
    func stopWatching() {
        for r in mgr.monitoredRegions where r.identifier == "brain.home" { mgr.stopMonitoring(for: r) }
        UserDefaults.standard.removeObject(forKey: itemKey)
    }
    private func left() async {
        Store.enqueue(["type": "left"])
        guard let c = UserDefaults.standard.dictionary(forKey: itemKey) as? [String: String] else { return }
        let center = UNUserNotificationCenter.current()
        // Already reminded before you left? Don't repeat it at the door.
        let recent = await center.deliveredNotifications().contains { $0.request.identifier.hasPrefix("brain.dontforget.early") && $0.date > Date().addingTimeInterval(-90 * 60) }
        if recent { return }
        let content = UNMutableNotificationContent()
        content.title = c["title"] ?? "Don’t forget"; content.body = c["body"] ?? ""; content.sound = .default
        content.userInfo = ["url": c["url"] ?? "", "id": c["id"] ?? ""]; content.threadIdentifier = "tasks"
        try? await center.add(UNNotificationRequest(identifier: "brain.dontforget.left", content: content, trigger: nil))
    }
    nonisolated func locationManager(_ m: CLLocationManager, didExitRegion region: CLRegion) {
        guard region.identifier == "brain.home" else { return }
        Task { @MainActor in await Locator.shared.left() }
    }

    var status: String {
        switch mgr.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse: return "granted"
        case .denied, .restricted: return "denied"
        default: return "notDetermined"
        }
    }
    func request() async -> String {
        if mgr.authorizationStatus == .notDetermined {
            await withCheckedContinuation { c in authCont = c; mgr.requestWhenInUseAuthorization() }
        }
        return status
    }
    /// One fix for "use where I am now as home".
    func here() async throws -> [String: Double] {
        if await request() != "granted" { throw BridgeError("Location is off for Brain. Turn it on in Settings → Brain → Location.") }
        let loc: CLLocation = try await withCheckedThrowingContinuation { c in locCont = c; mgr.requestLocation() }
        return ["lat": loc.coordinate.latitude, "lon": loc.coordinate.longitude, "accuracy": loc.horizontalAccuracy]
    }

    nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        let st = m.authorizationStatus
        MainActor.assumeIsolated { if st != .notDetermined { authCont?.resume(); authCont = nil } }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let l = locs.last else { return }
        MainActor.assumeIsolated { locCont?.resume(returning: l); locCont = nil }
    }
    nonisolated func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        MainActor.assumeIsolated { locCont?.resume(throwing: BridgeError("Couldn’t find your location. Try again outside or near a window.")); locCont = nil }
    }
}

/// A notification that fires when you leave a place (repeats every time you leave).
func leaveTrigger(_ l: [String: Any], id: String) -> UNNotificationTrigger? {
    guard let lat = (l["lat"] as? NSNumber)?.doubleValue, let lon = (l["lon"] as? NSNumber)?.doubleValue else { return nil }
    let radius = max(100, min(500, (l["radius"] as? NSNumber)?.doubleValue ?? 150))
    let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lon), radius: radius, identifier: "brain." + id)
    region.notifyOnEntry = false; region.notifyOnExit = true
    return UNLocationNotificationTrigger(region: region, repeats: true)
}
