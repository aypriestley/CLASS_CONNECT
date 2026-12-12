import { env, send, guard, readJson, verifyUser, readGithubJson, writeGithubJson } from './_lib.js';

const accountPath = 'class-connect-data/accounts.json';
const communityPath = (id) => `class-connect-data/communities/${id}.json`;
const safeAccount = (a) => { const { passwordHash, salt, vipPaymentRefs, ...v } = a; return v; };
const activityItems = (data, accounts, community) => {
  const users = new Map(accounts.map((a) => [a.id, a.username]));
  const out = [];
  const add = (items, type) => (Array.isArray(items) ? items : []).forEach((x) => out.push({ type, id: x.id || '', ts: Number(x.ts || x.createdAt || x.updatedAt || 0), by: users.get(x.senderId || x.authorId || x.createdBy || x.by) || 'Unknown', text: String(x.text || x.title || x.name || x.question || (x.type === 'voice' ? 'Voice note' : type)).slice(0, 4000), community: `${community.school} · ${community.dept} ${community.level}L` }));
  add(data.chat, 'General chat'); add(data.leaderChat, 'Leader chat'); add(data.announcements, 'Announcement'); add(data.assignments, 'Assignment'); add(data.questions, 'Question'); add(data.answers, 'Answer'); add(data.resources, 'Resource'); add(data.reports, 'Message report'); add(data.ghostLog, 'Ghost-mode identification');
  Object.values(data.dms || {}).forEach((thread) => add(Array.isArray(thread) ? thread : thread?.messages, 'Private message'));
  (data.groups || []).forEach((g) => add(g.messages, `Group: ${g.name || 'Group'}`));
  return out;
};

export default async function handler(req, res) {
  try {
    const actor = await verifyUser(req);
    if (!actor?.isAdmin) return send(res, 403, { error: 'Only the platform administrator can access the global platform console.' });
    if (req.method === 'GET') {
      const { data: db } = await readGithubJson(accountPath);
      const accounts = Array.isArray(db?.accounts) ? db.accounts : [];
      const requestedCommunity = String(req.query?.communityId || '');
      if (requestedCommunity) {
        if (!/^[a-f0-9-]{8,64}$/i.test(requestedCommunity) || !accounts.some(a => a.communityId === requestedCommunity)) return send(res, 404, { error: 'Community not found.' });
        const record = await readGithubJson(communityPath(requestedCommunity));
        const leader = accounts.find(a => a.communityId === requestedCommunity && (a.role === 'leader' || a.isAdmin));
        const community = record.data?.community || { id: requestedCommunity, school: leader?.school || '', dept: leader?.dept || '', level: leader?.level || 0 };
        const members = accounts.filter(a => a.communityId === requestedCommunity);
        return send(res, 200, { community, accounts: members.map(safeAccount), activity: activityItems(record.data?.data || {}, members, community) });
      }
      const leaders = accounts.filter((a) => (a.role === 'leader' || a.isAdmin) && a.communityId);
      const unique = [...new Map(leaders.map((a) => [a.communityId, a])).values()];
      const communities = [];
      const activity = [];
      for (const leader of unique) {
        const record = await readGithubJson(communityPath(leader.communityId));
        const data = record.data?.data || {};
        const community = record.data?.community || { id: leader.communityId, school: leader.school, dept: leader.dept, level: leader.level, courses: ['General'] };
        const members = accounts.filter((a) => a.communityId === leader.communityId);
        const reports = Array.isArray(data.reports) ? data.reports : [];
        const communityActivity = activityItems(data, members, community);
        communities.push({ id: leader.communityId, school: community.school || leader.school, dept: community.dept || leader.dept, level: Number(community.level || leader.level), status: community.status || leader.communityStatus || 'setup', courses: community.courses || ['General'], memberCount: members.length, leaderCount: members.filter((a) => a.role === 'leader' && a.status === 'active').length, reportCount: reports.length, activityCount: communityActivity.length, updatedAt: record.data?.updatedAt || 0 });
        activity.push(...communityActivity);
      }
      activity.sort((a, b) => b.ts - a.ts);
      return send(res, 200, { accounts: accounts.map(safeAccount), communities, activity: activity.slice(0, 100) });
    }
    if (!guard(req, res, { max: 20 })) return;
    const input = await readJson(req, 20000);
    if (input.action === 'start-global-vip-trial') {
      const days = Number(input.days);
      if (!Number.isInteger(days) || days < 1 || days > 30) return send(res, 400, { error: 'Choose a platform-wide VIP trial between 1 and 30 days.' });
      const accountDb = await readGithubJson(accountPath);
      const accounts = Array.isArray(accountDb.data?.accounts) ? accountDb.data.accounts : [];
      const until = Date.now() + days * 86400000;
      for (const account of accounts) {
        if (account.isAdmin || String(account.username || '').toLowerCase() === 'aypriestley') continue;
        account.globalVipUntil = until;
        account.globalVipTrialStartedAt = Date.now();
      }
      await writeGithubJson(accountPath, { version: 1, accounts }, accountDb.sha, `Platform-wide VIP trial activated for ${days} days`);
      return send(res, 200, { ok: true, days, until, affectedAccounts: accounts.length });
    }
    if (input.action === 'grant-vip') {
      const accountDb = await readGithubJson(accountPath);
      const accounts = Array.isArray(accountDb.data?.accounts) ? accountDb.data.accounts : [];
      const username = String(input.username || '').trim();
      const duration = String(input.duration || '');
      if (!/^[A-Za-z0-9]{3,20}$/.test(username)) return send(res, 400, { error: 'Enter a valid username using 3–20 letters and numbers.' });
      const target = accounts.find((a) => String(a.username || '').toLowerCase() === username.toLowerCase());
      if (!target) return send(res, 404, { error: 'No account was found with that username.' });
      if (target.isAdmin || String(target.username || '').toLowerCase() === 'aypriestley') {
        target.vipLifetime = true;
        target.vipUntil = 0;
        target.vipGrantedBy = 'aypriestley';
        target.vipGrantType = 'founding-admin';
      } else if (duration === 'lifetime') {
        target.vipLifetime = true;
        target.vipUntil = 0;
        target.vipGrantedBy = 'aypriestley';
        target.vipGrantType = 'admin-grant';
      } else {
        const days = Number(duration);
        if (!Number.isInteger(days) || days < 1 || days > 3650) return send(res, 400, { error: 'Choose a VIP duration between 1 and 3,650 days, or choose lifetime.' });
        const start = Math.max(Date.now(), Number(target.vipUntil || 0));
        target.vipLifetime = false;
        target.vipUntil = start + days * 86400000;
        target.vipGrantedBy = 'aypriestley';
        target.vipGrantType = 'admin-grant';
      }
      target.vipStyle = ['aurora', 'royal', 'ember', 'starlight'].includes(target.vipStyle) ? target.vipStyle : 'aurora';
      await writeGithubJson(accountPath, { version: 1, accounts }, accountDb.sha, `Founding administrator granted VIP to ${target.username}`);
      return send(res, 200, { ok: true, username: target.username, vipLifetime: !!target.vipLifetime, vipUntil: Number(target.vipUntil || 0) });
    }
    if (input.action === 'remove-account') {
      const id = String(input.userId || '');
      if (!id || id.length > 128) return send(res, 400, { error: 'A valid account is required.' });
      const accountDb = await readGithubJson(accountPath);
      const accounts = Array.isArray(accountDb.data?.accounts) ? accountDb.data.accounts : [];
      const target = accounts.find(a => a.id === id);
      if (!target) return send(res, 404, { error: 'That account was not found.' });
      if (target.isAdmin || String(target.username || '').toLowerCase() === 'aypriestley') return send(res, 403, { error: 'The founding administrator account is protected.' });
      const remaining = accounts.filter(a => a.id !== id);
      await writeGithubJson(accountPath, { version: 1, accounts: remaining }, accountDb.sha, `Platform administrator removed account ${String(target.username || id).slice(0, 40)}`);
      return send(res, 200, { ok: true, username: target.username });
    }
    if (input.action === 'remove-community') {
      const cid = String(input.communityId || '');
      if (!/^[a-f0-9-]{8,64}$/i.test(cid)) return send(res, 400, { error: 'A valid community is required.' });
      const accountDb = await readGithubJson('class-connect-data/accounts.json');
      const accounts = Array.isArray(accountDb.data?.accounts) ? accountDb.data.accounts : [];
      if (accounts.some(a => a.communityId === cid && a.isAdmin)) return send(res, 403, { error: 'The platform administrator community cannot be deleted here.' });
      const remaining = accounts.filter(a => a.communityId !== cid);
      if (remaining.length === accounts.length) return send(res, 404, { error: 'That community was not found.' });
      await writeGithubJson('class-connect-data/accounts.json', { version: 1, accounts: remaining }, accountDb.sha, 'Platform administrator deleted invalid community and its accounts');
      const record = await readGithubJson(communityPath(cid));
      if (record.sha) {
        const owner = env('GITHUB_OWNER'), repo = env('GITHUB_REPO'), branch = env('GITHUB_BRANCH', 'main');
        const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${communityPath(cid).split('/').map(encodeURIComponent).join('/')}`;
        const removed = await fetch(url, { method: 'DELETE', headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${env('GITHUB_TOKEN')}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'class-connect-platform-admin', 'content-type': 'application/json' }, body: JSON.stringify({ message: 'Platform administrator deleted invalid community data', sha: record.sha, branch }) });
        if (!removed.ok) return send(res, 502, { error: 'The accounts were removed, but GitHub could not delete the community data file. Please check the repository.' });
      }
      return send(res, 200, { ok: true });
    }
    if (input.action === 'remove-course') {
      const cid = String(input.communityId || '');
      const course = String(input.course || '').trim();
      if (!/^[a-f0-9-]{8,64}$/i.test(cid) || !course) return send(res, 400, { error: 'A valid community and course are required.' });
      const record = await readGithubJson(communityPath(cid));
      if (!record.data || Array.isArray(record.data)) return send(res, 404, { error: 'This community has no saved class record yet.' });
      const community = record.data.community || {};
      const courses = Array.isArray(community.courses) ? community.courses : ['General'];
      if (courses.length <= 1) return send(res, 400, { error: 'A community must retain at least one course.' });
      if (!courses.includes(course)) return send(res, 404, { error: 'That course was not found.' });
      community.courses = courses.filter((x) => x !== course);
      record.data.community = community;
      await writeGithubJson(communityPath(cid), record.data, record.sha, 'Platform administrator removed invalid course');
      return send(res, 200, { ok: true });
    }
    return send(res, 400, { error: 'Unknown platform administration action.' });
  } catch (error) {
    return send(res, 503, { error: error.message || 'Platform administration is unavailable.' });
  }
}
