// Tiny data layer every app uses. All data lives under users/{uid}/... in Firestore.
//   const notes = db.col('notes');
//   notes.watch(list => ..., { order: 'updatedAt' })  -> returns unsubscribe
//   await notes.add({ title }) / notes.update(id, patch) / notes.remove(id) / notes.get(id)
//   db.meta('profile').get() / .set(patch) / .watch(cb)   (single settings-style documents)
// Timestamps are plain numbers (Date.now()) so sorting works offline too.
// Keep schema changes additive: older installed versions may still read newer data.
import { fs, auth } from './firebase.js';
import { collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, onSnapshot,
  query, orderBy, where, limit } from '../vendor/firebase.js';

const base = () => {
  const u = auth.currentUser;
  if (!u) throw new Error('Not signed in');
  return 'users/' + u.uid;
};
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));

function build(name, { order = 'createdAt', dir = 'desc', filters = [], max } = {}) {
  const parts = filters.map(([f, op, v]) => where(f, op, v));
  if (order) parts.push(orderBy(order, dir));
  if (max) parts.push(limit(max));
  return query(collection(fs, base(), name), ...parts);
}

export const db = {
  col(name) {
    return {
      watch(cb, opts) { return onSnapshot(build(name, opts), s => cb(rows(s)), e => console.error(name, e)); },
      async list(opts) { return rows(await getDocs(build(name, opts))); },
      async get(id) { const s = await getDoc(doc(fs, base(), name, id)); return s.exists() ? { id: s.id, ...s.data() } : null; },
      async add(data) { const now = Date.now(); const r = await addDoc(collection(fs, base(), name), { createdAt: now, updatedAt: now, ...data }); return r.id; },
      // add() resolves only once the server confirms; use addLocal() for instant UI when offline is likely.
      addLocal(data) { const now = Date.now(); const r = doc(collection(fs, base(), name)); setDoc(r, { createdAt: now, updatedAt: now, ...data }); return r.id; },
      set(id, data, merge = true) { return setDoc(doc(fs, base(), name, id), { updatedAt: Date.now(), ...data }, { merge }); },
      update(id, patch) { return updateDoc(doc(fs, base(), name, id), { updatedAt: Date.now(), ...patch }); },
      remove(id) { return deleteDoc(doc(fs, base(), name, id)); },
    };
  },
  meta(key) {
    const ref = () => doc(fs, base(), 'meta', key);
    return {
      async get() { try { const s = await getDoc(ref()); return s.exists() ? s.data() : {}; } catch { return {}; } }, // offline + uncached -> {}
      set(patch) { return setDoc(ref(), { ...patch, updatedAt: Date.now() }, { merge: true }); },
      watch(cb) { return onSnapshot(ref(), s => cb(s.exists() ? s.data() : {})); },
    };
  },
};
