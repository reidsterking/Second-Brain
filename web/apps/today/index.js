// Today: one screen that pulls from every other app.
import { fetchWeather } from '/apps/weather/index.js';
export async function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const today = ui.dayKey();
  const prof = await db.meta('profile').get();
  const p = ui.page(el, { title: 'Today', subtitle: greeting() });
  const slots = { weather: h('div'), tasks: h('div'), habits: h('div'), food: h('div'), journal: h('div'), goals: h('div') };
  p.content.append(...Object.values(slots));
  const unsubs = [];
  function greeting() { const hr = new Date().getHours(); const n = prof.name ? ', ' + prof.name.split(' ')[0] : ''; return (hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + n + ' · ' + new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); }
  const open = id => { location.hash = '#/' + id; };
  const more = (label, id) => ui.row({ title: label, tint: true, onclick: () => open(id) });

  // Weather
  const loc = await db.meta('weather').get();
  const drawW = w => { slots.weather.innerHTML = ''; slots.weather.append(ui.section(null, [ui.row({ left: ui.glyph('#32ade6', '<img src="/icons/weather.svg">'), title: w ? `${Math.round(w.temp)}° ${w.cond}` : 'Set your location', sub: w ? `${w.place} · H:${Math.round(w.hi)}° L:${Math.round(w.lo)}°` : 'Open Weather to choose a city', chevron: true, onclick: () => open('weather') })])); };
  drawW(JSON.parse(localStorage.getItem('brain.weather') || 'null'));
  if (loc.lat) fetchWeather(loc, prof.unit).then(() => drawW(JSON.parse(localStorage.getItem('brain.weather')))).catch(() => {});

  unsubs.push(db.col('tasks').watch(list => {
    const due = list.filter(t => !t.done && t.due && t.due <= today).sort((a, b) => a.due.localeCompare(b.due));
    slots.tasks.innerHTML = '';
    const rows = due.slice(0, 8).map(t => { const r = ui.row({ left: ui.checkbox(false, v => db.col('tasks').update(t.id, { done: v, doneAt: v ? Date.now() : null })), title: t.title, sub: t.due < today ? 'Overdue · ' + ui.relDay(t.due) : null }); r.style.setProperty('--sep-l', '52px'); if (t.due < today) r.querySelector('.sub').style.color = 'var(--red)'; return r; });
    slots.tasks.append(ui.section(`Tasks · ${due.length} due`, rows.length ? [...rows, more('Open Tasks', 'tasks')] : [ui.row({ title: 'Nothing due today', sub: 'Enjoy it.' }), more('Open Tasks', 'tasks')]));
  }, { order: null }));

  unsubs.push(db.col('habits').watch(list => {
    const hs = list.filter(x => !x.archived);
    slots.habits.innerHTML = '';
    if (!hs.length) return;
    const done = hs.filter(x => x.log?.[today]).length;
    slots.habits.append(ui.section(`Habits · ${done}/${hs.length}`, hs.map(hb => { const r = ui.row({ left: ui.checkbox(!!hb.log?.[today], v => db.col('habits').update(hb.id, { ['log.' + today]: v })), title: hb.name }); r.style.setProperty('--sep-l', '52px'); return r; })));
  }, { order: 'createdAt', dir: 'asc' }));

  unsubs.push(db.col('food').watch(list => {
    const xs = list.filter(x => x.day === today);
    const cal = xs.reduce((s, x) => s + (+x.cal || 0), 0), pro = xs.reduce((s, x) => s + (+x.protein || 0), 0);
    const target = prof.calorieTarget || 2200;
    slots.food.innerHTML = '';
    const r = ui.row({ left: ui.glyph('#30b0c7', '<img src="/icons/food.svg">'), title: `${cal.toLocaleString()} / ${target.toLocaleString()} cal`, sub: `${Math.round(pro)}g protein${prof.proteinTarget ? ' of ' + prof.proteinTarget + 'g' : ''} · ${xs.length} items`, chevron: true, onclick: () => open('food') });
    r.querySelector('.main').append(h('div.progress', { style: { marginTop: '8px' } }, h('i', { style: { width: Math.min(100, cal / target * 100) + '%', background: 'var(--teal)' } })));
    slots.food.append(ui.section('Food', [r]));
  }, { order: null }));

  db.col('journal').get(today).then(e => {
    slots.journal.append(ui.section('Journal', [ui.row({ left: ui.glyph('#af52de', '<img src="/icons/journal.svg">'), title: e ? 'Today’s entry written' : 'Write today’s entry', sub: e?.body ? e.body.slice(0, 90) : 'A few lines is enough.', chevron: true, onclick: () => { location.hash = '#/journal/' + today; } })]));
  }).catch(() => {});

  unsubs.push(db.col('goals').watch(list => {
    const gs = list.filter(g => (g.status || 'active') === 'active').slice(0, 3);
    slots.goals.innerHTML = '';
    if (!gs.length) return;
    const pct = g => g.milestones?.length ? Math.round(100 * g.milestones.filter(m => m.done).length / g.milestones.length) : (g.progress || 0);
    slots.goals.append(ui.section('Goals', gs.map(g => { const r = ui.row({ title: g.title, detail: pct(g) + '%', onclick: () => { location.hash = '#/goals/' + g.id; } }); r.querySelector('.main').append(h('div.progress', { style: { marginTop: '8px' } }, h('i', { style: { width: pct(g) + '%', background: 'var(--orange)' } }))); return r; })));
  }, { order: 'createdAt', dir: 'asc' }));

  return { unmount: () => unsubs.forEach(u => u()) };
}
