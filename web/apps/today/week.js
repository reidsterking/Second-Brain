// Your Week: the last 7 days across every app, compared with the 7 before.
import { CATS, guessCat } from '/apps/money/index.js';
import { goalPct } from '/core/progress.js';
import * as mg from '/apps/money/goals.js';

export async function showWeek(ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const s = ui.sheet({ title: 'Your Week' });
  s.body.append(h('div', { style: { padding: '40px', textAlign: 'center', color: 'var(--label-2)' } }, 'Adding up your week…'));
  const L = c => db.col(c).list({ order: null }).catch(() => []);
  const [tasks, habits, money, workouts, food, journal, goals, moneyGoals, people, shifts, prof] = await Promise.all(
    ['tasks', 'habits', 'money', 'workouts', 'food', 'journal', 'goals', 'money_goals', 'people', 'shifts'].map(L).concat(db.meta('profile').get()));

  const now = new Date(), keys = [], prevKeys = [];
  for (let i = 6; i >= 0; i--) keys.push(ui.dayKey(ui.addDays(now, -i)));
  for (let i = 13; i >= 7; i--) prevKeys.push(ui.dayKey(ui.addDays(now, -i)));
  const inWeek = k => k >= keys[0] && k <= keys[6], inPrev = k => k >= prevKeys[0] && k <= prevKeys[6];
  const fmt = n => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const span = `${ui.parseDay(keys[0]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
  const color = id => ctx.registry?.apps?.find(a => a.id === id)?.color || '#8e8e93';
  const icon = id => ui.glyph(color(id), `<img src="/icons/${id}.svg" alt="">`);
  const trend = (a, b, betterUp = true, unit = x => x) => {
    if (!b) return null; const d = a - b; if (Math.abs(d) < 0.5) return h('span', { style: { color: 'var(--label-2)' } }, 'Same as last week');
    const good = betterUp ? d > 0 : d < 0;
    return h('span', { style: { color: good ? 'var(--green)' : 'var(--orange)' } }, `${unit(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than last week`);
  };
  const stat = (id, title, big, sub, onclick) => ui.row({ left: icon(id), title: h('span', [h('b.num', big), ' ', title]), sub, clamp: false, chevron: !!onclick, onclick });
  const go = hash => { s.close(); location.hash = hash; };
  const rows = [];

  // Work: shifts and tips
  const sw = shifts.filter(x => x.end && inWeek(ui.dayKey(new Date(x.start)))), sp = shifts.filter(x => x.end && inPrev(ui.dayKey(new Date(x.start))));
  if (sw.length) {
    const tips = sw.reduce((a, x) => a + (+x.tips || 0), 0), hrs = sw.reduce((a, x) => a + (x.end - x.start) / 36e5, 0), prevTips = sp.reduce((a, x) => a + (+x.tips || 0), 0);
    if (!tips) rows.push(stat('notes', Math.round(hrs) === 1 ? 'hour worked' : 'hours worked', String(Math.round(hrs)), `${sw.length} shift${sw.length === 1 ? '' : 's'}`, () => go('#/notes/work')));
    else rows.push(stat('notes', 'in tips', fmt(tips), h('span', [trend(tips, prevTips, true, fmt) || '', h('span', { style: { color: 'var(--label-2)' } }, `${prevTips ? ' · ' : ''}${sw.length} shift${sw.length === 1 ? '' : 's'}, ${Math.round(hrs)} hours${hrs > .5 ? `, ${fmt(tips / hrs)}/hr` : ''}`)]), () => go('#/notes/work')));
  }

  // Tasks
  const doneT = tasks.filter(t => t.doneAt && inWeek(ui.dayKey(new Date(t.doneAt)))).length, prevT = tasks.filter(t => t.doneAt && inPrev(ui.dayKey(new Date(t.doneAt)))).length;
  rows.push(stat('tasks', doneT === 1 ? 'task done' : 'tasks done', String(doneT), trend(doneT, prevT), () => go('#/tasks')));

  // Habits: each habit against its own target (daily minus rest days, or its weekly goal)
  const hs = habits.filter(x => !x.archived);
  let best = null;
  if (hs.length) {
    let hit = 0, want = 0;
    for (const x of hs) {
      const n = keys.filter(k => x.log?.[k]).length, goal = x.perWeek || keys.filter(k => !x.rest?.[k]).length;
      hit += Math.min(n, goal); want += goal;
      const r = goal ? n / goal : 0; if (!best || r > best.r) best = { name: x.name, r, n };
    }
    const pct = want ? Math.round(hit / want * 100) : 0;
    rows.push(stat('habits', 'of habits hit', pct + '%', best && best.n ? `Best: ${best.name}, ${best.n} of 7 days` : 'A fresh start this week', () => go('#/habits')));
  }

  // Money
  const exp = x => x.kind !== 'income';
  const spent = money.filter(x => exp(x) && inWeek(x.day || '')).reduce((t, x) => t + (+x.amount || 0), 0);
  const prevSpent = money.filter(x => exp(x) && inPrev(x.day || '')).reduce((t, x) => t + (+x.amount || 0), 0);
  if (spent || prevSpent) {
    const by = {}; money.filter(x => exp(x) && inWeek(x.day || '')).forEach(x => { const c = x.category || guessCat(x.note); by[c] = (by[c] || 0) + (+x.amount || 0); });
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    const topName = top ? (CATS.find(c => c[0] === top[0]) || CATS[CATS.length - 1])[1] : null;
    rows.push(stat('money', 'spent', fmt(spent), h('span', [trend(spent, prevSpent, false, fmt) || '', top ? h('span', { style: { color: 'var(--label-2)' } }, `${prevSpent ? ' · ' : ''}Most on ${topName} (${fmt(top[1])})`) : '']), () => go('#/money')));
  }

  // Workouts
  const ws = workouts.filter(w => inWeek(w.day || '') && (w.finishedAt || (w.exercises || []).some(e => (e.sets || []).some(x => x.done))));
  const prevW = workouts.filter(w => inPrev(w.day || '') && (w.finishedAt || (w.exercises || []).some(e => (e.sets || []).some(x => x.done)))).length;
  if (ws.length || prevW) {
    const sets = ws.reduce((t, w) => t + (w.exercises || []).reduce((u, e) => u + (e.sets || []).filter(x => x.done).length, 0), 0);
    rows.push(stat('workout', ws.length === 1 ? 'workout' : 'workouts', String(ws.length), h('span', [trend(ws.length, prevW) || '', sets ? h('span', { style: { color: 'var(--label-2)' } }, `${prevW ? ' · ' : ''}${sets} sets`) : '']), () => go('#/workout')));
  }

  // Food
  const foodDays = keys.filter(k => food.some(f => f.day === k));
  if (foodDays.length) {
    const avg = Math.round(foodDays.reduce((t, k) => t + food.filter(f => f.day === k).reduce((u, f) => u + (+f.cal || 0), 0), 0) / foodDays.length);
    const target = prof.calorieTarget || 2200;
    rows.push(stat('food', 'calories a day', avg.toLocaleString(), `Logged ${foodDays.length} of 7 days · goal ${target.toLocaleString()}`, () => go('#/food')));
  }

  // Journal
  const js = journal.filter(e => inWeek(e.day || ''));
  if (js.length || journal.length) {
    const moods = js.filter(e => e.mood).map(e => e.mood), avgMood = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : 0;
    const word = avgMood >= 4.5 ? 'Great' : avgMood >= 3.5 ? 'Good' : avgMood >= 2.5 ? 'Okay' : avgMood >= 1.5 ? 'Low' : avgMood ? 'Rough' : null;
    rows.push(stat('journal', js.length === 1 ? 'journal entry' : 'journal entries', String(js.length), word ? `Mood mostly ${word.toLowerCase()}` : js.length ? null : 'Write a few lines tonight?', () => go('#/journal')));
  }

  // People
  const talked = people.filter(p => p.lastContact && inWeek(ui.dayKey(new Date(p.lastContact))));
  if (talked.length) rows.push(stat('people', talked.length === 1 ? 'person you caught up with' : 'people you caught up with', String(talked.length), talked.slice(0, 3).map(p => p.name).join(', ') + (talked.length > 3 ? '…' : ''), () => go('#/people')));

  // Goals: money goals' progress this week, then life goals
  const gRows = [];
  for (const g of moneyGoals.filter(x => !mg.isDone(x) || (x.doneAt && inWeek(ui.dayKey(new Date(x.doneAt)))))) {
    const put = (g.log || []).filter(x => inWeek(x.day || '')).reduce((t, x) => t + (+x.amount || 0), 0);
    gRows.push(ui.row({ title: g.name, sub: mg.isDone(g) ? (g.kind === 'save' ? 'Reached this week' : 'Paid off this week') : put ? `${fmt(put)} ${g.kind === 'save' ? 'saved' : 'paid'} this week` : 'Nothing added this week', detail: Math.round(mg.pct(g)) + '%', chevron: true, onclick: () => go('#/money/goal/' + g.id) }));
  }
  for (const g of goals.filter(x => (x.status || 'active') === 'active')) gRows.push(ui.row({ title: g.title, sub: g.area || null, detail: goalPct(g, tasks, hs) + '%', chevron: true, onclick: () => go('#/goals/' + g.id) }));

  s.body.innerHTML = '';
  s.body.append(h('div', { style: { padding: '4px 20px 14px', color: 'var(--label-2)' } }, span),
    ui.section(null, rows),
    gRows.length ? ui.section('Goals', gRows) : null,
    goals.some(x => (x.status || 'active') === 'active') ? h('div.section', h('button.btn', { onclick: () => go('#/goals/review') }, 'Plan Next Week')) : null,
    h('div', { style: { height: '24px' } }));
}
