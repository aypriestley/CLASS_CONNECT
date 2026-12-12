import { send, guard, readJson, verifyUser, readGithubJson, writeGithubJson } from './_lib.js';

const validCommunity = (id) => /^[a-f0-9-]{8,64}$/i.test(String(id || ''));
const pathFor = (id) => `class-connect-data/communities/${id}.json`;

function messagesFrom(data) {
  const out = [];
  const add = (items) => { if (Array.isArray(items)) out.push(...items); };
  add(data.chat); add(data.leaderChat);
  Object.values(data.dms || {}).forEach(add);
  (data.groups || []).forEach((g) => add(g.messages));
  return out;
}
function enforceMessagePrivileges(actor, previous, next) {
  const vip = !!(actor.isAdmin || actor.vipLifetime || Number(actor.vipUntil || 0) > Date.now());
  const moderator = actor.isAdmin || (actor.role === 'leader' && actor.status === 'active' && (actor.founding || actor.perms?.moderation || actor.perms?.groups));
  const before = new Map(messagesFrom(previous || {}).filter(m => m?.id).map(m => [m.id, m]));
  for (const message of messagesFrom(next || {})) {
    if (!message?.id) continue;
    const old = before.get(message.id);
    if (!old) {
      if (message.pinned && !(vip && message.senderId === actor.id) && !moderator) throw new Error('Only VIP members can pin their own messages.');
      continue;
    }
    const textChanged = String(old.text || '') !== String(message.text || '') || Number(old.editedAt || 0) !== Number(message.editedAt || 0);
    if (textChanged && !(vip && message.senderId === actor.id && message.type === 'text')) throw new Error('Only VIP members can edit their own text messages.');
    if (!!old.pinned !== !!message.pinned && !(vip && message.senderId === actor.id) && !moderator) throw new Error('Only VIP members can pin their own messages.');
  }
}

// Leader-only areas. A Student account can never change these, no matter what the browser sends.
// The founding administrator and approved leaders are not restricted.
const LEADER_ONLY_KEYS = ['leaderChat', 'announcements'];
export function enforceLeaderOnlyAreas(actor, previous, next) {
  const isLeaderActor = actor.isAdmin || (actor.role === 'leader' && actor.status === 'active');
  if (isLeaderActor) return;
  for (const key of LEADER_ONLY_KEYS) {
    if (JSON.stringify(previous?.[key] ?? []) !== JSON.stringify(next?.[key] ?? [])) {
      throw new Error('Only approved leaders can change leader-only areas. A Student account cannot act as a Leader.');
    }
  }
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const user = await verifyUser(req);
      if (!user) return send(res, 401, { error: 'Please log in first.' });
      const communityId = String(req.query?.communityId || '');
      if (!validCommunity(communityId) || user.communityId !== communityId && !user.isAdmin) return send(res, 403, { error: 'You cannot access this class.' });
      const record = await readGithubJson(pathFor(communityId));
      const data = record.data && !Array.isArray(record.data) ? record.data : {};
      return send(res, 200, { data: data.data || {}, community: data.community || null, notifications: data.notifications?.[user.id] || [], sha: record.sha || null, updatedAt: data.updatedAt || null });
    } catch (e) { return send(res, 503, { error: e.message || 'Could not load class data from GitHub.' }); }
  }
  if (!guard(req, res, { max: 60 })) return;
  try {
    const user = await verifyUser(req);
    if (!user) return send(res, 401, { error: 'Please log in first.' });
    const input = await readJson(req, 900000);
    const communityId = String(input.communityId || '');
    if (!validCommunity(communityId) || user.communityId !== communityId && !user.isAdmin) return send(res, 403, { error: 'You cannot update this class.' });
    if (!input.data || typeof input.data !== 'object' || Array.isArray(input.data)) return send(res, 400, { error: 'Invalid class data.' });
    if (!Array.isArray(input.notifications)) return send(res, 400, { error: 'Invalid notifications.' });
    const path = pathFor(communityId);
    const current = await readGithubJson(path);
    const expectedSha = String(input.sha || '');
    if ((current.sha || '') !== expectedSha) return send(res, 409, { error: 'Class data changed on another device. Refreshing the latest class data is required.', conflict: true });
    try { enforceLeaderOnlyAreas(user, current.data?.data || {}, input.data); enforceMessagePrivileges(user, current.data?.data || {}, input.data); } catch (error) { return send(res, 403, { error: error.message }); }
    const notifications = current.data?.notifications && typeof current.data.notifications === 'object' ? current.data.notifications : {};
    notifications[user.id] = input.notifications.slice(0, 500);
    const community = input.community && typeof input.community === 'object' && input.community.id === communityId ? input.community : (current.data?.community || null);
    const next = { version: 1, communityId, community, data: input.data, notifications, updatedAt: Date.now(), updatedBy: user.id };
    const size = Buffer.byteLength(JSON.stringify(next));
    if (size > 850000) return send(res, 413, { error: 'This class has reached the safe GitHub file-size limit. Split storage is needed before adding more content.' });
    try {
      await writeGithubJson(path, next, current.sha, 'CLASS CONNECT shared class data update');
    } catch (e) {
      if (/409|sha|does not match/i.test(e.message)) return send(res, 409, { error: 'Class data changed on another device. Refresh the latest class data.', conflict: true });
      throw e;
    }
    const saved = await readGithubJson(path);
    return send(res, 200, { ok: true, sha: saved.sha, updatedAt: next.updatedAt });
  } catch (e) { return send(res, 503, { error: e.message || 'Could not save class data to GitHub.' }); }
}
