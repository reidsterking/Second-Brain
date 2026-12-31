#!/usr/bin/env node
// Claude check-in helper. Runs in a scheduled cloud session, signed in as the limited "check-in" Firebase account.
// Firestore rules let that account READ a fixed list of Reid's collections and CREATE only nudges, ai_messages and
// ai_suggestions (source 'claude'). It cannot edit or delete anything.
//
//   node tools/checkin.mjs selftest      sign in, and confirm a write to tasks is refused
//   node tools/checkin.mjs read          print a JSON snapshot of Reid's Brain
//   node tools/checkin.mjs write F.json  add messages / nudges / suggestions from a JSON file
//
// Needs env vars BRAIN_CHECKIN_EMAIL and BRAIN_CHECKIN_PASSWORD. They are never printed.
// Uses curl for HTTP so it works behind the cloud sandbox's proxy.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const API_KEY = 'AIzaSyBC_MuxfmpKJpnChpCfrbs9-XGA6_2JMIg'; // public web key (same as web/core/firebase.js)
const PROJECT = 'reids-brain-app';
const OWNER = 'eHGs7o0LGaZzzroj7eDluUT1A8b2';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/users/${OWNER}`;
const DAY = 864e5;

function http(method, url, body, token) {
  const args = ['-sS', '-X', method, '-H', 'Content-Type: application/json', '-w', '\n%{http_code}', '--max-time', '30'];
  if (token) args.push('-H', `Authorization: Bearer ${token}`);
  if (body !== undefined) args.push('--data-binary', '@-');
  args.push(url);
  const out = execFileSync('curl', args, { input: body !== undefined ? JSON.stringify(body) : undefined, encoding: 'utf8', maxBuffer: 64 << 20 });
  const i = out.lastIndexOf('\n'), status = +out.slice(i + 1);
  let json = null; try { json = JSON.parse(out.slice(0, i) || 'null'); } catch {}
  return { status, json };
}

function signIn() {
  const email = process.env.BRAIN_CHECKIN_EMAIL, password = process.env.BRAIN_CHECKIN_PASSWORD;
  if (!email || !password) fail('BRAIN_CHECKIN_EMAIL and BRAIN_CHECKIN_PASSWORD must be set in the environment.');
  const r = http('POST', `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, { email, password, returnSecureToken: true });
  if (r.status !== 200) fail(`Sign-in failed (${r.status}): ${r.json?.error?.message || 'no details'}`);
  return r.json.idToken;
}
function fail(msg) { console.error('checkin: ' + msg); process.exit(1); }

// ---- Firestore value encoding ------------------------------------------------------------------------------
function dec(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return +v.integerValue;
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return decFields(v.mapValue.fields || {});
  return null;
}
const decFields = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, dec(v)]));
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}

function list(token, col) {
  const docs = []; let page = '';
  do {
    const r = http('GET', `${BASE}/${col}?pageSize=300${page ? '&pageToken=' + encodeURIComponent(page) : ''}`, undefined, token);
    if (r.status === 403) return null; // not shared with check-ins
    if (r.status !== 200) fail(`Reading ${col} failed (${r.status})`);
    for (const d of r.json?.documents || []) docs.push({ id: d.name.split('/').pop(), ...decFields(d.fields || {}) });
    page = r.json?.nextPageToken || '';
  } while (page);
  return docs;
}
function create(token, col, data) {
  const now = Date.now();
  const r = http('POST', `${BASE}/${col}`, { fields: Object.fromEntries(Object.entries({ createdAt: now, updatedAt: now, ...data }).map(([k, v]) => [k, enc(v)])) }, token);
  return r.status;
}

// ---- commands ----------------------------------------------------------------------------------------------
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const clip = (s, n) => typeof s === 'string' && s.length > n ? s.slice(0, n) + '…' : s;

function read() {
  const t = signIn(), now = Date.now(), today = dayKey(now), since = d => dayKey(now - d * DAY);
  const L = c => list(t, c);
  const strip = ({ createdAt, updatedAt, ...x }) => x;
  const meta = L('meta') || [];
  const out = {
    now: new Date(now).toString(), today, timeZone: 'America/Phoenix',
    profile: meta.find(m => m.id === 'profile') || null,
    workoutPlanSettings: meta.find(m => m.id === 'workout') || null,
    moneySettings: meta.find(m => m.id === 'money') || null,
    tasks: (L('tasks') || []).filter(x => !x.done || (x.doneAt || 0) > now - 7 * DAY).map(x => ({ id: x.id, title: x.title, notes: clip(x.notes, 200), due: x.due, done: !!x.done, flagged: !!x.flagged, remindAt: x.remindAt ? new Date(x.remindAt).toString() : null, repeat: x.repeat || null })),
    habits: (L('habits') || []).filter(x => !x.archived).map(x => ({ id: x.id, name: x.name, cue: x.cue, reminders: x.remind || [], last14: Object.keys(x.log || {}).filter(k => x.log[k] && k >= since(13)).sort() })),
    goals: (L('goals') || []).map(strip),
    food: (L('food') || []).filter(x => x.day >= since(2)).map(x => ({ day: x.day, meal: x.meal, name: x.name, cal: x.cal, protein: x.protein })),
    workouts: (L('workouts') || []).filter(x => x.day >= since(13)).map(x => ({ day: x.day, name: x.name, exercises: (x.exercises || []).map(e => e.name) })),
    inboxUnfiled: (L('inbox') || []).filter(x => !x.filed).map(x => ({ id: x.id, text: x.text, added: new Date(x.createdAt).toString() })),
    assistantChat: (L('ai_messages') || []).sort((a, b) => a.createdAt - b.createdAt).slice(-30).map(m => ({ id: m.id, role: m.role, source: m.source, text: m.text, replyTo: m.replyTo || null, at: new Date(m.createdAt).toString() })),
    suggestions: (L('ai_suggestions') || []).filter(x => x.createdAt > now - 14 * DAY).map(x => ({ col: x.col, docId: x.docId, from: x.from, to: x.to, status: x.status, source: x.source })),
    upcomingNudges: (L('nudges') || []).filter(x => x.fireAt > now && !x.dismissed).map(x => ({ title: x.title, fireAt: new Date(x.fireAt).toString() })),
  };
  const notes = L('notes'); if (notes) out.notes = notes.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 25).map(x => ({ id: x.id, title: x.title, body: clip(x.body, 400), pinned: !!x.pinned, updated: dayKey(x.updatedAt) }));
  const journal = L('journal'); if (journal) out.journal = journal.filter(x => (x.day || '') >= since(6)).map(x => ({ day: x.day, mood: x.mood, body: clip(x.body, 600) }));
  const people = L('people'); if (people) out.people = people.map(x => ({ id: x.id, name: x.name, relation: x.relation, birthday: x.birthday || null, keepInTouchDays: x.every || 0, lastContact: x.lastContact ? dayKey(x.lastContact) : null, recentFacts: (x.facts || []).slice(-3).map(f => f.text) }));
  const bills = L('bills'); if (bills) out.bills = bills.map(b => ({ name: b.name, amount: b.amount, day: b.day, every: b.every, month: b.month || null, paid: Object.keys(b.paid || {}) }));
  const money = L('money'); if (money) out.money = money.filter(x => (x.day || '') >= since(30)).map(x => ({ day: x.day, amount: x.amount, note: x.note, kind: x.kind, category: x.category }));
  process.stdout.write(JSON.stringify(out, null, 1));
}

const SUGGEST_FIELDS = { tasks: ['title', 'notes'], notes: ['title', 'body'], habits: ['name', 'cue'], goals: ['title'] };
function write(file) {
  let w; try { w = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { fail('Could not read ' + file + ': ' + e.message); }
  const now = Date.now(), errs = [], made = { messages: 0, nudges: 0, suggestions: 0 };
  const msgs = (w.messages || []).slice(0, 3), nudges = (w.nudges || []).slice(0, 3), sugg = (w.suggestions || []).slice(0, 8);
  const t = signIn();
  for (const m of msgs) {
    const text = String(m.text || '').trim(); if (!text) continue;
    const chips = Array.isArray(m.chips) ? m.chips.map(String).filter(Boolean).slice(0, 4).map(c => c.slice(0, 40)) : null;
    const s = create(t, 'ai_messages', { role: 'assistant', source: 'claude', text: text.slice(0, 1200), ...(chips?.length ? { chips, asks: true } : {}), read: false });
    s === 200 ? made.messages++ : errs.push(`message ${s}`);
  }
  for (const n of nudges) {
    const at = typeof n.fireAt === 'number' ? n.fireAt : Date.parse(n.fireAt);
    if (!(at > now + 60e3 && at < now + 36 * 36e5)) { errs.push(`nudge "${n.title}" skipped: fireAt must be within the next 36 hours`); continue; }
    const s = create(t, 'nudges', { title: String(n.title || '').slice(0, 80), body: String(n.body || '').slice(0, 200), fireAt: at, url: /^#\/[a-z]+/.test(n.url || '') ? n.url : '#/assistant', dismissed: false, source: 'claude' });
    s === 200 ? made.nudges++ : errs.push(`nudge ${s}`);
  }
  for (const x of sugg) {
    if (!SUGGEST_FIELDS[x.col]?.includes(x.field) || !x.docId || !x.from || !x.to || x.from === x.to) { errs.push(`suggestion skipped: bad col/field/text`); continue; }
    const s = create(t, 'ai_suggestions', { col: x.col, docId: String(x.docId), field: x.field, from: String(x.from), to: String(x.to).slice(0, 300), why: String(x.why || '').slice(0, 100), status: 'pending', source: 'claude' });
    s === 200 ? made.suggestions++ : errs.push(`suggestion ${s}`);
  }
  console.log(JSON.stringify({ made, errors: errs }));
  if (errs.some(e => /\d{3}$/.test(e))) process.exit(2);
}

function selftest() {
  const t = signIn();
  const tasks = list(t, 'tasks');
  const s = create(t, 'tasks', { title: 'check-in selftest (should be refused)', source: 'claude' });
  const ok = tasks !== null && s === 403;
  console.log(JSON.stringify({ signedIn: true, canReadTasks: tasks !== null, taskCount: tasks?.length ?? 0, writeToTasksRefused: s === 403, ok }));
  process.exit(ok ? 0 : 3);
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'read') read(); else if (cmd === 'write' && arg) write(arg); else if (cmd === 'selftest') selftest();
else fail('usage: checkin.mjs selftest | read | write <file.json>');
