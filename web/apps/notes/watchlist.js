// Watchlist (a tab in Notes): movies, shows, books and podcasts to get to, in progress, and finished (with a rating).
// Data: watchlist { title, kind: 'movie'|'show'|'book'|'podcast', status: 'want'|'doing'|'done', rating?: 1-5, note?, who?, doneAt?, art?, year?, by? }
// Covers and titles come from free lookups (Wikipedia, TVmaze, iTunes Search): no account, no key.
const SEARCH = { movie: 'media=movie&entity=movie', show: 'media=tvShow&entity=tvSeason', book: 'media=ebook&entity=ebook', podcast: 'media=podcast&entity=podcast' };
const KINDS = [['movie', 'Movie', '#ff2d55'], ['show', 'Show', '#007aff'], ['book', 'Book', '#ff9500'], ['podcast', 'Podcast', '#00a5a8']];
const STATUS = [['want', 'Up Next'], ['doing', 'In Progress'], ['done', 'Finished']];
const DOING = { movie: 'Watching', show: 'Watching', book: 'Reading', podcast: 'Listening' };
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor"/></svg>';

export function mountWatchlist(el, ctx, top) {
  const { ui, db, native } = ctx; const { h } = ui;
  const wl = db.col('watchlist');
  // Movies: Wikipedia. Shows: TVmaze. Books and podcasts: Apple's iTunes Search. All free, no account or key.
  async function search(term, kind) {
    const q = encodeURIComponent(term), seen = new Set(), uniq = xs => xs.filter(x => x.title && !seen.has(x.title.toLowerCase()) && seen.add(x.title.toLowerCase())).slice(0, 6);
    if (kind === 'show') {
      const d = await native.getJSON(`https://api.tvmaze.com/search/shows?q=${q}`);
      return uniq((d || []).map(({ show: s }) => ({ title: s.name, art: (s.image?.medium || '').replace(/^http:/, 'https:'), year: (s.premiered || '').slice(0, 4), by: s.network?.name || s.webChannel?.name || '' })));
    }
    if (kind === 'movie') {
      const d = await native.getJSON(`https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(term + ' film')}&gsrlimit=10&prop=pageimages|description&piprop=thumbnail&pithumbsize=300&pilicense=any&format=json&origin=*`);
      return uniq(Object.values(d?.query?.pages || {}).sort((a, b) => a.index - b.index).filter(p => /\bfilm\b/i.test(p.description || '') && !/festival|list of|award/i.test(p.title + ' ' + p.description))
        .map(p => ({ title: p.title.replace(/\s*\((\d{4} )?(American |British )?film\)$/i, ''), art: p.thumbnail?.source || '', year: ((p.description || '').match(/\b(19|20)\d{2}\b/) || [''])[0], by: ((p.description || '').match(/\bby (.+)$/) || [, ''])[1] })));
    }
    const d = await native.getJSON(`https://itunes.apple.com/search?term=${q}&${SEARCH[kind] || SEARCH.book}&limit=8&country=US`);
    return uniq((d.results || []).map(r => ({ title: r.trackName || r.collectionName || '', art: (r.artworkUrl100 || r.artworkUrl60 || '').replace(/\/\d+x\d+(bb)?\./, '/300x300bb.'), year: (r.releaseDate || '').slice(0, 4), by: r.artistName || '' })));
  }
  let all = [], status = 'want', kind = 'all';
  const kd = k => KINDS.find(x => x[0] === k) || KINDS[0];
  const p = ui.page(el, { title: 'Notes', actions: [{ icon: 'plus', aria: 'Add', onclick: () => edit() }] });
  const seg = h('div', { style: { margin: '0 16px 10px' } }, ui.segmented(STATUS, status, v => { status = v; ui.haptic('selection'); render(); }));
  const chipHost = h('div'), host = h('div');
  p.content.append(top, seg, chipHost, host);
  const unsub = wl.watch(list => { all = list; render(); }, { order: 'createdAt' });

  const stars = (n, size = 14) => h('span', { 'aria-label': `${n} of 5 stars`, style: { display: 'inline-flex', gap: '1px', color: 'var(--orange)' } }, [1, 2, 3, 4, 5].map(i => h('span', { html: STAR, style: { width: size + 'px', height: size + 'px', opacity: i <= n ? '1' : '.2', display: 'inline-flex' } })));
  const cover = w => w.art ? h('img', { src: w.art, alt: '', loading: 'lazy', style: { width: '44px', height: w.kind === 'podcast' ? '44px' : '62px', borderRadius: '8px', flex: 'none', objectFit: 'cover', background: 'var(--fill-2)', boxShadow: '0 2px 6px rgba(0,0,0,.15)' },
    onerror: e => e.target.replaceWith(tile(w)) }) : tile(w);
  const tile = w => h('span', { 'aria-hidden': 'true', style: { width: '44px', height: '62px', borderRadius: '8px', flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: '700', fontSize: '1.125rem', letterSpacing: '-.02em',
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
    // Finished: grouped by the month you finished
    const groups = status === 'done' ? items.reduce((m, w) => { const k = w.doneAt ? new Date(w.doneAt).toLocaleDateString(undefined, { month: 'long', year: new Date(w.doneAt).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }) : 'Earlier'; (m[k] ||= []).push(w); return m; }, {}) : { '': items };
    for (const [head, group] of Object.entries(groups)) host.append(ui.section(head || null, group.map(w => {
      const sub = [kd(w.kind)[1] + (w.year ? ` · ${w.year}` : ''), w.by || null, w.who ? `from ${w.who}` : null, w.status === 'doing' && w.progress ? w.progress : null].filter(Boolean).join(' · ');
      const r = ui.row({ left: cover(w), title: w.title, sub: w.status === 'done' && w.rating ? h('span', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [stars(w.rating), sub]) : sub, chevron: true, onclick: () => edit(w) });
      const acts = w.status === 'want' ? [{ label: 'Start', color: 'var(--blue)', onclick: () => move(w, 'doing') }, { label: 'Done', color: 'var(--green)', onclick: () => finish(w) }]
        : w.status === 'doing' ? [{ label: 'Done', color: 'var(--green)', onclick: () => finish(w) }] : [];
      ui.swipe(r, [...acts, { label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...rest } = w; wl.remove(id); ui.toast('Deleted', { action: 'Undo', onAction: () => wl.set(id, rest) }); } }]);
      return r;
    }), head && status === 'done' ? `${group.length} finished` : null));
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
    let rating = w.rating || 0, picked = w.art ? { art: w.art, year: w.year, by: w.by } : null;
    // Type a title, pick the right one: fills in the cover, year and author.
    const results = h('div');
    const runSearch = ui.debounce(async () => {
      const t = title.value.trim(); results.innerHTML = '';
      if (t.length < 2 || (picked && picked.title === t)) return;
      let rs = []; try { rs = await search(t, k.value); } catch { return; }
      if (title.value.trim() !== t || !rs.length) return;
      results.append(ui.section('Is it one of these?', rs.map(r => ui.row({ left: r.art ? h('img', { src: r.art, alt: '', style: { width: '36px', height: k.value === 'podcast' ? '36px' : '50px', borderRadius: '6px', objectFit: 'cover', flex: 'none', background: 'var(--fill-2)' } }) : null,
        title: r.title, sub: [r.year, r.by].filter(Boolean).join(' · ') || null, onclick: () => { title.value = r.title; picked = { ...r }; results.innerHTML = ''; ui.haptic('selection'); } }))));
    }, 350);
    title.addEventListener('input', () => { if (picked && title.value.trim() !== picked.title) picked = w.art && title.value.trim() === w.title ? picked : null; runSearch(); });
    k.addEventListener('change', () => { picked = null; runSearch(); });
    const rate = h('div', { style: { display: 'flex', gap: '2px' } });
    const drawRate = () => { rate.innerHTML = ''; [1, 2, 3, 4, 5].forEach(i => rate.append(h('button', { 'aria-label': `${i} star${i > 1 ? 's' : ''}`, 'aria-pressed': String(i <= rating), html: STAR, style: { width: '36px', height: '36px', padding: '6px', color: 'var(--orange)', opacity: i <= rating ? '1' : '.25' }, onclick: () => { rating = rating === i ? 0 : i; ui.haptic('selection'); drawRate(); } }))); };
    drawRate();
    const s = ui.sheet({ title: isNew ? 'Add to Watchlist' : 'Details', done: isNew ? 'Add' : 'Save', onDone: () => {
      const t = title.value.trim(); if (!t) return false;
      const data = { title: t, kind: k.value, status: st.value, who: who.value.trim(), progress: prog.value.trim(), note: note.value.trim(), rating: rating || null, ...(st.value === 'done' && w.status !== 'done' ? { doneAt: Date.now() } : {}),
        art: picked?.art || null, year: picked?.year || null, by: picked?.by || null };
      if (isNew) { wl.addLocal(data); status = data.status; seg.replaceChildren(ui.segmented(STATUS, status, v => { status = v; render(); })); } else wl.update(w.id, data);
    } });
    s.body.append(ui.section(null, [ui.field('Title', title), ui.field('Type', k), ui.field('Status', st)]), results,
      ui.section(null, [ui.field('From', who), ui.field('Progress', prog), ui.row({ title: 'Rating', right: rate })]),
      ui.section('Notes', [h('div.row', note)]),
      isNew ? '' : h('div.section', h('button.btn.destructive', { onclick: () => { s.close(); wl.remove(w.id); ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => { const { id: _i, ...rest } = w; wl.set(w.id, rest); } }); } }, 'Delete')));
    if (isNew) setTimeout(() => title.focus(), 350);
    else if (!w.art) runSearch();
  }

  return unsub;
}
