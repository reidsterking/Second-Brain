// Settings: Software Update (installs new releases), profile, wallpaper, account.
import { auth } from '/core/firebase.js';
import { signOut } from '/vendor/firebase.js';
import { checkForUpdate, installUpdate, autoUpdate, installedVersion, workerStatus, updateHistory, lastUpdate, howText } from '/core/updater.js';
import { WALLPAPERS } from '/core/boot.js';
import * as ai from '/core/ai.js';
import { flush as flushNotify, setSource } from '/core/notify.js';

export async function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const ls = (k, d) => localStorage.getItem(k) ?? d;
  const profile = db.meta('profile');
  let prof = {};
  let lastResult = null;

  function main() {
    const p = ui.page(el, { title: 'Settings' });
    const user = auth.currentUser;
    const upd = JSON.parse(localStorage.getItem('brain.lastCheck') || 'null');
    const updBadge = upd?.available ? h('span.badge', { style: { position: 'static' } }, '1') : null;
    p.content.append(
      ui.section(null, [ui.row({ left: h('span.glyph', { style: { background: '#8e8e93', width: '52px', height: '52px', borderRadius: '26px', fontSize: '22px', color: '#fff', fontWeight: '600' } }, (prof.name || user.email || '?')[0].toUpperCase()),
        title: prof.name || 'Your Name', sub: user.email, chevron: true, onclick: () => ctx.go('profile') })]),
      ui.section(null, [
        ui.row({ left: ui.glyph('#8e8e93', gear), title: 'Software Update', right: updBadge, chevron: true, onclick: () => ctx.go('update') }),
      ]),
      ui.section(null, [
        ui.row({ left: ui.glyph('#ff3b30', 'bell'), title: 'Notifications', chevron: true, onclick: () => ctx.go('notifications') }),
        ui.row({ left: ui.glyph('#00a5a8', 'sparkle'), title: 'Apple Intelligence', chevron: true, onclick: () => ctx.go('intelligence') }),
        ui.row({ left: ui.glyph('#ff3b30', 'heart'), title: 'Health', chevron: true, onclick: () => ctx.go('health') }),
        ui.row({ left: ui.glyph('#34c759', 'lock'), title: 'Face ID & Privacy', chevron: true, onclick: () => ctx.go('privacy') }),
      ]),
      ui.section(null, [
        ui.row({ left: ui.glyph('#32ade6', wall), title: 'Wallpaper', chevron: true, onclick: () => ctx.go('wallpaper') }),
        ui.row({ left: ui.glyph('#007aff', grid), title: 'Home Screen', chevron: true, onclick: () => ctx.go('homescreen') }),
        ui.row({ left: ui.glyph('#007aff', access), title: 'Look & Feel', chevron: true, onclick: () => ctx.go('feel') }),
        ui.row({ left: ui.glyph('#ff9500', person), title: 'Profile & Targets', chevron: true, onclick: () => ctx.go('profile') }),
      ]),
      ui.section(null, [
        ui.row({ left: ui.glyph('#8e8e93', 'share'), title: 'Your Data', chevron: true, onclick: () => ctx.go('data') }),
        ui.row({ left: ui.glyph('#007aff', info), title: 'About', detail: installedVersion, chevron: true, onclick: () => ctx.go('about') }),
      ]),
      ui.section(null, [ui.row({ title: 'Sign Out', danger: true, onclick: async () => {
        if (await ui.actions('Sign out of your brain on this device?', [{ label: 'Sign Out', destructive: true, value: 1 }])) { ctx.home(); await signOut(auth); }
      } })]),
    );
  }

  async function update() {
    const p = ui.page(el, { title: 'Software Update', back: () => ctx.go(), backLabel: 'Settings', large: false });
    const auto = ui.section(null, [ui.row({ title: 'Automatic Updates', right: ui.toggle(autoUpdate.get(), v => autoUpdate.set(v)) })],
      'When on, new versions install by themselves when you open the app. When off, they wait here for you.');
    const status = h('div'), last = h('div');
    p.content.append(h('div', { style: { height: '12px' } }), auto, status, last);
    const when = at => { const d = new Date(at), t = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); return `${ui.relDay(ui.dayKey(d))} at ${t}`; };
    lastUpdate().then(lu => {
      if (!lu) return;
      const hist = updateHistory().filter(x => x.version !== lu.version);
      last.append(ui.section('Last Updated', [
        ui.row({ title: when(lu.at), sub: `${howText(lu.how)} · ${lu.from ? `${lu.from} → ` : ''}${lu.version}`, clamp: false }),
        ...hist.slice(0, 5).map(x => ui.row({ title: `${x.from ? `${x.from} → ` : ''}${x.version}`, sub: `${when(x.at)} · ${howText(x.how)}`, clamp: false }))],
        lu.how === undefined ? 'From now on Brain also notes whether you installed each update or it installed automatically.' : null));
    });
    const render = (r, err) => {
      status.innerHTML = '';
      if (err) { status.append(ui.section(null, [ui.row({ title: 'Unable to Check for Update', sub: err, clamp: false })]), retry()); return; }
      if (!r) { status.append(h('div.empty', 'Checking for update…')); return; }
      if (!r.available) {
        status.append(h('div.empty', [h('b', `Brain ${installedVersion}`), 'Your brain is up to date.']), retry('Check Again'));
        return;
      }
      const bar = h('i', { style: { width: '0%' } });
      const prog = h('div.progress', { style: { display: 'none', margin: '12px 0 0' } }, bar);
      const btn = h('button.btn', { onclick: async () => {
        btn.disabled = true; btn.textContent = 'Downloading…'; prog.style.display = '';
        try { await installUpdate(f => { bar.style.width = Math.round(f * 100) + '%'; }); btn.textContent = 'Installing…'; }
        catch (e) { btn.disabled = false; btn.textContent = 'Try Again'; ui.toast(e.message); }
      } }, 'Download and Install');
      status.append(
        h('div.section', h('div.list', { style: { padding: '16px' } }, [
          h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '12px' } }, [
            h('span.glyph', { style: { width: '56px', height: '56px', borderRadius: '13px', background: 'linear-gradient(150deg,#0a5fd6,#0a84ff 45%,#00c7be)' }, html: '<img src="/icons/brain.svg" style="width:34px;height:34px">' }),
            h('div', [h('div', { style: { fontWeight: '600' } }, `Brain ${r.latest.version}`), h('div', { style: { color: 'var(--label2)', fontSize: '14px' } }, `Installed: ${installedVersion}`)])]),
          h('div', { style: { fontSize: '15px', lineHeight: '1.45', whiteSpace: 'pre-wrap' } }, r.latest.notes || 'Improvements and fixes.'),
          r.newApps.length ? h('div', { style: { marginTop: '12px', fontSize: '15px' } }, [h('b', 'New apps: '), r.newApps.map(a => a.name).join(', ')]) : null,
        ])),
        h('div', { style: { margin: '0 16px' } }, [btn, prog]));
    };
    const retry = (label = 'Try Again') => h('div', { style: { margin: '0 16px' } }, h('button.btn.secondary', { onclick: run }, label));
    async function run() { render(null); try { lastResult = await checkForUpdate(ctx.registry.apps); render(lastResult); } catch (e) { render(null, navigator.onLine ? e.message : 'You are offline.'); } }
    run();
  }

  function wallpaper() {
    const p = ui.page(el, { title: 'Wallpaper', back: () => ctx.go(), backLabel: 'Settings', large: false });
    const raw = localStorage.getItem('brain.wallpaper');
    const cur = raw && isNaN(+raw) ? raw : 'auto';
    const grid = h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '14px', padding: '8px 16px 16px' } },
      WALLPAPERS.map(([id, label]) => h('button', { 'aria-label': label, 'aria-pressed': String(id === cur), style: { display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' },
        onclick: () => { localStorage.setItem('brain.wallpaper', id); window.dispatchEvent(new Event('brain:wallpaper')); ui.haptic('selection'); wallpaper(); } }, [
        h('div', { style: { position: 'relative', width: '100%', aspectRatio: '9/19', borderRadius: '16px', overflow: 'hidden', outline: id === cur ? '3px solid var(--accent)' : 'none', outlineOffset: '2px' } },
          h('div.wallpaper', { 'data-phase': id === 'auto' ? phaseNow() : id, style: { inset: '0' } })),
        h('span', { style: { fontSize: '.8125rem', color: id === cur ? 'var(--label)' : 'var(--label-2)', fontWeight: id === cur ? '600' : '400' } }, label)])));
    p.content.append(grid, h('div.section', h('div.foot', 'Follows Your Day moves from dawn to night colors as the day goes on.')));
  }
  function phaseNow() { const hr = new Date().getHours(); return hr >= 5 && hr < 8 ? 'dawn' : hr >= 8 && hr < 17 ? 'day' : hr >= 17 && hr < 20 ? 'dusk' : 'night'; }

  function profileView() {
    const p = ui.page(el, { title: 'Profile & Targets', back: () => ctx.go(), backLabel: 'Settings', large: false });
    const name = ui.input(prof.name, { placeholder: 'Name', right: true });
    const cal = ui.input(prof.calorieTarget || '', { type: 'number', inputmode: 'numeric', placeholder: '2200', right: true });
    const pro = ui.input(prof.proteinTarget || '', { type: 'number', inputmode: 'numeric', placeholder: '150', right: true });
    const unit = h('select', [h('option', { value: 'F' }, '°F'), h('option', { value: 'C' }, '°C')]); unit.value = prof.unit || 'F';
    const save = () => { prof = { ...prof, name: name.value.trim(), calorieTarget: +cal.value || null, proteinTarget: +pro.value || null, unit: unit.value }; profile.set(prof); };
    [name, cal, pro, unit].forEach(i => i.addEventListener('change', save));
    p.content.append(h('div', { style: { height: '12px' } }),
      ui.section('You', [ui.field('Name', name)]),
      ui.section('Daily targets', [ui.field('Calories', cal), ui.field('Protein (g)', pro)], 'Used by the Food and Today apps.'),
      ui.section('Units', [ui.field('Temperature', unit)]));
  }


  const sub = (title) => ui.page(el, { title, back: () => ctx.go(), backLabel: 'Settings', large: false });
  const gap = () => h('div', { style: { height: '12px' } });

  async function notificationsView() {
    const p = sub('Notifications'); p.content.append(gap());
    let st = null; try { st = await native.notifications.status(); } catch {}
    if (!native.isNative()) p.content.append(ui.section(null, [ui.row({ title: 'Notifications come from the Brain iPhone app', sub: 'Open Brain on your iPhone to turn them on.', clamp: false })]));
    else if (!st?.authorized) p.content.append(ui.section(null, [ui.row({ title: 'Allow Notifications', tint: true, onclick: async () => { await native.notifications.request().catch(() => {}); notificationsView(); } })], 'Brain needs permission to remind you. If you said no before, turn it on in iPhone Settings → Notifications → Brain.'));
    const apps = [['tasks', 'Tasks', 'Reminders you set on tasks'], ['habits', 'Habits', 'Habit reminder times'], ['people', 'People', 'Birthdays, the night before and the morning of'], ['assistant', 'Assistant', 'Nudges from Assistant and Claude'], ['money', 'Money', 'Bills, the day before and the day they’re due'], ['workout', 'Workout', 'When your rest between sets is over'], ['weather', 'Weather', 'A heads-up about an hour before rain'], ['goals', 'Goals', 'A weekly review on Sunday evening']];
    p.content.append(ui.section('Allow From', apps.map(([id, name, what]) => ui.row({ title: name, sub: what, right: ui.toggle(ls('brain.notify.' + id, '1') !== '0', v => { localStorage.setItem('brain.notify.' + id, v ? '1' : '0'); flushNotify?.(); }) }))));
    const mt = ui.input(ls('brain.morningAt', '7:00').replace(/^(\d):/, '0$1:'), { type: 'time', right: true });
    mt.onchange = () => { if (mt.value) { localStorage.setItem('brain.morningAt', mt.value.replace(/^0/, '')); window.dispatchEvent(new Event('brain:morning')); } };
    const mOn = ls('brain.notify.morning', '1') !== '0';
    p.content.append(ui.section(null, [ui.row({ title: 'Morning Summary', sub: 'What’s due, birthdays and bills, before your day starts', right: ui.toggle(mOn, v => { localStorage.setItem('brain.notify.morning', v ? '1' : '0'); flushNotify?.(); notificationsView(); }) }),
      mOn ? ui.field('Time', mt) : null].filter(Boolean)));
    p.content.append(ui.section(null, [ui.row({ title: 'Check-in Ready', sub: 'A ping at 7:10 AM and 6:10 PM after Claude’s check-ins', right: ui.toggle(ls('brain.checkinPing', '1') !== '0', v => { localStorage.setItem('brain.checkinPing', v ? '1' : '0'); window.dispatchEvent(new Event('brain:checkin-ping')); }) })]));
    const q = JSON.parse(ls('brain.quiet', 'null'));
    const hours = [...Array(24)].map((_, i) => [i, new Date(2000, 0, 1, i).toLocaleTimeString([], { hour: 'numeric' })]);
    const sel = (v, on) => { const s = h('select', {}, hours.map(([x, l]) => h('option', { value: x }, l))); s.value = v; s.onchange = () => on(+s.value); return s; };
    const saveQ = v => { localStorage.setItem('brain.quiet', JSON.stringify(v)); flushNotify?.(); };
    const rows = [ui.row({ title: 'Quiet Hours', right: ui.toggle(!!q, v => { saveQ(v ? { from: 22, to: 7 } : null); if (!v) localStorage.removeItem('brain.quiet'); notificationsView(); }) })];
    if (q) rows.push(ui.field('From', sel(q.from, v => saveQ({ ...q, from: v }))), ui.field('To', sel(q.to, v => saveQ({ ...q, to: v }))));
    p.content.append(ui.section(null, rows, 'One-time reminders that land in quiet hours wait until they end. Flagged tasks still come through.'));
    if (st?.authorized) p.content.append(ui.section(null, [ui.row({ title: 'Send a Test Notification', tint: true, onclick: async () => {
      setSource('test', [{ id: 'test.' + Date.now(), title: 'Brain', body: 'Notifications are working.', at: Date.now() + 6000, url: '#/settings/notifications', priority: true }]);
      flushNotify?.(); ui.toast('Arriving in a few seconds', { icon: 'bell' });
    } })]));
  }

  async function intelligenceView() {
    const p = sub('Apple Intelligence'); p.content.append(gap());
    const st = await ai.status();
    p.content.append(ui.section(null, [
      ui.row({ title: 'Use Apple Intelligence', right: ui.toggle(ls('brain.ai', '1') !== '0', v => { localStorage.setItem('brain.ai', v ? '1' : '0'); intelligenceView(); }) }),
      ui.row({ title: 'Status', detail: st === 'available' ? 'Ready' : st === 'off' ? 'Off' : 'Not available', sub: st === 'available' ? null : ai.statusText(st), clamp: false })],
      'Runs on your iPhone, for free. Nothing you type leaves your phone. Brain uses it to understand what you type in Food, Inbox and Assistant, and to suggest clearer wording. It never changes anything without asking you.'));
    p.content.append(ui.section('Works Without It', [ui.row({ title: 'Reminders, notes, “What’s on today?”, calorie lookups, workout plans and sleep scores', clamp: false })]));
  }

  function healthView() {
    const p = sub('Health'); p.content.append(gap());
    const t = h('select', { 'aria-label': 'Sleep goal' }, [420, 450, 480, 510, 540].map(m => h('option', { value: m }, `${Math.floor(m / 60)}h${m % 60 ? ' 30m' : ''}`)));
    t.value = ls('brain.sleepTarget', '480'); t.onchange = () => localStorage.setItem('brain.sleepTarget', t.value);
    p.content.append(ui.section(null, [ui.field('Sleep Goal', t)], 'Used for your sleep score and tonight’s bedtime.'),
      ui.section(null, [ui.row({ title: 'Connect Apple Health', tint: true, onclick: async () => { try { await native.health.request(); localStorage.setItem('brain.healthAsked', '1'); ui.toast('Done'); } catch (e) { ui.toast(String(e.message || e)); } } })],
        'To change what Brain can read, go to iPhone Settings → Health → Data Access & Devices → Brain. Health data stays on your iPhone and is never uploaded.'));
  }

  async function privacyView() {
    const p = sub('Face ID & Privacy'); p.content.append(gap());
    const caps = await native.capabilities();
    const kind = caps.biometry === 'touchID' ? 'Touch ID' : 'Face ID';
    p.content.append(ui.section(null, [ui.row({ title: `Lock Brain with ${kind}`, right: ui.toggle(ls('brain.faceLock', '0') === '1', async v => {
      if (v) { try { if (!(await native.biometric(`Turn on ${kind} for Brain`))) throw 0; } catch { ui.toast(`${kind} didn’t work`); privacyView(); return; } }
      localStorage.setItem('brain.faceLock', v ? '1' : '0');
    }) })], native.isNative() ? `Brain asks for ${kind} when you come back after 5 minutes away.` : 'Available in the Brain iPhone app.'),
      ui.section('Where Your Data Lives', [
        ui.row({ title: 'Tasks, notes, food, money and the rest', sub: 'Your private Firebase account. Your login can read and change it. Claude’s check-in login can read it and add messages, nudges and suggestions, but cannot change or delete anything.', clamp: false }),
        ui.row({ title: 'Calendar and Apple Health', sub: 'Read on your iPhone only. Never uploaded.', clamp: false }),
        ui.row({ title: 'Apple Intelligence', sub: 'Runs on your iPhone. Nothing is sent anywhere.', clamp: false })]));
  }

  function feelView() {
    const p = sub('Look & Feel'); p.content.append(gap());
    p.content.append(ui.section(null, [ui.row({ title: 'Glass Look', right: ui.toggle(ls('brain.look', 'glass') !== 'classic', v => { localStorage.setItem('brain.look', v ? 'glass' : 'classic'); document.documentElement.classList.toggle('classic', !v); }) })],
      'Frosted glass over a slowly drifting blue sky. Turn it off for the classic gray look.'));
    p.content.append(ui.section(null, [
      ui.row({ title: 'Reduce Motion', right: ui.toggle(ls('brain.reduceMotion', '0') === '1', v => { localStorage.setItem('brain.reduceMotion', v ? '1' : '0'); document.documentElement.classList.toggle('reduce-motion', v); }) })],
      'Swaps zooms and slides for simple fades. Brain also follows Reduce Motion in iPhone Settings.'),
      ui.section(null, [ui.row({ title: 'Haptics', right: ui.toggle(ls('brain.haptics', '1') !== '0', v => { localStorage.setItem('brain.haptics', v ? '1' : '0'); if (v) ui.haptic('success'); }) })], 'Small taps when you check things off, switch tabs and swipe.'));
  }

  function homescreenView() {
    const p = sub('Home Screen'); p.content.append(gap());
    const hidden = new Set(JSON.parse(ls('brain.hidden', '[]')));
    const dock = new Set(ctx.registry.dock || []);
    const apps = ctx.registry.apps.filter(a => a.id !== 'settings' && !dock.has(a.id));
    p.content.append(ui.section('Show on Home Screen', apps.map(a => ui.row({ left: h('span.glyph', { style: { '--gc': a.color }, html: `<img src="/icons/${a.id}.svg" alt="" style="width:18px;height:18px">` }), title: a.name,
      right: ui.toggle(!hidden.has(a.id), v => { v ? hidden.delete(a.id) : hidden.add(a.id); localStorage.setItem('brain.hidden', JSON.stringify([...hidden])); window.dispatchEvent(new Event('brain:home-dirty')); }) })),
      'Hidden apps still work. Find them with Search on the Home screen. The dock holds Today, Inbox, Tasks and Calendar.'));
  }

  function dataView() {
    const p = sub('Your Data'); p.content.append(gap());
    const COLS = ['tasks', 'notes', 'habits', 'food', 'workouts', 'journal', 'goals', 'inbox', 'money', 'watchlist', 'people', 'ai_messages', 'ai_suggestions', 'nudges'];
    const status = h('div');
    p.content.append(ui.section(null, [ui.row({ title: 'Export Everything', sub: 'A JSON file of all your Brain data', tint: true, onclick: async () => {
      status.textContent = 'Gathering…';
      const out = { exportedAt: new Date().toISOString(), version: installedVersion };
      for (const c of COLS) { try { out[c] = await db.col(c).list({ order: null }); } catch { out[c] = []; } }
      for (const m of ['profile', 'workout', 'money']) { try { out['meta.' + m] = await db.meta(m).get(); } catch {} }
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const name = `brain-export-${ui.dayKey()}.json`;
      const file = new File([blob], name, { type: 'application/json' });
      status.textContent = `${COLS.reduce((n, c) => n + out[c].length, 0)} items ready.`;
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch {} }
      const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
    } })], null), h('div.section', h('div.foot', status)),
      ui.section(null, [ui.row({ title: 'Saved on this iPhone', sub: 'Preferences like wallpaper, quiet hours and hidden apps are saved per device.', clamp: false })]));
  }

  async function about() {
    const p = ui.page(el, { title: 'About', back: () => ctx.go(), backLabel: 'Settings', large: false });
    const info = await workerStatus();
    const est = await navigator.storage?.estimate?.().catch(() => null);
    const persisted = await navigator.storage?.persisted?.().catch(() => null);
    p.content.append(h('div', { style: { height: '12px' } }), ui.section(null, [
      ui.row({ title: 'Version', detail: installedVersion }),
      ui.row({ title: 'Installed', detail: info?.installedAt ? new Date(info.installedAt).toLocaleString() : '—' }),
      ui.row({ title: 'Installed by', detail: (() => { const top = updateHistory()[0]; return top && top.version === installedVersion ? (top.how === 'you' ? 'You' : top.how === 'auto' ? 'Automatic Updates' : 'Not sure') : '—'; })() }),
      ui.row({ title: 'Previous version', detail: info?.previous || '—' }),
      ui.row({ title: 'Apps', detail: String(ctx.registry.apps.length) }),
      ui.row({ title: 'Storage used', detail: est ? (est.usage / 1048576).toFixed(1) + ' MB' : '—' }),
      ui.row({ title: 'Offline storage', detail: persisted ? 'Protected' : 'Standard' }),
      ui.row({ title: 'Account', detail: auth.currentUser.email }),
    ]));
    const caps = await native.capabilities();
    if (caps.shell) {
      const ms = caps.signingExpiry ? caps.signingExpiry - Date.now() : null, left = ms != null ? Math.ceil(ms / 864e5) : null;
      const leftText = ms == null ? '' : ms <= 0 ? 'Expired' : ms < 864e5 ? `${Math.max(1, Math.round(ms / 36e5))} hour${Math.round(ms / 36e5) === 1 ? '' : 's'} left` : `${left} days left · ${new Date(caps.signingExpiry).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`;
      p.content.append(ui.section('iPhone App', [
        ui.row({ title: 'App Version', detail: caps.shell }),
        left != null ? ui.row({ title: 'App Signature', detail: leftText, tint: left <= 2 }) : null].filter(Boolean),
        left != null ? 'With a free Apple developer account the iPhone app must be re-signed every 7 days. Brain warns you a day ahead, then more often as it gets close (by 6 PM if it runs out at night). Ask Claude to “re-sign Brain” with your iPhone plugged into your Mac.' : null));
    }
    p.content.append( ui.section(null, [ui.row({ title: 'Reload App', tint: true, onclick: () => location.reload() })]));
  }

  const views = { update, wallpaper, profile: profileView, about, notifications: notificationsView, intelligence: intelligenceView, health: healthView, privacy: privacyView, feel: feelView, homescreen: homescreenView, data: dataView };
  function route(path) { (views[path[0]] || main)(); }
  route(ctx.path);
  profile.get().then(p => { prof = p; if (!ctx.path[0] || ctx.path[0] === 'profile') route(ctx.path); });
  return { route: p => { ctx.path = p; route(p); } };
}
const gear = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2"/></svg>';
const wall = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg>';
const person = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg>';
const info = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M12 11v6M12 7.5v.5"/></svg>';
const grid = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg>';
const access = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="4.5" r="1.6"/><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5l-3 6M12 14.5l3 6"/></svg>';
