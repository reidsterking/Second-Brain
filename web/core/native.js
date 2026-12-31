// Bridge to the native iPhone shell (ios/Brain/Bridge.swift). Everything degrades gracefully in Safari:
// native.has('calendar') is false there and calls reject with a clear message.
const handler = () => window.webkit?.messageHandlers?.brain || window.__brainMockNative;
let caps = null;

export async function call(method, params = {}) {
  const h = handler();
  if (!h) throw new Error('This needs the Brain iPhone app.');
  return h.postMessage({ method, params });
}
export async function capabilities() {
  if (caps) return caps;
  if (!handler()) return (caps = { shell: null, features: [], ai: 'unsupported' });
  try { caps = await call('capabilities'); } catch { caps = { shell: null, features: [], ai: 'unsupported' }; }
  return caps;
}
export const has = async f => (await capabilities()).features.includes(f);
export const isNative = () => !!handler();

let lastHaptic = 0;
export function haptic(style = 'light') {
  if (localStorage.getItem('brain.haptics') === '0') return;
  const now = performance.now(); if (now - lastHaptic < 40) return; lastHaptic = now;
  if (handler()) call('haptic', { style }).catch(() => {});
  else navigator.vibrate?.(style === 'success' ? [8, 40, 8] : 8);
}

// Notification taps / "Done" actions coming from iOS.
const listeners = new Set();
export const onEvent = fn => (listeners.add(fn), () => listeners.delete(fn));
window.__brainNativeEvent = e => { listeners.forEach(fn => { try { fn(e); } catch (err) { console.error(err); } }); return listeners.size > 0; };
export async function drainEvents() { if (!handler()) return; try { (await call('events.drain')).forEach(e => window.__brainNativeEvent(e)); } catch {} }

export const notifications = {
  request: () => call('notify.request'),
  status: () => call('notify.status'),
  sync: items => call('notify.sync', { items }),
  pending: () => call('notify.pending'),
  badge: count => call('badge.set', { count }).catch(() => {}),
};
export const calendar = {
  request: () => call('calendar.request'),
  status: () => call('calendar.status'),
  list: () => call('calendar.list'),
  events: (start, end, calendars) => call('calendar.events', { start: +start, end: +end, calendars }),
  create: ev => call('calendar.create', { ...ev, start: +ev.start, end: +ev.end }),
};
export const health = {
  request: () => call('health.request'),
  sleep: days => call('health.sleep', { days }),
  daily: days => call('health.daily', { days }),
  // Shell 2.2+: write Brain's food and water for a day (replaces what Brain wrote before for that day), read weight and workouts.
  syncFood: (day, items) => call('health.syncFood', { day, items }),
  syncWater: (day, oz) => call('health.syncWater', { day, oz }),
  weight: days => call('health.weight', { days }),
  workouts: days => call('health.workouts', { days }),
  saveWorkout: w => call('health.saveWorkout', w),
};
export const biometric = reason => call('auth.biometric', { reason });
// Camera + on-device reading: { text: [lines], barcodes: [..], labels: [{ id, conf }] } or { cancelled: true }
export const vision = { capture: source => call('vision.capture', { source }) };
// System Contacts picker (no permission needed): [{ id, name, phones, emails, birthday?, org? }]
export const contacts = { pick: () => call('contacts.pick') };
// Free public lookups. Native in the app (no CORS, allowlisted hosts); plain fetch in a browser.
export async function getJSON(url) {
  if (handler() && (await has('net'))) return call('net.json', { url });
  const r = await fetch(url); if (!r.ok) throw new Error('Lookup failed'); return r.json();
}
