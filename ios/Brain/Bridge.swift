// Native bridge for the web app: window.webkit.messageHandlers.brain.postMessage({ method, params }) -> Promise<result>
// Everything here is on-device and free: notifications, calendars, Health, Apple Intelligence, haptics, Face ID.
import Foundation
import WebKit
import UserNotifications
import EventKit
import HealthKit
import LocalAuthentication
import UIKit
import Vision
import Contacts
import ContactsUI
import PhotosUI
#if canImport(FoundationModels)
import FoundationModels
#endif

let shellVersion = "2.3"

@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply, UNUserNotificationCenterDelegate {
    weak var web: WKWebView?
    private let events = EKEventStore()
    private let health = HKHealthStore()
    private var pendingEvents: [[String: Any]] = []   // notification taps that arrived before the page was ready
    var imageCont: CheckedContinuation<UIImage?, Error>?
    var contactCont: CheckedContinuation<Data, Error>?

    override init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
        let done = UNNotificationAction(identifier: "done", title: "Done", options: [])
        let snooze = UNNotificationAction(identifier: "snooze", title: "Snooze 10 min", options: [])
        let hour = UNNotificationAction(identifier: "snooze60", title: "In 1 Hour", options: [])
        let later = UNNotificationAction(identifier: "later", title: "Tonight or Tomorrow", options: [])
        UNUserNotificationCenter.current().setNotificationCategories([
            UNNotificationCategory(identifier: "task", actions: [done, hour, later, snooze], intentIdentifiers: []),
            UNNotificationCategory(identifier: "habit", actions: [done, snooze], intentIdentifiers: []),
        ])
        scheduleSigningReminder()
        // Siri / Shortcuts / Action button: an intent may have run before the page was ready.
        NotificationCenter.default.addObserver(forName: .brainIntent, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.flushIntent() }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.flushIntent() }
        // Widget taps open brain://open?to=<hash>.
        NotificationCenter.default.addObserver(forName: .brainOpenURL, object: nil, queue: .main) { [weak self] n in
            let hash = n.object as? String ?? ""
            MainActor.assumeIsolated { self?.deliver(["type": "open", "url": hash, "at": Date().timeIntervalSince1970 * 1000]) }
        }
    }
    func flushIntent() {
        guard let data = UserDefaults.standard.dictionary(forKey: "brain.pendingIntent") else { return }
        UserDefaults.standard.removeObject(forKey: "brain.pendingIntent")
        var e = data; e["type"] = "intent"; e["at"] = Date().timeIntervalSince1970 * 1000
        deliver(e)
    }

    // MARK: JS entry point
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.host == appURL.host,
              let body = message.body as? [String: Any], let method = body["method"] as? String else {
            return (nil, "Bad request")
        }
        let p = body["params"] as? [String: Any] ?? [:]
        do { return (try await handle(method, p), nil) }
        catch { return (nil, error.localizedDescription) }
    }

    private func handle(_ method: String, _ p: [String: Any]) async throws -> Any? {
        switch method {
        case "capabilities": return capabilities()
        case "events.drain": let e = pendingEvents; pendingEvents = []; return e
        case "haptic": haptic(p["style"] as? String ?? "light"); return true
        case "notify.request":
            return try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        case "notify.status":
            let s = await UNUserNotificationCenter.current().notificationSettings()
            return ["authorized": s.authorizationStatus == .authorized, "status": s.authorizationStatus.rawValue]
        case "notify.sync": return try await syncNotifications(p["items"] as? [[String: Any]] ?? [])
        case "notify.pending":
            return await UNUserNotificationCenter.current().pendingNotificationRequests()
                .filter { $0.identifier.hasPrefix("brain.") }
                .map { ["id": $0.identifier, "title": $0.content.title] }
        case "badge.set":
            try await UNUserNotificationCenter.current().setBadgeCount(p["count"] as? Int ?? 0); return true
        case "calendar.request": return try await events.requestFullAccessToEvents()
        case "calendar.status": return EKEventStore.authorizationStatus(for: .event) == .fullAccess
        case "calendar.list": return calendars()
        case "calendar.events": return calendarEvents(p)
        case "calendar.create": return try createEvent(p)
        case "health.request": return try await requestHealth()
        case "health.sleep": return try await sleep(days: p["days"] as? Int ?? 7)
        case "health.daily": return try await daily(days: p["days"] as? Int ?? 7)
        case "health.syncFood": return try await syncFood(day: p["day"] as? String ?? "", items: p["items"] as? [[String: Any]] ?? [])
        case "health.syncWater": return try await syncWater(day: p["day"] as? String ?? "", oz: (p["oz"] as? NSNumber)?.doubleValue ?? 0)
        case "health.weight": return try await weight(days: p["days"] as? Int ?? 90)
        case "health.workouts": return try await workouts(days: p["days"] as? Int ?? 30)
        case "health.saveWorkout": return try await saveWorkout(p)
        case "ai.status": return aiStatus()
        case "ai.respond": return try await aiRespond(p)
        case "auth.biometric": return try await biometric(p["reason"] as? String ?? "Unlock Brain")
        case "vision.capture": return try await visionCapture(p["source"] as? String ?? "camera")
        case "contacts.pick": return try await pickContacts()
        case "net.json": return try await netJSON(p["url"] as? String ?? "")
        // Widgets + Share to Brain (shell 2.3): the web app writes what widgets show, and applies queued taps and shares.
        case "widget.update":
            guard let snap = p["snapshot"], let data = try? JSONSerialization.data(withJSONObject: snap) else { throw BridgeError("No snapshot") }
            if AppGroup.read("snapshot.json") != data { Store.saveRaw(data); reloadWidgets() }
            return true
        case "queue.drain": return Store.queued()
        case "queue.ack": Store.ack(p["ids"] as? [String] ?? []); return true
        case "location.status": return Locator.shared.status
        case "location.request": return await Locator.shared.request()
        case "location.here": return try await Locator.shared.here()
        case "location.learnStatus": return Locator.shared.learnStatus
        case "location.learn": return await Locator.shared.setLearn(p["on"] as? Bool ?? false)
        default: throw BridgeError("Unknown method \(method)")
        }
    }

    // MARK: Capabilities
    private func capabilities() -> [String: Any] {
        var expiry: Any = NSNull()
        if let d = provisioningExpiry() { expiry = d.timeIntervalSince1970 * 1000 }
        return ["shell": shellVersion,
                "features": ["haptics", "notifications", "calendar", "health", "ai", "biometric", "vision", "contacts", "net", "snooze", "healthWrite", "intents", "widgets", "queue", "leave", "water", "leaveLearn"],
                "ai": aiStatus(),
                "healthAvailable": HKHealthStore.isHealthDataAvailable(),
                "signingExpiry": expiry,
                "biometry": biometryType()]
    }

    // MARK: Haptics
    private func haptic(_ style: String) {
        switch style {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error": UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "selection": UISelectionFeedbackGenerator().selectionChanged()
        case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "heavy": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        case "soft": UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }

    // MARK: Notifications
    // items: [{ id, title, body, at (ms epoch) | repeat: { hour, minute, weekday? (1=Sun) }, url, category }]
    // Replaces every pending "brain." notification. iOS keeps 64 pending; the web app sends the soonest ones.
    private func syncNotifications(_ items: [[String: Any]]) async throws -> Int {
        let center = UNUserNotificationCenter.current()
        let old = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix("brain.") && $0 != "brain.signing" && !$0.hasPrefix("brain.snooze.") }
        center.removePendingNotificationRequests(withIdentifiers: old)
        var count = 0, sawLeave = false
        defer { if !sawLeave { Locator.shared.stopWatching() } }
        for item in items.prefix(60) {
            guard let id = item["id"] as? String, let title = item["title"] as? String else { continue }
            let content = UNMutableNotificationContent()
            content.title = title
            if let b = item["body"] as? String { content.body = b }
            content.sound = .default
            content.categoryIdentifier = item["category"] as? String ?? ""
            content.userInfo = ["url": item["url"] as? String ?? "", "id": id]
            content.threadIdentifier = item["thread"] as? String ?? "brain"
            let trigger: UNNotificationTrigger
            if let r = item["repeat"] as? [String: Any] {
                var dc = DateComponents()
                dc.hour = r["hour"] as? Int; dc.minute = r["minute"] as? Int
                if let w = r["weekday"] as? Int { dc.weekday = w }
                trigger = UNCalendarNotificationTrigger(dateMatching: dc, repeats: true)
            } else if let l = item["leave"] as? [String: Any], let t = leaveTrigger(l, id: id) {
                guard Locator.shared.status == "granted" else { continue }
                if Locator.shared.canLearn {
                    // Brain watches home itself (logs the time, skips it if the early reminder already went out).
                    Locator.shared.watch(l, content: ["title": title, "body": content.body, "url": item["url"] as? String ?? "", "id": id])
                    sawLeave = true; continue
                }
                trigger = t
            } else if let at = item["at"] as? Double {
                let date = Date(timeIntervalSince1970: at / 1000)
                guard date > Date() else { continue }
                trigger = UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date), repeats: false)
            } else { continue }
            try await center.add(UNNotificationRequest(identifier: "brain." + id, content: content, trigger: trigger))
            count += 1
        }
        return count
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound, .list]
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        let id = (info["id"] as? String) ?? ""
        let url = (info["url"] as? String) ?? ""
        let action = response.actionIdentifier
        if action == "snooze" || action == "snooze60" || action == "later" {
            // When it fires again: 10 min, 1 hour, or tonight at 8 (tomorrow at 9 once it's past 7 PM).
            let now = Date(), cal = Calendar.current
            var when = now.addingTimeInterval(action == "snooze" ? 600 : 3600)
            if action == "later" {
                when = cal.component(.hour, from: now) < 19 ? cal.date(bySettingHour: 20, minute: 0, second: 0, of: now)!
                    : cal.date(bySettingHour: 9, minute: 0, second: 0, of: cal.date(byAdding: .day, value: 1, to: now)!)!
            }
            let c = response.notification.request.content.mutableCopy() as! UNMutableNotificationContent
            try? await center.add(UNNotificationRequest(identifier: "brain.snooze." + id, content: c,
                                                        trigger: UNTimeIntervalNotificationTrigger(timeInterval: max(60, when.timeIntervalSince(now)), repeats: false)))
            // Tell the web app so a task's reminder time moves too.
            let ev: [String: Any] = ["type": "snooze", "id": id, "url": url, "until": when.timeIntervalSince1970 * 1000, "at": now.timeIntervalSince1970 * 1000]
            await MainActor.run { self.deliver(ev) }
            return
        }
        let event: [String: Any] = ["type": action == "done" ? "done" : "open", "id": id, "url": url, "at": Date().timeIntervalSince1970 * 1000]
        await MainActor.run { self.deliver(event) }
    }

    func deliver(_ event: [String: Any]) {
        pendingEvents.append(event)
        guard let web, let data = try? JSONSerialization.data(withJSONObject: event), let json = String(data: data, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.__brainNativeEvent && window.__brainNativeEvent(\(json))") { result, _ in
            if (result as? Bool) == true { self.pendingEvents.removeAll { ($0["at"] as? Double) == (event["at"] as? Double) } }
        }
    }

    // Free Apple accounts sign the app for 7 days: remind the day before it stops opening.
    private func scheduleSigningReminder() {
        guard let exp = provisioningExpiry() else { return }
        let when = exp.addingTimeInterval(-26 * 3600)
        guard when > Date() else { return }
        let c = UNMutableNotificationContent()
        c.title = "Brain needs a reinstall soon"
        c.body = "Plug your iPhone into your Mac tomorrow so the app keeps opening. Your data is safe."
        let t = UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: when), repeats: false)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "brain.signing", content: c, trigger: t))
    }

    private func provisioningExpiry() -> Date? {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url), let s = String(data: data, encoding: .isoLatin1),
              let start = s.range(of: "<?xml"), let end = s.range(of: "</plist>") else { return nil }
        let xml = Data(s[start.lowerBound..<end.upperBound].utf8)
        let plist = try? PropertyListSerialization.propertyList(from: xml, format: nil) as? [String: Any]
        return plist?["ExpirationDate"] as? Date
    }

    // MARK: Calendar
    private func calendars() -> [[String: Any]] {
        events.calendars(for: .event).map {
            ["id": $0.calendarIdentifier, "title": $0.title, "color": hex($0.cgColor), "source": $0.source.title,
             "writable": $0.allowsContentModifications]
        }
    }
    private func calendarEvents(_ p: [String: Any]) -> [[String: Any]] {
        let start = Date(timeIntervalSince1970: (p["start"] as? Double ?? Date().timeIntervalSince1970 * 1000) / 1000)
        let end = Date(timeIntervalSince1970: (p["end"] as? Double ?? start.addingTimeInterval(86400).timeIntervalSince1970 * 1000) / 1000)
        var cals: [EKCalendar]? = nil
        if let ids = p["calendars"] as? [String], !ids.isEmpty { cals = events.calendars(for: .event).filter { ids.contains($0.calendarIdentifier) } }
        let pred = events.predicateForEvents(withStart: start, end: end, calendars: cals)
        return events.events(matching: pred).sorted { $0.startDate < $1.startDate }.map {
            ["id": $0.eventIdentifier ?? "", "title": $0.title ?? "", "start": $0.startDate.timeIntervalSince1970 * 1000,
             "end": $0.endDate.timeIntervalSince1970 * 1000, "allDay": $0.isAllDay, "location": $0.location ?? "",
             "calendar": $0.calendar.title, "calendarId": $0.calendar.calendarIdentifier, "color": hex($0.calendar.cgColor), "notes": $0.notes ?? ""]
        }
    }
    private func createEvent(_ p: [String: Any]) throws -> String {
        let e = EKEvent(eventStore: events)
        e.title = p["title"] as? String ?? "New Event"
        e.startDate = Date(timeIntervalSince1970: (p["start"] as? Double ?? 0) / 1000)
        e.endDate = Date(timeIntervalSince1970: (p["end"] as? Double ?? (p["start"] as? Double ?? 0) + 3600000) / 1000)
        e.isAllDay = p["allDay"] as? Bool ?? false
        e.notes = p["notes"] as? String
        e.location = p["location"] as? String
        if let id = p["calendarId"] as? String, let c = events.calendar(withIdentifier: id) { e.calendar = c }
        else { e.calendar = events.defaultCalendarForNewEvents }
        try events.save(e, span: .thisEvent)
        return e.eventIdentifier ?? ""
    }
    private func hex(_ c: CGColor?) -> String {
        guard let comps = c?.converted(to: CGColorSpace(name: CGColorSpace.sRGB)!, intent: .defaultIntent, options: nil)?.components, comps.count >= 3 else { return "#8e8e93" }
        return String(format: "#%02x%02x%02x", Int(comps[0] * 255), Int(comps[1] * 255), Int(comps[2] * 255))
    }

    // MARK: Health (read-only)
    private var readTypes: Set<HKObjectType> {
        var s: Set<HKObjectType> = [HKCategoryType(.sleepAnalysis), HKObjectType.workoutType()]
        for id: HKQuantityTypeIdentifier in [.stepCount, .activeEnergyBurned, .restingHeartRate, .heartRateVariabilitySDNN,
                                            .appleExerciseTime, .heartRate, .respiratoryRate, .bodyMass] { s.insert(HKQuantityType(id)) }
        return s
    }
    private func requestHealth() async throws -> Bool {
        guard HKHealthStore.isHealthDataAvailable() else { return false }
        try await health.requestAuthorization(toShare: shareTypes, read: readTypes.union(shareTypes))
        return true
    }
    private var shareTypes: Set<HKSampleType> {
        var s: Set<HKSampleType> = [HKObjectType.workoutType()]
        for id: HKQuantityTypeIdentifier in [.dietaryEnergyConsumed, .dietaryProtein, .dietaryCarbohydrates, .dietaryFatTotal, .dietaryWater] { s.insert(HKQuantityType(id)) }
        return s
    }
    private static let dayFmt: DateFormatter = { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f }()
    /// Removes what Brain wrote before for this day (tagged BrainDay) of one type.
    private func clearBrain(_ type: HKSampleType, day: String) async {
        let pred = NSCompoundPredicate(andPredicateWithSubpredicates: [
            HKQuery.predicateForObjects(from: HKSource.default()),
            HKQuery.predicateForObjects(withMetadataKey: "BrainDay", allowedValues: [day])])
        _ = try? await health.deleteObjects(of: type, predicate: pred)
    }
    /// Writes a day's food (one sample per item and nutrient), replacing Brain's earlier copy of that day.
    private func syncFood(day: String, items: [[String: Any]]) async throws -> Bool {
        guard HKHealthStore.isHealthDataAvailable(), Bridge.dayFmt.date(from: day) != nil else { return false }
        let map: [(String, HKQuantityTypeIdentifier, HKUnit)] = [("cal", .dietaryEnergyConsumed, .kilocalorie()), ("protein", .dietaryProtein, .gram()),
                                                                ("carbs", .dietaryCarbohydrates, .gram()), ("fat", .dietaryFatTotal, .gram())]
        for (_, id, _) in map { await clearBrain(HKQuantityType(id), day: day) }
        var out: [HKQuantitySample] = []
        for it in items {
            let at = Date(timeIntervalSince1970: ((it["at"] as? NSNumber)?.doubleValue ?? Date().timeIntervalSince1970 * 1000) / 1000)
            var meta: [String: Any] = ["BrainDay": day, "BrainFood": it["id"] as? String ?? ""]
            if let n = it["name"] as? String, !n.isEmpty { meta[HKMetadataKeyFoodType] = n }
            for (k, id, unit) in map {
                let v = (it[k] as? NSNumber)?.doubleValue ?? 0
                if v > 0 { out.append(HKQuantitySample(type: HKQuantityType(id), quantity: HKQuantity(unit: unit, doubleValue: v), start: at, end: at, metadata: meta)) }
            }
        }
        if !out.isEmpty { try await health.save(out) }
        return true
    }
    private func syncWater(day: String, oz: Double) async throws -> Bool {
        guard HKHealthStore.isHealthDataAvailable(), let d = Bridge.dayFmt.date(from: day) else { return false }
        let type = HKQuantityType(.dietaryWater)
        await clearBrain(type, day: day)
        guard oz > 0 else { return true }
        let at = Calendar.current.isDateInToday(d) ? Date() : d.addingTimeInterval(12 * 3600)
        try await health.save(HKQuantitySample(type: type, quantity: HKQuantity(unit: .fluidOunceUS(), doubleValue: oz), start: at, end: at, metadata: ["BrainDay": day]))
        return true
    }
    private func samples(_ type: HKSampleType, days: Int) async throws -> [HKSample] {
        let start = Calendar.current.date(byAdding: .day, value: -days, to: Date())!
        return try await withCheckedThrowingContinuation { cont in
            let q = HKSampleQuery(sampleType: type, predicate: HKQuery.predicateForSamples(withStart: start, end: Date()), limit: HKObjectQueryNoLimit,
                                  sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { _, s, e in
                if let e { cont.resume(throwing: e) } else { cont.resume(returning: s ?? []) }
            }
            health.execute(q)
        }
    }
    private func weight(days: Int) async throws -> [[String: Any]] {
        try await samples(HKQuantityType(.bodyMass), days: days).compactMap { $0 as? HKQuantitySample }.map {
            ["at": $0.startDate.timeIntervalSince1970 * 1000, "lb": $0.quantity.doubleValue(for: .pound())]
        }
    }
    private func workouts(days: Int) async throws -> [[String: Any]] {
        try await samples(HKObjectType.workoutType(), days: days).compactMap { $0 as? HKWorkout }.map { w in
            let kcal = w.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity()?.doubleValue(for: .kilocalorie())
            return ["start": w.startDate.timeIntervalSince1970 * 1000, "end": w.endDate.timeIntervalSince1970 * 1000, "minutes": w.duration / 60,
                    "name": Bridge.workoutName(w.workoutActivityType), "kcal": kcal ?? NSNull(), "source": w.sourceRevision.source.name]
        }
    }
    private static func workoutName(_ t: HKWorkoutActivityType) -> String {
        switch t {
        case .walking: return "Walk"; case .running: return "Run"; case .cycling: return "Ride"; case .swimming: return "Swim"
        case .traditionalStrengthTraining, .functionalStrengthTraining: return "Strength"; case .highIntensityIntervalTraining: return "HIIT"
        case .yoga: return "Yoga"; case .hiking: return "Hike"; case .elliptical: return "Elliptical"; case .rowing: return "Rowing"
        case .golf: return "Golf"; case .pickleball: return "Pickleball"; case .tennis: return "Tennis"; case .coreTraining: return "Core"
        case .mixedCardio: return "Cardio"; case .stairClimbing: return "Stairs"; case .dance: return "Dance"
        default: return "Workout"
        }
    }
    private func saveWorkout(_ p: [String: Any]) async throws -> Bool {
        guard HKHealthStore.isHealthDataAvailable() else { return false }
        let start = Date(timeIntervalSince1970: ((p["start"] as? NSNumber)?.doubleValue ?? 0) / 1000)
        let end = Date(timeIntervalSince1970: ((p["end"] as? NSNumber)?.doubleValue ?? Date().timeIntervalSince1970 * 1000) / 1000)
        guard end > start else { return false }
        let cfg = HKWorkoutConfiguration()
        cfg.activityType = (p["kind"] as? String) == "cardio" ? .mixedCardio : .traditionalStrengthTraining
        let b = HKWorkoutBuilder(healthStore: health, configuration: cfg, device: .local())
        try await b.beginCollection(at: start)
        var meta: [String: Any] = [:]
        if let id = p["id"] as? String { meta[HKMetadataKeyExternalUUID] = id }
        if let n = p["name"] as? String { meta["BrainName"] = n }
        if !meta.isEmpty { try await b.addMetadata(meta) }
        try await b.endCollection(at: end)
        _ = try await b.finishWorkout()
        return true
    }
    /// Nights ending on each of the last `days` days: stage minutes, awakenings, bed/wake times.
    private func sleep(days: Int) async throws -> [[String: Any]] {
        let cal = Calendar.current
        let end = Date()
        let start = cal.date(byAdding: .day, value: -days, to: cal.startOfDay(for: end))!.addingTimeInterval(-6 * 3600)
        let samples: [HKCategorySample] = try await withCheckedThrowingContinuation { cont in
            let q = HKSampleQuery(sampleType: HKCategoryType(.sleepAnalysis), predicate: HKQuery.predicateForSamples(withStart: start, end: end),
                                  limit: HKObjectQueryNoLimit, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]) { _, s, e in
                if let e { cont.resume(throwing: e) } else { cont.resume(returning: (s as? [HKCategorySample]) ?? []) }
            }
            health.execute(q)
        }
        // Group by the night: a sample belongs to the day its end time falls on (shifted so noon is the cutoff).
        var nights: [String: [HKCategorySample]] = [:]
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        for s in samples { nights[f.string(from: s.endDate.addingTimeInterval(12 * 3600)), default: []].append(s) }
        return nights.keys.sorted().map { key in
            let xs = nights[key]!
            var mins: [String: Double] = ["core": 0, "deep": 0, "rem": 0, "unspecified": 0, "awake": 0, "inBed": 0]
            var awakenings = 0
            var lastAsleepEnd: Date? = nil
            let asleepValues: Set<Int> = [HKCategoryValueSleepAnalysis.asleepCore.rawValue, HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
                                          HKCategoryValueSleepAnalysis.asleepREM.rawValue, HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue]
            var firstAsleep: Date? = nil, lastWake: Date? = nil
            for s in xs {
                let m = s.endDate.timeIntervalSince(s.startDate) / 60
                switch HKCategoryValueSleepAnalysis(rawValue: s.value) {
                case .asleepCore: mins["core"]! += m
                case .asleepDeep: mins["deep"]! += m
                case .asleepREM: mins["rem"]! += m
                case .asleepUnspecified: mins["unspecified"]! += m
                case .awake: mins["awake"]! += m; if m >= 2, lastAsleepEnd != nil { awakenings += 1 }
                case .inBed: mins["inBed"]! += m
                default: break
                }
                if asleepValues.contains(s.value) {
                    if firstAsleep == nil || s.startDate < firstAsleep! { firstAsleep = s.startDate }
                    if lastWake == nil || s.endDate > lastWake! { lastWake = s.endDate }
                    lastAsleepEnd = s.endDate
                }
            }
            let asleep = mins["core"]! + mins["deep"]! + mins["rem"]! + mins["unspecified"]!
            return ["night": key, "asleepMin": asleep, "stages": mins, "awakenings": awakenings,
                    "sleepStart": firstAsleep.map { $0.timeIntervalSince1970 * 1000 } ?? NSNull(),
                    "wake": lastWake.map { $0.timeIntervalSince1970 * 1000 } ?? NSNull(),
                    "sources": Array(Set(xs.map { $0.sourceRevision.source.name }))]
        }
    }
    private func daily(days: Int) async throws -> [[String: Any]] {
        let cal = Calendar.current
        let start = cal.date(byAdding: .day, value: -(days - 1), to: cal.startOfDay(for: Date()))!
        func stats(_ id: HKQuantityTypeIdentifier, _ unit: HKUnit, _ opt: HKStatisticsOptions) async -> [String: Double] {
            await withCheckedContinuation { cont in
                let q = HKStatisticsCollectionQuery(quantityType: HKQuantityType(id), quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: Date()),
                                                    options: opt, anchorDate: start, intervalComponents: DateComponents(day: 1))
                q.initialResultsHandler = { _, res, _ in
                    var out: [String: Double] = [:]
                    let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
                    res?.enumerateStatistics(from: start, to: Date()) { s, _ in
                        let q = opt.contains(.cumulativeSum) ? s.sumQuantity() : s.averageQuantity()
                        if let q { out[f.string(from: s.startDate)] = q.doubleValue(for: unit) }
                    }
                    cont.resume(returning: out)
                }
                health.execute(q)
            }
        }
        let steps = await stats(.stepCount, .count(), .cumulativeSum)
        let energy = await stats(.activeEnergyBurned, .kilocalorie(), .cumulativeSum)
        let exercise = await stats(.appleExerciseTime, .minute(), .cumulativeSum)
        let rhr = await stats(.restingHeartRate, HKUnit.count().unitDivided(by: .minute()), .discreteAverage)
        let hrv = await stats(.heartRateVariabilitySDNN, .secondUnit(with: .milli), .discreteAverage)
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        return (0..<days).map { i in
            let k = f.string(from: cal.date(byAdding: .day, value: i, to: start)!)
            return ["day": k, "steps": steps[k] ?? NSNull(), "activeEnergy": energy[k] ?? NSNull(), "exerciseMin": exercise[k] ?? NSNull(),
                    "restingHR": rhr[k] ?? NSNull(), "hrv": hrv[k] ?? NSNull()] as [String: Any]
        }
    }

    // MARK: Apple Intelligence (on-device, free)
    private func aiStatus() -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available: return "available"
            case .unavailable(let reason):
                switch reason {
                case .deviceNotEligible: return "deviceNotEligible"
                case .appleIntelligenceNotEnabled: return "notEnabled"
                case .modelNotReady: return "modelNotReady"
                @unknown default: return "unavailable"
                }
            }
        }
        #endif
        return "unsupported"
    }
    private func aiRespond(_ p: [String: Any]) async throws -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            guard case .available = SystemLanguageModel.default.availability else { throw BridgeError("Apple Intelligence is not available: \(aiStatus())") }
            let session = LanguageModelSession(instructions: p["instructions"] as? String ?? "You are a helpful assistant.")
            let options = GenerationOptions(temperature: p["temperature"] as? Double ?? 0.4)
            let r = try await session.respond(to: p["prompt"] as? String ?? "", options: options)
            return r.content
        }
        #endif
        throw BridgeError("Apple Intelligence needs iOS 26")
    }

    // MARK: Face ID
    private func biometryType() -> String {
        let c = LAContext(); var e: NSError?
        guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { return "none" }
        switch c.biometryType { case .faceID: return "faceID"; case .touchID: return "touchID"; case .opticID: return "opticID"; default: return "passcode" }
    }
    private func biometric(_ reason: String) async throws -> Bool {
        try await LAContext().evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)
    }
}

// MARK: Camera + Vision (on-device): text (labels, receipts), barcodes, and what's in the picture.
extension Bridge: @preconcurrency UIImagePickerControllerDelegate, @preconcurrency UINavigationControllerDelegate, @preconcurrency PHPickerViewControllerDelegate, @preconcurrency CNContactPickerDelegate {
    private var top: UIViewController? {
        var vc = web?.window?.rootViewController
        while let next = vc?.presentedViewController { vc = next }
        return vc
    }
    func visionCapture(_ source: String) async throws -> [String: Any] {
        let image: UIImage? = try await withCheckedThrowingContinuation { cont in
            imageCont = cont
            if source == "library" || !UIImagePickerController.isSourceTypeAvailable(.camera) {
                var cfg = PHPickerConfiguration(); cfg.filter = .images; cfg.selectionLimit = 1
                let picker = PHPickerViewController(configuration: cfg); picker.delegate = self
                top?.present(picker, animated: true)
            } else {
                let picker = UIImagePickerController(); picker.sourceType = .camera; picker.delegate = self
                top?.present(picker, animated: true)
            }
        }
        guard let image, let cg = image.cgImage else { return ["cancelled": true] }
        let orient = CGImagePropertyOrientation(image.imageOrientation)
        let r = try await Task.detached(priority: .userInitiated) { () -> VisionOut in
            let text = VNRecognizeTextRequest(); text.recognitionLevel = .accurate; text.usesLanguageCorrection = true
            let codes = VNDetectBarcodesRequest()
            let classify = VNClassifyImageRequest()
            try VNImageRequestHandler(cgImage: cg, orientation: orient).perform([text, codes, classify])
            let top = (classify.results ?? []).filter { $0.confidence > 0.08 }.prefix(12)
            return VisionOut(lines: (text.results ?? []).compactMap { $0.topCandidates(1).first?.string },
                             codes: Array(Set((codes.results ?? []).compactMap { $0.payloadStringValue })),
                             labels: top.map { $0.identifier }, confs: top.map { Double($0.confidence) })
        }.value
        return ["text": r.lines, "barcodes": r.codes, "labels": zip(r.labels, r.confs).map { ["id": $0, "conf": $1] }]
    }
    func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        let img = info[.originalImage] as? UIImage
        picker.dismiss(animated: true); finishImage(img)
    }
    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true); finishImage(nil)
    }
    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let item = results.first?.itemProvider, item.canLoadObject(ofClass: UIImage.self) else { finishImage(nil); return }
        item.loadObject(ofClass: UIImage.self) { obj, _ in
            nonisolated(unsafe) let img = obj as? UIImage
            DispatchQueue.main.async { MainActor.assumeIsolated { self.finishImage(img) } }
        }
    }
    func finishImage(_ img: UIImage?) { let c = imageCont; imageCont = nil; c?.resume(returning: img) }

    // Contacts: the system picker needs no permission; only what Reid picks is shared with the app.
    func pickContacts() async throws -> Any {
        let data: Data = try await withCheckedThrowingContinuation { cont in
            contactCont = cont
            let picker = CNContactPickerViewController(); picker.delegate = self
            top?.present(picker, animated: true)
        }
        return try JSONSerialization.jsonObject(with: data)
    }
    func contactPicker(_ picker: CNContactPickerViewController, didSelect contacts: [CNContact]) {
        let out: [[String: Any]] = contacts.map { c in
            var d: [String: Any] = ["id": c.identifier, "name": CNContactFormatter.string(from: c, style: .fullName) ?? c.givenName,
                                    "phones": c.isKeyAvailable(CNContactPhoneNumbersKey) ? c.phoneNumbers.map { $0.value.stringValue } : [],
                                    "emails": c.isKeyAvailable(CNContactEmailAddressesKey) ? c.emailAddresses.map { $0.value as String } : []]
            if c.isKeyAvailable(CNContactBirthdayKey), let b = c.birthday, let m = b.month, let day = b.day {
                d["birthday"] = b.year.map { String(format: "%04d-%02d-%02d", $0, m, day) } ?? String(format: "%02d-%02d", m, day)
            }
            if c.isKeyAvailable(CNContactOrganizationNameKey), !c.organizationName.isEmpty { d["org"] = c.organizationName }
            return d
        }
        let k = contactCont; contactCont = nil; k?.resume(returning: (try? JSONSerialization.data(withJSONObject: out)) ?? Data("[]".utf8))
    }
    func contactPickerDidCancel(_ picker: CNContactPickerViewController) {
        let k = contactCont; contactCont = nil; k?.resume(returning: Data("[]".utf8))
    }

    // Free public lookups (food barcodes, movie/book covers). Only these hosts.
    func netJSON(_ s: String) async throws -> Any {
        guard let url = URL(string: s), url.scheme == "https",
              ["world.openfoodfacts.org", "itunes.apple.com", "api.tvmaze.com", "en.wikipedia.org"].contains(url.host ?? "") else { throw BridgeError("Not allowed") }
        var req = URLRequest(url: url); req.timeoutInterval = 15
        req.setValue("Brain/2.1 (personal app)", forHTTPHeaderField: "User-Agent")
        let (data, _) = try await URLSession.shared.data(for: req)
        return try JSONSerialization.jsonObject(with: data)
    }
}

extension CGImagePropertyOrientation {
    init(_ o: UIImage.Orientation) {
        switch o {
        case .up: self = .up; case .down: self = .down; case .left: self = .left; case .right: self = .right
        case .upMirrored: self = .upMirrored; case .downMirrored: self = .downMirrored
        case .leftMirrored: self = .leftMirrored; case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}

struct VisionOut: Sendable { let lines: [String]; let codes: [String]; let labels: [String]; let confs: [Double] }

struct BridgeError: LocalizedError { let msg: String; init(_ m: String) { msg = m }; var errorDescription: String? { msg } }
