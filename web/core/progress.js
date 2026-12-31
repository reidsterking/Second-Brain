/** A birthday's date in a given year; Feb 29 birthdays land on Feb 28 when it isn't a leap year. */
export const bdayIn = (b, y, h = 0, min = 0) => { const [m, d] = b.slice(-5).split('-').map(Number); const last = new Date(y, m, 0).getDate(); return new Date(y, m - 1, Math.min(d, last), h, min); };
// Shared "how far along" math, so Today, Habits and Goals always agree.
import { dayKey, addDays } from './ui.js';

export const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }; // Monday
export const weekCount = (hb, start) => { let n = 0; for (let i = 0; i < 7; i++) if (hb.log?.[dayKey(addDays(start, i))]) n++; return n; };
export const weekMet = (hb, d = new Date()) => !!hb.perWeek && weekCount(hb, weekStart(d)) >= hb.perWeek;
/** Done for today: ticked today, or a weekly habit that already hit its goal this week. */
export const habitDoneToday = (hb, key = dayKey()) => !!hb.log?.[key] || weekMet(hb);
/** Share of the last 30 days hit (weekly habits measured against their own goal). */
export const habitRate30 = hb => { let n = 0; for (let i = 0; i < 30; i++) if (hb.log?.[dayKey(addDays(new Date(), -i))]) n++; return Math.min(1, n / (hb.perWeek ? Math.round(30 / 7 * hb.perWeek) : 30)); };
/** Goal progress 0-100: the average of milestones done, linked tasks done and linked habits' last 30 days. */
export function goalPct(g, tasks = [], habits = []) {
  const parts = [];
  if (g.milestones?.length) parts.push(g.milestones.filter(m => m.done).length / g.milestones.length);
  const ts = tasks.filter(t => t.goal === g.id); if (ts.length) parts.push(ts.filter(t => t.done).length / ts.length);
  const hs = habits.filter(x => (g.habitIds || []).includes(x.id)); if (hs.length) parts.push(hs.reduce((s, x) => s + habitRate30(x), 0) / hs.length);
  return parts.length ? Math.round(100 * parts.reduce((a, b) => a + b, 0) / parts.length) : (g.progress || 0);
}
/** Check off a task; a repeating one rolls to tomorrow instead. Returns 'rolled' or 'done'. */
export function completeTask(col, t) {
  if (t.repeat) { col.update(t.id, { lastDoneAt: Date.now(), due: dayKey(addDays(new Date(), 1)) }); return 'rolled'; }
  col.update(t.id, { done: true, doneAt: Date.now() }); return 'done';
}
