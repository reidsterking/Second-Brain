// Payday and "safe to spend", shared by Money and the notification scheduler.
// Data: meta/money.pay { every: 'week'|'2weeks'|'semimonth'|'month', anchor: 'YYYY-MM-DD' (any past payday, for week/2weeks),
//                        days: [1, 15] (semimonth), day: 1-31 (month), amount: take-home per paycheck }
import { nextDue, periodKey } from './bills.js';
import { isDone, left as goalLeft } from '/apps/money/goals.js';
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const midnight = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const inMonth = (y, m, day) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));

/** Paydays around `from`: { last, next } (midnight dates; `last` can be today). null if not set up. */
export function payWindow(pay, from = new Date()) {
  if (!pay?.every) return null;
  const t = midnight(from);
  if (pay.every === 'week' || pay.every === '2weeks') {
    if (!pay.anchor) return null;
    const step = pay.every === 'week' ? 7 : 14, a = parse(pay.anchor);
    const n = Math.floor(Math.round((t - a) / 864e5) / step);
    const last = new Date(a); last.setDate(a.getDate() + n * step);
    const next = new Date(last); next.setDate(last.getDate() + step);
    return { last, next };
  }
  const days = pay.every === 'semimonth' ? (pay.days?.length ? pay.days : [1, 15]) : [pay.day || 1];
  const cands = [];
  for (let k = -2; k <= 2; k++) for (const d of days) cands.push(inMonth(t.getFullYear(), t.getMonth() + k, d));
  cands.sort((a, b) => a - b);
  const last = cands.filter(d => d <= t).pop(), next = cands.find(d => d > t);
  return { last, next };
}

/** Upcoming paydays after `from` (for reminders). */
export function nextPaydays(pay, n = 2, from = new Date()) {
  const out = []; let d = from;
  for (let i = 0; i < n; i++) { const w = payWindow(pay, d); if (!w) break; out.push(w.next); d = w.next; }
  return out;
}

/** How much a goal should get from one paycheck to finish by its date. 0 without a date. */
export function goalShare(g, periodDays, from = new Date()) {
  if (!g.by || isDone(g)) return 0;
  const by = parse(g.by), t = midnight(from);
  const months = Math.max(1, (by.getFullYear() - t.getFullYear()) * 12 + by.getMonth() - t.getMonth());
  return Math.min(goalLeft(g), goalLeft(g) / months * periodDays / 30.44);
}

/**
 * What's safe to spend until the next payday:
 * paycheck − spent since payday − bills due before the next payday (unpaid) − what goals still need from this paycheck.
 */
export function safeToSpend({ pay, money = [], bills = [], goals = [], from = new Date(), forecast = false }) {
  const w = payWindow(pay, from); if (!w || !(+pay.amount > 0)) return null;
  const lastK = key(w.last), today = midnight(from);
  const periodDays = Math.round((w.next - w.last) / 864e5);
  const spent = money.filter(x => x.kind !== 'income' && (x.day || '') >= lastK && (x.day || '') <= key(today)).reduce((s, x) => s + (+x.amount || 0), 0);
  const billsDue = [];
  for (const b of bills) {
    // Every unpaid due date before the next payday (an overdue one and the next one can both land here).
    const sim = { ...b, paid: { ...(b.paid || {}) } };
    for (let i = 0; i < 3; i++) {
      const d = nextDue(sim, today);
      if (!d || midnight(d) >= w.next) break;
      // A future payday (reminders): bills due before it will have been paid already.
      if (!forecast || midnight(d) >= today) billsDue.push({ id: b.id, name: b.name, amount: +b.amount || 0, day: key(d) });
      sim.paid[periodKey(sim, d)] = 1;
    }
  }
  const inWindow = x => (x.day || '') >= lastK && (x.day || '') <= key(today);
  // Money moved into savings since payday isn't spending, but it isn't free to spend either.
  // (Entries also logged as spending are already in `spent`.)
  const setAside = goals.filter(g => g.kind === 'save').map(g => {
    const put = (g.log || []).filter(inWindow).reduce((s, x) => s + (+x.amount || 0), 0);
    const asSpend = money.filter(x => x.goal === g.id && x.kind !== 'income' && inWindow(x)).reduce((s, x) => s + (+x.amount || 0), 0);
    return { id: g.id, name: g.name, amount: Math.max(0, put - asSpend) };
  }).filter(x => x.amount > 0.005);
  const goalsDue = goals.map(g => {
    const share = goalShare(g, periodDays, w.last);
    const put = (g.log || []).filter(x => (x.day || '') >= lastK).reduce((s, x) => s + (+x.amount || 0), 0);
    // A payoff goal's linked bill is already counted in bills: it covers that much of the goal's share.
    const viaBill = g.kind === 'payoff' && g.bill ? billsDue.filter(b => b.id === g.bill).reduce((s, b) => s + b.amount, 0) : 0;
    return { id: g.id, name: g.name, share, viaBill, amount: Math.max(0, share - put - viaBill) };
  }).filter(x => x.share > 0);
  const billsT = billsDue.reduce((s, x) => s + x.amount, 0), goalsT = goalsDue.reduce((s, x) => s + x.amount, 0), asideT = setAside.reduce((s, x) => s + x.amount, 0);
  const safe = +pay.amount - spent - billsT - goalsT - asideT;
  const daysLeft = Math.max(1, Math.round((w.next - today) / 864e5));
  return { ...w, periodDays, daysLeft, paycheck: +pay.amount, spent, billsDue, billsT, goalsDue, goalsT, setAside, asideT, safe, perDay: safe / daysLeft };
}
