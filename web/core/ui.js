// Brain UI kit (iOS 26 style). No framework: h() builds DOM nodes.
//   h('div.row.tap', { onclick }, [h('span.title', 'Hello')])
// page() renders a screen inside an app with push/pop transitions and keeps scroll position on live updates.
import { haptic } from './native.js';

export function h(sel, attrs, children) {
  if (Array.isArray(attrs) || typeof attrs === 'string' || typeof attrs === 'number' || attrs instanceof Node) { children = attrs; attrs = {}; }
  const [tag, ...classes] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list' && k !== 'type') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of [].concat(children ?? [])) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svgNode = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; };

// Line icons drawn for Brain on a 24px grid, 1.9px stroke to match text weight (icons.md).
const I = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const icons = {
  back: '<svg viewBox="0 0 12 21" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="width:11px;height:19px" aria-hidden="true"><path d="M10 2 2 10.5 10 19"/></svg>',
  plus: I('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.3"'),
  star: I('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
  money: I('<rect x="3" y="6" width="18" height="12.5" rx="2.5"/><circle cx="12" cy="12.25" r="2.6"/>'),
  close: I('<path d="M6 6l12 12M18 6 6 18"/>', 'stroke-width="2.2"'),
  check: I('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 'stroke-width="2.4"'),
  chev: '<svg class="chev" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m1.5 1.5 5 5.5-5 5.5"/></svg>',
  search: I('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>', 'stroke-width="2.1"'),
  trash: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  pin: I('<path d="M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7"/>'),
  more: I('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
  camera: I('<path d="M4 8.5A2 2 0 0 1 6 6.5h1.6l1.3-2h6.2l1.3 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.4"/>'),
  phone: I('<path d="M6.6 3.8 9 3.5l1.5 4-1.9 1.3a10.5 10.5 0 0 0 6.6 6.6l1.3-1.9 4 1.5-.3 2.4a2 2 0 0 1-2.1 1.7C10.6 18.6 5.4 13.4 4.9 5.9a2 2 0 0 1 1.7-2.1z"/>'),
  message: I('<path d="M12 4.5c4.7 0 8.5 3 8.5 6.8s-3.8 6.8-8.5 6.8c-.9 0-1.8-.1-2.6-.3L5 19.5l1.2-3.6C4.5 14.7 3.5 13.1 3.5 11.3 3.5 7.5 7.3 4.5 12 4.5z"/>'),
  video: I('<rect x="3.5" y="6.5" width="12" height="11" rx="2.5"/><path d="m15.5 10.5 5-3v9l-5-3"/>'),
  gift: I('<rect x="4" y="8.5" width="16" height="4" rx="1"/><path d="M5.5 12.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-6.5M12 8.5V20M12 8.5C10.5 5 7.5 4.6 7 6.3S9 8.5 12 8.5zM12 8.5c1.5-3.5 4.5-3.9 5-2.2S15 8.5 12 8.5z"/>'),
  timer: I('<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M10 3.5h4M18.5 7l1.2-1.2"/>'),
  repeat: I('<path d="M4.5 11V9.5a3 3 0 0 1 3-3h11M15.5 3.5l3 3-3 3M19.5 13v1.5a3 3 0 0 1-3 3h-11M8.5 20.5l-3-3 3-3"/>'),
  cloud: I('<path d="M7.5 18.5h9.25a4.25 4.25 0 0 0 .6-8.46A6 6 0 0 0 5.9 9.6 4.5 4.5 0 0 0 7.5 18.5z"/>'),
  sparkle: I('<path d="M12 3.5l1.6 4.4a3 3 0 0 0 1.8 1.8l4.4 1.6-4.4 1.6a3 3 0 0 0-1.8 1.8L12 19.1l-1.6-4.4a3 3 0 0 0-1.8-1.8L4.2 11.3l4.4-1.6a3 3 0 0 0 1.8-1.8z"/><path d="M19 3v3M17.5 4.5h3"/>'),
  send: I('<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>', 'stroke-width="2.4"'),
  mic: I('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  bell: I('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'),
  calendar: I('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  clock: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  edit: I('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>'),
  undo: I('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  share: I('<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>'),
  heart: I('<path d="M12 20s-7.5-4.6-7.5-10.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>'),
  moon: I('<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>'),
  flame: I('<path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-4-3-6-3.5-9.5-2.5 1.5-4 4-4 6.5-1-1-1.5-2-1.5-3.5C7 9.5 5.5 12 5.5 14.5A6.5 6.5 0 0 0 12 21z"/>'),
  filter: I('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  person: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>'),
  info: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>'),
  gear: I('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  lock: I('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  face: I('<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9.5v1M15 9.5v1M12 9.5V13h-1M9.5 16a3.5 3.5 0 0 0 5 0"/>'),
};
const svg = s => h('span', { html: s, style: { display: 'contents' } });

/* ---------------- Navigation-aware page ---------------- */
// The app router sets host.dataset.navDir = 'push' | 'pop' before calling route(); page() reads it.
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');
export function transition(host, oldView, newView, dir) {
  if (!oldView || !dir || reduceMotion()) { oldView?.remove(); return; }
  const w = host.clientWidth || innerWidth;
  const opts = { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)' };
  oldView.classList.add('under');
  const dim = h('div.view-dim');
  if (dir === 'push') {
    oldView.append(dim);
    oldView.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-w * .3}px)` }], opts);
    dim.animate([{ opacity: 0 }, { opacity: .18 }], { ...opts, fill: 'forwards' });
    newView.style.boxShadow = '-8px 0 30px rgba(0,0,0,.12)';
    newView.animate([{ transform: `translateX(${w}px)` }, { transform: 'translateX(0)' }], opts).finished.then(() => { oldView.remove(); newView.style.boxShadow = ''; });
  } else {
    host.insertBefore(newView, oldView); newView.append(dim);
    newView.animate([{ transform: `translateX(${-w * .3}px)` }, { transform: 'translateX(0)' }], opts);
    dim.animate([{ opacity: .18 }, { opacity: 0 }], { ...opts, fill: 'forwards' }).finished.then(() => dim.remove());
    oldView.style.boxShadow = '-8px 0 30px rgba(0,0,0,.12)';
    oldView.style.zIndex = 2;
    const from = oldView.style.transform || 'translateX(0)';
    oldView.animate([{ transform: from }, { transform: `translateX(${w}px)` }], from === 'translateX(0)' ? opts : { ...opts, duration: 260 }).finished.then(() => oldView.remove());
  }
}

/** Standard screen. opts: { title, subtitle, back: fn|true, backLabel, actions: [{label|icon, onclick, aria, prominent}],
 *  large=true, toolbar: Node, key } -> { view, nav, body, content, setTitle } */
export function page(host, opts) {
  const dir = host.dataset.navDir; delete host.dataset.navDir;
  const old = host.querySelector(':scope > .view:last-of-type');
  const view = h('div.view');
  const right = h('div.right', (opts.actions || []).map(a => {
    const iconOnly = a.icon && !a.label;
    const b = h('button.nav-btn.glass' + (iconOnly ? '.icon-only' : '') + (a.prominent ? '.prominent' : ''),
      { onclick: e => { haptic('light'); a.onclick(e); }, 'aria-label': a.aria || a.label }, a.icon ? svg(icons[a.icon] || a.icon) : a.label);
    if (a.label && a.icon) b.append(h('span', a.label));
    return b;
  }));
  const left = h('div.left');
  if (opts.back) left.append(h('button.nav-btn.glass' + (opts.backLabel ? '' : '.icon-only'), { 'aria-label': 'Back',
    onclick: typeof opts.back === 'function' ? opts.back : () => history.back() }, [svg(icons.back), opts.backLabel ? h('span', { style: { marginLeft: '3px' } }, opts.backLabel) : null]));
  const nav = h('div.nav' + (opts.large === false ? '.compact' : ''), [h('div.bar', [left, h('div.mid', opts.title || ''), right])]);
  const body = h('div.app-body', [h('div.top-spacer')]);
  if (opts.large !== false && opts.title) body.append(h('h1.large-title', opts.title));
  if (opts.subtitle) body.append(h('div.subtitle', opts.subtitle));
  const content = h('div'); { const ap = content.append.bind(content); content.append = (...xs) => ap(...xs.filter(x => x != null && x !== false)); }
  body.append(content);
  body.addEventListener('scroll', () => nav.classList.toggle('scrolled', body.scrollTop > 8), { passive: true });
  // Tap the title bar to scroll back to the top, like the iPhone status bar
  nav.addEventListener('click', e => { if (!e.target.closest('button,a,input,select') && body.scrollTop > 0) body.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); });
  view.append(h('div.aurora', { 'aria-hidden': 'true' }, [h('i'), h('i'), h('i')]), nav, body);
  if (opts.toolbar) view.append(opts.toolbar);
  host.append(view);
  if (old && !dir) {
    // Live update of the same screen: keep scroll position, swap without animation.
    const st = old.querySelector('.app-body')?.scrollTop || 0;
    old.remove();
    requestAnimationFrame(() => { body.scrollTop = st; nav.classList.toggle('scrolled', st > 8); });
  } else transition(host, old, view, dir);
  return { view, nav, body, content, setTitle(t) { nav.querySelector('.mid').textContent = t; const lt = body.querySelector('.large-title'); if (lt) lt.textContent = t; } };
}

/** Inset grouped section: section('Header', [rows], 'footer', { action: {label, onclick} }) */
export function section(head, rows, foot, o = {}) {
  const hd = head ? h('div.head' + (o.big ? '.big' : ''), [h('span', head), o.action ? h('button.more', { onclick: o.action.onclick }, o.action.label) : null]) : null;
  return h('div.section', [hd, h('div.list', rows), foot ? h('div.foot', foot) : null]);
}
/** A list row. opts: { title, sub, detail, onclick, chevron, left (Node), right (Node), danger, tint, clamp } */
export function row(opts) {
  const cls = (opts.onclick ? 'button' : 'div') + '.row' + (opts.onclick ? '.tap' : '') + (opts.danger ? '.danger' : '') + (opts.tint ? '.tint' : '');
  return h(cls, { onclick: opts.onclick ? e => { haptic('selection'); opts.onclick(e); } : null, style: opts.left ? { '--sep-l': '58px' } : null }, [
    opts.left || null,
    h('div.main', [h('div.title' + (opts.clamp === false ? '' : '.clamp'), opts.title), opts.sub ? h('div.sub', opts.sub) : null]),
    opts.detail != null ? h('span.detail', opts.detail) : null,
    opts.right || null,
    opts.chevron ? svg(icons.chev) : null,
  ]);
}
export function glyph(color, svgOrImg) { return h('span.glyph', { style: { '--gc': color }, html: icons[svgOrImg] || svgOrImg }); }
export function toggle(on, onchange) {
  const el = h('button.switch' + (on ? '.on' : ''), { role: 'switch', 'aria-checked': String(!!on) });
  el.onclick = e => { e.stopPropagation(); const v = !el.classList.contains('on'); el.classList.toggle('on', v); el.setAttribute('aria-checked', String(v)); haptic('light'); onchange(v); };
  return el;
}
export function checkbox(on, onchange, label = 'Done') {
  const el = h('button.check' + (on ? '.on' : ''), { 'aria-label': label, role: 'checkbox', 'aria-checked': String(!!on) });
  el.onclick = e => { e.stopPropagation(); const v = !el.classList.contains('on'); el.classList.toggle('on', v); el.setAttribute('aria-checked', String(v)); haptic(v ? 'success' : 'light'); onchange(v); };
  return el;
}
export function segmented(options, value, onchange) {
  const el = h('div.segmented' + (options.length > 4 ? '.many' : ''), { role: 'tablist' });
  const thumb = h('span.seg-thumb'); el.append(thumb);
  let dragged = false;
  const pick = v => { if (v === value) return; value = v; haptic('selection'); place(); onchange(v); };
  const btns = options.map(([v, label]) => {
    const b = h('button', { role: 'tab', 'aria-selected': String(v === value), onclick: () => { if (dragged) { dragged = false; return; } pick(v); } }, label);
    el.append(b); return [v, b];
  });
  const n = btns.length;
  function place() {
    const i = btns.findIndex(([v]) => v === value);
    btns.forEach(([v, b]) => b.setAttribute('aria-selected', String(v === value)));
    thumb.style.width = `calc((100% - 4px) / ${n})`; thumb.style.transform = `translateX(${i * 100}%)`;
  }
  place();
  // Slide: drag the highlight (or anywhere on the control) and it follows your finger, then snaps.
  let x0 = null, start = 0, seg = 0, hover = -1;
  el.addEventListener('pointerdown', e => {
    x0 = e.clientX; dragged = false; seg = (el.clientWidth - 4) / n;
    start = btns.findIndex(([v]) => v === value) * seg;
    const at = Math.floor((e.clientX - el.getBoundingClientRect().left - 2) / seg);
    if (at !== btns.findIndex(([v]) => v === value)) x0 = e.clientX, start = null; // drag from another tab: thumb jumps there first
  });
  el.addEventListener('pointermove', e => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    if (!dragged && Math.abs(dx) < 6) return;
    if (!dragged) { dragged = true; el.classList.add('dragging'); el.setPointerCapture?.(e.pointerId); if (start == null) start = Math.max(0, Math.min(n - 1, Math.floor((x0 - el.getBoundingClientRect().left - 2) / seg))) * seg; }
    const x = Math.max(0, Math.min((n - 1) * seg, start + dx));
    thumb.style.transform = `translateX(${x}px)`;
    const i = Math.round(x / seg);
    if (i !== hover) { if (hover !== -1) haptic('selection'); hover = i; }
  });
  const end = e => {
    if (x0 == null) return; x0 = null; hover = -1;
    if (!dragged) return;
    el.classList.remove('dragging');
    const m = /translateX\(([-\d.]+)px\)/.exec(thumb.style.transform);
    const i = Math.max(0, Math.min(n - 1, Math.round((m ? +m[1] : 0) / seg)));
    const v = btns[i][0];
    if (v === value) place(); else { value = v; place(); onchange(v); }
    setTimeout(() => { dragged = false; }, 0); // swallow the click that follows the drag
    e?.preventDefault?.();
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  return el;
}
export function chips(options, value, onchange) {
  const el = h('div.chips');
  options.forEach(([v, label]) => el.append(h('button.chip' + (v === value ? '.on' : ''), { onclick: () => { haptic('selection'); el.querySelectorAll('.chip').forEach(c => c.classList.remove('on')); el.querySelector(`[data-v="${v}"]`)?.classList.add('on'); onchange(v); }, 'data-v': v }, label)));
  return el;
}
export function empty(title, text, icon) { return h('div.empty', [icon ? h('div.e-icon', { html: icons[icon] || icon }) : null, h('b', title), text]); }
export function fab(onclick, label = 'Add') { return h('button.fab', { onclick: () => { haptic('medium'); onclick(); }, 'aria-label': label, html: icons.plus }); }
export function aiMark(text = 'Apple Intelligence') { return h('span.ai-mark', [svg(icons.sparkle), text]); }

const layer = () => document.getElementById('root');
const curWindow = () => document.querySelector('.app-window:not(.closing)');

/** Modal sheet. opts: { title, done: 'Save', onDone: async()=>bool|void, cancel: 'Cancel', short, medium, onClose } -> { body, close } */
export function sheet(opts) {
  document.activeElement?.blur?.();
  const overlay = h('div.overlay');
  const s = h('div.sheet' + (opts.short ? '.short' : '') + (opts.medium ? '.medium' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title || 'Sheet' });
  const under = curWindow();
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    under?.classList.remove('sheet-under');
    const dur = reduceMotion() ? 1 : 260;
    s.animate([{ transform: s.style.transform || 'translateY(0)' }, { transform: 'translateY(100%)' }], { duration: dur, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' });
    overlay.animate([{ opacity: getComputedStyle(overlay).opacity }, { opacity: 0 }], { duration: dur, fill: 'forwards' }).finished.then(() => { s.remove(); overlay.remove(); });
    opts.onClose?.();
  };
  const doneBtn = opts.onDone ? h('button.nav-btn.prominent', { onclick: async () => {
    doneBtn.disabled = true; try { if ((await opts.onDone()) !== false) { haptic('success'); close(); } } finally { doneBtn.disabled = false; } } }, opts.done || 'Done') : h('span');
  const body = h('div.s-body');
  const ap = body.append.bind(body); body.append = (...xs) => ap(...xs.filter(x => x != null && x !== false)); // skip null/false parts
  const head = h('div.s-head', [h('div.left', h('button.nav-btn.glass' + (opts.cancel ? '' : '.icon-only'), { onclick: close, 'aria-label': opts.cancel || 'Close' }, opts.cancel ? opts.cancel : svg(icons.close))),
    h('div.mid', opts.title || ''), h('div.right', doneBtn)]);
  s.append(h('div.grabber'), head, body);
  overlay.onclick = close;
  // Return in a sheet with a single text field presses Done
  if (opts.onDone) body.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT' || e.target.type === 'search' || e.defaultPrevented) return;
    if (body.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea').length !== 1) return;
    e.preventDefault(); doneBtn.click();
  });
  // Escape closes (hardware keyboards)
  s.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
  layer().append(overlay, s);
  under?.classList.add('sheet-under');
  if (!reduceMotion()) {
    s.animate([{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' });
    overlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  }
  // Drag down to dismiss (sheets.md: swipe to dismiss)
  let y0 = null, dy = 0, t0 = 0;
  const startDrag = e => { if (e.target.closest('button,input,textarea,select')) return; y0 = e.clientY; t0 = performance.now(); dy = 0; s.setPointerCapture(e.pointerId); };
  s.querySelector('.grabber').addEventListener('pointerdown', startDrag);
  head.addEventListener('pointerdown', startDrag);
  s.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); s.style.transform = `translateY(${dy}px)`; overlay.style.opacity = String(1 - Math.min(1, dy / 500)); });
  const end = () => { if (y0 == null) return; y0 = null; const v = dy / (performance.now() - t0); if (dy > 140 || v > .6) close(); else { s.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 300, easing: 'cubic-bezier(.32,.72,0,1)' }); s.style.transform = ''; overlay.style.opacity = ''; } };
  s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
  return { body, close, sheet: s, head };
}
/** iOS action sheet / confirm. Resolves with the chosen value or null. */
export function actions(message, choices) {
  return new Promise(resolve => {
    const overlay = h('div.overlay');
    const box = h('div.action-sheet', { role: 'dialog' });
    const done = v => { box.animate([{ transform: 'none' }, { transform: 'translateY(110%)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' }); overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished.then(() => { box.remove(); overlay.remove(); }); resolve(v); };
    box.append(h('div.group.glass', [message ? h('div.msg', message) : null,
      ...choices.map(c => h('button' + (c.destructive ? '.destructive' : ''), { onclick: () => { haptic(c.destructive ? 'warning' : 'light'); done(c.value ?? c.label); } }, c.label))]),
      h('div.group', h('button.cancel', { onclick: () => done(null) }, 'Cancel')));
    overlay.onclick = () => done(null);
    layer().append(overlay, box);
    if (!reduceMotion()) box.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)' });
  });
}
export const confirmDelete = async (what = 'this') => (await actions(`Delete ${what}? This can't be undone.`, [{ label: 'Delete', destructive: true, value: true }])) === true;

/** Pull-down style menu anchored to a button: menu(anchor, [{label, icon, onclick, destructive}]) */
export function menu(anchor, items) {
  const r = anchor.getBoundingClientRect();
  const overlay = h('div', { style: { position: 'absolute', inset: '0', zIndex: '119' } });
  const m = h('div.menu.glass', { role: 'menu', style: { top: (r.bottom + 8) + 'px', right: Math.max(8, innerWidth - r.right) + 'px' } });
  const close = () => { m.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.9)' }], { duration: 160, fill: 'forwards' }).finished.then(() => { m.remove(); overlay.remove(); }); };
  items.forEach(it => m.append(h('button' + (it.destructive ? '.destructive' : ''), { role: 'menuitem', onclick: () => { haptic('selection'); close(); it.onclick(); } }, [h('span', it.label), it.icon ? svg(icons[it.icon] || it.icon) : null])));
  overlay.onclick = close;
  layer().append(overlay, m);
  m.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' });
}

/** Toast that grows out of the Dynamic Island. toast('Saved'), toast('Deleted', { action: 'Undo', onAction }) */
let islandTimer;
export function toast(msg, o = {}) {
  if (typeof o === 'number') o = { ms: o };
  document.querySelector('.island')?.remove();
  const t = h('div.island', { role: 'status', 'aria-live': 'polite' }, [o.icon !== false ? h('span.i-icon', { html: icons[o.icon || 'check'], style: o.color ? { background: o.color } : null }) : null, h('span', msg),
    o.action ? h('button', { onclick: () => { clearTimeout(islandTimer); hide(); o.onAction?.(); } }, o.action) : null]);
  layer().append(t);
  const hide = () => t.animate([{ opacity: 1, transform: 'translateX(-50%) scale(1)' }, { opacity: 0, transform: 'translateX(-50%) scale(.6, .5)' }], { duration: 260, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' }).finished.then(() => t.remove());
  if (!reduceMotion()) t.animate([{ transform: 'translateX(-50%) scale(.4, .6)', opacity: .4 }, { transform: 'translateX(-50%) scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.34,1.4,.5,1)' });
  clearTimeout(islandTimer);
  islandTimer = setTimeout(hide, o.ms || (o.action ? 4000 : 2200));
}

/** Swipe-left actions on a row: swipe(rowNode, [{label, color, onclick}]) */
export function swipe(rowNode, acts) {
  const wrap = h('div.swipe');
  const back = h('div.sw-actions', acts.map(a => h('button', { style: { background: a.color || 'var(--red)' }, onclick: () => { haptic('medium'); a.onclick(); reset(); } }, a.label)));
  const front = h('div.sw-front', rowNode);
  wrap.append(back, front);
  const max = acts.length * 80;
  let x0 = null, y0 = 0, dx = 0, open = false, horiz = null;
  const reset = () => { open = false; front.style.transform = ''; settle(); };
  let settleT; const settle = () => { clearTimeout(settleT); settleT = setTimeout(() => { if (!open && x0 == null) wrap.classList.remove('moving'); }, 320); };
  front.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; horiz = null; dx = open ? -max : 0; front.style.transition = 'none'; });
  front.addEventListener('pointermove', e => {
    if (x0 == null) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (horiz == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) horiz = Math.abs(mx) > Math.abs(my);
    if (!horiz) return;
    dx = Math.min(0, Math.max(-max - 40, (open ? -max : 0) + mx)); wrap.classList.add('moving'); front.style.transform = `translateX(${dx}px)`;
  });
  const end = e => { if (x0 == null) return; x0 = null; front.style.transition = ''; if (!horiz) return; e.preventDefault?.();
    open = dx < -max / 2; front.style.transform = open ? `translateX(${-max}px)` : ''; if (open) haptic('selection'); else settle(); };
  front.addEventListener('pointerup', end); front.addEventListener('pointercancel', end);
  front.addEventListener('click', e => { if (open || horiz) { e.stopPropagation(); e.preventDefault(); if (open && !horiz) reset(); horiz = null; } }, true);
  return wrap;
}

/* ---- Field rows for forms ---- */
export function field(label, input) { return h('label.row', [h('span.title', { style: { flex: 'none', minWidth: '104px' } }, label), input]); }
export function input(value, attrs = {}) { const { right, type, ...rest } = attrs; const el = h('input.inline' + (right ? '.right' : ''), { value: value ?? '', ...rest }); if (type === 'number') el.addEventListener('focus', () => setTimeout(() => el.select(), 0)); if (type) el.type = type; return el; }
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
export const timeStr = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// flush() saves only if a change is waiting; cancel() drops it (call before deleting).
export const debounce = (fn, ms = 400) => {
  let t = null;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => { t = null; fn(...a); }, ms); };
  d.flush = () => { if (t) { clearTimeout(t); t = null; fn(); } };
  d.cancel = () => { clearTimeout(t); t = null; };
  return d;
};
export { haptic };
