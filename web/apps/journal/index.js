// Journal: one entry per day (doc id = YYYY-MM-DD). Data: journal { day, mood: 1-5, body, grateful: [..3] }
const MOODS = [[5, 'Great', '#34c759'], [4, 'Good', '#30b0c7'], [3, 'Okay', '#ffcc00'], [2, 'Low', '#ff9500'], [1, 'Rough', '#ff3b30']];
import { promptFor } from '/core/prompts.js';
export function mount(el, ctx) {
  const { ui, db } = ctx; const { h } = ui;
  // Buttons and accents inside Journal are blue (the home screen tile stays dark)
  el.closest('.app-window')?.style.setProperty('--tint', 'var(--blue)');
  const journal = db.col('journal');
  let all = [], editing = null;
  const unsub = journal.watch(list => { all = list; if (!editing) list_(); }, { order: 'day' });

  function list_() {
    editing = null;
    const p = ui.page(el, { title: 'Journal', subtitle: streakText(), actions: [{ icon: 'bell', aria: 'Nightly reminder', onclick: reminderSheet }] });
    const today = ui.dayKey();
    const has = all.find(e => e.id === today);
    p.content.append(h('div.section', [h('div', { style: { color: 'var(--label-2)', fontSize: '.9375rem', margin: '0 4px 10px' } }, has ? '' : 'Tonight’s question: ' + promptFor(today)),
      h('button.btn', { onclick: () => ctx.go(today) }, has ? 'Continue Today’s Entry' : 'Write Today’s Entry')]));
    if (!all.length) { p.content.append(ui.empty('Your journal is empty', 'A few lines a day adds up. Tap the bell to get a nudge each night.')); return; }
    // Mood over the last 30 days
    const moods = [...Array(30)].map((_, i) => { const k = ui.dayKey(ui.addDays(new Date(), i - 29)); return { k, m: all.find(e => e.day === k)?.mood || 0 }; });
    if (moods.some(x => x.m)) {
      const avg = moods.filter(x => x.m), mean = avg.reduce((s, x) => s + x.m, 0) / avg.length;
      p.content.append(ui.section('Mood, Last 30 Days', [h('div.row', { style: { display: 'block', padding: '14px 16px' } }, [
        h('div', { role: 'img', 'aria-label': `Average mood ${MOODS.find(x => x[0] === Math.round(mean))[1]}`, style: { display: 'flex', alignItems: 'flex-end', gap: '3px', height: '64px' } },
          moods.map(x => h('i', { title: x.k, style: { flex: '1', height: x.m ? (x.m * 20) + '%' : '4px', borderRadius: '3px', background: x.m ? MOODS.find(y => y[0] === x.m)[2] : 'var(--fill-2)' } }))),
        h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '.75rem', color: 'var(--label-2)', marginTop: '6px' } }, [h('span', '30 days ago'), h('span', `Mostly ${MOODS.find(x => x[0] === Math.round(mean))[1].toLowerCase()}`), h('span', 'Today')])])]));
    }
    // On this day: a week, a month and a year ago, and the same date in past years
    const back = [];
    const add = (k, label) => { const e = all.find(x => x.day === k); if (e && e.body?.trim() && !back.some(b => b.e === e)) back.push({ e, label }); };
    all.filter(e => e.day.slice(5) === today.slice(5) && e.day < today).forEach(e => add(e.day, `${+today.slice(0, 4) - +e.day.slice(0, 4)} year${+today.slice(0, 4) - +e.day.slice(0, 4) > 1 ? 's' : ''} ago`));
    const m = ui.parseDay(today); m.setMonth(m.getMonth() - 1); add(ui.dayKey(m), 'A month ago');
    add(ui.dayKey(ui.addDays(new Date(), -7)), 'A week ago');
    if (back.length) p.content.append(ui.section('On This Day', back.map(({ e, label }) => ui.row({ title: label, sub: e.body.slice(0, 140), clamp: false, chevron: true, onclick: () => ctx.go(e.day) }))));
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
  function reminderSheet() {
    const on = localStorage.getItem('brain.notify.journal') === '1';
    const t = ui.input(localStorage.getItem('journal.remindAt') || '21:00', { type: 'time', right: true });
    let v = on;
    const tg = ui.toggle(on, x => { v = x; });
    ui.sheet({ title: 'Nightly Reminder', short: true, done: 'Save', onDone: async () => {
      localStorage.setItem('brain.notify.journal', v ? '1' : '0'); localStorage.setItem('journal.remindAt', t.value || '21:00');
      if (v) { try { const st = await ctx.native.notifications.status(); if (!st?.authorized) await ctx.native.notifications.request(); } catch {} }
      window.dispatchEvent(new Event('brain:journal')); ui.toast(v ? 'Brain will ask you a question each night' : 'Reminder off');
    } }).body.append(ui.section(null, [ui.row({ title: 'Remind Me', right: tg }), ui.field('Time', t)], 'Each night’s notification has a different question. It skips nights you already wrote.'));
  }
  function streakText() {
    const days = new Set(all.map(e => e.day)); let n = 0, d = new Date();
    if (!days.has(ui.dayKey(d))) d = ui.addDays(d, -1);
    while (days.has(ui.dayKey(d))) { n++; d = ui.addDays(d, -1); }
    if (!all.length) return ""; return `${all.length} ${all.length === 1 ? 'entry' : 'entries'}` + (n > 1 ? ` · ${n}-day streak` : n === 1 ? ' · Wrote today' : '');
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
    const prompt = promptFor(day);
    const body = h('textarea.editor', { value: e.body || '', placeholder: prompt, style: { minHeight: '40vh', padding: '12px 16px' } });
    const wc = h('div', { style: { textAlign: 'right', color: 'var(--label-2)', fontSize: '.75rem', padding: '4px 20px 0' } });
    const count = () => { const n = (body.value.match(/\S+/g) || []).length; wc.textContent = n ? `${n} word${n === 1 ? '' : 's'}` : ''; };
    body.oninput = () => { save(); count(); }; count();
    const g = [0, 1, 2].map(i => { const x = ui.input((e.grateful || [])[i], { placeholder: `${i + 1}.` }); x.oninput = save; return x; });
    p.content.append(h('div.large-title', { style: { fontSize: '28px' } }, ui.parseDay(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })),
      ui.section('Mood', [moodRow]), ui.section('Entry', [body]), wc, ui.section('Grateful for', g.map(x => h('div.row', x))));
    return () => save.flush();
  }
  let flush = null;
  async function route(path) { flush?.(); flush = null; if (path[0]) flush = await open(path[0]); else list_(); }
  route(ctx.path);
  return { route, unmount: () => { flush?.(); unsub(); } };
}
