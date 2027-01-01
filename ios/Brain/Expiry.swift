// Free Apple accounts sign Brain for 7 days. After that the app won't open until it's re-signed from the Mac.
// This warns ahead of time: 1 day, 12, 6, 4 and 2 hours, then every 15 minutes in the last hour.
// If it runs out at night (6 PM to 8 AM), it also reminds you several times to update by 6 PM.
import Foundation
import UserNotifications

struct ExpiryAlert { let at: Date; let title: String; let body: String }

func expiryAlerts(expiry exp: Date, now: Date = Date(), cal: Calendar = .current) -> [ExpiryAlert] {
    let fmt = DateFormatter(); fmt.locale = Locale(identifier: "en_US_POSIX"); fmt.dateFormat = "h:mm a"; fmt.timeZone = cal.timeZone
    let time = fmt.string(from: exp)
    let how = "Plug your iPhone into your Mac and ask Claude to re-sign Brain. Your data is safe."
    func left(_ s: TimeInterval) -> String {
        let m = Int((s / 60).rounded())
        if m >= 1440 { return "1 day" }
        if m >= 60 { let h = m / 60; return "\(h) hour\(h == 1 ? "" : "s")" }
        return "\(m) minutes"
    }
    var out: [ExpiryAlert] = []
    for h in [24.0, 12, 6, 4, 2, 1, 0.75, 0.5, 0.25] {
        let s = h * 3600
        out.append(ExpiryAlert(at: exp.addingTimeInterval(-s), title: "Brain expires in \(left(s))", body: "It stops opening at \(time). " + how))
    }
    out.append(ExpiryAlert(at: exp, title: "Brain has expired", body: "It won’t open until it’s re-signed. " + how))
    // Runs out at night: get it done by 6 PM that evening (the evening before, if it's after midnight).
    let hour = cal.component(.hour, from: exp)
    if hour >= 18 || hour < 8 {
        let base = hour >= 18 ? exp : cal.date(byAdding: .day, value: -1, to: exp)!
        let six = cal.date(bySettingHour: 18, minute: 0, second: 0, of: base)!
        let when = hour >= 18 ? "tonight at \(time)" : "overnight at \(time)"
        for m in [360.0, 240, 120, 60, 30, 0] {
            out.append(ExpiryAlert(at: six.addingTimeInterval(-m * 60),
                                   title: m == 0 ? "Update Brain now" : "Update Brain by 6 PM",
                                   body: "It expires \(when), while you’re probably away from your Mac. " + how))
        }
    }
    // Soonest first; drop ones already past and near-duplicates (within 10 minutes of an earlier one).
    var kept: [ExpiryAlert] = []
    for a in out.filter({ $0.at > now }).sorted(by: { $0.at < $1.at }) where !kept.contains(where: { abs($0.at.timeIntervalSince(a.at)) < 600 }) { kept.append(a) }
    return kept
}

func scheduleExpiryAlerts(expiry: Date) async {
    let center = UNUserNotificationCenter.current()
    let old = await center.pendingNotificationRequests().map(\.identifier).filter { $0.hasPrefix("brain.signing") }
    center.removePendingNotificationRequests(withIdentifiers: old)
    for (i, a) in expiryAlerts(expiry: expiry).enumerated() {
        let c = UNMutableNotificationContent()
        c.title = a.title; c.body = a.body; c.sound = .default
        c.threadIdentifier = "brain.signing"
        c.interruptionLevel = .timeSensitive
        let t = UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: a.at), repeats: false)
        try? await center.add(UNNotificationRequest(identifier: "brain.signing.\(i)", content: c, trigger: t))
    }
}
