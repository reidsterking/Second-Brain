// Food log. Data: food { day, meal, name, cal, protein, carbs, fat }. Targets come from meta/profile.
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
export async function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const food = db.col('food');
  const prof = await db.meta('profile').get();
  let all = [], day = ui.dayKey();
  const unsub = food.watch(list => { all = list; render(); }, { order: 'createdAt', dir: 'asc' });
  const sum = (xs, k) => xs.reduce((s, x) => s + (+x[k] || 0), 0);

  function render() {
    const p = ui.page(el, { title: 'Food', actions: [{ icon: 'plus', aria: 'Log food', onclick: () => add() }] });
    const items = all.filter(x => x.day === day);
    const cal = sum(items, 'cal'), target = prof.calorieTarget || 2200;
    const nav = h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 16px 12px' } }, [
      h('button.nav-btn', { onclick: () => { day = ui.dayKey(ui.addDays(ui.parseDay(day), -1)); render(); } }, '‹ Prev'),
      h('b', ui.relDay(day)),
      h('button.nav-btn', { onclick: () => { day = ui.dayKey(ui.addDays(ui.parseDay(day), 1)); render(); }, disabled: day >= ui.dayKey(), style: day >= ui.dayKey() ? { opacity: .3 } : null }, 'Next ›')]);
    const left = target - cal;
    p.content.append(nav, h('div', { style: { padding: '4px 0 20px' } }, h('div.ring', { style: { '--p': Math.min(100, cal / target * 100), '--c': left < 0 ? 'var(--red)' : 'var(--teal)' } },
      h('div', [h('div', { style: { fontSize: '26px', fontWeight: 700 } }, Math.abs(left).toLocaleString()), h('div', { style: { fontSize: '12px', color: 'var(--label2)' } }, left < 0 ? 'over' : 'cal left')]))),
      h('div.stat-grid', { style: { gridTemplateColumns: '1fr 1fr 1fr' } }, [['Protein', 'protein', prof.proteinTarget], ['Carbs', 'carbs'], ['Fat', 'fat']].map(([l, k, t]) =>
        h('div.stat', [h('div.k', l), h('div.v', { style: { fontSize: '22px' } }, [String(Math.round(sum(items, k))), h('small', t ? ` / ${t}g` : 'g')])]))));
    MEALS.forEach(m => {
      const xs = items.filter(x => (x.meal || 'Snacks') === m);
      p.content.append(ui.section(`${m}${xs.length ? ' · ' + sum(xs, 'cal') + ' cal' : ''}`, [...xs.map(x => ui.row({ title: x.name, sub: [x.protein && `${x.protein}g protein`].filter(Boolean).join(''), detail: `${x.cal || 0}`, onclick: () => add(x) })),
        ui.row({ title: '+ Add ' + m.replace(/s$/, ''), tint: true, onclick: () => add({ meal: m }) })]));
    });
  }
  function guessMeal() { const hr = new Date().getHours(); return hr < 11 ? 'Breakfast' : hr < 15 ? 'Lunch' : hr < 21 ? 'Dinner' : 'Snacks'; }
  function add(x = {}) {
    const name = ui.input(x.name, { placeholder: 'Food' });
    const meal = h('select', MEALS.map(m => h('option', { value: m }, m))); meal.value = x.meal || guessMeal();
    const num = (v, ph) => ui.input(v ?? '', { type: 'number', inputmode: 'decimal', placeholder: ph, right: true });
    const cal = num(x.cal, '0'), pro = num(x.protein, '0'), carb = num(x.carbs, '0'), fat = num(x.fat, '0');
    const s = ui.sheet({ title: x.id ? 'Edit Food' : 'Log Food', done: x.id ? 'Save' : 'Add', onDone: () => {
      const data = { name: name.value.trim(), meal: meal.value, cal: +cal.value || 0, protein: +pro.value || 0, carbs: +carb.value || 0, fat: +fat.value || 0 };
      if (!data.name) { ui.toast('Name the food'); return false; }
      x.id ? food.update(x.id, data) : food.addLocal({ ...data, day });
    } });
    const recent = []; const seen = new Set();
    for (const f of [...all].reverse()) { if (!seen.has(f.name)) { seen.add(f.name); recent.push(f); } if (recent.length >= 12) break; }
    s.body.append(h('div', { style: { height: '8px' } }), ui.section(null, [h('div.row', name), ui.field('Meal', meal)]),
      ui.section('Nutrition', [ui.field('Calories', cal), ui.field('Protein (g)', pro), ui.field('Carbs (g)', carb), ui.field('Fat (g)', fat)]),
      !x.id && recent.length ? ui.section('Recent', recent.map(f => ui.row({ title: f.name, detail: f.cal + ' cal', onclick: () => { name.value = f.name; cal.value = f.cal; pro.value = f.protein || ''; carb.value = f.carbs || ''; fat.value = f.fat || ''; } }))) : null,
      x.id ? ui.section(null, [ui.row({ title: 'Delete Entry', danger: true, onclick: async () => { if (await ui.confirmDelete('this entry')) { food.remove(x.id); s.close(); } } })]) : null);
    if (!x.id) setTimeout(() => name.focus(), 350);
  }
  return { unmount: unsub };
}
