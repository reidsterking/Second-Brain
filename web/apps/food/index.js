// Food: describe what you ate; Brain works out the items, asks about portions when needed, and fills in calories.
// Calories come from the built-in table (foods.js). Apple Intelligence only helps read your words, and estimates
// foods the table doesn't know (marked "Estimate"). Everything is editable before saving.
// Data: food { day, meal, name, cal, protein, carbs, fat, qty?, serving?, source?: 'table'|'estimate'|'manual'|'barcode'|'label' }
//       meta/food { favorites: [{ name, cal, protein, carbs, fat, serving }] }   meta/profile { calorieTarget, proteinTarget, waterTarget? (oz) }
//       water { day, oz }  (doc id = day)
// Photos (barcode, nutrition label, plate) are read on the iPhone and never stored.
import { match, quantity, nutrition, splitMeal, sizeWord } from './foods.js';
import * as ai from '/core/ai.js';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const mealNow = () => { const h = new Date().getHours(); return h < 10.5 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : 'Snacks'; };

export async function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const food = db.col('food'), fmeta = db.meta('food');
  const prof = await db.meta('profile').get();
  let target = prof.calorieTarget || 2200, pTarget = prof.proteinTarget || 0, hasGoal = !!prof.calorieTarget;
  let favorites = (await fmeta.get().catch(() => ({}))).favorites || [];
  let all = [], day = ui.dayKey(), water = {}, wTarget = prof.waterTarget || 64;
  const waterCol = db.col('water');
  // Apple Health: when on, each day's food and water is written to Health (Brain replaces what it wrote before, so edits and deletes stay in step).
  const toHealth = () => localStorage.getItem('food.toHealth') === '1';
  const synced = JSON.parse(localStorage.getItem('food.healthSynced') || '{}');
  const syncHealth = ui.debounce(async () => {
    if (!toHealth() || !(await native.has('healthWrite'))) return;
    const days = new Set([...all.map(x => x.day), ...Object.keys(water)].filter(d => d >= ui.dayKey(ui.addDays(new Date(), -7))));
    for (const d of days) {
      const items = all.filter(x => x.day === d).map(x => ({ id: x.id, cal: +x.cal || 0, protein: +x.protein || 0, carbs: +x.carbs || 0, fat: +x.fat || 0, at: x.createdAt || Date.now(), name: x.name }));
      const sig = JSON.stringify([items.map(i => [i.id, i.cal, i.protein, i.carbs, i.fat]), water[d]?.oz || 0]);
      if (synced[d] === sig) continue;
      try { await native.health.syncFood(d, items); await native.health.syncWater(d, water[d]?.oz || 0); synced[d] = sig; } catch { return; }
    }
    localStorage.setItem('food.healthSynced', JSON.stringify(Object.fromEntries(Object.entries(synced).filter(([d]) => d >= ui.dayKey(ui.addDays(new Date(), -14))))));
  }, 1500);
  const unW = waterCol.watch(l => { water = Object.fromEntries(l.map(x => [x.day, x])); render(); syncHealth(); }, { order: null });
  function addWater(oz) {
    const now = Math.max(0, (water[day]?.oz || 0) + oz);
    water[day] = { day, oz: now }; waterCol.set(day, { day, oz: now }); ui.haptic(oz > 0 ? 'light' : 'selection'); render();
  }
  const sum = (xs, k) => Math.round(xs.reduce((s, x) => s + (+x[k] || 0), 0));

  const box = h('textarea', { placeholder: 'Describe what you ate', rows: 1, 'aria-label': 'Describe what you ate', enterkeyhint: 'go' });
  const send = h('button.send', { 'aria-label': 'Add meal', html: ui.icons.send, disabled: true, onclick: () => analyze(box.value) });
  const cam = h('button.tool', { 'aria-label': 'Add from a photo', html: ui.icons.camera, onclick: () => fromPhoto() });
  const p = ui.page(el, { title: 'Food', actions: [{ icon: 'plus', aria: 'Add food by hand', onclick: () => edit() }], toolbar: h('div.composer.glass', [cam, box, send]) });
  const head = h('div'), list = h('div');
  p.content.append(head, list);
  box.addEventListener('input', () => { send.disabled = !box.value.trim(); box.style.height = 'auto'; box.style.height = Math.min(120, box.scrollHeight) + 'px'; });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (box.value.trim()) analyze(box.value); } });

  const unsub = food.watch(l => { all = l; render(); syncHealth(); }, { order: 'createdAt', dir: 'asc' });
  // Opened from Siri or the Action button: go straight to the camera
  const camNow = () => { if (sessionStorage.getItem('food.camera')) { sessionStorage.removeItem('food.camera'); setTimeout(fromPhoto, 400); } };
  window.addEventListener('brain:food-camera', camNow); camNow();

  function render() {
    const xs = all.filter(x => x.day === day), cal = sum(xs, 'cal'), left = target - cal;
    head.innerHTML = '';
    head.append(h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', margin: '-6px 16px 14px' } }, [
      h('button.nav-btn.icon-only', { 'aria-label': 'Previous day', html: ui.icons.back, onclick: () => { day = ui.dayKey(ui.addDays(ui.parseDay(day), -1)); render(); } }),
      h('div', { style: { minWidth: '130px', textAlign: 'center', fontWeight: '600' } }, ui.relDay(day)),
      h('button.nav-btn.icon-only', { 'aria-label': 'Next day', html: ui.icons.back, style: { transform: 'scaleX(-1)', visibility: day === ui.dayKey() ? 'hidden' : 'visible' }, onclick: () => { day = ui.dayKey(ui.addDays(ui.parseDay(day), 1)); render(); } })]),
      !hasGoal && day === ui.dayKey() ? h('div.section', h('button.card', { style: { display: 'flex', alignItems: 'center', gap: '12px', width: '100%', textAlign: 'left' }, onclick: goals }, [
        ui.glyph('#34c759', 'flame'), h('div', { style: { flex: '1' } }, [h('div', { style: { fontWeight: '600' } }, 'Set your daily goal'), h('div', { style: { color: 'var(--label-2)', fontSize: '.875rem' } }, 'Calories and protein, so Brain can tell you what’s left.')])])) : '',
      h('div.section', h('div.card', { role: 'button', 'aria-label': 'Daily goals', onclick: goals, style: { display: 'flex', gap: '18px', alignItems: 'center', cursor: 'pointer' } }, [
        h('div.ring', { style: { '--p': Math.min(100, Math.round(cal / target * 100)), '--c': left < 0 ? 'var(--orange)' : 'var(--teal)', '--size': '120px', '--w': '12px', margin: '0' } },
          h('div', [h('div.r-v.num', { style: { fontSize: '1.75rem' } }, Math.abs(left).toLocaleString()), h('div.r-k', left >= 0 ? 'left' : 'over')])),
        h('div', { style: { flex: '1', display: 'flex', flexDirection: 'column', gap: '10px' } }, [
          macro('Eaten', cal, target, 'var(--teal)', ''),
          macro('Protein', sum(xs, 'protein'), pTarget, 'var(--pink)', 'g'),
          macro('Carbs', sum(xs, 'carbs'), 0, 'var(--orange)', 'g'),
          macro('Fat', sum(xs, 'fat'), 0, 'var(--yellow)', 'g')])])));
    // Water: tap a glass (8 oz)
    const oz = water[day]?.oz || 0, glasses = Math.max(8, Math.ceil(wTarget / 8));
    head.append(h('div.section', h('div.card', [
      h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' } }, [
        h('div', [h('div', { style: { fontWeight: '600' } }, 'Water'), h('div.num', { style: { color: 'var(--label-2)', fontSize: '.875rem' } }, `${oz} of ${wTarget} oz${oz >= wTarget ? ' · goal reached' : ''}`)]),
        h('div', { style: { display: 'flex', gap: '8px' } }, [
          h('button.nav-btn.glass.icon-only', { 'aria-label': 'Remove a glass of water', disabled: !oz, onclick: () => addWater(-8), style: { fontSize: '1.25rem', fontWeight: '600' } }, '−'),
          h('button.nav-btn.glass.icon-only', { 'aria-label': 'Add a glass of water', onclick: () => addWater(8), style: { fontSize: '1.25rem', fontWeight: '600', color: 'var(--blue)' } }, '+')])]),
      h('div', { role: 'img', 'aria-label': `${Math.floor(oz / 8)} glasses`, style: { display: 'flex', gap: '5px' } }, [...Array(glasses)].map((_, i) => h('button', { 'aria-hidden': 'true', tabindex: '-1', onclick: () => addWater((i + 1) * 8 - oz),
        style: { flex: '1', height: '26px', borderRadius: '6px', background: i < Math.floor(oz / 8) ? 'var(--blue)' : 'var(--fill-2)', transition: 'background .2s' } })))])));
    list.innerHTML = '';
    // Quick add: favorites, and repeat yesterday's meal when today's is still empty
    const nowMeal = day === ui.dayKey() ? mealNow() : 'Lunch';
    const yest = all.filter(x => x.day === ui.dayKey(ui.addDays(ui.parseDay(day), -1)) && (x.meal || 'Snacks') === nowMeal);
    const quick = [
      ...(yest.length && !xs.some(x => (x.meal || 'Snacks') === nowMeal) ? [h('button.chip', { onclick: () => repeat(yest, nowMeal) }, [h('span', { html: ui.icons.repeat, style: { display: 'inline-flex', width: '16px' } }), `Yesterday’s ${nowMeal.toLowerCase()}`])] : []),
      ...favorites.map(f => h('button.chip', { onclick: () => quickAdd(f, nowMeal) }, [h('span', { html: ui.icons.star, style: { display: 'inline-flex', width: '15px', color: 'var(--yellow)' } }), f.name]))];
    if (quick.length) list.append(h('div.chips', quick));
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

  /* ---------- Goals, favorites, repeat ---------- */
  function goals() {
    const c = ui.input(hasGoal ? target : '', { type: 'number', inputmode: 'numeric', right: true, placeholder: '2200' });
    const pr = ui.input(pTarget || '', { type: 'number', inputmode: 'numeric', right: true, placeholder: '140' });
    const w = ui.input(wTarget, { type: 'number', inputmode: 'numeric', right: true, placeholder: '64' });
    let wr = localStorage.getItem('brain.waterRemind') === '1';
    const waterRow = ui.row({ title: 'Water Reminders', sub: 'A nudge at 10, 12, 2, 4 and 6 when you’re behind', right: ui.toggle(wr, v => { wr = v; }) });
    let hv = toHealth(); const healthRow = ui.row({ title: 'Save to Apple Health', sub: 'Calories, protein, carbs, fat and water', right: ui.toggle(hv, v => { hv = v; }) });
    const preset = (cal, prot) => () => { c.value = cal; pr.value = prot; ui.haptic('selection'); };
    ui.sheet({ title: 'Daily Goals', done: 'Save', onDone: async () => {
      const cal = Math.round(+c.value), prot = Math.round(+pr.value);
      if (!(cal >= 800 && cal <= 6000)) { ui.toast('Pick a calorie goal between 800 and 6,000', { icon: 'info', color: 'var(--orange)' }); return false; }
      wTarget = Math.round(+w.value) || 64;
      await db.meta('profile').set({ calorieTarget: cal, proteinTarget: prot || null, waterTarget: wTarget });
      localStorage.setItem('food.toHealth', hv ? '1' : '0');
      localStorage.setItem('brain.waterRemind', wr ? '1' : '0'); window.dispatchEvent(new Event('brain:water-remind'));
      if (hv) { try { await native.health.request(); } catch {} syncHealth(); }
      target = cal; pTarget = prot || 0; hasGoal = true; render();
    } }).body.append(h('div', { style: { height: '4px' } }),
      ui.section(null, [ui.field('Calories', c), ui.field('Protein (g)', pr)], 'A common starting point is about 0.7 to 1 g of protein per pound of body weight. Adjust as you learn what works.'),
      ui.section(null, [ui.field('Water (oz)', w), waterRow], '64 oz is eight glasses. Reminders skip times you’re already on track.'),
      ui.section(null, [healthRow], 'Other apps that read Apple Health, like fitness trackers, will see what you eat. Needs the latest Brain app on your iPhone.'),
      ui.section('Start From', [ui.row({ title: 'Lose weight', detail: '1,800 cal', onclick: preset(1800, 140) }), ui.row({ title: 'Maintain', detail: '2,200 cal', onclick: preset(2200, 130) }), ui.row({ title: 'Build muscle', detail: '2,700 cal', onclick: preset(2700, 170) })]));
  }
  function quickAdd(f, meal) {
    const id = food.addLocal({ day, meal, name: f.name, cal: f.cal, protein: f.protein || 0, carbs: f.carbs || 0, fat: f.fat || 0, qty: 1, serving: f.serving || '1 serving', source: 'manual' });
    ui.haptic('success'); ui.toast(`${f.name} added to ${meal}`, { action: 'Undo', onAction: () => food.remove(id) });
  }
  function repeat(items, meal) {
    const ids = items.map(x => food.addLocal({ day, meal, name: x.name, cal: x.cal, protein: x.protein || 0, carbs: x.carbs || 0, fat: x.fat || 0, qty: x.qty || 1, serving: x.serving || '1 serving', source: x.source || 'manual' }));
    ui.haptic('success'); ui.toast(`Added ${items.length} item${items.length === 1 ? '' : 's'} · ${sum(items, 'cal').toLocaleString()} cal`, { action: 'Undo', onAction: () => ids.forEach(i => food.remove(i)) });
  }
  const isFav = name => favorites.some(f => f.name.toLowerCase() === String(name).toLowerCase());
  async function toggleFav(x) {
    favorites = isFav(x.name) ? favorites.filter(f => f.name.toLowerCase() !== x.name.toLowerCase())
      : [...favorites, { name: x.name, cal: x.cal || 0, protein: x.protein || 0, carbs: x.carbs || 0, fat: x.fat || 0, serving: x.serving || '1 serving' }].slice(-12);
    await fmeta.set({ favorites }); render();
  }

  /* ---------- From a photo: barcode, nutrition label, or the plate itself ---------- */
  async function fromPhoto() {
    if (!(await native.has('vision'))) { ui.toast('Photos work in the Brain iPhone app. Update it from your Mac.', { icon: 'info', color: 'var(--orange)' }); return; }
    const src = await ui.actions('Add food from a photo. Point at a barcode, a nutrition label, or your plate.', [{ label: 'Take Photo', value: 'camera' }, { label: 'Choose from Library', value: 'library' }]);
    if (!src || src === 'Cancel') return;
    let r; try { r = await native.vision.capture(src); } catch (e) { ui.toast(e.message || 'Camera didn’t open', { icon: 'info', color: 'var(--orange)' }); return; }
    if (!r || r.cancelled) return;
    const meal = day === ui.dayKey() ? mealNow() : 'Lunch';
    if (r.barcodes?.length) {
      const t = ui.toast('Looking up the barcode…', { icon: 'search' });
      for (const code of r.barcodes.filter(c => /^\d{8,14}$/.test(c))) {
        const it = await lookupBarcode(code).catch(() => null);
        if (it) return review([it], `Barcode ${code}`, meal);
      }
      ui.toast('That barcode isn’t in the food database yet. Try a photo of the nutrition label.', { icon: 'info', color: 'var(--orange)' });
      return;
    }
    const lab = readLabel(r.text || []);
    if (lab) { const it = lab; review([it], 'From the nutrition label. Tap the item to name it.', meal); setTimeout(() => editItem(it, () => {}), 500); return; }
    const guess = plateGuess(r.labels || []);
    if (guess) {
      box.value = guess; box.dispatchEvent(new Event('input')); box.focus();
      ui.toast(`Looks like ${guess}. Fix it if needed, add how much, then tap send.`, { icon: 'sparkle' });
      return;
    }
    ui.toast('Couldn’t read that photo. Try closer, with good light.', { icon: 'info', color: 'var(--orange)' });
  }
  async function lookupBarcode(code) {
    const d = await native.getJSON(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,serving_size,nutriments`);
    const pr = d?.product; if (!pr || d.status === 0) return null;
    const n = pr.nutriments || {}, hasServ = n['energy-kcal_serving'] != null;
    const g = k => +(hasServ ? n[k + '_serving'] : n[k + '_100g']) || 0;
    const per = { cal: Math.round(g('energy-kcal')), protein: g('proteins'), carbs: g('carbohydrates'), fat: g('fat') };
    if (!per.cal && !per.protein) return null;
    const name = [pr.brands?.split(',')[0], pr.product_name].filter(Boolean).join(' ').slice(0, 60) || 'Packaged food';
    const it = { name, serving: hasServ ? String(pr.serving_size || '1 serving').slice(0, 30) : '100 g', qty: 1, mult: 1, per, source: 'barcode' };
    return Object.assign(it, recalc(it, 1, 1));
  }
  function readLabel(lines) {
    const t = lines.join('\n'), num = re => { const m = t.match(re); return m ? +m[1] : null; };
    const cal = num(/calories(?!\s*from)[^\d\n]{0,12}\n?\s*(\d{1,4})/i);
    const protein = num(/protein[^\d]{0,8}(\d+(?:\.\d+)?)\s*g/i), fat = num(/total\s*fat[^\d]{0,8}(\d+(?:\.\d+)?)\s*g/i), carbs = num(/total\s*carb\w*\.?[^\d]{0,8}(\d+(?:\.\d+)?)\s*g/i);
    if (cal == null || (protein == null && fat == null && carbs == null)) return null;
    const serv = (t.match(/serving\s*size[:\s]*([^\n]{1,30})/i) || [])[1];
    const per = { cal, protein: protein || 0, carbs: carbs || 0, fat: fat || 0 };
    const it = { name: 'Packaged food', serving: (serv || '1 serving').trim().slice(0, 30), qty: 1, mult: 1, per, source: 'label' };
    return Object.assign(it, recalc(it, 1, 1));
  }
  const GENERIC = new Set(['food', 'dish', 'meal', 'cuisine', 'plate', 'tableware', 'table', 'dining_table', 'bowl', 'container', 'produce', 'dessert', 'snack', 'baked_goods', 'ingredient', 'cooking', 'fast_food', 'indoor', 'kitchen', 'people', 'adult', 'hand']);
  function plateGuess(labels) {
    const words = labels.map(l => ({ w: String(l.id).replace(/_/g, ' ').toLowerCase(), c: l.conf, g: GENERIC.has(l.id) }));
    const known = words.filter(x => !x.g && match(x.w)).slice(0, 2).map(x => x.w);
    if (known.length) return known.join(' and ');
    const any = words.find(x => !x.g && x.c > 0.3);
    return any ? any.w : null;
  }

  /* ---------- Describe a meal ---------- */
  async function analyze(text) {
    text = text.trim(); if (!text) return;
    const meal = box.dataset.meal || (day === ui.dayKey() ? mealNow() : 'Lunch');
    delete box.dataset.meal; box.value = ''; box.style.height = ''; send.disabled = true;
    return review(readItems(text), `“${text}”`, meal);
  }
  async function review(itemsP, caption, meal) {
    const s = ui.sheet({ title: 'Check Your Meal', done: 'Save', onDone: () => save() });
    const body = h('div');
    s.body.append(h('div.section', h('div', { style: { color: 'var(--label-2)', fontSize: '.9375rem', padding: '0 4px' } }, caption)), body);
    body.append(h('div.section', h('div.card', [h('div.shimmer', { style: { height: '18px', width: '60%' } }), h('div.shimmer', { style: { height: '18px', width: '80%', marginTop: '12px' } }), h('div', { style: { color: 'var(--label-2)', fontSize: '.875rem', marginTop: '12px' } }, 'Looking up each food…')])));
    let items = await itemsP;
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
      }), items.some(x => x.source === 'barcode') ? 'From the Open Food Facts database. Check the serving size against the package.' : items.some(x => x.source === 'label') ? 'Read from the label in your photo. Double-check the numbers if the photo was blurry.' : items.some(x => x.source === 'estimate') ? 'Estimates come from Apple Intelligence on your iPhone. Check them against the package if you have it.' : 'Calories come from Brain’s nutrition table. Tap an item to adjust it.'));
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
      x.id ? ui.section(null, [ui.row({ title: isFav(x.name) ? 'Remove from Favorites' : 'Add to Favorites', tint: true, onclick: () => { toggleFav(x); s.close(); ui.toast(isFav(x.name) ? 'Added to Favorites. It’s one tap from the top of Food.' : 'Removed from Favorites', { icon: 'star' }); } })],
        'Favorites show at the top of Food so you can add them in one tap.') : null,
      x.id ? ui.section(null, [ui.row({ title: 'Delete', danger: true, onclick: () => { food.remove(x.id); s.close(); ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => { const { id: _i, ...rest } = x; food.set(x.id, rest); } }); } })]) : null);
  }

  const pending = sessionStorage.getItem('food.describe');
  if (pending) { sessionStorage.removeItem('food.describe'); setTimeout(() => analyze(pending), 450); }
  return { unmount: () => { unsub(); unW(); window.removeEventListener('brain:food-camera', camNow); } };
}
