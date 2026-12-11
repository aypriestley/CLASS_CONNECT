import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeThreeWay } from '../js/core/merge.js';
globalThis.location = { protocol: 'https:' };
const { normalizeData } = await import('../js/core/store.js');

const normalizedLegacy = normalizeData({ chat: [{ id: 'legacy' }], courses: null, timetable: undefined });
assert.deepEqual(normalizedLegacy.chat, [{ id: 'legacy' }], 'existing legacy content is preserved');
assert.deepEqual(normalizedLegacy.timetable, [], 'missing timetable array defaults safely');
assert.deepEqual(normalizedLegacy.info, [], 'missing class-info array defaults safely');
assert.deepEqual(normalizedLegacy.dms, {}, 'invalid object fields default safely');

const base = {
  communityId: 'community-1',
  community: { id: 'community-1', status: 'published' },
  data: {
    chat: [{ id: 'old-general', ts: 10, text: 'Earlier' }],
    leaderChat: [{ id: 'old-lounge', ts: 11, text: 'Earlier lounge' }],
    dms: { student1: [{ id: 'old-private', ts: 12, text: 'Earlier private' }] },
    groups: [{ id: 'group1', name: 'Study', ts: 13, messages: [{ id: 'old-group', ts: 14, text: 'Earlier group' }] }],
  },
  notifications: [],
};
const local = structuredClone(base);
const remote = structuredClone(base);
local.data.chat.push({ id: 'local-general', ts: 20, text: 'Sent on device A' });
remote.data.chat.push({ id: 'remote-general', ts: 21, text: 'Sent on device B' });
local.data.dms.student1.push({ id: 'local-private', ts: 22, text: 'Private from A' });
remote.data.dms.student1.push({ id: 'remote-private', ts: 23, text: 'Private from B' });
local.data.groups[0].messages.push({ id: 'local-group', ts: 24, text: 'Group from A' });
remote.data.groups[0].messages.push({ id: 'remote-group', ts: 25, text: 'Group from B' });
local.data.leaderChat.push({ id: 'local-lounge', ts: 26, text: 'Lounge from A' });
remote.data.leaderChat.push({ id: 'remote-lounge', ts: 27, text: 'Lounge from B' });
local.notifications.push({ id: 'notif-A', ts: 28 });
remote.notifications.push({ id: 'notif-B', ts: 29 });
const merged = mergeThreeWay(base, local, remote);
const ids = (items) => items.map((item) => item.id);
assert.deepEqual(ids(merged.data.chat), ['old-general', 'local-general', 'remote-general']);
assert.deepEqual(ids(merged.data.dms.student1), ['old-private', 'local-private', 'remote-private']);
assert.deepEqual(ids(merged.data.groups[0].messages), ['old-group', 'local-group', 'remote-group']);
assert.deepEqual(ids(merged.data.leaderChat), ['old-lounge', 'local-lounge', 'remote-lounge']);
assert.deepEqual(ids(merged.notifications), ['notif-B', 'notif-A']);
assert.equal(new Set(ids(merged.data.chat)).size, merged.data.chat.length, 'message ids remain unique');

const editedRemote = structuredClone(base);
editedRemote.data.chat[0].deleted = true;
const editedLocal = structuredClone(base);
editedLocal.data.chat.push({ id: 'local-only', ts: 30, text: 'Keep local unsaved message' });
const mergedEdit = mergeThreeWay(base, editedLocal, editedRemote);
assert.equal(mergedEdit.data.chat[0].deleted, true, 'remote edit to an existing message is retained');
assert.ok(mergedEdit.data.chat.some((item) => item.id === 'local-only'), 'local unsaved message is retained');

const storage = readFileSync(new URL('../js/core/storage.js', import.meta.url), 'utf8');
const chatUi = readFileSync(new URL('../js/core/chatui.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const chatViews = readFileSync(new URL('../js/views/chat.js', import.meta.url), 'utf8');
const setup = readFileSync(new URL('../js/views/setup.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const presence = readFileSync(new URL('../api/dm-presence.js', import.meta.url), 'utf8');
const backend = readFileSync(new URL('../api/class-data.js', import.meta.url), 'utf8');
const lib = readFileSync(new URL('../api/_lib.js', import.meta.url), 'utf8');
assert.match(storage, /let pollDelay = 2000, saveRetryDelay = 0, saveRetryAt = 0/);
assert.match(storage, /pollDelay = Math\.min\(pollDelay \* 2, 60000\)/);
assert.match(storage, /saveRetryDelay = Math\.min\(saveRetryDelay \? saveRetryDelay \* 2 : 3000, 60000\)/);
assert.match(storage, /function schedulePoll\(delay = pollDelay\)/);
assert.match(storage, /schedulePoll\(Math\.max\(0, pollDelay - \(Date\.now\(\) - startedAt\)\)\)/);
assert.match(storage, /syncing \|\| classRequestBusy\) return false/);
assert.match(storage, /if \(saving \|\| classRequestBusy\) \{ saveQueued = true; return false; \}/);
assert.match(storage, /export async function flushSaveState\(timeoutMs = 12000\)/);
assert.match(storage, /if \(saveQueued\) \{ saveQueued = false; scheduleSaveState\(0\); \}/);
assert.match(storage, /Shared GitHub data refresh failed; retrying in/);
assert.match(storage, /setInterval\(\(\) => \{ void sendPresenceHeartbeat\(\); \}, 60000\)/);
assert.match(storage, /setInterval\(\(\) => \{ void saveState\(\); \}, 1500\)/);
assert.match(chatUi, /presencePoll = setInterval\(\(\) => \{[\s\S]*?\}, 6000\)/);
assert.match(chatUi, /scheduleSaveState\(\)/);
assert.match(setup, /import \{ flushSaveState, scheduleSaveState \} from '\.\.\/core\/storage\.js'/);
assert.match(setup, /await publishCommunity\(\)/);
assert.match(setup, /'setup-next': \(\) => \{[^\n]*scheduleSaveState\(0\)/);
assert.match(sw, /cc-v15-voice-files-and-publish/);
assert.match(sw, /'\/js\/core\/merge\.js'/);
assert.match(app, /addEventListener\('cc:remote-update'/);
assert.equal((chatViews.match(/root\._chatRefresh = /g) || []).length, 5, 'general, private, leader inbox, lounge, and group chats all refresh after remote updates');
assert.match(presence, /typingUntil|lastSeen/);
assert.match(backend, /savedSha = await writeGithubJson/);
assert.doesNotMatch(backend, /const saved = await readGithubJson\(path\)/);
assert.match(lib, /return x\.content\?\.sha\|\|null/);
assert.match(storage, /mergeThreeWay\(base, local, serverState\)/);
assert.doesNotMatch(storage + backend + lib, /SUPABASE_URL|SUPABASE_ANON_KEY|supabase-js/i);
console.log('Messaging sync regression checks passed: all four message channels merge, saves are eager, polling is 2 seconds, and other timers/storage provider remain unchanged.');
