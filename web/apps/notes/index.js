// Notes: list + full-screen editor that autosaves. Data: notes { title, body, pinned }
// Tabs: Notes, Work (phone orders that delete themselves after 24 hours) and Watchlist.
import { mountWatchlist } from './watchlist.js';
import { createWork } from './work.js';
// Checklists are lines starting with ☐ / ☑ (tap the box to tick it). #tags in the text group notes.
const BOX = '☐ ', TICK = '☑ ';
const tagsOf = s => [...new Set(((s || '').match(/(^|\s)#([A-Za-z][\w-]*)/g) || []).map(t => t.trim().slice(1).toLowerCase()))];
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const notes = db.col('notes');
  let all = [], q = '', tag = '', current = null, stopEditor = null, stopWatch = null;
  let tab = ['work', 'watchlist'].includes(ctx.path?.[0]) ? ctx.path[0] : localStorage.getItem('notes.tab') || 'notes';
  const tabs = () => ui.segmented([['notes', 'Notes'], ['work', 'Work'], ['watchlist', 'Watchlist']], tab, v => { tab = v; localStorage.setItem('notes.tab', v); renderList(); });
  const work = createWork(el, ctx, { tabs, back: () => ctx.go('work') });
  const unsub = notes.watch(list => { all = list; if (!current && tab === 'notes' && !stopWatch) renderList(); }, { order: 'updatedAt' });

  function renderList() {
    stopEditor?.(); current = null; stopWatch?.(); stopWatch = null; work.stop();
    if (tab === 'work') return work.list();
    if (tab === 'watchlist') { stopWatch = mountWatchlist(el, ctx, tabs()); return; }
    const p = ui.page(el, { title: 'Notes', actions: [{ icon: 'plus', aria: 'New note', onclick: newNote }] });
    const search = h('input', { placeholder: 'Search', value: q, type: 'search' });
    search.oninput = () => { q = search.value; draw(); };
    const host = h('div');
    const tagHost = h('div');
    p.content.append(tabs(), h('label.search', [h('span', { html: ui.icons.search }), search]), tagHost, host);
    const tags = [...new Set(all.flatMap(n => tagsOf(n.title + ' ' + n.body)))].sort();
    if (tag && !tags.includes(tag)) tag = '';
    if (tags.length) tagHost.append(h('div', { style: { margin: '0 0 6px' } }, ui.chips([['', 'All Notes'], ...tags.map(t => [t, '#' + t])], tag, v => { tag = v; draw(); })));
    function draw() {
      host.innerHTML = '';
      const ql = q.toLowerCase();
      const xs = all.filter(n => (!ql || (n.title + ' ' + n.body).toLowerCase().includes(ql)) && (!tag || tagsOf(n.title + ' ' + n.body).includes(tag)));
      const row = n => ui.swipe(ui.row({ title: n.title || firstLine(n.body) || 'New Note', sub: h('span', [h('b', { style: { fontWeight: 500, color: 'var(--label)' } }, ui.ago(n.updatedAt) + '  '), preview(n)]), onclick: () => ctx.go(n.id) }), [
        { label: n.pinned ? 'Unpin' : 'Pin', color: 'var(--orange)', onclick: () => notes.update(n.id, { pinned: !n.pinned }) },
        { label: 'Delete', color: 'var(--red)', onclick: () => { const { id, ...keep } = n; notes.remove(id); ui.toast('Note deleted', { action: 'Undo', onAction: () => notes.set(id, keep) }); } }]);
      const pinned = xs.filter(n => n.pinned), rest = xs.filter(n => !n.pinned);
      if (pinned.length) host.append(ui.section('Pinned', pinned.map(row)));
      if (rest.length) host.append(ui.section(pinned.length ? 'Notes' : null, rest.map(row), `${xs.length} note${xs.length === 1 ? '' : 's'}`));
      if (!xs.length) host.append(ui.empty(q ? 'No results' : 'No notes yet', q ? '' : 'Tap + to capture a thought.'));
    }
    draw();
  }
  const firstLine = s => (s || '').split('\n').find(l => l.trim())?.slice(0, 80);
  const preview = n => { const boxes = (n.body || '').split('\n').filter(l => l.startsWith(BOX) || l.startsWith(TICK)); if (boxes.length) return `${boxes.filter(l => l.startsWith(TICK)).length} of ${boxes.length} done`; return preview0(n); };
  const preview0 = n => (n.title ? n.body : (n.body || '').split('\n').slice(1).join(' ')).trim().slice(0, 120) || 'No additional text';
  function newNote() { const id = notes.addLocal({ title: '', body: '', pinned: false }); ctx.go(id); }

  async function openNote(id) {
    stopEditor?.(); stopWatch?.(); stopWatch = null; work.stop();
    const n = all.find(x => x.id === id) || await notes.get(id);
    if (!n) { ctx.go(); return; }
    current = n;
    let addList = () => {};
    const tb = h('div.toolbar', { style: { justifyContent: 'center' } }, h('button.tb-btn.glass', { 'aria-label': 'Checklist', onmousedown: e => e.preventDefault(), onclick: () => addList(), style: { width: 'auto', padding: '0 16px', gap: '8px', display: 'flex', alignItems: 'center', fontWeight: '600' } }, [h('span', { html: ui.icons.check, style: { width: '18px', height: '18px', display: 'inline-flex' } }), 'Checklist']));
    const p = ui.page(el, { title: '', toolbar: tb, back: () => ctx.go(), backLabel: 'Notes', large: false, actions: [
      { icon: 'pin', aria: 'Pin', onclick: () => { n.pinned = !n.pinned; notes.update(id, { pinned: n.pinned }); ui.toast(n.pinned ? 'Pinned' : 'Unpinned'); } },
      { icon: 'trash', aria: 'Delete', onclick: async () => { if (await ui.confirmDelete('this note')) { save.cancel(); stopEditor = null; current = null; notes.remove(id); ctx.go(); } } },
    ] });
    const title = h('input.title-input', { value: n.title || '', placeholder: 'Title' });
    const body = h('textarea.editor', { value: n.body || '', placeholder: 'Start writing…' });
    const save = ui.debounce(() => notes.update(id, { title: title.value, body: body.value }), 500);
    title.oninput = save; body.oninput = save;
    // Checklist: tapping the box at the start of a line ticks it; Return on a checklist line starts a new box.
    const lineAt = pos => { const v = body.value, a = v.lastIndexOf('\n', pos - 1) + 1; return { a, line: v.slice(a, (v.indexOf('\n', a) + 1 || v.length + 1) - 1) }; };
    body.addEventListener('click', () => {
      if (body.selectionStart !== body.selectionEnd) return;
      const { a, line } = lineAt(body.selectionStart);
      if (body.selectionStart - a > 2 || !(line.startsWith(BOX) || line.startsWith(TICK))) return;
      const v = body.value, nb = line.startsWith(BOX) ? TICK : BOX;
      body.value = v.slice(0, a) + nb + v.slice(a + 2); body.setSelectionRange(a + line.length, a + line.length); ui.haptic('selection'); save();
    });
    body.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const { a, line } = lineAt(body.selectionStart);
      if (!(line.startsWith(BOX) || line.startsWith(TICK))) return;
      e.preventDefault();
      const v = body.value, pos = body.selectionStart;
      if (line.trim().length <= 1) { body.value = v.slice(0, a) + v.slice(a + line.length); body.setSelectionRange(a, a); } // empty box ends the list
      else { body.value = v.slice(0, pos) + '\n' + BOX + v.slice(pos); body.setSelectionRange(pos + 3, pos + 3); }
      save();
    });
    addList = () => {
      const pos = body.selectionStart ?? body.value.length, { a, line } = lineAt(pos), v = body.value;
      if (line.startsWith(BOX) || line.startsWith(TICK)) { body.value = v.slice(0, a) + v.slice(a + 2); body.setSelectionRange(Math.max(a, pos - 2), Math.max(a, pos - 2)); }
      else { body.value = v.slice(0, a) + BOX + v.slice(a); body.setSelectionRange(pos + 2, pos + 2); }
      body.focus(); save();
    };

    const stamp = h('div', { style: { color: 'var(--label2)', fontSize: '13px', textAlign: 'center', padding: '4px' } });
    const words = () => { const wc = (body.value.match(/\S+/g) || []).length; stamp.textContent = new Date(n.updatedAt || Date.now()).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' }) + (wc ? ` · ${wc} word${wc === 1 ? '' : 's'}` : ''); };
    body.addEventListener('input', ui.debounce(words, 300));
    p.content.append(stamp, title, body); words();
    stopEditor = () => {
      save.flush();
      if (!title.value.trim() && !body.value.trim()) notes.remove(id); // discard empty notes
      stopEditor = null;
    };
    if (!n.title && !n.body) setTimeout(() => body.focus(), 350);
  }
  function route(path) {
    if (path[0] === 'work' && path[1]) { stopEditor?.(); stopWatch?.(); stopWatch = null; current = null; return work.open(path[1]); }
    if (path[0] === 'work' || path[0] === 'watchlist') { tab = path[0]; localStorage.setItem('notes.tab', tab); return renderList(); }
    path[0] ? openNote(path[0]) : renderList();
  }
  route(ctx.path);
  return { route, unmount: () => { stopEditor?.(); stopWatch?.(); work.unmount(); unsub(); } };
}
