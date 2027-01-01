// Work (a tab in Notes): quick phone orders. Each order has the customer's name, an optional phone number and
// pickup time, and what they ordered. Orders delete themselves 24 hours after you take them.
// Data: work_orders { name, phone?, pickup?, items, done?, createdAt, expiresAt }
export const WORK_TTL = 24 * 3600e3;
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
  let all = [], onList = null, stopEditor = null;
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
      const sorted = all.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      const open = sorted.filter(o => !o.done), done = sorted.filter(o => o.done);
      const row = o => {
        const sub = [time(o.createdAt || Date.now()), o.pickup ? 'pickup ' + o.pickup : null, firstLine(o.items) || 'No items yet'].filter(Boolean).join(' · ');
        const r = ui.row({ left: ui.glyph(o.done ? '#8e8e93' : '#ff3b30', o.done ? 'check' : 'phone'), title: o.name || 'No name', sub, chevron: true, onclick: () => ctx.go(['work', o.id]) });
        if (o.done) r.querySelector('.title').style.color = 'var(--label-2)';
        return ui.swipe(r, [
          { label: o.done ? 'Reopen' : 'Done', color: o.done ? 'var(--blue)' : 'var(--green)', onclick: () => { col.update(o.id, { done: !o.done }); ui.haptic('success'); } },
          { label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...keep } = o; col.remove(id); ui.toast('Order deleted', { action: 'Undo', onAction: () => col.set(id, keep) }); } }]);
      };
      if (!sorted.length) host.append(ui.empty('No orders', 'Tap + when you take an order over the phone. Orders delete themselves after 24 hours.', 'phone'));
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
    const items = h('textarea.editor', { value: o.items || '', placeholder: 'What they ordered, one item per line\n\nRoyal Red Robin, medium, no onions\nSteak fries\nLemonade', 'aria-label': 'Order' });
    const save = ui.debounce(() => col.update(id, { name: name.value.trim(), phone: phone.value.trim(), pickup: pickup.value.trim(), items: items.value }), 400);
    [name, phone, pickup, items].forEach(x => x.addEventListener('input', save));
    name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); items.focus(); } });
    const stamp = h('div', { style: { color: 'var(--label-2)', fontSize: '13px', textAlign: 'center', padding: '4px' } }, `Taken at ${time(o.createdAt || Date.now())} · ${leftText(o)}`);
    p.content.append(stamp, name, ui.section(null, [ui.field('Phone', phone), ui.field('Pickup', pickup)]), items);
    stopEditor = () => {
      save.flush();
      if (!name.value.trim() && !items.value.trim() && !phone.value.trim()) col.remove(id); // discard empty orders
      stopEditor = null;
    };
    if (!o.name && !o.items) setTimeout(() => name.focus(), 350);
  }

  return { list, open, stop: () => { stopEditor?.(); onList = null; }, unmount: () => { stopEditor?.(); unsub(); } };
}
