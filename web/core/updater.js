// Software Update: talks to sw.js. Deploys never change the phone on their own;
// the user installs them from Settings (or Automatic Updates installs them at launch).
import { BUILD } from './build.js';

export const installedVersion = BUILD.version;

export async function registerWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try { return await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }); }
  catch (e) { console.warn('SW registration failed', e); return null; }
}
function ask(msg, onProgress) {
  return new Promise(async (resolve, reject) => {
    const reg = await Promise.race([navigator.serviceWorker?.ready, new Promise(r => setTimeout(r, 5000))]);
    const sw = navigator.serviceWorker?.controller || reg?.active;
    if (!sw) return reject(new Error('Updates are not available in this browser.'));
    const ch = new MessageChannel();
    ch.port1.onmessage = e => {
      if (e.data.progress != null) return onProgress?.(e.data.progress);
      e.data.ok ? resolve(e.data) : reject(new Error(e.data.error));
    };
    sw.postMessage(msg, [ch.port2]);
  });
}
export const workerStatus = () => ask({ type: 'status' }).then(r => r.info).catch(() => null);

const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

/** -> { available: bool, latest: manifest, newApps: [{id,name}] } */
export async function checkForUpdate(currentApps = []) {
  const r = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not check for updates');
  const latest = await r.json();
  const have = new Set(currentApps.map(a => a.id));
  const result = { available: cmp(latest.version, BUILD.version) > 0, latest, newApps: (latest.apps || []).filter(a => !have.has(a.id)) };
  localStorage.setItem('brain.lastCheck', JSON.stringify({ at: Date.now(), version: latest.version, available: result.available }));
  window.dispatchEvent(new CustomEvent('brain:update-status', { detail: result }));
  return result;
}
export async function installUpdate(onProgress) {
  await ask({ type: 'install' }, onProgress);
  sessionStorage.setItem('brain.justUpdated', '1');
  location.reload();
}
export const autoUpdate = {
  get: () => localStorage.getItem('brain.autoUpdate') === '1',
  set: v => localStorage.setItem('brain.autoUpdate', v ? '1' : '0'),
};
