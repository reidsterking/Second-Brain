// Work (a tab in Notes): quick phone orders. Each order has the customer's name, an optional phone number and
// pickup time, and what they ordered. Orders delete themselves 24 hours after you take them.
// Data: work_orders { name, phone?, pickup?, items, how?: 'pickup'|'curbside', car?, total?, paid?, done?, createdAt, expiresAt }
import { createShifts } from './shifts.js';
export const WORK_TTL = 24 * 3600e3;

/** When is it being picked up? "6:30", "6:30pm", "630", "in 20 min" -> ms, relative to when the order was taken. */
export function pickupAt(text, taken = Date.now()) {
  const t = (text || '').trim().toLowerCase(); if (!t) return null;
  const rel = /^(?:in\s*)?(\d{1,3})\s*(m|min|mins|minutes?)$/.exec(t) || /^in\s*(\d{1,3})$/.exec(t);
  if (rel) return taken + +rel[1] * 60e3;
  const m = /^(\d{1,2})(?::?(\d{2}))?\s*(a|am|p|pm)?$/.exec(t.replace(/\s+/g, ''));
  if (!m) return null;
  let hh = +m[1], mm = +(m[2] || 0); if (hh > 23 || mm > 59) return null;
  const base = new Date(taken), mk = hr => { const d = new Date(base); d.setHours(hr, mm, 0, 0); return +d; };
  if (m[3]) { hh = hh % 12 + (m[3].startsWith('p') ? 12 : 0); let x = mk(hh); if (x < taken - 36e5) x += 864e5; return x; }
  // No AM/PM: the next time that reads like this (e.g. "6:30" at 5 PM means 6:30 PM).
  const opts = (hh >= 13 ? [hh] : [hh % 12, hh % 12 + 12]).flatMap(hr => [mk(hr), mk(hr) + 864e5]).filter(x => x > taken - 15 * 60e3).sort((a, b) => a - b);
  return opts[0] || null;
}
const live = o => (o.createdAt || Date.now()) > Date.now() - WORK_TTL;

/** Remove orders older than 24 hours. Safe to call often (boot calls it too). */
export async function purgeWork(db) {
  try {
    const col = db.col('work_orders');
    for (const o of await col.list({ order: null })) if (!live(o)) col.remove(o.id);
  } catch {}
}

export function createWork(el, ctx, { tabs, back }) {
  const { ui, db } = ctx; const { h } = ui;
  const col = db.col('work_orders');
  let all = [], onList = null, stopEditor = null, freq = {};
  const shifts = createShifts(ctx);
  shifts.onChange = () => onList?.();
  db.meta('work').get().then(m => { freq = m.items || {}; }).catch(() => {});
  // Learn the items you type most (no names or numbers, just the item text) for one-tap chips.
  const learn = text => {
    const lines = [...new Set((text || '').split('\n').map(l => l.trim()).filter(l => l.length > 1 && l.length < 60))];
    if (!lines.length) return;
    lines.forEach(l => { freq[l] = (freq[l] || 0) + 1; });
    const top = Object.fromEntries(Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 40));
    freq = top; db.meta('work').set({ items: top });
  };
  const unsub = col.watch(list => {
    all = list.filter(live);
    list.filter(o => !live(o)).forEach(o => col.remove(o.id));
    onList?.();
  }, { order: null });
  const time = ms => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const leftText = o => { const hrs = Math.max(0, Math.ceil(((o.createdAt || Date.now()) + WORK_TTL - Date.now()) / 36e5)); return hrs <= 1 ? 'Deletes within the hour' : `Deletes in ${hrs} hours`; };
  const firstLine = s => (s || '').split('\n').map(l => l.trim()).filter(Boolean).join(', ').slice(0, 90);

  function list() {
    stopEditor?.();
    const p = ui.page(el, { title: 'Notes', actions: [{ icon: 'plus', aria: 'New order', onclick: newOrder }] });
    const host = h('div');
    p.content.append(tabs(), host);
    onList = () => {
      host.innerHTML = '';
      shifts.render(host);
      const sorted = all.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      const open = sorted.filter(o => !o.done), done = sorted.filter(o => o.done);
      const row = o => {
        const sub = [time(o.createdAt || Date.now()), o.pickup ? (o.how === 'curbside' ? 'curbside ' : 'pickup ') + o.pickup : o.how === 'curbside' ? 'curbside' : null, o.how === 'curbside' && o.car ? o.car : null,
          +o.total ? '$' + (+o.total).toFixed(2) + (o.paid ? ' paid' : ' due') : o.paid ? 'paid' : null, firstLine(o.items) || 'No items yet'].filter(Boolean).join(' · ');
        const r = ui.row({ left: ui.glyph(o.done ? '#8e8e93' : '#ff3b30', o.done ? 'check' : 'phone'), title: o.name || 'No name', sub, chevron: true, onclick: () => ctx.go(['work', o.id]) });
        if (o.done) r.querySelector('.title').style.color = 'var(--label-2)';
        return ui.swipe(r, [
          { label: o.done ? 'Reopen' : 'Done', color: o.done ? 'var(--blue)' : 'var(--green)', onclick: () => { col.update(o.id, { done: !o.done }); ui.haptic('success'); } },
          { label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...keep } = o; col.remove(id); ui.toast('Order deleted', { action: 'Undo', onAction: () => col.set(id, keep) }); } }]);
      };
      if (!sorted.length) host.append(ui.section('Phone Orders', [ui.row({ title: 'No orders right now', sub: 'Tap + when you take an order over the phone. Orders delete themselves after 24 hours.' })]));
      if (open.length) host.append(ui.section('Orders', open.map(row)));
      if (done.length) host.append(ui.section('Done', done.map(row)));
      if (sorted.length) host.append(h('div.section', h('div.foot', 'Work orders delete themselves 24 hours after you take them. Swipe an order to mark it done.')));
    };
    onList();
  }

  function newOrder() { const now = Date.now(); const id = col.addLocal({ name: '', phone: '', pickup: '', items: '', done: false, createdAt: now, expiresAt: now + WORK_TTL }); ctx.go(['work', id]); }

  async function open(id) {
    stopEditor?.(); onList = null;
    const o = all.find(x => x.id === id) || await col.get(id);
    if (!o || !live(o)) { back(); return; }
    const p = ui.page(el, { title: '', back, backLabel: 'Work', large: false, actions: [
      ...(o.phone ? [{ icon: 'phone', aria: 'Call ' + (o.name || 'customer'), onclick: () => { location.href = 'tel:' + o.phone.replace(/[^\d+]/g, ''); } }] : []),
      { icon: 'trash', aria: 'Delete order', onclick: async () => { if (await ui.confirmDelete('this order')) { save.cancel(); stopEditor = null; col.remove(id); back(); } } }] });
    const name = h('input.title-input', { value: o.name || '', placeholder: 'Name', autocapitalize: 'words', autocomplete: 'off', 'aria-label': 'Customer name', enterkeyhint: 'next' });
    const phone = ui.input(o.phone || '', { type: 'tel', inputmode: 'tel', placeholder: 'Optional', right: true, autocomplete: 'off' });
    const pickup = ui.input(o.pickup || '', { placeholder: 'e.g. 6:30', right: true, autocomplete: 'off' });
    const car = ui.input(o.car || '', { placeholder: 'e.g. silver Civic', right: true, autocomplete: 'off' });
    const total = ui.input(o.total || '', { type: 'number', inputmode: 'decimal', placeholder: '0.00', right: true });
    let how = o.how || 'pickup', paid = !!o.paid;
    const carRow = ui.field('Car', car);
    const howSeg = ui.segmented([['pickup', 'Pickup'], ['curbside', 'Curbside']], how, v => { how = v; carRow.style.display = v === 'curbside' ? '' : 'none'; save(); if (v === 'curbside') setTimeout(() => car.focus(), 50); });
    carRow.style.display = how === 'curbside' ? '' : 'none';
    const items = h('textarea.editor', { value: o.items || '', placeholder: 'What they ordered, one item per line\n\nRoyal Red Robin, medium, no onions\nSteak fries\nLemonade', 'aria-label': 'Order' });
    const save = ui.debounce(() => col.update(id, { name: name.value.trim(), phone: phone.value.trim(), pickup: pickup.value.trim(), items: items.value, how, car: car.value.trim(), total: +total.value || null, paid }), 400);
    [name, phone, pickup, items, car, total].forEach(x => x.addEventListener('input', save));
    name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); items.focus(); } });
    const stamp = h('div', { style: { color: 'var(--label-2)', fontSize: '13px', textAlign: 'center', padding: '4px' } }, `Taken at ${time(o.createdAt || Date.now())} · ${leftText(o)}`);
    // One-tap chips for the items you order most often
    const chips = h('div.chips', { style: { padding: '4px 16px 8px' } });
    const drawChips = () => {
      chips.innerHTML = '';
      const have = new Set(items.value.split('\n').map(l => l.trim()));
      Object.entries(freq).sort((a, b) => b[1] - a[1]).map(([k]) => k).filter(k => !have.has(k)).slice(0, 12).forEach(k => chips.append(h('button.chip', { onmousedown: e => e.preventDefault(), onclick: () => {
        const v = items.value.replace(/\s+$/, ''); items.value = (v ? v + '\n' : '') + k + '\n'; ui.haptic('selection'); save(); drawChips();
      } }, k)));
      chips.style.display = chips.children.length ? '' : 'none';
    };
    items.addEventListener('input', ui.debounce(drawChips, 400));
    const due = h('div', { style: { color: 'var(--label-2)', fontSize: '13px', padding: '0 20px 6px' } });
    const drawDue = () => { const at = pickupAt(pickup.value, o.createdAt || Date.now()); due.textContent = at ? `Pickup ${new Date(at).toLocaleString(undefined, { weekday: at - Date.now() > 20 * 3600e3 ? 'short' : undefined, hour: 'numeric', minute: '2-digit' })} · Brain reminds you 5 minutes before` : ''; };
    pickup.addEventListener('input', drawDue);
    drawChips(); drawDue();
    const paidRow = ui.row({ title: 'Paid', right: ui.toggle(paid, v => { paid = v; save(); }) });
    p.content.append(stamp, name, h('div', { style: { marginTop: '8px' } }, howSeg), ui.section(null, [ui.field('Phone', phone), ui.field('Pickup Time', pickup), carRow, ui.field('Total', total), paidRow]), due, chips, items);
    stopEditor = () => {
      save.flush();
      if (!name.value.trim() && !items.value.trim() && !phone.value.trim() && !car.value.trim()) col.remove(id); // discard empty orders
      else if (items.value.trim() !== (o.items || '').trim()) learn(items.value);
      stopEditor = null;
    };
    if (!o.name && !o.items) setTimeout(() => name.focus(), 350);
  }

  return { list, open, stop: () => { stopEditor?.(); onList = null; }, unmount: () => { stopEditor?.(); unsub(); shifts.unmount(); } };
}
