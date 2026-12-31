// Brain's own sleep score and rule-based health advice. Pure functions: no network, no AI.
// Apple doesn't publish a sleep score API, so this is Brain's score, built from Apple Health sleep data.

const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const minsOfDay = ts => { const d = new Date(ts); let m = d.getHours() * 60 + d.getMinutes(); if (m < 12 * 60) m += 24 * 60; return m; }; // bedtimes after midnight count as late
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const fmtMin = m => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`;
export const clock = m => { m = ((m % 1440) + 1440) % 1440; return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };

/** Normalize a night from the bridge. With a Watch, stages are real; without one, only "asleep" (unspecified). */
export function night(n) {
  const st = n.stages || {};
  const staged = (st.core || 0) + (st.deep || 0) + (st.rem || 0);
  const asleep = staged > 0 ? staged : (st.unspecified || n.asleepMin || 0);
  return { ...n, asleep, staged: staged > 0, deep: st.deep || 0, rem: st.rem || 0, core: st.core || 0, awake: st.awake || 0 };
}

/** Score 0-100 with its parts. target = minutes of sleep wanted (default 8h). history = earlier nights for consistency. */
export function sleepScore(n, history = [], target = 480) {
  const dur = clamp((n.asleep - 240) / (Math.min(target, 450) - 240), 0, 1);
  const beds = history.filter(x => x.sleepStart).map(x => minsOfDay(x.sleepStart));
  const med = median(beds);
  const drift = n.sleepStart && med != null ? Math.abs(minsOfDay(n.sleepStart) - med) : 0;
  const cons = clamp(1 - (drift - 30) / 60, 0, 1);
  const wakes = n.awakenings || 0;
  const intr = clamp(1 - Math.max(0, wakes - 1) * 0.15 - Math.max(0, n.awake - 20) / 90, 0, 1);
  const restorative = n.staged && n.asleep ? (n.deep + n.rem) / n.asleep : null;
  const qual = restorative == null ? null : clamp((restorative - 0.2) / 0.2, 0, 1);
  const parts = qual == null
    ? [['Duration', dur, 60], ['Consistency', cons, 20], ['Interruptions', intr, 20]]
    : [['Duration', dur, 50], ['Consistency', cons, 15], ['Interruptions', intr, 20], ['Deep + REM', qual, 15]];
  const score = Math.round(parts.reduce((s, [, v, w]) => s + v * w, 0));
  return { score, parts: parts.map(([k, v, w]) => ({ k, pts: Math.round(v * w), of: w })), drift, medianBed: med, restorative };
}
export const scoreWord = s => s >= 85 ? 'Excellent' : s >= 70 ? 'Good' : s >= 55 ? 'Fair' : 'Poor';

/**
 * Possible factors for a rough night, from what Brain knows. Never claims a cause.
 * ctx: { food: [{name, createdAt}], workouts: [{createdAt}], daily: [{day, restingHR, hrv}], dayKey }
 */
export function factors(n, s, ctx) {
  const out = [];
  const bed = n.sleepStart, dayBefore = ctx.dayKey;
  const eaten = (ctx.food || []).filter(f => f.day === dayBefore && f.createdAt);
  const has = re => eaten.filter(f => re.test(f.name || ''));
  const alcohol = has(/\b(beers?|wines?|shots?|vodka|whiske?y|tequila|rum|gin|cocktails?|margaritas?|liquor|seltzer|ipa)\b/i);
  if (alcohol.length) out.push({ id: 'alcohol', text: `You logged ${alcohol.length === 1 ? 'a drink' : alcohol.length + ' drinks'} yesterday. Alcohol often causes wake-ups in the second half of the night.` });
  const caffeine = has(/\b(coffee|lattes?|espresso|cappuccino|energy drinks?|red bull|monster|celsius|cold brew|soda|coke|pepsi|tea|iced tea|matcha)\b/i).filter(f => new Date(f.createdAt).getHours() >= 14);
  if (caffeine.length) out.push({ id: 'caffeine', text: `You logged caffeine after 2 PM (${caffeine[0].name}). Caffeine can keep sleep lighter for hours.` });
  const late = bed ? eaten.filter(f => bed - f.createdAt > 0 && bed - f.createdAt < 2.5 * 36e5) : [];
  if (late.length) out.push({ id: 'lateMeal', text: 'You logged food within about 2 hours of falling asleep. Digestion can make sleep more restless.' });
  const lateWorkout = bed ? (ctx.workouts || []).some(w => bed - w.createdAt > 0 && bed - w.createdAt < 2 * 36e5) : false;
  if (lateWorkout) out.push({ id: 'lateWorkout', text: 'You worked out close to bedtime, which can keep your heart rate up as you fall asleep.' });
  if (s.drift > 60) out.push({ id: 'irregular', text: `You fell asleep ${Math.round(s.drift / 6) / 10} hours off your usual time. Shifting bedtime confuses your body clock.` });
  const d = ctx.daily || [], last = d[d.length - 1], prior = d.slice(0, -1);
  const avg = k => { const xs = prior.map(x => x[k]).filter(v => v != null); return xs.length >= 3 ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const rhr = avg('restingHR'), hrv = avg('hrv');
  if (last?.restingHR != null && rhr && last.restingHR - rhr >= 4) out.push({ id: 'rhr', text: `Your resting heart rate was ${Math.round(last.restingHR - rhr)} bpm above your usual. That often comes with stress, illness, alcohol, or a late meal.` });
  if (last?.hrv != null && hrv && last.hrv < hrv * 0.85) out.push({ id: 'hrv', text: 'Your heart rate variability was lower than usual, a sign your body is under more strain than normal.' });
  if (!out.length && (n.awakenings || 0) >= 3) out.push({ id: 'environment', text: 'Nothing in your logs stands out. Light, noise, a warm room, or needing the bathroom are the usual suspects.' });
  return out;
}

/** Tonight's plan: specific, doable actions, most useful first. Each can become a reminder or a habit. */
export function tonight(n, s, f, prefs = {}) {
  const wake = prefs.wake ?? (n.wake ? minsOfDay(n.wake) % 1440 : 7 * 60);
  const target = prefs.target || 480;
  const bedBy = wake - target;
  const ids = new Set(f.map(x => x.id));
  const tips = [];
  tips.push({ id: 'bedtime', title: `Be asleep by ${clock(bedBy)}`, why: `That gives you ${fmtMin(target)} before your ${clock(wake)} wake-up.`, remind: { minute: bedBy - 30, text: 'Start winding down for bed' } });
  if (ids.has('caffeine')) tips.push({ id: 'caffeine', title: 'No caffeine after 2 PM', why: 'Caffeine stays in your system 5 to 6 hours.', habit: 'No caffeine after 2 PM' });
  if (ids.has('alcohol')) tips.push({ id: 'alcohol', title: 'Skip alcohol tonight, or stop 3 hours before bed', why: 'Your logs suggest it may be breaking up your sleep.' });
  if (ids.has('lateMeal')) tips.push({ id: 'meal', title: `Finish eating by ${clock(bedBy - 150)}`, why: 'A 2 to 3 hour gap before bed helps you sleep through.', remind: { minute: bedBy - 165, text: 'Last call for food tonight' } });
  if (ids.has('irregular')) tips.push({ id: 'consistent', title: 'Keep the same bedtime, even on weekends', why: 'A steady schedule helps you fall asleep faster.' });
  tips.push({ id: 'wind', title: 'Phone down 30 minutes before bed', why: 'Bright screens and scrolling push sleep later.', habit: 'No phone in bed' });
  if ((n.awakenings || 0) >= 2 || ids.has('environment')) tips.push({ id: 'room', title: 'Cool, dark, quiet room (65–68°F)', why: 'Your body needs to cool down to stay asleep.' });
  tips.push({ id: 'light', title: 'Get outside light within an hour of waking', why: 'Morning light sets your clock so you feel sleepy on time.', habit: 'Morning daylight' });
  return tips.slice(0, 5);
}

/** Overall health plan from the last week: the biggest gaps first. */
export function weekPlan(daily, nights, prefs = {}) {
  const avg = (xs, k) => { const v = xs.map(x => x[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const steps = avg(daily, 'steps'), ex = avg(daily, 'exerciseMin'), sleep = avg(nights, 'asleep');
  const goalSteps = prefs.steps || 8000;
  const out = [];
  if (sleep != null && sleep < 420) out.push({ k: 'Sleep', gap: (420 - sleep) / 420, text: `You averaged ${fmtMin(sleep)} of sleep. Getting to 7 hours or more is the biggest single boost for energy, mood and weight.` });
  if (steps != null && steps < goalSteps) out.push({ k: 'Steps', gap: (goalSteps - steps) / goalSteps, text: `You averaged ${Math.round(steps).toLocaleString()} steps. A 15-minute walk after lunch adds about 1,500.` });
  if (ex != null && ex < 30) out.push({ k: 'Exercise', gap: (30 - ex) / 30, text: `You averaged ${Math.round(ex)} exercise minutes a day. Aim for 30: your Workout plan covers it.` });
  return out.sort((a, b) => b.gap - a.gap);
}
