// Money: quick spending log with categories and a monthly budget.
// Data: money { amount, note, kind: 'expense'|'income', day: 'YYYY-MM-DD', category?, bill? }   meta/money { budget }
//       bills (see core/bills.js): recurring bills with reminders; Paid logs the spending.
//       money_goals (see goals.js): pay-off and save-up goals.   meta/money.pay: payday (see core/payday.js).
import { nextDue, daysUntil, periodKey } from '/core/bills.js';
import { createGoals } from './goals.js';
import { safeToSpend } from '/core/payday.js';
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
  const { ui, db, native } = ctx; const { h } = ui;
  const money = db.col('money'), meta = db.meta('money'), billsCol = db.col('bills');
  let bills = [];
  const goals = createGoals({ ui, db, money, getBills: () => bills });
  let all = [], settings = await meta.get(), month = new Date(); month.setDate(1);
  // Composer: "12.50 lunch with Sam"
  const inp = h('textarea', { rows: 1, placeholder: 'Spent $12 on lunch', enterkeyhint: 'done', 'aria-label': 'Add spending' });
  const send = h('button.send', { 'aria-label': 'Add', html: ui.icons.send });
  const cam = h('button.tool', { 'aria-label': 'Add from a receipt photo', html: ui.icons.camera, onclick: () => receipt() });
  const p = ui.page(el, { title: 'Money', actions: [{ icon: 'repeat', aria: 'Bills and subscriptions', onclick: billsSheet }, { icon: 'gear', aria: 'Budget', onclick: budgetSheet }], toolbar: h('div.composer.glass', [cam, inp, send]) });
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
    if (isNow) host.append(safeCard());
    host.append(h('div.section', h('div.card', [
      h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '600', textTransform: 'uppercase' } }, 'Spent'),
      h('div.num', { style: { font: '700 2.5rem/1.1 var(--rounded)', margin: '4px 0 2px', color: over ? 'var(--red)' : 'var(--label)' } }, fmt(spent)),
      // Compared with the same point last month
      (() => { if (!isNow) return null; const pm = new Date(month.getFullYear(), month.getMonth() - 1, 1), pk = ui.dayKey(pm).slice(0, 7), dd = String(Math.min(dayN, new Date(pm.getFullYear(), pm.getMonth() + 1, 0).getDate())).padStart(2, '0');
        const last = all.filter(x => x.kind !== 'income' && (x.day || '') >= pk + '-01' && (x.day || '') <= `${pk}-${dd}`).reduce((s, x) => s + (+x.amount || 0), 0);
        if (!last || !spent) return null; const d = spent - last;
        return h('div', { style: { color: Math.abs(d) < 1 ? 'var(--label-2)' : d < 0 ? 'var(--green)' : 'var(--orange)', fontSize: '.875rem', fontWeight: '600', marginBottom: '2px' } }, Math.abs(d) < 1 ? 'Same as this time last month' : `${fmt(Math.abs(d))} ${d < 0 ? 'less' : 'more'} than this time last month`); })(),
      h('div', { style: { color: 'var(--label-2)', fontSize: '.9375rem' } }, budget ? (over ? `${fmt(spent - budget)} over your ${fmt(budget)} budget` : `${fmt(budget - spent)} left of ${fmt(budget)}${isNow ? ` · ${fmt((budget - spent) / Math.max(1, dim - dayN + 1))} a day` : ''}`) : `About ${fmt(spent / Math.max(1, dayN))} a day`),
      budget ? h('div', { style: { height: '10px', borderRadius: '5px', background: 'var(--fill-2)', marginTop: '14px', overflow: 'hidden', position: 'relative' } }, [
        h('i', { style: { position: 'absolute', inset: '0 auto 0 0', width: pct + '%', borderRadius: '5px', background: over ? 'var(--red)' : pct > 85 ? 'var(--orange)' : 'var(--green)', transition: 'width .4s var(--ease)' } }),
        isNow ? h('i', { title: 'Today', style: { position: 'absolute', top: '0', bottom: '0', left: (dayN / dim * 100) + '%', width: '2px', background: 'var(--label)', opacity: '.35' } }) : null]) : null,
      income ? h('div', { style: { marginTop: '12px', color: 'var(--green)', fontWeight: '600' } }, `+ ${fmt(income)} income`) : null])));
    if (isNow) {
      const up = bills.map(b => ({ b, d: nextDue(b) })).filter(o => o.d && daysUntil(o.d) <= 14).sort((a, b) => a.d - b.d);
      if (up.length) host.append(ui.section('Upcoming Bills', up.map(({ b, d }) => {
        const n = daysUntil(d);
        return ui.row({ left: h('span', { 'aria-hidden': 'true', html: ui.icons.repeat, style: { width: '30px', height: '30px', borderRadius: '8px', background: n < 0 ? 'var(--red)' : '#636366', color: '#fff', flex: 'none', display: 'grid', placeItems: 'center', padding: '6px' } }),
          title: b.name, sub: n < 0 ? `Overdue since ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `Due ${d.toLocaleDateString(undefined, { weekday: n < 7 ? 'long' : undefined, month: n < 7 ? undefined : 'short', day: n < 7 ? undefined : 'numeric' })}`,
          right: h('span', { style: { display: 'flex', alignItems: 'center', gap: '10px' } }, [h('span.num', { style: { fontWeight: '600' } }, fmt(+b.amount || 0)),
            h('button', { onclick: e => { e.stopPropagation(); markPaid(b, d); }, style: { height: '30px', padding: '0 12px', borderRadius: '15px', background: 'var(--tint)', color: '#fff', fontWeight: '600', fontSize: '.875rem' } }, 'Paid')]),
          onclick: () => editBill(b) });
      }), 'Brain reminds you the day before. Tap Paid to log it.'));
      host.append(goals.section());
    }
    if (!items.length) { host.append(ui.empty(isNow ? 'Nothing spent yet' : 'Nothing this month', 'Type what you spent below, like “$45 gas” or “groceries 120”. Brain sorts it into a category.', 'money')); return; }
    // Category breakdown
    const byCat = {}; items.filter(x => x.kind !== 'income').forEach(x => { const c = x.category || guessCat(x.note); byCat[c] = (byCat[c] || 0) + (+x.amount || 0); });
    const catB = settings.catBudgets || {};
    Object.keys(catB).forEach(c => { if (catB[c] && !(c in byCat)) byCat[c] = 0; });
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    if (cats.length) host.append(h('div.section', [h('div.head.big', 'Categories'), h('div.card', { onclick: budgetSheet, style: { cursor: 'pointer' } }, [
      h('div', { style: { display: 'flex', height: '12px', borderRadius: '6px', overflow: 'hidden', gap: '2px', marginBottom: '12px' } }, cats.map(([c, v]) => h('i', { style: { flex: String(v), background: cat(c)[2] } }))),
      ...cats.map(([c, v]) => h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0' } }, [
        h('i', { style: { width: '10px', height: '10px', borderRadius: '5px', background: cat(c)[2], flex: 'none' } }), h('span', { style: { flex: '1' } }, cat(c)[1]),
        h('span', { style: { color: catB[c] && v > catB[c] ? 'var(--red)' : 'var(--label-2)', fontSize: '.875rem' } }, catB[c] ? (v > catB[c] ? `${fmt(v - catB[c])} over` : `of ${fmt(catB[c])}`) : Math.round(v / spent * 100) + '%'), h('span.num', { style: { fontWeight: '600', minWidth: '76px', textAlign: 'right' } }, fmt(v))]))])]));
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

  /* ---------- Payday: what's safe to spend until the next paycheck ---------- */
  const shortDay = d => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  function safeCard() {
    const r = safeToSpend({ pay: settings.pay, money: all, bills, goals: goals.list() });
    if (!r) return h('div.section', h('button.card', { onclick: paySheet, style: { width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '12px' } }, [
      h('span', { 'aria-hidden': 'true', html: ui.icons.calendar, style: { width: '30px', height: '30px', borderRadius: '8px', background: 'var(--green)', color: '#fff', flex: 'none', display: 'grid', placeItems: 'center', padding: '6px' } }),
      h('div', { style: { flex: '1' } }, [h('div', { style: { fontWeight: '600' } }, 'Add Your Payday'), h('div', { style: { color: 'var(--label-2)', fontSize: '.875rem' } }, 'See what’s safe to spend until your next paycheck.')]),
      h('span', { html: ui.icons.chev, style: { color: 'var(--label-3)', display: 'inline-flex' } })]));
    const neg = r.safe < 0;
    return h('div.section', h('button.card', { onclick: () => safeDetail(r), style: { width: '100%', textAlign: 'left', display: 'block' } }, [
      h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '600', textTransform: 'uppercase' } }, 'Safe to Spend'),
      h('div.num', { style: { font: '700 2.5rem/1.1 var(--rounded)', margin: '4px 0 2px', color: neg ? 'var(--red)' : 'var(--green)' } }, (neg ? '−' : '') + fmt(Math.abs(r.safe))),
      h('div', { style: { color: 'var(--label-2)', fontSize: '.9375rem' } }, neg ? `${fmt(-r.safe)} short before payday ${shortDay(r.next)}` : `${fmt(r.perDay)} a day until payday ${shortDay(r.next)}`),
      h('div', { style: { color: 'var(--label-3)', fontSize: '.8125rem', marginTop: '6px' } }, `After ${[r.billsDue.length ? `${r.billsDue.length} bill${r.billsDue.length > 1 ? 's' : ''}` : null, r.goalsDue.length ? `${r.goalsDue.length} goal${r.goalsDue.length > 1 ? 's' : ''}` : null, 'what you’ve spent'].filter(Boolean).join(', ')}`)]));
  }
  function safeDetail(r) {
    const s = ui.sheet({ title: 'Safe to Spend' });
    const line = (title, amt, sub) => ui.row({ title, sub, right: h('span.num', { style: { fontWeight: '600' } }, amt) });
    s.body.append(
      ui.section(`Since payday ${shortDay(r.last)}`, [
        line('Paycheck', fmt(r.paycheck)),
        line('Spent so far', '−' + fmt(r.spent)),
        ...r.billsDue.map(b => line(b.name, '−' + fmt(b.amount), b.day < ui.dayKey() ? 'Overdue since ' + ui.parseDay(b.day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Bill due ' + ui.relDay(b.day))),
        ...r.setAside.map(g => line(g.name, '−' + fmt(g.amount), 'Set aside since payday')),
        ...r.goalsDue.map(g => line(g.name, g.amount ? '−' + fmt(g.amount) : 'Done', g.amount ? `Goal · ${fmt(g.share)} this paycheck${g.viaBill ? ', part of it the bill' : ''}` : `Goal · ${fmt(g.share)} covered`)),
        ui.row({ title: h('b', 'Safe to spend'), right: h('span.num', { style: { fontWeight: '700', color: r.safe < 0 ? 'var(--red)' : 'var(--green)' } }, (r.safe < 0 ? '−' : '') + fmt(Math.abs(r.safe))) })],
        `Goals with a Finish By date set aside their share of each paycheck. Next payday is ${r.next.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}.`),
      ui.section(null, [ui.row({ title: 'Payday Settings', chevron: true, onclick: () => { s.close(); setTimeout(paySheet, 300); } })]));
  }
  function paySheet() {
    const pay = settings.pay || {};
    const amt = ui.input(pay.amount || '', { type: 'number', inputmode: 'decimal', step: '0.01', right: true, placeholder: '0' });
    const every = h('select', { 'aria-label': 'How often' }, [['2weeks', 'Every 2 Weeks'], ['week', 'Every Week'], ['semimonth', 'Twice a Month'], ['month', 'Once a Month']].map(([v, l]) => h('option', { value: v }, l))); every.value = pay.every || '2weeks';
    const anchor = h('input.inline.right', { type: 'date', value: pay.anchor || ui.dayKey(), 'aria-label': 'A recent payday' });
    const dayOpts = () => Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1 }, i + 1 === 31 ? 'Last day' : String(i + 1)));
    const d1 = h('select', { 'aria-label': 'First payday' }, dayOpts()), d2 = h('select', { 'aria-label': 'Second payday' }, dayOpts()), dm = h('select', { 'aria-label': 'Payday' }, dayOpts());
    d1.value = pay.days?.[0] || 1; d2.value = pay.days?.[1] || 15; dm.value = pay.day || 1;
    const rA = ui.field('A Recent Payday', anchor), r1 = ui.field('First Payday', d1), r2 = ui.field('Second Payday', d2), rM = ui.field('Payday', dm);
    const sync = () => { const v = every.value; rA.style.display = v === 'week' || v === '2weeks' ? '' : 'none'; r1.style.display = r2.style.display = v === 'semimonth' ? '' : 'none'; rM.style.display = v === 'month' ? '' : 'none'; };
    every.onchange = sync;
    const s = ui.sheet({ title: 'Payday', done: 'Save', onDone: () => {
      const a = Math.round((+amt.value || 0) * 100) / 100;
      if (!(a > 0)) { ui.toast('Enter your take-home pay', { icon: 'info', color: 'var(--orange)' }); return false; }
      const p = { every: every.value, amount: a, anchor: anchor.value || ui.dayKey(), days: [+d1.value, +d2.value].sort((x, y) => x - y), day: +dm.value };
      settings = { ...settings, pay: p }; meta.set({ pay: p }); render();
      window.dispatchEvent(new Event('brain:payday'));
    } });
    s.body.append(ui.section(null, [ui.field('Take-Home Pay', amt)], 'What lands in your account each paycheck, after taxes.'),
      ui.section('Schedule', [ui.field('How Often', every), rA, r1, r2, rM], 'Brain reminds you on payday and shows what’s safe to spend until the next one.'),
      settings.pay ? h('div.section', h('button.btn.destructive', { onclick: () => { s.close(); const { pay: _p, ...rest } = settings; settings = rest; meta.set({ pay: null }); render(); window.dispatchEvent(new Event('brain:payday')); } }, 'Turn Off Payday')) : null);
    sync();
  }

  function edit(x) {
    const amt = ui.input(x.amount, { type: 'number', inputmode: 'decimal', step: '0.01', right: true });
    const note = ui.input(x.note, { right: true, placeholder: 'What for' });
    const day = h('input.inline.right', { type: 'date', value: x.day });
    const kind = h('select', { 'aria-label': 'Type' }, [['expense', 'Spending'], ['income', 'Income']].map(([v, l]) => h('option', { value: v }, l))); kind.value = x.kind || 'expense';
    const c = h('select', { 'aria-label': 'Category' }, CATS.map(([v, l]) => h('option', { value: v }, l))); c.value = x.category || guessCat(x.note);
    const s = ui.sheet({ title: 'Edit', done: 'Save', onDone: () => { money.update(x.id, { amount: +amt.value || 0, note: note.value.trim(), day: day.value || x.day, kind: kind.value, category: kind.value === 'income' ? null : c.value }); } });
    s.body.append(ui.section(null, [ui.field('Amount', amt), ui.field('Note', note), ui.field('Date', day), ui.field('Type', kind), ui.field('Category', c)]),
      h('div.section', h('button.btn.destructive', { onclick: () => { s.close(); money.remove(x.id); ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => { const { id: _i, ...rest } = x; money.set(x.id, rest); } }); } }, 'Delete')));
  }

  /* ---------- Bills and subscriptions ---------- */
  function markPaid(b, d) {
    const key = periodKey(b, d);
    const id = money.addLocal({ amount: +b.amount || 0, note: b.name, kind: 'expense', day: ui.dayKey(), category: b.category || 'bills', bill: b.id });
    billsCol.update(b.id, { ['paid.' + key]: Date.now() });
    const undoGoal = goals.onBillPaid(b, key);
    ui.haptic('success');
    ui.toast(`${b.name} paid · ${fmt(+b.amount || 0)}`, { action: 'Undo', onAction: () => { money.remove(id); undoGoal?.(); const paid = { ...(b.paid || {}) }; delete paid[key]; billsCol.update(b.id, { paid }); } });
  }
  function billsSheet() {
    const s = ui.sheet({ title: 'Bills', medium: false });
    const list = h('div'); s.body.append(list);
    const draw = () => {
      list.innerHTML = '';
      const monthly = bills.reduce((t, b) => t + (b.every === 'year' ? (+b.amount || 0) / 12 : (+b.amount || 0)), 0);
      if (bills.length) list.append(h('div.section', h('div.card', [h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '600', textTransform: 'uppercase' } }, 'About a month'),
        h('div.num', { style: { font: '700 2rem/1.1 var(--rounded)', marginTop: '4px' } }, fmt(monthly))])));
      list.append(ui.section(bills.length ? 'Recurring' : null, [
        ...bills.slice().sort((a, b) => (nextDue(a) || 9e15) - (nextDue(b) || 9e15)).map(b => { const d = nextDue(b); return ui.row({ title: b.name, sub: `${b.every === 'year' ? 'Yearly' : 'Monthly'}${d ? ' · next ' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}`, detail: fmt(+b.amount || 0), chevron: true, onclick: () => editBill(b, draw) }); }),
        ui.row({ title: 'Add a Bill or Subscription', tint: true, onclick: () => editBill(null, draw) })],
        'Rent, phone, insurance, Netflix, the gym. Brain reminds you the day before each one is due.'));
    };
    s.draw = draw; draw(); billsSheet.redraw = draw;
  }
  function editBill(b, after) {
    const isNew = !b; b = b || { name: '', amount: '', day: new Date().getDate(), every: 'month', month: new Date().getMonth() + 1, category: 'bills' };
    const name = ui.input(b.name, { placeholder: 'Rent, Netflix…', right: true });
    const amt = ui.input(b.amount, { type: 'number', inputmode: 'decimal', step: '0.01', right: true, placeholder: '0' });
    const every = h('select', { 'aria-label': 'Repeats' }, [['month', 'Monthly'], ['year', 'Yearly']].map(([v, l]) => h('option', { value: v }, l))); every.value = b.every || 'month';
    const mon = h('select', { 'aria-label': 'Month' }, Array.from({ length: 12 }, (_, i) => h('option', { value: i + 1 }, new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' })))); mon.value = b.month || 1;
    const day = h('select', { 'aria-label': 'Day' }, Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1 }, String(i + 1)))); day.value = b.day || 1;
    const c = h('select', { 'aria-label': 'Category' }, CATS.map(([v, l]) => h('option', { value: v }, l))); c.value = b.category || 'bills';
    const monRow = ui.field('Month', mon); const syncM = () => { monRow.style.display = every.value === 'year' ? '' : 'none'; }; every.onchange = syncM; syncM();
    name.addEventListener('change', () => { if (isNew) c.value = guessCat(name.value) === 'other' ? 'bills' : guessCat(name.value); });
    const s = ui.sheet({ title: isNew ? 'New Bill' : 'Edit Bill', done: isNew ? 'Add' : 'Save', onDone: () => {
      const data = { name: name.value.trim(), amount: +amt.value || 0, every: every.value, day: +day.value, month: +mon.value, category: c.value };
      if (!data.name) { ui.toast('Name the bill', { icon: 'info', color: 'var(--orange)' }); return false; }
      isNew ? billsCol.addLocal({ ...data, paid: {}, since: Date.now() }) : billsCol.update(b.id, data);
      setTimeout(() => after?.(), 50);
    } });
    s.body.append(ui.section(null, [ui.field('Name', name), ui.field('Amount', amt)]),
      ui.section('Due', [ui.field('Repeats', every), monRow, ui.field('Day of the Month', day)], 'If a month is shorter, Brain uses its last day.'),
      ui.section(null, [ui.field('Category', c)]),
      isNew ? null : h('div.section', h('button.btn.destructive', { onclick: async () => { if (await ui.confirmDelete(b.name)) { s.close(); billsCol.remove(b.id); setTimeout(() => after?.(), 50); } } }, 'Delete Bill')));
    if (isNew) setTimeout(() => name.focus(), 350);
  }

  function budgetSheet() {
    const b = ui.input(settings.budget || '', { type: 'number', inputmode: 'decimal', right: true, placeholder: 'None' });
    const cb = settings.catBudgets || {};
    const per = CATS.filter(c => c[0] !== 'other').map(([id, label]) => [id, label, ui.input(cb[id] || '', { type: 'number', inputmode: 'decimal', right: true, placeholder: 'None' })]);
    ui.sheet({ title: 'Budgets', done: 'Save', onDone: () => {
      const catBudgets = Object.fromEntries(per.map(([id, , i]) => [id, +i.value || 0]).filter(([, v]) => v > 0));
      settings = { ...settings, budget: +b.value || 0, catBudgets }; meta.set({ budget: settings.budget, catBudgets }); render();
    } }).body.append(ui.section(null, [ui.field('Monthly Budget', b)], 'Brain shows how much is left and how much you can spend a day for the rest of the month.'),
      ui.section('By Category', per.map(([, label, i]) => ui.field(label, i)), 'Optional. Categories show how much of each budget is left, and turn red when you go over.'));
  }

  /* ---------- Receipt photo: reads the store and total on your iPhone ---------- */
  async function receipt() {
    if (!(await native.has('vision'))) { ui.toast('Receipt photos need the Brain app on your iPhone', { icon: 'info', color: 'var(--orange)' }); return; }
    const src = await ui.actions('Add a receipt', [{ label: 'Take Photo', value: 'camera' }, { label: 'Choose from Library', value: 'library' }]);
    if (!src) return;
    let r; try { r = await native.vision.capture(src); } catch (e) { ui.toast('Could not read the photo'); return; }
    if (!r || r.cancelled) return;
    const lines = (r.text || []).map(x => String(x).trim()).filter(Boolean);
    const amt = x => { const m = x.replace(/[Oo](?=\d)|(?<=\d)[Oo]/g, '0').match(/\$?\s*(\d{1,5}[.,]\d{2})\b/g); return m ? m.map(v => +v.replace(/[^\d.,]/g, '').replace(',', '.')) : []; };
    // Total: the amount on a TOTAL line (not subtotal), else the amount after it, else the largest amount.
    let total = 0;
    for (let i = 0; i < lines.length; i++) {
      if (/\b(grand\s*)?total\b|amount\s*due|balance\s*due/i.test(lines[i]) && !/sub\s*-?\s*total|total\s*(tax|savings|items?)/i.test(lines[i])) {
        const a = amt(lines[i]).concat(amt(lines[i + 1] || '')); if (a.length) total = Math.max(total, a[0]);
      }
    }
    if (!total) total = Math.max(0, ...lines.flatMap(amt).filter(v => v < 20000));
    const store = lines.find(x => /[A-Za-z]{3}/.test(x) && !/receipt|welcome|thank|store\s*#|tel|phone|www\.|\d{3}[-.\s]\d{3}[-.\s]\d{4}|^\d/i.test(x)) || 'Receipt';
    const name = store.replace(/\s+/g, ' ').replace(/^(.{0,40}).*$/, '$1').trim().replace(/[A-Za-z][A-Za-z'’]*/g, w => w === w.toUpperCase() && w.length > 2 ? w[0] + w.slice(1).toLowerCase() : w);
    const dm = lines.join(' ').match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
    let day = ui.dayKey();
    if (dm) { const y = +dm[3] < 100 ? 2000 + +dm[3] : +dm[3], d = new Date(y, +dm[1] - 1, +dm[2]); if (!isNaN(d) && d <= new Date() && Date.now() - d < 90 * 864e5) day = ui.dayKey(d); }
    if (!total) { ui.toast('Couldn’t find a total. Type it below.', { icon: 'info', color: 'var(--orange)' }); inp.value = name + ' '; inp.focus(); return; }
    const d = { amount: total, note: name, kind: 'expense', day, category: guessCat(name + ' ' + lines.slice(0, 6).join(' ')) };
    const id = money.addLocal(d); ui.haptic('success');
    ui.toast(`${fmt(total)} at ${name}`, { action: 'Edit', onAction: () => edit({ id, ...d }) });
  }

  const unsub = money.watch(list => { all = list; render(); }, { order: null });
  const unsubB = billsCol.watch(list => { bills = list; render(); billsSheet.redraw?.(); }, { order: null });
  const unsubG = goals.watch(render);
  // #/money/goal/<id> opens that goal (the Goals app links here). Boot calls route after mount.
  const route = path => { if (path[0] === 'goal' && path[1]) goals.open(path[1]); };
  return { route, unmount: () => { unsub(); unsubB(); unsubG(); } };
}
