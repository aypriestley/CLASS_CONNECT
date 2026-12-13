// Supabase is the shared source of truth for class content. Browser storage is only an offline cache.
import { S, blankData, emit } from './store.js';
import { makePdfUrl } from './util.js';
import { uploadRemote, remoteUrl } from './remote.js';
import { remoteOn, loadConfig } from './config.js';

const CACHE_PREFIX = 'cc.user-cache.v2:';
let saveTimer = null, syncTimer = null, presenceTimer = null, warned = false, last = '', listenersAttached = false;
let remoteSha = null, lastServerSnapshot = '', saveFlight = null, hydratedKey = null, pullFlight = null, pullFlightKey = '';
const hydrationKey = (user) => `${user.id}:${user.communityId || 'none'}`;
/** Forget everything about the previous session (called on log out / before a new login). */
export function resetSyncState() { remoteSha = null; lastServerSnapshot = ''; last = ''; hydratedKey = null; }
const replacer = (k, v) => (k === 'url' || k === 'blob' ? undefined : v);
const currentUser = () => S.session && !S.sandbox ? S.users.find((u) => u.id === S.session) : null;
const cacheKey = (user) => user ? `${CACHE_PREFIX}${user.id}:${user.communityId || 'none'}` : null;
const communityFor = (user) => user.communityId ? (S.communities.find((c) => c.id === user.communityId) || null) : null;
const snapshotFor = (user) => JSON.stringify({ communityId: user.communityId || null, community: communityFor(user), data: user.communityId ? (S.data[user.communityId] || {}) : {}, notifications: S.notifs[user.id] || [] }, replacer);
const remotePath = (cid) => `/api/class-data?communityId=${encodeURIComponent(cid)}`;

function normalizeCommunity(raw, user) {
  const c = raw && typeof raw === 'object' ? raw : {};
  return {
    ...c,
    id: c.id || user?.communityId || '',
    courses: Array.isArray(c.courses) && c.courses.length ? c.courses : ['General'],
    features: { questions: true, answers: true, announcements: true, ghost: true, reviewAnswers: true, ...(c.features || {}) },
  };
}

function normalizeData(raw) {
  const d = { ...blankData(), ...(raw && typeof raw === 'object' ? raw : {}) };
  for (const key of Object.keys(blankData())) if (!Array.isArray(d[key]) && !['dms', 'dmRead', 'chatRead'].includes(key)) d[key] = [];
  if (!d.dms || typeof d.dms !== 'object' || Array.isArray(d.dms)) d.dms = {};
  if (!d.dmRead || typeof d.dmRead !== 'object' || Array.isArray(d.dmRead)) d.dmRead = {};
  if (!d.chatRead || typeof d.chatRead !== 'object' || Array.isArray(d.chatRead)) d.chatRead = {};
  for (const key of ['announcements', 'assignments', 'questions', 'answers']) {
    d[key] = d[key].map((item) => ({ ...item, attachments: Array.isArray(item?.attachments) ? item.attachments : [] }));
  }
  d.announcements = d.announcements.map((item) => ({ ...item, replies: Array.isArray(item?.replies) ? item.replies : [] }));
  d.assignments = d.assignments.map((item) => ({ ...item, replies: Array.isArray(item?.replies) ? item.replies : [] }));
  d.groups = d.groups.map((group) => ({ ...group, members: group?.members === 'all' ? 'all' : (Array.isArray(group?.members) ? group.members : []), messages: Array.isArray(group?.messages) ? group.messages : [] }));
  for (const [id, messages] of Object.entries(d.dms)) d.dms[id] = Array.isArray(messages) ? messages : [];
  return d;
}

async function pullRemote(user, { force = false } = {}) {
  if (!remoteOn() || !user?.communityId) return false;
  const userKey = hydrationKey(user);
  if (pullFlight) {
    if (pullFlightKey === userKey) {
      const loaded = await pullFlight.catch(() => false);
      if (loaded || !force) return loaded;
    } else await pullFlight.catch(() => false);
  }
  const flight = (async () => {
    const response = await fetch(remotePath(user.communityId), { credentials: 'include', cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Could not load shared class data.');
    const activeUser = currentUser();
    if (!activeUser || hydrationKey(activeUser) !== userKey) return false;
    const community = normalizeCommunity(result.community || communityFor(user), user);
    const data = normalizeData(result.data);
    const notifications = Array.isArray(result.notifications) ? result.notifications : [];
    const serverSnapshot = JSON.stringify({ communityId: user.communityId, community, data, notifications }, replacer);
    const localSnapshot = snapshotFor(user);
    const localHasUnsavedChanges = !!lastServerSnapshot && localSnapshot !== lastServerSnapshot;
    if (force || !localHasUnsavedChanges) {
      const liveData = S.data[user.communityId] || {};
      Object.keys(liveData).forEach((key) => { if (!(key in data)) delete liveData[key]; });
      Object.assign(liveData, data);
      S.data[user.communityId] = liveData;
      const i = S.communities.findIndex((c) => c.id === user.communityId);
      if (i >= 0) S.communities[i] = { ...S.communities[i], ...community }; else S.communities.push(community);
      S.notifs[user.id] = notifications;
      remoteSha = result.sha || null;
      lastServerSnapshot = snapshotFor(user);
      hydratedKey = hydrationKey(user);
      try { localStorage.setItem(cacheKey(user), lastServerSnapshot); } catch {}
      emit();
      return true;
    }
    return false;
  })();
  pullFlight = flight;
  pullFlightKey = userKey;
  try { return await flight; }
  finally { if (pullFlight === flight) { pullFlight = null; pullFlightKey = ''; } }
}

export async function loadState() {
  const user = currentUser();
  if (!user) return;
  await loadConfig();
  if (remoteOn()) {
    try { await pullRemote(user, { force: true }); return; }
    catch (error) {
      console.warn('Shared class data could not be loaded:', error.message);
      import('./ui.js').then((ui) => ui.toast(`Could not load the latest class data: ${error.message || 'The server could not reach Supabase.'}`, 'err'));
    }
  }
  try {
    const raw = localStorage.getItem(cacheKey(user));
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.communityId !== (user.communityId || null) || !parsed.data || typeof parsed.data !== 'object') return;
    if (user.communityId) S.data[user.communityId] = normalizeData(parsed.data);
    S.notifs[user.id] = Array.isArray(parsed.notifications) ? parsed.notifications : (S.notifs[user.id] || []);
    last = raw;
  } catch {}
}

export async function saveState() {
  const user = currentUser();
  if (!user) return false;
  const raw = snapshotFor(user);
  try { localStorage.setItem(cacheKey(user), raw); } catch {
    if (!warned) { warned = true; import('./ui.js').then((ui) => ui.toast('This phone could not save its offline cache.', 'err')); }
  }
  if (raw === lastServerSnapshot || !remoteOn() || !user.communityId) return true;
  // Never push local (still empty) data to the server before the real class data has been loaded once.
  if (hydratedKey !== hydrationKey(user)) {
    try { await pullRemote(user, { force: true }); } catch { return false; }
    if (hydratedKey !== hydrationKey(user)) return false;
    if (snapshotFor(user) === lastServerSnapshot) return true;
  }
  if (saveFlight) {
    await saveFlight.catch(() => false);
    if (snapshotFor(user) === lastServerSnapshot) return true;
    return saveState();
  }
  const flight = (async () => {
    let committed = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const pending = snapshotFor(user);
      if (pending === lastServerSnapshot) return true;
      const expectedSha = remoteSha || '';
      const response = await fetch('/api/class-data', {
        method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ communityId: user.communityId, community: communityFor(user), data: S.data[user.communityId] || {}, notifications: S.notifs[user.id] || [], sha: expectedSha }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.status === 409) {
        if (attempt < 4) { await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1))); continue; }
        throw new Error(result.error || 'Another device is saving class data. Please try again.');
      }
      if (!response.ok) throw new Error(result.error || 'Supabase could not save class data.');
      committed = true;
      const current = snapshotFor(user);
      lastServerSnapshot = pending;
      last = pending;
      if (current !== pending) {
        // Keep the old SHA so the next POST asks the server to merge concurrent messages.
        continue;
      }
      remoteSha = result.sha || remoteSha;
      try { await pullRemote(user, { force: true }); }
      catch (error) { console.warn('Saved class data, but could not refresh the canonical copy:', error.message); }
      return true;
    }
    return committed;
  })();
  saveFlight = flight;
  try {
    const saved = await flight;
    if (!saved && !warned) { warned = true; import('./ui.js').then((ui) => ui.toast('Your latest changes are still waiting to save. Check your connection and try again.', 'err')); }
    return saved;
  } catch (error) {
    console.warn('Supabase class data save failed:', error.message);
    if (!warned) { warned = true; import('./ui.js').then((ui) => ui.toast('Your latest changes could not be saved to Supabase. Check your connection.', 'err')); }
    return false;
  } finally { saveFlight = null; }
}

async function sendPresenceHeartbeat() {
  const user = currentUser();
  if (!user || document.visibilityState === 'hidden' || !remoteOn()) return;
  try { await fetch('/api/dm-presence', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'heartbeat' }) }); } catch {}
}

async function refreshRemoteForCurrentUser() {
  const user = currentUser();
  if (!user || document.visibilityState === 'hidden') return;
  try { await pullRemote(user); }
  catch (error) { console.warn('Foreground class data refresh failed:', error.message); }
}

export function startAutosave() {
  if (!presenceTimer) { void sendPresenceHeartbeat(); presenceTimer = setInterval(() => { void sendPresenceHeartbeat(); }, 60000); }
  if (!saveTimer) saveTimer = setInterval(() => { void saveState(); }, 1500);
  if (!syncTimer) syncTimer = setInterval(() => { void refreshRemoteForCurrentUser(); }, 6000);
  if (!listenersAttached) {
    addEventListener('pagehide', () => { void saveState(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void saveState();
      else void refreshRemoteForCurrentUser();
    });
    addEventListener('focus', () => { void refreshRemoteForCurrentUser(); });
    addEventListener('pageshow', () => { void refreshRemoteForCurrentUser(); });
    addEventListener('online', () => { void refreshRemoteForCurrentUser(); });
    listenersAttached = true;
  }
  try { navigator.storage?.persist?.(); } catch {}
}

export function wipeAll() {
  try { localStorage.removeItem('cc.state.v2'); for (let i = localStorage.length - 1; i >= 0; i--) { const key = localStorage.key(i); if (key?.startsWith(CACHE_PREFIX)) localStorage.removeItem(key); } } catch {}
  indexedDB.deleteDatabase('classconnect');
}

export function clearBlobCache() {
  for (const url of urls.values()) if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
  urls.clear(); try { dbp?.then((database) => database.close()).catch(() => {}); } catch {}
  dbp = null; try { indexedDB.deleteDatabase('classconnect'); } catch {}
}

let dbp;
const db = () => (dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('classconnect', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('blobs'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('blobs', mode); const rq = fn(t.objectStore('blobs')); t.oncomplete = () => res(rq?.result); t.onerror = () => rej(t.error); }); };
export const putBlob = async (key, blob, metadata = {}) => { await loadConfig(); if (remoteOn() && !S.sandbox) { const who = S.users.find((x) => x.id === S.session); await uploadRemote(key, blob, who?.isAdmin ? { ...metadata, communityId: who.communityId } : metadata); return; } await tx('readwrite', (s) => s.put(blob, key)); };
export const getBlob = (key) => tx('readonly', (s) => s.get(key)).catch(() => undefined);
const urls = new Map();
export async function blobUrl(key, fallback) {
  if (urls.has(key)) return urls.get(key);
  if (remoteOn()) { const signedUrl = await remoteUrl(key); return signedUrl || (fallback ? fallback() : null); }
  const blob = await getBlob(key); const url = blob ? URL.createObjectURL(blob) : (fallback ? fallback() : null); if (url) urls.set(key, url); return url;
}
export const cacheUrl = (key, url) => urls.set(key, url);
export const attUrl = (att) => (att.url ? Promise.resolve(att.url) : blobUrl('att:' + att.id, att.demo ? () => makePdfUrl(att.name.replace(/\.pdf$/i, ''), ['CLASS CONNECT example document.', 'Placeholder PDF generated in your browser.']) : null));
