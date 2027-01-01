// iPhone widgets and Share to Brain (Brain app 2.3+). Does nothing in Safari or on older versions of the app.
// - update(): keeps the widgets' snapshot (tasks, habits, money) in step with your data.
// - drain(): applies what happened outside the app (widget taps, things shared to Brain), once each.
import { db } from './db.js';
import * as ui from './ui.js';
import * as native from './native.js';
import { habitDoneToday, completeTask } from './progress.js';
import { safeToSpend } from './payday.js';
import { parseWhen } from './when.js';
import { leavePhrase } from '/apps/tasks/leave.js';

let data = {}, last = '', timer = null, on = null;
export async function enabled() { if (on === null) on = await native.has('widgets'); return on; }

/** A task from plain words, like Siri and the Tasks bar: "call mom tomorrow at 5". */
export function taskFromText(text) {
  const lp = leavePhrase(text);
  if (lp !== null) return { title: (lp || text).replace(/^./, c => c.toUpperCase()), done: false, flagged: false, due: null, leave: true };
  const r = parseWhen(text), d = { title: (r.rest || text).replace(/^./, c => c.toUpperCase()), done: false, flagged: false, due: null };
  if (r.repeat) { d.repeat = r.repeat; d.due = ui.dayKey(); } else if (r.at) { d.due = ui.dayKey(r.at); if (!r.at.allDay) d.remindAt = +r.at; }
  return d;
}

export function update(patch = {}) {
  Object.assign(data, patch);
  clearTimeout(timer); timer = setTimeout(push, 800);
}

function snapshot() {
  const today = ui.dayKey(), tomorrow = ui.dayKey(ui.addDays(new Date(), 1));
  const tasks = (data.tasks || []).filter(t => !t.done && t.due && t.due <= tomorrow)
    .sort((a, b) => a.due.localeCompare(b.due) || (a.remindAt || 9e15) - (b.remindAt || 9e15)).slice(0, 12)
    .map(t => ({ id: t.id, title: t.title || 'Untitled', due: t.due, time: t.remindAt ? new Date(t.remindAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : null, repeating: !!t.repeat }));
  const habits = (data.habits || []).slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .map(x => ({ id: x.id, name: x.name || 'Habit', done: habitDoneToday(x, today), rest: !!x.rest?.[today] }));
  let money = null;
  if (data.money) {
    const mk = today.slice(0, 7), meta = data.moneyMeta || {};
    const spent = data.money.filter(x => x.kind !== 'income' && (x.day || '').startsWith(mk)).reduce((s, x) => s + (+x.amount || 0), 0);
    const budget = +meta.budget || 0;
    money = { spent: Math.round(spent * 100) / 100, left: budget ? Math.round((budget - spent) * 100) / 100 : null };
    const r = meta.pay ? safeToSpend({ pay: meta.pay, money: data.money, bills: data.bills || [], goals: data.goals || [] }) : null;
    if (r) Object.assign(money, { safe: Math.round(r.safe * 100) / 100, perDay: Math.round(r.perDay * 100) / 100, next: ui.dayKey(r.next) });
  }
  const water = data.profile ? { oz: +(data.water || []).find(w => w.day === today)?.oz || 0, target: +data.profile.waterTarget || 64 } : null;
  return { day: today, tasks, habits, money, water };
}

async function push() {
  if (!(await enabled())) return;
  const snap = snapshot(), json = JSON.stringify(snap);
  if (json === last) return;
  try { await native.call('widget.update', { snapshot: snap }); last = json; } catch (e) { console.warn('widgets', e); }
}

let draining = false;
export async function drain() {
  if (draining || !(await native.has('queue'))) return;
  draining = true;
  try {
    const items = await native.call('queue.drain');
    if (!items?.length) return;
    const done = [];
    for (const it of items) { try { await apply(it); done.push(it.id); } catch (e) { console.warn('queue', it.type, e); } }
    // Writes are saved on the phone right away (and synced when online), so the queue can let go of them.
    if (done.length) await native.call('queue.ack', { ids: done });
    const shared = items.filter(i => done.includes(i.id) && (i.type === 'inbox' || i.type === 'task'));
    if (shared.length) ui.toast(shared.length === 1 ? (shared[0].type === 'task' ? 'Added a shared task' : 'Added to your Inbox') : `Added ${shared.length} shared items`, { icon: 'check' });
  } catch (e) { console.warn('queue', e); } finally { draining = false; }
}

async function apply(it) {
  if (!it?.id) throw new Error('bad item');
  const text = String(it.text || '').slice(0, 5000).trim();
  if (it.type === 'inbox') { if (text) db.col('inbox').set(it.id, { text, createdAt: it.at || Date.now(), source: 'share' }); }
  else if (it.type === 'task') { if (text) db.col('tasks').set(it.id, { ...taskFromText(text), createdAt: it.at || Date.now(), source: 'share' }); }
  else if (it.type === 'habit') { if (it.habitId && /^\d{4}-\d{2}-\d{2}$/.test(it.day || '')) db.col('habits').update(it.habitId, { ['log.' + it.day]: !!it.done }); }
  else if (it.type === 'left') { if (+it.at > 0) db.col('departures').set(it.id, { at: +it.at }); }
  else if (it.type === 'water') {
    // Each glass counts once, even if this runs again.
    const day = /^\d{4}-\d{2}-\d{2}$/.test(it.day || '') ? it.day : ui.dayKey();
    const w = await db.col('water').get(day);
    if (w?.q?.[it.id]) return;
    const oz = Math.max(0, (+w?.oz || 0) + (+it.oz || 0));
    if (w) db.col('water').update(day, { oz, ['q.' + it.id]: true }); else db.col('water').set(day, { day, oz, q: { [it.id]: true } });
  }
  else if (it.type === 'task.done') {
    const t = it.taskId ? await db.col('tasks').get(it.taskId) : null;
    if (!t || t.done) return;
    if (t.repeat && (t.due || '') > (it.day || '')) return; // already rolled forward for that day
    completeTask(db.col('tasks'), { ...t, id: it.taskId });
  }
}
