// Money: quick spending log with categories and a monthly budget.
// Data: money { amount, note, kind: 'expense'|'income', day: 'YYYY-MM-DD', category? }   meta/money { budget }
export const CATS = [
  ['food', 'Food & Drink', '#ff9500', /\b(lunch|dinner|breakfast|coffee|starbucks|restaurant|pizza|burger|taco|chipotle|mcdonald|bar|drinks?|beer|food|doordash|uber eats|cafe|sushi)\b/],
  ['groceries', 'Groceries', '#34c759', /\b(grocer(y|ies)|costco|walmart|target|kroger|safeway|aldi|trader joe|whole foods|heb|publix|market)\b/],
  ['transport', 'Gas & Transport', '#007aff', /\b(gas|fuel|uber|lyft|parking|toll|bus|train|car wash|oil change|tire)\b/],
  ['bills', 'Bills', '#636366', /\b(rent|mortgage|electric|water|internet|phone bill|insurance|utilities|subscription|netflix|spotify|hulu|gym)\b/],
  ['shopping', 'Shopping', '#ff2d55', /\b(amazon|clothes|shoes|shirt|store|mall|bought|gift)\b/],
  ['fun', 'Fun', '#ffcc00', /\b(movie|concert|game|tickets?|bowling|golf|trip|hotel|vacation)\b/],
  ['health', 'Health', '#ff3b30', /\b(doctor|dentist|pharmacy|medicine|cvs|walgreens|copay|vitamins?)\b/],
  ['other', 'Other', '#8e8e93', null],
];
export const guessCat = t => (CATS.find(c => c[3] && c[3].test((t || '').toLowerCase())) || CATS[CATS.length - 1])[0];
const cat = id => CATS.find(c => c[0] === id) || CATS[CATS.length - 1];
const fmt = n => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 });

export async function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const money = db.col('money'), meta = db.meta('money');
  let all = [], settings = await meta.get(), month = new Date(); month.setDate(1);
  // Composer: "12.50 lunch with Sam"
  const inp = h('textarea', { rows: 1, placeholder: 'Spent $12 on lunch', enterkeyhint: 'done', 'aria-label': 'Add spending' });
  const send = h('button.send', { 'aria-label': 'Add', html: ui.icons.send });
  const p = ui.page(el, { title: 'Money', actions: [{ icon: 'gear', aria: 'Budget', onclick: budgetSheet }], toolbar: h('div.composer.glass', [inp, send]) });
  const host = h('div'); p.content.append(host);
  const quick = () => {
    const t = inp.value.trim(); if (!t) return;
    const m = t.match(/\$?\s?(\d+(?:[.,]\d{1,2})?)/);
    if (!m) { ui.toast('Add an amount, like “$12 lunch”'); return; }
    const income = /\b(got paid|paycheck|income|refund|earned|received|venmo from)\b/i.test(t);
    const note = t.replace(m[0], ' ').replace(/\b(spent|paid|on|for|bought)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    const d = { amount: +m[1].replace(',', '.'), note: note ? note[0].toUpperCase() + note.slice(1) : (income ? 'Income' : 'Spending'), kind: income ? 'income' : 'expense', day: ui.dayKey(), category: income ? null : guessCat(t) };
    const id = money.addLocal(d); inp.value = ''; ui.haptic('success');
    ui.toast(`${fmt(d.amount)} · ${income ? 'Income' : cat(d.category)[1]}`, { action: 'Edit', onAction: () => edit({ id, ...d }) });
  };
  send.onclick = quick; inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); quick(); } });

  function render() {
    host.innerHTML = '';
    const mk = ui.dayKey(month).slice(0, 7), isNow = mk === ui.dayKey().slice(0, 7);
    const items = all.filter(x => (x.day || '').startsWith(mk));
    const spent = items.filter(x => x.kind !== 'income').reduce((s, x) => s + (+x.amount || 0), 0);
    const income = items.filter(x => x.kind === 'income').reduce((s, x) => s + (+x.amount || 0), 0);
    const budget = +settings.budget || 0;
    const dim = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const dayN = isNow ? new Date().getDate() : dim;
    const pct = budget ? Math.min(100, spent / budget * 100) : 0;
    const over = budget && spent > budget;
    host.append(h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '0 16px 8px' } }, [
      h('button.nav-btn.glass.icon-only', { 'aria-label': 'Previous month', onclick: () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); render(); }, html: ui.icons.back }),
      h('div', { style: { fontWeight: '600' } }, month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })),
      h('button.nav-btn.glass.icon-only', { 'aria-label': 'Next month', disabled: isNow, style: { transform: 'scaleX(-1)', opacity: isNow ? '.35' : '1' }, onclick: () => { if (!isNow) { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); render(); } }, html: ui.icons.back })]));
    host.append(h('div.section', h('div.card', [
      h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '600', textTransform: 'uppercase' } }, 'Spent'),
      h('div.num', { style: { font: '700 2.5rem/1.1 var(--rounded)', margin: '4px 0 2px', color: over ? 'var(--red)' : 'var(--label)' } }, fmt(spent)),
      h('div', { style: { color: 'var(--label-2)', fontSize: '.9375rem' } }, budget ? (over ? `${fmt(spent - budget)} over your ${fmt(budget)} budget` : `${fmt(budget - spent)} left of ${fmt(budget)}${isNow ? ` · ${fmt((budget - spent) / Math.max(1, dim - dayN + 1))} a day` : ''}`) : `About ${fmt(spent / Math.max(1, dayN))} a day`),
      budget ? h('div', { style: { height: '10px', borderRadius: '5px', background: 'var(--fill-2)', marginTop: '14px', overflow: 'hidden', position: 'relative' } }, [
        h('i', { style: { position: 'absolute', inset: '0 auto 0 0', width: pct + '%', borderRadius: '5px', background: over ? 'var(--red)' : pct > 85 ? 'var(--orange)' : 'var(--green)', transition: 'width .4s var(--ease)' } }),
        isNow ? h('i', { title: 'Today', style: { position: 'absolute', top: '0', bottom: '0', left: (dayN / dim * 100) + '%', width: '2px', background: 'var(--label)', opacity: '.35' } }) : null]) : null,
      income ? h('div', { style: { marginTop: '12px', color: 'var(--green)', fontWeight: '600' } }, `+ ${fmt(income)} income`) : null])));
    if (!items.length) { host.append(ui.empty(isNow ? 'Nothing spent yet' : 'Nothing this month', 'Type what you spent below, like “$45 gas” or “groceries 120”. Brain sorts it into a category.', 'money')); return; }
    // Category breakdown
    const byCat = {}; items.filter(x => x.kind !== 'income').forEach(x => { const c = x.category || guessCat(x.note); byCat[c] = (byCat[c] || 0) + (+x.amount || 0); });
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    if (cats.length) host.append(h('div.section', [h('div.head.big', 'Categories'), h('div.card', [
      h('div', { style: { display: 'flex', height: '12px', borderRadius: '6px', overflow: 'hidden', gap: '2px', marginBottom: '12px' } }, cats.map(([c, v]) => h('i', { style: { flex: String(v), background: cat(c)[2] } }))),
      ...cats.map(([c, v]) => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0' } }, [
        h('i', { style: { width: '10px', height: '10px', borderRadius: '5px', background: cat(c)[2], flex: 'none' } }), h('span', { style: { flex: '1' } }, cat(c)[1]),
        h('span', { style: { color: 'var(--label-2)', fontSize: '.875rem' } }, Math.round(v / spent * 100) + '%'), h('span.num', { style: { fontWeight: '600', minWidth: '76px', textAlign: 'right' } }, fmt(v))]))])]));
    // By day
    const days = [...new Set(items.map(x => x.day))].sort().reverse();
    days.forEach(d => {
      const rows = items.filter(x => x.day === d).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      const total = rows.filter(x => x.kind !== 'income').reduce((s, x) => s + (+x.amount || 0), 0);
      host.append(ui.section(`${ui.relDay(d)} · ${fmt(total)}`, rows.map(x => {
        const c = x.kind === 'income' ? ['income', 'Income', '#34c759'] : cat(x.category || guessCat(x.note));
        const r = ui.row({ left: h('span', { 'aria-hidden': 'true', style: { width: '30px', height: '30px', borderRadius: '8px', background: c[2], flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: '700', fontSize: '.8125rem' } }, c[1][0]),
          title: x.note || c[1], sub: c[1], right: h('span.num', { style: { fontWeight: '600', color: x.kind === 'income' ? 'var(--green)' : 'var(--label)' } }, (x.kind === 'income' ? '+' : '') + fmt(+x.amount || 0)), onclick: () => edit(x) });
        ui.swipe(r, [{ label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...rest } = x; money.remove(id); ui.toast('Deleted', { action: 'Undo', onAction: () => money.set(id, rest) }); } }]);
        return r;
      })));
    });
    host.append(h('div', { style: { height: '90px' } }));
  }

  function edit(x) {
    const amt = ui.input(x.amount, { type: 'number', inputmode: 'decimal', step: '0.01', right: true });
    const note = ui.input(x.note, { right: true, placeholder: 'What for' });
    const day = h('input.inline.right', { type: 'date', value: x.day });
    const kind = h('select', { 'aria-label': 'Type' }, [['expense', 'Spending'], ['income', 'Income']].map(([v, l]) => h('option', { value: v }, l))); kind.value = x.kind || 'expense';
    const c = h('select', { 'aria-label': 'Category' }, CATS.map(([v, l]) => h('option', { value: v }, l))); c.value = x.category || guessCat(x.note);
    const s = ui.sheet({ title: 'Edit', done: 'Save', onDone: () => { money.update(x.id, { amount: +amt.value || 0, note: note.value.trim(), day: day.value || x.day, kind: kind.value, category: kind.value === 'income' ? null : c.value }); } });
    s.body.append(ui.section(null, [ui.field('Amount', amt), ui.field('Note', note), ui.field('Date', day), ui.field('Type', kind), ui.field('Category', c)]),
      h('div.section', h('button.btn.destructive', { onclick: () => { s.close(); money.remove(x.id); ui.toast('Deleted'); } }, 'Delete')));
  }

  function budgetSheet() {
    const b = ui.input(settings.budget || '', { type: 'number', inputmode: 'decimal', right: true, placeholder: 'None' });
    ui.sheet({ title: 'Monthly Budget', short: true, done: 'Save', onDone: () => { settings = { ...settings, budget: +b.value || 0 }; meta.set({ budget: settings.budget }); render(); } })
      .body.append(ui.section(null, [ui.field('Budget', b)], 'Brain shows how much is left and how much you can spend a day for the rest of the month.'));
  }

  const unsub = money.watch(list => { all = list; render(); }, { order: null });
  return { unmount: unsub };
}
