// Boot: lock screen -> home screen (springboard) -> apps. Hash routes: #/<app>/<sub...>
import { auth } from './firebase.js';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail } from '../vendor/firebase.js';
import { db } from './db.js';
import * as ui from './ui.js';
import { h } from './ui.js';
import { registerWorker, checkForUpdate, installUpdate, autoUpdate, installedVersion, workerStatus } from './updater.js';

const root = document.getElementById('root');
const state = { registry: null, current: null, iconRect: null, badges: {}, unsubs: [] };
export const WALLPAPERS = [
  'radial-gradient(120% 80% at 10% 0%, #5b3df5 0%, transparent 55%), radial-gradient(100% 70% at 100% 30%, #ff5e7e 0%, transparent 50%), radial-gradient(120% 90% at 50% 110%, #1fb6ff 0%, transparent 60%), #14112a',
  'radial-gradient(120% 90% at 0% 0%, #0f9b8e 0%, transparent 55%), radial-gradient(120% 90% at 100% 100%, #1d4ed8 0%, transparent 60%), #071a2b',
  'radial-gradient(120% 90% at 20% 0%, #f59e0b 0%, transparent 50%), radial-gradient(120% 90% at 100% 80%, #db2777 0%, transparent 55%), #2a0f1f',
  'linear-gradient(160deg, #2b2b30, #0c0c0f)',
  'radial-gradient(130% 90% at 50% 0%, #6ee7b7 0%, transparent 45%), radial-gradient(120% 90% at 0% 100%, #065f46 0%, transparent 60%), #052e24',
];
export const wallpaper = () => WALLPAPERS[+localStorage.getItem('brain.wallpaper') || 0] || WALLPAPERS[0];

registerWorker();
navigator.storage?.persist?.().catch(() => {});

async function loadRegistry() {
  if (!state.registry) state.registry = await (await fetch('/apps.json')).json();
  return state.registry;
}
const iconSrc = id => `/icons/${id}.svg`;

/* ---------------- Lock screen ---------------- */
function lockScreen() {
  let mode = 'in';
  root.innerHTML = '';
  const clock = h('div.clock'), date = h('div.date');
  const tick = () => { const d = new Date(); clock.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''); date.textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); };
  tick(); const timer = setInterval(tick, 10000);
  const email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'username', autocapitalize: 'off' });
  const pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password' });
  const err = h('div.err');
  const go = h('button.btn', { type: 'submit' }, 'Unlock');
  const toggleMode = h('button.link', { type: 'button' }, 'First time? Create your account');
  const reset = h('button.link', { type: 'button' }, 'Forgot password');
  toggleMode.onclick = () => { mode = mode === 'in' ? 'up' : 'in'; go.textContent = mode === 'in' ? 'Unlock' : 'Create account'; toggleMode.textContent = mode === 'in' ? 'First time? Create your account' : 'Have an account? Sign in'; pass.autocomplete = mode === 'in' ? 'current-password' : 'new-password'; err.textContent = ''; };
  reset.onclick = async () => { if (!email.value) { err.textContent = 'Enter your email first.'; return; } try { await sendPasswordResetEmail(auth, email.value.trim()); err.textContent = 'Reset email sent.'; } catch (e) { err.textContent = msg(e); } };
  const msg = e => ({ 'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'No account with that email.',
    'auth/email-already-in-use': 'That email already has an account. Sign in instead.', 'auth/weak-password': 'Use at least 6 characters.',
    'auth/network-request-failed': 'No connection.', 'auth/admin-restricted-operation': 'New accounts are turned off.', 'auth/operation-not-allowed': 'Sign-in is not enabled in Firebase yet.', 'auth/configuration-not-found': 'Sign-in is not enabled in Firebase yet.' }[e.code] || e.message);
  const form = h('form', { onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; go.disabled = true;
    try { mode === 'in' ? await signInWithEmailAndPassword(auth, email.value.trim(), pass.value) : await createUserWithEmailAndPassword(auth, email.value.trim(), pass.value); clearInterval(timer); }
    catch (ex) { err.textContent = msg(ex); } finally { go.disabled = false; }
  } }, [email, pass, err, go, reset]); // sign-ups are disabled in Firebase; toggleMode kept for a future reset
  root.append(h('div.wallpaper', { style: { background: wallpaper() } }), h('div.lock', [date, clock, form]));
}

/* ---------------- Home screen ---------------- */
function appIcon(app, { inDock } = {}) {
  const badge = h('span.badge', { style: { display: 'none' } });
  const el = h('button.icon', { 'data-app': app.id, 'aria-label': app.name, onclick: () => {
    const r = el.querySelector('.tile').getBoundingClientRect();
    state.iconRect = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    location.hash = '#/' + app.id;
  } }, [h('span.tile', { style: { background: app.color } }, [h('img', { src: iconSrc(app.id), alt: '' }), badge]), h('span.name', app.name)]);
  return el;
}
function setBadge(id, n) {
  state.badges[id] = n;
  document.querySelectorAll(`.icon[data-app="${id}"] .badge`).forEach(b => { b.style.display = n ? '' : 'none'; b.textContent = n; });
}
export { setBadge };

function widget() {
  const el = h('button.widget', { onclick: () => { location.hash = '#/today'; } });
  const render = () => {
    const d = new Date();
    const w = JSON.parse(localStorage.getItem('brain.weather') || 'null');
    const tasks = state.todayTasks || [];
    el.innerHTML = '';
    el.append(
      h('div', [h('div.w-date', d.toLocaleDateString(undefined, { weekday: 'long' })), h('div.w-day', d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
        tasks.length ? h('div.w-line', [h('b', String(tasks.length)), tasks.length === 1 ? 'task today' : 'tasks today']) : h('div.w-line', 'Nothing due today'),
        tasks[0] ? h('div.w-line', { style: { opacity: .8 } }, '• ' + tasks[0].title) : null]),
      h('div.w-right', w ? [h('div.w-temp', Math.round(w.temp) + '°'), h('div', [h('div.w-cond', w.place || ''), h('div.w-cond', w.cond || '')])] : [h('div.w-cond', 'Open Weather to set location')]));
  };
  render();
  state.renderWidget = render;
  return el;
}

async function homeScreen() {
  const reg = await loadRegistry();
  root.innerHTML = '';
  const dockIds = new Set(reg.dock);
  const gridApps = reg.apps.filter(a => !dockIds.has(a.id));
  const perPage = 20;
  const pages = h('div.pages');
  const pageCount = Math.max(1, Math.ceil((gridApps.length + 8) / perPage));
  const dots = h('div.dots');
  for (let p = 0; p < pageCount; p++) {
    const grid = h('div.grid');
    if (p === 0) grid.append(widget());
    const slice = p === 0 ? gridApps.slice(0, perPage - 8) : gridApps.slice(perPage - 8 + (p - 1) * perPage, perPage - 8 + p * perPage);
    slice.forEach(a => grid.append(appIcon(a)));
    pages.append(h('div.page', grid));
    dots.append(h('i' + (p === 0 ? '.on' : '')));
  }
  pages.addEventListener('scroll', () => { const i = Math.round(pages.scrollLeft / pages.clientWidth); [...dots.children].forEach((d, j) => d.classList.toggle('on', i === j)); }, { passive: true });
  const dock = h('div.dock', h('div.grid', reg.dock.map(id => reg.apps.find(a => a.id === id)).filter(Boolean).map(a => appIcon(a, { inDock: true }))));
  const board = h('div.springboard', [pages, pageCount > 1 ? dots : h('div', { style: { height: '14px' } }), dock]);
  root.append(h('div.wallpaper', { style: { background: wallpaper() } }), board);
  state.board = board;
  for (const [id, n] of Object.entries(state.badges)) setBadge(id, n);
  route();
}

/* Live data for badges + widget */
function startWatchers() {
  state.unsubs.forEach(u => u()); state.unsubs = [];
  state.unsubs.push(db.col('tasks').watch(list => {
    const today = ui.dayKey();
    const due = list.filter(t => !t.done && t.due && t.due <= today);
    state.todayTasks = due;
    setBadge('tasks', due.length);
    state.renderWidget?.();
  }, { order: null }));
}

/* ---------------- App windows + router ---------------- */
function parseHash() { const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent); return { id: parts[0] || null, path: parts.slice(1) }; }

async function route() {
  if (!state.board) return;
  const { id, path } = parseHash();
  const cur = state.current;
  if (cur && cur.id === id) { cur.route?.(path); return; }
  if (cur) closeApp();
  if (id) await openApp(id, path);
}
window.addEventListener('hashchange', route);

async function openApp(id, path) {
  const reg = await loadRegistry();
  const app = reg.apps.find(a => a.id === id);
  if (!app) { location.hash = ''; return; }
  const win = h('div.app-window');
  const o = state.iconRect || { x: innerWidth / 2, y: innerHeight / 2 };
  win.style.setProperty('--ox', o.x + 'px'); win.style.setProperty('--oy', o.y + 'px');
  const host = h('div', { style: { display: 'flex', flexDirection: 'column', flex: '1', minHeight: '0', position: 'relative' } });
  win.append(host, homeGesture(win));
  root.append(win);
  state.board.classList.add('behind');
  const entry = { id, win, host };
  state.current = entry;
  const ctx = {
    app, db, ui, path, setBadge,
    go: sub => { location.hash = '#/' + id + (sub ? '/' + [].concat(sub).map(encodeURIComponent).join('/') : ''); },
    home: () => { location.hash = ''; },
    registry: reg,
  };
  try {
    if (app.css) document.head.append(h('link', { rel: 'stylesheet', href: `/apps/${id}/styles.css`, 'data-app-css': id }));
    const mod = await import(`/apps/${id}/index.js`);
    if (state.current !== entry) return;
    const res = (await mod.mount(host, ctx)) || {};
    entry.unmount = res.unmount; entry.route = res.route;
    if (path.length) entry.route?.(path);
  } catch (e) {
    console.error(e);
    host.innerHTML = '';
    ui.page(host, { title: app.name }).content.append(h('div.app-error', [h('p', `${app.name} couldn't open. The rest of your brain is fine.`), h('pre', String(e.stack || e))]));
  }
}
function closeApp() {
  const cur = state.current; if (!cur) return;
  state.current = null;
  try { cur.unmount?.(); } catch (e) { console.error(e); }
  document.querySelector(`link[data-app-css="${cur.id}"]`)?.remove();
  cur.win.style.transform = '';
  cur.win.classList.add('closing');
  state.board.classList.remove('behind');
  setTimeout(() => cur.win.remove(), 300);
  state.renderWidget?.();
}
function homeGesture(win) {
  const zone = h('div.home-zone', h('div.home-bar'));
  let y0 = null, moved = 0;
  zone.addEventListener('pointerdown', e => { y0 = e.clientY; moved = 0; zone.setPointerCapture(e.pointerId); win.style.animation = 'none'; });
  zone.addEventListener('pointermove', e => {
    if (y0 == null) return; moved = Math.max(0, y0 - e.clientY);
    const s = Math.max(.6, 1 - moved / 600); win.style.transform = `translateY(${-moved * .5}px) scale(${s})`; win.style.borderRadius = Math.min(40, moved / 4) + 'px';
  });
  const end = () => { if (y0 == null) return; y0 = null; if (moved > 50 || moved < 4) location.hash = ''; else { win.style.transition = 'transform .25s'; win.style.transform = ''; setTimeout(() => (win.style.transition = ''), 260); } };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  return zone;
}

/* ---------------- Updates ---------------- */
async function updateCheck() {
  if (!navigator.onLine) return;
  try {
    const reg = await loadRegistry();
    // First install never finished (e.g. was offline): finish it quietly now.
    if (navigator.serviceWorker?.controller && !(await workerStatus())) navigator.serviceWorker.controller.postMessage({ type: 'install' });
    const r = await checkForUpdate(reg.apps);
    setBadge('settings', r.available ? 1 : 0);
    if (r.available && autoUpdate.get() && !state.current) { ui.toast(`Installing update ${r.latest.version}…`); await installUpdate(); }
  } catch (e) { /* offline or server unreachable */ }
}
window.addEventListener('brain:update-status', e => setBadge('settings', e.detail.available ? 1 : 0));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') updateCheck(); });

/* ---------------- Start ---------------- */
window.__brainBooted = true;
onAuthStateChanged(auth, user => {
  if (!user) { state.board = null; state.current = null; state.unsubs.forEach(u => u()); lockScreen(); return; }
  homeScreen().then(() => {
    startWatchers();
    if (sessionStorage.getItem('brain.justUpdated')) { sessionStorage.removeItem('brain.justUpdated'); ui.toast(`Updated to ${installedVersion}`); }
    setTimeout(updateCheck, 1500);
  });
});
