// GitHub is the shared source of truth for class content. Browser storage is only an offline cache.
import { S, emit, normalizeData } from './store.js';
import { mergeThreeWay } from './merge.js';
import { makePdfUrl } from './util.js';
import { uploadRemote, remoteUrl } from './remote.js';
import { remoteOn, loadConfig } from './config.js';

const CACHE_PREFIX = 'cc.user-cache.v2:';
let saveTimer = null, syncTimer = null, presenceTimer = null, queuedSaveTimer = null, warned = false, last = '', listenersAttached = false;
let remoteSha = null, lastServerSnapshot = '', saving = false, syncing = false, classRequestBusy = false, syncPromise = null, saveQueued = false;
let pollDelay = 2000, saveRetryDelay = 0, saveRetryAt = 0;
const replacer = (k, v) => (k === 'url' || k === 'blob' ? undefined : v);
const currentUser = () => S.session && !S.sandbox ? S.users.find((u) => u.id === S.session) : null;
const cacheKey = (user) => user ? `${CACHE_PREFIX}${user.id}:${user.communityId || 'none'}` : null;
const communityFor = (user) => user.communityId ? (S.communities.find((c) => c.id === user.communityId) || null) : null;
const snapshotFor = (user) => JSON.stringify({ communityId: user.communityId || null, community: communityFor(user), data: user.communityId ? (S.data[user.communityId] || {}) : {}, notifications: S.notifs[user.id] || [] }, replacer);
const remotePath = (cid) => `/api/class-data?communityId=${encodeURIComponent(cid)}`;

function notifyRemoteUpdate() {
  emit();
  window.dispatchEvent(new Event('cc:remote-update'));
}

async function readRemote(user) {
  const response = await fetch(remotePath(user.communityId), { credentials: 'include', cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${result.error || 'Could not load shared class data.'} (HTTP ${response.status})`);
  const community = result.community && user.communityStatus === 'published' && result.community.status === 'setup'
    ? { ...result.community, status: 'published', setupStep: Math.max(Number(result.community.setupStep || 1), 6) }
    : result.community || null;
  const state = { communityId: user.communityId, community, data: normalizeData(result.data), notifications: result.notifications || [] };
  return { result, state, snapshot: JSON.stringify(state, replacer) };
}

async function pullRemote(user, { force = false } = {}) {
  if (!remoteOn() || !user?.communityId || syncing || classRequestBusy) return false;
  classRequestBusy = true;
  syncing = true;
  syncPromise = new Promise((resolve) => { syncPromiseResolve = resolve; });
  try {
    const { result, state, snapshot: serverSnapshot } = await readRemote(user);
    const localSnapshot = snapshotFor(user);
    if (serverSnapshot === lastServerSnapshot && !force) { remoteSha = result.sha || remoteSha; return false; }
    const localHasUnsavedChanges = !!lastServerSnapshot && localSnapshot !== lastServerSnapshot;
    if (force || !localHasUnsavedChanges) {
      S.data[user.communityId] = normalizeData(state.data);
      if (state.community && typeof state.community === 'object') { const i = S.communities.findIndex((c) => c.id === user.communityId); if (i >= 0) S.communities[i] = state.community; else S.communities.push(state.community); }
      S.notifs[user.id] = Array.isArray(state.notifications) ? state.notifications : [];
      remoteSha = result.sha || null;
      lastServerSnapshot = snapshotFor(user);
      try { localStorage.setItem(cacheKey(user), lastServerSnapshot); } catch {}
      if (force || serverSnapshot !== localSnapshot) notifyRemoteUpdate();
      return true;
    }
    return false;
  } finally {
    syncing = false;
    classRequestBusy = false;
    syncPromiseResolve?.(); syncPromiseResolve = null; syncPromise = null;
    if (saveQueued) { saveQueued = false; scheduleSaveState(0); }
  }
}
let syncPromiseResolve = null;

async function rebaseAfterConflict(user) {
  if (syncPromise) await syncPromise;
  if (syncing) return false;
  syncing = true;
  try {
    const { result, state: serverState, snapshot: serverSnapshot } = await readRemote(user);
    let base = {};
    try { base = JSON.parse(lastServerSnapshot || '{}'); } catch {}
    let local = {};
    try { local = JSON.parse(snapshotFor(user)); } catch {}
    const merged = mergeThreeWay(base, local, serverState);
    S.data[user.communityId] = normalizeData(merged.data || serverState.data);
    if (merged.community && typeof merged.community === 'object') { const i = S.communities.findIndex((c) => c.id === user.communityId); if (i >= 0) S.communities[i] = merged.community; else S.communities.push(merged.community); }
    S.notifs[user.id] = Array.isArray(merged.notifications) ? merged.notifications : serverState.notifications;
    remoteSha = result.sha || null;
    lastServerSnapshot = serverSnapshot;
    try { localStorage.setItem(cacheKey(user), snapshotFor(user)); } catch {}
    notifyRemoteUpdate();
    scheduleSaveState(0);
    return true;
  } finally { syncing = false; }
}

export async function loadState() {
  const user = currentUser();
  if (!user) return;
  await loadConfig();
  if (remoteOn()) {
    try { await pullRemote(user, { force: true }); return; }
    catch (error) {
      console.warn('Shared GitHub data could not be loaded:', error.message);
      import('./ui.js').then((ui) => ui.toast(`Could not load the latest class data: ${error.message}`, 'err'));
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

export function scheduleSaveState(delay = 120) {
  if (queuedSaveTimer) clearTimeout(queuedSaveTimer);
  queuedSaveTimer = setTimeout(() => { queuedSaveTimer = null; void saveState(); }, delay);
}

export async function saveState() {
  const user = currentUser();
  if (!user) return true;
  const raw = snapshotFor(user);
  try { localStorage.setItem(cacheKey(user), raw); } catch {
    if (!warned) { warned = true; import('./ui.js').then((ui) => ui.toast('This phone could not save its offline cache.', 'err')); }
  }
  if (raw === lastServerSnapshot || !remoteOn() || !user.communityId) return true;
  if (Date.now() < saveRetryAt) return false;
  if (saving || classRequestBusy) { saveQueued = true; return false; }
  classRequestBusy = true;
  saving = true;
  try {
    const response = await fetch('/api/class-data', {
      method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ communityId: user.communityId, community: communityFor(user), data: S.data[user.communityId] || {}, notifications: S.notifs[user.id] || [], sha: remoteSha || '' }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.status === 409) {
      await rebaseAfterConflict(user);
      return false;
    }
    if (!response.ok) throw new Error(`${result.error || 'GitHub could not save class data.'} (HTTP ${response.status})`);
    remoteSha = result.sha || remoteSha;
    lastServerSnapshot = raw;
    last = raw;
    saveRetryDelay = 0; saveRetryAt = 0;
    return true;
  } catch (error) {
    console.warn('GitHub class data save failed:', error.message);
    saveRetryDelay = Math.min(saveRetryDelay ? saveRetryDelay * 2 : 3000, 60000);
    saveRetryAt = Date.now() + saveRetryDelay;
    if (!warned) { warned = true; import('./ui.js').then((ui) => ui.toast(`Your latest changes could not be saved: ${error.message}`, 'err')); }
    return false;
  } finally {
    saving = false;
    classRequestBusy = false;
    if (saveQueued) { saveQueued = false; scheduleSaveState(Math.max(0, saveRetryAt - Date.now())); }
  }
}

export async function flushSaveState(timeoutMs = 12000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (saving || classRequestBusy) { await new Promise((resolve) => setTimeout(resolve, 50)); continue; }
    if (Date.now() < saveRetryAt) { await new Promise((resolve) => setTimeout(resolve, Math.min(200, saveRetryAt - Date.now()))); continue; }
    if (await saveState()) return true;
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  return false;
}

async function sendPresenceHeartbeat() {
  const user = currentUser();
  if (!user || document.visibilityState === 'hidden' || !remoteOn()) return;
  try { await fetch('/api/dm-presence', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'heartbeat' }) }); } catch {}
}

async function pollSafely(user) {
  try { await pullRemote(user); pollDelay = 2000; return true; }
  catch (error) {
    pollDelay = Math.min(pollDelay * 2, 60000);
    console.warn(`Shared GitHub data refresh failed; retrying in ${Math.round(pollDelay / 1000)}s:`, error.message);
    return false;
  }
}

function schedulePoll(delay = pollDelay) {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    syncTimer = null;
    const startedAt = Date.now();
    const user = currentUser();
    if (user && document.visibilityState !== 'hidden') await pollSafely(user);
    schedulePoll(Math.max(0, pollDelay - (Date.now() - startedAt)));
  }, delay);
}

export function startAutosave() {
  if (!presenceTimer) { void sendPresenceHeartbeat(); presenceTimer = setInterval(() => { void sendPresenceHeartbeat(); }, 60000); }
  if (!saveTimer) saveTimer = setInterval(() => { void saveState(); }, 1500);
  if (!syncTimer) schedulePoll();
  if (!listenersAttached) {
    addEventListener('pagehide', () => { void saveState(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void saveState();
      else { const user = currentUser(); if (user) { pollDelay = 2000; void pollSafely(user).finally(() => schedulePoll()); } }
    });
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
export const putBlob = async (key, blob, metadata = {}) => { await loadConfig(); if (remoteOn() && !S.sandbox) { await uploadRemote(key, blob, metadata); return; } await tx('readwrite', (s) => s.put(blob, key)); };
export const getBlob = (key) => tx('readonly', (s) => s.get(key)).catch(() => undefined);
const urls = new Map();
export async function blobUrl(key, fallback) {
  if (urls.has(key)) return urls.get(key);
  if (remoteOn()) { const signedUrl = await remoteUrl(key); return signedUrl || (fallback ? fallback() : null); }
  const blob = await getBlob(key); const url = blob ? URL.createObjectURL(blob) : (fallback ? fallback() : null); if (url) urls.set(key, url); return url;
}
export const cacheUrl = (key, url) => urls.set(key, url);
export const attUrl = (att) => (att.url ? Promise.resolve(att.url) : blobUrl('att:' + att.id, att.demo ? () => makePdfUrl(att.name.replace(/\.pdf$/i, ''), ['CLASS CONNECT example document.', 'Placeholder PDF generated in your browser.']) : null));
