// Work (a tab in Notes): quick phone orders. Each order has the customer's name, an optional phone number and
// total, and what they ordered. Orders delete themselves 24 hours after you take them.
// Data: work_orders { name, phone?, items, total?, done?, createdAt, expiresAt }
// (Older orders may also carry pickup/how/car/paid from 2.17.0; they're ignored now.)
import { createShifts } from './shifts.js';
import { analyze, suggest, ASKS, MENU, norm } from './menu.js';
import * as ai from '/core/ai.js';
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
        const need = o.done ? 0 : analyze(o.items).reduce((n, e) => n + e.missing.length, 0);
        const sub = [time(o.createdAt || Date.now()), need ? `${need} to ask` : null, +o.total ? '$' + (+o.total).toFixed(2) : null, firstLine(o.items) || 'No items yet'].filter(Boolean).join(' · ');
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

  function newOrder() { const now = Date.now(); const id = col.addLocal({ name: '', phone: '', items: '', done: false, createdAt: now, expiresAt: now + WORK_TTL }); ctx.go(['work', id]); }

  async function open(id) {
    stopEditor?.(); onList = null;
    const o = all.find(x => x.id === id) || await col.get(id);
    if (!o || !live(o)) { back(); return; }
    const p = ui.page(el, { title: '', back, backLabel: 'Work', large: false, actions: [
      ...(o.phone ? [{ icon: 'phone', aria: 'Call ' + (o.name || 'customer'), onclick: () => { location.href = 'tel:' + o.phone.replace(/[^\d+]/g, ''); } }] : []),
      { icon: 'trash', aria: 'Delete order', onclick: async () => { if (await ui.confirmDelete('this order')) { save.cancel(); stopEditor = null; col.remove(id); back(); } } }] });
    const name = h('input.title-input', { value: o.name || '', placeholder: 'Name', autocapitalize: 'words', autocomplete: 'off', 'aria-label': 'Customer name', enterkeyhint: 'next' });
    const phone = ui.input(o.phone || '', { type: 'tel', inputmode: 'tel', placeholder: 'Optional', right: true, autocomplete: 'off' });
    const total = ui.input(o.total || '', { type: 'number', inputmode: 'decimal', placeholder: '0.00', right: true });
    const items = h('textarea.editor', { value: o.items || '', placeholder: 'What they ordered, one item per line\n\nRoyal Red Robin, medium, no onions\nSteak fries\nLemonade', 'aria-label': 'Order' });
    const save = ui.debounce(() => col.update(id, { name: name.value.trim(), phone: phone.value.trim(), items: items.value, total: +total.value || null }), 400);
    [name, phone, items, total].forEach(x => x.addEventListener('input', save));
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
    drawChips();
    const helper = orderHelper(items, () => { save(); drawChips(); });
    p.content.append(stamp, name, ui.section(null, [ui.field('Phone', phone), ui.field('Total', total)]), chips, helper.el, items);
    stopEditor = () => {
      helper.stop();
      save.flush();
      if (!name.value.trim() && !items.value.trim() && !phone.value.trim()) col.remove(id); // discard empty orders
      else if (items.value.trim() !== (o.items || '').trim()) learn(items.value);
      stopEditor = null;
    };
    if (!o.name && !o.items) setTimeout(() => name.focus(), 350);
  }

  // Watches the order as you type: finishes menu item names, and asks what each item still needs
  // (pink or no pink, which side, dressing, wing flavor, pizza size...). Tap an answer to add it to that line.
  // Lines it can't place get a guess from Apple Intelligence on the phone, when it's on.
  function orderHelper(ta, changed) {
    const box = h('div.wk-help', { 'aria-live': 'polite' });
    let aiOn = false, aiGuess = null, aiFor = '', aiTimer = 0, alive = true;
    ai.status().then(s => { aiOn = s === 'available'; }).catch(() => {});
    const lines = () => ta.value.split('\n');
    const caretLine = () => ta.value.slice(0, ta.selectionStart).split('\n').length - 1;
    const setLine = (i, v, caretEnd) => {
      const L = lines(); L[i] = v; ta.value = L.join('\n');
      if (caretEnd) { const pos = L.slice(0, i + 1).join('\n').length; ta.setSelectionRange(pos, pos); }
      ui.haptic('selection'); changed(); draw();
    };
    const chip = (label, onclick, tone) => h('button.chip' + (tone ? '.' + tone : ''), { onmousedown: e => e.preventDefault(), onclick }, label);
    function draw() {
      if (!alive) return;
      box.innerHTML = '';
      const entries = analyze(ta.value), ci = caretLine(), cur = (lines()[ci] || '').trim();
      const here = entries.find(e => e.i === ci);
      // 1. Finish the item name you're typing
      const typing = cur.split(',')[0];
      if (cur && !here && document.activeElement === ta) {
        const sugg = suggest(typing);
        if (sugg.length) box.append(h('div.wk-q', [h('span', 'Did you mean'), h('div.wk-opts', sugg.map(it =>
          chip(it.name, () => setLine(ci, it.name + (cur.includes(',') ? cur.slice(cur.indexOf(',')) : ''), true))))]));
        else if (aiGuess && aiFor === norm(cur)) box.append(h('div.wk-q', [h('span', 'Apple Intelligence thinks'), h('div.wk-opts', [chip(aiGuess, () => setLine(ci, aiGuess + ', ' + cur, true))])]));
        else if (aiOn && norm(cur).length >= 4) { clearTimeout(aiTimer); aiTimer = setTimeout(() => guess(cur), 700); }
      }
      // 2. What each item still needs (the one you're on first)
      const open = entries.filter(e => e.missing.length).sort((a, b) => (b.i === ci) - (a.i === ci) || a.i - b.i);
      open.slice(0, 3).forEach(e => {
        const k = e.missing[0], A = ASKS[k];
        box.append(h('div.wk-q', [h('span', [h('b', e.item.name), ' · ' + A.q + (e.missing.length > 1 ? `  (+${e.missing.length - 1} more)` : '')]),
          h('div.wk-opts', A.opts.map(([label]) => chip(label, () => setLine(e.i, lines()[e.i].replace(/\s+$/, '') + ', ' + label))))]));
      });
      if (open.length > 3) box.append(h('div.wk-more', `${open.length - 3} more items still need answers`));
      if (!open.length && entries.length) box.append(h('div.wk-ok', `${entries.length} item${entries.length > 1 ? 's' : ''} · nothing left to ask`));
      box.style.display = box.children.length ? '' : 'none';
    }
    async function guess(text) {
      if (!alive || norm(text) === aiFor) return;
      aiFor = norm(text); aiGuess = null;
      try {
        const names = MENU.map(m => m.name).join('; ');
        const r = await ai.json(`Menu: ${names}\nOrder line: "${text}"`, { instructions: 'A restaurant worker typed one line of a phone order. Pick the single menu item it most likely means, using the exact menu name. If none fits, use "".', example: { item: 'Royal Red Robin' } });
        const hit = MENU.find(m => m.name.toLowerCase() === String(r?.item || '').toLowerCase());
        if (hit && aiFor === norm(text)) { aiGuess = hit.name; draw(); }
      } catch {}
    }
    const onMove = () => requestAnimationFrame(draw);
    ta.addEventListener('input', draw);
    ['keyup', 'click', 'focus', 'blur'].forEach(ev => ta.addEventListener(ev, onMove));
    draw();
    return { el: box, stop: () => { alive = false; clearTimeout(aiTimer); } };
  }

  return { list, open, stop: () => { stopEditor?.(); onList = null; }, unmount: () => { stopEditor?.(); unsub(); shifts.unmount(); } };
}
