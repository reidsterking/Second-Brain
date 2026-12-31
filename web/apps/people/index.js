// People: the folks in your life, what you know about them, birthdays and keeping in touch.
// Data: people { name, relation, birthday?: 'MM-DD' | 'YYYY-MM-DD', notes, facts: [{ text, at }], lastContact?: ms, every?: days,
//                phone?, email?, contactId?, gifts?: [{ text, at, given? }] }
// Not a copy of Contacts: it's what Contacts can't do. Import from Contacts, then call or text in one tap.
const COLORS = ['#a2845e', '#ff2d55', '#ff9500', '#30b0c7', '#34c759', '#00a5a8', '#007aff', '#a2845e'];
const EVERY = [[0, 'Never'], [7, 'Every Week'], [14, 'Every 2 Weeks'], [30, 'Every Month'], [90, 'Every 3 Months']];

import { bdayIn } from '/core/progress.js';
export const nextBirthday = (b, from = new Date()) => {
  if (!b) return null;
  const t = new Date(from); t.setHours(0, 0, 0, 0);
  let x = bdayIn(b, t.getFullYear());
  if (x < t) x = bdayIn(b, t.getFullYear() + 1);
  return { date: x, days: Math.round((x - t) / 864e5), turns: b.length === 10 ? x.getFullYear() - +b.slice(0, 4) : null };
};

export function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const people = db.col('people');
  let seeT, seeing = [];   // calendar events in the next 2 days that mention someone
  const first = n => n.split(/\s+/)[0];
  async function loadSeeing() {
    try {
      if (!(await native.has('calendar')) || !(await native.calendar.status())) return;
      const now = new Date(), evs = await native.calendar.events(now, new Date(+now + 2 * 864e5));
      seeing = [];
      for (const e of evs) for (const x of all) { const f = first(x.name); if (f.length >= 3 && new RegExp(`\\b${f.replace(/[.*+?^${}()|[\]\\]/g, '')}\\b`, 'i').test(e.title)) seeing.push({ x, e }); }
      if (!at) home(); else detail(at, true);
    } catch {}
  }
  async function importContacts() {
    if (!(await native.has('contacts'))) { ui.toast('Importing works in the Brain iPhone app. Update it from your Mac.', { icon: 'info', color: 'var(--orange)' }); return; }
    const picked = await native.contacts.pick().catch(() => []);
    let n = 0;
    for (const c of picked || []) {
      if (!c.name) continue;
      const ex = all.find(x => (c.id && x.contactId === c.id) || x.name.toLowerCase() === c.name.toLowerCase());
      const data = { contactId: c.id, ...(c.phones?.[0] ? { phone: c.phones[0] } : {}), ...(c.emails?.[0] ? { email: c.emails[0] } : {}), ...(c.birthday ? { birthday: c.birthday } : {}) };
      if (ex) { people.update(ex.id, Object.fromEntries(Object.entries(data).filter(([k]) => !ex[k]))); continue; }
      people.addLocal({ name: c.name, relation: '', notes: '', facts: [], every: 0, ...data }); n++;
    }
    if (picked?.length) { ui.haptic('success'); ui.toast(n ? `Added ${n} ${n === 1 ? 'person' : 'people'} from Contacts` : 'Updated from Contacts'); }
  }
  const digits = ph => String(ph || '').replace(/[^\d+]/g, '');
  function reach(x, kind) {
    const d = digits(x.phone); if (!d) return;
    location.href = kind === 'call' ? `tel:${d}` : kind === 'text' ? `sms:${d}` : `facetime:${d}`;
    const before = x.lastContact;
    people.update(x.id, { lastContact: Date.now() });
    ui.toast('Logged a catch-up', { action: 'Undo', onAction: () => people.update(x.id, { lastContact: before || null }) });
  }
  let all = [], q = '', at = ctx.path[0] || '', loaded = false;
  const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  const color = p => COLORS[[...p.name].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
  const avatar = (p, size = 40) => h('span', { 'aria-hidden': 'true', style: { width: size + 'px', height: size + 'px', borderRadius: size / 2 + 'px', flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: '600', fontSize: size * .38 + 'px', background: `linear-gradient(160deg, ${color(p)}, color-mix(in srgb, ${color(p)} 70%, #000))` } }, initials(p.name));
  const overdue = p => p.every && (Date.now() - (p.lastContact || p.createdAt || 0)) / 864e5 >= p.every;
  const bdayText = nb => nb.days === 0 ? 'Today' : nb.days === 1 ? 'Tomorrow' : nb.days < 7 ? nb.date.toLocaleDateString(undefined, { weekday: 'long' }) : nb.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const unsub = people.watch(list => { all = list.sort((a, b) => a.name.localeCompare(b.name)); if (!at) home(); else detail(at, true); if (!loaded) { loaded = true; consumeCapture(); } seeT = clearTimeout(seeT) || setTimeout(loadSeeing, 300); }, { order: null });

  function home() {
    const p = ui.page(el, { title: 'People', actions: [{ icon: 'plus', aria: 'Add people', onclick: e => ui.menu(e.currentTarget, [{ label: 'Add from Contacts', onclick: importContacts }, { label: 'New Person', onclick: () => edit() }]) }] });
    const search = h('input', { type: 'search', placeholder: 'Search', value: q, 'aria-label': 'Search people', style: { width: '100%', height: '36px', borderRadius: '10px', border: '0', background: 'var(--fill-2)', padding: '0 12px', font: 'inherit', color: 'var(--label)' } });
    const list = h('div');
    search.addEventListener('input', () => { q = search.value; draw(); });
    p.content.append(h('div.section', search), list);
    function draw() {
      list.innerHTML = '';
      if (!all.length) { list.append(ui.empty('No one here yet', 'Bring in the people you care about from Contacts. Brain remembers birthdays, gift ideas, the little things they tell you, and when you last caught up.', 'person'), h('div.section', h('button.btn', { onclick: importContacts }, 'Add from Contacts'))); return; }
      const shown = all.filter(x => !q || (x.name + ' ' + (x.relation || '') + ' ' + (x.notes || '') + ' ' + (x.facts || []).map(f => f.text).join(' ')).toLowerCase().includes(q.toLowerCase()));
      if (!q) {
        if (seeing.length) list.append(ui.section('Seeing Soon', seeing.map(({ x, e }) => ui.row({ left: avatar(x), title: x.name, sub: `${e.title} · ${ui.relDay(ui.dayKey(new Date(e.start)))}${e.allDay ? '' : ' ' + ui.timeStr(e.start)}`, chevron: true, onclick: () => ctx.go(x.id) })), 'From your calendar. Tap to see what to ask about.'));
        const soon = all.map(x => ({ x, nb: nextBirthday(x.birthday) })).filter(o => o.nb && o.nb.days <= 30).sort((a, b) => a.nb.days - b.nb.days);
        if (soon.length) list.append(ui.section('Birthdays Soon', soon.map(({ x, nb }) => ui.row({ left: avatar(x), title: x.name, sub: nb.turns ? `Turns ${nb.turns}` : null, detail: bdayText(nb), tint: nb.days <= 1 ? 'var(--pink)' : null, chevron: true, onclick: () => ctx.go(x.id) }))));
        const due = all.filter(overdue);
        if (due.length) list.append(ui.section('Reach Out', due.map(x => ui.row({ left: avatar(x), title: x.name, sub: x.lastContact ? `Last talked ${ui.ago(x.lastContact)}` : 'No catch-up logged yet', chevron: true, onclick: () => ctx.go(x.id) })), 'You asked Brain to nudge you to keep in touch with these people.'));
      }
      list.append(ui.section(q ? `${shown.length} Result${shown.length === 1 ? '' : 's'}` : 'Everyone', shown.map(x => ui.row({ left: avatar(x), title: x.name, sub: [x.relation, x.lastContact ? `Talked ${ui.ago(x.lastContact)}` : null].filter(Boolean).join(' · ') || null, chevron: true, onclick: () => ctx.go(x.id) }))));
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
      x.phone ? h('div', { style: { display: 'flex', gap: '10px', marginTop: '10px' } }, [['call', 'phone', 'Call'], ['text', 'message', 'Message'], ['facetime', 'video', 'FaceTime']].map(([k, ic, l]) =>
        h('button', { onclick: () => reach(x, k), style: { width: '84px', padding: '10px 0 8px', borderRadius: '14px', background: 'var(--bg-cell)', color: 'var(--tint)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', fontSize: '.75rem', fontWeight: '500' } },
          [h('span', { html: ui.icons[ic], style: { width: '24px', height: '24px', display: 'inline-flex' } }), l]))) : null,
      h('div', { style: { display: 'flex', gap: '10px', marginTop: '8px' } }, [
        h('button.btn', { style: { width: 'auto', padding: '0 18px', minHeight: '40px', fontSize: '.9375rem', background: 'var(--orange)' }, onclick: () => { people.update(x.id, { lastContact: Date.now() }); ui.haptic('success'); ui.toast('Logged a catch-up'); } }, 'We Talked Today'),
        h('button.btn.secondary', { style: { width: 'auto', padding: '0 18px', minHeight: '40px', fontSize: '.9375rem' }, onclick: () => addFact(x) }, 'Add a Detail')])]));
    const meet = seeing.filter(o => o.x.id === x.id);
    if (meet.length) p.content.append(ui.section('Seeing Soon', meet.map(({ e }) => ui.row({ left: ui.glyph('#ff3b30', 'calendar'), title: e.title, sub: `${ui.relDay(ui.dayKey(new Date(e.start)))}${e.allDay ? '' : ' at ' + ui.timeStr(e.start)}` })), 'Glance at the things to remember below before you go.'));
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
    const gifts = (x.gifts || []).slice().sort((a, b) => (a.given ? 1 : 0) - (b.given ? 1 : 0) || b.at - a.at);
    p.content.append(ui.section('Gift Ideas', gifts.length ? gifts.map(g => {
      const r = ui.row({ left: ui.glyph(g.given ? '#8e8e93' : '#ff2d55', 'gift'), title: g.text, sub: g.given ? `Given ${new Date(g.given).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}` : null, clamp: false });
      ui.swipe(r, [
        ...(g.given ? [] : [{ label: 'Given', color: 'var(--green)', onclick: () => people.update(x.id, { gifts: x.gifts.map(y => y === g ? { ...y, given: Date.now() } : y) }) }]),
        { label: 'Delete', color: 'var(--red)', onclick: () => { const before = x.gifts; people.update(x.id, { gifts: before.filter(y => y !== g) }); ui.toast('Deleted', { action: 'Undo', onAction: () => people.update(x.id, { gifts: before }) }); } }]);
      return r;
    }) : [ui.row({ title: 'No ideas yet', sub: nb && nb.days <= 45 ? `Birthday ${nb.days === 0 ? 'today' : nb.days === 1 ? 'tomorrow' : `in ${nb.days} days`}. Jot down ideas as they come up.` : 'When they mention something they want, save it here.', clamp: false })], gifts.length ? 'Swipe left to mark one as given.' : null, { action: { label: 'Add', onclick: () => addGift(x) } }));
    if (x.phone || x.email) p.content.append(ui.section('Contact', [x.phone ? ui.row({ title: 'Phone', detail: x.phone, onclick: () => reach(x, 'call') }) : null, x.email ? ui.row({ title: 'Email', detail: x.email, onclick: () => { location.href = 'mailto:' + x.email; } }) : null].filter(Boolean)));
    if (x.notes) p.content.append(ui.section('Notes', [ui.row({ title: x.notes, clamp: false })]));
  }

  function addGift(x) {
    const s = ui.sheet({ title: `Gift for ${first(x.name)}`, short: true, done: 'Save', onDone: () => {
      const v = ta.value.trim(); if (!v) return;
      people.update(x.id, { gifts: [...(x.gifts || []), { text: v, at: Date.now() }] }); ui.toast('Saved');
    } });
    const ta = h('textarea.field-big', { rows: 2, placeholder: 'e.g. The blue Yeti mug she liked' });
    s.body.append(h('div.section', ta)); setTimeout(() => ta.focus(), 350);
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
    const phone = ui.input(x.phone || '', { placeholder: 'Phone', right: true, type: 'tel', inputmode: 'tel' });
    const bday = h('input.inline.right', { type: 'date', value: x.birthday && x.birthday.length === 10 ? x.birthday : x.birthday ? `2000-${x.birthday}` : '' });
    const year = h('input', { type: 'checkbox', checked: !x.birthday || x.birthday.length === 10 });
    const every = h('select', { 'aria-label': 'Keep in touch' }, EVERY.map(([v, l]) => h('option', { value: v }, l))); every.value = x.every || 0;
    const notes = ui.textarea(x.notes, { placeholder: 'Notes', rows: 3 });
    const s = ui.sheet({ title: isNew ? 'New Person' : 'Edit', done: isNew ? 'Add' : 'Save', onDone: () => {
      const n = name.value.trim(); if (!n) return false;
      const b = bday.value ? (year.checked && !bday.value.startsWith('2000-') ? bday.value : bday.value.slice(5)) : '';
      const data = { name: n, relation: rel.value.trim(), birthday: b, notes: notes.value.trim(), every: +every.value, phone: phone.value.trim() };
      if (isNew) { const cap = sessionStorage.getItem('people.capture'); sessionStorage.removeItem('people.capture'); const id = people.addLocal({ ...data, facts: cap ? [{ text: cap, at: Date.now() }] : [] }); setTimeout(() => ctx.go(id), 50); } else people.update(x.id, data);
    } });
    s.body.append(ui.section(null, [ui.field('Name', name), ui.field('Relation', rel), ui.field('Phone', phone)]),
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
