// Recurring bills shared by Money and the notification scheduler.
// Data: bills { name, amount, day: 1-31, every: 'month'|'year', month?: 1-12, category, since?: ms, paid?: { 'YYYY-MM' | 'YYYY': ms } }
const pad = n => String(n).padStart(2, '0');
export const periodKey = (b, d) => b.every === 'year' ? String(d.getFullYear()) : `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const dueIn = (b, y, m) => new Date(y, m, Math.min(b.day || 1, new Date(y, m + 1, 0).getDate()), 9, 0);
/** The next unpaid due date on or after the start of `from`'s day (an overdue unpaid bill this period counts). */
export function nextDue(b, from = new Date()) {
  const today = new Date(from); today.setHours(0, 0, 0, 0);
  const cands = [];
  if (b.every === 'year') { const m = (b.month || 1) - 1; for (const y of [today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1]) cands.push(dueIn(b, y, m)); }
  else for (let k = -1; k <= 12; k++) cands.push(dueIn(b, today.getFullYear(), today.getMonth() + k));
  // Nothing is due before the bill was added (a bill added on the 31st isn't "overdue" for the 1st).
  const since = new Date(b.since || b.createdAt || 0); since.setHours(0, 0, 0, 0);
  const unpaid = cands.filter(d => d >= since && !b.paid?.[periodKey(b, d)]);
  // An unpaid bill from the current period that already passed is overdue; anything older is ignored.
  const cur = unpaid.find(d => d < today && periodKey(b, d) === periodKey(b, today));
  return cur || unpaid.find(d => d >= today) || null;
}
export const daysUntil = (d, from = new Date()) => { const t = new Date(from); t.setHours(0, 0, 0, 0); const x = new Date(d); x.setHours(0, 0, 0, 0); return Math.round((x - t) / 864e5); };
export const money = n => '$' + (+n || 0).toLocaleString(undefined, { minimumFractionDigits: (+n % 1) ? 2 : 0, maximumFractionDigits: 2 });
