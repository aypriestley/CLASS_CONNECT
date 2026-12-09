// Supabase Auth and profile provisioning for CLASS CONNECT.
// The browser only receives the Supabase publishable/anon key; service credentials stay on Vercel.
import { CFG, loadConfig } from './config.js';
import { setAuthToken } from './remote.js';
import { S, blankData, defaultPrefs, login as setLocalSession, logout as clearLocalSession } from './store.js';
import { clearBlobCache } from './storage.js';

let clientPromise;
let activeUser = null;
let lastAuthError = '';

function clearAuthenticatedState() {
  activeUser = null;
  clearBlobCache();
  S.users = [];
  S.data = {};
  S.notifs = {};
  clearLocalSession();
}

export const authConfigured = () => !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
export const getAuthUser = () => activeUser;

async function client() {
  await loadConfig();
  if (!authConfigured()) throw new Error('Supabase is not configured yet. Add SUPABASE_URL and SUPABASE_ANON_KEY in Vercel, then redeploy.');
  if (!clientPromise) clientPromise = import('https://esm.sh/@supabase/supabase-js@2').then(({ createClient }) => {
    const sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, flowType: 'pkce' },
      global: { headers: { 'x-application-name': 'class-connect' } },
    });
    setAuthToken(async () => (await sb.auth.getSession()).data.session?.access_token || null);
    sb.auth.onAuthStateChange((_event, session) => {
      activeUser = session?.user || null;
      if (!session) clearAuthenticatedState();
    });
    return sb;
  });
  return clientPromise;
}

function toUser(row, school = '', dept = '') {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    status: row.status,
    founding: !!row.founding,
    perms: row.perms || {},
    prefs: { ...defaultPrefs(), ...(row.prefs || {}) },
    communityId: row.community_id || null,
    school,
    dept,
    level: row.level || 0,
    position: row.position || null,
    customPosition: row.custom_position || '',
    joined: row.joined_at ? Date.parse(row.joined_at) : Date.now(),
    email: activeUser?.email || '',
  };
}

function mapCommunity(row, schoolName = '', deptName = '') {
  if (!row) return null;
  return {
    id: row.id, schoolId: row.school_id, deptId: row.dept_id,
    school: schoolName, dept: deptName, level: Number(row.level), status: row.status,
    founderId: row.founder_id, createdAt: Date.parse(row.created_at || '') || Date.now(),
    description: row.description || '', courses: row.courses || ['General'],
    features: row.features || { questions: true, answers: true, announcements: true, ghost: true, reviewAnswers: true },
    settings: row.settings || {}, setupStep: row.settings?.setupStep || 1,
  };
}

export async function refreshDirectory() {
  const sb = await client();
  const [schools, depts, directory] = await Promise.all([
    sb.from('schools').select('id,name,key,created_at').order('name'),
    sb.from('departments').select('id,school_id,name,key,created_at').order('name'),
    sb.from('community_directory').select('id,school_id,dept_id,level,description,courses,created_at').order('level'),
  ]);
  const err = schools.error || depts.error || directory.error;
  if (err) throw new Error(err.message || 'Could not load the school directory.');
  S.schools = (schools.data || []).map((r) => ({ id: r.id, name: r.name, key: r.key, createdAt: Date.parse(r.created_at) || Date.now() }));
  S.departments = (depts.data || []).map((r) => ({ id: r.id, schoolId: r.school_id, name: r.name, key: r.key, createdAt: Date.parse(r.created_at) || Date.now() }));
  S.communities = (directory.data || []).map((r) => {
    const s = S.schools.find((x) => x.id === r.school_id)?.name || '';
    const d = S.departments.find((x) => x.id === r.dept_id)?.name || '';
    return mapCommunity({ ...r, status: 'published' }, s, d);
  });
}

async function completeRegistration(sb, user) {
  const meta = user?.user_metadata?.cc_registration;
  if (!meta || typeof meta !== 'object') return;
  const { data: existing, error: readError } = await sb.from('profiles').select('id').eq('id', user.id).maybeSingle();
  if (readError) throw new Error(readError.message);
  if (existing) return;
  const { error } = await sb.rpc('complete_registration', {
    username_in: meta.username,
    role_in: meta.role,
    school_name_in: meta.schoolName || '',
    department_name_in: meta.departmentName || '',
    level_in: Number(meta.level || 0),
    position_in: meta.position || null,
    custom_position_in: meta.customPosition || '',
    community_id_in: meta.communityId || null,
  });
  if (error) throw new Error(error.message || 'Your account was created, but profile setup did not finish. Sign in again to retry.');
}

export async function hydrateSignedInUser() {
  const sb = await client();
  const { data: sessionData, error: sessionError } = await sb.auth.getSession();
  if (sessionError) throw new Error(sessionError.message);
  const user = sessionData.session?.user;
  activeUser = user || null;
  if (!user) { clearAuthenticatedState(); return null; }
  if (S.session && S.session !== user.id) { S.users = []; S.data = {}; S.notifs = {}; clearLocalSession(); }

  await completeRegistration(sb, user);
  const { data: profile, error: pErr } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (pErr) throw new Error(pErr.message);
  if (!profile) throw new Error('Your email is verified, but your CLASS CONNECT profile is not ready. Sign out and sign in again to retry setup.');

  await refreshDirectory();
  let community = null;
  if (profile.community_id) {
    const { data: cRow, error: cErr } = await sb.from('communities').select('*').eq('id', profile.community_id).maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (cRow) {
      const school = S.schools.find((x) => x.id === cRow.school_id)?.name || '';
      const dept = S.departments.find((x) => x.id === cRow.dept_id)?.name || '';
      community = mapCommunity(cRow, school, dept);
      const ix = S.communities.findIndex((x) => x.id === community.id);
      if (ix >= 0) S.communities[ix] = community; else S.communities.push(community);
      S.data[community.id] = S.data[community.id] || blankData();
    }
  }

  const school = community?.school || '';
  const dept = community?.dept || '';
  const current = toUser({ ...profile, level: community?.level }, school, dept);
  S.users = [];
  if (profile.community_id) {
    const { data: memberRows } = await sb.from('community_profiles').select('*');
    (memberRows || []).forEach((row) => {
      if (row.id === current.id) return;
      const roleUser = toUser({ ...row, level: community?.level }, school, dept);
      S.users.push(roleUser);
    });
    // Leaders with member/application permissions may see additional profile fields through RLS.
    const { data: visibleProfiles } = await sb.from('profiles').select('id,username,role,status,position,custom_position,founding,perms,prefs,community_id,joined_at').eq('community_id', profile.community_id);
    (visibleProfiles || []).forEach((row) => {
      const ix = S.users.findIndex((x) => x.id === row.id);
      const mapped = toUser({ ...row, level: community?.level }, school, dept);
      if (ix >= 0) S.users[ix] = mapped; else if (row.id !== current.id) S.users.push(mapped);
    });
  }
  S.users.push(current);
  S.notifs = { [current.id]: [] };
  const { data: notifications } = await sb.from('notifications').select('*').eq('user_id', current.id).order('created_at', { ascending: false }).limit(100);
  S.notifs[current.id] = (notifications || []).map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, route: n.route, read: n.read, ts: Date.parse(n.created_at) || Date.now() }));
  setLocalSession(current.id);
  lastAuthError = '';
  return current;
}

export async function signUpAccount({ email, password, username, role, schoolName, departmentName, level, position, customPosition, communityId }) {
  const sb = await client();
  const registration = { username, role, schoolName: schoolName || '', departmentName: departmentName || '', level: Number(level || 0), position: position || '', customPosition: customPosition || '', communityId: communityId || null };
  const { data, error } = await sb.auth.signUp({
    email: String(email).trim().toLowerCase(), password,
    options: { data: { cc_registration: registration }, emailRedirectTo: location.origin + '/' },
  });
  if (error) throw new Error(error.message);
  if (!data.session) return { needsVerification: true };
  const current = await hydrateSignedInUser();
  return { needsVerification: false, user: current };
}

export async function signInAccount(email, password) {
  const sb = await client();
  const { error } = await sb.auth.signInWithPassword({ email: String(email).trim().toLowerCase(), password });
  if (error) throw new Error(error.message);
  return hydrateSignedInUser();
}

export async function signOutAccount() {
  try {
    const sb = await client();
    const { error } = await sb.auth.signOut();
    if (error) throw error;
  } finally {
    clearAuthenticatedState();
  }
}

export async function updateRemoteUsername(username) {
  if (!activeUser) throw new Error('Sign in again before changing your username.');
  const sb = await client();
  const { error } = await sb.from('profiles').update({ username }).eq('id', activeUser.id);
  if (error) throw new Error(error.message);
}

export async function updateRemotePrefs(prefs) {
  if (!activeUser) throw new Error('Sign in again before changing preferences.');
  const sb = await client();
  const { error } = await sb.from('profiles').update({ prefs }).eq('id', activeUser.id);
  if (error) throw new Error(error.message);
}

export async function joinCommunity(communityId) {
  if (!activeUser) throw new Error('Sign in first.');
  const sb = await client();
  const { error } = await sb.rpc('join_community', { target_community: communityId });
  if (error) throw new Error(error.message);
  return hydrateSignedInUser();
}

export async function resubmitLeaderApplication() {
  if (!activeUser) throw new Error('Sign in first.');
  const sb = await client();
  const { error } = await sb.rpc('resubmit_leader_application');
  if (error) throw new Error(error.message);
  return hydrateSignedInUser();
}

export async function initAuth() {
  await loadConfig();
  if (!authConfigured()) {
    clearAuthenticatedState(); S.schools = []; S.departments = []; S.communities = [];
    return false;
  }
  try {
    await client();
    await hydrateSignedInUser();
    await refreshDirectory();
    return true;
  } catch (error) {
    lastAuthError = error?.message || 'Could not initialise Supabase authentication.';
    clearAuthenticatedState();
    return true; // Auth is configured, so local account fallback must remain disabled.
  }
}

export const authStatusMessage = () => lastAuthError;
