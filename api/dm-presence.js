import { send, guard, readJson, verifyUser, readGithubJson, writeGithubJson, getProfile } from './_lib.js';

const validId = (v) => /^[a-f0-9]{32}$/i.test(String(v || ''));
const pathFor = (communityId, userId) => `class-connect-data/presence/${communityId}/${userId}.json`;
function mayDirectMessage(a, b) {
  if (!a || !b || a.status !== 'active' || b.status !== 'active' || a.communityId !== b.communityId) return false;
  const studentLeader = (a.role === 'student' && b.role === 'leader') || (a.role === 'leader' && b.role === 'student');
  if (!studentLeader) return false;
  const leader = a.role === 'leader' ? a : b;
  return leader.status === 'active' && (leader.isAdmin || leader.founding || leader.perms?.inbox === true);
}
async function readPresence(communityId, userId) {
  const row = await readGithubJson(pathFor(communityId, userId));
  return { value: row.data && !Array.isArray(row.data) ? row.data : {}, sha: row.sha || null };
}
async function savePresence(communityId, userId, value, sha) {
  await writeGithubJson(pathFor(communityId, userId), value, sha, 'CLASS CONNECT private presence update');
}

export default async function handler(req, res) {
  try {
    const user = await verifyUser(req);
    if (!user || user.status !== 'active' || !user.communityId) return send(res, 401, { error: 'Please log in first.' });

    if (req.method === 'GET') {
      const targetId = String(req.query?.userId || '');
      if (!validId(targetId)) return send(res, 400, { error: 'Invalid user.' });
      const target = await getProfile(targetId);
      if (!mayDirectMessage(user, target)) return send(res, 403, { error: 'You cannot view this person’s private status.' });
      const { value } = await readPresence(user.communityId, targetId);
      const now = Date.now();
      return send(res, 200, {
        online: Number(value.lastSeen || 0) > now - 150000,
        lastSeen: Number(value.lastSeen || 0) || null,
        typing: value.typingTo === user.id && Number(value.typingUntil || 0) > now,
      });
    }

    if (!guard(req, res, { max: 45 })) return;
    const input = await readJson(req, 4000);
    const action = String(input.action || '');
    if (action === 'heartbeat') {
      const { value, sha } = await readPresence(user.communityId, user.id);
      value.lastSeen = Date.now();
      await savePresence(user.communityId, user.id, value, sha);
      return send(res, 200, { ok: true });
    }
    if (action === 'typing') {
      const targetId = String(input.targetId || '');
      if (!validId(targetId)) return send(res, 400, { error: 'Invalid conversation.' });
      const target = await getProfile(targetId);
      if (!mayDirectMessage(user, target)) return send(res, 403, { error: 'You cannot type in this private conversation.' });
      const { value, sha } = await readPresence(user.communityId, user.id);
      if (input.typing === true) {
        value.typingTo = targetId;
        value.typingUntil = Date.now() + 7000;
      } else if (value.typingTo === targetId) {
        value.typingTo = null;
        value.typingUntil = 0;
      }
      await savePresence(user.communityId, user.id, value, sha);
      return send(res, 200, { ok: true });
    }
    return send(res, 400, { error: 'Unknown presence action.' });
  } catch (e) {
    return send(res, 503, { error: e.message || 'Presence service is temporarily unavailable.' });
  }
}
