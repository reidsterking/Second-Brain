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
  // Glass look (2.18.0): aurora behind the page, hero sentence up top
  p.view.classList.add('today-glass', 'intro');
  p.view.prepend(h('div.aurora', { 'aria-hidden': 'true' }, [h('i'), h('i'), h('i')]));
  setTimeout(() => p.view.classList.remove('intro'), 1600);
  const hero = h('div.tg-hero');
  p.content.before(hero);
  const slots = { rings: h('div'), week: h('div'), shift: h('div'), soon: h('div'), next: h('div'), habits: h('div'), food: h('div'), water: h('div'), journal: h('div'), goals: h('div'), weekEnd: h('div') };
  p.content.append(...Object.values(slots));
  const unsubs = [], data = { tasks: [], habits: [], food: [] };
  const open = hash => { location.hash = hash; };
  const target = prof.calorieTarget || 2200;

  // Three glowing rings: tasks, habits, calories. Each remembers its last value so updates sweep from there.
  const RR = 40, CIRC = 2 * Math.PI * RR, lastPct = {};
  const ring = (key, pct, c1, c2, value, label) => {
    const p0 = lastPct[key] ?? 0, p1 = Math.max(0, Math.min(1, pct)); lastPct[key] = p1;
    const wrap = h('div.tg-ring', { role: 'img', 'aria-label': `${label}: ${value}` }, [
      h('div.dial', { html: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="tg-${key}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs>`
        + `<circle class="ticks" cx="50" cy="50" r="49"/><circle class="track" cx="50" cy="50" r="${RR}"/>`
        + `<circle class="fill" cx="50" cy="50" r="${RR}" stroke="url(#tg-${key})" style="--glow:${c1}" stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC * (1 - p0) + (p0 ? 0 : .01)}"/></svg>` }, h('div.val.num', value)),
      h('div.lbl', label)]);
    const fill = wrap.querySelector('.fill');
    if (p1 === 0) fill.style.opacity = '0';
    requestAnimationFrame(() => requestAnimationFrame(() => fill.setAttribute('stroke-dashoffset', CIRC * (1 - p1))));
    return wrap;
  };
  function drawRings() {
    const t = data.tasks, doneT = t.filter(x => x.done && x.doneAt && ui.dayKey(x.doneAt) === today).length, openT = t.filter(x => !x.done && x.due && x.due <= today).length;
    const hs = data.habits.filter(x => !x.rest?.[today]), doneH = hs.filter(x => habitDoneToday(x, today)).length;
    const cal = data.food.reduce((s, x) => s + (+x.cal || 0), 0);
    const w = JSON.parse(localStorage.getItem('brain.weather') || 'null');
    // Hero: one sentence about the day, then the weather (or habits) in a softer voice
    const lead = openT ? `${openT} left to do.` : doneT ? 'Today is handled.' : 'A clear day.';
    const tail = w ? h('button', { onclick: () => open('#/weather'), 'aria-label': `Weather: ${Math.round(w.temp)} degrees, ${w.cond || ''}` }, `${Math.round(w.temp)}°${w.cond ? ' and ' + w.cond.toLowerCase() : ''}.`)
      : hs.length ? `${doneH} of ${hs.length} habits done.` : null;
    hero.replaceChildren(h('div.tg-eyebrow', new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
      h('h1', [lead, tail ? ' ' : null, tail ? h('span.soft', tail) : null]));
    slots.rings.innerHTML = '';
    slots.rings.append(h('div.section', h('div.card', { style: { padding: '18px 10px 16px' } }, h('div.tg-rings', [
      ring('todo', doneT / Math.max(1, doneT + openT), '#0a84ff', '#64d2ff', `${doneT}/${doneT + openT}`, 'To Do'),
      ring('habits', hs.length ? doneH / hs.length : 0, '#ff4f7b', '#ffa8bd', `${doneH}/${hs.length}`, 'Habits'),
      ring('cal', cal / target, '#14b8a6', '#7ef0dc', cal >= 1000 ? (cal / 1000).toFixed(1) + 'k' : String(cal), 'Calories')]))));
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
    slots.habits.append(h('div.tg-habits', { style: { marginBottom: '26px' } }, [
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

  // Water: a glass that fills as you drink, with quick −/+ 8 oz. Built once so the water level can glide.
  const wTarget = prof.waterTarget || 64;
  let waterOz = 0;
  const WTOP = 10, WBOT = 102, wave = 'M-80 6 Q-70 1 -60 6 T-40 6 T-20 6 T0 6 T20 6 T40 6 T60 6 T80 6 T100 6 T120 6 T140 6 T160 6 V160 H-80 Z';
  const glassPath = 'M7 10 L73 10 L65 97 Q64.3 102 59 102 L21 102 Q15.7 102 15 97 Z';
  const wCard = h('div.card.tg-water', { role: 'button', tabindex: '0', onclick: () => open('#/food') });
  wCard.innerHTML = `<svg class="tumbler" viewBox="0 0 80 110" aria-hidden="true"><defs>
      <clipPath id="tg-wclip"><path d="${glassPath}"/></clipPath>
      <linearGradient id="tg-wfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fe3ff"/><stop offset="1" stop-color="#0a6cff"/></linearGradient>
      <linearGradient id="tg-wglass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".22" stop-color="#fff" stop-opacity=".08"/><stop offset=".78" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient></defs>
    <path d="${glassPath}" fill="url(#tg-wglass)"/>
    <g clip-path="url(#tg-wclip)"><g class="level" style="transform:translateY(${WBOT - 6}px)">
      <path class="w2" d="${wave}" fill="#5cc8ff" opacity=".45" transform="translate(0,-2)"/>
      <path class="w1" d="${wave}" fill="url(#tg-wfill)"/>
      <circle class="bub" cx="30" cy="40" r="1.6" fill="#fff"/><circle class="bub" cx="46" cy="50" r="1.2" fill="#fff"/><circle class="bub" cx="38" cy="44" r="1" fill="#fff"/></g></g>
    <path class="edge" d="${glassPath}" fill="none" stroke-width="1.3"/>
    <path d="M13 18 L19 92" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/>
    <ellipse class="edge" cx="40" cy="10" rx="33" ry="2.6" fill="none" stroke-width="1.1"/>
    <ellipse cx="40" cy="101" rx="21" ry="2" fill="rgba(255,255,255,.35)"/></svg>`;
  const wBig = h('div.big.num'), wOf = h('div.of');
  const setWater = oz => { db.col('water').set(today, { day: today, oz: Math.max(0, oz) }); ui.haptic('light'); };
  const minus = h('button.minus', { 'aria-label': 'Remove 8 ounces', onclick: e => { e.stopPropagation(); if (waterOz > 0) setWater(waterOz - 8); } }, '−');
  const plusB = h('button.plus', { 'aria-label': 'Add a glass of water, 8 ounces', onclick: e => { e.stopPropagation(); setWater(waterOz + 8); } }, '+ 8 oz');
  wCard.append(h('div', { style: { flex: '1', minWidth: '0' } }, [h('div.kicker', 'Water'), wBig, wOf, h('div.btns', [minus, plusB])]));
  slots.water.append(h('div.section', wCard));
  unsubs.push(db.col('water').watch(list => {
    waterOz = +list.find(w => w.day === today)?.oz || 0;
    const pct = Math.min(1, waterOz / wTarget);
    wBig.replaceChildren(String(waterOz), h('small', 'oz'));
    wOf.textContent = waterOz >= wTarget ? `Goal of ${wTarget} oz reached` : `of ${wTarget} oz · ${Math.ceil((wTarget - waterOz) / 8)} glasses to go`;
    wCard.setAttribute('aria-label', `Water, ${waterOz} of ${wTarget} ounces`);
    minus.disabled = waterOz <= 0; minus.style.opacity = waterOz <= 0 ? '.4' : '';
    wCard.querySelector('.level').style.transform = `translateY(${WBOT - (WBOT - WTOP) * pct - 6 + (pct ? 0 : 4)}px)`;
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
