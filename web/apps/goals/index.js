// Goals: goals { title, why, area, target: 'YYYY-MM-DD', progress 0-100, milestones: [{text, done}], status: 'active'|'done',
//                habitIds?: [id], reviews?: [{ at, pct, note }] }   tasks { goal?: goalId } link a task to a goal.
// Progress = the average of what's there: milestones done, linked tasks done, and linked habits' last 30 days.
// Pay-off and save-up goals from Money (money_goals) are listed under Money and open in the Money app.
import { goalPct, habitRate30 } from '/core/progress.js';
import * as mg from '/apps/money/goals.js';
const AREAS = ['Health', 'Career', 'Money', 'Relationships', 'Learning', 'Personal'];
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const goals = db.col('goals'), tasksCol = db.col('tasks'), habitsCol = db.col('habits');
  let tasks = [], habits = [];
  const unT = tasksCol.watch(x => { tasks = x; refresh(); }, { order: null }), unH = habitsCol.watch(x => { habits = x.filter(y => !y.archived); refresh(); }, { order: null });
  const refresh = ui.debounce(() => { if (!loaded) return; openId === 'review' ? review() : openId ? detail(openId) : list_(); }, 50);
  let all = [], openId = ctx.path[0] || null, tab = 'active', loaded = false;
  const unsub = goals.watch(list => { all = list; loaded = true; refresh(); }, { order: 'createdAt', dir: 'asc' });
  let moneyGoals = [];
  const unM = db.col('money_goals').watch(x => { moneyGoals = x; refresh(); }, { order: 'createdAt', dir: 'asc' });
  const hRate = habitRate30;
  const linkedTasks = g => tasks.filter(t => t.goal === g.id), linkedHabits = g => habits.filter(x => (g.habitIds || []).includes(x.id));
  const pct = g => goalPct(g, tasks, habits);

  function list_() {
    openId = null;
    const p = ui.page(el, { title: 'Goals', actions: [{ icon: 'repeat', aria: 'Weekly review', onclick: () => ctx.go('review') }, { icon: 'plus', aria: 'New goal', onclick: () => edit() }] });
    p.content.append(ui.segmented([['active', 'Active'], ['done', 'Achieved']], tab, v => { tab = v; list_(); }));
    const xs = all.filter(g => (g.status || 'active') === tab);
    const ms = moneyGoals.filter(g => mg.isDone(g) === (tab === 'done'));
    if (!xs.length && !ms.length) { p.content.append(ui.empty(tab === 'active' ? 'No active goals' : 'Nothing achieved yet', tab === 'active' ? 'Tap + to set your first goal.' : 'Finished goals land here.')); return; }
    const groups = {};
    xs.forEach(g => (groups[g.area || 'Personal'] ||= []).push(g));
    if (ms.length) groups.Money ||= [];
    for (const [area, gs] of Object.entries(groups)) p.content.append(ui.section(area, [...gs.map(g => {
      const r = ui.row({ title: g.title, sub: g.target ? 'By ' + ui.relDay(g.target) : (g.why || ''), detail: pct(g) + '%', chevron: true, onclick: () => ctx.go(g.id) });
      r.querySelector('.main').append(h('div.progress', { style: { marginTop: '8px' } }, h('i', { style: { width: pct(g) + '%', background: pct(g) >= 100 ? 'var(--green)' : 'var(--orange)' } })));
      return r;
    }), ...(area === 'Money' ? ms.map(moneyRow) : [])], area === 'Money' && ms.length && tab === 'active' ? 'Pay-off and savings goals live in Money. Tap one to add a payment.' : null));
  }
  function moneyRow(g) {
    const v = Math.round(mg.pct(g)), done = mg.isDone(g);
    const r = ui.row({ title: g.name, sub: `${mg.fmt(mg.paid(g))} of ${mg.fmt(+g.target || 0)} · ${mg.status(g)}`, detail: v + '%', chevron: true, onclick: () => { location.hash = '#/money/goal/' + g.id; } });
    r.querySelector('.main').append(h('div.progress', { style: { marginTop: '8px' } }, h('i', { style: { width: v + '%', background: done ? 'var(--green)' : 'var(--orange)' } })));
    return r;
  }
  function detail(id) {
    openId = id;
    const g = all.find(x => x.id === id);
    if (!g) { if (loaded) goals.get(id).then(x => { if (!x && openId === id) ctx.go(); }); return; } // brand-new goal: wait for the next snapshot
    const p = ui.page(el, { title: g.title, back: () => ctx.go(), backLabel: 'Goals', large: false, actions: [{ label: 'Edit', onclick: () => edit(g) }] });
    const v = pct(g);
    p.content.append(h('div', { style: { padding: '20px 0' } }, h('div.ring', { style: { '--p': v, '--c': v >= 100 ? 'var(--green)' : 'var(--orange)' } }, h('div', [h('div', { style: { fontSize: '28px', fontWeight: 700 } }, v + '%'), h('div', { style: { fontSize: '12px', color: 'var(--label2)' } }, g.area || '')]))),
      h('div', { style: { textAlign: 'center', fontSize: '22px', fontWeight: 700, padding: '0 20px 4px' } }, g.title),
      g.target ? h('div', { style: { textAlign: 'center', color: 'var(--label2)', marginBottom: '20px' } }, 'Target: ' + ui.relDay(g.target)) : h('div', { style: { height: '16px' } }));
    if (g.why) p.content.append(ui.section('Why it matters', [h('div.row', { style: { lineHeight: 1.4 } }, g.why)]));
    const ms = g.milestones || [];
    const add = ui.input('', { placeholder: 'Add milestone', enterkeyhint: 'done' });
    add.onkeydown = e => { if (e.key === 'Enter' && add.value.trim()) { goals.update(id, { milestones: [...ms, { text: add.value.trim(), done: false }] }); } };
    p.content.append(ui.section('Milestones', [...ms.map((m, i) => { const r = ui.row({ left: ui.checkbox(m.done, d => { const n = ms.map((x, j) => j === i ? { ...x, done: d } : x); goals.update(id, { milestones: n }); }), title: m.text, clamp: false,
      onclick: async () => { if (await ui.actions(m.text, [{ label: 'Remove Milestone', destructive: true, value: 1 }])) goals.update(id, { milestones: ms.filter((_, j) => j !== i) }); } }); r.style.setProperty('--sep-l', '52px'); return r; }),
      h('div.row', add)], ms.length || linkedTasks(g).length || linkedHabits(g).length ? null : 'Add milestones, or link habits and tasks below, and progress moves on its own.'));
    // Linked habits: their last 30 days count toward progress
    const hs = linkedHabits(g);
    p.content.append(ui.section('Habits', [...hs.map(x => { const r = ui.row({ title: x.name, sub: `${Math.round(hRate(x) * 100)}% of the last 30 days`, chevron: false,
        onclick: async () => { const c = await ui.actions(x.name, [{ label: 'Open Habits', value: 'open' }, { label: 'Unlink from Goal', destructive: true, value: 'un' }]); if (c === 'un') goals.update(id, { habitIds: (g.habitIds || []).filter(y => y !== x.id) }); if (c === 'open') location.hash = '#/habits'; } }); return r; }),
      ui.row({ title: 'Link a Habit', tint: true, onclick: () => pickHabit(g) })]));
    // Linked tasks
    const ts = linkedTasks(g).sort((a, b) => (a.done - b.done) || (a.createdAt - b.createdAt));
    const addT = ui.input('', { placeholder: 'Add a next step', enterkeyhint: 'done' });
    addT.onkeydown = e => { if (e.key === 'Enter' && addT.value.trim()) { tasksCol.addLocal({ title: addT.value.trim(), done: false, flagged: false, due: null, goal: id }); addT.value = ''; ui.toast('Added to Tasks'); } };
    p.content.append(ui.section('Tasks', [...ts.map(t => { const r = ui.row({ left: ui.checkbox(t.done, d => tasksCol.update(t.id, { done: d, doneAt: d ? Date.now() : null })), title: t.title, sub: t.due ? ui.relDay(t.due) : null });
        r.style.setProperty('--sep-l', '52px'); return ui.swipe(r, [{ label: 'Unlink', color: 'var(--orange)', onclick: () => tasksCol.update(t.id, { goal: null }) }]); }),
      h('div.row', addT), ui.row({ title: 'Link an Existing Task', tint: true, onclick: () => pickTask(g) })], 'Steps you add here also show up in Tasks.'));
    p.content.append(ui.section(null, [g.status === 'done'
      ? ui.row({ title: 'Mark as Active', tint: true, onclick: () => goals.update(id, { status: 'active' }) })
      : ui.row({ title: 'Mark as Achieved', tint: true, onclick: () => { goals.update(id, { status: 'done', doneAt: Date.now() }); ui.toast('Goal achieved'); } })]));
  }
  function pickHabit(g) {
    const s = ui.sheet({ title: 'Link a Habit', medium: true });
    const xs = habits.filter(x => !(g.habitIds || []).includes(x.id));
    s.body.append(xs.length ? ui.section(null, xs.map(x => ui.row({ title: x.name, onclick: () => { goals.update(g.id, { habitIds: [...(g.habitIds || []), x.id] }); s.close(); } })))
      : ui.empty('No habits to link', 'Make a habit in Habits first.', 'check'));
  }
  function pickTask(g) {
    const s = ui.sheet({ title: 'Link a Task', medium: true });
    const xs = tasks.filter(t => !t.done && t.goal !== g.id);
    s.body.append(xs.length ? ui.section(null, xs.map(t => ui.row({ title: t.title, sub: t.due ? ui.relDay(t.due) : null, onclick: () => { tasksCol.update(t.id, { goal: g.id }); s.close(); } })))
      : ui.empty('No open tasks', 'Add a next step on the goal instead.', 'check'));
  }
  // Weekly review: where each goal stands, what changed since last time, and one next step.
  function review() {
    openId = 'review';
    const p = ui.page(el, { title: 'Weekly Review', back: () => ctx.go(), backLabel: 'Goals', large: false });
    const act = all.filter(g => (g.status || 'active') === 'active');
    p.content.append(h('div', { style: { padding: '8px 20px 4px', color: 'var(--label-2)', lineHeight: '1.4' } }, act.length ? 'For each goal: see what moved, and write the one step you’ll take this week. It goes straight into Tasks.' : ''));
    if (!act.length) { p.content.append(ui.empty('No active goals', 'Set a goal first, then come back each Sunday.', 'star')); return; }
    const steps = {};
    act.forEach(g => {
      const v = pct(g), last = (g.reviews || []).slice(-1)[0], diff = last ? v - last.pct : null;
      const openT = linkedTasks(g).filter(t => !t.done).length;
      steps[g.id] = ui.input('', { placeholder: 'Next step this week' });
      p.content.append(ui.section(g.title, [
        ui.row({ title: `${v}%`, sub: [last ? (diff > 0 ? `Up ${diff} points since ${ui.relDay(ui.dayKey(new Date(last.at)))}` : diff < 0 ? `Down ${-diff} points` : 'No change since last review') : 'First review',
          openT ? `${openT} open step${openT > 1 ? 's' : ''}` : null, g.target ? 'Target ' + ui.relDay(g.target) : null].filter(Boolean).join(' · '), clamp: false, chevron: true, onclick: () => ctx.go(g.id) }),
        h('div.row', steps[g.id])]));
    });
    p.content.append(h('div.section', h('button.btn', { onclick: () => {
      let n = 0;
      act.forEach(g => {
        const t = steps[g.id].value.trim();
        if (t) { tasksCol.addLocal({ title: t, done: false, flagged: false, due: ui.dayKey(), goal: g.id }); n++; }
        goals.update(g.id, { reviews: [...(g.reviews || []), { at: Date.now(), pct: pct(g), note: t }].slice(-52) });
      });
      ui.haptic('success'); ui.toast(n ? `Review saved · ${n} step${n > 1 ? 's' : ''} added to Today` : 'Review saved'); ctx.go();
    } }, 'Finish Review')));
  }
  function edit(g = {}) {
    const title = ui.input(g.title, { placeholder: 'Goal' });
    const why = ui.textarea(g.why, { placeholder: 'Why does this matter?', rows: 3 });
    const area = h('select', AREAS.map(a => h('option', { value: a }, a))); area.value = g.area || 'Personal';
    const target = ui.input(g.target || '', { type: 'date', right: true });
    const prog = h('input', { type: 'range', min: 0, max: 100, step: 5, value: g.progress || 0, style: { flex: 1 } });
    const s = ui.sheet({ title: g.id ? 'Edit Goal' : 'New Goal', done: g.id ? 'Save' : 'Add', onDone: () => {
      const data = { title: title.value.trim(), why: why.value.trim(), area: area.value, target: target.value || null, progress: +prog.value };
      if (!data.title) { ui.toast('Name your goal'); return false; }
      if (g.id) goals.update(g.id, data); else ctx.go(goals.addLocal({ ...data, milestones: [], status: 'active' }));
    } });
    s.body.append(h('div', { style: { height: '8px' } }), ui.section(null, [h('div.row', title), h('div.row', why)]),
      ui.section(null, [ui.field('Area', area), ui.field('Target date', target), ui.field('Progress', prog)], 'Progress follows milestones automatically once you add some.'),
      g.id ? ui.section(null, [ui.row({ title: 'Delete Goal', danger: true, onclick: async () => { if (await ui.confirmDelete('this goal')) { goals.remove(g.id); s.close(); ctx.go(); } } })]) : null);
  }
  function route(path) { path[0] === 'review' ? (loaded ? review() : (openId = 'review')) : path[0] ? detail(path[0]) : list_(); }
  route(ctx.path);
  return { route, unmount: () => { unsub(); unT(); unH(); unM(); } };
}
