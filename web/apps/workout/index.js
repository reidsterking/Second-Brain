// Workout log. Data: workouts { day, name, exercises: [{ name, sets: [{ reps, weight }] }], notes }
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const workouts = db.col('workouts');
  let all = [], editing = null;
  const unsub = workouts.watch(list => { all = list; if (!editing) home(); }, { order: 'createdAt' });
  const vol = w => (w.exercises || []).reduce((s, e) => s + e.sets.reduce((a, x) => a + (+x.reps || 0) * (+x.weight || 0), 0), 0);
  const knownExercises = () => [...new Set(all.flatMap(w => (w.exercises || []).map(e => e.name)).filter(Boolean))].sort();

  function home() {
    editing = null;
    const p = ui.page(el, { title: 'Workout' });
    const weekAgo = ui.dayKey(ui.addDays(new Date(), -6));
    const week = all.filter(w => w.day >= weekAgo);
    p.content.append(h('div.stat-grid', [
      h('div.stat', [h('div.k', 'This week'), h('div.v', [String(week.length), h('small', ' workouts')])]),
      h('div.stat', [h('div.k', 'Week volume'), h('div.v', [Math.round(week.reduce((s, w) => s + vol(w), 0)).toLocaleString(), h('small', ' lb')])])]),
      h('div.section', h('button.btn', { style: { background: 'var(--green)' }, onclick: start }, 'Start Workout')));
    if (!all.length) { p.content.append(ui.empty('No workouts yet', 'Start one and log sets as you go.')); return; }
    p.content.append(ui.section('History', all.slice(0, 60).map(w => ui.row({ title: w.name || 'Workout', sub: `${(w.exercises || []).length} exercises · ${Math.round(vol(w)).toLocaleString()} lb`, detail: ui.relDay(w.day), chevron: true, onclick: () => ctx.go(w.id) }))));
    const prs = {};
    all.forEach(w => (w.exercises || []).forEach(e => e.sets.forEach(s => { if (+s.weight > (prs[e.name]?.weight || 0)) prs[e.name] = { weight: +s.weight, reps: s.reps, day: w.day }; })));
    const keys = Object.keys(prs).filter(Boolean).sort();
    if (keys.length) p.content.append(ui.section('Personal records', keys.map(k => ui.row({ title: k, detail: `${prs[k].weight} lb × ${prs[k].reps}` }))));
  }
  function start() {
    const id = workouts.addLocal({ day: ui.dayKey(), name: ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full Body'][new Date().getDay() % 6] + ' Day', exercises: [], notes: '' });
    ctx.go(id);
  }
  async function open(id) {
    const w0 = all.find(x => x.id === id) || await workouts.get(id);
    if (!w0) { ctx.go(); return; }
    const w = JSON.parse(JSON.stringify(w0)); editing = id;
    const save = ui.debounce(() => workouts.update(id, { name: w.name, day: w.day, exercises: w.exercises, notes: w.notes }), 500);
    const p = ui.page(el, { title: w.name, back: () => ctx.go(), backLabel: 'Workout', large: false, actions: [{ icon: 'trash', aria: 'Delete', onclick: async () => { if (await ui.confirmDelete('this workout')) { save.cancel(); flush = null; editing = null; workouts.remove(id); ctx.go(); } } }] });
    const name = h('input.title-input', { value: w.name }); name.oninput = () => { w.name = name.value; save(); };
    const day = ui.input(w.day, { type: 'date', right: true }); day.onchange = () => { w.day = day.value; save(); };
    const host = h('div');
    const dl = h('datalist', { id: 'ex-list' }, knownExercises().map(n => h('option', { value: n })));
    const draw = () => {
      host.innerHTML = '';
      w.exercises.forEach((ex, i) => {
        const nm = ui.input(ex.name, { placeholder: 'Exercise', list: 'ex-list', style: 'font-weight:600' }); nm.setAttribute('list', 'ex-list');
        nm.oninput = () => { ex.name = nm.value; save(); };
        const prev = all.find(x => x.id !== id && (x.exercises || []).some(e => e.name === ex.name));
        const prevSets = prev?.exercises.find(e => e.name === ex.name)?.sets;
        const rows = ex.sets.map((s, j) => {
          const reps = h('input.inline', { type: 'number', inputmode: 'numeric', value: s.reps ?? '', placeholder: prevSets?.[j]?.reps ?? 'reps', style: 'text-align:center' });
          const wt = h('input.inline', { type: 'number', inputmode: 'decimal', value: s.weight ?? '', placeholder: prevSets?.[j]?.weight ?? 'lb', style: 'text-align:center' });
          reps.oninput = () => { s.reps = reps.value; save(); }; wt.oninput = () => { s.weight = wt.value; save(); };
          return h('div.row', [h('span', { style: { color: 'var(--label2)', width: '44px' } }, 'Set ' + (j + 1)), wt, h('span', { style: { color: 'var(--label3)' } }, '×'), reps,
            h('button', { style: { color: 'var(--label3)', fontSize: '20px', padding: '0 4px' }, 'aria-label': 'Remove set', onclick: () => { ex.sets.splice(j, 1); save(); draw(); } }, '−')]);
        });
        host.append(ui.section(null, [h('div.row', [nm, h('button.nav-btn', { style: { color: 'var(--red)', fontSize: '15px' }, onclick: async () => { if (await ui.confirmDelete('this exercise')) { w.exercises.splice(i, 1); save(); draw(); } } }, 'Remove')]),
          ...rows, ui.row({ title: '+ Add Set', tint: true, onclick: () => { const l = ex.sets[ex.sets.length - 1]; ex.sets.push({ reps: l?.reps ?? '', weight: l?.weight ?? '' }); save(); draw(); } })],
          prevSets ? `Last time: ${prevSets.map(s => `${s.weight || 0}×${s.reps || 0}`).join(', ')}` : null));
      });
      host.append(h('div.section', h('button.btn.secondary', { onclick: () => { w.exercises.push({ name: '', sets: [{ reps: '', weight: '' }] }); save(); draw(); } }, 'Add Exercise')));
    };
    const notes = ui.textarea(w.notes, { placeholder: 'Notes', rows: 2 }); notes.oninput = () => { w.notes = notes.value; save(); };
    p.content.append(dl, name, ui.section(null, [ui.field('Date', day)]), host, ui.section('Notes', [h('div.row', notes)]));
    draw();
    return () => save.flush();
  }
  let flush = null;
  async function route(path) { flush?.(); flush = null; if (path[0]) flush = await open(path[0]); else home(); }
  route(ctx.path);
  return { route, unmount: () => { flush?.(); unsub(); } };
}
