// Watchlist: movies, shows, books and podcasts to get to, in progress, and finished (with a rating).
// Data: watchlist { title, kind: 'movie'|'show'|'book'|'podcast', status: 'want'|'doing'|'done', rating?: 1-5, note?, who?, doneAt? }
const KINDS = [['movie', 'Movie', '#ff2d55'], ['show', 'Show', '#5856d6'], ['book', 'Book', '#ff9500'], ['podcast', 'Podcast', '#af52de']];
const STATUS = [['want', 'Up Next'], ['doing', 'In Progress'], ['done', 'Finished']];
const DOING = { movie: 'Watching', show: 'Watching', book: 'Reading', podcast: 'Listening' };
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor"/></svg>';

export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const wl = db.col('watchlist');
  let all = [], status = 'want', kind = 'all';
  const kd = k => KINDS.find(x => x[0] === k) || KINDS[0];
  const p = ui.page(el, { title: 'Watchlist', actions: [{ icon: 'plus', aria: 'Add', onclick: () => edit() }] });
  const seg = h('div', { style: { margin: '0 16px 10px' } }, ui.segmented(STATUS, status, v => { status = v; ui.haptic('selection'); render(); }));
  const chipHost = h('div'), host = h('div');
  p.content.append(seg, chipHost, host);
  const unsub = wl.watch(list => { all = list; render(); }, { order: 'createdAt' });

  const stars = (n, size = 14) => h('span', { 'aria-label': `${n} of 5 stars`, style: { display: 'inline-flex', gap: '1px', color: 'var(--orange)' } }, [1, 2, 3, 4, 5].map(i => h('span', { html: STAR, style: { width: size + 'px', height: size + 'px', opacity: i <= n ? '1' : '.2', display: 'inline-flex' } })));
  const cover = w => h('span', { 'aria-hidden': 'true', style: { width: '44px', height: '62px', borderRadius: '8px', flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: '700', fontSize: '1.125rem', letterSpacing: '-.02em',
    background: `linear-gradient(155deg, ${kd(w.kind)[2]}, color-mix(in srgb, ${kd(w.kind)[2]} 55%, #000))`, boxShadow: '0 2px 6px rgba(0,0,0,.15)' } }, w.title.split(/\s+/).filter(x => !/^(the|a|an)$/i.test(x)).slice(0, 2).map(x => x[0]).join('').toUpperCase());

  function render() {
    chipHost.innerHTML = ''; host.innerHTML = '';
    const counts = Object.fromEntries(KINDS.map(([k]) => [k, all.filter(x => x.status === status && x.kind === k).length]));
    const opts = [['all', 'All'], ...KINDS.filter(([k]) => counts[k]).map(([k, l]) => [k, l + (l.endsWith('s') ? '' : 's')])];
    if (opts.length > 2) chipHost.append(h('div', { style: { margin: '0 0 6px' } }, ui.chips(opts, kind, v => { kind = v; render(); })));
    else kind = 'all';
    let items = all.filter(x => x.status === status && (kind === 'all' || x.kind === kind));
    if (status === 'done') items.sort((a, b) => (b.doneAt || b.updatedAt || 0) - (a.doneAt || a.updatedAt || 0));
    if (!items.length) {
      host.append(ui.empty(status === 'want' ? 'Nothing on your list' : status === 'doing' ? 'Nothing in progress' : 'Nothing finished yet',
        status === 'want' ? 'Add a movie, show, book or podcast someone recommended. You can also type “watch Severance” in Inbox.' : status === 'doing' ? 'Swipe an item in Up Next and tap Start.' : 'When you finish something, rate it and it lands here.', 'star'));
      return;
    }
    host.append(ui.section(null, items.map(w => {
      const sub = [kd(w.kind)[1], w.who ? `from ${w.who}` : null, w.status === 'doing' && w.progress ? w.progress : null].filter(Boolean).join(' · ');
      const r = ui.row({ left: cover(w), title: w.title, sub: w.status === 'done' && w.rating ? h('span', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [stars(w.rating), sub]) : sub, chevron: true, onclick: () => edit(w) });
      const acts = w.status === 'want' ? [{ label: 'Start', color: 'var(--blue)', onclick: () => move(w, 'doing') }, { label: 'Done', color: 'var(--green)', onclick: () => finish(w) }]
        : w.status === 'doing' ? [{ label: 'Done', color: 'var(--green)', onclick: () => finish(w) }] : [];
      ui.swipe(r, [...acts, { label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...rest } = w; wl.remove(id); ui.toast('Deleted', { action: 'Undo', onAction: () => wl.set(id, rest) }); } }]);
      return r;
    })));
  }
  function move(w, to) { wl.update(w.id, { status: to, ...(to === 'done' ? { doneAt: Date.now() } : {}) }); ui.haptic('success'); ui.toast(to === 'doing' ? `${DOING[w.kind] || 'Started'}: ${w.title}` : 'Moved', { action: 'Undo', onAction: () => wl.update(w.id, { status: w.status }) }); }
  function finish(w) {
    const s = ui.sheet({ title: 'How was it?', short: true });
    const row = h('div', { style: { display: 'flex', justifyContent: 'center', gap: '6px', padding: '8px 0 16px' } }, [1, 2, 3, 4, 5].map(i => h('button', { 'aria-label': `${i} star${i > 1 ? 's' : ''}`, html: STAR, style: { width: '48px', height: '48px', color: 'var(--orange)', opacity: '.25', padding: '4px' },
      onclick: () => { ui.haptic('success'); wl.update(w.id, { status: 'done', rating: i, doneAt: Date.now() }); s.close(); ui.toast(`Finished ${w.title}`); },
      onpointerenter: () => [...row.children].forEach((b, j) => { b.style.opacity = j < i ? '1' : '.25'; }) })));
    s.body.append(h('div.section', [h('div', { style: { textAlign: 'center', fontWeight: '600', marginBottom: '4px' } }, w.title), row,
      h('button.btn.plain', { onclick: () => { wl.update(w.id, { status: 'done', doneAt: Date.now() }); s.close(); } }, 'Skip Rating')]));
  }

  function edit(w) {
    const isNew = !w; w = w || { title: '', kind: 'movie', status, note: '', who: '' };
    const title = ui.input(w.title, { placeholder: 'Title', right: true, autocapitalize: 'words' });
    const k = h('select', { 'aria-label': 'Type' }, KINDS.map(([v, l]) => h('option', { value: v }, l))); k.value = w.kind;
    const st = h('select', { 'aria-label': 'Status' }, STATUS.map(([v, l]) => h('option', { value: v }, l))); st.value = w.status;
    const who = ui.input(w.who, { placeholder: 'Who recommended it', right: true });
    const prog = ui.input(w.progress, { placeholder: 'e.g. Season 2, page 140', right: true });
    const note = ui.textarea(w.note, { placeholder: 'Notes', rows: 3 });
    let rating = w.rating || 0;
    const rate = h('div', { style: { display: 'flex', gap: '2px' } });
    const drawRate = () => { rate.innerHTML = ''; [1, 2, 3, 4, 5].forEach(i => rate.append(h('button', { 'aria-label': `${i} star${i > 1 ? 's' : ''}`, 'aria-pressed': String(i <= rating), html: STAR, style: { width: '36px', height: '36px', padding: '6px', color: 'var(--orange)', opacity: i <= rating ? '1' : '.25' }, onclick: () => { rating = rating === i ? 0 : i; ui.haptic('selection'); drawRate(); } }))); };
    drawRate();
    const s = ui.sheet({ title: isNew ? 'Add to Watchlist' : 'Details', done: isNew ? 'Add' : 'Save', onDone: () => {
      const t = title.value.trim(); if (!t) return false;
      const data = { title: t, kind: k.value, status: st.value, who: who.value.trim(), progress: prog.value.trim(), note: note.value.trim(), rating: rating || null, ...(st.value === 'done' && w.status !== 'done' ? { doneAt: Date.now() } : {}) };
      if (isNew) { wl.addLocal(data); status = data.status; seg.replaceChildren(ui.segmented(STATUS, status, v => { status = v; render(); })); } else wl.update(w.id, data);
    } });
    s.body.append(ui.section(null, [ui.field('Title', title), ui.field('Type', k), ui.field('Status', st)]),
      ui.section(null, [ui.field('From', who), ui.field('Progress', prog), ui.row({ title: 'Rating', right: rate })]),
      ui.section('Notes', [h('div.row', note)]),
      isNew ? null : h('div.section', h('button.btn.destructive', { onclick: () => { s.close(); wl.remove(w.id); ui.toast('Deleted'); } }, 'Delete')));
    if (isNew) setTimeout(() => title.focus(), 350);
  }

  return { unmount: unsub };
}
