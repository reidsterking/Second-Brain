// Boot: lock screen -> home screen (springboard) -> apps. Hash routes: #/<app>/<sub...>
import { nextDue, daysUntil, money as fmtMoney } from '/core/bills.js';
import { nextPaydays, safeToSpend } from '/core/payday.js';
import { promptFor } from '/core/prompts.js';
import { weekMet, completeTask, bdayIn } from '/core/progress.js';
import { auth } from './firebase.js';
import { onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail } from '../vendor/firebase.js';
import { db } from './db.js';
import * as ui from './ui.js';
import { h, icons } from './ui.js';
import * as native from './native.js';
import * as notify from './notify.js';
import * as widgets from './widgets.js';
import { purgeWork, pickupAt, WORK_TTL } from '/apps/notes/work.js';
import { usualLeave, clock, EARLY } from '/apps/tasks/leave.js';
import { registerWorker, checkForUpdate, installUpdate, autoUpdate, installedVersion, workerStatus, recordUpdate } from './updater.js';

const root = document.getElementById('root');
// The shell never scrolls; focus changes (keyboard, sheets) can nudge it, so pin it.
root.addEventListener('scroll', () => { if (root.scrollTop || root.scrollLeft) { root.scrollTop = 0; root.scrollLeft = 0; } });
const state = { registry: null, current: null, badges: {}, unsubs: [], data: {} };

/* ---------- Wallpaper: follows the time of day unless one is picked in Settings ---------- */
export const WALLPAPERS = [['auto', 'Follows Your Day'], ['dawn', 'Dawn'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night'], ['forest', 'Forest'], ['graphite', 'Graphite']];
export function phase() {
  const pick = localStorage.getItem('brain.wallpaper');
  if (pick && isNaN(+pick) && pick !== 'auto') return pick;
  const hr = new Date().getHours();
  return hr >= 5 && hr < 8 ? 'dawn' : hr >= 8 && hr < 17 ? 'day' : hr >= 17 && hr < 20 ? 'dusk' : 'night';
}
export const wallpaper = phase;
const wallEl = () => h('div.wallpaper', { 'data-phase': phase() });
setInterval(() => document.querySelectorAll('.wallpaper').forEach(w => (w.dataset.phase = phase())), 5 * 60e3);
window.addEventListener('brain:wallpaper', () => document.querySelectorAll('.wallpaper').forEach(w => (w.dataset.phase = phase())));

registerWorker();
navigator.storage?.persist?.().catch(() => {});
if (localStorage.getItem('brain.reduceMotion') === '1') document.documentElement.classList.add('reduce-motion');

async function loadRegistry() {
  if (!state.registry) state.registry = await (await fetch('/apps.json')).json();
  return state.registry;
}
const iconSrc = id => `/icons/${id}.svg`;

/* ---------------- Lock screen ---------------- */
function lockScreen() {
  root.innerHTML = '';
  const clock = h('div.clock.num'), date = h('div.date');
  const tick = () => { const d = new Date(); clock.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''); date.textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); };
  tick(); const timer = setInterval(tick, 10000);
  const email = h('input.glass.on-dark', { type: 'email', placeholder: 'Email', autocomplete: 'username', autocapitalize: 'off', 'aria-label': 'Email' });
  const pass = h('input.glass.on-dark', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', 'aria-label': 'Password' });
  const err = h('div.err', { role: 'alert' });
  const go = h('button.btn', { type: 'submit' }, 'Unlock');
  const reset = h('button.link', { type: 'button' }, 'Forgot Password');
  reset.onclick = async () => { if (!email.value) { err.textContent = 'Enter your email first.'; return; } try { await sendPasswordResetEmail(auth, email.value.trim()); err.textContent = 'Reset email sent.'; } catch (e) { err.textContent = msg(e); } };
  const msg = e => ({ 'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'No account with that email.',
    'auth/network-request-failed': 'No connection. Try again when you are online.', 'auth/too-many-requests': 'Too many tries. Wait a minute, then try again.' }[e.code] || e.message);
  const form = h('form', { onsubmit: async e => {
    e.preventDefault(); err.textContent = ''; go.disabled = true;
    try { await signInWithEmailAndPassword(auth, email.value.trim(), pass.value); clearInterval(timer); native.haptic('success'); }
    catch (ex) { err.textContent = msg(ex); native.haptic('error'); } finally { go.disabled = false; }
  } }, [email, pass, err, go, reset]);
  root.append(wallEl(), h('div.lock', [date, clock, form]));
  window.__brainBooted = true;
}

/* Optional Face ID lock when Brain comes back after a while (Settings → Face ID). */
let lockedAt = 0, faceShown = false;
async function faceLock() {
  if (faceShown || localStorage.getItem('brain.faceLock') !== '1' || !native.isNative()) return;
  faceShown = true;
  const cover = h('div', { style: { position: 'absolute', inset: '0', zIndex: '500' } });
  const btn = h('button.face.glass.on-dark', { 'aria-label': 'Unlock with Face ID', html: icons.face });
  cover.append(wallEl(), h('div.lock', [h('div.date', 'Brain is locked'), h('div', { style: { marginTop: 'auto' } }, btn)]));
  root.append(cover);
  const tryIt = async () => { try { if (await native.biometric('Unlock Brain')) { cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250 }).finished.then(() => cover.remove()); faceShown = false; } } catch {} };
  btn.onclick = tryIt; tryIt();
}

/* ---------------- Home screen ---------------- */
function appIcon(app) {
  const badge = h('span.badge', { style: { display: 'none' } });
  const tile = h('span.tile', { style: { '--c': app.color } }, [h('img', { src: iconSrc(app.id), alt: '' })]);
  const el = h('button.icon', { 'data-app': app.id, 'aria-label': app.name, onclick: () => { native.haptic('light'); location.hash = '#/' + app.id; } }, [tile, badge, h('span.name', app.name)]);
  return el;
}
export function setBadge(id, n) {
  state.badges[id] = n;
  document.querySelectorAll(`.icon[data-app="${id}"] .badge`).forEach(b => { b.style.display = n ? '' : 'none'; b.textContent = n > 99 ? '99+' : n; b.setAttribute('aria-label', `${n} new`); });
}

// The brief: a short read of your day, written from your own data (no AI needed).
function brief() {
  const el = h('button.widget', { onclick: () => { location.hash = '#/today'; }, 'aria-label': 'Today' });
  const render = () => {
    const d = new Date(), hr = d.getHours();
    const name = (JSON.parse(localStorage.getItem('brain.profile') || '{}').name || '').split(' ')[0];
    const w = JSON.parse(localStorage.getItem('brain.weather') || 'null');
    const tasks = state.data.dueTasks || [], hab = state.data.habits, next = state.data.nextEvent;
    const items = [];
    if (next) items.push(['var(--red)', `${next.title} · ${ui.timeStr(next.start)}`]);
    if (tasks.length) items.push(['#64d2ff', tasks.length === 1 ? `1 task: ${tasks[0].title}` : `${tasks.length} tasks · first: ${tasks[0].title}`]);
    else items.push(['#64d2ff', 'No tasks due today']);
    if (hab && hab.total) items.push(['#ff6482', hab.done === hab.total ? 'All habits done' : `${hab.done} of ${hab.total} habits done`]);
    el.innerHTML = '';
    el.append(h('div.brief', [
      h('div', [h('div.w-eyebrow', d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })),
        h('div.w-head', (hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + (name ? `, ${name}` : '')),
        h('div.w-items', items.slice(0, 3).map(([c, t]) => h('div.w-item', { style: { '--dot': c } }, [h('i'), h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, t)])))]),
      w ? h('div', { style: { textAlign: 'right' } }, [h('div.w-big', Math.round(w.temp) + '°'), h('div.w-line.w-dim', w.cond || '')]) : null,
    ]));
  };
  render(); state.renderBrief = render;
  return el;
}

async function homeScreen() {
  const reg = await loadRegistry();
  root.innerHTML = '';
  const dockIds = new Set(reg.dock);
  const hidden = new Set(JSON.parse(localStorage.getItem('brain.hidden') || '[]'));
  const gridApps = reg.apps.filter(a => !dockIds.has(a.id) && !hidden.has(a.id));
  const first = 16, per = 24;
  const pageCount = 1 + Math.max(0, Math.ceil((gridApps.length - first) / per));
  const pages = h('div.pages'), dots = h('div.dots', { 'aria-hidden': 'true' });
  for (let p = 0; p < pageCount; p++) {
    const grid = h('div.grid');
    if (p === 0) grid.append(brief());
    const slice = p === 0 ? gridApps.slice(0, first) : gridApps.slice(first + (p - 1) * per, first + p * per);
    slice.forEach(a => grid.append(appIcon(a)));
    pages.append(h('div.page', grid));
    dots.append(h('i' + (p === 0 ? '.on' : '')));
  }
  pages.addEventListener('scroll', () => { const i = Math.round(pages.scrollLeft / pages.clientWidth); [...dots.children].forEach((d, j) => d.classList.toggle('on', i === j)); }, { passive: true });
  const search = h('button.ask-bar.glass.on-dark', { onclick: () => openAsk(), 'aria-label': 'Ask or search Brain' }, [h('span.ask-ico', { html: icons.sparkle }), h('span.ask-ph', 'Ask or search'), h('span.ask-ico.dim', { html: icons.search })]);
  const dock = h('div.dock.glass.on-dark', h('div.grid', reg.dock.map(id => reg.apps.find(a => a.id === id)).filter(Boolean).map(appIcon)));
  const board = h('div.springboard', [pages, pageCount > 1 ? dots : null, search, dock]);
  root.append(wallEl(), board);
  state.board = board;
  for (const [id, n] of Object.entries(state.badges)) setBadge(id, n);
  window.__brainBooted = true;
  route();
}

/* Ask Brain: one bar for search and the Assistant. Typing searches every app; Return (or the top row) asks Brain. */
async function openAsk(prefill = '') {
  const s = ui.sheet({ title: 'Ask Brain', medium: false });
  const input = h('input', { placeholder: 'Ask anything, or search your Brain', enterkeyhint: 'go', 'aria-label': 'Ask or search', value: prefill });
  const results = h('div');
  s.body.append(h('div.search.ask', [h('span.ask-ico', { html: icons.sparkle }), input]), results);
  setTimeout(() => input.focus(), 300);
  const reg = await loadRegistry();
  const aColor = reg.apps.find(a => a.id === 'assistant')?.color || '#00a5a8';
  const ask = q => { q = q.trim(); if (!q) return; sessionStorage.setItem('assistant.ask', q); s.close(); location.hash = '#/assistant'; };
  const fill = t => { input.value = t; input.focus(); run(); };
  const sources = [
    ['notes', n => [n.title || (n.body || '').split('\n')[0], n.body], n => `#/notes/${n.id}`],
    ['tasks', t => [t.title, t.notes], () => '#/tasks'],
    ['goals', g => [g.title, g.why], g => `#/goals/${g.id}`],
    ['journal', j => [ui.relDay(j.id), j.body], j => `#/journal/${j.id}`],
    ['habits', x => [x.name], () => '#/habits'],
    ['people', p => [p.name, [p.notes, p.relation].filter(Boolean).join(' ')], p => `#/people/${p.id}`],
    ['watchlist', w => [w.title, [w.kind, w.by, w.who].filter(Boolean).join(' · ')], () => '#/notes/watchlist'],
    ['money', m => [m.note, `${fmtMoney(+m.amount || 0)} · ${ui.relDay(m.day)}`], () => '#/money'],
    ['bills', b => [b.name, `${fmtMoney(+b.amount || 0)} · ${b.every === 'year' ? 'yearly' : 'monthly'}`], () => '#/money', 'money'],
    ['food', f => [f.name, `${f.cal || 0} cal · ${ui.relDay(f.day)}`], () => '#/food'],
    ['inbox', x => [x.text || x.title, x.note], () => '#/inbox'],
  ];
  const cache = {};
  const loaded = Promise.all(sources.map(async ([c]) => { try { cache[c] = await db.col(c).list({ order: null, max: 500 }); } catch { cache[c] = []; } }));
  const idle = () => {
    results.append(h('div.chips', [
      ['What’s on today?', () => ask('What’s on today?')],
      ['How did I sleep?', () => ask('How did I sleep?')],
      ['Remind me to…', () => fill('Remind me to ')],
      ['Add a task…', () => fill('Task: ')],
      ['Add a habit…', () => fill('Add a habit: ')],
      ['Make my tasks clearer', () => ask('Make my tasks clearer')],
    ].map(([t, f]) => h('button.chip', { onclick: f }, t))));
    results.append(ui.section(null, [ui.row({ left: ui.glyph(aColor, 'sparkle'), title: 'Conversation', sub: 'Messages from Brain and your Claude check-ins', chevron: true, onclick: () => { s.close(); location.hash = '#/assistant'; } })]));
  };
  const run = async () => {
    const raw = input.value.trim(), q = raw.toLowerCase(); results.innerHTML = '';
    if (!q) return idle();
    results.append(ui.section(null, [ui.row({ left: ui.glyph(aColor, 'sparkle'), title: `Ask Brain “${raw}”`, sub: 'Get an answer, or make it a task, reminder or note', onclick: () => ask(raw) })]));
    const apps = reg.apps.filter(a => a.name.toLowerCase().includes(q)).slice(0, 4);
    if (apps.length) results.append(ui.section('Apps', apps.map(a => ui.row({ left: ui.glyph(a.color, `<img src="${iconSrc(a.id)}" alt="">`), title: a.name, chevron: true, onclick: () => { s.close(); location.hash = '#/' + a.id; } }))));
    await loaded; if (input.value.trim().toLowerCase() !== q) return;
    const words = q.split(/\s+/).filter(Boolean);
    for (const [c, fields, link, appId] of sources) {
      const app = reg.apps.find(a => a.id === (appId || c)); if (!app) continue;
      const hits = (cache[c] || []).filter(x => { const hay = fields(x).filter(Boolean).join(' ').toLowerCase(); return words.every(w => hay.includes(w)); })
        .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)).slice(0, 6);
      if (!hits.length) continue;
      results.append(ui.section(c === 'bills' ? 'Bills' : app.name, hits.map(x => { const [t, sub] = fields(x); return ui.row({ left: ui.glyph(app.color, `<img src="${iconSrc(app.id)}" alt="">`), title: t || 'Untitled', sub: sub ? String(sub).slice(0, 120) : null, chevron: true, onclick: () => { s.close(); location.hash = link(x); } }); })));
    }
  };
  input.addEventListener('input', ui.debounce(run, 120));
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ask(input.value); } });
  run();
}

/* Live data for badges, the brief, and notifications */
function startWatchers() {
  state.unsubs.forEach(u => u()); state.unsubs = [];
  db.meta('profile').get().then(p => localStorage.setItem('brain.profile', JSON.stringify({ name: p.name || '' }))).then(() => state.renderBrief?.());
  state.unsubs.push(db.col('tasks').watch(list => {
    const today = ui.dayKey();
    const due = list.filter(t => !t.done && t.due && t.due <= today).sort((a, b) => (a.remindAt || 9e15) - (b.remindAt || 9e15));
    state.data.dueTasks = due; state.data.tasksAll = list; widgets.update({ tasks: list }); dontForgetNotifs();
    setBadge('tasks', due.length); morning();
    state.renderBrief?.();
    notify.setSource('tasks', list.filter(t => !t.done && (t.remindAt || t.repeat)).map(t => ({
      id: 'task.' + t.id, title: t.title, body: t.notes || (t.repeat ? 'Repeating reminder' : 'Reminder'), category: 'task', thread: 'tasks', url: '#/tasks',
      ...(t.repeat ? { repeat: t.repeat } : { at: t.remindAt }), priority: !!t.flagged,
    })));
  }, { order: null }));
  state.unsubs.push(db.col('habits').watch(list => {
    const today = ui.dayKey(), hs = list.filter(x => !x.archived);
    state.data.habitsAll = hs; autoHabits(); habitNotifs(); widgets.update({ habits: hs });
  }, { order: null }));
  state.unsubs.push(db.col('inbox').watch(list => setBadge('inbox', list.filter(x => !x.filed).length), { order: null }));
  // Journal: a nightly question (opt-in), skipped on nights you already wrote.
  state.unsubs.push(db.col('journal').watch(list => { state.data.journalDays = new Set(list.map(e => e.day)); journalNudge(); }, { order: null }));
  // Your Week: a recap every Sunday at 5 PM.
  notify.setSource('week', localStorage.getItem('brain.notify.week') === '0' ? [] : [{ id: 'week.recap', title: 'Your week', body: 'Tasks, habits, spending and workouts from the last 7 days.', repeat: { hour: 17, minute: 0, weekday: 1 }, url: '#/today/week', thread: 'today' }]);
  // Goals: a weekly review on Sunday evening while you have active goals.
  state.unsubs.push(db.col('goals').watch(list => {
    const active = list.filter(g => (g.status || 'active') === 'active').length;
    notify.setSource('goals', active ? [{ id: 'goals.review', title: 'Weekly review', body: `Five minutes on your ${active} goal${active > 1 ? 's' : ''}: what moved, and what’s next?`, repeat: { hour: 18, minute: 0, weekday: 1 }, url: '#/goals/review', thread: 'goals' }] : []);
  }, { order: null }));
  state.unsubs.push(db.col('people').watch(list => {
    const now = new Date(), items = [];
    for (const p of list) {
      if (!p.birthday) continue;
      for (const y of [now.getFullYear(), now.getFullYear() + 1]) {
        const day = bdayIn(p.birthday, y, 9), eve = new Date(+bdayIn(p.birthday, y, 18) - 864e5);
        const age = p.birthday.length === 10 ? y - +p.birthday.slice(0, 4) : null;
        if (eve > now && eve - now < 40 * 864e5) items.push({ id: `bday.${p.id}.eve`, title: `${p.name}’s birthday is tomorrow`, body: age ? `Turning ${age}.` : 'A good time to plan something.', at: +eve, url: `#/people/${p.id}`, thread: 'people' });
        if (day > now && day - now < 40 * 864e5) items.push({ id: `bday.${p.id}`, title: `It’s ${p.name}’s birthday`, body: age ? `${p.name} turns ${age} today.` : 'Send them a note.', at: +day, url: `#/people/${p.id}`, thread: 'people' });
      }
    }
    // Keep in touch: one nudge at 6 PM on the day it's been long enough since you last talked.
    for (const p of list) {
      if (!p.every) continue;
      const dueAt = new Date((p.lastContact || p.createdAt || Date.now()) + p.every * 864e5); dueAt.setHours(18, 0, 0, 0);
      const at = dueAt > now ? dueAt : (() => { const t = new Date(now); t.setHours(18, 0, 0, 0); if (t <= now) t.setDate(t.getDate() + 1); return t; })();
      items.push({ id: `touch.${p.id}`, title: `Catch up with ${p.name}?`, body: p.lastContact ? `It’s been ${Math.round((Date.now() - p.lastContact) / 864e5)} days.` : 'You asked Brain to help you keep in touch.', at: +at, url: `#/people/${p.id}`, thread: 'people' });
    }
    notify.setSource('people', items);
    state.data.people = list; morning();
  }, { order: null }));
  // Bills: a reminder at 9 AM the day before, and on the day if it's still unpaid.
  state.unsubs.push(db.col('bills').watch(list => {
    state.data.bills = list; const items = [];
    for (const b of list) {
      const d = nextDue(b); if (!d) continue;
      const eve = new Date(d); eve.setDate(eve.getDate() - 1);
      items.push({ id: `bill.${b.id}.eve`, title: `${b.name} is due tomorrow`, body: `${fmtMoney(b.amount)}. Tap Paid in Money once it’s done.`, at: +eve, url: '#/money', thread: 'money' });
      items.push({ id: `bill.${b.id}`, title: `${b.name} is due today`, body: fmtMoney(b.amount), at: +d, url: '#/money', thread: 'money' });
    }
    notify.setSource('money', items); morning(); paydayNotifs(); widgets.update({ bills: list });
  }, { order: null }));
  // Payday: a 9 AM note on payday with what's safe to spend and what to put toward goals.
  state.unsubs.push(db.meta('money').watch(m => { state.data.pay = m.pay || null; paydayNotifs(); widgets.update({ moneyMeta: m }); }));
  state.unsubs.push(db.col('money_goals').watch(list => { state.data.moneyGoals = list; paydayNotifs(); widgets.update({ goals: list }); }, { order: null }));
  // Widgets (Brain app 2.3+): spending for the Safe to Spend widget, and taps or shares made while Brain was closed.
  widgets.enabled().then(on => { if (on) state.unsubs.push(db.col('money').watch(list => widgets.update({ money: list }), { order: null })); });
  widgets.drain();
  purgeWork(db); // phone orders in Notes → Work delete themselves after 24 hours
  // Forgot to clock out? A nudge if a shift is still running after 10 hours.
  state.unsubs.push(db.col('shifts').watch(list => {
    const cur = list.find(x => !x.end);
    notify.setSource('shift', cur && cur.start + 10 * 36e5 > Date.now() ? [{ id: 'shift.long.' + cur.id, title: 'Still on shift?', body: 'You started 10 hours ago. Tap to end your shift and log your tips.', at: cur.start + 10 * 36e5, url: '#/notes/work', thread: 'work' }] : []);
  }, { order: null }));
  // Pickup heads-up: 5 minutes before an open order's pickup time.
  state.unsubs.push(db.col('work_orders').watch(list => {
    const now = Date.now();
    notify.setSource('work', list.filter(o => !o.done && o.pickup && (o.createdAt || now) > now - WORK_TTL).map(o => ({ o, at: pickupAt(o.pickup, o.createdAt || now) }))
      .filter(x => x.at && x.at - 5 * 60e3 > now).map(({ o, at }) => ({ id: 'work.' + o.id, title: `${o.name || 'Phone order'}: ${o.how === 'curbside' ? 'curbside' : 'pickup'} at ${new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}${o.how === 'curbside' && o.car ? ` (${o.car})` : ''}`,
        body: (o.items || '').split('\n').map(l => l.trim()).filter(Boolean).join(', ').slice(0, 140) || 'Phone order', at: at - 5 * 60e3, url: '#/notes/work/' + o.id, thread: 'work', priority: true })));
  }, { order: null }));
  // Water: today's glasses for the Water widget, and optional "time for a glass?" nudges.
  state.unsubs.push(db.meta('profile').watch(p => { state.data.profile = p; widgets.update({ profile: p }); waterNotifs(); }));
  state.unsubs.push(db.col('water').watch(list => { state.data.water = list; widgets.update({ water: list }); waterNotifs(); }, { order: null }));
  // Don't Forget: a reminder as you leave home.
  state.unsubs.push(db.meta('dontforget').watch(m => { state.data.dfHome = m.home || null; dontForgetNotifs(); }));
  state.unsubs.push(db.col('dontforget').watch(list => { state.data.dfItems = list; dontForgetNotifs(); }, { order: null }));
  state.unsubs.push(db.col('departures').watch(list => { state.data.departures = list; dontForgetNotifs(); }, { order: null }));
  // Claude check-ins: badge for unread messages + pending suggestions, and a "ready" ping after each run time.
  let claudeMsgs = [], pendingSugg = 0;
  const checkinBadge = () => {
    setBadge('assistant', claudeMsgs.filter(m => !m.read).length + pendingSugg);
    const on = claudeMsgs.length && localStorage.getItem('brain.checkinPing') !== '0';
    notify.setSource('checkin', on ? [[7, 10], [18, 10]].map(([hour, minute]) => ({ id: `checkin.${hour}`, title: 'Your check-in is ready', body: 'Claude looked over your day. Open Brain to see it.', repeat: { hour, minute }, url: '#/assistant', thread: 'assistant' })) : []);
  };
  window.addEventListener('brain:checkin-ping', checkinBadge);
  state.unsubs.push(db.col('ai_messages').watch(list => { claudeMsgs = list.filter(m => m.source === 'claude' && m.role === 'assistant'); checkinBadge(); }, { order: null }));
  state.unsubs.push(db.col('ai_suggestions').watch(list => { pendingSugg = list.filter(x => x.status === 'pending').length; checkinBadge(); }, { order: null }));
  state.unsubs.push(db.col('nudges').watch(list => {
    notify.setSource('assistant', list.filter(n => !n.dismissed && n.fireAt > Date.now()).map(n => ({ id: 'nudge.' + n.id, title: n.title, body: n.body || '', at: n.fireAt, url: n.url || '#/assistant', thread: 'assistant' })));
  }, { order: null }));
}

// Water nudges (opt-in from Food): at 10, 12, 2, 4 and 6 today, only if you're behind pace for your goal.
function waterNotifs() {
  if (localStorage.getItem('brain.waterRemind') !== '1') { notify.setSource('water', []); return; }
  const target = +state.data.profile?.waterTarget || 64, now = new Date(), items = [];
  for (const k of [0, 1]) {
    const day = ui.addDays(now, k), key = ui.dayKey(day);
    const oz = k ? 0 : +(state.data.water || []).find(w => w.day === key)?.oz || 0;
    for (const hr of [10, 12, 14, 16, 18]) {
      const at = new Date(day); at.setHours(hr, 0, 0, 0);
      if (at <= now) continue;
      const pace = target * (hr - 8) / 12; // on track to finish by 8 PM
      if (oz >= pace) continue;
      items.push({ id: `water.${key}.${hr}`, title: 'Time for a glass of water?', body: k ? `Aim for about ${Math.round(pace)} oz by ${hr > 12 ? hr - 12 : hr} ${hr >= 12 ? 'PM' : 'AM'}.` : `You’re at ${oz} of ${target} oz today.`, at: +at, url: '#/food', thread: 'food' });
    }
  }
  notify.setSource('water', items);
}
window.addEventListener('brain:water-remind', waterNotifs);
/** What to grab today: items for every day plus today's weekday. */
export function dontForgetToday(items = [], d = new Date()) { return items.filter(x => !x.days?.length || x.days.includes(d.getDay())); }
function dontForgetNotifs() {
  const home = state.data.dfHome;
  if (!home?.lat) { notify.setSource('dontforget', []); return; }
  // One-off "when I leave" reminders first, then what you grab every time (that day).
  const once = (state.data.tasksAll || []).filter(t => t.leave && !t.done).map(t => t.title);
  const namesFor = d => [...once, ...dontForgetToday(state.data.dfItems || [], d).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).map(x => x.text)];
  const join = names => names.length > 4 ? names.slice(0, 4).join(', ') + ` and ${names.length - 4} more` : names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0];
  const items = [], now = new Date(), deps = state.data.departures || [];
  const names = namesFor(now);
  if (names.length) items.push({ id: 'dontforget.leave', title: 'Don’t forget', body: join(names), leave: { lat: home.lat, lon: home.lon, radius: home.radius || 150 }, url: '#/tasks/leave', thread: 'tasks', priority: true });
  // Learned routine: remind 15 minutes before you usually head out (today and tomorrow).
  if (localStorage.getItem('brain.leaveLearn') === '1') for (const k of [0, 1]) {
    const d = ui.addDays(now, k), u = usualLeave(deps, d), list = namesFor(d);
    if (!u || !list.length) continue;
    const at = new Date(d); at.setHours(0, u.minutes - EARLY, 0, 0);
    if (at <= now) continue;
    if (!k && deps.some(x => ui.dayKey(new Date(+x.at)) === ui.dayKey(now) && new Date(+x.at).getHours() >= 4)) continue; // already left today
    items.push({ id: `dontforget.early.${ui.dayKey(d)}`, title: `Leaving around ${clock(u.minutes)}?`, body: 'Don’t forget: ' + join(list), at: +at, url: '#/tasks/leave', thread: 'tasks', priority: true });
  }
  notify.setSource('dontforget', items);
}
window.addEventListener('brain:leave-learn', dontForgetNotifs);

function paydayNotifs() {
  const pay = state.data.pay;
  if (!pay?.every || !(+pay.amount > 0)) { notify.setSource('payday', []); return; }
  const items = nextPaydays(pay, 2).map(d => {
    const at = new Date(d); at.setHours(9, 0, 0, 0);
    const r = safeToSpend({ pay, money: [], bills: state.data.bills || [], goals: state.data.moneyGoals || [], from: at, forecast: true });
    const gs = (r?.goalsDue || []).filter(g => g.amount >= 1).map(g => `${fmtMoney(Math.round(g.amount))} to ${g.name}`);
    const body = r ? `About ${fmtMoney(Math.round(r.safe))} safe to spend until ${r.next.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}${r.billsDue.length ? ' after bills' : ''}.${gs.length ? ' Put ' + gs.join(', ') + '.' : ''}` : 'Open Money to see what’s safe to spend.';
    return { id: `payday.${ui.dayKey(d)}`, title: 'It’s payday', body, at: +at, url: '#/money', thread: 'money' };
  });
  notify.setSource('payday', items);
}
window.addEventListener('brain:payday', () => db.meta('money').get().then(m => { state.data.pay = m.pay || null; paydayNotifs(); }));

/* Morning summary: one notification each morning, written from what's due that day. */
function morning() {
  clearTimeout(state.morningT);
  state.morningT = setTimeout(() => {
    const [hh, mm] = (localStorage.getItem('brain.morningAt') || '7:00').split(':').map(Number);
    const items = [], now = new Date();
    for (const k of [0, 1]) {
      const at = new Date(now); at.setDate(at.getDate() + k); at.setHours(hh, mm || 0, 0, 0);
      if (at <= now) continue;
      const key = ui.dayKey(at), md = key.slice(5), bits = [];
      const ts = (state.data.tasksAll || []).filter(t => !t.done && t.due && (t.due === key || (k === 0 && t.due < key)));
      if (ts.length) bits.push(`${ts.length} task${ts.length === 1 ? '' : 's'}: ${ts.slice(0, 2).map(t => t.title).join(', ')}${ts.length > 2 ? '…' : ''}`);
      for (const p of state.data.people || []) if (p.birthday && p.birthday.slice(-5) === md) bits.push(`${p.name}’s birthday`);
      for (const b of state.data.bills || []) { const d = nextDue(b, at); if (d && ui.dayKey(d) === key) bits.push(`${b.name} due (${fmtMoney(b.amount)})`); }
      const hab = (state.data.habitsAll || []).length;
      if (hab) bits.push(`${hab} habit${hab === 1 ? '' : 's'}`);
      items.push({ id: `morning.${key}`, title: 'Good morning', body: (bits.length ? bits.join(' · ') + '.' : 'Nothing due today.') + ' Tap for your sleep score and weather.', at: +at, url: '#/today', thread: 'today' });
    }
    notify.setSource('morning', items);
  }, 300);
}
window.addEventListener('brain:morning', morning);
function journalNudge() {
  if (localStorage.getItem('brain.notify.journal') !== '1') { notify.setSource('journal', []); return; }
  const [hh, mm] = (localStorage.getItem('journal.remindAt') || '21:00').split(':').map(Number), now = new Date(), items = [];
  for (let k = 0; k < 5; k++) {
    const at = new Date(now); at.setDate(at.getDate() + k); at.setHours(hh, mm || 0, 0, 0);
    const key = ui.dayKey(at);
    if (at <= now || state.data.journalDays?.has(key)) continue;
    items.push({ id: `journal.${key}`, title: 'Journal', body: promptFor(key), at: +at, url: `#/journal/${key}`, thread: 'journal' });
  }
  notify.setSource('journal', items);
}
window.addEventListener('brain:journal', journalNudge);

/* Rain heads-up: checks the forecast at most every 2 hours and schedules a notice about an hour before rain. */
async function rainWatch() {
  if (Date.now() - (state.rainAt || 0) < 2 * 3600e3 || !navigator.onLine) return;
  state.rainAt = Date.now();
  try {
    const loc = await db.meta('weather').get(); if (!loc?.lat) return;
    const prof = await db.meta('profile').get().catch(() => ({}));
    const { fetchWeather, nextRain } = await import('/apps/weather/index.js');
    const r = nextRain(await fetchWeather(loc, prof.unit));
    if (!r) { notify.setSource('weather', []); return; }
    const when = r.at.toLocaleTimeString([], { hour: 'numeric' }), at = Math.max(Date.now() + 60e3, +r.at - 3600e3);
    notify.setSource('weather', [{ id: `rain.${ui.dayKey(r.at)}`, title: `${r.snow ? 'Snow' : 'Rain'} around ${when}`, body: `${r.chance}% chance${loc.place ? ' in ' + loc.place : ''}. ${r.snow ? 'Dress warm.' : 'Grab an umbrella.'}`, at, url: '#/weather', thread: 'weather' }]);
  } catch {}
}

/* Habit counts and reminders. Reminders are scheduled day by day (today and the next two days) so a habit
   you've already done, a rest day, or a weekly habit that already hit its goal stays quiet. */
function habitNotifs() {
  const hs = state.data.habitsAll || [], today = ui.dayKey(), now = new Date();
  state.data.habits = { total: hs.length, done: hs.filter(x => x.log?.[today] || weekMet(x, now)).length };
  state.renderBrief?.();
  const items = [];
  for (const x of hs) for (const [i, r] of [].concat(x.remind || []).entries()) for (let k = 0; k < 3; k++) {
    const day = ui.addDays(now, k), key = ui.dayKey(day);
    if (r.weekday && day.getDay() + 1 !== r.weekday) continue;
    if (x.log?.[key] || x.rest?.[key] || weekMet(x, day)) continue;
    const at = new Date(day); at.setHours(r.hour, r.minute || 0, 0, 0);
    if (at > now) items.push({ id: `habit.${x.id}.${i}.${key}`, title: x.name, body: x.cue || 'Time for your habit', category: 'habit', thread: 'habits', url: '#/habits', at: +at });
  }
  notify.setSource('habits', items);
}

/* A new day: refresh anything that thinks in "today" (the open app, counts, and day-by-day reminders). */
let lastDay = ui.dayKey();
function checkNewDay() {
  const d = ui.dayKey(); if (d === lastDay) return;
  lastDay = d;
  purgeWork(db); habitNotifs(); morning(); journalNudge(); paydayNotifs(); waterNotifs(); dontForgetNotifs(); widgets.update(); state.renderBrief?.();
  window.dispatchEvent(new Event('brain:newday'));
  if (state.current && !document.querySelector('.sheet')) remount();
}
setInterval(checkNewDay, 60e3);

/* Habits that check themselves off from Apple Health (steps, exercise minutes, active calories). */
async function autoHabits() {
  const hs = (state.data.habitsAll || []).filter(x => x.auto?.metric && x.auto.goal && !x.log?.[ui.dayKey()]);
  if (!hs.length || !localStorage.getItem('brain.healthAsked') || Date.now() - (state.autoAt || 0) < 5 * 60e3) return;
  state.autoAt = Date.now();
  try {
    if (!(await native.has('health'))) return;
    const [d] = (await native.health.daily(1)).slice(-1);
    for (const x of hs) {
      const v = +d?.[x.auto.metric] || 0;
      if (v >= x.auto.goal) { db.col('habits').update(x.id, { ['log.' + ui.dayKey()]: true }); ui.toast(`${x.name}: done for today`, { icon: 'check' }); }
    }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { state.autoAt = 0; autoHabits(); morning(); if (auth.currentUser) widgets.drain(); } });

/* Next calendar event for the brief (read on the phone, never stored) */
async function refreshEvents() {
  try {
    if (!native.isNative() || !(await native.calendar.status())) return;
    const now = new Date(), end = new Date(now); end.setHours(23, 59, 59);
    const evs = await native.calendar.events(now, end, JSON.parse(localStorage.getItem('brain.calendars') || 'null'));
    state.data.nextEvent = evs.find(e => !e.allDay && e.end > Date.now()) || null;
    state.renderBrief?.();
  } catch {}
}

/* Notification taps and actions */
// The shell sends { type: 'open' | 'done' | 'snooze', id: 'task.<id>' | 'habit.<id>.<n>' | ..., url, until? }.
native.onEvent(async e => {
  const type = e.type === 'notification.open' ? 'open' : e.type === 'notification.action' ? e.action : e.type;
  const [kind, id] = (e.id || '').replace(/^snooze\./, '').split('.');
  if (type === 'open' && e.url) location.hash = e.url.replace(/^.*#/, '#');
  if (type === 'done' && kind === 'task') {
    const t = (state.data.tasksAll || []).find(x => x.id === id);
    completeTask(db.col('tasks'), t || { id });
  }
  if (type === 'done' && kind === 'habit') db.col('habits').update(id, { ['log.' + ui.dayKey()]: true });
  if (type === 'intent') { state.pendingIntent = e; runIntent(); }
  if (type === 'snooze' && kind === 'task' && e.until) {
    const t = (state.data.tasksAll || []).find(x => x.id === id);
    if (t && !t.repeat) db.col('tasks').update(id, { remindAt: Math.round(e.until), due: ui.dayKey(new Date(e.until)) });
  }
});

// Siri, Shortcuts and the Action button (Brain app 2.2+). Waits until you're signed in.
function runIntent() {
  const e = state.pendingIntent; if (!e || !auth.currentUser || !state.board) return;
  state.pendingIntent = null;
  const text = (e.text || '').trim();
  if (e.action === 'ask') { if (text) { sessionStorage.setItem('assistant.ask', text); location.hash = '#/assistant'; } else { location.hash = '#/'; openAsk(); } }
  if (e.action === 'task' && text) {
    const d = widgets.taskFromText(text);
    db.col('tasks').addLocal(d); location.hash = '#/tasks'; ui.toast(`Added “${d.title}”`, { icon: 'check' });
  }
  if (e.action === 'open' && /^[a-z]+$/.test(e.app || '')) location.hash = '#/' + e.app;
  if (e.action === 'foodCamera') { sessionStorage.setItem('food.camera', '1'); location.hash = '#/food'; window.dispatchEvent(new Event('brain:food-camera')); }
}

/* ---------------- App windows + router ---------------- */
function parseHash() { const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent); return { id: parts[0] || null, path: parts.slice(1) }; }
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');
const EASE = 'cubic-bezier(.32,.72,0,1)';

async function route() {
  if (!state.board) return;
  const { id, path } = parseHash();
  // Apps that were folded into others keep their old links working.
  const moved = { watchlist: '#/notes/watchlist', dontforget: '#/tasks/leave' };
  if (moved[id]) { location.replace(moved[id] + (path.length ? '/' + path.join('/') : '')); return; }
  const cur = state.current;
  if (cur && cur.id === id) {
    const dir = cur.swiping ? 'swipe' : path.length > cur.path.length ? 'push' : path.length < cur.path.length ? 'pop' : (path.join('/') !== cur.path.join('/') ? 'push' : null);
    cur.swiping = false;
    if (dir) cur.host.dataset.navDir = dir === 'swipe' ? 'pop' : dir;
    cur.path = path; cur.route?.(path);
    setTimeout(() => delete cur.host.dataset.navDir, 500);
    return;
  }
  if (cur) closeApp();
  if (id) await openApp(id, path);
}
window.addEventListener('hashchange', route);

function iconRect(id) { const t = document.querySelector(`.icon[data-app="${id}"] .tile`); return t ? t.getBoundingClientRect() : null; }
function zoomFrames(id, open) {
  const r = iconRect(id), W = innerWidth, H = innerHeight;
  const from = r ? `translate(${r.left + r.width / 2 - W / 2}px, ${r.top + r.height / 2 - H / 2}px) scale(${r.width / W}, ${r.height / H})` : 'scale(.85)';
  const a = [{ transform: from, borderRadius: '120px', opacity: r ? 1 : 0 }, { transform: 'none', borderRadius: '0px', opacity: 1 }];
  return open ? a : a.reverse();
}

async function openApp(id, path) {
  const reg = await loadRegistry();
  const app = reg.apps.find(a => a.id === id);
  if (!app) { location.hash = ''; return; }
  const win = h('div.app-window', { style: { '--tint': app.color } });
  const host = h('div.stack');
  win.append(host, edgeSwipe(win), homeGesture(win));
  root.append(win);
  if (!reduceMotion()) {
    win.animate(zoomFrames(id, true), { duration: 480, easing: 'cubic-bezier(.2,.9,.25,1)' });
    host.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 60, fill: 'backwards' });
  }
  state.board.classList.add('behind');
  const entry = { id, win, host, path };
  state.current = entry;
  const ctx = {
    app, db, ui, native, path, setBadge, registry: reg,
    go: sub => { location.hash = '#/' + id + (sub ? '/' + [].concat(sub).map(encodeURIComponent).join('/') : ''); },
    home: () => { location.hash = ''; },
  };
  try {
    if (app.css) document.head.append(h('link', { rel: 'stylesheet', href: `/apps/${id}/styles.css`, 'data-app-css': id }));
    const mod = await import(`/apps/${id}/index.js`);
    if (state.current !== entry) return;
    const res = (await mod.mount(host, ctx)) || {};
    entry.unmount = res.unmount; entry.route = res.route; entry.mod = mod; entry.ctx = ctx;
    if (path.length) entry.route?.(path);
  } catch (e) {
    console.error(e);
    host.innerHTML = '';
    ui.page(host, { title: app.name }).content.append(h('div.app-error', [h('p', `${app.name} couldn't open. The rest of your brain is fine.`), h('pre', String(e.stack || e))]));
  }
}
async function remount() {
  const cur = state.current; if (!cur?.mod) return;
  try { cur.unmount?.(); } catch {}
  cur.host.innerHTML = '';
  const res = (await cur.mod.mount(cur.host, { ...cur.ctx, path: cur.path })) || {};
  cur.unmount = res.unmount; cur.route = res.route;
  if (cur.path.length) cur.route?.(cur.path);
}
function closeApp() {
  const cur = state.current; if (!cur) return;
  state.current = null;
  try { cur.unmount?.(); } catch (e) { console.error(e); }
  document.querySelector(`link[data-app-css="${cur.id}"]`)?.remove();
  cur.win.classList.add('closing'); cur.win.style.pointerEvents = 'none';
  state.board.classList.remove('behind');
  const start = cur.win.style.transform;
  cur.win.style.transform = '';
  const frames = zoomFrames(cur.id, false);
  if (start) frames[0].transform = start;
  const done = () => { cur.win.remove(); if (state.homeDirty) { state.homeDirty = false; homeScreen(); } };
  if (reduceMotion()) { done(); return; }
  cur.win.animate(frames, { duration: 420, easing: EASE, fill: 'forwards' }).finished.then(done);
  state.renderBrief?.();
}
// Swipe up from the bottom edge to go home; the window follows your finger.
function homeGesture(win) {
  const zone = h('div.home-zone', h('div.home-bar'));
  let y0 = null, moved = 0, t0 = 0;
  zone.addEventListener('pointerdown', e => { y0 = e.clientY; t0 = performance.now(); moved = 0; zone.setPointerCapture(e.pointerId); });
  zone.addEventListener('pointermove', e => {
    if (y0 == null) return; moved = Math.max(0, y0 - e.clientY);
    const s = Math.max(.55, 1 - moved / 700); win.style.transform = `translateY(${-moved * .45}px) scale(${s})`; win.style.borderRadius = Math.min(44, moved / 3) + 'px';
  });
  const end = () => { if (y0 == null) return; y0 = null; const v = moved / (performance.now() - t0);
    if (moved > 60 || v > .5 || moved < 4) { native.haptic('light'); location.hash = ''; }
    else { win.animate([{ transform: win.style.transform }, { transform: 'none' }], { duration: 300, easing: EASE }); win.style.transform = ''; win.style.borderRadius = ''; } };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  return zone;
}
// Swipe right from the left edge to go back one screen (or home from an app's first screen).
function edgeSwipe(win) {
  const zone = h('div.edge-zone');
  let x0 = null, dx = 0, t0 = 0, view = null;
  zone.addEventListener('pointerdown', e => { x0 = e.clientX; t0 = performance.now(); dx = 0; zone.setPointerCapture(e.pointerId); view = win.querySelector('.stack > .view:last-of-type'); });
  zone.addEventListener('pointermove', e => { if (x0 == null || !view) return; dx = Math.max(0, e.clientX - x0); view.style.transform = `translateX(${dx}px)`; view.style.boxShadow = '-8px 0 30px rgba(0,0,0,.12)'; });
  const end = () => {
    if (x0 == null || !view) return; x0 = null;
    const v = dx / (performance.now() - t0), go = dx > innerWidth * .33 || (v > .45 && dx > 30);
    const cur = state.current;
    if (go && cur && cur.path.length) { native.haptic('light'); cur.swiping = true; history.back(); }
    else if (go) { native.haptic('light'); win.style.transform = `translateX(${dx}px)`; view.style.transform = ''; location.hash = ''; }
    else { view.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 280, easing: EASE }); view.style.transform = ''; view.style.boxShadow = ''; }
  };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  return zone;
}

/* ---------------- Updates ---------------- */
async function whatsNew() {
  const info = await workerStatus();
  ui.sheet({ title: `What’s New in ${installedVersion}`, medium: true }).body.append(h('div.section', h('div.card', { style: { whiteSpace: 'pre-wrap', lineHeight: '1.45', fontSize: '.9375rem' } }, info?.notes || 'Improvements and fixes.')));
}
// Offline: a quiet heads-up that changes still save and will sync.
window.addEventListener('offline', () => auth.currentUser && ui.toast('You’re offline. Changes save and sync later.', { icon: 'info', color: 'var(--orange)', ms: 3500 }));
window.addEventListener('online', () => auth.currentUser && ui.toast('Back online', { ms: 1600 }));
async function updateCheck() {
  if (!navigator.onLine) return;
  try {
    const reg = await loadRegistry();
    if (navigator.serviceWorker?.controller && !(await workerStatus())) navigator.serviceWorker.controller.postMessage({ type: 'install' });
    const r = await checkForUpdate(reg.apps);
    setBadge('settings', r.available ? 1 : 0);
    if (r.available && autoUpdate.get() && !state.current) { ui.toast(`Installing update ${r.latest.version}`, { icon: 'clock' }); await installUpdate(undefined, 'auto'); }
  } catch (e) { /* offline or server unreachable */ }
}
window.addEventListener('brain:home-dirty', () => { state.homeDirty = true; });
window.addEventListener('brain:update-status', e => setBadge('settings', e.detail.available ? 1 : 0));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { lockedAt = Date.now(); return; }
  checkNewDay(); state.renderBrief?.(); updateCheck(); native.drainEvents(); notify.flush(); refreshEvents(); rainWatch();
  if (lockedAt && Date.now() - lockedAt > 5 * 60e3 && auth.currentUser) faceLock();
});

/* ---------------- Start ---------------- */
onAuthStateChanged(auth, user => {
  if (!user) { state.board = null; state.current = null; state.unsubs.forEach(u => u()); lockScreen(); return; }
  homeScreen().then(() => {
    startWatchers();
    native.drainEvents();
    refreshEvents(); setInterval(refreshEvents, 10 * 60e3);
    faceLock();
    const just = sessionStorage.getItem('brain.justUpdated');
    if (just) { sessionStorage.removeItem('brain.justUpdated'); recordUpdate(just); ui.toast(just === 'auto' ? `Updated to ${installedVersion} automatically` : `Updated to ${installedVersion}`, { action: 'What’s New', onAction: whatsNew, ms: 6000 }); }
    setTimeout(updateCheck, 1500); setTimeout(rainWatch, 4000); journalNudge(); runIntent();
  });
});
