// Shared UI kit so every app looks like iOS. No framework: h() builds DOM nodes.
//   h('div.row.tap', { onclick }, [h('span.title', 'Hello')])
export function h(sel, attrs, children) {
  if (Array.isArray(attrs) || typeof attrs === 'string' || attrs instanceof Node) { children = attrs; attrs = {}; }
  const [tag, ...classes] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of [].concat(children ?? [])) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const icons = {
  back: '<svg viewBox="0 0 12 21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:21px"><path d="M10 2 2 10.5 10 19"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m1.5 1.5 5 5-5 5"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/></svg>',
};
const svg = s => h('span', { html: s, style: { display: 'contents' } });

/** Standard page: nav bar with large title that collapses on scroll.
 *  opts: { title, back: fn|true, backLabel, actions: [{label|icon, onclick, bold}], large=true } */
export function page(host, opts) {
  host.innerHTML = '';
  const right = h('div.right', (opts.actions || []).map(a =>
    h('button.nav-btn' + (a.bold ? '.bold' : ''), { onclick: a.onclick, 'aria-label': a.aria || a.label }, a.icon ? svg(icons[a.icon] || a.icon) : a.label)));
  const left = h('div.left');
  if (opts.back) left.append(h('button.nav-btn', { onclick: typeof opts.back === 'function' ? opts.back : () => history.back() },
    [svg(icons.back), h('span', { style: { marginLeft: '4px' } }, opts.backLabel || 'Back')]));
  const nav = h('div.nav' + (opts.large === false ? '.compact' : ''), [h('div.bar', [left, h('div.mid', opts.title), right])]);
  const body = h('div.app-body');
  if (opts.large !== false) body.append(h('h1.large-title', opts.title));
  if (opts.subtitle) body.append(h('div.subtitle', opts.subtitle));
  const content = h('div');
  body.append(content);
  body.addEventListener('scroll', () => nav.classList.toggle('scrolled', body.scrollTop > 30), { passive: true });
  host.append(nav, body);
  return { nav, body, content, setTitle(t) { nav.querySelector('.mid').textContent = t; const lt = body.querySelector('.large-title'); if (lt) lt.textContent = t; } };
}

/** Inset grouped section: section('Header', [rows], 'footer') */
export function section(head, rows, foot) {
  return h('div.section', [head ? h('div.head', head) : null, h('div.list', rows), foot ? h('div.foot', foot) : null]);
}
/** A list row. opts: { title, sub, detail, onclick, chevron, left (Node), right (Node), danger, tint } */
export function row(opts) {
  const cls = 'div.row' + (opts.onclick ? '.tap' : '') + (opts.danger ? '.danger' : '') + (opts.tint ? '.tint' : '');
  const el = h(cls, { onclick: opts.onclick, style: opts.left ? { '--sep-l': '57px' } : null }, [
    opts.left || null,
    h('div.main', [h('div.title' + (opts.clamp === false ? '' : '.clamp'), opts.title), opts.sub ? h('div.sub', opts.sub) : null]),
    opts.detail != null ? h('span.detail', opts.detail) : null,
    opts.right || null,
    opts.chevron ? svg(icons.chev) : null,
  ]);
  return el;
}
export function glyph(color, svgOrImg) {
  return h('span.glyph', { style: { background: color }, html: svgOrImg });
}
export function toggle(on, onchange) {
  const el = h('button.switch' + (on ? '.on' : ''), { role: 'switch', 'aria-checked': String(!!on) });
  el.onclick = e => { e.stopPropagation(); const v = !el.classList.contains('on'); el.classList.toggle('on', v); el.setAttribute('aria-checked', String(v)); onchange(v); };
  return el;
}
export function checkbox(on, onchange) {
  const el = h('button.check' + (on ? '.on' : ''), { 'aria-label': 'Done' });
  el.onclick = e => { e.stopPropagation(); const v = !el.classList.contains('on'); el.classList.toggle('on', v); navigator.vibrate?.(8); onchange(v); };
  return el;
}
export function segmented(options, value, onchange) {
  const el = h('div.segmented');
  for (const [v, label] of options) {
    const b = h('button' + (v === value ? '.on' : ''), { onclick: () => { el.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); onchange(v); } }, label);
    el.append(b);
  }
  return el;
}
export function empty(title, text) { return h('div.empty', [h('b', title), text]); }
export function fab(onclick, label = 'Add') { return h('button.fab', { onclick, 'aria-label': label, html: icons.plus }); }

const layer = () => document.getElementById('root');
/** Modal sheet. opts: { title, done: 'Save', onDone: async()=>bool|void, cancel: 'Cancel', short } -> { body, close } */
export function sheet(opts) {
  const overlay = h('div.overlay');
  const s = h('div.sheet' + (opts.short ? '.short' : ''));
  const close = () => { s.classList.add('closing'); overlay.classList.add('closing'); setTimeout(() => { s.remove(); overlay.remove(); }, 250); opts.onClose?.(); };
  const doneBtn = opts.onDone ? h('button.nav-btn.bold', { onclick: async () => { doneBtn.disabled = true; try { if ((await opts.onDone()) !== false) close(); } finally { doneBtn.disabled = false; } } }, opts.done || 'Done') : h('span');
  const body = h('div.s-body');
  s.append(h('div.s-head', [h('div.left', h('button.nav-btn', { onclick: close }, opts.cancel || 'Cancel')), h('div.mid', opts.title || ''), h('div.right', doneBtn)]), body);
  overlay.onclick = close;
  layer().append(overlay, s);
  return { body, close, sheet: s };
}
/** iOS action sheet / confirm. Resolves with the chosen value or null. */
export function actions(message, choices) {
  return new Promise(resolve => {
    const overlay = h('div.overlay');
    const box = h('div.action-sheet');
    const done = v => { box.remove(); overlay.remove(); resolve(v); };
    box.append(h('div.group', [message ? h('div.msg', message) : null,
      ...choices.map(c => h('button' + (c.destructive ? '.destructive' : ''), { onclick: () => done(c.value ?? c.label) }, c.label))]),
      h('div.group', h('button.cancel', { onclick: () => done(null) }, 'Cancel')));
    overlay.onclick = () => done(null);
    layer().append(overlay, box);
  });
}
export const confirmDelete = async (what = 'this') => (await actions(`Delete ${what}? This can't be undone.`, [{ label: 'Delete', destructive: true, value: true }])) === true;

let toastTimer;
export function toast(msg, ms = 2200) {
  document.querySelector('.toast')?.remove();
  const t = h('div.toast', msg);
  layer().append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), ms);
}

/* ---- Field rows for forms ---- */
export function field(label, input) { return h('label.row', [h('span.title', { style: { flex: 'none', minWidth: '96px' } }, label), input]); }
export function input(value, attrs = {}) { return h('input.inline' + (attrs.right ? '.right' : ''), { value: value ?? '', ...attrs, right: null }); }
export function textarea(value, attrs = {}) { return h('textarea.inline', { value: value ?? '', rows: 4, ...attrs }); }

/* ---- Dates ---- */
export const dayKey = (d = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export function relDay(key) {
  const today = dayKey(); if (key === today) return 'Today';
  if (key === dayKey(addDays(new Date(), -1))) return 'Yesterday';
  if (key === dayKey(addDays(new Date(), 1))) return 'Tomorrow';
  const d = parseDay(key);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
export function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'Just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 86400 * 6) return new Date(ts).toLocaleDateString(undefined, { weekday: 'long' });
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
// flush() saves only if a change is waiting; cancel() drops it (call before deleting).
export const debounce = (fn, ms = 400) => {
  let t = null;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => { t = null; fn(...a); }, ms); };
  d.flush = () => { if (t) { clearTimeout(t); t = null; fn(); } };
  d.cancel = () => { clearTimeout(t); t = null; };
  return d;
};
