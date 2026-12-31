// Tasks + reminders. Type naturally: "call mom tomorrow at 5pm", "vitamins every day at 8am".
// Data: tasks { title, notes, due: 'YYYY-MM-DD'|null, done, doneAt, flagged, remindAt?: ms, repeat?: {hour, minute, weekday?|weekdays?} }
import { parseWhen, describeAt, describeRepeat } from '/core/when.js';

export function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const tasks = db.col('tasks');
  let all = [], view = localStorage.getItem('tasks.view') || 'today';
  const today = () => ui.dayKey();

  // Floating quick-add bar (glass, functional layer)
  const quick = h('input', { placeholder: 'Add a task or reminder', enterkeyhint: 'done', 'aria-label': 'New task' });
  const hint = h('div', { style: { position: 'absolute', left: '16px', right: '16px', bottom: 'calc(var(--safe-b) + 76px)', zIndex: '25', display: 'none', justifyContent: 'center' } });
  const addBtn = h('button.tb-btn.prominent', { 'aria-label': 'Add', html: ui.icons.plus, onclick: () => quick.value.trim() ? submit() : edit() });
  const toolbar = h('div', [hint, h('div.toolbar', [h('label.tb-search.glass', [quick]), addBtn])]);
  const p = ui.page(el, { title: 'Tasks', toolbar });
  const seg = ui.segmented([['today', 'Today'], ['upcoming', 'Upcoming'], ['all', 'All'], ['done', 'Done']], view, v => { view = v; localStorage.setItem('tasks.view', v); render(); });
  const listHost = h('div');
  p.content.append(seg, listHost);

  const preview = () => {
    const r = parseWhen(quick.value);
    hint.innerHTML = '';
    if (!quick.value.trim() || (!r.at && !r.repeat)) { hint.style.display = 'none'; return; }
    hint.style.display = 'flex';
    hint.append(h('span.pill.tint.glass', { style: { padding: '7px 12px', fontSize: '.875rem' } }, [h('span', { html: r.repeat ? ui.icons.undo : ui.icons.bell, style: { display: 'inline-flex', width: '14px', height: '14px' } }), r.repeat ? describeRepeat(r.repeat) : describeAt(r.at)]));
  };
  quick.addEventListener('input', preview);
  quick.addEventListener('keydown', e => { if (e.key === 'Enter' && quick.value.trim()) submit(); });
  async function submit() {
    const text = quick.value.trim(); if (!text) return;
    const r = parseWhen(text);
    const data = { title: cap(r.rest || text), done: false, flagged: false };
    if (r.repeat) { data.repeat = r.repeat; data.due = today(); }
    else if (r.at) { data.due = ui.dayKey(r.at); if (!r.at.allDay) data.remindAt = +r.at; }
    else data.due = view === 'today' ? today() : null;
    tasks.addLocal(data);
    quick.value = ''; preview(); ui.haptic('success');
    if (data.remindAt || data.repeat) { ensurePermission(); ui.toast(data.repeat ? describeRepeat(data.repeat) : 'Reminder ' + describeAt(data.remindAt), { icon: 'bell', color: 'var(--blue)' }); }
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  async function ensurePermission() {
    if (!native.isNative()) return;
    try { const st = await native.notifications.status(); if (st === 'notDetermined') await native.notifications.request(); } catch {}
  }

  function taskRow(t) {
    const overdue = !t.done && t.due && t.due < today();
    const when = t.repeat ? describeRepeat(t.repeat) : t.remindAt ? describeAt(t.remindAt) : t.due ? ui.relDay(t.due) : null;
    const sub = [when, t.notes].filter(Boolean).join(' · ');
    const r = ui.row({ left: ui.checkbox(t.done, v => complete(t, v), 'Complete ' + t.title), title: t.title, sub, onclick: () => edit(t) });
    r.style.setProperty('--sep-l', '54px');
    if (t.done) r.querySelector('.title').style.color = 'var(--label-2)';
    if (overdue) r.querySelector('.sub')?.style.setProperty('color', 'var(--red)');
    if (t.flagged) r.append(h('span', { 'aria-label': 'Flagged', style: { width: '10px', height: '10px', borderRadius: '5px', background: 'var(--orange)', flex: 'none' } }));
    return ui.swipe(r, [
      { label: t.flagged ? 'Unflag' : 'Flag', color: 'var(--orange)', onclick: () => tasks.update(t.id, { flagged: !t.flagged }) },
      { label: 'Delete', color: 'var(--red)', onclick: () => remove(t) }]);
  }
  function complete(t, v) {
    // A repeating reminder rolls forward instead of disappearing.
    if (v && t.repeat) { tasks.update(t.id, { lastDoneAt: Date.now(), due: ui.dayKey(ui.addDays(new Date(), 1)) }); ui.toast('Done for today'); return; }
    tasks.update(t.id, { done: v, doneAt: v ? Date.now() : null });
    if (v) ui.toast('Completed', { action: 'Undo', onAction: () => tasks.update(t.id, { done: false, doneAt: null }) });
  }
  function remove(t) {
    const { id, ...copy } = t;
    tasks.remove(id);
    ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => tasks.set(id, copy) });
  }
  function render() {
    listHost.innerHTML = '';
    const t = today();
    const open = all.filter(x => !x.done);
    const byWhen = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.remindAt || 9e15) - (b.remindAt || 9e15) || a.createdAt - b.createdAt;
    if (view === 'today') {
      const overdue = open.filter(x => x.due && x.due < t && !x.repeat).sort(byWhen), due = open.filter(x => x.due === t || (x.repeat && x.due <= t)).sort(byWhen);
      if (overdue.length) listHost.append(ui.section('Overdue', overdue.map(taskRow)));
      if (due.length) listHost.append(ui.section('Today', due.map(taskRow)));
      const doneToday = all.filter(x => x.done && x.doneAt && ui.dayKey(x.doneAt) === t);
      if (doneToday.length) listHost.append(ui.section('Completed Today', doneToday.map(taskRow)));
      if (!overdue.length && !due.length) listHost.append(ui.empty('All clear', doneToday.length ? 'Everything for today is done.' : 'Try “call mom tomorrow at 5pm” in the bar below.', 'check'));
    } else if (view === 'upcoming') {
      const groups = {};
      open.filter(x => x.due && x.due > t).sort(byWhen).forEach(x => (groups[x.due] ||= []).push(x));
      Object.entries(groups).forEach(([d, xs]) => listHost.append(ui.section(ui.relDay(d), xs.map(taskRow))));
      const someday = open.filter(x => !x.due);
      if (someday.length) listHost.append(ui.section('Someday', someday.map(taskRow)));
      if (!listHost.children.length) listHost.append(ui.empty('Nothing upcoming', 'Tasks with future dates show here.', 'calendar'));
    } else if (view === 'all') {
      open.length ? listHost.append(ui.section(`${open.length} Open`, open.sort(byWhen).map(taskRow))) : listHost.append(ui.empty('No tasks', 'Add one in the bar below.', 'check'));
    } else {
      const done = all.filter(x => x.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 200);
      done.length ? listHost.append(ui.section('Completed', done.map(taskRow))) : listHost.append(ui.empty('Nothing done yet', 'Completed tasks show here.', 'check'));
    }
  }

  function edit(t = {}) {
    const title = ui.input(t.title, { placeholder: 'Title' });
    const notes = ui.textarea(t.notes, { placeholder: 'Notes', rows: 3 });
    const due = ui.input(t.due || '', { type: 'date', right: true });
    const at = ui.input(t.remindAt ? new Date(t.remindAt - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '', { type: 'datetime-local', right: true });
    let flagged = !!t.flagged, repeat = t.repeat || null;
    const repeatSel = h('select', { 'aria-label': 'Repeat' }, [['', 'Never'], ['day', 'Every Day'], ['weekdays', 'Weekdays'], ['week', 'Every Week']].map(([v, l]) => h('option', { value: v }, l)));
    repeatSel.value = !repeat ? '' : repeat.weekdays ? 'weekdays' : repeat.weekday ? 'week' : 'day';
    const s = ui.sheet({ title: t.id ? 'Details' : 'New Task', done: t.id ? 'Done' : 'Add', onDone: () => {
      const data = { title: title.value.trim(), notes: notes.value.trim(), due: due.value || null, flagged };
      if (!data.title) { ui.toast('Add a title', { icon: 'info', color: 'var(--orange)' }); return false; }
      const when = at.value ? new Date(at.value) : null;
      data.remindAt = when && !repeatSel.value ? +when : null;
      if (when && !data.due) data.due = ui.dayKey(when);
      const base = when || new Date(t.remindAt || Date.now());
      data.repeat = !repeatSel.value ? null : { hour: base.getHours(), minute: base.getMinutes(),
        ...(repeatSel.value === 'weekdays' ? { weekdays: [2, 3, 4, 5, 6] } : repeatSel.value === 'week' ? { weekday: base.getDay() + 1 } : {}) };
      if (data.repeat && !data.due) data.due = today();
      if (data.remindAt || data.repeat) ensurePermission();
      t.id ? tasks.update(t.id, data) : tasks.addLocal({ ...data, done: false });
    } });
    s.body.append(h('div', { style: { height: '4px' } }),
      ui.section(null, [h('div.row', title), h('div.row', notes)]),
      ui.section(null, [ui.field('Date', due), ui.field('Remind Me', at), ui.field('Repeat', repeatSel),
        h('div.row', [h('span.title', { style: { flex: 1 } }, 'Flagged'), ui.toggle(flagged, v => flagged = v)])], 'Reminders arrive as iPhone notifications, even when Brain is closed.'),
      h('div.section', h('div', { style: { display: 'flex', gap: '8px' } }, [['Today', 0], ['Tomorrow', 1], ['Next Week', 7]].map(([l, n]) =>
        h('button.btn.secondary', { style: { minHeight: '44px', fontSize: '.9375rem', padding: '0 8px', whiteSpace: 'nowrap' }, onclick: () => due.value = ui.dayKey(ui.addDays(new Date(), n)) }, l)))),
      t.id ? ui.section(null, [ui.row({ title: 'Delete Task', danger: true, onclick: () => { s.close(); remove(t); } })]) : null);
    if (!t.id) setTimeout(() => title.focus(), 350);
  }
  const unsub = tasks.watch(list => { all = list; render(); }, { order: 'createdAt', dir: 'asc' });
  return { unmount: unsub };
}
