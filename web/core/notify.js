// Keeps iOS's scheduled notifications in step with Brain's data. iOS holds at most 64 pending, so we send a
// rolling window: the next 50 one-off reminders plus every repeating one. Runs whenever tasks/habits/nudges change
// and each time the app comes to the foreground.
import { notifications, isNative } from './native.js';

const sources = new Map(); // name -> items[]
let timer;
export function setSource(name, items) { sources.set(name, items); clearTimeout(timer); timer = setTimeout(push, 600); }

function quiet(at) {
  const q = JSON.parse(localStorage.getItem('brain.quiet') || 'null'); // { from: 22, to: 7 }
  if (!q) return at;
  const d = new Date(at), hr = d.getHours();
  const inQuiet = q.from > q.to ? (hr >= q.from || hr < q.to) : (hr >= q.from && hr < q.to);
  if (!inQuiet) return at;
  const out = new Date(d); if (hr >= q.from && q.from > q.to) out.setDate(out.getDate() + 1);
  out.setHours(q.to, 0, 0, 0); return +out;
}
const enabled = app => localStorage.getItem('brain.notify.' + app) !== '0';

async function push() {
  if (!isNative()) return;
  const now = Date.now();
  const all = [...sources.entries()].flatMap(([app, xs]) => enabled(app) ? xs : []);
  // iOS repeats on one weekday per request, so "weekdays" becomes five schedules.
  const repeating = all.filter(x => x.repeat).flatMap(x => x.repeat.weekdays
    ? x.repeat.weekdays.map(wd => ({ ...x, id: `${x.id}.w${wd}`, repeat: { hour: x.repeat.hour, minute: x.repeat.minute, weekday: wd } })) : [x]);
  const once = all.filter(x => !x.repeat && x.at > now).map(x => x.priority ? x : { ...x, at: quiet(x.at) })
    .sort((a, b) => a.at - b.at).slice(0, Math.max(0, 58 - repeating.length));
  // Leave-home reminders (Don't Forget) stay scheduled, like repeating ones.
  const leave = all.filter(x => x.leave);
  try { await notifications.sync([...leave, ...repeating, ...once.slice(0, Math.max(0, once.length - leave.length))]); } catch (e) { console.warn('notify.sync', e); }
}
export const flush = () => { clearTimeout(timer); return push(); };
