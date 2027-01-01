// Shifts and tips (top of Notes → Work). Start a shift with one tap, end it and log tips.
// Data: shifts { start, end?, role?: 'togo'|'host', tips?, cash?, note?, moneyId? }   meta/work { wage: { togo, host } }
// Tips are also added to Money as income (optional). Pay is an estimate: hourly wage × hours + tips.
// Unlike phone orders, shifts are kept (they're your own earnings, no customer info).
export const hoursOf = s => Math.max(0, ((s.end || Date.now()) - s.start) / 36e5);
export const weekStart = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return +x; }; // Monday
export const ROLES = [['togo', 'To-Go'], ['host', 'Host']];
export const roleName = r => (ROLES.find(x => x[0] === r) || [, ''])[1];
export const payOf = (s, wage = {}) => hoursOf(s) * (+wage[s.role || 'togo'] || 0) + (+s.tips || 0);
export function weekStats(shifts, from = weekStart(), wage = {}) {
  const xs = shifts.filter(s => s.end && s.start >= from && s.start < from + 7 * 864e5);
  const tips = xs.reduce((a, s) => a + (+s.tips || 0), 0), hrs = xs.reduce((a, s) => a + hoursOf(s), 0);
  const hasWage = xs.some(s => +wage[s.role || 'togo'] > 0), pay = xs.reduce((a, s) => a + payOf(s, wage), 0);
  return { n: xs.length, tips, hrs, pay, hasWage, perHour: hrs > 0.25 ? (hasWage ? pay : tips) / hrs : null };
}
const money = n => '$' + (Math.round(n * 100) / 100).toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const dur = hrs => { const m = Math.round(hrs * 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };

export function createShifts(ctx) {
  const { ui, db } = ctx; const { h } = ui;
  const col = db.col('shifts');
  let all = [], onChange = () => {}, tick = null, wage = {};
  db.meta('work').watch(m => { wage = m.wage || {}; onChange(); });
  const unsub = col.watch(l => { all = l.sort((a, b) => b.start - a.start); onChange(); }, { order: null });
  const time = ms => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const day = ms => new Date(ms).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const current = () => all.find(s => !s.end);

  function render(host) {
    clearInterval(tick);
    const cur = current(), wk = weekStats(all, weekStart(), wage), last = weekStats(all, weekStart() - 7 * 864e5, wage);
    const rows = [];
    if (cur) {
      const sub = h('span');
      const upd = () => { sub.textContent = `${cur.role ? roleName(cur.role) + ' · ' : ''}Since ${time(cur.start)} · ${dur(hoursOf(cur))}`; };
      upd(); tick = setInterval(() => { if (!sub.isConnected) return clearInterval(tick); upd(); }, 30e3);
      rows.push(ui.row({ left: ui.glyph('#34c759', 'clock'), title: 'On shift', sub, right: h('button', { onclick: e => { e.stopPropagation(); endShift(cur); }, style: { height: '32px', padding: '0 14px', borderRadius: '16px', background: 'var(--red)', color: '#fff', fontWeight: '600', fontSize: '.875rem' } }, 'End Shift') }));
    } else rows.push(ui.row({ left: ui.glyph('#ff3b30', 'clock'), title: 'Start Shift', tint: true, onclick: startShift }));
    const big = wk.hasWage ? wk.pay : wk.tips;
    const bits = wk.n ? [`${wk.n} shift${wk.n === 1 ? '' : 's'}`, dur(wk.hrs), wk.hasWage && wk.tips ? `${money(wk.tips)} tips` : null, wk.perHour ? `${money(wk.perHour)}/hr${wk.hasWage ? '' : ' in tips'}` : null].filter(Boolean).join(' · ') : 'No finished shifts yet';
    rows.push(ui.row({ title: wk.hasWage ? 'This Week · Est. Pay' : 'This Week', sub: bits + (wk.n && !wk.hasWage ? ' · Add your hourly pay to see earnings' : ''), right: h('span.num', { style: { fontWeight: '700', fontSize: '1.0625rem', color: 'var(--green)' } }, money(big)), chevron: true, onclick: history }));
    host.append(ui.section('Shifts', rows));
  }

  async function startShift() {
    if (current()) return;
    const last = localStorage.getItem('shifts.role') || 'togo';
    const role = await ui.actions('Start Shift', ROLES.map(([v, l]) => ({ label: l + (v === last ? ' (last time)' : ''), value: v })));
    if (!role || current()) return;
    localStorage.setItem('shifts.role', role);
    col.addLocal({ start: Date.now(), role }); ui.haptic('success'); ui.toast(`${roleName(role)} shift started. Have a good one!`, { icon: 'clock' });
  }
  function payRates() {
    const inputs = ROLES.map(([v]) => ui.input(wage[v] || '', { type: 'number', inputmode: 'decimal', placeholder: '0.00', right: true }));
    ui.sheet({ title: 'Hourly Pay', done: 'Save', onDone: () => { db.meta('work').set({ wage: Object.fromEntries(ROLES.map(([v], i) => [v, +inputs[i].value || 0])) }); } })
      .body.append(ui.section(null, ROLES.map(([, l], i) => ui.field(l, inputs[i])), 'Before taxes. Brain estimates your pay as hours × rate + tips. Your paycheck may differ.'));
  }
  function endShift(s) {
    const card = ui.input('', { type: 'number', inputmode: 'decimal', placeholder: '0', right: true });
    const cash = ui.input('', { type: 'number', inputmode: 'decimal', placeholder: '0', right: true });
    const note = ui.input('', { placeholder: 'Optional', right: true });
    let toMoney = localStorage.getItem('shifts.toMoney') !== '0';
    const end = Date.now();
    const sh = ui.sheet({ title: 'End Shift', done: 'Save', onDone: () => {
      const tips = (+card.value || 0) + (+cash.value || 0);
      const data = { end, tips, card: +card.value || 0, cash: +cash.value || 0, note: note.value.trim() };
      if (toMoney && tips > 0) data.moneyId = db.col('money').addLocal({ amount: tips, note: 'Tips', kind: 'income', day: ui.dayKey(new Date(s.start)), shift: s.id });
      localStorage.setItem('shifts.toMoney', toMoney ? '1' : '0');
      col.update(s.id, data);
      const est = payOf({ ...s, ...data }, wage);
      ui.toast(+wage[s.role || 'togo'] ? `${dur((end - s.start) / 36e5)} · about ${money(est)} earned` : tips ? `${money(tips)} in tips over ${dur((end - s.start) / 36e5)}` : `Shift saved · ${dur((end - s.start) / 36e5)}`, { icon: 'check' });
    } });
    sh.body.append(h('div', { style: { textAlign: 'center', color: 'var(--label-2)', padding: '6px 0 14px' } }, `${time(s.start)} to ${time(end)} · ${dur((end - s.start) / 36e5)}`),
      ui.section('Tips', [ui.field('Card Tips', card), ui.field('Cash Tips', cash), ui.field('Note', note)], 'Leave blank if you didn’t get any.'),
      ui.section(null, [ui.row({ title: 'Add Tips to Money', sub: 'Counts as income on the day you worked', right: ui.toggle(toMoney, v => { toMoney = v; }) })]));
    setTimeout(() => card.focus(), 350);
  }
  function edit(s) {
    const iso = ms => new Date(ms - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    const st = ui.input(iso(s.start), { type: 'datetime-local', right: true }), en = ui.input(s.end ? iso(s.end) : '', { type: 'datetime-local', right: true });
    const card = ui.input(s.card ?? s.tips ?? '', { type: 'number', inputmode: 'decimal', right: true }), cash = ui.input(s.cash || '', { type: 'number', inputmode: 'decimal', right: true });
    const note = ui.input(s.note || '', { placeholder: 'Optional', right: true });
    const role = h('select', { 'aria-label': 'Role' }, ROLES.map(([v, l]) => h('option', { value: v }, l))); role.value = s.role || 'togo';
    const sh = ui.sheet({ title: 'Shift', done: 'Save', onDone: () => {
      const start = +new Date(st.value), end = en.value ? +new Date(en.value) : null;
      if (!start || (end && end <= start)) { ui.toast('Check the start and end times', { icon: 'info', color: 'var(--orange)' }); return false; }
      const tips = (+card.value || 0) + (+cash.value || 0);
      col.update(s.id, { start, end, role: role.value, tips, card: +card.value || 0, cash: +cash.value || 0, note: note.value.trim() });
      if (s.moneyId) db.col('money').update(s.moneyId, { amount: tips, day: ui.dayKey(new Date(start)) });
    } });
    sh.body.append(ui.section(null, [ui.field('Role', role), ui.field('Start', st), ui.field('End', en)]), ui.section('Tips', [ui.field('Card Tips', card), ui.field('Cash Tips', cash), ui.field('Note', note)]),
      h('div.section', h('button.btn.destructive', { onclick: () => { sh.close(); const { id, ...keep } = s; col.remove(id); if (s.moneyId) db.col('money').remove(s.moneyId);
        ui.toast('Shift deleted', { action: 'Undo', onAction: () => { col.set(id, keep); } }); } }, 'Delete Shift')));
  }
  function history() {
    const sh = ui.sheet({ title: 'Shifts', medium: false });
    const draw = () => {
      sh.body.innerHTML = '';
      const done = all.filter(s => s.end);
      sh.body.append(ui.section(null, [ui.row({ title: 'Hourly Pay', detail: ROLES.filter(([v]) => +wage[v]).map(([v, l]) => `${l} ${money(+wage[v])}`).join(' · ') || 'Not set', chevron: true, onclick: () => { sh.close(); setTimeout(payRates, 300); } })]));
      if (!done.length) { sh.body.append(ui.empty('No shifts yet', 'Start a shift when you clock in, end it when you leave, and log any tips.', 'clock')); return; }
      const weeks = {};
      done.forEach(s => (weeks[weekStart(new Date(s.start))] ||= []).push(s));
      Object.entries(weeks).sort((a, b) => b[0] - a[0]).slice(0, 12).forEach(([w, xs]) => {
        const st = weekStats(xs, +w, wage);
        const head = +w === weekStart() ? 'This Week' : 'Week of ' + new Date(+w).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        sh.body.append(ui.section(`${head} · ${money(st.hasWage ? st.pay : st.tips)}`, xs.map(s => ui.row({ title: day(s.start) + (s.role ? ' · ' + roleName(s.role) : ''), sub: `${time(s.start)} to ${time(s.end)} · ${dur(hoursOf(s))}${s.tips ? ` · ${money(+s.tips)} tips` : ''}${s.note ? ' · ' + s.note : ''}`,
          right: h('span.num', { style: { fontWeight: '600' } }, money(st.hasWage ? payOf(s, wage) : +s.tips || 0)), chevron: true, onclick: () => { sh.close(); setTimeout(() => edit(s), 300); } })),
          `${dur(st.hrs)}${st.hasWage && st.tips ? ` · ${money(st.tips)} tips` : ''}${st.perHour ? ` · ${money(st.perHour)}/hr` : ''}${st.hasWage ? ' · estimated before taxes' : ''}`));
      });
    };
    draw();
  }
  return { render, set onChange(f) { onChange = f; }, unmount: () => { clearInterval(tick); unsub(); } };
}
