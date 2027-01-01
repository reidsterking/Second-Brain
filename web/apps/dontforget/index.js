// Don't Forget: things to grab on your way out. Your iPhone reminds you as you leave home.
// Data: dontforget { text, days?: [0-6] (0 = Sunday; none = every day) }   meta/dontforget { home: { lat, lon, radius, at } }
// Brain only stores where home is. iOS watches for you leaving; nothing tracks where you go.
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const today = (items, d = new Date()) => items.filter(x => !x.days?.length || x.days.includes(d.getDay()));
const when = x => !x.days?.length ? 'Every day' : x.days.length === 5 && [1, 2, 3, 4, 5].every(d => x.days.includes(d)) ? 'Weekdays'
  : x.days.length === 2 && x.days.includes(0) && x.days.includes(6) ? 'Weekends' : x.days.slice().sort().map(d => DAYS[d]).join(', ');

/** "gym bag on mondays and wednesdays" -> { text: 'Gym bag', days: [1, 3] } */
export function parseItem(t) {
  let text = t.trim(), days = [];
  if (/\b(on )?weekdays\b/i.test(text)) { days = [1, 2, 3, 4, 5]; text = text.replace(/\b(on )?weekdays\b/i, ''); }
  else if (/\b(on )?weekends?\b/i.test(text)) { days = [0, 6]; text = text.replace(/\b(on )?weekends?\b/i, ''); }
  else {
    const re = /\b(sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\b/gi;
    const hits = [...text.matchAll(re)];
    if (hits.length) {
      days = [...new Set(hits.map(m => LONG.findIndex(d => d.startsWith(m[1].toLowerCase().slice(0, 3)))))].filter(d => d >= 0).sort();
      text = text.replace(re, '').replace(/\b(on|and|every|,)\b/gi, ' ').replace(/,/g, ' ');
    }
  }
  text = text.replace(/\s+/g, ' ').replace(/^(on|every)\s+|\s+(on|every)$/i, '').trim();
  return { text: text ? text[0].toUpperCase() + text.slice(1) : '', days };
}

export async function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const col = db.col('dontforget'), meta = db.meta('dontforget');
  let items = [], home = (await meta.get()).home || null;
  const canLeave = await native.has('leave');
  const inp = h('textarea', { rows: 1, placeholder: 'Keys, or “gym bag on Mondays”', enterkeyhint: 'done', 'aria-label': 'Add something to remember' });
  const send = h('button.send', { 'aria-label': 'Add', html: ui.icons.send });
  const p = ui.page(el, { title: 'Don’t Forget', subtitle: 'For when you head out the door.', toolbar: h('div.composer.glass', [inp, send]) });
  const host = h('div'); p.content.append(host);
  const add = () => {
    const r = parseItem(inp.value); if (!r.text) return;
    col.addLocal(r); inp.value = ''; ui.haptic('success');
    if (!home && canLeave) ui.toast('Set your home so Brain can remind you', { icon: 'info', action: 'Set', onAction: setHome });
  };
  send.onclick = add; inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });

  function render() {
    host.innerHTML = '';
    const now = today(items), rest = items.filter(x => !now.includes(x));
    const row = x => {
      const r = ui.row({ title: x.text, sub: when(x), chevron: true, onclick: () => edit(x) });
      ui.swipe(r, [{ label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...keep } = x; col.remove(id); ui.toast('Deleted', { action: 'Undo', onAction: () => col.set(id, keep) }); } }]);
      return r;
    };
    if (!items.length) host.append(ui.empty('Nothing to remember yet', 'Add what you always need when you leave: keys, wallet, lunch, your gym bag on Mondays.', 'bell'));
    else {
      host.append(ui.section('Today · ' + new Date().toLocaleDateString(undefined, { weekday: 'long' }), now.length ? now.map(row) : [ui.row({ title: 'Nothing for today', sub: 'Your other items are for different days.' })]));
      if (rest.length) host.append(ui.section('Other Days', rest.map(row)));
    }
    // Home: where the reminder fires
    const homeRow = !canLeave ? ui.row({ title: 'Reminders need the Brain app', sub: 'Open Brain on your iPhone to get a reminder as you leave.' })
      : home ? ui.row({ left: ui.glyph('#34c759', 'pin'), title: 'Home is set', sub: `You’ll get a reminder as you leave (about ${home.radius || 150} m from home).`, chevron: true, onclick: homeMenu })
      : ui.row({ title: 'Set Home to Where I Am Now', tint: true, onclick: setHome });
    host.append(ui.section('Reminder', [homeRow], canLeave ? 'Brain saves only where home is. Your iPhone notices when you leave; nothing tracks where you go.' : null));
    host.append(h('div', { style: { height: '90px' } }));
  }

  async function setHome() {
    try {
      const st = await native.call('location.request');
      if (st !== 'granted') { ui.toast('Turn on Location for Brain in Settings', { icon: 'info', color: 'var(--orange)' }); return; }
      ui.toast('Finding you…', { icon: 'pin' });
      const loc = await native.call('location.here');
      home = { lat: +loc.lat.toFixed(5), lon: +loc.lon.toFixed(5), radius: home?.radius || 150, at: Date.now() };
      meta.set({ home }); ui.haptic('success'); ui.toast('Home saved');
      render();
    } catch (e) { ui.toast(String(e.message || e).slice(0, 90), { icon: 'info', color: 'var(--orange)' }); }
  }
  async function homeMenu() {
    const c = await ui.actions('Home', [{ label: 'Update to Where I Am Now', value: 'here' }, { label: `Remind Me Sooner (${Math.max(100, (home.radius || 150) - 50)} m)`, value: 'in' }, { label: `Remind Me Farther Out (${Math.min(500, (home.radius || 150) + 100)} m)`, value: 'out' }, { label: 'Turn Off Reminder', destructive: true, value: 'off' }]);
    if (c === 'here') setHome();
    if (c === 'in' || c === 'out') { home = { ...home, radius: c === 'in' ? Math.max(100, (home.radius || 150) - 50) : Math.min(500, (home.radius || 150) + 100) }; meta.set({ home }); render(); }
    if (c === 'off') { home = null; meta.set({ home: null }); render(); }
  }

  function edit(x) {
    const text = ui.input(x.text, { right: true });
    let days = [...(x.days || [])];
    const chips = h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', padding: '12px 16px' } });
    const draw = () => { chips.innerHTML = ''; DAYS.forEach((d, i) => chips.append(h('button.chip' + (days.includes(i) ? '.on' : ''), { 'aria-pressed': String(days.includes(i)), onclick: () => { days = days.includes(i) ? days.filter(y => y !== i) : [...days, i].sort(); ui.haptic('selection'); draw(); } }, d))); };
    draw();
    const s = ui.sheet({ title: 'Edit', done: 'Save', onDone: () => { const t = text.value.trim(); if (!t) return false; col.update(x.id, { text: t, days }); } });
    s.body.append(ui.section(null, [ui.field('Item', text)]), h('div.section', [h('div.head', 'Which Days'), h('div.list', chips), h('div.foot', 'Pick none for every day.')]),
      h('div.section', h('button.btn.destructive', { onclick: () => { s.close(); const { id, ...keep } = x; col.remove(id); ui.toast('Deleted', { action: 'Undo', onAction: () => col.set(id, keep) }); } }, 'Delete')));
  }

  const unsub = col.watch(l => { items = l.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); render(); }, { order: null });
  return { unmount: () => unsub() };
}
