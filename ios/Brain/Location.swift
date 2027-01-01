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
