// Journal: one entry per day (doc id = YYYY-MM-DD). Data: journal { day, mood: 1-5, body, grateful: [..3] }
const MOODS = [[5, 'Great', '#34c759'], [4, 'Good', '#30b0c7'], [3, 'Okay', '#ffcc00'], [2, 'Low', '#ff9500'], [1, 'Rough', '#ff3b30']];
const PROMPTS = ['What is on your mind?', 'What went well today?', 'What did you learn?', 'What would make tomorrow great?', 'What are you avoiding?', 'Who made your day better?', 'What drained your energy?'];
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const journal = db.col('journal');
  let all = [], editing = null;
  const unsub = journal.watch(list => { all = list; if (!editing) list_(); }, { order: 'day' });

  function list_() {
    editing = null;
    const p = ui.page(el, { title: 'Journal', subtitle: streakText() });
    const today = ui.dayKey();
    const has = all.find(e => e.id === today);
    p.content.append(h('div.section', h('button.btn', { onclick: () => ctx.go(today) }, has ? 'Continue Today’s Entry' : 'Write Today’s Entry')));
    if (!all.length) { p.content.append(ui.empty('Your journal is empty', 'A few lines a day adds up.')); return; }
    const byMonth = {};
    all.forEach(e => (byMonth[e.day.slice(0, 7)] ||= []).push(e));
    for (const [m, xs] of Object.entries(byMonth)) {
      const label = ui.parseDay(m + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      p.content.append(ui.section(label, xs.map(e => {
        const mood = MOODS.find(x => x[0] === e.mood);
        return ui.row({ left: h('span', { style: { width: '12px', height: '12px', borderRadius: '6px', background: mood ? mood[2] : 'var(--fill2)', flex: 'none' } }),
          title: ui.relDay(e.day), sub: (e.body || '').slice(0, 140) || 'No text', onclick: () => ctx.go(e.day), chevron: true });
      })));
    }
  }
  function streakText() {
    const days = new Set(all.map(e => e.day)); let n = 0, d = new Date();
    if (!days.has(ui.dayKey(d))) d = ui.addDays(d, -1);
    while (days.has(ui.dayKey(d))) { n++; d = ui.addDays(d, -1); }
    return `${all.length} entries · ${n}-day streak`;
  }
  async function open(day) {
    editing = day;
    const e = all.find(x => x.id === day) || (await journal.get(day)) || { day, mood: null, body: '', grateful: ['', '', ''] };
    const p = ui.page(el, { title: ui.relDay(day), back: () => ctx.go(), backLabel: 'Journal', large: false, actions: e.id ? [{ icon: 'trash', aria: 'Delete', onclick: async () => { if (await ui.confirmDelete('this entry')) { save.cancel(); flush = null; editing = null; journal.remove(day); ctx.go(); } } }] : [] });
    let mood = e.mood;
    const save = ui.debounce(() => journal.set(day, { day, mood, body: body.value, grateful: g.map(x => x.value) }), 600);
    const moodRow = h('div', { style: { display: 'flex', gap: '6px', padding: '10px 12px' } });
    const drawMood = () => { moodRow.innerHTML = ''; MOODS.slice().reverse().forEach(([v, label, c]) => moodRow.append(h('button', { onclick: () => { mood = v; drawMood(); save(); },
      style: { flex: 1, padding: '10px 0', borderRadius: '10px', fontSize: '13px', fontWeight: 600, background: mood === v ? c : 'var(--fill)', color: mood === v ? '#fff' : 'var(--label)' } }, label))); };
    drawMood();
    const prompt = PROMPTS[ui.parseDay(day).getDate() % PROMPTS.length];
    const body = h('textarea.editor', { value: e.body || '', placeholder: prompt, style: { minHeight: '40vh', padding: '12px 16px' } });
    body.oninput = save;
    const g = [0, 1, 2].map(i => { const x = ui.input((e.grateful || [])[i], { placeholder: `${i + 1}.` }); x.oninput = save; return x; });
    p.content.append(h('div.large-title', { style: { fontSize: '28px' } }, ui.parseDay(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
      ui.section('Mood', [moodRow]), ui.section('Entry', [body]), ui.section('Grateful for', g.map(x => h('div.row', x))));
    return () => save.flush();
  }
  let flush = null;
  async function route(path) { flush?.(); flush = null; if (path[0]) flush = await open(path[0]); else list_(); }
  route(ctx.path);
  return { route, unmount: () => { flush?.(); unsub(); } };
}
