// Habits: habits { name, color, log: { 'YYYY-MM-DD': true }, archived }
const COLORS = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#30b0c7', '#007aff', '#5856d6', '#af52de'];
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const habits = db.col('habits');
  let all = [];
  const unsub = habits.watch(list => { all = list.filter(x => !x.archived); render(); }, { order: 'createdAt', dir: 'asc' });
  const streak = hb => { let n = 0, d = new Date(); if (!hb.log?.[ui.dayKey(d)]) d = ui.addDays(d, -1); while (hb.log?.[ui.dayKey(d)]) { n++; d = ui.addDays(d, -1); } return n; };

  function render() {
    const p = ui.page(el, { title: 'Habits', actions: [{ icon: 'plus', aria: 'New habit', onclick: () => edit() }] });
    const today = ui.dayKey();
    const done = all.filter(x => x.log?.[today]).length;
    p.content.append(h('div.stat-grid', [
      h('div.stat', [h('div.k', 'Today'), h('div.v', [String(done), h('small', ` / ${all.length}`)])]),
      h('div.stat', [h('div.k', 'Best streak'), h('div.v', [String(Math.max(0, ...all.map(streak))), h('small', ' days')])])]));
    if (!all.length) { p.content.append(ui.empty('No habits yet', 'Tap + to add something you want to do every day.')); return; }
    const days = [...Array(7)].map((_, i) => ui.addDays(new Date(), i - 6));
    const header = h('div.row', { style: { paddingTop: '6px', paddingBottom: '6px' } }, [h('div.main'), h('div', { style: { display: 'flex', gap: '6px' } }, days.map(d => h('span', { style: { width: '26px', textAlign: 'center', fontSize: '11px', color: 'var(--label2)', fontWeight: 600 } }, d.toLocaleDateString(undefined, { weekday: 'narrow' }))))]);
    p.content.append(ui.section('Last 7 days', [header, ...all.map(hb => {
      const dots = h('div', { style: { display: 'flex', gap: '6px' } }, days.map(d => {
        const k = ui.dayKey(d), on = !!hb.log?.[k];
        return h('button', { 'aria-label': `${hb.name} ${k}`, onclick: e => { e.stopPropagation(); navigator.vibrate?.(8); habits.update(hb.id, { ['log.' + k]: !on }); },
          style: { width: '26px', height: '26px', borderRadius: '13px', background: on ? hb.color : 'var(--fill)', border: k === today && !on ? `2px solid ${hb.color}` : '0' } });
      }));
      const s = streak(hb);
      return ui.row({ title: hb.name, sub: s ? `${s}-day streak` : 'Start today', right: dots, onclick: () => edit(hb) });
    })]));
  }
  function edit(hb = {}) {
    const name = ui.input(hb.name, { placeholder: 'e.g. Read 10 pages' });
    let color = hb.color || COLORS[all.length % COLORS.length];
    const sw = h('div', { style: { display: 'flex', gap: '10px', padding: '12px 16px', flexWrap: 'wrap' } });
    const draw = () => { sw.innerHTML = ''; COLORS.forEach(c => sw.append(h('button', { onclick: () => { color = c; draw(); }, style: { width: '34px', height: '34px', borderRadius: '17px', background: c, outline: c === color ? '3px solid var(--label2)' : 'none', outlineOffset: '2px' } }))); };
    draw();
    const s = ui.sheet({ title: hb.id ? 'Edit Habit' : 'New Habit', done: hb.id ? 'Save' : 'Add', short: true, onDone: () => {
      if (!name.value.trim()) { ui.toast('Name your habit'); return false; }
      hb.id ? habits.update(hb.id, { name: name.value.trim(), color }) : habits.addLocal({ name: name.value.trim(), color, log: {}, archived: false });
    } });
    s.body.append(ui.section(null, [h('div.row', name)]), ui.section('Color', [sw]),
      hb.id ? ui.section(null, [ui.row({ title: 'Archive Habit', danger: true, onclick: () => { habits.update(hb.id, { archived: true }); s.close(); } })], 'Archived habits keep their history.') : null);
    if (!hb.id) setTimeout(() => name.focus(), 350);
  }
  return { unmount: unsub };
}
