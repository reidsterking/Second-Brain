/* Brain service worker.
 * The app runs entirely from a versioned cache ("brain-v-<version>"). Nothing new is used
 * until the Settings app (or Automatic Updates) asks this worker to install a release.
 * A deploy therefore never changes what's on the phone by itself.
 * This file only needs to change if the update mechanism itself changes. */
const META = 'brain-meta';
const PREFIX = 'brain-v-';

async function getInstalled() {
  const c = await caches.open(META);
  const r = await c.match('/__installed');
  return r ? r.json() : null;
}
async function setInstalled(info) {
  const c = await caches.open(META);
  await c.put('/__installed', new Response(JSON.stringify(info), { headers: { 'content-type': 'application/json' } }));
}
async function fetchManifest() {
  const r = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not reach the update server (' + r.status + ')');
  return r.json();
}
async function sha(buf) {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

let installing = null;
async function installRelease(progress = () => {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const m = await fetchManifest();
    const name = PREFIX + m.version + '-' + Date.now();
    const cache = await caches.open(name);
    const files = Object.entries(m.files);
    let done = 0, mismatch = false;
    const queue = files.slice();
    async function worker() {
      while (queue.length && !mismatch) {
        const [path, hash] = queue.shift();
        const res = await fetch(path + '?v=' + hash, { cache: 'no-store' });
        if (!res.ok) throw new Error('Download failed: ' + path);
        const buf = await res.clone().arrayBuffer();
        if ((await sha(buf)) !== hash) { mismatch = true; return; } // a newer deploy landed mid-download
        await cache.put(path, new Response(buf, { headers: res.headers }));
        progress(++done, files.length);
      }
    }
    await Promise.all(Array.from({ length: 6 }, worker));
    if (mismatch) { await caches.delete(name); continue; }
    const prev = await getInstalled();
    await setInstalled({ version: m.version, cache: name, notes: m.notes || '', installedAt: Date.now(), previous: prev && prev.version });
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== name) await caches.delete(k);
    return m.version;
  }
  throw new Error('The server was mid-update. Try again in a minute.');
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    if (!(await getInstalled())) { try { await installRelease(); } catch (err) { /* offline: boot.js finishes it on a later launch */ } }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname === '/version.json' || url.pathname === '/sw.js' || url.pathname.startsWith('/__')) return;
  e.respondWith((async () => {
    const inst = await getInstalled();
    if (inst) {
      const c = await caches.open(inst.cache);
      const key = req.mode === 'navigate' || url.pathname === '/' ? '/index.html' : url.pathname;
      const hit = await c.match(key);
      if (hit) return hit;
    }
    return fetch(req);
  })());
});

self.addEventListener('message', e => {
  const port = e.ports[0];
  const reply = msg => port && port.postMessage(msg);
  const { type } = e.data || {};
  if (type === 'status') {
    getInstalled().then(info => reply({ ok: true, info }));
  } else if (type === 'install') {
    installing = installing || installRelease((done, total) => reply({ progress: done / total }))
      .finally(() => { installing = null; });
    installing.then(version => reply({ ok: true, version }), err => reply({ ok: false, error: String(err.message || err) }));
  }
});
