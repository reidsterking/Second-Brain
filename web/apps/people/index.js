// People: the folks in your life, what you know about them, birthdays and keeping in touch.
// Data: people { name, relation, birthday?: 'MM-DD' | 'YYYY-MM-DD', notes, facts: [{ text, at }], lastContact?: ms, every?: days }
const COLORS = ['#a2845e', '#ff2d55', '#ff9500', '#30b0c7', '#34c759', '#00a5a8', '#007aff', '#a2845e'];
const EVERY = [[0, 'Never'], [7, 'Every Week'], [14, 'Every 2 Weeks'], [30, 'Every Month'], [90, 'Every 3 Months']];

export const nextBirthday = (b, from = new Date()) => {
  if (!b) return null;
  const [m, d] = b.slice(-5).split('-').map(Number);
  const t = new Date(from); t.setHours(0, 0, 0, 0);
  let x = new Date(t.getFullYear(), m - 1, d);
  if (x < t) x = new Date(t.getFullYear() + 1, m - 1, d);
  return { date: x, days: Math.round((x - t) / 864e5), turns: b.length === 10 ? x.getFullYear() - +b.slice(0, 4) : null };
};

export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const people = db.col('people');
  let all = [], q = '', at = ctx.path[0] || '', loaded = false;
  const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  const color = p => COLORS[[...p.name].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  const avatar = (p, size = 40) => h('span', { 'aria-hidden': 'true', style: { width: size + 'px', height: size + 'px', borderRadius: size / 2 + 'px', flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: '600', fontSize: size * .38 + 'px', background: `linear-gradient(160deg, ${color(p)}, color-mix(in srgb, ${color(p)} 70%, #000))` } }, initials(p.name));
  const overdue = p => p.every && (Date.now() - (p.lastContact || p.createdAt || 0)) / 864e5 >= p.every;
  const bdayText = nb => nb.days === 0 ? 'Today' : nb.days === 1 ? 'Tomorrow' : nb.days < 7 ? nb.date.toLocaleDateString(undefined, { weekday: 'long' }) : nb.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const unsub = people.watch(list => { all = list.sort((a, b) => a.name.localeCompare(b.name)); if (!at) home(); else detail(at, true); if (!loaded) { loaded = true; consumeCapture(); } }, { order: null });

  function home() {
    const p = ui.page(el, { title: 'People', actions: [{ icon: 'plus', aria: 'New person', onclick: () => edit() }] });
    const search = h('input', { type: 'search', placeholder: 'Search', value: q, 'aria-label': 'Search people', style: { width: '100%', height: '36px', borderRadius: '10px', border: '0', background: 'var(--fill-2)', padding: '0 12px', font: 'inherit', color: 'var(--label)' } });
    const list = h('div');
    search.addEventListener('input', () => { q = search.value; draw(); });
    p.content.append(h('div.section', search), list);
    function draw() {
      list.innerHTML = '';
      if (!all.length) { list.append(ui.empty('No one here yet', 'Add the people you care about. Brain remembers birthdays, the little things they tell you, and when you last caught up.', 'person')); return; }
      const shown = all.filter(x => !q || (x.name + ' ' + (x.relation || '') + ' ' + (x.notes || '') + ' ' + (x.facts || []).map(f => f.text).join(' ')).toLowerCase().includes(q.toLowerCase()));
      if (!q) {
        const soon = all.map(x => ({ x, nb: nextBirthday(x.birthday) })).filter(o => o.nb && o.nb.days <= 30).sort((a, b) => a.nb.days - b.nb.days);
        if (soon.length) list.append(ui.section('Birthdays Soon', soon.map(({ x, nb }) => ui.row({ left: avatar(x), title: x.name, sub: nb.turns ? `Turns ${nb.turns}` : null, detail: bdayText(nb), tint: nb.days <= 1 ? 'var(--pink)' : null, chevron: true, onclick: () => ctx.go(x.id) }))));
        const due = all.filter(overdue);
        if (due.length) list.append(ui.section('Reach Out', due.map(x => ui.row({ left: avatar(x), title: x.name, sub: x.lastContact ? `Last talked ${ui.ago(x.lastContact)}` : 'No catch-up logged yet', chevron: true, onclick: () => ctx.go(x.id) })), 'You asked Brain to nudge you to keep in touch with these people.'));
      }
      list.append(ui.section(q ? `${shown.length} Result${shown.length === 1 ? '' : 's'}` : 'Everyone', shown.map(x => ui.row({ left: avatar(x), title: x.name, sub: x.relation || null, chevron: true, onclick: () => ctx.go(x.id) }))));
    }
    draw();
  }

  function detail(id, refresh) {
    const x = all.find(p => p.id === id);
    if (!x) { if (all.length) ctx.go(); return; }
    const p = ui.page(el, { title: x.name, large: false, back: () => ctx.go(), backLabel: 'People', actions: [{ icon: 'edit', aria: 'Edit', onclick: () => edit(x) }] });
    const nb = nextBirthday(x.birthday);
    p.content.append(h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', padding: '4px 16px 20px' } }, [
      avatar(x, 88), h('div', { style: { font: '700 1.5rem/1.2 var(--font)' } }, x.name), x.relation ? h('div', { style: { color: 'var(--label-2)' } }, x.relation) : null,
      h('div', { style: { display: 'flex', gap: '10px', marginTop: '8px' } }, [
        h('button.btn', { style: { width: 'auto', padding: '0 18px', minHeight: '40px', fontSize: '.9375rem', background: 'var(--orange)' }, onclick: () => { people.update(x.id, { lastContact: Date.now() }); ui.haptic('success'); ui.toast('Logged a catch-up'); } }, 'We Talked Today'),
        h('button.btn.secondary', { style: { width: 'auto', padding: '0 18px', minHeight: '40px', fontSize: '.9375rem' }, onclick: () => addFact(x) }, 'Add a Detail')])]));
    const info = [];
    if (nb) info.push(ui.row({ left: ui.glyph('#ff2d55', 'heart'), title: 'Birthday', detail: `${nb.date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}${nb.turns ? ` · turns ${nb.turns}` : ''}`, sub: nb.days ? `In ${nb.days} day${nb.days === 1 ? '' : 's'}` : 'Today!' }));
    info.push(ui.row({ left: ui.glyph('#ff9500', 'clock'), title: 'Last Talked', detail: x.lastContact ? ui.ago(x.lastContact) : 'Not yet' }));
    info.push(ui.row({ left: ui.glyph('#ff9500', 'bell'), title: 'Keep in Touch', detail: (EVERY.find(e => e[0] === (x.every || 0)) || EVERY[0])[1], chevron: true, onclick: () => edit(x) }));
    p.content.append(ui.section(null, info));
    const facts = (x.facts || []).slice().sort((a, b) => b.at - a.at);
    p.content.append(ui.section('Things to Remember', facts.length ? facts.map(f => {
      const r = ui.row({ title: f.text, sub: new Date(f.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }), clamp: false });
      ui.swipe(r, [{ label: 'Delete', color: 'var(--red)', onclick: () => { const before = x.facts; people.update(x.id, { facts: before.filter(y => y !== f) }); ui.toast('Deleted', { action: 'Undo', onAction: () => people.update(x.id, { facts: before }) }); } }]);
      return r;
    }) : [ui.row({ title: 'Nothing yet', sub: 'Kids’ names, favorite foods, what they’re going through. Add it here so you remember next time.', clamp: false })], null, { action: { label: 'Add', onclick: () => addFact(x) } }));
    if (x.notes) p.content.append(ui.section('Notes', [ui.row({ title: x.notes, clamp: false })]));
  }

  function addFact(x, text = '') {
    const s = ui.sheet({ title: `About ${x.name.split(' ')[0]}`, short: true, done: 'Save', onDone: () => {
      const v = ta.value.trim(); if (!v) return;
      people.update(x.id, { facts: [...(x.facts || []), { text: v, at: Date.now() }] }); ui.toast('Saved');
    } });
    const ta = h('textarea.field-big', { rows: 3, placeholder: 'e.g. Starting a new job at the hospital in March', value: text });
    s.body.append(h('div.section', ta)); setTimeout(() => ta.focus(), 350);
  }

  function edit(x) {
    const isNew = !x; x = x || { name: '', relation: '', birthday: '', notes: '', every: 0 };
    const name = ui.input(x.name, { placeholder: 'Name', right: true, autocapitalize: 'words' });
    const rel = ui.input(x.relation, { placeholder: 'Friend, Mom, Coworker', right: true });
    const bday = h('input.inline.right', { type: 'date', value: x.birthday && x.birthday.length === 10 ? x.birthday : x.birthday ? `2000-${x.birthday}` : '' });
    const year = h('input', { type: 'checkbox', checked: !x.birthday || x.birthday.length === 10 });
    const every = h('select', { 'aria-label': 'Keep in touch' }, EVERY.map(([v, l]) => h('option', { value: v }, l))); every.value = x.every || 0;
    const notes = ui.textarea(x.notes, { placeholder: 'Notes', rows: 3 });
    const s = ui.sheet({ title: isNew ? 'New Person' : 'Edit', done: isNew ? 'Add' : 'Save', onDone: () => {
      const n = name.value.trim(); if (!n) return false;
      const b = bday.value ? (year.checked && !bday.value.startsWith('2000-') ? bday.value : bday.value.slice(5)) : '';
      const data = { name: n, relation: rel.value.trim(), birthday: b, notes: notes.value.trim(), every: +every.value };
      if (isNew) { const cap = sessionStorage.getItem('people.capture'); sessionStorage.removeItem('people.capture'); const id = people.addLocal({ ...data, facts: cap ? [{ text: cap, at: Date.now() }] : [] }); setTimeout(() => ctx.go(id), 50); } else people.update(x.id, data);
    } });
    s.body.append(ui.section(null, [ui.field('Name', name), ui.field('Relation', rel)]),
      ui.section(null, [ui.field('Birthday', bday), ui.row({ title: 'I know the year', right: h('span', [year]) }), ui.field('Keep in Touch', every)], 'Brain sends a reminder the day before a birthday and nudges you when it’s been a while.'),
      ui.section('Notes', [h('div.row', notes)]),
      isNew ? null : h('div.section', h('button.btn.destructive', { onclick: async () => { if (await ui.confirmDelete(x.name)) { s.close(); people.remove(x.id); ctx.go(); } } }, 'Delete Person')));
    if (isNew) setTimeout(() => name.focus(), 350);
  }

  // Inbox handoff: "Sam's daughter starts college in the fall" -> pick who, then it becomes a detail.
  function consumeCapture() {
    const text = sessionStorage.getItem('people.capture'); if (!text) return;
    sessionStorage.removeItem('people.capture');
    const guess = all.find(x => text.toLowerCase().includes(x.name.split(' ')[0].toLowerCase()));
    if (guess) { addFact(guess, text); return; }
    const s = ui.sheet({ title: 'Who is this about?', medium: true });
    s.body.append(h('div.section', h('div.card', { style: { color: 'var(--label-2)' } }, text)),
      ui.section(null, [ui.row({ left: ui.glyph('#ff9500', 'plus'), title: 'New Person', tint: 'var(--blue)', onclick: () => { s.close(); sessionStorage.setItem('people.capture', text); setTimeout(() => edit(), 300); } }),
        ...all.map(x => ui.row({ left: avatar(x, 32), title: x.name, onclick: () => { s.close(); setTimeout(() => addFact(x, text), 300); } }))]));
  }

  function route(path) { at = path[0] || ''; if (at) detail(at); else home(); if (loaded) consumeCapture(); }
  route(ctx.path);
  return { route, unmount: unsub };
}
