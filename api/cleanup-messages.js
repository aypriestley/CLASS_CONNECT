import { env, readGithubJson, writeGithubJson, send } from './_lib.js';

const RETENTION_MS = 60 * 24 * 60 * 60 * 1000;
const COMMUNITY_DIR = 'class-connect-data/communities';
const headers = () => ({
  accept: 'application/vnd.github+json',
  authorization: `Bearer ${env('GITHUB_TOKEN')}`,
  'x-github-api-version': '2022-11-28',
  'user-agent': 'class-connect-message-retention',
});
const apiUrl = (path) => `https://api.github.com/repos/${encodeURIComponent(env('GITHUB_OWNER'))}/${encodeURIComponent(env('GITHUB_REPO'))}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;

async function listCommunityFiles() {
  const response = await fetch(`${apiUrl(COMMUNITY_DIR)}?ref=${encodeURIComponent(env('GITHUB_BRANCH', 'main'))}`, { headers: headers() });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error(`Could not list community storage (${response.status}).`);
  const entries = await response.json();
  if (!Array.isArray(entries)) throw new Error('Community storage listing was not a directory.');
  return entries.filter((entry) => entry.type === 'file' && /^[a-f0-9-]{8,64}\.json$/i.test(entry.name));
}

async function deleteStoredFile(path) {
  const url = apiUrl(path);
  const current = await fetch(`${url}?ref=${encodeURIComponent(env('GITHUB_BRANCH', 'main'))}`, { headers: headers() });
  if (current.status === 404) return false;
  if (!current.ok) throw new Error(`Could not inspect an expired attachment (${current.status}).`);
  const file = await current.json();
  const removed = await fetch(url, {
    method: 'DELETE',
    headers: { ...headers(), 'content-type': 'application/json' },
    body: JSON.stringify({ message: 'CLASS CONNECT 60-day message retention cleanup', sha: file.sha, branch: env('GITHUB_BRANCH', 'main') }),
  });
  if (!removed.ok) {
    const detail = await removed.json().catch(() => ({}));
    throw new Error(detail.message || `Could not delete an expired attachment (${removed.status}).`);
  }
  return true;
}

function attachmentKeys(message) {
  const keys = [];
  if (message?.type === 'pdf' && message.file?.id) keys.push(`att:${message.file.id}`);
  if (message?.type === 'voice' && message.hasAudio && message.id) keys.push(`voice:${message.id}`);
  return keys;
}

function pruneList(list, cutoff, expiredKeys, activeKeys) {
  if (!Array.isArray(list)) return { list, removed: 0 };
  const kept = [];
  let removed = 0;
  for (const message of list) {
    const ts = Number(message?.ts || 0);
    if (ts > 0 && ts < cutoff) {
      removed++;
      attachmentKeys(message).forEach((key) => expiredKeys.add(key));
    } else {
      attachmentKeys(message).forEach((key) => activeKeys.add(key));
      kept.push(message);
    }
  }
  return { list: kept, removed };
}

function pruneCommunity(data, cutoff, expiredKeys, activeKeys) {
  const d = data?.data;
  if (!d || typeof d !== 'object') return { changed: false, removed: 0 };
  let removed = 0;
  for (const key of ['chat', 'leaderChat']) {
    const result = pruneList(d[key], cutoff, expiredKeys, activeKeys);
    if (result.removed) { d[key] = result.list; removed += result.removed; }
  }
  if (d.dms && typeof d.dms === 'object') {
    for (const [userId, messages] of Object.entries(d.dms)) {
      const result = pruneList(messages, cutoff, expiredKeys, activeKeys);
      if (result.removed) { d.dms[userId] = result.list; removed += result.removed; }
    }
  }
  if (Array.isArray(d.groups)) {
    for (const group of d.groups) {
      const result = pruneList(group?.messages, cutoff, expiredKeys, activeKeys);
      if (result.removed) { group.messages = result.list; removed += result.removed; }
    }
  }
  return { changed: removed > 0, removed };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('allow', 'GET'); return send(res, 405, { error: 'Use GET.' }); }
  const secret = env('CRON_SECRET');
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: 'Unauthorized.' });
  if (!env('GITHUB_TOKEN') || !env('GITHUB_OWNER') || !env('GITHUB_REPO')) return send(res, 503, { error: 'GitHub storage is not configured.' });

  try {
    const cutoff = Date.now() - RETENTION_MS;
    const expiredKeys = new Set();
    const activeKeys = new Set();
    let communitiesScanned = 0;
    let messagesDeleted = 0;
    const files = await listCommunityFiles();

    for (const entry of files) {
      const path = `${COMMUNITY_DIR}/${entry.name}`;
      const current = await readGithubJson(path);
      const result = pruneCommunity(current.data, cutoff, expiredKeys, activeKeys);
      communitiesScanned++;
      if (result.changed) {
        await writeGithubJson(path, current.data, current.sha, 'CLASS CONNECT automatic 60-day message retention cleanup');
        messagesDeleted += result.removed;
      }
    }

    const eligibleKeys = [...expiredKeys].filter((key) => !activeKeys.has(key));
    const metadata = await readGithubJson('class-connect-data/files.json');
    const rows = Array.isArray(metadata.data) ? metadata.data : [];
    const expiredRows = rows.filter((row) => eligibleKeys.includes(row.key));
    let attachmentsDeleted = 0;
    for (const row of expiredRows) {
      if (row.repo_path) {
        if (await deleteStoredFile(row.repo_path)) attachmentsDeleted++;
      }
    }
    if (expiredRows.length) {
      const remove = new Set(expiredRows.map((row) => row.key));
      await writeGithubJson('class-connect-data/files.json', rows.filter((row) => !remove.has(row.key)), metadata.sha, 'CLASS CONNECT expired attachment metadata cleanup');
    }

    return send(res, 200, { ok: true, retentionDays: 60, communitiesScanned, messagesDeleted, attachmentsDeleted, ranAt: new Date().toISOString() });
  } catch (error) {
    return send(res, 500, { error: error.message || 'Message cleanup failed.' });
  }
}
