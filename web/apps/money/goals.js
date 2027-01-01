// Money goals: pay something off (car loan, credit card) or save up for something (a trip, a new phone).
// Data: money_goals { name, kind: 'payoff'|'save', target, start (saved before tracking), log: [{ id, amount, day, bill? }],
//                     by?: 'YYYY-MM-DD', bill?: billId (payoff: paying this bill counts toward it), doneAt? }
// Shared with the Goals app, which lists these goals too.
export const paid = g => (+g.start || 0) + (g.log || []).reduce((s, x) => s + (+x.amount || 0), 0);
export const left = g => Math.max(0, (+g.target || 0) - paid(g));
export const isDone = g => (+g.target || 0) > 0 && left(g) < 0.005;
export const pct = g => (+g.target ? Math.min(100, paid(g) / +g.target * 100) : 0);
export const fmt = n => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 });
const word = g => g.kind === 'save' ? { verb: 'saved', add: 'Add Money', done: 'Reached', noun: 'Savings goal' } : { verb: 'paid', add: 'Add Payment', done: 'Paid off', noun: 'Payoff goal' };
const monthYear = d => d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

// One line about where the goal stands: finished, the monthly amount a deadline needs, or the pace so far.
export function status(g) {
    const w = word(g);
    if (isDone(g)) return `${w.done}${g.doneAt ? ' ' + new Date(g.doneAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''}`;
    const rest = left(g), now = new Date();
    if (g.by) {
      const by = parseDay(g.by);
      const months = (by.getFullYear() - now.getFullYear()) * 12 + by.getMonth() - now.getMonth();
      if (by < now) return `${fmt(rest)} to go · past ${monthYear(by)}`;
      return `${fmt(rest / Math.max(1, months))} a month to finish by ${monthYear(by)}`;
    }
    const recent = (g.log || []).filter(x => x.day && now - parseDay(x.day) < 180 * 864e5);
    if (recent.length >= 2) {
      const first = Math.min(...recent.map(x => parseDay(x.day).getTime()));
      const days = (now - first) / 864e5;
      const perMonth = recent.reduce((s, x) => s + (+x.amount || 0), 0) / Math.max(1, days / 30.44);
      if (days >= 20 && perMonth > 0) { const end = new Date(now.getTime() + rest / perMonth * 30.44 * 864e5); return `${fmt(rest)} to go · at this pace, ${monthYear(end)}`; }
    }
    return `${fmt(rest)} to go`;
}

export function createGoals({ ui, db, money, getBills }) {
  const { h } = ui;
  const col = db.col('money_goals');
  let goals = [], openDraw = null, pendingOpen = null;
  const color = g => isDone(g) ? 'var(--green)' : g.kind === 'save' ? '#34c759' : '#007aff';

  const bar = (g, hgt = 8) => h('div', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct(g))), style: { height: hgt + 'px', borderRadius: hgt / 2 + 'px', background: 'var(--fill-2)', overflow: 'hidden' } },
    h('i', { style: { display: 'block', height: '100%', width: pct(g) + '%', borderRadius: hgt / 2 + 'px', background: color(g), transition: 'width .4s var(--ease)' } }));

  function section() {
    const list = goals.slice().sort((a, b) => (isDone(a) - isDone(b)) || ((a.createdAt || 0) - (b.createdAt || 0)));
    if (!list.length) return ui.section('Goals', [ui.row({ title: 'Add a Goal', tint: true, onclick: () => editGoal(null) })],
      'Pay off your car or a card, or save up for a trip or something you want. Brain tracks how close you are.');
    return h('div.section', [
      h('div.head.big', [h('span', 'Goals'), h('button.more', { onclick: () => editGoal(null) }, 'Add')]),
      h('div.card', { style: { padding: '4px 16px' } }, list.map((g, i) => h('button', { onclick: () => { ui.haptic('selection'); detail(g.id); }, 'aria-label': `${g.name}, ${Math.round(pct(g))} percent`,
        style: { display: 'block', width: '100%', textAlign: 'left', padding: '12px 0', borderTop: i ? '0.5px solid var(--sep)' : '0' } }, [
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '8px' } }, [
          h('span', { style: { flex: '1', fontWeight: '600', overflowWrap: 'anywhere' } }, g.name),
          h('span.num', { style: { color: 'var(--label-2)', fontSize: '.875rem', whiteSpace: 'nowrap' } }, `${fmt(paid(g))} of ${fmt(+g.target || 0)}`)]),
        h('div', { style: { margin: '8px 0 6px' } }, bar(g)),
        h('div', { style: { color: isDone(g) ? 'var(--green)' : 'var(--label-2)', fontSize: '.8125rem', fontWeight: isDone(g) ? '600' : '400' } }, status(g))])))]);
  }

  // Finished the goal with this change? Celebrate once.
  function record(g, entry, undoExtra) {
    const before = isDone(g);
    const log = [...(g.log || []), entry];
    const next = { ...g, log };
    const upd = { log };
    if (!before && isDone(next)) upd.doneAt = Date.now();
    col.update(g.id, upd);
    const undo = () => { const cur = goals.find(x => x.id === g.id) || next; const u = { log: (cur.log || []).filter(x => x.id !== entry.id) }; if (upd.doneAt) u.doneAt = null; col.update(g.id, u); undoExtra?.(); };
    if (upd.doneAt) { ui.haptic('success'); ui.toast(g.kind === 'save' ? `You reached ${g.name}` : `${g.name} is paid off`, { icon: 'star', color: 'var(--orange)', action: 'Undo', onAction: undo, ms: 5000 }); }
    return { undo, finished: !!upd.doneAt };
  }

  function addMoney(g) {
    const w = word(g), bill = g.bill && getBills().find(b => b.id === g.bill);
    const lastAmt = (g.log || []).slice(-1)[0]?.amount;
    const amt = ui.input(bill ? +bill.amount || '' : lastAmt || '', { type: 'number', inputmode: 'decimal', step: '0.01', right: true, placeholder: '0' });
    const day = h('input.inline.right', { type: 'date', value: ui.dayKey(), 'aria-label': 'Date' });
    let asSpend = g.kind !== 'save';
    ui.sheet({ title: w.add, done: 'Add', onDone: () => {
      const a = Math.round((+amt.value || 0) * 100) / 100;
      if (a <= 0) { ui.toast('Enter an amount', { icon: 'info', color: 'var(--orange)' }); return false; }
      const entry = { id: Math.random().toString(36).slice(2, 10), amount: a, day: day.value || ui.dayKey() };
      const spendId = asSpend ? money.addLocal({ amount: a, note: g.name, kind: 'expense', day: entry.day, category: g.kind === 'save' ? 'other' : 'bills', goal: g.id }) : null;
      ui.haptic('success');
      const r = record(g, entry, () => { if (spendId) money.remove(spendId); });
      if (!r.finished) ui.toast(`${fmt(a)} ${w.verb} · ${g.name}`, { action: 'Undo', onAction: r.undo });
    } }).body.append(
      ui.section(null, [ui.field('Amount', amt), ui.field('Date', day)]),
      ui.section(null, [ui.row({ title: 'Count as Spending', right: ui.toggle(asSpend, v => { asSpend = v; }) })],
        g.kind === 'save' ? 'Turn on if this money left your budget this month.' : 'Adds it to this month’s spending too. Leave off if you already logged it.'));
    setTimeout(() => amt.focus(), 350);
  }

  function detail(id) {
    const s = ui.sheet({ title: 'Goal', onClose: () => { openDraw = null; } });
    const draw = () => {
      const g = goals.find(x => x.id === id);
      if (!g) { s.close(); return; }
      const w = word(g);
      s.body.innerHTML = '';
      s.body.append(h('div.section', h('div.card', [
        h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '600', textTransform: 'uppercase' } }, w.noun),
        h('div', { style: { font: '700 1.375rem/1.2 var(--font)', margin: '2px 0 10px', overflowWrap: 'anywhere' } }, g.name),
        h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '6px', flexWrap: 'wrap' } }, [
          h('span.num', { style: { font: '700 2.25rem/1.1 var(--rounded)' } }, fmt(paid(g))),
          h('span', { style: { color: 'var(--label-2)' } }, `${w.verb} of ${fmt(+g.target || 0)}`)]),
        h('div', { style: { margin: '12px 0 8px' } }, bar(g, 10)),
        h('div', { style: { display: 'flex', justifyContent: 'space-between', color: 'var(--label-2)', fontSize: '.875rem' } }, [h('span', status(g)), h('span.num', Math.round(pct(g)) + '%')])])),
        isDone(g) ? null : h('div.section', h('button.btn', { onclick: () => addMoney(g) }, w.add)));
      const log = (g.log || []).slice().sort((a, b) => (b.day || '').localeCompare(a.day || ''));
      if (log.length) s.body.append(ui.section('History', log.map(x => {
        const r = ui.row({ title: ui.relDay(x.day), sub: x.bill ? 'Bill paid' : null, detail: fmt(+x.amount || 0) });
        ui.swipe(r, [{ label: 'Delete', color: 'var(--red)', onclick: () => {
          const cur = goals.find(y => y.id === id) || g;
          const u = { log: (cur.log || []).filter(y => y.id !== x.id) }; if (cur.doneAt) u.doneAt = null;
          col.update(id, u);
          ui.toast('Removed', { action: 'Undo', onAction: () => { const c2 = goals.find(y => y.id === id) || cur; col.update(id, { log: [...(c2.log || []), x], ...(cur.doneAt ? { doneAt: cur.doneAt } : {}) }); } });
        } }]);
        return r;
      }), 'Swipe left to remove a mistake.'));
      s.body.append(ui.section(null, [ui.row({ title: 'Edit Goal', chevron: true, onclick: () => editGoal(g) })]));
    };
    openDraw = draw; draw();
  }

  function editGoal(g) {
    const isNew = !g; g = g || { kind: 'payoff', name: '', target: '', start: 0, log: [] };
    let kind = g.kind || 'payoff';
    const name = ui.input(g.name, { right: true, placeholder: 'Car loan, Japan trip…' });
    const target = ui.input(g.target || '', { type: 'number', inputmode: 'decimal', step: '0.01', right: true, placeholder: '0' });
    const start = ui.input(g.start || '', { type: 'number', inputmode: 'decimal', step: '0.01', right: true, placeholder: '0' });
    const by = h('input.inline.right', { type: 'date', value: g.by || '', 'aria-label': 'Finish by' });
    const bills = getBills();
    const bill = h('select', { 'aria-label': 'Linked bill' }, [h('option', { value: '' }, 'None'), ...bills.map(b => h('option', { value: b.id }, `${b.name} · ${fmt(+b.amount || 0)}`))]); bill.value = g.bill || '';
    const targetRow = ui.field('Amount Owed', target), startRow = ui.field('Saved So Far', start), billSec = ui.section(null, [ui.field('Linked Bill', bill)], 'When you tap Paid on this bill, the payment counts toward the goal.');
    const mainSec = ui.section(null, [ui.field('Name', name), targetRow, startRow], ' ');
    const sync = () => {
      mainSec.querySelector('.foot').textContent = kind === 'save' ? 'Count money you already set aside in Saved So Far.' : 'For a loan or card, use what you owe today.';
      targetRow.querySelector('.title, label, span')?.replaceChildren(kind === 'save' ? 'Goal Amount' : 'Amount Owed');
      startRow.style.display = kind === 'save' ? '' : 'none';
      billSec.style.display = kind === 'payoff' && bills.length ? '' : 'none';
      name.placeholder = kind === 'save' ? 'Japan trip, new phone…' : 'Car loan, credit card…';
    };
    const s = ui.sheet({ title: isNew ? 'New Goal' : 'Edit Goal', done: isNew ? 'Add' : 'Save', onDone: () => {
      const data = { kind, name: name.value.trim(), target: Math.round((+target.value || 0) * 100) / 100, start: kind === 'save' ? Math.round((+start.value || 0) * 100) / 100 : (+g.start || 0), by: by.value || null, bill: kind === 'payoff' ? (bill.value || null) : null };
      if (!data.name) { ui.toast('Name the goal', { icon: 'info', color: 'var(--orange)' }); return false; }
      if (!(data.target > 0)) { ui.toast(kind === 'save' ? 'Enter how much you want to save' : 'Enter how much you owe', { icon: 'info', color: 'var(--orange)' }); return false; }
      const done = isDone({ ...g, ...data });
      data.doneAt = done ? (g.doneAt || Date.now()) : null;
      if (isNew) { col.addLocal({ ...data, log: [] }); ui.haptic('success'); } else col.update(g.id, data);
    } });
    s.body.append(
      isNew ? h('div.section', ui.segmented([['payoff', 'Pay Off'], ['save', 'Save Up']], kind, v => { kind = v; sync(); })) : null,
      mainSec,
      ui.section(null, [ui.field('Finish By', by)], 'Optional. Brain works out how much to put in each month.'),
      billSec,
      isNew ? null : h('div.section', h('button.btn.destructive', { onclick: async () => { if (await ui.confirmDelete(g.name)) { s.close(); const { id, ...rest } = g; col.remove(id); ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => col.set(id, rest) }); } } }, 'Delete Goal')));
    sync();
    if (isNew) setTimeout(() => name.focus(), 350);
  }

  // A linked bill was marked paid: count it toward the payoff goal. Returns an undo, or null.
  function onBillPaid(b, key) {
    const g = goals.find(x => x.kind === 'payoff' && x.bill === b.id && !isDone(x));
    if (!g) return null;
    return record(g, { id: Math.random().toString(36).slice(2, 10), amount: +b.amount || 0, day: ui.dayKey(), bill: key }).undo;
  }

  // Open one goal (from the Goals app). Waits for the first snapshot if needed.
  function open(id) { if (goals.some(g => g.id === id)) detail(id); else pendingOpen = id; }
  function watch(cb) { return col.watch(list => { goals = list; cb(); openDraw?.(); if (pendingOpen && goals.some(g => g.id === pendingOpen)) { const id = pendingOpen; pendingOpen = null; detail(id); } }, { order: null }); }
  return { section, watch, onBillPaid, open, list: () => goals };
}
