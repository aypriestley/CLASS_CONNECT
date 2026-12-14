// Application state, relationships and permissions.
//   School -> Department -> Level -> Community
// Accounts and shared class records are stored through the Supabase-backed server API.
import { uid, hash } from './util.js';

export const LEVELS = [100, 200, 300, 400, 500, 600, 700];
export const POSITIONS = ['Class Representative', 'Assistant Class Representative', 'Governor', 'Deputy Governor', 'Other'];

export const PERMS = [
  { k: 'announcements', label: 'Publish announcements', hint: 'Create, edit, pin and delete announcements' },
  { k: 'resources', label: 'Manage academic resources', hint: 'Categories, PDF uploads, replace and remove' },
  { k: 'questions', label: 'Manage questions', hint: 'Create, publish, edit and remove questions' },
  { k: 'answers', label: 'Moderate answers', hint: 'Approve, request revision or remove submissions' },
  { k: 'assignments', label: 'Manage assignments', hint: 'Create assignments and moderate replies' },
  { k: 'inbox', label: 'Direct message inbox', hint: 'Read and reply to private student messages' },
  { k: 'moderation', label: 'Moderate general chat', hint: 'Remove messages and review reports' },
  { k: 'ghost', label: 'Identify Ghost Mode senders', hint: 'See the real account behind an anonymous message' },
  { k: 'groups', label: 'Create and manage chat groups', hint: 'Make groups, choose members, remove messages' },
  { k: 'members', label: 'Manage members', hint: 'Remove members from the community' },
  { k: 'applications', label: 'Review leader applications', hint: 'Approve or reject pending leaders' },
  { k: 'settings', label: 'Edit community settings', hint: 'Identity, sections and features' },
];
export const DEFAULT_LEADER_PERMS = ['announcements', 'resources', 'questions', 'answers', 'assignments', 'inbox', 'moderation', 'groups'];

export const S = {
  users: [], schools: [], departments: [], communities: [], data: {}, notifs: {}, session: null, flags: {}, sandbox: false,
};

const subs = new Set();
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn));
export const emit = () => subs.forEach((f) => f());

/* ---------- name normalisation + duplicate detection ---------- */
export const cleanName = (s = '') => String(s).replace(/\s+/g, ' ').trim();
export const norm = (s = '') =>
  String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['of', 'the', 'and', 'for', 'in', 'at']);
const acronym = (s) => norm(s).split(' ').filter((w) => w && !STOP.has(w)).map((w) => w[0]).join('');
function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
/** Returns {kind:'exact'|'near'|'new', rec}. 'near' = probable duplicate (typo or acronym of an existing name). */
export function matchName(list, name) {
  const n = norm(name);
  if (!n) return { kind: 'new', rec: null };
  const exact = list.find((r) => r.key === n);
  if (exact) return { kind: 'exact', rec: exact };
  let best = null, score = 0;
  for (const r of list) {
    let s = 0;
    const a = acronym(name), b = acronym(r.name);
    if ((n.replace(/ /g, '') === b && n.length >= 3 && !n.includes(' ')) || (r.key.replace(/ /g, '') === a && r.key.length >= 3 && !r.key.includes(' '))) s = 0.95;
    else { const d = lev(n, r.key); s = 1 - d / Math.max(n.length, r.key.length); if (s < 0.86 || Math.min(n.length, r.key.length) < 5) s = 0; }
    if (s > score) { score = s; best = r; }
  }
  return best ? { kind: 'near', rec: best } : { kind: 'new', rec: null };
}
export const schoolMatch = (name) => matchName(S.schools, name);
export const deptMatch = (schoolId, name) => matchName(S.departments.filter((d) => d.schoolId === schoolId), name);

/* ---------- selectors ---------- */
export const me = () => S.users.find((u) => u.id === S.session) || null;
export const userById = (id) => S.users.find((u) => u.id === id) || null;
export const communityOf = (u = me()) => (u ? S.communities.find((c) => c.id === u.communityId) || null : null);
export const cdata = (cid = me()?.communityId) => S.data[cid];
export const isAdmin = (u = me()) => !!u && u.isAdmin === true;
export const isLeader = (u = me()) => !!u && (u.isAdmin === true || (u.role === 'leader' && u.status === 'active'));
export const isPending = (u = me()) => !!u && u.role === 'leader' && u.status === 'pending';
export const can = (perm, u = me()) => isAdmin(u) || (perm !== 'platform' && isLeader(u) && (u.founding || !!u.perms?.[perm]));
export const isFounder = (u = me()) => isAdmin(u) || (isLeader(u) && u.founding);
export const membersOf = (cid) => S.users.filter((u) => u.communityId === cid && u.status === 'active');
export const communityName = (c) => `${c.dept} ${c.level}L`;
export const positionOf = (u) => (u?.isAdmin ? 'Platform Administrator' : u?.position === 'Other' ? u.customPosition || 'Leader' : u?.position || 'Leader');
export const classRep = (cid = me()?.communityId) => {
  const ls = S.users.filter((u) => u.communityId === cid && u.role === 'leader' && u.status === 'active' && (u.isAdmin || u.founding || u.perms?.inbox === true));
  return ls.find((u) => u.position === 'Class Representative') || ls.find((u) => u.founding) || ls[0] || null;
};
export const anonLabel = (userId, cid) => 'Anonymous ' + String((hash(userId + cid) % 900) + 100).padStart(3, '0');

/* directory (only published communities are joinable by students) */
export const findCommunity = (schoolId, deptId, level) => S.communities.find((c) => c.schoolId === schoolId && c.deptId === deptId && c.level === Number(level));
const live = () => S.communities.filter((c) => c.status === 'published');
export const joinableSchools = () => S.schools.filter((s) => live().some((c) => c.schoolId === s.id)).sort((a, b) => a.name.localeCompare(b.name));
export const joinableDepts = (schoolId) => S.departments.filter((d) => d.schoolId === schoolId && live().some((c) => c.deptId === d.id)).sort((a, b) => a.name.localeCompare(b.name));
export const joinableLevels = (deptId) => [...new Set(live().filter((c) => c.deptId === deptId).map((c) => c.level))].sort((a, b) => a - b);
// Public registration counts only communities that have actually been published.
export const registeredSchools = () => S.schools.filter((s) => live().some((c) => c.schoolId === s.id)).sort((a, b) => a.name.localeCompare(b.name));
export const registeredDepts = (schoolId) => S.departments.filter((d) => d.schoolId === schoolId && live().some((c) => c.deptId === d.id)).sort((a, b) => a.name.localeCompare(b.name));
export const registeredLevels = (deptId) => [...new Set(live().filter((c) => c.deptId === deptId).map((c) => c.level))].sort((a, b) => a - b);
export const levelsInDept = (deptId) => S.communities.filter((c) => c.deptId === deptId).sort((a, b) => a.level - b.level);

/* ---------- notifications ---------- */
export const NOTIF_CATS = {
  assignment: 'assignments', announcement: 'announcements', timetable: 'academics', resource: 'academics',
  question: 'academics', answer: 'academics', dm: 'messages', mention: 'messages', application: 'updates', info: 'updates',
};
export function notify(userIds, n) {
  const cat = NOTIF_CATS[n.type] || 'updates';
  userIds.forEach((id) => {
    const u = userById(id);
    if (!u || u.prefs?.[cat] === false) return;
    (S.notifs[id] ||= []).unshift({ id: uid('n'), read: false, ts: Date.now(), ...n });
  });
}
export function notifyCommunity(cid, n, exceptId, only = 'all') {
  const ids = S.users
    .filter((u) => u.communityId === cid && u.status === 'active' && u.id !== exceptId && (only === 'all' || u.role === only))
    .map((u) => u.id);
  notify(ids, n);
}
export const unreadCount = (id = S.session) => (S.notifs[id] || []).filter((n) => !n.read).length;

export function blankData() {
  return { chat: [], leaderChat: [], dms: {}, dmRead: {}, chatRead: {}, categories: [], resources: [], announcements: [], assignments: [], questions: [], groups: [], answers: [], timetable: [], info: [], reports: [], ghostLog: [] };
}
export const defaultPrefs = () => ({ assignments: true, announcements: true, academics: true, messages: true, updates: true });

export function createUser(p) {
  const u = { id: uid('u'), role: 'student', status: 'active', founding: false, perms: {}, joined: Date.now(), prefs: defaultPrefs(), position: null, customPosition: '', ...p };
  S.users.push(u);
  S.notifs[u.id] ||= [];
  return u;
}

/** Reuses the existing record when the typed name matches, otherwise adds a new one to the directory. */
export function ensureSchool(name) {
  const clean = cleanName(name);
  const m = matchName(S.schools, clean);
  if (m.kind === 'exact') return m.rec;
  const rec = { id: uid('sch'), name: clean, key: norm(clean), createdAt: Date.now() };
  S.schools.push(rec);
  return rec;
}
export function ensureDept(schoolId, name) {
  const clean = cleanName(name);
  const m = deptMatch(schoolId, clean);
  if (m.kind === 'exact') return m.rec;
  const rec = { id: uid('dep'), schoolId, name: clean, key: norm(clean), createdAt: Date.now() };
  S.departments.push(rec);
  return rec;
}
export function createCommunity({ schoolId, deptId, level, founderId, status = 'setup' }) {
  const sch = S.schools.find((s) => s.id === schoolId), dep = S.departments.find((d) => d.id === deptId);
  const c = {
    id: uid('c'), schoolId, deptId, school: sch.name, dept: dep.name, level: Number(level), status, founderId, createdAt: Date.now(),
    description: '', courses: ['General'], features: { questions: true, answers: true, announcements: true, ghost: true, reviewAnswers: true }, setupStep: 1,
  };
  S.communities.push(c);
  S.data[c.id] = blankData();
  return c;
}
export function addDefaultCategories(cid, names = ['ORC', 'Manuals', 'Timetables', 'Class Information']) {
  const d = S.data[cid];
  names.forEach((name) => {
    if (!d.categories.some((c) => c.name.toLowerCase() === name.toLowerCase()))
      d.categories.push({ id: uid('cat'), name, desc: '', visible: true, custom: !['ORC', 'Manuals', 'Timetables', 'Class Information'].includes(name) });
  });
}

export function login(id) { S.session = id; emit(); }
export function logout() { S.session = null; emit(); }

/* ---------- local password hashing (device-only; real security needs a server) ---------- */
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
export async function hashPassword(pw, saltB64) {
  if (!crypto?.subtle) throw new Error('Secure storage is unavailable in this browser context.');
  const salt = saltB64 ? Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
  return { salt: b64(salt), hash: b64(bits) };
}
export async function checkPassword(user, pw) {
  if (!user.pw) return false;
  const r = await hashPassword(pw, user.pw.salt);
  return r.hash === user.pw.hash;
}
