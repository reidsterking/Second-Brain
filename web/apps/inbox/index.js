// Inbox: capture anything in one box, then file it where it belongs with one tap.
// Data: inbox { text, createdAt, filed?: { to, at } }
import { parseWhen, describeAt, describeRepeat } from '/core/when.js';
import * as ai from '/core/ai.js';

const DEST = {
  task: { label: 'Task', color: '#007aff', icon: 'tasks' },
  note: { label: 'Note', color: '#ffcc00', icon: 'notes' },
  journal: { label: 'Journal', color: '#2c2c2e', icon: 'journal' },
  food: { label: 'Food', color: '#30b0c7', icon: 'food' },
  money: { label: 'Money', color: '#34c759', icon: 'money' },
  watchlist: { label: 'Watchlist', color: '#ff2d55', icon: 'watchlist' },
  person: { label: 'People', color: '#ff9500', icon: 'people' },
};

// Fast rule-based guess; Apple Intelligence can refine it when available.
export function guess(text) {
  const t = text.toLowerCase();
  if (/\$\s?\d|\b\d+(\.\d\d)?\s?(dollars|bucks)\b|\b(spent|paid|bought|cost)\b/.test(t)) return 'money';
  if (/\b(ate|eating|had|drank)\b.*\b(breakfast|lunch|dinner|snack)?|\bfor (breakfast|lunch|dinner)\b|\bcalories?\b/.test(t) && !/\bat \d/.test(t)) return 'food';
  if (/^(watch|read|listen to)\b|\b(movie|show|series|book|podcast|album|documentary)\b/.test(t)) return 'watchlist';
  if (/\b(birthday|anniversary)\b|\b(likes|loves|allergic|kids? names?)\b/.test(t)) return 'person';
  if (/^(today i|i feel|feeling|grateful)\b/.test(t)) return 'journal';
  const w = parseWhen(text);
  if (w.at || w.repeat || /^(call|email|text|buy|pay|book|schedule|fix|clean|pick up|send|finish|renew|cancel|remind)\b/.test(t)) return 'task';
  return 'note';
}

export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const inbox = db.col('inbox');
  let all = [];
  const box = h('textarea', { placeholder: 'What’s on your mind?', rows: 1, 'aria-label': 'Capture', enterkeyhint: 'done' });
  const send = h('button.send', { 'aria-label': 'Capture', html: ui.icons.send, disabled: true, onclick: () => capture() });
  const toolbar = h('div.composer.glass', [box, send]);
  const p = ui.page(el, { title: 'Inbox', subtitle: 'Capture first, sort later.', toolbar });
  const host = h('div'); p.content.append(host);
  box.addEventListener('input', () => { send.disabled = !box.value.trim(); box.style.height = 'auto'; box.style.height = Math.min(120, box.scrollHeight) + 'px'; });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); capture(); } });

  function capture() {
    const text = box.value.trim(); if (!text) return;
    inbox.addLocal({ text, suggest: guess(text) });
    box.value = ''; box.style.height = ''; send.disabled = true; ui.haptic('success');
  }
  let had = null;
  const unsub = inbox.watch(l => { all = l.filter(x => !x.filed); if (had > 0 && !all.length) { ui.haptic('success'); ui.toast('Inbox zero', { icon: 'check', color: 'var(--green)' }); } had = all.length; render(); }, { order: 'createdAt', dir: 'desc' });

  function render() {
    host.innerHTML = '';
    ctx.setBadge('inbox', all.length);
    if (!all.length) { host.append(ui.empty('Inbox zero', 'Type anything below: a reminder, an idea, what you ate, a show to watch. Brain suggests where it goes.', 'sparkle')); return; }
    all.forEach(item => {
      const to = item.suggest || guess(item.text), d = DEST[to];
      const w = to === 'task' ? parseWhen(item.text) : null;
      const card = h('div.card', [
        h('div', { style: { fontSize: '1.0625rem', lineHeight: '1.35', whiteSpace: 'pre-wrap' } }, item.text),
        h('div', { style: { color: 'var(--label-2)', fontSize: '.8125rem', marginTop: '6px' } }, ui.ago(item.createdAt) + (w?.at ? ' · ' + describeAt(w.at) : w?.repeat ? ' · ' + describeRepeat(w.repeat) : '')),
        h('div', { style: { display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' } }, [
          h('button.btn', { style: { width: 'auto', minHeight: '40px', padding: '0 16px', fontSize: '.9375rem', background: d.color }, onclick: () => file(item, to) }, `Add to ${d.label}`),
          h('button.btn.secondary', { style: { width: 'auto', minHeight: '40px', padding: '0 14px', fontSize: '.9375rem' }, onclick: () => choose(item) }, 'Other…'),
          h('button.btn.plain', { style: { width: 'auto', minHeight: '40px', padding: '0 10px', fontSize: '.9375rem', marginLeft: 'auto' }, 'aria-label': 'Delete', onclick: () => { inbox.remove(item.id); ui.toast('Deleted', { icon: 'trash', color: 'var(--red)', action: 'Undo', onAction: () => inbox.set(item.id, { text: item.text, suggest: item.suggest, createdAt: item.createdAt }) }); } }, 'Delete')])]);
      host.append(h('div.section', card));
    });
    refine();
  }
  // Ask the on-device model to double-check suggestions it hasn't seen yet.
  let refining = false;
  async function refine() {
    if (refining || !(await ai.available())) return;
    const todo = all.filter(x => !x.aiChecked).slice(0, 5); if (!todo.length) return;
    refining = true;
    try {
      for (const item of todo) {
        const r = await ai.json(`Where does this belong? "${item.text}"`, { instructions: 'Classify a quick note for a personal app. Options: task (something to do), note (idea or info), journal (feelings or a day recap), food (something eaten), money (spending), watchlist (a movie, show, book, podcast to check out), person (a fact about someone).', example: { to: 'task' } }).catch(() => null);
        inbox.update(item.id, { aiChecked: true, ...(r?.to && DEST[r.to] ? { suggest: r.to } : {}) });
      }
    } finally { refining = false; }
  }
  async function choose(item) {
    const to = await ui.actions('File this as', Object.entries(DEST).map(([k, d]) => ({ label: d.label, value: k })));
    if (to) file(item, to);
  }
  async function file(item, to) {
    const text = item.text, first = text.split('\n')[0];
    const done = (msg, hash) => { inbox.update(item.id, { filed: { to, at: Date.now() } }); ui.toast(msg, { action: hash ? 'Open' : null, onAction: () => { location.hash = hash; } }); };
    if (to === 'task') {
      const w = parseWhen(text), data = { title: cap(w.rest || text), done: false, flagged: false };
      if (w.repeat) { data.repeat = w.repeat; data.due = ui.dayKey(); } else if (w.at) { data.due = ui.dayKey(w.at); if (!w.at.allDay) data.remindAt = +w.at; }
      db.col('tasks').addLocal(data); done('Added to Tasks', '#/tasks');
    } else if (to === 'note') { const id = db.col('notes').addLocal({ title: first.slice(0, 80), body: text.includes('\n') ? text.slice(first.length + 1) : '', pinned: false, updatedAt: Date.now() }); done('Saved as a note', '#/notes/' + id); }
    else if (to === 'journal') {
      const k = ui.dayKey(), j = await db.col('journal').get(k).catch(() => null);
      db.col('journal').set(k, { day: k, mood: j?.mood ?? null, grateful: j?.grateful || [], body: (j?.body ? j.body + '\n\n' : '') + text }); done('Added to today’s journal', '#/journal/' + k);
    } else if (to === 'food') { sessionStorage.setItem('food.describe', text); done('Sent to Food'); location.hash = '#/food'; }
    else if (to === 'money') {
      const m = text.match(/\$?\s?(\d+(?:[.,]\d{1,2})?)/);
      db.col('money').addLocal({ amount: m ? +m[1].replace(',', '.') : 0, note: cap(text.replace(/\$?\s?\d+(?:[.,]\d{1,2})?/, '').replace(/\b(spent|paid|on|for)\b/gi, ' ').replace(/\s+/g, ' ').trim() || text), kind: 'expense', day: ui.dayKey() });
      done('Logged in Money', '#/money');
    } else if (to === 'watchlist') {
      const kind = /\b(book|read)\b/i.test(text) ? 'book' : /\bpodcast\b/i.test(text) ? 'podcast' : /\b(show|series)\b/i.test(text) ? 'show' : 'movie';
      db.col('watchlist').addLocal({ title: cap(text.replace(/^(watch|read|listen to)\s+/i, '').replace(/\b(the )?(movie|show|series|book|podcast)\b/i, '').trim() || text), kind, status: 'want' });
      done('Added to Watchlist', '#/notes/watchlist');
    } else if (to === 'person') { sessionStorage.setItem('people.capture', text); done('Pick who it’s about'); location.hash = '#/people'; }
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  return { unmount: unsub };
}
