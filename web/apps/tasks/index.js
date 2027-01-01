// Tasks + reminders. Type naturally: "call mom tomorrow at 5pm", "vitamins every day at 8am".
// Data: tasks { title, notes, due: 'YYYY-MM-DD'|null, done, doneAt, flagged, remindAt?: ms, repeat?: {hour, minute, weekday?|weekdays?}, list?: string, subtasks?: [{text, done}] }
// Lists: type “#work” in the bar to file a task. meta/tasks { lists: [names] } keeps the order of lists you made.
import { parseWhen, describeAt, describeRepeat } from '/core/when.js';
import { createLeave, leavePhrase } from './leave.js';

export function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const tasks = db.col('tasks'), meta = db.meta('tasks');
  let lists = ['Home', 'Work'], list = localStorage.getItem('tasks.list') || '';
  meta.get().then(m => { if (m?.lists?.length) { lists = m.lists; drawChips(); } }).catch(() => {});
  const listsUsed = () => [...new Set([...lists, ...all.map(x => x.list).filter(Boolean)])];
  let all = [], view = ctx.path?.[0] === 'leave' ? 'leave' : localStorage.getItem('tasks.view') || 'today';
  const today = () => ui.dayKey();

  // Floating quick-add bar (glass, functional layer)
  const quick = h('input', { placeholder: 'Add a reminder', enterkeyhint: 'done', 'aria-label': 'New task' });
  const hint = h('div', { style: { position: 'absolute', left: '16px', right: '16px', bottom: 'calc(var(--safe-b) + 76px)', zIndex: '25', display: 'none', justifyContent: 'center' } });
  const addBtn = h('button.tb-btn.prominent', { 'aria-label': 'Add', html: ui.icons.plus, onclick: () => quick.value.trim() ? submit() : edit() });
  const toolbar = h('div', [hint, h('div.toolbar', [h('label.tb-search.glass', [quick]), addBtn])]);
  const p = ui.page(el, { title: 'Reminders', toolbar });
  const makeSeg = () => ui.segmented([['today', 'Today'], ['upcoming', 'Upcoming'], ['all', 'All'], ['leave', 'Leaving'], ['done', 'Done']], view, v => { view = v; localStorage.setItem('tasks.view', v); syncPlaceholder(); render(); });
  let seg = makeSeg();
  const syncPlaceholder = () => { quick.placeholder = view === 'leave' ? 'Keys, “gym bag on Mondays”, “book once”' : 'Add a reminder'; };
  syncPlaceholder();
  // Leaving: things to grab as you head out (Brain reminds you as you leave home)
  const leave = createLeave({ ui, db, native, tasksCol: tasks, rowFor: t => taskRow(t) });
  leave.onChange = () => render();
  const listHost = h('div'), chipHost = h('div', { style: { marginTop: '10px' } });
  p.content.append(seg, chipHost, listHost);
  function drawChips() {
    const used = listsUsed(); chipHost.innerHTML = '';
    if (!used.length) return;
    if (list && !used.includes(list)) list = '';
    chipHost.append(ui.chips([['', 'All Lists'], ...used.map(l => [l, l]), ['+', 'New List']], list, v => {
      if (v === '+') { newList(); return; }
      list = v; localStorage.setItem('tasks.list', v); render();
    }));
  }
  function newList(after) {
    const name = ui.input('', { placeholder: 'Groceries, Garage, Trip…', right: true, autocapitalize: 'words' });
    ui.sheet({ title: 'New List', short: true, done: 'Add', onDone: () => {
      const n = name.value.trim(); if (!n) return false;
      if (!lists.includes(n)) { lists = [...lists, n]; meta.set({ lists }); }
      list = n; localStorage.setItem('tasks.list', n); drawChips(); render(); after?.(n);
    } }).body.append(ui.section(null, [ui.field('Name', name)], 'Type “#' + 'name” after a task in the bar to put it in a list.'));
    setTimeout(() => name.focus(), 350);
  }

  const preview = () => {
    const tag = (quick.value.match(/(^|\s)#([\w-]+)/) || [])[2];
    const r = parseWhen(quick.value.replace(/(^|\s)#[\w-]+/g, ' '));
    hint.innerHTML = '';
    if (!quick.value.trim() || (!r.at && !r.repeat && !tag)) { hint.style.display = 'none'; return; }
    hint.style.display = 'flex'; hint.style.gap = '6px';
    if (r.at || r.repeat) hint.append(h('span.pill.tint.glass', { style: { padding: '7px 12px', fontSize: '.875rem' } }, [h('span', { html: r.repeat ? ui.icons.undo : ui.icons.bell, style: { display: 'inline-flex', width: '14px', height: '14px' } }), r.repeat ? describeRepeat(r.repeat) : describeAt(r.at)]));
    if (tag) { const l = listsUsed().find(x => x.toLowerCase().replace(/\s+/g, '') === tag.toLowerCase()) || tag[0].toUpperCase() + tag.slice(1); hint.append(h('span.pill.glass', { style: { padding: '7px 12px', fontSize: '.875rem' } }, l)); }
  };
  quick.addEventListener('input', preview);
  quick.addEventListener('keydown', e => { if (e.key === 'Enter' && quick.value.trim()) submit(); });
  async function submit() {
    const text = quick.value.trim(); if (!text) return;
    // "when I leave", or anything typed on the Leaving tab, becomes a leave-home reminder
    const lp = leavePhrase(text);
    if (view === 'leave' || lp !== null) {
      const body = lp ?? text, once = /\b(just once|once|next time|only once)\b/i;
      const r = leave.add(body.replace(once, ' ').replace(/\s+/g, ' ').trim(), { repeat: view === 'leave' && !once.test(body) });
      if (r) { quick.value = ''; preview(); ensurePermission(); }
      return;
    }
    // “#work” picks a list (matches an existing one, any case)
    let tagged = null;
    const stripped = text.replace(/(^|\s)#([\w-]+)/g, (m, sp, tag) => { tagged = listsUsed().find(l => l.toLowerCase().replace(/\s+/g, '') === tag.toLowerCase()) || cap(tag); return ' '; }).replace(/\s+/g, ' ').trim();
    const r = parseWhen(stripped || text);
    const data = { title: cap(r.rest || stripped || text), done: false, flagged: false };
    const inList = tagged || list || null;
    if (inList) { data.list = inList; if (!lists.includes(inList)) { lists = [...lists, inList]; meta.set({ lists }); } }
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
    try { const st = await native.notifications.status(); if (!st?.authorized) await native.notifications.request(); } catch {}
  }

  function taskRow(t) {
    const overdue = !t.done && t.due && t.due < today();
    const when = t.repeat ? describeRepeat(t.repeat) : t.remindAt ? describeAt(t.remindAt) : t.due ? ui.relDay(t.due) : null;
    const st = t.subtasks?.length ? `${t.subtasks.filter(x => x.done).length}/${t.subtasks.length}` : null;
    const sub = [when, t.leave ? 'When you leave' : null, st, !list && t.list ? t.list : null, t.notes].filter(Boolean).join(' · ');
    const r = ui.row({ left: ui.checkbox(t.done, v => complete(t, v), 'Complete ' + t.title), title: t.title, sub, onclick: () => edit(t) });
    r.style.setProperty('--sep-l', '54px');
    if (t.done) r.querySelector('.title').style.color = 'var(--label-2)';
    if (overdue) r.querySelector('.sub')?.style.setProperty('color', 'var(--red)');
    if (t.flagged) r.append(h('span', { 'aria-label': 'Flagged', style: { width: '10px', height: '10px', borderRadius: '5px', background: 'var(--orange)', flex: 'none' } }));
    const tomorrow = ui.dayKey(ui.addDays(new Date(), 1));
    return ui.swipe(r, [
      ...(!t.done && !t.repeat && t.due !== tomorrow ? [{ label: 'Tomorrow', color: 'var(--blue)', onclick: () => moveTo(t, tomorrow) }] : []),
      { label: t.flagged ? 'Unflag' : 'Flag', color: 'var(--orange)', onclick: () => tasks.update(t.id, { flagged: !t.flagged }) },
      { label: 'Delete', color: 'var(--red)', onclick: () => remove(t) }]);
  }
  // Moving a task keeps its reminder time on the new day
  function moveTo(t, day) {
    const patch = { due: day };
    if (t.remindAt) { const a = new Date(t.remindAt), d = ui.parseDay(day); d.setHours(a.getHours(), a.getMinutes(), 0, 0); patch.remindAt = +d; }
    tasks.update(t.id, patch); ui.haptic('light');
    ui.toast(`Moved to ${ui.relDay(day).toLowerCase()}`, { action: 'Undo', onAction: () => tasks.update(t.id, { due: t.due ?? null, remindAt: t.remindAt ?? null }) });
  }
  function complete(t, v) {
    // A repeating reminder rolls forward instead of disappearing.
    if (v && t.repeat) { tasks.update(t.id, { lastDoneAt: Date.now(), due: ui.dayKey(ui.addDays(new Date(), 1)) }); ui.toast('Done for today'); return; }
    tasks.update(t.id, { done: v, doneAt: v ? Date.now() : null });
    if (!v) return;
    // Finishing the last thing due today gets a small moment
    const t0 = today(), left = all.filter(x => x.id !== t.id && !x.done && x.due && x.due <= t0 && !x.repeat).length;
    const wasToday = t.due && t.due <= t0;
    if (wasToday && !left) { ui.haptic('success'); ui.toast('That’s everything for today', { icon: 'check', color: 'var(--green)', action: 'Undo', onAction: () => tasks.update(t.id, { done: false, doneAt: null }) }); }
    else ui.toast('Completed', { action: 'Undo', onAction: () => tasks.update(t.id, { done: false, doneAt: null }) });
  }
  function remove(t) {
    const { id, ...copy } = t;
    tasks.remove(id);
    ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => tasks.set(id, copy) });
  }
  function render() {
    listHost.innerHTML = '';
    chipHost.style.display = view === 'leave' ? 'none' : '';
    if (view === 'leave') { leave.render(listHost, all); return; }
    const t = today();
    const mine = list ? all.filter(x => x.list === list) : all;
    const open = mine.filter(x => !x.done);
    const byWhen = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.remindAt || 9e15) - (b.remindAt || 9e15) || a.createdAt - b.createdAt;
    if (view === 'today') {
      const overdue = open.filter(x => x.due && x.due < t && !x.repeat).sort(byWhen), due = open.filter(x => x.due === t || (x.repeat && x.due <= t)).sort(byWhen);
      if (overdue.length) listHost.append(ui.section('Overdue', overdue.map(taskRow), null, overdue.length > 1 ? { action: { label: 'Move to Today', onclick: () => {
        const prev = overdue.map(x => [x.id, x.due, x.remindAt]); overdue.forEach(x => { const p = { due: t }; if (x.remindAt) { const a = new Date(x.remindAt), d = new Date(); d.setHours(a.getHours(), a.getMinutes(), 0, 0); p.remindAt = +d; } tasks.update(x.id, p); });
        ui.haptic('success'); ui.toast(`Moved ${overdue.length} task${overdue.length === 1 ? '' : 's'} to today`, { action: 'Undo', onAction: () => prev.forEach(([id, due, ra]) => tasks.update(id, { due, remindAt: ra ?? null })) }); } } } : {}));
      if (due.length) listHost.append(ui.section('Today', due.map(taskRow)));
      const doneToday = mine.filter(x => x.done && x.doneAt && ui.dayKey(x.doneAt) === t);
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
      const done = mine.filter(x => x.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 200);
      done.length ? listHost.append(ui.section('Completed', done.map(taskRow))) : listHost.append(ui.empty('Nothing done yet', 'Completed tasks show here.', 'check'));
    }
  }

  function edit(t = {}) {
    const title = ui.input(t.title, { placeholder: 'Title' });
    const notes = ui.textarea(t.notes, { placeholder: 'Notes', rows: 3 });
    const due = ui.input(t.due || '', { type: 'date', right: true });
    const at = ui.input(t.remindAt ? new Date(t.remindAt - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '', { type: 'datetime-local', right: true });
    let leaveOn = !!t.leave, flagged = !!t.flagged, repeat = t.repeat || null, subs = (t.subtasks || []).map(x => ({ ...x }));
    const listSel = h('select', { 'aria-label': 'List' }); const fillLists = () => { listSel.replaceChildren(...[['', 'None'], ...listsUsed().map(l => [l, l]), ['+', 'New List…']].map(([v, l]) => h('option', { value: v }, l))); };
    fillLists(); listSel.value = t.id ? (t.list || '') : (list || '');
    listSel.onchange = () => { if (listSel.value === '+') { listSel.value = ''; newList(n => { fillLists(); listSel.value = n; }); } };
    // Subtasks: small steps inside a task
    const subHost = h('div');
    const drawSubs = () => {
      subHost.replaceChildren(ui.section('Subtasks', [
        ...subs.map((x, i) => { const r = ui.row({ left: ui.checkbox(x.done, v => { x.done = v; }, 'Complete ' + x.text), title: x.text });
          return ui.swipe(r, [{ label: 'Delete', color: 'var(--red)', onclick: () => { subs.splice(i, 1); drawSubs(); } }]); }),
        h('div.row', ui.input('', { placeholder: 'Add a step', enterkeyhint: 'done', onkeydown: e => { if (e.key === 'Enter' && e.target.value.trim()) { subs.push({ text: e.target.value.trim(), done: false }); drawSubs(); const all = subHost.querySelectorAll('input.inline'); all[all.length - 1]?.focus(); } } }))]));
    };
    drawSubs();
    const repeatSel = h('select', { 'aria-label': 'Repeat' }, [['', 'Never'], ['day', 'Every Day'], ['weekdays', 'Weekdays'], ['week', 'Every Week']].map(([v, l]) => h('option', { value: v }, l)));
    repeatSel.value = !repeat ? '' : repeat.weekdays ? 'weekdays' : repeat.weekday ? 'week' : 'day';
    const s = ui.sheet({ title: t.id ? 'Details' : 'New Task', done: t.id ? 'Done' : 'Add', onDone: () => {
      const pend = [...subHost.querySelectorAll('input.inline')].pop()?.value.trim(); if (pend) subs.push({ text: pend, done: false });
      const data = { title: title.value.trim(), notes: notes.value.trim(), due: due.value || null, flagged, leave: leaveOn, list: listSel.value && listSel.value !== '+' ? listSel.value : null, subtasks: subs };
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
      subHost,
      ui.section(null, [ui.field('List', listSel)]),
      ui.section(null, [ui.field('Date', due), ui.field('Remind Me', at), ui.field('Repeat', repeatSel),
        h('div.row', [h('span.title', { style: { flex: 1 } }, 'When I Leave Home'), ui.toggle(leaveOn, v => leaveOn = v)]),
        h('div.row', [h('span.title', { style: { flex: 1 } }, 'Flagged'), ui.toggle(flagged, v => flagged = v)])], 'Reminders arrive as iPhone notifications, even when Brain is closed. When I Leave Home adds it to the reminder you get as you head out.'),
      h('div.section', h('div', { style: { display: 'flex', gap: '8px' } }, [['Today', 0], ['Tomorrow', 1], ['Weekend', (6 - new Date().getDay() + 7) % 7 || 7], ['Next Week', 7]].map(([l, n]) =>
        h('button.btn.secondary', { style: { minHeight: '44px', fontSize: '.9375rem', padding: '0 8px', whiteSpace: 'nowrap' }, onclick: () => due.value = ui.dayKey(ui.addDays(new Date(), n)) }, l)))),
      t.id ? ui.section(null, [ui.row({ title: 'Delete Task', danger: true, onclick: () => { s.close(); remove(t); } })]) : null);
    if (!t.id) setTimeout(() => title.focus(), 350);
  }
  const unsub = tasks.watch(xs => { all = xs; drawChips(); render(); }, { order: 'createdAt', dir: 'asc' });
  // #/tasks/leave opens the Leaving tab (the leave-home notification links here)
  const route = path => { if (path[0] === 'leave' && view !== 'leave') { view = 'leave'; const s2 = makeSeg(); seg.replaceWith(s2); seg = s2; syncPlaceholder(); render(); } };
  return { route, unmount: () => { unsub(); leave.unsub(); } };
}
