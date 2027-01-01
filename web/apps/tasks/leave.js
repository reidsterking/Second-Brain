// "When I leave" in Reminders: things to grab every time (or on certain days) and one-off reminders for
// the next time you head out. Your iPhone notifies you as you leave home (set once; nothing tracks you).
// Data: dontforget { text, days?: [0-6] (0 = Sunday; none = every day) }  (the old Don't Forget app's list)
//       tasks { leave: true }  one-off: shows in the reminder until you check it off
//       meta/dontforget { home: { lat, lon, radius, at } }
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export const forToday = (items, d = new Date()) => items.filter(x => !x.days?.length || x.days.includes(d.getDay()));
const when = x => !x.days?.length ? 'Every time you leave' : x.days.length === 5 && [1, 2, 3, 4, 5].every(d => x.days.includes(d)) ? 'Weekdays'
  : x.days.length === 2 && x.days.includes(0) && x.days.includes(6) ? 'Weekends' : x.days.slice().sort().map(d => DAYS[d]).join(', ');

const LEAVE_RE = /\b(when|as|once) i (leave|head out|go out|get out)( the house| home)?\b|\bon my way out\b|\bwhen leaving( home)?\b|\bbefore i leave\b/i;
/** Does the text ask for a leave-home reminder? Returns the text without that phrase. */
export function leavePhrase(t) { return LEAVE_RE.test(t) ? t.replace(LEAVE_RE, ' ').replace(/\s+/g, ' ').trim() : null; }

/** "gym bag on mondays and wednesdays" -> { text: 'Gym bag', days: [1, 3], repeats: true } */
export function parseItem(t) {
  let text = t.trim(), days = [], repeats = false;
  if (/\b(every ?day|every time|always|daily)\b/i.test(text)) { repeats = true; text = text.replace(/\b(every ?day|every time|always|daily)\b/i, ''); }
  if (/\b(on )?weekdays\b/i.test(text)) { days = [1, 2, 3, 4, 5]; text = text.replace(/\b(on )?weekdays\b/i, ''); }
  else if (/\b(on )?weekends?\b/i.test(text)) { days = [0, 6]; text = text.replace(/\b(on )?weekends?\b/i, ''); }
  else {
    const re = /\b(sundays?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\b/gi;
    const hits = [...text.matchAll(re)];
    if (hits.length) {
      days = [...new Set(hits.map(m => LONG.findIndex(d => d.startsWith(m[1].toLowerCase().slice(0, 3)))))].filter(d => d >= 0).sort();
      text = text.replace(re, '').replace(/\b(on|and|every)\b/gi, ' ').replace(/,/g, ' ');
    }
  }
  text = text.replace(/\s+/g, ' ').replace(/^(on|every)\s+|\s+(on|every)$/i, '').trim();
  return { text: text ? text[0].toUpperCase() + text.slice(1) : '', days, repeats: repeats || days.length > 0 };
}

export function createLeave({ ui, db, native, tasksCol, rowFor }) {
  const { h } = ui;
  const col = db.col('dontforget'), meta = db.meta('dontforget');
  let items = [], home = null, canLeave = false, onChange = () => {};
  meta.get().then(m => { home = m.home || null; onChange(); });
  native.has('leave').then(v => { canLeave = v; onChange(); });

  /** Add from the bar. `repeat` true keeps it for every time you leave; false is a one-off reminder. */
  function add(text, { repeat }) {
    const r = parseItem(text); if (!r.text) return null;
    if (repeat || r.repeats) { col.addLocal({ text: r.text, days: r.days }); }
    else tasksCol.addLocal({ title: r.text, done: false, flagged: false, due: null, leave: true });
    ui.haptic('success');
    if (!home && canLeave) ui.toast('Set your home so Brain can remind you', { icon: 'info', action: 'Set', onAction: setHome });
    else ui.toast(repeat || r.repeats ? `${r.text} · ${when(r).toLowerCase()}` : `${r.text} · next time you leave`, { icon: 'bell', color: 'var(--blue)' });
    return r;
  }

  function render(host, tasks) {
    const now = forToday(items), rest = items.filter(x => !now.includes(x));
    const once = tasks.filter(t => t.leave && !t.done);
    const itemRow = x => {
      const r = ui.row({ left: ui.glyph('#ff9500', 'repeat'), title: x.text, sub: when(x), chevron: true, onclick: () => edit(x) });
      return ui.swipe(r, [{ label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...keep } = x; col.remove(id); ui.toast('Deleted', { action: 'Undo', onAction: () => col.set(id, keep) }); } }]);
    };
    if (!items.length && !once.length) host.append(ui.empty('Nothing for when you leave', 'Type what you always grab, like “keys” or “gym bag on Mondays”. For just next time, add “once”: “library book once”.', 'bell'));
    if (once.length) host.append(ui.section('Next Time You Leave', once.map(rowFor), 'Check these off once they’re done.'));
    if (now.length) host.append(ui.section('Every Time · ' + new Date().toLocaleDateString(undefined, { weekday: 'long' }), now.map(itemRow)));
    if (rest.length) host.append(ui.section('Other Days', rest.map(itemRow)));
    const homeRow = !canLeave ? ui.row({ title: 'Needs the Brain app on your iPhone', sub: 'Reminders as you leave home only work in the iPhone app.' })
      : home ? ui.row({ left: ui.glyph('#34c759', 'pin'), title: 'Home is set', sub: `Brain reminds you as you leave (about ${home.radius || 150} m out).`, chevron: true, onclick: homeMenu })
      : ui.row({ title: 'Set Home to Where I Am Now', tint: true, onclick: setHome });
    host.append(ui.section('Home', [homeRow], canLeave ? 'Brain saves only where home is. Your iPhone notices when you leave; nothing tracks where you go.' : null));
  }

  async function setHome() {
    try {
      const st = await native.call('location.request');
      if (st !== 'granted') { ui.toast('Turn on Location for Brain in Settings', { icon: 'info', color: 'var(--orange)' }); return; }
      ui.toast('Finding you…', { icon: 'pin' });
      const loc = await native.call('location.here');
      home = { lat: +(+loc.lat).toFixed(5), lon: +(+loc.lon).toFixed(5), radius: home?.radius || 150, at: Date.now() };
      meta.set({ home }); ui.haptic('success'); ui.toast('Home saved'); onChange();
    } catch (e) { ui.toast(String(e.message || e).slice(0, 90), { icon: 'info', color: 'var(--orange)' }); }
  }
  async function homeMenu() {
    const r = home.radius || 150;
    const c = await ui.actions('Home', [{ label: 'Update to Where I Am Now', value: 'here' }, { label: `Remind Me Sooner (${Math.max(100, r - 50)} m)`, value: 'in' }, { label: `Remind Me Farther Out (${Math.min(500, r + 100)} m)`, value: 'out' }, { label: 'Turn Off Leaving Reminders', destructive: true, value: 'off' }]);
    if (c === 'here') setHome();
    if (c === 'in' || c === 'out') { home = { ...home, radius: c === 'in' ? Math.max(100, r - 50) : Math.min(500, r + 100) }; meta.set({ home }); onChange(); }
    if (c === 'off') { home = null; meta.set({ home: null }); onChange(); }
  }
  function edit(x) {
    const text = ui.input(x.text, { right: true });
    let days = [...(x.days || [])];
    const chips = h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', padding: '12px 16px' } });
    const draw = () => { chips.innerHTML = ''; DAYS.forEach((d, i) => chips.append(h('button.chip' + (days.includes(i) ? '.on' : ''), { 'aria-pressed': String(days.includes(i)), onclick: () => { days = days.includes(i) ? days.filter(y => y !== i) : [...days, i].sort(); ui.haptic('selection'); draw(); } }, d))); };
    draw();
    const s = ui.sheet({ title: 'When I Leave', done: 'Save', onDone: () => { const t = text.value.trim(); if (!t) return false; col.update(x.id, { text: t, days }); } });
    s.body.append(ui.section(null, [ui.field('Item', text)]), h('div.section', [h('div.head', 'Which Days'), h('div.list', chips), h('div.foot', 'Pick none for every time you leave.')]),
      h('div.section', h('button.btn.destructive', { onclick: () => { s.close(); const { id, ...keep } = x; col.remove(id); ui.toast('Deleted', { action: 'Undo', onAction: () => col.set(id, keep) }); } }, 'Delete')));
  }

  const unsub = col.watch(l => { items = l.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); onChange(); }, { order: null });
  return { add, render, unsub, set onChange(f) { onChange = f; }, count: () => items.length };
}
