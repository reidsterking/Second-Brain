// Workout: a plan for every day built from your equipment, plus a set-by-set log.
// Data: workouts { day, name, exercises: [{ name, sets: [{ reps, weight, done? }] }], notes, planDay?, finishedAt?, savedToHealth? }
//       meta/workout { equipment: [...], days: 2-6, goal: 'strength'|'muscle'|'fit', minutes, swaps: { key: exerciseName } }
import { EQUIPMENT, EXERCISES, sessionFor, options, parseEquipment } from './library.js';
const MUSCLES = { hpush: 'Chest, shoulders, triceps', vpush: 'Shoulders, triceps', hpull: 'Upper back, lats, biceps', vpull: 'Lats, biceps', squat: 'Quads, glutes', hinge: 'Hamstrings, glutes, lower back', lunge: 'Quads, glutes, balance', core: 'Abs and trunk', biceps: 'Biceps', triceps: 'Triceps', delts: 'Shoulders', calves: 'Calves', cardio: 'Heart and lungs', mobility: 'Joints and flexibility' };

import * as notify from '/core/notify.js';

export async function mount(el, ctx) {
  const { ui, db, native } = ctx; const { h } = ui;
  const workouts = db.col('workouts');
  const meta = db.meta('workout');
  let all = [], editing = null, prof = await meta.get(), sel = new Date(), at = ctx.path[0] || '';
  const unsub = workouts.watch(list => { all = list; if (!editing && !at) home(); }, { order: 'createdAt' });
  const vol = w => (w.exercises || []).reduce((s, e) => s + e.sets.reduce((a, x) => a + (+x.reps || 0) * (+x.weight || 0), 0), 0);
  const knownExercises = () => [...new Set(all.flatMap(w => (w.exercises || []).map(e => e.name)).filter(Boolean))].sort();
  const saveProf = patch => { prof = { ...prof, ...patch }; meta.set(patch); };

  function home() {
    editing = null;
    if (!prof.equipment) return setup(true);
    const p = ui.page(el, { title: 'Workout', actions: [{ icon: 'gear', aria: 'Plan settings', onclick: () => ctx.go('setup') }] });
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - start.getDay());
    const days = [...Array(7)].map((_, i) => ui.addDays(start, i));
    const doneDays = new Set(all.map(w => w.day));
    const strip = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: '4px', margin: '0 12px 16px' } }, days.map(d => {
      const ses = sessionFor(d, prof, prof.swaps), k = ui.dayKey(d), on = k === ui.dayKey(sel), done = doneDays.has(k);
      return h('button', { 'aria-label': `${d.toLocaleDateString(undefined, { weekday: 'long' })}: ${ses.title}${done ? ', done' : ''}`, 'aria-pressed': String(on), onclick: () => { ui.haptic('selection'); sel = d; home(); },
        style: { padding: '8px 0', borderRadius: '14px', background: on ? 'var(--green)' : 'var(--bg-cell)', color: on ? '#fff' : 'var(--label)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', minHeight: '64px' } }, [
        h('span', { style: { fontSize: '.6875rem', fontWeight: '600', opacity: on ? '.9' : '.6' } }, d.toLocaleDateString(undefined, { weekday: 'narrow' })),
        h('span.num', { style: { fontWeight: '700' } }, String(d.getDate())),
        h('span', { style: { width: '6px', height: '6px', borderRadius: '3px', background: done ? (on ? '#fff' : 'var(--green)') : ses.kind === 'train' ? (on ? 'rgba(255,255,255,.5)' : 'var(--fill)') : 'transparent' } })]);
    }));
    const ses = sessionFor(sel, prof, prof.swaps), k = ui.dayKey(sel), isToday = k === ui.dayKey();
    { const t = sessionFor(new Date(), prof, prof.swaps); localStorage.setItem('brain.todayWorkout', JSON.stringify({ day: ui.dayKey(), title: t.title })); }
    const logged = all.find(w => w.day === k);
    const card = h('div.section', h('div.card', [
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' } }, [
        h('div', [h('div', { style: { fontSize: '.8125rem', color: 'var(--label-2)', fontWeight: '600', textTransform: 'uppercase' } }, ui.relDay(k)), h('div', { style: { font: '700 1.5rem/1.2 var(--font)', marginTop: '2px' } }, ses.title)]),
        h('span.pill', `${ses.exercises.length} moves · ~${prof.minutes || 45} min`)]),
      h('div', { style: { marginTop: '12px' } }, ses.exercises.map((e, i) => h('button', { onclick: () => exSheet(e), style: { display: 'flex', width: '100%', textAlign: 'left', gap: '12px', alignItems: 'center', padding: '10px 0', borderTop: i ? '.5px solid var(--separator)' : '0' } }, [
        h('span.num', { style: { width: '26px', height: '26px', borderRadius: '13px', background: 'var(--fill-2)', display: 'grid', placeItems: 'center', fontSize: '.8125rem', fontWeight: '700', flex: 'none' } }, String(i + 1)),
        h('span', { style: { flex: '1' } }, e.name), h('span', { style: { color: 'var(--label-2)', fontSize: '.9375rem' } }, e.sets > 1 ? `${e.sets} × ${e.reps}` : e.reps)]))),
      h('button.btn', { style: { marginTop: '14px', background: 'var(--green)' }, onclick: () => logged ? ctx.go(logged.id) : startFrom(ses, k) }, logged ? 'Open Log' : isToday ? 'Start Workout' : 'Log This Workout')]));
    const weekAgo = ui.dayKey(ui.addDays(new Date(), -6)), week = all.filter(w => w.day >= weekAgo);
    p.content.append(strip, card, h('div.stat-grid', [
      h('div.stat', [h('div.k', { style: { '--dot': 'var(--green)' } }, [h('i'), 'This Week']), h('div.v.num', [String(week.length), h('small', ' workouts')])]),
      h('div.stat', [h('div.k', { style: { '--dot': 'var(--orange)' } }, [h('i'), 'Volume']), h('div.v.num', [Math.round(week.reduce((s, w) => s + vol(w), 0)).toLocaleString(), h('small', ' lb')])])]));
    if (all.length) p.content.append(ui.section('History', all.slice(0, 30).map(w => ui.row({ title: w.name || 'Workout', sub: `${(w.exercises || []).length} exercises · ${Math.round(vol(w)).toLocaleString()} lb`, detail: ui.relDay(w.day), chevron: true, onclick: () => ctx.go(w.id) }))));
    const prs = {};
    all.forEach(w => (w.exercises || []).forEach(e => e.sets.forEach(s => { if (+s.weight > (prs[e.name]?.weight || 0)) prs[e.name] = { weight: +s.weight, reps: s.reps }; })));
    const keys = Object.keys(prs).filter(Boolean).sort();
    if (keys.length) p.content.append(ui.section('Personal Records', keys.map(k => ui.row({ title: k, detail: `${prs[k].weight} lb × ${prs[k].reps}` }))));
  }
  function exSheet(e) {
    const s = ui.sheet({ title: e.name, short: true });
    const alts = e.key ? options(e.slot, ['bodyweight', ...(prof.equipment || [])]).filter(o => o[0] !== e.name) : [];
    s.body.append(h('div.section', h('div.card', [h('div', { style: { fontWeight: '600', marginBottom: '6px' } }, e.sets > 1 ? `${e.sets} sets × ${e.reps}` : e.reps), h('div', { style: { color: 'var(--label-2)', lineHeight: '1.4' } }, e.cue)])),
      alts.length ? ui.section('Swap For', alts.slice(0, 6).map(o => ui.row({ title: o[0], sub: o[3], clamp: false, onclick: () => { saveProf({ swaps: { ...(prof.swaps || {}), [e.key]: o[0] } }); s.close(); home(); ui.toast('Swapped'); } }))) : null);
  }
  function startFrom(ses, day) {
    const last = name => { for (const w of all) { const ex = (w.exercises || []).find(x => x.name === name); if (ex) return ex.sets; } return null; };
    const id = workouts.addLocal({ day, name: ses.title, planDay: day, notes: '', exercises: ses.exercises.filter(e => e.slot !== 'mobility').map(e => {
      const prev = last(e.name);
      return { name: e.name, target: e.sets > 1 ? `${e.sets} × ${e.reps}` : e.reps, sets: [...Array(e.sets)].map((_, i) => ({ reps: '', weight: '', hint: prev?.[i] ? `${prev[i].weight || 0}×${prev[i].reps || 0}` : '' })) };
    }) });
    ctx.go(id);
  }

  function setup(first) {
    at = 'setup';
    const p = ui.page(el, { title: first ? 'Your Plan' : 'Plan Settings', back: first ? null : () => ctx.go(), backLabel: 'Workout', large: !!first, subtitle: first ? 'Tell Brain what you have and it builds a workout for every day.' : null });
    let eq = new Set(prof.equipment || []);
    const tell = h('textarea.field-big', { placeholder: 'e.g. I have dumbbells and a bench, but no barbell', rows: 2, style: { minHeight: '64px' } });
    const eqList = h('div');
    const drawEq = () => { eqList.innerHTML = ''; eqList.append(ui.section('Equipment', EQUIPMENT.filter(([id]) => id !== 'bodyweight').map(([id, label]) => ui.row({ title: label, right: ui.toggle(eq.has(id), v => { v ? eq.add(id) : eq.delete(id); saveProf({ equipment: [...eq] }); }) })), 'Bodyweight moves are always included.')); };
    tell.addEventListener('change', () => { if (!tell.value.trim()) return; eq = new Set(parseEquipment(tell.value, [...eq])); saveProf({ equipment: [...eq] }); tell.value = ''; drawEq(); ui.toast('Equipment updated'); });
    p.content.append(
      h('div.section', [h('div.head', 'Tell Brain'), tell]),
      h('div', [h('div.section', h('div.head', 'Goal')), ui.segmented([['strength', 'Strength'], ['muscle', 'Muscle'], ['fit', 'Fitness']], prof.goal || 'muscle', v => saveProf({ goal: v }))]),
      h('div', [h('div.section', { style: { marginBottom: '8px' } }, h('div.head', 'Training days a week')), ui.segmented([[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], prof.days || 4, v => saveProf({ days: v }))]),
      h('div', [h('div.section', { style: { marginBottom: '8px' } }, h('div.head', 'Time per workout')), ui.segmented([[30, '30 min'], [45, '45 min'], [60, '60 min']], prof.minutes || 45, v => saveProf({ minutes: v }))]),
      eqList, h('div.section', h('div.foot', 'Days off are active recovery: an easy walk or ride plus mobility, so every day has something.')));
    drawEq();
    if (first) p.content.append(h('div.section', h('button.btn', { style: { background: 'var(--green)' }, onclick: () => { saveProf({ equipment: [...eq], goal: prof.goal || 'muscle', days: prof.days || 4, minutes: prof.minutes || 45 }); at = ''; home(); } }, 'Build My Plan')));
  }

  async function open(id) {
    const w0 = all.find(x => x.id === id) || await workouts.get(id);
    if (!w0) { ctx.go(); return; }
    const w = JSON.parse(JSON.stringify(w0)); editing = id;
    const save = ui.debounce(() => workouts.update(id, { name: w.name, day: w.day, exercises: w.exercises, notes: w.notes }), 500);
    const p = ui.page(el, { title: w.name, back: () => ctx.go(), backLabel: 'Workout', large: false, actions: [{ icon: 'trash', aria: 'Delete', onclick: async () => { if (await ui.confirmDelete('this workout')) { save.cancel(); flush = null; editing = null; workouts.remove(id); ctx.go(); } } }] });
    const name = h('input.title-input', { value: w.name }); name.oninput = () => { w.name = name.value; save(); };
    const day = ui.input(w.day, { type: 'date', right: true }); day.onchange = () => { w.day = day.value; save(); };
    const host = h('div');
    // Rest timer: starts when you tick a set. Length follows your goal; a notification fires if Brain is in the background.
    const goalRest = { strength: 150, muscle: 90, fit: 60 }[(await db.meta('workout').get().catch(() => ({}))).goal] || 90;
    const rest = (() => {
      let end = 0, tm = null;
      const label = h('span.num', { style: { minWidth: '52px', fontWeight: '700', fontSize: '1.125rem' } });
      const btn = (t, f, aria) => h('button', { 'aria-label': aria, onclick: f, style: { height: '36px', minWidth: '44px', padding: '0 10px', borderRadius: '18px', background: 'rgba(255,255,255,.18)', color: '#fff', fontWeight: '600' } }, t);
      const pill = h('div.glass', { role: 'timer', 'aria-live': 'off', style: { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(var(--safe-b) + 18px)', zIndex: 30, display: 'none', alignItems: 'center', gap: '8px', padding: '6px 6px 6px 14px', borderRadius: '24px', background: 'color-mix(in srgb, var(--green) 85%, #000)', color: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,.25)' } },
        [h('span', { html: ui.icons.timer, style: { width: '20px', height: '20px', display: 'inline-flex' } }), label, btn('−15', () => add(-15), 'Fifteen seconds less'), btn('+15', () => add(15), 'Fifteen seconds more'), btn('Skip', () => stop(), 'Skip rest')]);
      const tickF = () => {
        const left = Math.max(0, Math.round((end - Date.now()) / 1000));
        label.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (!left) { ui.haptic('success'); ui.toast('Rest’s up. Next set!', { icon: 'timer' }); stop(); }
      };
      const sched = () => { notify.setSource('workout', [{ id: 'rest', title: 'Rest is over', body: 'Time for your next set.', at: end, priority: true, url: '#/workout/' + id }]); };
      function start() { end = Date.now() + goalRest * 1000; pill.style.display = 'flex'; clearInterval(tm); tm = setInterval(tickF, 250); tickF(); sched(); }
      function add(sec) { end = Math.max(Date.now() + 5000, end + sec * 1000); tickF(); sched(); }
      function stop() { clearInterval(tm); tm = null; pill.style.display = 'none'; notify.setSource('workout', []); }
      return { pill, start, stop };
    })();
    p.view.append(rest.pill);
    const dl = h('datalist', { id: 'ex-list' }, knownExercises().map(n => h('option', { value: n })));
    const draw = () => {
      host.innerHTML = '';
      w.exercises.forEach((ex, i) => {
        const nm = ui.input(ex.name, { placeholder: 'Exercise', list: 'ex-list', style: 'font-weight:600' }); nm.setAttribute('list', 'ex-list');
        nm.oninput = () => { ex.name = nm.value; save(); };
        const prev = all.find(x => x.id !== id && (x.exercises || []).some(e => e.name === ex.name));
        const prevSets = prev?.exercises.find(e => e.name === ex.name)?.sets;
        const rows = ex.sets.map((s, j) => {
          const reps = h('input.inline', { type: 'number', inputmode: 'numeric', onfocus: e => setTimeout(() => e.target.select(), 0), value: s.reps ?? '', placeholder: prevSets?.[j]?.reps ?? (s.hint ? s.hint.split('×')[1] : 'reps'), style: 'text-align:center' });
          const wt = h('input.inline', { type: 'number', inputmode: 'decimal', onfocus: e => setTimeout(() => e.target.select(), 0), value: s.weight ?? '', placeholder: prevSets?.[j]?.weight ?? (s.hint ? s.hint.split('×')[0] : 'lb'), style: 'text-align:center' });
          reps.oninput = () => { s.reps = reps.value; save(); }; wt.oninput = () => { s.weight = wt.value; save(); };
          const tick = h('button', { 'aria-label': s.done ? 'Set done' : 'Mark set done and start rest', 'aria-pressed': String(!!s.done), html: ui.icons.check,
            style: { width: '30px', height: '30px', borderRadius: '15px', flex: 'none', display: 'grid', placeItems: 'center', padding: '6px', background: s.done ? 'var(--green)' : 'var(--fill-2)', color: s.done ? '#fff' : 'var(--label-3)' },
            onclick: () => { s.done = !s.done; if (s.done && !s.reps && reps.placeholder && !isNaN(+reps.placeholder)) s.reps = reps.placeholder; if (s.done && !s.weight && wt.placeholder && !isNaN(+wt.placeholder)) s.weight = wt.placeholder; save(); draw(); ui.haptic(s.done ? 'success' : 'light'); if (s.done) rest.start(); } });
          return h('div.row', [tick, h('span', { style: { color: 'var(--label2)', width: '44px' } }, 'Set ' + (j + 1)), wt, h('span', { style: { color: 'var(--label3)' } }, '×'), reps,
            h('button', { style: { color: 'var(--label3)', fontSize: '20px', padding: '0 4px' }, 'aria-label': 'Remove set', onclick: () => { ex.sets.splice(j, 1); save(); draw(); } }, '−')]);
        });
        const lib = EXERCISES.find(e => e[0].toLowerCase() === (ex.name || '').toLowerCase());
        host.append(ui.section(null, [h('div.row', [nm, lib ? h('button.nav-btn.icon-only', { 'aria-label': 'How to do ' + ex.name, html: ui.icons.info, style: { color: 'var(--tint)' }, onclick: () => howTo(lib, ex) }) : null, h('button.nav-btn', { style: { color: 'var(--red)', fontSize: '15px' }, onclick: async () => { if (await ui.confirmDelete('this exercise')) { w.exercises.splice(i, 1); save(); draw(); } } }, 'Remove')]),
          ...rows, ui.row({ title: '+ Add Set', tint: true, onclick: () => { const l = ex.sets[ex.sets.length - 1]; ex.sets.push({ reps: l?.reps ?? '', weight: l?.weight ?? '' }); save(); draw(); } })],
          [ex.target ? `Target: ${ex.target}` : null, prevSets ? `Last time: ${prevSets.map(s => `${s.weight || 0}×${s.reps || 0}`).join(', ')}` : null].filter(Boolean).join(' · ') || null));
      });
      host.append(h('div.section', h('button.btn.secondary', { onclick: () => { w.exercises.push({ name: '', sets: [{ reps: '', weight: '' }] }); save(); draw(); } }, 'Add Exercise')));
    };
    const notes = ui.textarea(w.notes, { placeholder: 'Notes', rows: 2 }); notes.oninput = () => { w.notes = notes.value; save(); };
    const finishHost = h('div');
    const drawFinish = () => {
      finishHost.innerHTML = '';
      finishHost.append(w.finishedAt
        ? ui.section(null, [ui.row({ title: 'Finished', detail: new Date(w.finishedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + (w.savedToHealth ? ' · In Apple Health' : '') })])
        : h('div.section', h('button.btn', { onclick: finish }, 'Finish Workout')));
    };
    async function finish() {
      const sets = w.exercises.flatMap(e => e.sets).filter(s => s.done || s.reps).length;
      w.finishedAt = Date.now(); save(); save.flush(); rest.stop(); ui.haptic('success');
      let inHealth = false;
      if (await native.has('healthWrite')) {
        try { await native.health.request(); await native.health.saveWorkout({ start: Math.min(w0.createdAt || Date.now() - 45 * 6e4, w.finishedAt - 6e4), end: w.finishedAt, kind: (w.exercises || []).every(e => /cardio|walk|run|bike|row/i.test(e.name)) ? 'cardio' : 'strength', name: w.name, id }); inHealth = true; workouts.update(id, { savedToHealth: true }); w.savedToHealth = true; } catch {}
      }
      ui.toast(`Nice work: ${sets} set${sets === 1 ? '' : 's'}${inHealth ? ' · saved to Apple Health' : ''}`, { icon: 'check' });
      drawFinish();
    }
    drawFinish();
    p.content.append(dl, name, ui.section(null, [ui.field('Date', day)]), host, finishHost, ui.section('Notes', [h('div.row', notes)]));
    draw();
    return () => { rest.stop(); save.flush(); };
  }
  function howTo(lib, ex) {
    const s = ui.sheet({ title: lib[0], medium: true });
    const prevAll = all.filter(x => (x.exercises || []).some(e => e.name === lib[0]));
    const best = Math.max(0, ...prevAll.flatMap(x => x.exercises.filter(e => e.name === lib[0]).flatMap(e => e.sets.map(z => +z.weight || 0))));
    s.body.append(ui.section('How To', [h('div.row', { style: { lineHeight: '1.45', display: 'block', padding: '12px 16px' } }, lib[3])]),
      ui.section(null, [ui.row({ title: 'Works', detail: MUSCLES[lib[1]] || '—', clamp: false }), ui.row({ title: 'Equipment', detail: lib[2].map(x => x.split('+').map(y => (EQUIPMENT.find(q => q[0] === y) || [y, y])[1]).join(' + ')).join(' or ') , clamp: false }),
        ex.target ? ui.row({ title: 'Today', detail: ex.target }) : null, best ? ui.row({ title: 'Your best', detail: best + ' lb' }) : null].filter(Boolean)),
      ui.section('Every Set', [h('div.row', { style: { lineHeight: '1.45', display: 'block', padding: '12px 16px', color: 'var(--label-2)' } }, 'Move slowly on the way down and stop 1 to 2 reps before your form breaks. If it hurts in a joint (not the muscle), stop and go lighter.')]));
  }
  let flush = null;
  async function route(path) { flush?.(); flush = null; at = path[0] || ''; if (path[0] === 'setup') setup(false); else if (path[0]) flush = await open(path[0]); else home(); }
  route(ctx.path);
  return { route, unmount: () => { flush?.(); unsub(); } };
}
