// Calendar: reads the iPhone's calendars (iCloud, family, Google, work...) through the native shell.
// Events stay on the phone; nothing is copied to Firestore. Brain tasks with dates show alongside.
import { parseWhen } from '/core/when.js';

export function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  let sel = new Date(); sel.setHours(0, 0, 0, 0);
  let weekStart = startOfWeek(sel), cals = [], tasks = [];
  const chosen = () => JSON.parse(localStorage.getItem('brain.calendars') || 'null'); // null = all
  function startOfWeek(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - x.getDay()); return x; }

  const p = ui.page(el, { title: 'Calendar', actions: [{ icon: 'filter', aria: 'Choose calendars', onclick: pickCalendars }, { icon: 'plus', aria: 'New event', onclick: () => add() }] });
  const strip = h('div'), agenda = h('div');
  p.content.append(strip, agenda);
  const unsub = db.col('tasks').watch(l => { tasks = l; draw(); }, { order: null });

  async function ready() {
    if (!native.isNative()) return 'web';
    try { if (await native.calendar.status()) return 'ok'; } catch {}
    return 'ask';
  }
  function drawStrip() {
    strip.innerHTML = '';
    const days = [...Array(7)].map((_, i) => ui.addDays(weekStart, i));
    const today = ui.dayKey();
    strip.append(h('div', { style: { display: 'flex', alignItems: 'center', padding: '0 12px 12px' } }, [
      h('button.nav-btn.icon-only', { 'aria-label': 'Previous week', html: ui.icons.back, onclick: () => { weekStart = ui.addDays(weekStart, -7); sel = new Date(weekStart); draw(); } }),
      h('div', { style: { flex: '1', display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: '2px' } }, days.map(d => {
        const k = ui.dayKey(d), on = k === ui.dayKey(sel), isToday = k === today;
        return h('button', { 'aria-label': d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }), 'aria-pressed': String(on),
          onclick: () => { ui.haptic('selection'); sel = d; draw(); },
          style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', minHeight: '56px', justifyContent: 'center' } }, [
          h('span', { style: { fontSize: '.6875rem', fontWeight: '600', color: 'var(--label-2)', textTransform: 'uppercase' } }, d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 3)),
          h('span.num', { style: { width: '36px', height: '36px', borderRadius: '18px', display: 'grid', placeItems: 'center', fontSize: '1.0625rem', fontWeight: on || isToday ? '700' : '500',
            background: on ? (isToday ? 'var(--red)' : 'var(--label)') : 'transparent', color: on ? (isToday ? '#fff' : 'var(--bg-grouped)') : isToday ? 'var(--red)' : 'var(--label)' } }, String(d.getDate()))]);
      })),
      h('button.nav-btn.icon-only', { 'aria-label': 'Next week', html: ui.icons.back, style: { transform: 'scaleX(-1)' }, onclick: () => { weekStart = ui.addDays(weekStart, 7); sel = new Date(weekStart); draw(); } })]));
    p.setTitle(sel.toLocaleDateString(undefined, { month: 'long', year: sel.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }));
  }

  let token = 0;
  async function draw() {
    drawStrip();
    const my = ++token, st = await ready();
    if (my !== token) return;
    agenda.innerHTML = '';
    const k = ui.dayKey(sel);
    const dueTasks = tasks.filter(t => !t.done && t.due === k);
    if (st === 'web') { agenda.append(ui.empty('Open Brain on your iPhone', 'Your calendars live on your phone, so they show up in the Brain app there.', 'calendar')); }
    else if (st === 'ask') {
      agenda.append(ui.empty('See all your calendars', 'Brain can show your iPhone calendars, including shared family calendars. Events stay on your phone.', 'calendar'),
        h('div.section', h('button.btn', { onclick: async () => { try { await native.calendar.request(); } catch {} draw(); } }, 'Allow Calendar Access')));
    } else {
      const end = ui.addDays(sel, 1);
      let evs = [];
      try { evs = await native.calendar.events(sel, end, chosen()); } catch (e) { agenda.append(ui.empty('Couldn’t read calendars', String(e.message || e))); }
      if (my !== token) return;
      const allDay = evs.filter(e => e.allDay), timed = evs.filter(e => !e.allDay);
      if (allDay.length) agenda.append(ui.section('All Day', allDay.map(evRow)));
      if (timed.length) agenda.append(ui.section(null, timed.map(evRow)));
      if (!evs.length) agenda.append(h('div.section', h('div.card', { style: { color: 'var(--label-2)', textAlign: 'center' } }, k === ui.dayKey() ? 'Nothing on your calendar today.' : 'No events.')));
    }
    if (dueTasks.length) agenda.append(ui.section('Tasks', dueTasks.map(t => ui.row({ left: ui.checkbox(false, v => db.col('tasks').update(t.id, { done: v, doneAt: v ? Date.now() : null }), 'Complete ' + t.title), title: t.title, sub: t.remindAt ? ui.timeStr(t.remindAt) : null, onclick: () => { location.hash = '#/tasks'; } }))));
  }
  function evRow(e) {
    const time = e.allDay ? 'All day' : `${ui.timeStr(e.start)} – ${ui.timeStr(e.end)}`;
    const r = ui.row({ left: h('span', { style: { width: '4px', alignSelf: 'stretch', borderRadius: '2px', background: e.color, flex: 'none' } }), title: e.title || 'Busy',
      sub: [time, e.location, e.calendar].filter(Boolean).join(' · '), onclick: () => detail(e) });
    r.style.setProperty('--sep-l', '32px');
    return r;
  }
  function detail(e) {
    const s = ui.sheet({ title: 'Event', short: true });
    const d = new Date(e.start);
    s.body.append(h('div.section', h('div.card', [
      h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, [h('span', { style: { width: '12px', height: '12px', borderRadius: '6px', background: e.color } }), h('span', { style: { color: 'var(--label-2)', fontSize: '.875rem' } }, e.calendar)]),
      h('div', { style: { font: '700 1.375rem/1.2 var(--font)', margin: '10px 0 6px' } }, e.title || 'Busy'),
      h('div', { style: { color: 'var(--label-2)' } }, d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + (e.allDay ? '' : ` · ${ui.timeStr(e.start)} – ${ui.timeStr(e.end)}`)),
      e.location ? h('div', { style: { marginTop: '8px' } }, e.location) : null,
      e.notes ? h('div', { style: { marginTop: '12px', whiteSpace: 'pre-wrap', fontSize: '.9375rem' } }, e.notes) : null])),
      h('div.section', h('button.btn.secondary', { onclick: () => { s.close(); db.col('tasks').addLocal({ title: 'Prep: ' + (e.title || 'event'), due: ui.dayKey(e.start), remindAt: e.allDay ? null : e.start - 60 * 60e3, done: false, flagged: false }); ui.toast('Reminder set an hour before', { icon: 'bell', color: 'var(--blue)' }); } }, 'Remind Me an Hour Before')));
  }
  async function pickCalendars() {
    if (await ready() !== 'ok') { draw(); return; }
    cals = await native.calendar.list();
    let set = new Set(chosen() || cals.map(c => c.id));
    const s = ui.sheet({ title: 'Calendars', done: 'Done', onDone: () => { localStorage.setItem('brain.calendars', JSON.stringify(set.size === cals.length ? null : [...set])); draw(); } });
    const bySource = {};
    cals.forEach(c => (bySource[c.source] ||= []).push(c));
    Object.entries(bySource).forEach(([src, cs]) => s.body.append(ui.section(src, cs.map(c => ui.row({ left: h('span', { style: { width: '14px', height: '14px', borderRadius: '7px', background: c.color, flex: 'none' } }), title: c.title,
      right: ui.toggle(set.has(c.id), v => v ? set.add(c.id) : set.delete(c.id)) })))));
  }
  async function add() {
    const title = ui.input('', { placeholder: 'Title, e.g. “Soccer saturday 10am”' });
    const startI = ui.input('', { type: 'datetime-local', right: true });
    const def = new Date(sel); def.setHours(Math.max(9, new Date().getHours() + 1), 0, 0, 0);
    startI.value = new Date(def - def.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    const dur = h('select', { 'aria-label': 'Duration' }, [[30, '30 min'], [60, '1 hour'], [90, '1.5 hours'], [120, '2 hours'], [0, 'All day']].map(([v, l]) => h('option', { value: v }, l)));
    dur.value = '60';
    const calSel = h('select', { 'aria-label': 'Calendar' });
    title.addEventListener('blur', () => { const r = parseWhen(title.value); if (r.at) { startI.value = new Date(r.at - r.at.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); title.value = r.rest; if (r.at.allDay) dur.value = '0'; } });
    if (await ready() === 'ok') { (await native.calendar.list()).filter(c => c.writable).forEach(c => calSel.append(h('option', { value: c.id }, `${c.title} (${c.source})`))); }
    ui.sheet({ title: 'New Event', done: 'Add', onDone: async () => {
      if (!title.value.trim()) { ui.toast('Add a title', { icon: 'info', color: 'var(--orange)' }); return false; }
      if (await ready() !== 'ok') { ui.toast('Allow calendar access first', { icon: 'info', color: 'var(--orange)' }); return false; }
      const start = new Date(startI.value), mins = +dur.value;
      if (!mins) start.setHours(0, 0, 0, 0);
      try { await native.calendar.create({ title: title.value.trim(), start, end: mins ? new Date(+start + mins * 6e4) : ui.addDays(start, 1), allDay: !mins, calendarId: calSel.value || undefined }); }
      catch (e) { ui.toast('Couldn’t add: ' + (e.message || e), { icon: 'info', color: 'var(--red)' }); return false; }
      sel = new Date(start); sel.setHours(0, 0, 0, 0); weekStart = startOfWeek(sel); draw(); ui.toast('Added to your calendar');
    } }).body.append(h('div', { style: { height: '4px' } }), ui.section(null, [h('div.row', title)]), ui.section(null, [ui.field('Starts', startI), ui.field('Length', dur), ui.field('Calendar', calSel)]));
    setTimeout(() => title.focus(), 350);
  }
  draw();
  const onVis = () => document.visibilityState === 'visible' && draw();
  document.addEventListener('visibilitychange', onVis);
  return { unmount: () => { unsub(); document.removeEventListener('visibilitychange', onVis); } };
}
