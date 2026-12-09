// CLASS CONNECT keeps only an account-scoped device cache until the feature-by-feature
// Supabase content repository is complete. It never persists passwords, sessions or profiles.
import { S } from './store.js';
import { makePdfUrl } from './util.js';
import { uploadRemote, remoteUrl } from './remote.js';
import { remoteOn, loadConfig } from './config.js';

const CACHE_PREFIX = 'cc.user-cache.v1:';
let saveTimer = null;
let warned = false;
let last = '';
let listenersAttached = false;
const replacer = (k, v) => (k === 'url' || k === 'blob' ? undefined : v);
const currentUser = () => S.session && !S.sandbox ? S.users.find((u) => u.id === S.session) : null;
const cacheKey = (user) => user ? `${CACHE_PREFIX}${user.id}:${user.communityId || 'none'}` : null;

export function loadState() {
  const user = currentUser();
  if (!user) return;
  try {
    const raw = localStorage.getItem(cacheKey(user));
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.communityId !== (user.communityId || null) || !parsed.data || typeof parsed.data !== 'object') return;
    if (user.communityId) S.data[user.communityId] = parsed.data;
    S.notifs[user.id] = Array.isArray(parsed.notifications) ? parsed.notifications : (S.notifs[user.id] || []);
    last = raw;
  } catch { /* corrupted or unavailable cache: keep the clean server/bootstrap state */ }
}

export function saveState() {
  const user = currentUser();
  if (!user) return;
  try {
    const snapshot = {
      communityId: user.communityId || null,
      data: user.communityId ? (S.data[user.communityId] || {}) : {},
      notifications: S.notifs[user.id] || [],
    };
    const raw = JSON.stringify(snapshot, replacer);
    if (raw === last) return;
    localStorage.setItem(cacheKey(user), raw);
    last = raw;
  } catch {
    if (!warned) {
      warned = true;
      import('./ui.js').then((ui) => ui.toast('This phone could not save the local CLASS CONNECT cache. New changes may be lost after refresh.', 'err'));
    }
  }
}

export function startAutosave() {
  if (!saveTimer) saveTimer = setInterval(saveState, 1500);
  if (!listenersAttached) {
    addEventListener('pagehide', saveState);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveState(); });
    listenersAttached = true;
  }
  try { navigator.storage?.persist?.(); } catch { /* best effort only */ }
}

export function wipeAll() {
  try {
    localStorage.removeItem('cc.state.v2');
    for (let i = localStorage.length - 1; i >= 0; i--) { const key = localStorage.key(i); if (key?.startsWith(CACHE_PREFIX)) localStorage.removeItem(key); }
  } catch { /* ignore */ }
  indexedDB.deleteDatabase('classconnect');
}

export function clearBlobCache() {
  // Revoke object URLs too: a shared phone must not retain the previous account's
  // in-memory attachment handles after sign-out or account switching.
  for (const url of urls.values()) {
    if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
  urls.clear();
  try { dbp?.then((database) => database.close()).catch(() => {}); } catch { /* ignore */ }
  dbp = null;
  try { indexedDB.deleteDatabase('classconnect'); } catch { /* unavailable in restricted browser contexts */ }
}

/* ---------- blobs ---------- */
let dbp;
const db = () => (dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('classconnect', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('blobs');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('blobs', mode); const rq = fn(t.objectStore('blobs')); t.oncomplete = () => res(rq?.result); t.onerror = () => rej(t.error); }); };
/** Save locally and, when configured, wait for the private GitHub upload to finish. */
export const putBlob = async (key, blob, metadata = {}) => {
  await loadConfig();
  if (remoteOn() && !S.sandbox) {
    await uploadRemote(key, blob, metadata);
    return; // cloud files are not duplicated into this phone's IndexedDB cache
  }
  await tx('readwrite', (s) => s.put(blob, key));
};
export const getBlob = (key) => tx('readonly', (s) => s.get(key)).catch(() => undefined);

const urls = new Map();
/** Resolves a playable/downloadable URL for a stored attachment or voice note, or null if the file is not on this device. */
export async function blobUrl(key, fallback) {
  // The in-memory map is reserved for object URLs created by this live session.
  // Signed GitHub download URLs expire, so never cache them across requests.
  if (urls.has(key)) return urls.get(key);
  if (remoteOn()) {
    const signedUrl = await remoteUrl(key);
    return signedUrl || (fallback ? fallback() : null);
  }
  const blob = await getBlob(key);
  const url = blob ? URL.createObjectURL(blob) : (fallback ? fallback() : null);
  if (url) urls.set(key, url);
  return url;
}
export const cacheUrl = (key, url) => urls.set(key, url);
export const attUrl = (att) => (att.url ? Promise.resolve(att.url)
  : blobUrl('att:' + att.id, att.demo ? () => makePdfUrl(att.name.replace(/\.pdf$/i, ''), ['CLASS CONNECT example document.', 'Placeholder PDF generated in your browser.']) : null));
