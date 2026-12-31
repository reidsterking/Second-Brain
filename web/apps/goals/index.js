// Goals: goals { title, why, area, target: 'YYYY-MM-DD', progress 0-100, milestones: [{text, done}], status: 'active'|'done' }
const AREAS = ['Health', 'Career', 'Money', 'Relationships', 'Learning', 'Personal'];
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const goals = db.col('goals');
  let all = [], openId = ctx.path[0] || null, tab = 'active', loaded = false;
  const unsub = goals.watch(list => { all = list; loaded = true; openId ? detail(openId) : list_(); }, { order: 'createdAt', dir: 'asc' });
  const pct = g => g.milestones?.length ? Math.round(100 * g.milestones.filter(m => m.done).length / g.milestones.length) : (g.progress || 0);

  function list_() {
    openId = null;
    const p = ui.page(el, { title: 'Goals', actions: [{ icon: 'plus', aria: 'New goal', onclick: () => edit() }] });
    p.content.append(ui.segmented([['active', 'Active'], ['done', 'Achieved']], tab, v => { tab = v; list_(); }));
    const xs = all.filter(g => (g.status || 'active') === tab);
    if (!xs.length) { p.content.append(ui.empty(tab === 'active' ? 'No active goals' : 'Nothing achieved yet', tab === 'active' ? 'Tap + to set your first goal.' : 'Finished goals land here.')); return; }
    const groups = {};
    xs.forEach(g => (groups[g.area || 'Personal'] ||= []).push(g));
    for (const [area, gs] of Object.entries(groups)) p.content.append(ui.section(area, gs.map(g => {
      const r = ui.row({ title: g.title, sub: g.target ? 'By ' + ui.relDay(g.target) : (g.why || ''), detail: pct(g) + '%', chevron: true, onclick: () => ctx.go(g.id) });
      r.querySelector('.main').append(h('div.progress', { style: { marginTop: '8px' } }, h('i', { style: { width: pct(g) + '%', background: pct(g) >= 100 ? 'var(--green)' : 'var(--orange)' } })));
      return r;
    })));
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
      h('div.row', add)], ms.length ? null : 'No milestones? Progress is set manually in Edit.'));
    p.content.append(ui.section(null, [g.status === 'done'
      ? ui.row({ title: 'Mark as Active', tint: true, onclick: () => goals.update(id, { status: 'active' }) })
      : ui.row({ title: 'Mark as Achieved', tint: true, onclick: () => { goals.update(id, { status: 'done', doneAt: Date.now() }); ui.toast('Goal achieved'); } })]));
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
  function route(path) { path[0] ? detail(path[0]) : list_(); }
  route(ctx.path);
  return { route, unmount: unsub };
}
