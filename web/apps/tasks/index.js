// Tasks: quick add, due dates, Today / Upcoming / All / Done.
// Data: tasks { title, notes, due: 'YYYY-MM-DD'|null, done: bool, doneAt, flagged }
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const tasks = db.col('tasks');
  let all = [], view = localStorage.getItem('tasks.view') || 'today';
  const p = ui.page(el, { title: 'Tasks', actions: [{ icon: 'plus', aria: 'New task', onclick: () => edit() }] });
  const seg = ui.segmented([['today', 'Today'], ['upcoming', 'Upcoming'], ['all', 'All'], ['done', 'Done']], view, v => { view = v; localStorage.setItem('tasks.view', v); render(); });
  const quick = h('input.inline', { placeholder: 'New task', enterkeyhint: 'done' });
  quick.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !quick.value.trim()) return;
    tasks.addLocal({ title: quick.value.trim(), due: view === 'today' ? ui.dayKey() : null, done: false });
    quick.value = '';
  });
  const quickRow = ui.section(null, [h('div.row', { style: { '--sep-l': '52px' } }, [h('span.check', { style: { borderStyle: 'dashed' } }), quick])]);
  const listHost = h('div');
  p.content.append(seg, quickRow, listHost);

  const today = () => ui.dayKey();
  function taskRow(t) {
    const overdue = !t.done && t.due && t.due < today();
    const sub = [t.due ? ui.relDay(t.due) : null, t.notes].filter(Boolean).join(' · ');
    const r = ui.row({ left: ui.checkbox(t.done, v => tasks.update(t.id, { done: v, doneAt: v ? Date.now() : null })), title: t.title, sub, onclick: () => edit(t) });
    r.style.setProperty('--sep-l', '52px');
    if (overdue) r.querySelector('.sub')?.style.setProperty('color', 'var(--red)');
    if (t.flagged) r.append(h('span', { style: { color: 'var(--orange)', fontSize: '15px' } }, '⚑'));
    return r;
  }
  function render() {
    listHost.innerHTML = '';
    const t = today();
    const open = all.filter(x => !x.done);
    const byDue = (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.createdAt - b.createdAt;
    if (view === 'today') {
      const overdue = open.filter(x => x.due && x.due < t).sort(byDue), due = open.filter(x => x.due === t);
      if (overdue.length) listHost.append(ui.section('Overdue', overdue.map(taskRow)));
      if (due.length) listHost.append(ui.section('Today', due.map(taskRow)));
      const doneToday = all.filter(x => x.done && x.doneAt && ui.dayKey(x.doneAt) === t);
      if (doneToday.length) listHost.append(ui.section('Completed today', doneToday.map(taskRow)));
      if (!overdue.length && !due.length) listHost.append(ui.empty('All clear', doneToday.length ? 'Everything for today is done.' : 'Nothing due today. Add one above.'));
    } else if (view === 'upcoming') {
      const groups = {};
      open.filter(x => x.due && x.due > t).sort(byDue).forEach(x => (groups[x.due] ||= []).push(x));
      Object.entries(groups).forEach(([d, xs]) => listHost.append(ui.section(ui.relDay(d), xs.map(taskRow))));
      const someday = open.filter(x => !x.due);
      if (someday.length) listHost.append(ui.section('Someday', someday.map(taskRow)));
      if (!listHost.children.length) listHost.append(ui.empty('Nothing upcoming', 'Tasks with future dates show here.'));
    } else if (view === 'all') {
      open.length ? listHost.append(ui.section(`${open.length} open`, open.sort(byDue).map(taskRow))) : listHost.append(ui.empty('No tasks', 'Add one above.'));
    } else {
      const done = all.filter(x => x.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 200);
      done.length ? listHost.append(ui.section('Completed', done.map(taskRow))) : listHost.append(ui.empty('Nothing done yet', 'Completed tasks show here.'));
    }
  }
  function edit(t = {}) {
    const title = ui.input(t.title, { placeholder: 'Title' });
    const notes = ui.textarea(t.notes, { placeholder: 'Notes', rows: 3 });
    const due = ui.input(t.due || '', { type: 'date', right: true });
    let flagged = !!t.flagged;
    const s = ui.sheet({ title: t.id ? 'Edit Task' : 'New Task', done: t.id ? 'Done' : 'Add', onDone: () => {
      const data = { title: title.value.trim(), notes: notes.value.trim(), due: due.value || null, flagged };
      if (!data.title) { ui.toast('Add a title'); return false; }
      t.id ? tasks.update(t.id, data) : tasks.addLocal({ ...data, done: false });
    } });
    s.body.append(h('div', { style: { height: '8px' } }),
      ui.section(null, [h('div.row', title), h('div.row', notes)]),
      ui.section(null, [ui.field('Due', due), h('div.row', [h('span.title', { style: { flex: 1 } }, 'Flagged'), ui.toggle(flagged, v => flagged = v)])]),
      h('div.section', h('div', { style: { display: 'flex', gap: '8px' } }, [['Today', 0], ['Tomorrow', 1], ['Next week', 7]].map(([l, n]) =>
        h('button.btn.secondary', { style: { padding: '9px', fontSize: '15px' }, onclick: () => due.value = ui.dayKey(ui.addDays(new Date(), n)) }, l)))),
      t.id ? ui.section(null, [ui.row({ title: 'Delete Task', danger: true, onclick: async () => { if (await ui.confirmDelete('this task')) { tasks.remove(t.id); s.close(); } } })]) : null);
    if (!t.id) setTimeout(() => title.focus(), 350);
  }
  const unsub = tasks.watch(list => { all = list; render(); }, { order: 'createdAt', dir: 'asc' });
  return { unmount: unsub };
}
