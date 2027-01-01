// Today: one screen that pulls from every other app.
import { fetchWeather } from '/apps/weather/index.js';
import { describeAt } from '/core/when.js';
import { habitDoneToday, goalPct, completeTask } from '/core/progress.js';
import { nextDue, daysUntil } from '/core/bills.js';
import { nextBirthday } from '/apps/people/index.js';
import { showWeek } from './week.js';

export async function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const today = ui.dayKey();
  const prof = await db.meta('profile').get();
  const p = ui.page(el, { title: 'Today', subtitle: new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) });
  const slots = { rings: h('div'), week: h('div'), shift: h('div'), soon: h('div'), next: h('div'), habits: h('div'), food: h('div'), water: h('div'), journal: h('div'), goals: h('div'), weekEnd: h('div') };
  p.content.append(...Object.values(slots));
  const unsubs = [], data = { tasks: [], habits: [], food: [] };
  const open = hash => { location.hash = hash; };
  const target = prof.calorieTarget || 2200;

  // Three rings: tasks, habits, calories
  const ring = (pct, color, value, label) => h('div', { style: { textAlign: 'center' } }, [
    h('div.ring', { style: { '--p': Math.round(Math.min(1, pct) * 100), '--c': color, '--size': '92px', '--w': '10px' } }, h('div', h('div.num', { style: { font: '700 1.25rem/1 var(--rounded)' } }, value))),
    h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', marginTop: '8px', fontWeight: '600' } }, label)]);
  function drawRings() {
    const t = data.tasks, doneT = t.filter(x => x.done && x.doneAt && ui.dayKey(x.doneAt) === today).length, openT = t.filter(x => !x.done && x.due && x.due <= today).length;
    const hs = data.habits.filter(x => !x.rest?.[today]), doneH = hs.filter(x => habitDoneToday(x, today)).length;
    const cal = data.food.reduce((s, x) => s + (+x.cal || 0), 0);
    const w = JSON.parse(localStorage.getItem('brain.weather') || 'null');
    slots.rings.innerHTML = '';
    slots.rings.append(h('div.section', h('div.card', [
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '14px' } }, [
        h('div', { style: { font: '600 1.0625rem var(--font)' } }, openT ? `${openT} left to do` : doneT ? 'Today is handled' : 'A clear day'),
        w ? h('button', { onclick: () => open('#/weather'), style: { color: 'var(--label-2)', fontSize: '.9375rem' } }, `${Math.round(w.temp)}° ${w.cond || ''}`) : null]),
      h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr' } }, [
        ring((doneT) / Math.max(1, doneT + openT), 'var(--blue)', `${doneT}/${doneT + openT}`, 'To Do'),
        ring(hs.length ? doneH / hs.length : 0, '#ff6482', `${doneH}/${hs.length}`, 'Habits'),
        ring(cal / target, 'var(--teal)', cal >= 1000 ? (cal / 1000).toFixed(1) + 'k' : String(cal), 'Calories')]),
    ])));
  }

  const loc = await db.meta('weather').get();
  if (loc.lat) fetchWeather(loc, prof.unit).then(drawRings).catch(() => {});

  unsubs.push(db.col('tasks').watch(list => {
    data.tasks = list; drawRings();
    const due = list.filter(t => !t.done && t.due && t.due <= today).sort((a, b) => (a.remindAt || 9e15) - (b.remindAt || 9e15) || a.due.localeCompare(b.due));
    slots.next.innerHTML = '';
    const rows = due.slice(0, 6).map(t => ui.row({
      left: ui.checkbox(false, v => { if (!v) return; const r = completeTask(db.col('tasks'), t); ui.haptic('success'); ui.toast(r === 'rolled' ? 'Done for today' : 'Completed', r === 'done' ? { action: 'Undo', onAction: () => db.col('tasks').update(t.id, { done: false, doneAt: null }) } : {}); }, 'Complete ' + t.title),
      title: t.title, sub: t.due < today && !t.repeat ? 'Overdue · ' + ui.relDay(t.due) : t.remindAt ? describeAt(t.remindAt) : t.repeat ? 'Repeats' : null, onclick: () => open('#/tasks'),
    }));
    rows.forEach(r => r.style.setProperty('--sep-l', '54px'));
    rows.forEach((r, i) => { if (due[i].due < today && !due[i].repeat) r.querySelector('.sub').style.color = 'var(--red)'; });
    slots.next.append(ui.section('Up Next', rows.length ? rows : [ui.row({ title: 'Nothing due today', sub: 'Add one in Reminders.' })], null, { big: true, action: { label: 'Reminders', onclick: () => open('#/tasks') } }));
  }, { order: null }));

  unsubs.push(db.col('habits').watch(list => {
    const hs = list.filter(x => !x.archived); data.habits = hs; drawRings();
    slots.habits.innerHTML = '';
    if (!hs.length) return;
    slots.habits.append(h('div', { style: { marginBottom: '26px' } }, [
      h('div.section-title', { style: { padding: '0 20px 10px' } }, 'Habits'),
      h('div.chips', hs.filter(hb => !hb.rest?.[today]).map(hb => { const on = habitDoneToday(hb, today);
        return h('button.chip' + (on ? '.on' : ''), { style: { '--tint': '#ff6482' }, 'aria-pressed': String(on), onclick: () => { ui.haptic(on ? 'light' : 'success'); db.col('habits').update(hb.id, { ['log.' + today]: !on }); } },
          [on ? h('span', { html: ui.icons.check, style: { display: 'inline-flex', width: '16px', height: '16px' } }) : null, hb.name]); }))]));
  }, { order: 'createdAt', dir: 'asc' }));

  unsubs.push(db.col('food').watch(list => {
    const xs = list.filter(x => x.day === today); data.food = xs; drawRings();
    const sum = k => Math.round(xs.reduce((s, x) => s + (+x[k] || 0), 0));
    slots.food.innerHTML = '';
    const left = target - sum('cal');
    slots.food.append(h('div.section', [h('div.head.big', [h('span', 'Food'), h('button.more', { onclick: () => open('#/food') }, 'Log')]),
      h('button.card', { style: { width: '100%', textAlign: 'left', display: 'block' }, onclick: () => open('#/food') }, [
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '6px' } }, [h('span.num', { style: { font: '700 1.75rem/1 var(--rounded)' } }, Math.abs(left).toLocaleString()), h('span', { style: { color: 'var(--label-2)' } }, left >= 0 ? 'calories left' : 'calories over')]),
        h('div.progress', { style: { margin: '12px 0' } }, h('i', { style: { width: Math.min(100, sum('cal') / target * 100) + '%', background: 'var(--teal)' } })),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', fontSize: '.875rem', color: 'var(--label-2)' } },
          [['Protein', 'protein'], ['Carbs', 'carbs'], ['Fat', 'fat']].map(([l, k]) => h('div', [h('b.num', { style: { color: 'var(--label)', fontSize: '1.0625rem' } }, sum(k) + 'g'), h('div', l)])))])]));
  }, { order: null }));

  // On shift: how long you've been working, one tap to the Work tab to end it
  unsubs.push(db.col('shifts').watch(list => {
    const cur = list.find(s => !s.end); slots.shift.innerHTML = '';
    if (!cur) return;
    const m = Math.round((Date.now() - cur.start) / 6e4);
    slots.shift.append(ui.section(null, [ui.row({ left: ui.glyph('#34c759', 'clock'), title: 'On shift', sub: `Since ${new Date(cur.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · ${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`, detail: 'End', chevron: true, onclick: () => open('#/notes/work') })]));
  }, { order: null }));

  // Water: today's glasses, with a quick +1
  const wTarget = prof.waterTarget || 64;
  unsubs.push(db.col('water').watch(list => {
    const oz = +list.find(w => w.day === today)?.oz || 0;
    slots.water.innerHTML = '';
    const plus = h('button', { 'aria-label': 'Add a glass of water', onclick: e => { e.stopPropagation(); db.col('water').set(today, { day: today, oz: oz + 8 }); ui.haptic('light'); }, style: { height: '30px', padding: '0 12px', borderRadius: '15px', background: 'var(--blue)', color: '#fff', fontWeight: '600', fontSize: '.875rem' } }, '+ Glass');
    const r = ui.row({ left: ui.glyph('#32ade6', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5s6 6.4 6 10.6a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z"/></svg>'),
      title: 'Water', sub: `${oz} of ${wTarget} oz${oz >= wTarget ? ' · goal reached' : ''}`, right: plus, onclick: () => open('#/food') });
    r.querySelector('.main').append(h('div.progress', { style: { marginTop: '8px' } }, h('i', { style: { width: Math.min(100, oz / wTarget * 100) + '%', background: '#32ade6' } })));
    slots.water.append(ui.section(null, [r]));
  }, { order: null }));

  db.col('journal').get(today).then(e => {
    slots.journal.append(ui.section('Journal', [ui.row({ left: ui.glyph('#2c2c2e', '<img src="/icons/journal.svg" alt="">'), title: e ? 'Today’s entry' : 'How was today?', sub: e?.body ? e.body.slice(0, 90) : 'A few lines is enough.', chevron: true, onclick: () => open('#/journal/' + today) })], null, { big: true }));
  }).catch(() => {});

  unsubs.push(db.col('goals').watch(list => {
    const gs = list.filter(g => (g.status || 'active') === 'active').slice(0, 3);
    slots.goals.innerHTML = '';
    if (!gs.length) return;
    const pct = g => goalPct(g, data.tasks, data.habits);
    slots.goals.append(ui.section('Goals', gs.map(g => { const r = ui.row({ title: g.title, detail: pct(g) + '%', onclick: () => open('#/goals/' + g.id) }); r.querySelector('.main').append(h('div.progress', { style: { marginTop: '8px' } }, h('i', { style: { width: pct(g) + '%', background: 'var(--orange)' } }))); return r; }), null, { big: true }));
  }, { order: 'createdAt', dir: 'asc' }));

  // Coming up: birthdays and bills in the next two days
  Promise.all([db.col('people').list({ order: null }).catch(() => []), db.col('bills').list({ order: null }).catch(() => [])]).then(([people, bills]) => {
    const rows = [], now = new Date();
    for (const x of people) {
      if (!x.birthday) continue;
      const nb = nextBirthday(x.birthday, now), b = nb.date, n = nb.days;
      if (n <= 2) rows.push(ui.row({ left: ui.glyph('#ff2d55', 'gift'), title: `${x.name}’s birthday`, detail: nb.turns ? `Turns ${nb.turns}` : null, sub: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : b.toLocaleDateString(undefined, { weekday: 'long' }), chevron: true, onclick: () => open('#/people/' + x.id) }));
    }
    for (const b of bills) { const d = nextDue(b); if (!d) continue; const n = daysUntil(d); if (n <= 2) rows.push(ui.row({ left: ui.glyph('#636366', 'repeat'), title: b.name, sub: n < 0 ? 'Overdue' : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : 'Due ' + d.toLocaleDateString(undefined, { weekday: 'long' }), detail: (+b.amount || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' }), chevron: true, onclick: () => open('#/money') })); }
    if (rows.length) slots.soon.append(ui.section('Coming Up', rows, null, { big: true }));
  });

  // Your Week: up top on Sunday and Monday, at the bottom the rest of the week.
  const dow = new Date().getDay();
  slots[dow === 0 || dow === 1 ? 'week' : 'weekEnd'].append(ui.section(null, [ui.row({ left: ui.glyph('#ff9500', 'calendar'), title: 'Your Week', sub: dow === 0 || dow === 1 ? 'See how the last 7 days went.' : 'The last 7 days at a glance.', chevron: true, onclick: () => showWeek(ctx) })]));
  const route = path => { if (path[0] === 'week') showWeek(ctx); };
  return { route, unmount: () => unsubs.forEach(u => u()) };
}
