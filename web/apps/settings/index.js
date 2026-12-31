// Settings: Software Update (installs new releases), profile, wallpaper, account.
import { auth } from '/core/firebase.js';
import { signOut } from '/vendor/firebase.js';
import { checkForUpdate, installUpdate, autoUpdate, installedVersion, workerStatus } from '/core/updater.js';
import { WALLPAPERS } from '/core/boot.js';

export async function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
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
        ui.row({ left: ui.glyph('#32ade6', wall), title: 'Wallpaper', chevron: true, onclick: () => ctx.go('wallpaper') }),
        ui.row({ left: ui.glyph('#34c759', person), title: 'Profile & Targets', chevron: true, onclick: () => ctx.go('profile') }),
      ]),
      ui.section(null, [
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
    const status = h('div');
    p.content.append(h('div', { style: { height: '12px' } }), auto, status);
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
            h('span.glyph', { style: { width: '56px', height: '56px', borderRadius: '13px', background: '#5b3df5' }, html: '<img src="/icons/brain.svg" style="width:34px;height:34px">' }),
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

  async function about() {
    const p = ui.page(el, { title: 'About', back: () => ctx.go(), backLabel: 'Settings', large: false });
    const info = await workerStatus();
    const est = await navigator.storage?.estimate?.().catch(() => null);
    const persisted = await navigator.storage?.persisted?.().catch(() => null);
    p.content.append(h('div', { style: { height: '12px' } }), ui.section(null, [
      ui.row({ title: 'Version', detail: installedVersion }),
      ui.row({ title: 'Installed', detail: info?.installedAt ? new Date(info.installedAt).toLocaleString() : '—' }),
      ui.row({ title: 'Previous version', detail: info?.previous || '—' }),
      ui.row({ title: 'Apps', detail: String(ctx.registry.apps.length) }),
      ui.row({ title: 'Storage used', detail: est ? (est.usage / 1048576).toFixed(1) + ' MB' : '—' }),
      ui.row({ title: 'Offline storage', detail: persisted ? 'Protected' : 'Standard' }),
      ui.row({ title: 'Account', detail: auth.currentUser.email }),
    ]), ui.section(null, [ui.row({ title: 'Reload App', tint: true, onclick: () => location.reload() })]));
  }

  const views = { update, wallpaper, profile: profileView, about };
  function route(path) { (views[path[0]] || main)(); }
  route(ctx.path);
  profile.get().then(p => { prof = p; if (!ctx.path[0] || ctx.path[0] === 'profile') route(ctx.path); });
  return { route: p => { ctx.path = p; route(p); } };
}
const gear = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2"/></svg>';
const wall = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg>';
const person = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/></svg>';
const info = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M12 11v6M12 7.5v.5"/></svg>';
