import { send, guard, readJson, verifyUser, readGithubJson, writeGithubJson } from './_lib.js';

const validCommunity = (id) => /^[a-f0-9-]{8,64}$/i.test(String(id || ''));
const pathFor = (id) => `class-connect-data/communities/${id}.json`;

export default async function handler(req, res) {
  if (req.method === 'GET') {
    try {
      const user = await verifyUser(req);
      if (!user) return send(res, 401, { error: 'Please log in first.' });
      const communityId = String(req.query?.communityId || '');
      if (!validCommunity(communityId) || user.communityId !== communityId) return send(res, 403, { error: 'You cannot access this class.' });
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
    if (!validCommunity(communityId) || user.communityId !== communityId) return send(res, 403, { error: 'You cannot update this class.' });
    if (!input.data || typeof input.data !== 'object' || Array.isArray(input.data)) return send(res, 400, { error: 'Invalid class data.' });
    if (!Array.isArray(input.notifications)) return send(res, 400, { error: 'Invalid notifications.' });
    const path = pathFor(communityId);
    const current = await readGithubJson(path);
    const expectedSha = String(input.sha || '');
    if ((current.sha || '') !== expectedSha) return send(res, 409, { error: 'Class data changed on another device. Refreshing the latest class data is required.', conflict: true });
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
