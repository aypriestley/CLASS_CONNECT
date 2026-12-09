// Shared server-only helpers for CLASS CONNECT. GitHub and Supabase service secrets never reach the browser.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const env = (key, fallback = '') => process.env[key] || fallback;
export const provider = () => (env('STORAGE_PROVIDER', 'local') || 'local').toLowerCase();
export const MAX_BYTES = { pdf: 2.5 * 1024 * 1024, voice: 2.5 * 1024 * 1024 };
const SUPABASE = () => env('SUPABASE_URL').replace(/\/+$/, '');
const publicKey = () => env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY');
const githubReady = () => !!(env('GITHUB_TOKEN') && env('GITHUB_OWNER') && env('GITHUB_REPO'));

export const send = (res, status, body, headers = {}) => {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v));
  res.end(JSON.stringify(body));
};

const hits = new Map();
export function rateLimited(req, max = 20, windowMs = 60000) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) for (const [k, values] of hits) if (!values.some((t) => now - t < windowMs)) hits.delete(k);
  return list.length > max;
}
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}
export function guard(req, res, { max = 20 } = {}) {
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); send(res, 405, { error: 'Use POST.' }); return false; }
  if (!sameOrigin(req)) { send(res, 403, { error: 'Cross-site requests are not allowed.' }); return false; }
  if (rateLimited(req, max)) { send(res, 429, { error: 'Too many requests. Please try again shortly.' }, { 'retry-after': '60' }); return false; }
  return true;
}
export async function readJson(req, maxBytes = 4 * 1024 * 1024) {
  if (req.body !== undefined && req.body !== null) {
    const raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : null;
    if (raw !== null) {
      if (Buffer.byteLength(raw) > maxBytes) throw new Error('Request body is too large.');
      try { return JSON.parse(raw || '{}'); } catch { throw new Error('Invalid JSON request body.'); }
    }
    if (typeof req.body === 'object') {
      const body = JSON.stringify(req.body);
      if (Buffer.byteLength(body) > maxBytes) throw new Error('Request body is too large.');
      return req.body;
    }
  }
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (Buffer.byteLength(raw) > maxBytes) throw new Error('Request body is too large.');
  }
  try { return JSON.parse(raw || '{}'); } catch { throw new Error('Invalid JSON request body.'); }
}

export function objectPath(key) {
  const match = /^(att|voice):([0-9a-f-]{36})$/i.exec(String(key || ''));
  return match ? { kind: match[1] === 'att' ? 'pdf' : 'voice', id: match[2].toLowerCase() } : null;
}
export function allowedType(kind, rawType) {
  const type = String(rawType || '').split(';')[0].trim().toLowerCase();
  return kind === 'pdf' ? type === 'application/pdf' : /^audio\/(webm|ogg|mp4|mpeg|wav|aac|x-m4a)$/.test(type);
}

export async function verifyUser(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token || !SUPABASE() || !publicKey()) return null;
  try {
    const response = await fetch(`${SUPABASE()}/auth/v1/user`, {
      headers: { authorization: `Bearer ${token}`, apikey: publicKey() },
    });
    if (!response.ok) return null;
    const user = await response.json();
    return user?.id ? { ...user, accessToken: token } : null;
  } catch { return null; }
}

async function sbRequest(path, { method = 'GET', body, token, admin = false, prefer } = {}) {
  const key = admin ? env('SUPABASE_SERVICE_ROLE_KEY') : publicKey();
  if (!SUPABASE() || !key) throw new Error('Supabase server configuration is incomplete.');
  const headers = { apikey: key, authorization: `Bearer ${admin ? key : (token || key)}` };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (prefer) headers.prefer = prefer;
  const response = await fetch(`${SUPABASE()}/rest/v1/${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(data?.message || data?.hint || `Supabase request failed (${response.status}).`);
  return data;
}
export async function getProfile(userId) {
  const rows = await sbRequest(`profiles?select=id,username,role,status,founding,perms,position,community_id&id=eq.${encodeURIComponent(userId)}&limit=1`, { admin: true });
  return rows?.[0] || null;
}
export async function assertUploadAllowed(user, details) {
  const profile = await getProfile(user.id);
  if (!profile || profile.status !== 'active' || !profile.community_id) throw new Error('Your account is not an active member of a class community.');
  const { visibility, threadUser, groupId } = details;
  if (!['community', 'leaders', 'dm', 'group'].includes(visibility)) throw new Error('Invalid file visibility.');
  if (visibility === 'leaders' && profile.role !== 'leader') throw new Error('Only active leaders can upload to the leaders channel.');
  if (visibility === 'dm') {
    if (!threadUser) throw new Error('A private message recipient is required.');
    if (profile.role === 'student' && threadUser !== user.id) throw new Error('Students can only attach files to their own private conversation.');
    if (profile.role === 'leader') {
      const perms = profile.perms || {};
      if (!profile.founding && !perms.inbox && !['Class Representative', 'Assistant Class Representative'].includes(profile.position)) throw new Error('You do not have permission to use the class inbox.');
      const recipients = await sbRequest(`profiles?select=id,role,status,community_id&id=eq.${encodeURIComponent(threadUser)}&limit=1`, { admin: true });
      const target = recipients?.[0];
      if (!target || target.role !== 'student' || target.status !== 'active' || target.community_id !== profile.community_id) throw new Error('The private message recipient is not an active student in your community.');
    }
  }
  if (visibility === 'group') {
    if (!groupId) throw new Error('A chat group is required.');
    const groups = await sbRequest(`chat_groups?select=id,community_id,everyone,members&id=eq.${encodeURIComponent(groupId)}&limit=1`, { admin: true });
    const group = groups?.[0];
    const members = Array.isArray(group?.members) ? group.members : [];
    if (!group || group.community_id !== profile.community_id || !(group.everyone || members.includes(user.id) || profile.role === 'leader')) throw new Error('You cannot upload files to this chat group.');
  }
  return profile;
}

function githubHeaders(accept = 'application/vnd.github+json') {
  return {
    accept,
    authorization: `Bearer ${env('GITHUB_TOKEN')}`,
    'x-github-api-version': '2022-11-28',
    'user-agent': 'class-connect-file-service',
  };
}
function githubRepoPath(path) {
  return `https://api.github.com/repos/${encodeURIComponent(env('GITHUB_OWNER'))}/${encodeURIComponent(env('GITHUB_REPO'))}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
}
export async function githubUpload({ path, contentBase64, message, contentType }) {
  if (!githubReady()) throw new Error('Private GitHub storage is not configured on Vercel.');
  const url = githubRepoPath(path);
  const existing = await fetch(`${url}?ref=${encodeURIComponent(env('GITHUB_BRANCH', 'main'))}`, { headers: githubHeaders() });
  let sha;
  if (existing.ok) { const record = await existing.json(); sha = record.sha; }
  else if (existing.status !== 404) throw new Error(`GitHub could not check the destination (${existing.status}).`);
  const response = await fetch(url, {
    method: 'PUT', headers: { ...githubHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify({ message, content: contentBase64, branch: env('GITHUB_BRANCH', 'main'), ...(sha ? { sha } : {}) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || `GitHub upload failed (${response.status}).`);
  return { sha: result.content?.sha || '', path };
}
export async function githubDownload(path) {
  if (!githubReady()) throw new Error('Private GitHub storage is not configured.');
  const response = await fetch(`${githubRepoPath(path)}?ref=${encodeURIComponent(env('GITHUB_BRANCH', 'main'))}`, { headers: githubHeaders('application/vnd.github.raw+json') });
  if (!response.ok) throw new Error(`GitHub download failed (${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}
export async function saveFileMetadata(row) {
  await sbRequest('file_objects', { method: 'POST', admin: true, body: row, prefer: 'return=minimal' });
}
export async function canReadFile(user, key) {
  const rows = await sbRequest(`file_objects?select=key&key=eq.${encodeURIComponent(key)}&limit=1`, { token: user.accessToken });
  return !!rows?.length;
}
export async function getFileMetadata(key) {
  const rows = await sbRequest(`file_objects?select=key,community_id,owner_id,visibility,thread_user,group_id,file_kind,file_name,content_type,byte_size,repo_path&key=eq.${encodeURIComponent(key)}&limit=1`, { admin: true });
  return rows?.[0] || null;
}
export function createFileSignature({ key, uid, exp }) {
  const secret = env('FILE_URL_SECRET');
  if (secret.length < 32) throw new Error('FILE_URL_SECRET must contain at least 32 characters.');
  return createHmac('sha256', secret).update(`${key}\n${uid}\n${exp}`).digest('hex');
}
export function verifyFileSignature({ key, uid, exp, sig }) {
  const expected = createFileSignature({ key, uid, exp });
  const actual = Buffer.from(String(sig || ''), 'hex');
  const wanted = Buffer.from(expected, 'hex');
  return actual.length === wanted.length && timingSafeEqual(actual, wanted);
}
export function safeFileName(value, fallback = 'attachment') {
  const base = String(value || fallback).replace(/[\\/\0-\x1f\x7f]/g, '_').replace(/\.\./g, '_').trim().slice(0, 180);
  return base || fallback;
}
