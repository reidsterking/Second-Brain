// Assistant: chat with Brain. Reminders, notes and "what's on today" work everywhere (rules + your data).
// Open questions and "make this clearer" use on-device Apple Intelligence when it's on: free and private.
// Data: ai_messages { role: 'user'|'assistant', text, chips?, source: 'device'|'rules'|'claude', ref? }
//       ai_suggestions { col, docId, field, from, to, why, status: 'pending'|'applied'|'dismissed', source }
import * as ai from '/core/ai.js';
import { parseWhen, describeAt, describeRepeat } from '/core/when.js';

const STARTERS = ['What’s on today?', 'Remind me to call Mom tomorrow at 6', 'Make my tasks clearer', 'How did I sleep?'];

export async function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const msgs = db.col('ai_messages'), sugg = db.col('ai_suggestions'), tasks = db.col('tasks'), notes = db.col('notes');
  let all = [], suggestions = [], pending = null, busy = false, aiState = await ai.status();

  const box = h('textarea', { rows: 1, placeholder: 'Ask or tell Brain anything', 'aria-label': 'Message', enterkeyhint: 'send' });
  const send = h('button.send', { 'aria-label': 'Send', html: ui.icons.send, disabled: true });
  const p = ui.page(el, { title: 'Assistant', actions: [{ icon: 'more', aria: 'More', onclick: e => ui.menu(e.currentTarget, [
    { label: 'Make My Tasks Clearer', onclick: () => handle('Make my tasks clearer') },
    { label: 'Clear Conversation', destructive: true, onclick: clearChat }]) }], toolbar: h('div.composer.glass', [box, send]) });
  const top = h('div'), thread = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', padding: '0 16px 110px' }, role: 'log', 'aria-live': 'polite' });
  p.content.append(top, thread);
  box.addEventListener('input', () => { send.disabled = !box.value.trim(); box.style.height = 'auto'; box.style.height = Math.min(120, box.scrollHeight) + 'px'; });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
  send.onclick = submit;
  function submit() { const t = box.value.trim(); if (!t || busy) return; box.value = ''; box.style.height = 'auto'; send.disabled = true; handle(t); }

  const u1 = msgs.watch(list => { all = list.sort((a, b) => a.createdAt - b.createdAt).slice(-80); drawThread(); all.filter(m => m.source === 'claude' && !m.read).forEach(m => msgs.update(m.id, { read: true })); }, { order: null });
  const u2 = sugg.watch(list => { suggestions = list.filter(s => s.status === 'pending'); drawTop(); }, { order: null });

  function drawTop() {
    top.innerHTML = '';
    if (aiState !== 'available') top.append(h('div.section', h('div.card', { style: { display: 'flex', gap: '12px', alignItems: 'flex-start' } }, [
      h('span', { style: { width: '28px', height: '28px', flex: 'none', color: 'var(--tint)' }, html: ui.icons.sparkle }),
      h('div', { style: { fontSize: '.9375rem', lineHeight: '1.4' } }, [h('b', ai.statusText(aiState)), h('div', { style: { color: 'var(--label-2)', marginTop: '2px' } }, 'Reminders, notes and “What’s on today?” still work. Open questions and rewriting need Apple Intelligence.')])])));
    if (suggestions.length) top.append(ui.section(`Suggestions · ${suggestions.length}`, suggestions.slice(0, 8).map(s => {
      const body = h('div', { style: { flex: '1', minWidth: '0' } }, [
        h('div', { style: { color: 'var(--label-2)', fontSize: '.875rem', textDecoration: 'line-through' } }, s.from),
        h('div', { style: { fontWeight: '600', margin: '2px 0' } }, s.to),
        s.why ? h('div', { style: { color: 'var(--label-2)', fontSize: '.8125rem' } }, s.why) : null,
        h('div', { style: { marginTop: '4px' } }, ui.aiMark(s.source === 'claude' ? 'Claude' : 'Apple Intelligence')),
        h('div', { style: { display: 'flex', gap: '8px', marginTop: '10px' } }, [
          h('button.chip.on', { style: { height: '32px' }, onclick: () => apply(s) }, 'Use This'),
          h('button.chip', { style: { height: '32px', background: 'var(--fill-2)' }, onclick: () => sugg.update(s.id, { status: 'dismissed' }) }, 'Keep Mine')])]);
      return h('div.row', { style: { alignItems: 'flex-start', paddingTop: '12px', paddingBottom: '12px' } }, [body]);
    }), [suggestions.some(s => s.source === 'claude') ? 'Some were suggested by Claude during a check-in.' : null, suggestions.some(s => s.source === 'device') ? 'Some were written by Apple Intelligence on your iPhone.' : null, 'Nothing changes until you tap Use This.'].filter(Boolean).join(' ')));
  }
  async function apply(s) {
    const OK = { tasks: ['title', 'notes'], notes: ['title', 'body'], habits: ['name', 'cue'], goals: ['title'] };
    if (!OK[s.col]?.includes(s.field)) { sugg.update(s.id, { status: 'dismissed' }); return; }
    const col = db.col(s.col);
    const cur = await col.get(s.docId).catch(() => null);
    if (!cur) { ui.toast('That item is gone'); sugg.update(s.id, { status: 'dismissed' }); return; }
    if ((cur[s.field] || '') !== s.from) { ui.toast('You changed it since, so it was left alone'); sugg.update(s.id, { status: 'dismissed' }); return; }
    try { await col.update(s.docId, { [s.field]: s.to }); } catch { ui.toast('Couldn’t update it'); return; }
    sugg.update(s.id, { status: 'applied' }); ui.haptic('success');
    ui.toast('Updated', { action: 'Undo', onAction: () => { col.update(s.docId, { [s.field]: s.from }); sugg.update(s.id, { status: 'pending' }); } });
  }

  function drawThread() {
    thread.innerHTML = '';
    if (!all.length) {
      thread.append(h('div', { style: { textAlign: 'center', padding: '24px 8px 8px' } }, [
        h('div', { style: { width: '64px', height: '64px', margin: '0 auto 12px', borderRadius: '20px', display: 'grid', placeItems: 'center', color: '#fff', background: 'linear-gradient(150deg,#0a84ff,#00c7be 60%,#34c759)' }, html: ui.icons.sparkle }),
        h('div', { style: { font: '700 1.25rem/1.3 var(--font)' } }, 'How can I help?'),
        h('div', { style: { color: 'var(--label-2)', marginTop: '4px' } }, 'Set reminders, save notes, plan your day, or ask about your sleep and habits.')]),
        h('div.suggest', { style: { padding: '8px 0', justifyContent: 'center' } }, STARTERS.map(s => h('button', { onclick: () => handle(s) }, s))));
      return;
    }
    let lastDay = '';
    all.forEach((m, i) => {
      const d = ui.dayKey(m.createdAt);
      if (d !== lastDay) { lastDay = d; thread.append(h('div', { style: { textAlign: 'center', fontSize: '.75rem', color: 'var(--label-2)', fontWeight: '600', margin: '8px 0 2px' } }, `${ui.relDay(d)} ${ui.timeStr(m.createdAt)}`)); }
      const b = h('div.bubble.' + (m.role === 'user' ? 'me' : 'them'), [m.text]);
      if (m.role !== 'user' && m.source === 'device') b.append(h('span.b-meta', [ui.aiMark()]));
      if (m.role !== 'user' && m.source === 'claude') b.append(h('span.b-meta', [ui.aiMark('Claude check-in')]));
      if (m.role === 'user' && m.replyTo) b.append(h('span.b-meta', 'Reply for Claude'));
      if (m.role !== 'user' && m.ref?.url) b.append(h('button', { style: { display: 'block', marginTop: '6px', color: 'var(--tint-text)', fontWeight: '600' }, onclick: () => { location.hash = m.ref.url; } }, m.ref.label || 'Open'));
      thread.append(b);
      if (m.chips && i === all.length - 1) thread.append(h('div.suggest', { style: { padding: '0' } }, m.chips.map(c => h('button', { onclick: () => handle(c) }, c))));
      if (i === all.length - 1 && openQuestion()) thread.append(h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', display: 'flex', gap: '8px', alignItems: 'center' } }, ['Your next message goes to Claude.',
        h('button', { style: { color: 'var(--tint-text)', fontWeight: '600', minHeight: '32px' }, onclick: () => { skipReply = true; drawThread(); } }, 'Ask Brain Instead')]));
    });
    if (busy) thread.append(h('div.bubble.them', { 'aria-label': 'Thinking' }, h('span.shimmer', { style: { display: 'inline-block', width: '64px', height: '14px', borderRadius: '7px' } })));
    requestAnimationFrame(() => { p.body.scrollTop = p.body.scrollHeight; });
  }

  const say = (text, extra = {}) => msgs.addLocal({ role: 'assistant', text, source: 'rules', ...extra });
  async function clearChat() {
    if (!(await ui.actions('Clear the conversation? Your tasks and notes stay.', [{ label: 'Clear Conversation', destructive: true, value: 1 }]))) return;
    all.forEach(m => msgs.remove(m.id));
  }

  // ---- the brain of the assistant -----------------------------------------------------------------------
  // If Claude's latest check-in asked something and you haven't answered, your next message is a reply for Claude.
  const openQuestion = () => { const last = all[all.length - 1]; return last && last.source === 'claude' && last.role === 'assistant' && (last.asks || /\?\s*$/.test(last.text)) && !skipReply ? last : null; };
  let skipReply = false;
  async function handle(text) {
    const q = openQuestion();
    if (q) {
      msgs.addLocal({ role: 'user', text, replyTo: q.id });
      say('Got it. Claude will see your answer at the next check-in.');
      return;
    }
    skipReply = false;
    msgs.addLocal({ role: 'user', text });
    busy = true; drawThread();
    try { await respond(text.trim()); } catch (e) { say('Something went wrong: ' + (e.message || e)); }
    busy = false; drawThread();
  }

  async function respond(t) {
    const low = t.toLowerCase().replace(/[’‘]/g, "'");
    // Answering a question Brain asked ("When should I remind you?")
    if (pending?.kind === 'when') {
      const it = pending; pending = null;
      if (/^(no|none|no reminder|skip|never ?mind)/.test(low)) return makeTask(it.title, null);
      const r = parseWhen(/^(in|at|on|tomorrow|tonight|today|next|every|mon|tue|wed|thu|fri|sat|sun)/.test(low) ? t : 'at ' + t);
      if (r.at || r.repeat) return makeTask(it.title, r);
      pending = it; return say('I didn’t catch a time. Try “tomorrow at 9” or “in 2 hours”.', { chips: whenChips() });
    }
    if (pending?.kind === 'habitTime') {
      const it = pending; pending = null;
      if (/^(no|none|no reminder|skip|never ?mind)/.test(low)) return makeHabit(it.name, []);
      const { times } = habitTimes(t);
      if (times.length) return makeHabit(it.name, times);
      pending = it; return say('I didn’t catch a time. Try “morning”, “night” or “7:30 am”.', { chips: habitChips() });
    }
    if (pending?.kind === 'habitName') { pending = null; return habitFrom('add a habit ' + t); }
    pending = null;
    let m;
    // Habits: "add a habit: brush my teeth, morning and night", "track flossing every night as a habit"
    if (/\bhabits?\b/.test(low) && /\b(add|make|create|start|set ?up|track|new|build|want)\b/.test(low)) return habitFrom(t);
    if ((m = t.match(/^(?:please\s+)?(?:remind me|set a reminder|reminder)(?:\s+(?:to|about))?\s+(.+)/i))) return taskFrom(m[1], true);
    if ((m = t.match(/^(?:add|new|create)?\s*(?:a\s+)?(?:task|to-?do)s?[:\s]+(.+)/i))) return taskFrom(m[1], false);
    if ((m = t.match(/^(?:note|add a note|new note|write down|jot down|remember that)[:\s]+(.+)/i))) return makeNote(m[1]);
    if (/\b(what'?s|what is|whats)\b.*\b(today|my day|on deck|planned)\b|^(plan my day|agenda|my day)\b/.test(low)) return today();
    if (/\b(sleep|slept)\b/.test(low)) return sleep();
    if (/\b(clearer|tidy|clean ?up|rewrite|reword)\b.*\b(tasks?|reminders?|notes?|list)\b|^make my tasks clearer/.test(low)) return tidy();
    if (aiState !== 'available') aiState = await ai.status();
    if (aiState !== 'available') return say('I can set reminders, save notes, sum up your day, and tell you how you slept. For other questions, turn on Apple Intelligence in iPhone Settings.', { chips: STARTERS.slice(0, 2) });
    // Let the on-device model sort out what was meant
    const cls = await ai.json(`Message: "${t}"`, { instructions: 'Classify a message sent to a personal assistant app. intent is "habit" if they want to build or track something they do every day, "task" if the person wants to do or be reminded of something once, "note" if they want something saved, otherwise "question". For task or note, title is a short clear title. when is any time phrase they used, or "".', example: { intent: 'task', title: 'Call the dentist', when: 'friday at 9' } }).catch(() => null);
    if (cls?.intent === 'habit' && cls.title) return habitFrom(`add a habit ${cls.title} ${cls.when || ''}`);
    if (cls?.intent === 'task' && cls.title) return taskFrom(`${cls.title} ${cls.when || ''}`.trim(), /remind/.test(low));
    if (cls?.intent === 'note' && cls.title) return makeNote(t);
    const context = await snapshot();
    const answer = await ai.text(`About me right now:\n${context}\n\nMy message: ${t}`, { instructions: 'You are Brain, a personal assistant inside the user’s own app. Answer in 1 to 4 short sentences, warm and practical. Use only the facts given; if you don’t know, say so. You cannot browse the web.' });
    return msgs.addLocal({ role: 'assistant', text: answer.trim(), source: 'device' });
  }

  // ---- Habits ----
  const SLOTS = { morning: [8, 0], afternoon: [13, 0], evening: [19, 0], night: [21, 30], bedtime: [21, 30] };
  const habitChips = () => ['Morning', 'Night', 'Morning and night', 'No reminder'];
  function habitTimes(text) {
    const low = text.toLowerCase(), times = [], seen = new Set();
    const push = (hour, minute) => { const k = hour * 60 + minute; if (!seen.has(k)) { seen.add(k); times.push({ hour, minute }); } };
    for (const m of low.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/g)) {
      let hr = +m[1] % 12; if (m[3][0] === 'p') hr += 12; push(hr, +(m[2] || 0));
    }
    for (const m of low.matchAll(/\b(morning|afternoon|evening|night|bedtime|before bed)s?\b/g)) { const [hr, mi] = SLOTS[m[1] === 'before bed' ? 'bedtime' : m[1]]; push(hr, mi); }
    if (!times.length && /\b(twice a day|twice daily|two times a day)\b/.test(low)) { push(8, 0); push(21, 30); }
    return { times: times.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute)) };
  }
  function habitFrom(t) {
    let body = t.trim(), m;
    if ((m = body.match(/^(?:please\s+)?(?:add|make|track|set up)\s+(.+?)\s+as\s+(?:a\s+)?(?:new\s+)?(?:daily\s+)?habit\b(.*)$/i))) body = m[1] + ' ' + m[2];
    else body = body.replace(/^.*?\bhabits?\b(?:\s+(?:of|to|for|called|named))?[\s:.,!-]*/i, '');
    const { times } = habitTimes(body);
    let name = body.split(/[,.;!?]|\s+(?:and|—|-)\s+/)[0]
      .replace(/\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)(?![a-z])/gi, '')
      .replace(/\b(?:every|each|in the|at|before|after|one in the|once in the)?\s*(?:morning|afternoon|evening|night|bedtime|bed)s?\b/gi, '')
      .replace(/\b(?:once|twice|daily|every day|each day|a day)\b/gi, '')
      .replace(/\s+(?:at|in|on|and|every|each)\s*$/i, '').replace(/\s+/g, ' ').trim();
    name = cap(name);
    if (!name) { pending = { kind: 'habitName' }; return say('What habit should I add?'); }
    if (!times.length) { pending = { kind: 'habitTime', name }; return say(`When should I remind you to do “${name}”?`, { chips: habitChips() }); }
    return makeHabit(name, times);
  }
  async function makeHabit(name, times) {
    const hs = db.col('habits'), list = await hs.list({ order: null }).catch(() => []);
    const dup = list.find(x => !x.archived && x.name.toLowerCase() === name.toLowerCase());
    const colors = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#30b0c7', '#007aff', '#a2845e', '#ff6482'];
    if (dup) { hs.update(dup.id, { remind: times }); }
    else hs.addLocal({ name, color: colors[list.length % colors.length], cue: '', remind: times, log: {}, archived: false });
    if (times.length) { try { const st = await native.notifications.status(); if (!st?.authorized) await native.notifications.request(); } catch {} }
    ui.haptic('success');
    const at = times.map(x => ui.timeStr(new Date(2000, 0, 1, x.hour, x.minute).getTime()));
    const when = at.length ? ` I’ll remind you every day at ${at.length > 1 ? at.slice(0, -1).join(', ') + ' and ' + at[at.length - 1] : at[0]}.` : '';
    return say(`${dup ? 'Updated' : 'Added'} the habit “${name}”.${when} You can change the times in Habits.`, { ref: { url: '#/habits', label: 'Open Habits' } });
  }

  const whenChips = () => ['In 1 hour', 'Tonight at 8', 'Tomorrow at 9 AM', 'No reminder'];
  function taskFrom(phrase, wantsReminder) {
    const r = parseWhen(phrase);
    const title = cap((r.rest || phrase).replace(/\s+(at|on|by)$/i, '').trim());
    if (!r.at && !r.repeat && wantsReminder) { pending = { kind: 'when', title }; return say(`When should I remind you to ${lowerFirst(title)}?`, { chips: whenChips() }); }
    return makeTask(title, r.at || r.repeat ? r : null);
  }
  async function makeTask(title, r) {
    const data = { title, notes: '', done: false, flagged: false, due: null };
    if (r?.repeat) { data.repeat = r.repeat; data.due = ui.dayKey(); }
    else if (r?.at) { data.due = ui.dayKey(r.at); if (!r.at.allDay) data.remindAt = +r.at; }
    const id = tasks.addLocal(data);
    if (data.remindAt || data.repeat) { try { const st = await native.notifications.status(); if (!st?.authorized) await native.notifications.request(); } catch {} }
    ui.haptic('success');
    const when = data.repeat ? describeRepeat(data.repeat).toLowerCase() : data.remindAt ? describeAt(r.at).replace(/^(Today|Tomorrow|Tonight)/, w => w.toLowerCase()) : data.due ? ui.relDay(data.due).toLowerCase() : null;
    return say(data.remindAt || data.repeat ? `Done. I’ll remind you to ${lowerFirst(title)} ${when}.` : `Added “${title}” to Tasks${when ? ` for ${when}` : ''}.`, { ref: { url: '#/tasks', label: 'Open Tasks' }, taskId: id });
  }
  function makeNote(text) {
    const body = cap(text.trim()), title = body.split(/[.\n]/)[0].slice(0, 60);
    notes.addLocal({ title, body, pinned: false });
    return say(`Saved to Notes: “${title}”.`, { ref: { url: '#/notes', label: 'Open Notes' } });
  }

  async function snapshot() {
    const k = ui.dayKey(), lines = [`Today is ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}, ${ui.timeStr(Date.now())}.`];
    const [ts, hs, fs] = await Promise.all([tasks.list({ order: null }), db.col('habits').list({ order: null }), db.col('food').list({ order: null, filters: [['day', '==', k]] })].map(x => x.catch(() => [])));
    const open = ts.filter(x => !x.done && x.due && x.due <= k);
    lines.push(open.length ? `Due tasks: ${open.slice(0, 8).map(x => x.title).join('; ')}.` : 'No tasks due.');
    const hab = hs.filter(x => !x.archived);
    if (hab.length) lines.push(`Habits done today: ${hab.filter(x => x.log?.[k]).length} of ${hab.length}${hab.filter(x => !x.log?.[k]).length ? ` (left: ${hab.filter(x => !x.log?.[k]).map(x => x.name).join(', ')})` : ''}.`);
    if (fs.length) lines.push(`Eaten today: ${Math.round(fs.reduce((s, x) => s + (+x.cal || 0), 0))} calories.`);
    const ev = await events();
    if (ev.length) lines.push(`Calendar today: ${ev.map(e => `${e.allDay ? 'all day' : ui.timeStr(e.start)} ${e.title}`).join('; ')}.`);
    return lines.join('\n');
  }
  async function events() {
    if (!native.isNative()) return [];
    try {
      const s = new Date(); s.setHours(0, 0, 0, 0);
      const pick = JSON.parse(localStorage.getItem('brain.calendars') || 'null');
      return (await native.calendar.events(+s, +ui.addDays(s, 1), pick)).sort((a, b) => a.start - b.start);
    } catch { return []; }
  }
  async function today() {
    const k = ui.dayKey(), now = Date.now();
    const [ts, hs] = await Promise.all([tasks.list({ order: null }), db.col('habits').list({ order: null })].map(x => x.catch(() => [])));
    const ev = (await events()).filter(e => e.allDay || e.end > now);
    const due = ts.filter(x => !x.done && x.due && x.due <= k), over = due.filter(x => x.due < k && !x.repeat);
    const left = hs.filter(x => !x.archived && !x.log?.[k]);
    const parts = [];
    parts.push(ev.length ? `On your calendar: ${ev.slice(0, 5).map(e => `${e.allDay ? '' : ui.timeStr(e.start) + ' '}${e.title}`).join(', ')}${ev.length > 5 ? ` and ${ev.length - 5} more` : ''}.` : 'Nothing else on your calendar today.');
    parts.push(due.length ? `${due.length} task${due.length === 1 ? '' : 's'} due${over.length ? ` (${over.length} overdue)` : ''}: ${due.slice(0, 5).map(x => x.title).join(', ')}.` : 'No tasks due. Nice.');
    if (left.length) parts.push(`Habits left: ${left.map(x => x.name).join(', ')}.`);
    const plan = sessionPlan();
    if (plan) parts.push(plan);
    return say(parts.join('\n\n'), { ref: { url: '#/today', label: 'Open Today' } });
  }
  function sessionPlan() {
    try { const w = JSON.parse(localStorage.getItem('brain.todayWorkout') || 'null'); return w && w.day === ui.dayKey() ? `Workout: ${w.title}.` : null; } catch { return null; }
  }
  async function sleep() {
    if (!native.isNative()) return say('Sleep comes from Apple Health, so ask me in the Brain app on your iPhone.');
    const { night, sleepScore, scoreWord, fmtMin } = await import('/apps/health/score.js');
    let ns = []; try { ns = (await native.health.sleep(8)).map(night).filter(n => n.asleep > 60); } catch {}
    const n = ns[ns.length - 1];
    if (!n) return say('I don’t see any sleep data yet. Wear your Apple Watch to bed or turn on Sleep in the Health app.', { ref: { url: '#/health', label: 'Open Health' } });
    const s = sleepScore(n, ns.slice(0, -1), +localStorage.getItem('brain.sleepTarget') || 480);
    return say(`You slept ${fmtMin(n.asleep)} and woke up ${n.awakenings || 0} time${n.awakenings === 1 ? '' : 's'}. Sleep score: ${s.score} (${scoreWord(s.score)}). Health has the possible reasons and a plan for tonight.`, { ref: { url: '#/health', label: 'Open Health' } });
  }

  // "Make my tasks clearer": the on-device model proposes rewrites; nothing changes until you tap Use This.
  async function tidy() {
    if (aiState !== 'available') aiState = await ai.status();
    if (aiState !== 'available') return say('Rewriting needs Apple Intelligence. ' + ai.statusText(aiState) + '.');
    const ts = (await tasks.list({ order: null }).catch(() => [])).filter(x => !x.done).slice(0, 25);
    const seen = new Set(suggestions.map(s => s.docId));
    const vague = ts.filter(x => !seen.has(x.id) && x.title && (x.title.split(/\s+/).length <= 3 || /^(stuff|thing|that|it|call|email|fix|check|look into)\b/i.test(x.title))).slice(0, 8);
    if (!vague.length) return say('Your tasks already read clearly. Nothing to change.');
    let made = 0;
    for (const x of vague) {
      const out = await ai.json(`Task: "${x.title}"${x.notes ? `\nNotes: ${x.notes}` : ''}`, { instructions: 'Rewrite a to-do so it is clear and starts with a verb. Keep every fact; add nothing that is not there. If it is already clear, return the same text. why is under 10 words.', example: { better: 'Call Dr. Lee to book a cleaning', why: 'Starts with the action' } }).catch(() => null);
      const better = String(out?.better || '').trim().replace(/^["“]|["”]$/g, '');
      if (!better || better.toLowerCase() === x.title.toLowerCase() || better.length > 90) continue;
      // Guard against made-up rewrites: every meaningful word of the original must survive.
      const words = w => w.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(v => v.length >= 3).map(v => v.replace(/(ing|ed|s)$/, ''));
      const keep = words(better).join(' ');
      if (!words(x.title).every(v => keep.includes(v))) continue;
      sugg.addLocal({ col: 'tasks', docId: x.id, field: 'title', from: x.title, to: better, why: String(out.why || '').slice(0, 80), status: 'pending', source: 'device' });
      made++;
    }
    return msgs.addLocal({ role: 'assistant', text: made ? `I suggested clearer wording for ${made} task${made === 1 ? '' : 's'}. They’re at the top. Tap Use This or Keep Mine on each.` : 'I looked, and your tasks are already clear.', source: 'device' });
  }

  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const lowerFirst = s => s && !/^[A-Z]{2}/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
  drawTop();
  const q = sessionStorage.getItem('assistant.ask'); if (q) { sessionStorage.removeItem('assistant.ask'); setTimeout(() => handle(q), 400); }
  return { unmount: () => { u1(); u2(); } };
}
