// Food: describe what you ate; Brain works out the items, asks about portions when needed, and fills in calories.
// Calories come from the built-in table (foods.js). Apple Intelligence only helps read your words, and estimates
// foods the table doesn't know (marked "Estimate"). Everything is editable before saving.
// Data: food { day, meal, name, cal, protein, carbs, fat, qty?, serving?, source?: 'table'|'estimate'|'manual' }
import { match, quantity, nutrition, splitMeal, sizeWord } from './foods.js';
import * as ai from '/core/ai.js';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const mealNow = () => { const h = new Date().getHours(); return h < 10.5 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snacks'; };

export async function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const food = db.col('food');
  const prof = await db.meta('profile').get();
  const target = prof.calorieTarget || 2200, pTarget = prof.proteinTarget || 0;
  let all = [], day = ui.dayKey();
  const sum = (xs, k) => Math.round(xs.reduce((s, x) => s + (+x[k] || 0), 0));

  const box = h('textarea', { placeholder: 'Describe what you ate', rows: 1, 'aria-label': 'Describe what you ate', enterkeyhint: 'go' });
  const send = h('button.send', { 'aria-label': 'Add meal', html: ui.icons.send, disabled: true, onclick: () => analyze(box.value) });
  const p = ui.page(el, { title: 'Food', actions: [{ icon: 'plus', aria: 'Add food by hand', onclick: () => edit() }], toolbar: h('div.composer.glass', [box, send]) });
  const head = h('div'), list = h('div');
  p.content.append(head, list);
  box.addEventListener('input', () => { send.disabled = !box.value.trim(); box.style.height = 'auto'; box.style.height = Math.min(120, box.scrollHeight) + 'px'; });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (box.value.trim()) analyze(box.value); } });

  const unsub = food.watch(l => { all = l; render(); }, { order: 'createdAt', dir: 'asc' });

  function render() {
    const xs = all.filter(x => x.day === day), cal = sum(xs, 'cal'), left = target - cal;
    head.innerHTML = '';
    head.append(h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', margin: '-6px 16px 14px' } }, [
      h('button.nav-btn.icon-only', { 'aria-label': 'Previous day', html: ui.icons.back, onclick: () => { day = ui.dayKey(ui.addDays(ui.parseDay(day), -1)); render(); } }),
      h('div', { style: { minWidth: '130px', textAlign: 'center', fontWeight: '600' } }, ui.relDay(day)),
      h('button.nav-btn.icon-only', { 'aria-label': 'Next day', html: ui.icons.back, style: { transform: 'scaleX(-1)', visibility: day === ui.dayKey() ? 'hidden' : 'visible' }, onclick: () => { day = ui.dayKey(ui.addDays(ui.parseDay(day), 1)); render(); } })]),
      h('div.section', h('div.card', { style: { display: 'flex', gap: '18px', alignItems: 'center' } }, [
        h('div.ring', { style: { '--p': Math.min(100, Math.round(cal / target * 100)), '--c': left < 0 ? 'var(--orange)' : 'var(--teal)', '--size': '120px', '--w': '12px', margin: '0' } },
          h('div', [h('div.r-v.num', { style: { fontSize: '1.75rem' } }, Math.abs(left).toLocaleString()), h('div.r-k', left >= 0 ? 'left' : 'over')])),
        h('div', { style: { flex: '1', display: 'flex', flexDirection: 'column', gap: '10px' } }, [
          macro('Eaten', cal, target, 'var(--teal)', ''),
          macro('Protein', sum(xs, 'protein'), pTarget, 'var(--pink)', 'g'),
          macro('Carbs', sum(xs, 'carbs'), 0, 'var(--orange)', 'g'),
          macro('Fat', sum(xs, 'fat'), 0, 'var(--yellow)', 'g')])])));
    list.innerHTML = '';
    for (const m of MEALS) {
      const ms = xs.filter(x => (x.meal || 'Snacks') === m);
      if (!ms.length && m !== mealNow()) continue;
      list.append(ui.section(`${m}${ms.length ? ' · ' + sum(ms, 'cal') + ' cal' : ''}`, [
        ...ms.map(x => ui.swipe(ui.row({ title: x.name, sub: [x.qty && x.serving ? `${+x.qty} × ${x.serving}` : null, x.protein ? `${Math.round(x.protein)}g protein` : null, x.source === 'estimate' ? 'Estimate' : null].filter(Boolean).join(' · '), detail: String(x.cal || 0), onclick: () => edit(x) }),
          [{ label: 'Delete', onclick: () => { const { id, ...copy } = x; food.remove(id); ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => food.set(id, copy) }); } }])),
        ui.row({ title: 'Add ' + m.replace(/s$/, ''), tint: true, onclick: () => { box.focus(); box.dataset.meal = m; } })]));
    }
    if (!xs.length) list.append(h('div.suggest', ['2 eggs, toast with butter and a coffee', 'Chicken burrito bowl', 'Greek yogurt with berries and honey'].map(s => h('button', { onclick: () => { box.value = s; box.dispatchEvent(new Event('input')); box.focus(); } }, s))));
  }
  function macro(label, v, max, color, unit) {
    return h('div', [h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '.8125rem' } }, [h('span', { style: { color: 'var(--label-2)', fontWeight: '600' } }, label), h('span.num', `${v.toLocaleString()}${unit}${max ? ' / ' + max.toLocaleString() + unit : ''}`)]),
      max ? h('div.progress', { style: { marginTop: '4px', height: '5px' } }, h('i', { style: { width: Math.min(100, v / max * 100) + '%', background: color } })) : null]);
  }

  /* ---------- Describe a meal ---------- */
  async function analyze(text) {
    text = text.trim(); if (!text) return;
    const meal = box.dataset.meal || (day === ui.dayKey() ? mealNow() : 'Lunch');
    delete box.dataset.meal; box.value = ''; box.style.height = ''; send.disabled = true;
    const s = ui.sheet({ title: 'Check Your Meal', done: 'Save', onDone: () => save() });
    const body = h('div');
    s.body.append(h('div.section', h('div', { style: { color: 'var(--label-2)', fontSize: '.9375rem', padding: '0 4px' } }, `“${text}”`)), body);
    body.append(h('div.section', h('div.card', [h('div.shimmer', { style: { height: '18px', width: '60%' } }), h('div.shimmer', { style: { height: '18px', width: '80%', marginTop: '12px' } }), h('div', { style: { color: 'var(--label-2)', fontSize: '.875rem', marginTop: '12px' } }, 'Looking up each food…')])));
    let items = await readItems(text);
    let mealSel = meal;
    function draw() {
      body.innerHTML = '';
      const asks = items.filter(it => it.ask && !it.answered);
      asks.slice(0, 1).forEach(it => {
        const opts = it.ask === 'count' ? [[1, '1'], [2, '2'], [3, '3'], [4, '4']] : [[0.7, 'Small'], [1, 'Regular'], [1.4, 'Large']];
        body.append(h('div.section', h('div.card', { style: { border: '1.5px solid var(--tint)' } }, [
          h('div', { style: { fontWeight: '600', marginBottom: '10px' } }, it.ask === 'count' ? `How many ${it.serving.replace(/^1 /, '')}s of ${it.name.toLowerCase()}?` : `How big was the ${it.name.toLowerCase()}?`),
          h('div', { style: { display: 'flex', gap: '8px' } }, opts.map(([v, l]) => h('button.btn.secondary', { style: { minHeight: '44px' }, onclick: () => {
            ui.haptic('selection');
            Object.assign(it, it.ask === 'count' ? recalc(it, v, 1) : recalc(it, it.qty, v), { answered: true }); draw(); } }, l)))])));
      });
      const total = items.reduce((t, x) => t + x.cal, 0);
      body.append(ui.segmented(MEALS.map(m => [m, m]), mealSel, v => (mealSel = v)));
      body.append(ui.section(`${items.length} item${items.length === 1 ? '' : 's'} · ${total.toLocaleString()} cal`, items.map((it, i) => {
        const step = d => { const q = Math.max(0.25, Math.round((it.qty + d) * 4) / 4); Object.assign(it, recalc(it, q, it.mult)); ui.haptic('selection'); draw(); };
        const r = ui.row({ title: it.name, sub: [`${+it.qty.toFixed(2)} × ${it.serving}`, `${Math.round(it.protein)}g protein`, it.source === 'estimate' ? 'Estimate' : null, it.source === 'unknown' ? 'Tap to enter' : null].filter(Boolean).join(' · '),
          detail: String(it.cal), onclick: () => editItem(it, draw) });
        r.append(h('div', { style: { display: 'flex', gap: '4px' } }, [
          h('button.nav-btn.icon-only', { 'aria-label': 'Less', style: { width: '36px', minWidth: '36px', height: '36px', background: 'var(--fill-2)' }, onclick: e => { e.stopPropagation(); step(-0.5); } }, '−'),
          h('button.nav-btn.icon-only', { 'aria-label': 'More', style: { width: '36px', minWidth: '36px', height: '36px', background: 'var(--fill-2)' }, onclick: e => { e.stopPropagation(); step(0.5); } }, '+')]));
        return ui.swipe(r, [{ label: 'Remove', onclick: () => { items.splice(i, 1); draw(); } }]);
      }), items.some(x => x.source === 'estimate') ? 'Estimates come from Apple Intelligence on your iPhone. Check them against the package if you have it.' : 'Calories come from Brain’s nutrition table. Tap an item to adjust it.'));
      body.append(h('div.section', h('button.btn.secondary', { onclick: () => { const it = blank(); items.push(it); editItem(it, draw); } }, 'Add Another Food')));
    }
    function save() {
      if (!items.length) { ui.toast('Nothing to save', { icon: 'info', color: 'var(--orange)' }); return false; }
      items.forEach(it => food.addLocal({ day, meal: mealSel, name: it.name, cal: it.cal, protein: it.protein, carbs: it.carbs, fat: it.fat, qty: it.qty, serving: it.serving, source: it.source === 'unknown' ? 'manual' : it.source }));
      ui.toast(`${items.reduce((t, x) => t + x.cal, 0).toLocaleString()} cal added to ${mealSel}`);
    }
    draw();
  }
  const blank = () => ({ name: 'Food', serving: '1 serving', qty: 1, mult: 1, cal: 0, protein: 0, carbs: 0, fat: 0, source: 'unknown', per: { cal: 0, protein: 0, carbs: 0, fat: 0 } });
  // Keep per-serving values so steppers and size answers rescale correctly.
  function recalc(it, qty, mult = 1) {
    const k = qty * mult, r = v => Math.round(v * k * 10) / 10;
    return { qty, mult, cal: Math.round(it.per.cal * k), protein: r(it.per.protein), carbs: r(it.per.carbs), fat: r(it.per.fat) };
  }
  function fromTable(f, phrase) {
    const q = quantity(phrase), m = sizeWord(phrase);
    const n = nutrition(f, q.qty, q.unit, 1);
    const per = { cal: f[4], protein: f[5], carbs: f[6], fat: f[7] };
    const it = { name: n.name, serving: n.serving, qty: n.qty, mult: m || 1, per, source: 'table', ask: f[8] && q.implied && !m ? f[8] : null };
    if (f[8] === 'count' && q.implied) it.ask = 'count';
    return Object.assign(it, recalc(it, it.qty, it.mult));
  }

  async function readItems(text) {
    let phrases = splitMeal(text);
    const useAI = await ai.available();
    if (useAI) {
      try {
        const r = await ai.json(`Meal: "${text}"`, { instructions: 'Break a meal description into separate foods with the amount the person said. Keep amounts as words like "2", "half", "1 cup", "large". If no amount, use "". Do not add foods that were not mentioned.', example: { items: [{ food: 'scrambled eggs', amount: '2' }, { food: 'toast with butter', amount: '1 slice' }] } });
        if (Array.isArray(r.items) && r.items.length) phrases = r.items.flatMap(x => splitMeal(`${x.amount || ''} ${x.food || ''}`.trim()));
      } catch {}
    }
    const out = [];
    for (const ph of phrases) {
      const f = match(ph);
      if (f) { out.push(fromTable(f, ph)); continue; }
      let est = null;
      if (useAI) est = await ai.json(`Estimate nutrition for: "${ph}"`, { instructions: 'Give typical nutrition for one normal US serving of this food. Be realistic. Numbers only.', example: { name: 'Chicken shawarma wrap', serving: '1 wrap', cal: 600, protein: 35, carbs: 50, fat: 28 } }).catch(() => null);
      if (est && +est.cal > 0 && +est.cal < 3000) {
        const per = { cal: +est.cal, protein: +est.protein || 0, carbs: +est.carbs || 0, fat: +est.fat || 0 };
        const it = { name: String(est.name || cap(ph)).slice(0, 60), serving: String(est.serving || '1 serving').slice(0, 30), qty: quantity(ph).qty, mult: sizeWord(ph) || 1, per, source: 'estimate' };
        out.push(Object.assign(it, recalc(it, it.qty, it.mult)));
      } else out.push({ ...blank(), name: cap(ph) });
    }
    return out;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function editItem(it, after) {
    const name = ui.input(it.name), cal = ui.input(it.per.cal, { type: 'number', inputmode: 'decimal', right: true });
    const pr = ui.input(it.per.protein, { type: 'number', inputmode: 'decimal', right: true }), cb = ui.input(it.per.carbs, { type: 'number', inputmode: 'decimal', right: true }), ft = ui.input(it.per.fat, { type: 'number', inputmode: 'decimal', right: true });
    const qty = ui.input(it.qty, { type: 'number', inputmode: 'decimal', right: true }), serving = ui.input(it.serving, { right: true });
    ui.sheet({ title: 'Edit Food', done: 'Done', onDone: () => {
      it.name = name.value.trim() || it.name; it.serving = serving.value.trim() || it.serving;
      it.per = { cal: +cal.value || 0, protein: +pr.value || 0, carbs: +cb.value || 0, fat: +ft.value || 0 };
      if (it.source === 'unknown' && it.per.cal) it.source = 'manual';
      Object.assign(it, recalc(it, +qty.value || 1, it.mult), { answered: true }); after();
    } }).body.append(h('div', { style: { height: '4px' } }), ui.section(null, [h('div.row', name)]), ui.section('Amount', [ui.field('Servings', qty), ui.field('Serving', serving)]),
      ui.section('Per serving', [ui.field('Calories', cal), ui.field('Protein (g)', pr), ui.field('Carbs (g)', cb), ui.field('Fat (g)', ft)]));
  }

  /* ---------- Add or edit a saved entry by hand ---------- */
  function edit(x = {}) {
    const name = ui.input(x.name, { placeholder: 'Food' });
    const f = k => ui.input(x[k] ?? '', { type: 'number', inputmode: 'decimal', right: true, placeholder: '0' });
    const cal = f('cal'), pr = f('protein'), cb = f('carbs'), ft = f('fat');
    const mealI = h('select', { 'aria-label': 'Meal' }, MEALS.map(m => h('option', { value: m }, m))); mealI.value = x.meal || mealNow();
    name.addEventListener('change', () => { if (cal.value) return; const t = match(name.value); if (t) { const n = nutrition(t, 1, null); cal.value = n.cal; pr.value = n.protein; cb.value = n.carbs; ft.value = n.fat; } });
    const s = ui.sheet({ title: x.id ? 'Edit Food' : 'Add Food', done: x.id ? 'Save' : 'Add', onDone: () => {
      const data = { name: name.value.trim(), cal: +cal.value || 0, protein: +pr.value || 0, carbs: +cb.value || 0, fat: +ft.value || 0, meal: mealI.value };
      if (!data.name) { ui.toast('Name the food', { icon: 'info', color: 'var(--orange)' }); return false; }
      x.id ? food.update(x.id, data) : food.addLocal({ ...data, day, source: 'manual' });
    } });
    const recent = []; const seen = new Set();
    for (const r of [...all].reverse()) { if (!seen.has(r.name)) { seen.add(r.name); recent.push(r); } if (recent.length >= 8) break; }
    s.body.append(h('div', { style: { height: '4px' } }), ui.section(null, [h('div.row', name), ui.field('Meal', mealI)]),
      ui.section(null, [ui.field('Calories', cal), ui.field('Protein (g)', pr), ui.field('Carbs (g)', cb), ui.field('Fat (g)', ft)]),
      !x.id && recent.length ? ui.section('Recent', recent.map(r => ui.row({ title: r.name, detail: String(r.cal || 0), onclick: () => { name.value = r.name; cal.value = r.cal || ''; pr.value = r.protein || ''; cb.value = r.carbs || ''; ft.value = r.fat || ''; } }))) : null,
      x.id ? ui.section(null, [ui.row({ title: 'Delete', danger: true, onclick: () => { food.remove(x.id); s.close(); } })]) : null);
  }

  const pending = sessionStorage.getItem('food.describe');
  if (pending) { sessionStorage.removeItem('food.describe'); setTimeout(() => analyze(pending), 450); }
  return { unmount: unsub };
}
