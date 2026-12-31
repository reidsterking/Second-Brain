// Health: last night's sleep (Brain's own score), possible reasons for wake-ups, what to do tonight,
// and a weekly plan from your activity. Reads Apple Health on the phone; nothing is uploaded.
import { night, sleepScore, scoreWord, factors, tonight, weekPlan, fmtMin, clock } from './score.js';
import * as ai from '/core/ai.js';

export function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const p = ui.page(el, { title: 'Health', actions: [{ icon: 'info', aria: 'About the sleep score', onclick: about }] });
  const host = h('div'); p.content.append(host);
  const target = () => +localStorage.getItem('brain.sleepTarget') || 480;

  async function load() {
    host.innerHTML = '';
    if (!native.isNative()) { host.append(ui.empty('Open Brain on your iPhone', 'Health reads Apple Health on your phone, so it shows up in the Brain app there.', 'heart')); return; }
    if (!localStorage.getItem('brain.healthAsked')) {
      host.append(ui.empty('Connect Apple Health', 'Brain reads your sleep, steps, workouts and heart data to score your sleep and suggest what to do. Your health data stays on your iPhone.', 'heart'),
        h('div.section', h('button.btn', { style: { background: 'var(--pink)' }, onclick: async () => { try { await native.health.request(); } catch {} localStorage.setItem('brain.healthAsked', '1'); load(); } }, 'Connect Apple Health')));
      return;
    }
    host.append(h('div.section', h('div.card', [h('div.shimmer', { style: { height: '120px' } }), h('div.shimmer', { style: { height: '16px', marginTop: '14px', width: '70%' } })])));
    let nights = [], daily = [];
    try { [nights, daily] = await Promise.all([native.health.sleep(14), native.health.daily(14)]); } catch (e) { host.innerHTML = ''; host.append(ui.empty('Couldn’t read Apple Health', String(e.message || e), 'heart')); return; }
    nights = nights.map(night).filter(n => n.asleep > 60);
    host.innerHTML = '';
    const last = nights[nights.length - 1];
    const fresh = last && (last.night === ui.dayKey() || last.night === ui.dayKey(ui.addDays(new Date(), -1)));
    if (!last) {
      host.append(ui.empty('No sleep data yet', 'Wear your Apple Watch to bed, or turn on Sleep in the iPhone Health app. If you skipped any Health permissions, allow them in iPhone Settings → Health → Data Access → Brain.', 'moon'));
    } else {
      const hist = nights.slice(0, -1).slice(-7);
      const s = sleepScore(last, hist, target());
      const [food, workouts] = await Promise.all([db.col('food').list({ order: null, filters: [['day', '>=', ui.dayKey(ui.addDays(new Date(), -2))]] }).catch(() => []), db.col('workouts').list({ order: null, max: 20 }).catch(() => [])]);
      const fx = factors(last, s, { food, workouts, daily, dayKey: ui.dayKey(ui.addDays(ui.parseDay(last.night), -1)) });
      const tips = tonight(last, s, fx, { target: target() });
      hero(last, s, fresh);
      if (fx.length && ((last.awakenings || 0) >= 2 || s.score < 75)) host.append(ui.section(`Why you woke up ${last.awakenings || 0} time${last.awakenings === 1 ? '' : 's'}`, fx.map(f => ui.row({ title: f.text, clamp: false })), 'Possible factors from your Brain logs and Apple Health. They’re patterns to try, not a diagnosis.'));
      host.append(ui.section('Tonight', tips.map(t => tipRow(t)), null, { big: true }));
      trend(nights.slice(-7), hist);
      takeaway(last, s, fx);
    }
    activity(daily, nights.slice(-7));
    trends();
    body();
  }

  // Trends: 7 days, 30 days or 90 days of sleep, steps and exercise
  let range = +localStorage.getItem('health.range') || 30;
  function trends() {
    const box = h('div');
    host.append(h('div.section', h('div.head.big', 'Trends')), h('div', { style: { margin: '0 16px 10px' } }, ui.segmented([['7', 'Week'], ['30', 'Month'], ['90', '3 Months']], String(range), v => { range = +v; localStorage.setItem('health.range', v); draw(); })), box);
    async function draw() {
      box.replaceChildren(h('div.section', h('div.card', h('div.shimmer', { style: { height: '90px' } }))));
      let ns = [], ds = [];
      try { [ns, ds] = await Promise.all([native.health.sleep(range), native.health.daily(range)]); } catch { box.innerHTML = ''; return; }
      ns = ns.map(night).filter(n => n.asleep > 60);
      const chart = (title, pts, fmt, color, goal) => {
        const vals = pts.map(x => x.v).filter(v => v != null);
        if (vals.length < 2) return null;
        const max = Math.max(...vals, goal || 0) * 1.08, avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        const half = Math.floor(vals.length / 2), a1 = vals.slice(0, half).reduce((a, b) => a + b, 0) / Math.max(1, half), a2 = vals.slice(half).reduce((a, b) => a + b, 0) / Math.max(1, vals.length - half);
        const dir = Math.abs(a2 - a1) / Math.max(1, a1) < 0.05 ? 'Steady' : a2 > a1 ? 'Trending up' : 'Trending down';
        return h('div.section', h('div.card', [
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' } }, [h('div', { style: { fontWeight: '600' } }, title), h('div', { style: { color: 'var(--label-2)', fontSize: '.8125rem' } }, dir)]),
          h('div.num', { style: { font: '700 1.5rem/1.2 var(--rounded)', margin: '2px 0 10px' } }, [fmt(avg), h('small', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '500' } }, ' average')]),
          h('div', { role: 'img', 'aria-label': `${title}: average ${fmt(avg)}, ${dir.toLowerCase()}`, style: { position: 'relative', display: 'flex', alignItems: 'flex-end', gap: range > 30 ? '1px' : '2px', height: '80px' } }, [
            goal ? h('i', { style: { position: 'absolute', left: '0', right: '0', bottom: (goal / max * 100) + '%', borderTop: '1.5px dashed var(--label-3, #8e8e93)', opacity: '.6' } }) : null,
            ...pts.map(x => h('i', { title: x.k, style: { flex: '1', minWidth: '1px', height: x.v == null ? '2px' : Math.max(2, x.v / max * 100) + '%', borderRadius: range > 30 ? '1px' : '3px', background: x.v == null ? 'var(--fill-2)' : goal && x.v >= goal ? color : `color-mix(in srgb, ${color} 55%, var(--fill-2))` } }))]),
          goal ? h('div', { style: { color: 'var(--label-2)', fontSize: '.75rem', marginTop: '6px' } }, `Dashed line: your goal of ${fmt(goal)}`) : null]));
      };
      const days = [...Array(range)].map((_, i) => ui.dayKey(ui.addDays(new Date(), i - range + 1)));
      box.replaceChildren(...[
        chart('Sleep', days.map(k => ({ k, v: ns.find(n => n.night === k)?.asleep ?? null })), fmtMin, '#1e6fe0', target()),
        chart('Steps', days.map(k => ({ k, v: ds.find(d => d.day === k)?.steps ?? null })), v => Math.round(v).toLocaleString(), '#ff9500', 8000),
        chart('Exercise', days.map(k => ({ k, v: ds.find(d => d.day === k)?.exerciseMin ?? null })), v => Math.round(v) + ' min', '#34c759', 30),
        chart('Resting Heart Rate', days.map(k => ({ k, v: ds.find(d => d.day === k)?.restingHR ?? null })), v => Math.round(v) + ' bpm', '#ff3b30', 0),
      ].filter(Boolean));
    }
    draw();
  }

  // Weight and Apple Watch workouts (Brain app 2.2 or later)
  async function body() {
    if (!(await native.has('healthWrite'))) return;
    let ws = [], wo = [];
    try { [ws, wo] = await Promise.all([native.health.weight(180), native.health.workouts(30)]); } catch { return; }
    const sec = [];
    if (ws.length) {
      const last = ws[ws.length - 1], ago = ws.find(x => x.at >= Date.now() - 31 * 864e5) || ws[0], d = last.lb - ago.lb;
      sec.push(ui.row({ left: ui.glyph('#30b0c7', 'heart'), title: `${last.lb.toFixed(1)} lb`, sub: `Weighed ${ui.relDay(ui.dayKey(new Date(last.at)))}${ws.length > 1 && ago !== last ? ` · ${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(1)} lb in a month` : ''}`, clamp: false }));
    }
    const week = wo.filter(x => x.end >= Date.now() - 7 * 864e5);
    if (wo.length) sec.push(ui.row({ left: ui.glyph('#34c759', 'flame'), title: `${week.length} workout${week.length === 1 ? '' : 's'} this week`, sub: wo.slice(-3).reverse().map(x => `${x.name} ${Math.round(x.minutes)} min`).join(' · '), clamp: false }));
    if (sec.length) host.append(ui.section('Body & Workouts', sec, 'From Apple Health, including workouts from your Apple Watch.'));
  }

  function hero(n, s, fresh) {
    const colors = { deep: '#0a3d91', core: '#1e6fe0', rem: '#64d2ff', awake: '#ff9f0a' };
    const total = n.staged ? n.deep + n.core + n.rem + n.awake : 0;
    host.append(h('div.section', h('div.card', [
      h('div', { style: { display: 'flex', gap: '18px', alignItems: 'center' } }, [
        h('div.ring', { style: { '--p': s.score, '--c': s.score >= 70 ? 'var(--indigo)' : s.score >= 55 ? 'var(--orange)' : 'var(--red)', '--size': '128px', '--w': '13px', margin: '0' } },
          h('div', [h('div.r-v.num', String(s.score)), h('div.r-k', scoreWord(s.score))])),
        h('div', { style: { flex: '1' } }, [
          h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '600', textTransform: 'uppercase' } }, fresh ? 'Last night' : ui.relDay(n.night)),
          h('div.num', { style: { font: '700 1.75rem/1.1 var(--rounded)', margin: '4px 0' } }, fmtMin(n.asleep)),
          h('div', { style: { color: 'var(--label-2)', fontSize: '.9375rem', lineHeight: '1.35' } }, [
            n.sleepStart ? `${ui.timeStr(n.sleepStart)} – ${ui.timeStr(n.wake)}` : '', h('br'), `Woke up ${n.awakenings || 0} time${n.awakenings === 1 ? '' : 's'}`])])]),
      total ? h('div', { style: { marginTop: '16px' } }, [
        h('div', { style: { display: 'flex', height: '10px', borderRadius: '5px', overflow: 'hidden', gap: '2px' } }, ['deep', 'core', 'rem', 'awake'].map(k => h('i', { style: { flex: String(n[k] || 0.01), background: colors[k] } }))),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', marginTop: '10px', fontSize: '.8125rem' } }, [['deep', 'Deep'], ['core', 'Core'], ['rem', 'REM'], ['awake', 'Awake']].map(([k, l]) =>
          h('div', [h('div', { style: { display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--label-2)' } }, [h('i', { style: { width: '8px', height: '8px', borderRadius: '4px', background: colors[k] } }), l]), h('div.num', { style: { fontWeight: '600', marginTop: '2px' } }, fmtMin(n[k] || 0))])))]) : null,
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '14px' } }, s.parts.map(pt => h('span.pill', `${pt.k} ${pt.pts}/${pt.of}`)))])));
  }

  function tipRow(t) {
    const btn = t.remind ? h('button.chip', { style: { background: 'var(--fill-2)', height: '32px', fontSize: '.8125rem' }, onclick: e => { e.stopPropagation(); remind(t); } }, 'Remind Me')
      : t.habit ? h('button.chip', { style: { background: 'var(--fill-2)', height: '32px', fontSize: '.8125rem' }, onclick: e => { e.stopPropagation(); habit(t); } }, 'Add Habit') : null;
    return ui.row({ left: ui.glyph('#1e6fe0', 'moon'), title: t.title, sub: t.why, clamp: false, right: btn });
  }
  async function remind(t) {
    const m = ((t.remind.minute % 1440) + 1440) % 1440;
    const tasks = await db.col('tasks').list({ order: null }).catch(() => []);
    if (tasks.some(x => x.sleepTip === t.id && !x.done)) { ui.toast('Already set'); return; }
    db.col('tasks').addLocal({ title: t.remind.text, due: ui.dayKey(), repeat: { hour: Math.floor(m / 60), minute: m % 60 }, sleepTip: t.id, done: false, flagged: false });
    try { const st = await native.notifications.status(); if (!st?.authorized) await native.notifications.request(); } catch {}
    ui.toast(`Every night at ${clock(m)}`, { icon: 'bell', color: 'var(--indigo)' });
  }
  async function habit(t) {
    const hs = await db.col('habits').list({ order: null }).catch(() => []);
    if (hs.some(x => !x.archived && x.name.toLowerCase() === t.habit.toLowerCase())) { ui.toast('Already a habit'); return; }
    db.col('habits').addLocal({ name: t.habit, color: '#1e6fe0', log: {}, archived: false });
    ui.toast('Added to Habits', { action: 'Open', onAction: () => { location.hash = '#/habits'; } });
  }

  function trend(week, hist) {
    if (week.length < 2) return;
    const scored = week.map((n, i) => ({ n, s: sleepScore(n, week.slice(0, i).concat(hist).slice(-7), target()).score }));
    host.append(h('div.section', [h('div.head.big', 'Last 7 Nights'), h('div.card', [
      h('div', { style: { display: 'flex', alignItems: 'flex-end', gap: '8px', height: '120px' } }, scored.map(({ n, s }) => h('div', { style: { flex: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', height: '100%', justifyContent: 'flex-end' } }, [
        h('span.num', { style: { fontSize: '.75rem', color: 'var(--label-2)' } }, String(s)),
        h('div', { 'aria-label': `${ui.relDay(n.night)}: score ${s}`, style: { width: '100%', maxWidth: '26px', height: Math.max(6, s) + '%', borderRadius: '8px', background: s >= 70 ? 'var(--indigo)' : s >= 55 ? 'var(--orange)' : 'var(--red)' } }),
        h('span', { style: { fontSize: '.6875rem', color: 'var(--label-2)', fontWeight: '600' } }, ui.parseDay(n.night).toLocaleDateString(undefined, { weekday: 'narrow' }))]))),
      h('div', { style: { color: 'var(--label-2)', fontSize: '.875rem', marginTop: '12px' } }, `Average ${fmtMin(week.reduce((a, n) => a + n.asleep, 0) / week.length)} asleep`)])]));
  }

  function activity(daily, week) {
    const last7 = daily.slice(-7);
    const avg = k => { const v = last7.map(x => x[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const today = daily[daily.length - 1] || {};
    const stat = (label, v, unit, color) => h('div.stat', [h('div.k', { style: { '--dot': color } }, [h('i'), label]), h('div.v.num', v == null ? '—' : [Math.round(v).toLocaleString(), h('small', unit)])]);
    host.append(h('div.section', h('div.head.big', 'Activity')), h('div.stat-grid', [
      stat('Steps Today', today.steps, '', 'var(--orange)'), stat('Exercise Today', today.exerciseMin, ' min', 'var(--green)'),
      stat('Resting HR (7d)', avg('restingHR'), ' bpm', 'var(--red)'), stat('HRV (7d)', avg('hrv'), ' ms', 'var(--cyan)')]));
    const plan = weekPlan(last7, week);
    host.append(ui.section('Your Health Plan', plan.length ? plan.map(x => ui.row({ title: x.k, sub: x.text, clamp: false })) : [ui.row({ title: 'You’re on track', sub: 'Sleep, steps and exercise all hit their targets this week.', clamp: false })],
      'Targets: 7+ hours of sleep, 8,000 steps, 30 exercise minutes a day. Brain isn’t a doctor; talk to one about anything that worries you.', { big: true }));
  }

  async function takeaway(n, s, fx) {
    if (!(await ai.available())) return;
    const slot = h('div.section', h('div.card', [ui.aiMark(), h('div.shimmer', { style: { height: '16px', marginTop: '10px' } })]));
    host.insertBefore(slot, host.children[1] || null);
    try {
      const txt = await ai.text(`Facts: slept ${fmtMin(n.asleep)}, woke ${n.awakenings || 0} times, Brain sleep score ${s.score}/100. Possible factors: ${fx.map(f => f.text).join(' ') || 'none found'}. Write 2 short, warm sentences: what happened and the one thing to try tonight. Do not add facts.`, { temperature: 0.4 });
      slot.firstChild.replaceChildren(ui.aiMark(), h('div', { style: { marginTop: '8px', lineHeight: '1.4' } }, txt.trim()));
    } catch { slot.remove(); }
  }

  function about() {
    ui.sheet({ title: 'Sleep Score', short: true }).body.append(h('div.section', h('div.card', { style: { lineHeight: '1.45' } }, [
      h('p', { style: { marginTop: '0' } }, 'Brain’s sleep score (0–100) is Brain’s own, built from your Apple Health sleep data:'),
      h('p', 'Duration (how close you got to your sleep goal), Consistency (how close bedtime was to your usual), Interruptions (wake-ups and time awake), and Deep + REM (with an Apple Watch).'),
      h('p', { style: { marginBottom: '0', color: 'var(--label-2)' } }, 'Your sleep goal is in Settings → Health. Health data is read on your iPhone and is never uploaded.')])));
  }

  load();
  const onVis = () => document.visibilityState === 'visible' && load();
  document.addEventListener('visibilitychange', onVis);
  return { unmount: () => document.removeEventListener('visibilitychange', onVis) };
}
