// Notes: list + full-screen editor that autosaves. Data: notes { title, body, pinned }
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const notes = db.col('notes');
  let all = [], q = '', current = null, stopEditor = null;
  const unsub = notes.watch(list => { all = list; if (!current) renderList(); }, { order: 'updatedAt' });

  function renderList() {
    stopEditor?.(); current = null;
    const p = ui.page(el, { title: 'Notes', actions: [{ icon: 'plus', aria: 'New note', onclick: newNote }] });
    const search = h('input', { placeholder: 'Search', value: q, type: 'search' });
    search.oninput = () => { q = search.value; draw(); };
    const host = h('div');
    p.content.append(h('label.search', [h('span', { html: ui.icons.search }), search]), host);
    function draw() {
      host.innerHTML = '';
      const ql = q.toLowerCase();
      const xs = all.filter(n => !ql || (n.title + ' ' + n.body).toLowerCase().includes(ql));
      const row = n => ui.row({ title: n.title || firstLine(n.body) || 'New Note', sub: h('span', [h('b', { style: { fontWeight: 500, color: 'var(--label)' } }, ui.ago(n.updatedAt) + '  '), preview(n)]), onclick: () => ctx.go(n.id) });
      const pinned = xs.filter(n => n.pinned), rest = xs.filter(n => !n.pinned);
      if (pinned.length) host.append(ui.section('Pinned', pinned.map(row)));
      if (rest.length) host.append(ui.section(pinned.length ? 'Notes' : null, rest.map(row), `${xs.length} note${xs.length === 1 ? '' : 's'}`));
      if (!xs.length) host.append(ui.empty(q ? 'No results' : 'No notes yet', q ? '' : 'Tap + to capture a thought.'));
    }
    draw();
  }
  const firstLine = s => (s || '').split('\n').find(l => l.trim())?.slice(0, 80);
  const preview = n => (n.title ? n.body : (n.body || '').split('\n').slice(1).join(' ')).trim().slice(0, 120) || 'No additional text';
  function newNote() { const id = notes.addLocal({ title: '', body: '', pinned: false }); ctx.go(id); }

  async function openNote(id) {
    stopEditor?.();
    const n = all.find(x => x.id === id) || await notes.get(id);
    if (!n) { ctx.go(); return; }
    current = n;
    const p = ui.page(el, { title: '', back: () => ctx.go(), backLabel: 'Notes', large: false, actions: [
      { icon: 'pin', aria: 'Pin', onclick: () => { n.pinned = !n.pinned; notes.update(id, { pinned: n.pinned }); ui.toast(n.pinned ? 'Pinned' : 'Unpinned'); } },
      { icon: 'trash', aria: 'Delete', onclick: async () => { if (await ui.confirmDelete('this note')) { save.cancel(); stopEditor = null; current = null; notes.remove(id); ctx.go(); } } },
    ] });
    const title = h('input.title-input', { value: n.title || '', placeholder: 'Title' });
    const body = h('textarea.editor', { value: n.body || '', placeholder: 'Start writing…' });
    const save = ui.debounce(() => notes.update(id, { title: title.value, body: body.value }), 500);
    title.oninput = save; body.oninput = save;
    p.content.append(h('div', { style: { color: 'var(--label2)', fontSize: '13px', textAlign: 'center', padding: '4px' } }, new Date(n.updatedAt || Date.now()).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })), title, body);
    stopEditor = () => {
      save.flush();
      if (!title.value.trim() && !body.value.trim()) notes.remove(id); // discard empty notes
      stopEditor = null;
    };
    if (!n.title && !n.body) setTimeout(() => body.focus(), 350);
  }
  function route(path) { path[0] ? openNote(path[0]) : renderList(); }
  route(ctx.path);
  return { route, unmount: () => { stopEditor?.(); unsub(); } };
}
