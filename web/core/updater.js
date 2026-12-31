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
/** how: 'you' (Download and Install in Settings) or 'auto' (Automatic Updates at launch). */
export async function installUpdate(onProgress, how = 'you') {
  await ask({ type: 'install' }, onProgress);
  sessionStorage.setItem('brain.justUpdated', how);
  location.reload();
}

/* Update history, kept on this device: [{ version, from, at, how: 'you'|'auto'|null }] newest first. */
export const updateHistory = () => { try { return JSON.parse(localStorage.getItem('brain.updates') || '[]'); } catch { return []; } };
/** Called once at launch after an install. Older versions only left '1', so who did it is a best guess. */
export async function recordUpdate(flag) {
  const info = await workerStatus();
  const how = flag === 'you' || flag === 'auto' ? flag : (autoUpdate.get() ? null : 'you');
  const list = updateHistory().filter(x => x.version !== installedVersion);
  list.unshift({ version: installedVersion, from: info?.previous || null, at: info?.installedAt || Date.now(), how });
  localStorage.setItem('brain.updates', JSON.stringify(list.slice(0, 20)));
}
/** The latest install, from history or (before history existed) from the installed release. */
export async function lastUpdate() {
  const [top] = updateHistory();
  if (top && top.version === installedVersion) return top;
  const info = await workerStatus();
  return info?.installedAt ? { version: installedVersion, from: info.previous || null, at: info.installedAt, how: undefined } : null;
}
export const howText = how => how === 'you' ? 'You installed it' : how === 'auto' ? 'Installed automatically' : how === null ? 'Installed while Automatic Updates was on' : 'Installed';
export const autoUpdate = {
  get: () => localStorage.getItem('brain.autoUpdate') === '1',
  set: v => localStorage.setItem('brain.autoUpdate', v ? '1' : '0'),
};
