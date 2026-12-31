// Habits with reminders.
// Data: habits { name, color, log: { 'YYYY-MM-DD': true }, archived, cue?, remind?: [{ hour, minute, weekday? }],
//               auto?: { metric: 'steps'|'exerciseMin'|'activeEnergy', goal } }  (auto: checked off from Apple Health)
//               perWeek?: 1-6 (null = every day), rest?: { 'YYYY-MM-DD': true } (rest days never break a streak)
const COLORS = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#30b0c7', '#007aff', '#a2845e', '#ff6482'];
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const habits = db.col('habits');
  let all = [];
  const p = ui.page(el, { title: 'Habits', actions: [{ icon: 'plus', aria: 'New habit', onclick: () => edit() }] });
  const host = h('div'); p.content.append(host);
  const unsub = habits.watch(list => { all = list.filter(x => !x.archived); render(); }, { order: 'createdAt', dir: 'asc' });
  const isRest = (hb, k) => !!hb.rest?.[k];
  const weekStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }; // Monday
  const weekCount = (hb, start) => { let n = 0; for (let i = 0; i < 7; i++) if (hb.log?.[ui.dayKey(ui.addDays(start, i))]) n++; return n; };
  // Daily: days in a row (rest days are skipped, not broken). Weekly: weeks in a row that hit the goal (this week counts once it's hit).
  const streak = hb => {
    if (hb.perWeek) { let n = 0, w = weekStart(new Date()); if (weekCount(hb, w) >= hb.perWeek) n++; w = ui.addDays(w, -7); while (weekCount(hb, w) >= hb.perWeek) { n++; w = ui.addDays(w, -7); } return n; }
    let n = 0, d = new Date(), k = ui.dayKey(d);
    if (!hb.log?.[k]) d = ui.addDays(d, -1);
    for (let guard = 0; guard < 3660; guard++) { k = ui.dayKey(d); if (hb.log?.[k]) n++; else if (!isRest(hb, k)) break; d = ui.addDays(d, -1); }
    return n;
  };
  const rate30 = hb => {
    if (hb.perWeek) { let met = 0; for (let i = 1; i <= 4; i++) if (weekCount(hb, ui.addDays(weekStart(new Date()), -7 * i)) >= hb.perWeek) met++; return Math.round(met / 4 * 100); }
    let n = 0, rest = 0; for (let i = 0; i < 30; i++) { const k = ui.dayKey(ui.addDays(new Date(), -i)); if (hb.log?.[k]) n++; else if (isRest(hb, k)) rest++; } return Math.round(n / Math.max(1, 30 - rest) * 100);
  };
  const tm = r => new Date(2000, 0, 1, r.hour, r.minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  function render() {
    host.innerHTML = '';
    const today = ui.dayKey();
    const done = all.filter(x => x.log?.[today] || (x.perWeek && weekCount(x, weekStart(new Date())) >= x.perWeek)).length;
    host.append(h('div.stat-grid', [
      h('div.stat', [h('div.k', { style: { '--dot': '#ff6482' } }, [h('i'), 'Today']), h('div.v.num', [String(done), h('small', ` of ${all.length}`)])]),
      h('div.stat', [h('div.k', { style: { '--dot': 'var(--orange)' } }, [h('i'), 'Best Streak']), h('div.v.num', [String(Math.max(0, ...all.map(streak))), h('small', ' days')])])]));
    if (!all.length) { host.append(ui.empty('No habits yet', 'Add something you want to do every day, and Brain can remind you.', 'check')); return; }
    const days = [...Array(7)].map((_, i) => ui.addDays(new Date(), i - 6));
    all.forEach((hb, i) => {
      const col = hb.color || COLORS[i % COLORS.length];
      const on = !!hb.log?.[today], s = streak(hb);
      const big = h('button', { 'aria-label': (on ? 'Undo ' : 'Complete ') + hb.name, 'aria-pressed': String(on),
        style: { width: '52px', height: '52px', borderRadius: '26px', flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', transition: 'transform .2s var(--ease), background .2s',
          background: on ? col : 'transparent', border: on ? '0' : `2.5px solid ${col}` },
        onclick: e => { e.stopPropagation(); ui.haptic(on ? 'light' : 'success'); big.animate([{ transform: 'scale(.85)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.34,1.56,.64,1)' }); habits.update(hb.id, { ['log.' + today]: !on }); if (!on) cheer(hb); },
        html: on ? ui.icons.check : '' });
      big.querySelector('svg')?.setAttribute('style', 'width:26px;height:26px');
      const dots = h('div', { style: { display: 'flex', gap: '6px', marginTop: '10px' } }, days.map(d => {
        const k = ui.dayKey(d), v = !!hb.log?.[k], rest = !v && isRest(hb, k);
        // Tap cycles: not done → done → rest day → not done
        return h('button', { 'aria-label': `${hb.name}, ${d.toLocaleDateString(undefined, { weekday: 'long' })}: ${v ? 'done' : rest ? 'rest day' : 'not done'}`, onclick: e => { e.stopPropagation(); ui.haptic('selection');
            habits.update(hb.id, v ? { ['log.' + k]: false, ['rest.' + k]: true } : rest ? { ['rest.' + k]: false } : { ['log.' + k]: true }); },
          style: { flex: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', minHeight: '44px', justifyContent: 'center' } }, [
          h('span', { style: { fontSize: '.6875rem', color: 'var(--label-2)', fontWeight: '600' } }, DAYS[d.getDay()]),
          h('span', { style: { width: '22px', height: '22px', borderRadius: '11px', background: v ? col : rest ? 'transparent' : 'var(--fill-2)', border: rest ? '2px dashed var(--label-3, #8e8e93)' : '0', boxSizing: 'border-box' } })]);
      }));
      const wk = hb.perWeek ? weekCount(hb, weekStart(new Date())) : 0;
      const meta = [hb.perWeek ? `${Math.min(wk, hb.perWeek)} of ${hb.perWeek} this week${wk >= hb.perWeek ? ', done' : ''}` : null,
        s ? `${s}-${hb.perWeek ? 'week' : 'day'} streak` : hb.perWeek ? null : 'Start today', `${rate30(hb)}% ${hb.perWeek ? 'of weeks' : 'this month'}`, hb.remind?.length ? hb.remind.map(tm).join(', ') : null].filter(Boolean).join(' · ');
      host.append(h('div.section', h('div.card', { onclick: () => edit(hb), style: { cursor: 'pointer' } }, [
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '14px' } }, [big,
          h('div', { style: { flex: '1', minWidth: '0' } }, [h('div', { style: { font: '600 1.0625rem var(--font)' } }, hb.name), h('div', { style: { color: 'var(--label-2)', fontSize: '.875rem', marginTop: '2px' } }, meta)]),
          hb.remind?.length ? h('span', { 'aria-label': 'Has reminders', html: ui.icons.bell, style: { width: '18px', height: '18px', color: 'var(--label-2)', display: 'inline-flex' } }) : null]),
        dots])));
    });
  }

  // Small moments: a streak milestone, or the last habit of the day
  function cheer(hb) {
    const n = streak({ ...hb, log: { ...hb.log, [ui.dayKey()]: true } });
    const others = all.filter(x => x.id !== hb.id && !x.log?.[ui.dayKey()] && !(x.perWeek && weekCount(x, weekStart(new Date())) >= x.perWeek)).length;
    if ([7, 14, 30, 50, 100, 200, 365].includes(n) && !hb.perWeek) ui.toast(`${n}-day streak on ${hb.name}`, { icon: 'star', color: 'var(--orange)' });
    else if (!others && all.length > 1) ui.toast('All habits done today', { icon: 'check', color: 'var(--green)' });
  }
  function edit(hb = {}) {
    const name = ui.input(hb.name, { placeholder: 'e.g. Read 10 pages' });
    const cue = ui.input(hb.cue, { placeholder: 'Reminder message (optional)' });
    let color = hb.color || COLORS[all.length % COLORS.length];
    let times = (hb.remind || []).map(r => ({ ...r }));
    const sw = h('div', { style: { display: 'flex', gap: '10px', padding: '12px 16px', flexWrap: 'wrap' } });
    const draw = () => { sw.innerHTML = ''; COLORS.forEach(c => sw.append(h('button', { 'aria-label': 'Color', onclick: () => { color = c; draw(); }, style: { width: '36px', height: '36px', borderRadius: '18px', background: c, outline: c === color ? '3px solid var(--label-2)' : 'none', outlineOffset: '2px' } }))); };
    draw();
    // Check off automatically from Apple Health
    const AUTO = [['', 'Off'], ['steps', 'Steps'], ['exerciseMin', 'Exercise Minutes'], ['activeEnergy', 'Active Calories']];
    const metric = h('select', { 'aria-label': 'Check off automatically' }, AUTO.map(([v, l]) => h('option', { value: v }, l)));
    metric.value = hb.auto?.metric || '';
    const goal = ui.input(hb.auto?.goal || '', { type: 'number', inputmode: 'numeric', right: true, placeholder: '8000' });
    const goalRow = ui.field('Goal', goal);
    const syncAuto = () => { goalRow.style.display = metric.value ? '' : 'none'; if (metric.value && !goal.value) goal.value = { steps: 8000, exerciseMin: 30, activeEnergy: 500 }[metric.value]; };
    metric.onchange = syncAuto;
    name.addEventListener('change', () => { const m = /(\d[\d,.]*)\s*(k)?\s*steps/i.exec(name.value); if (m && !metric.value) { metric.value = 'steps'; goal.value = Math.round(parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1)); syncAuto(); } });
    syncAuto();
    const freq = h('select', { 'aria-label': 'How often' }, [['', 'Every Day'], ...[1, 2, 3, 4, 5, 6].map(n => [String(n), `${n} time${n > 1 ? 's' : ''} a week`])].map(([v, l]) => h('option', { value: v }, l)));
    freq.value = hb.perWeek ? String(hb.perWeek) : '';
    name.addEventListener('change', () => { const m = /\b(\d|once|twice)\s*(x|times)?\s*(a|per)\s*week\b/i.exec(name.value); if (m && !freq.value) freq.value = String({ once: 1, twice: 2 }[m[1].toLowerCase()] || m[1]); });
    const timesHost = h('div');
    const drawTimes = () => {
      timesHost.innerHTML = '';
      const rows = times.map((r, i) => {
        const t = ui.input(`${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`, { type: 'time', right: true });
        t.onchange = () => { const [hh, mm] = t.value.split(':').map(Number); times[i] = { ...times[i], hour: hh, minute: mm }; };
        return h('div.row', [h('span.title', { style: { flex: 1 } }, 'Remind at'), t, h('button.nav-btn.icon-only', { 'aria-label': 'Remove reminder', html: ui.icons.close, onclick: () => { times.splice(i, 1); drawTimes(); } })]);
      });
      timesHost.append(ui.section('Reminders', [...rows, ui.row({ title: 'Add Reminder', tint: true, onclick: () => { times.push({ hour: 8, minute: 0 }); drawTimes(); } })],
        'Brain sends a notification at these times every day. Mark it Done right from the notification.'));
    };
    drawTimes();
    const s = ui.sheet({ title: hb.id ? 'Edit Habit' : 'New Habit', done: hb.id ? 'Save' : 'Add', onDone: async () => {
      if (!name.value.trim()) { ui.toast('Name your habit', { icon: 'info', color: 'var(--orange)' }); return false; }
      const data = { name: name.value.trim(), color, cue: cue.value.trim(), remind: times, perWeek: +freq.value || null, auto: metric.value && +goal.value > 0 ? { metric: metric.value, goal: +goal.value } : null };
      if (data.auto) { localStorage.setItem('brain.healthAsked', '1'); native.health.request().catch(() => {}); }
      if (times.length && native.isNative()) { try { const st = await native.notifications.status(); if (!st?.authorized) await native.notifications.request(); } catch {} }
      hb.id ? habits.update(hb.id, data) : habits.addLocal({ ...data, log: {}, archived: false });
    } });
    s.body.append(h('div', { style: { height: '4px' } }), ui.section(null, [h('div.row', name), h('div.row', cue)]), ui.section(null, [ui.field('How Often', freq)], 'Tap a day under the habit to mark it done, then again for a rest day. Rest days never break your streak.'), ui.section('Color', [sw]), timesHost,
      ui.section('Check Off Automatically', [ui.field('From Apple Health', metric), goalRow], 'Brain ticks this habit for you once you hit the goal. Your Health data stays on your iPhone.'),
      hb.id ? ui.section(null, [ui.row({ title: 'Archive Habit', danger: true, onclick: () => { habits.update(hb.id, { archived: true }); s.close(); ui.toast('Archived', { action: 'Undo', onAction: () => habits.update(hb.id, { archived: false }) }); } })], 'Archived habits keep their history.') : null);
    if (!hb.id) setTimeout(() => name.focus(), 350);
  }
  return { unmount: unsub };
}
