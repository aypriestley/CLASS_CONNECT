import { randomUUID } from 'node:crypto';
import { send, guard, readJson, verifyUser, readStoreJson, writeStoreJson, audit, getAccounts } from './_lib.js';
import { mergeMessageNotifications, notifyNewMessages } from './push.js';

const opened = new Map();
function removedByManager(actor, previous, next) {
  if (!actor.isAdmin) return [];
  const before = new Map(messagesFrom(previous || {}).filter((m) => m?.id).map((m) => [m.id, m]));
  return messagesFrom(next || {}).filter((m) => m?.id && m.deleted && before.has(m.id) && !before.get(m.id).deleted && m.senderId !== actor.id).map((m) => ({ messageId: m.id, senderId: m.senderId }));
}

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
function mergeMessages(current = [], incoming = []) {
  const byId = new Map((Array.isArray(current) ? current : []).filter((m) => m?.id).map((m) => [m.id, m]));
  for (const message of Array.isArray(incoming) ? incoming : []) {
    if (!message?.id) continue;
    const old = byId.get(message.id);
    if (!old) byId.set(message.id, message);
    else if (message.deleted && !old.deleted) byId.set(message.id, message);
    else if (!old.deleted && (!message.editedAt || Number(message.editedAt) >= Number(old.editedAt || 0))) byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
}
function mergeReadStamps(current = {}, incoming = {}) {
  const out = {};
  for (const id of new Set([...Object.keys(current || {}), ...Object.keys(incoming || {})])) {
    out[id] = {};
    for (const who of ['leader', 'student']) out[id][who] = Math.max(Number(current?.[id]?.[who] || 0), Number(incoming?.[id]?.[who] || 0));
  }
  return out;
}
function mergeChatReads(current = {}, incoming = {}) {
  const out = {};
  for (const key of new Set([...Object.keys(current || {}), ...Object.keys(incoming || {})])) {
    out[key] = Math.max(Number(current?.[key] || 0), Number(incoming?.[key] || 0));
  }
  return out;
}
function mergeRecords(current = [], incoming = []) {
  const byId = new Map((Array.isArray(current) ? current : []).filter((item) => item?.id).map((item) => [item.id, item]));
  for (const item of Array.isArray(incoming) ? incoming : []) if (item?.id) byId.set(item.id, item);
  return [...byId.values()];
}
function mergeDiscussionRecords(current = [], incoming = []) {
  const previous = new Map((Array.isArray(current) ? current : []).filter((item) => item?.id).map((item) => [item.id, item]));
  const merged = mergeRecords(current, incoming);
  return merged.map((item) => {
    const old = previous.get(item.id);
    const replies = mergeRecords(old?.replies, item.replies).map((reply) => {
      const prior = (old?.replies || []).find((existing) => existing?.id === reply.id);
      return prior?.deleted ? { ...prior, ...reply, deleted: true } : reply;
    });
    return old ? { ...old, ...item, replies } : { ...item, replies };
  });
}
export function mergeSharedData(current = {}, incoming = {}) {
  const merged = { ...(current || {}) };
  for (const [key, value] of Object.entries(incoming || {})) {
    if (key === 'chat' || key === 'leaderChat' || key === 'dms' || key === 'groups' || key === 'dmRead' || key === 'chatRead') continue;
    if (key === 'announcements' || key === 'assignments') merged[key] = mergeDiscussionRecords(current?.[key], value);
    else merged[key] = Array.isArray(value) && Array.isArray(current?.[key]) ? mergeRecords(current[key], value) : value;
  }
  merged.dmRead = mergeReadStamps(current.dmRead, incoming.dmRead);
  merged.chatRead = mergeChatReads(current.chatRead, incoming.chatRead);
  merged.chat = mergeMessages(current.chat, incoming.chat);
  merged.leaderChat = mergeMessages(current.leaderChat, incoming.leaderChat);
  merged.dms = { ...(current.dms || {}) };
  for (const [id, thread] of Object.entries(incoming.dms || {})) merged.dms[id] = mergeMessages(current.dms?.[id], thread);
  const groups = new Map((Array.isArray(current.groups) ? current.groups : []).filter((g) => g?.id).map((g) => [g.id, { ...g, messages: mergeMessages([], g.messages) }]));
  for (const group of Array.isArray(incoming.groups) ? incoming.groups : []) {
    if (!group?.id) continue;
    const old = groups.get(group.id);
    groups.set(group.id, old ? { ...old, ...group, messages: mergeMessages(old.messages, group.messages) } : { ...group, messages: mergeMessages([], group.messages) });
  }
  merged.groups = [...groups.values()];
  return merged;
}
const canReadAllDms = (actor) => !!actor && (actor.isAdmin || (actor.role === 'leader' && actor.status === 'active' && (actor.founding || actor.perms?.inbox === true)));
export function visibleClassData(actor, data = {}) {
  const visible = { ...data };
  visible.dms = canReadAllDms(actor) ? { ...(data.dms || {}) } : actor?.role === 'student' ? { ...(data.dms?.[actor.id] ? { [actor.id]: data.dms[actor.id] } : {}) } : {};
  if (!actor?.isAdmin && !(actor?.role === 'leader' && actor.status === 'active')) visible.leaderChat = [];
  return visible;
}
export function enforceDmWriteAccess(actor, communityId, previous = {}, incoming = {}, accounts = []) {
  const previousDms = previous.dms || {};
  const incomingDms = incoming.dms || {};
  const canWriteAll = canReadAllDms(actor);
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  for (const [threadId, messages] of Object.entries(incomingDms)) {
    if (!Array.isArray(messages)) throw new Error('Invalid private-message thread.');
    const standardUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(threadId);
    const legacyId = /^[a-f0-9]{32}$/i.test(threadId);
    if (!standardUuid && !legacyId) throw new Error('Invalid private-message conversation.');
    const before = Array.isArray(previousDms[threadId]) ? previousDms[threadId] : [];
    const beforeById = new Map(before.filter((m) => m?.id).map((m) => [m.id, m]));
    const changedExisting = messages.filter((m) => m?.id && beforeById.has(m.id) && JSON.stringify(m) !== JSON.stringify(beforeById.get(m.id)));
    const added = messages.filter((m) => m?.id && !beforeById.has(m.id));
    if (!canWriteAll && !(actor?.role === 'student' && threadId === actor.id) && (changedExisting.length || added.length || JSON.stringify(messages) !== JSON.stringify(before))) {
      throw new Error('You cannot read or change that private conversation.');
    }
    for (const message of changedExisting) {
      const old = beforeById.get(message.id);
      if (!actor?.isAdmin && old.senderId !== actor?.id) throw new Error('You cannot change another person’s private message.');
    }
    for (const message of added) {
      if (message.senderId !== actor?.id) throw new Error('A private message must be sent from your signed-in account.');
      if (actor.role === 'student') {
        if (threadId !== actor.id) throw new Error('Students can only send messages in their own conversation.');
      } else {
        const target = accountById.get(threadId);
        if (!canWriteAll || !target || target.role !== 'student' || target.status !== 'active' || target.communityId !== communityId) {
          throw new Error('You do not have permission to message this student.');
        }
      }
    }
  }
}
export function preservePrivateData(actor, previous = {}, next = {}) {
  const result = { ...next };
  if (!canReadAllDms(actor)) {
    const dms = { ...(previous.dms || {}) };
    if (actor?.role === 'student' && Array.isArray(next.dms?.[actor.id])) {
      dms[actor.id] = mergeMessages(previous.dms?.[actor.id], next.dms[actor.id]);
    }
    result.dms = dms;
  }
  if (!actor?.isAdmin && !(actor?.role === 'leader' && actor.status === 'active')) result.leaderChat = previous.leaderChat || [];
  return result;
}
export function enforceMessagePrivileges(actor, previous, next) {
  const vip = !!(actor.isAdmin || actor.vipLifetime || Number(actor.vipUntil || 0) > Date.now());
  const moderator = actor.isAdmin || (actor.role === 'leader' && actor.status === 'active' && (actor.founding || actor.perms?.moderation || actor.perms?.groups));
  const before = new Map(messagesFrom(previous || {}).filter(m => m?.id).map(m => [m.id, m]));
  for (const message of messagesFrom(next || {})) {
    if (!message?.id) continue;
    const old = before.get(message.id);
    if (!old) {
      if (message.ghost && !(vip && message.senderId === actor.id)) throw new Error('Ghost Mode is a VIP feature.');
      if (message.pinned && !(vip && message.senderId === actor.id) && !moderator) throw new Error('Only VIP members can pin their own messages.');
      continue;
    }
    if (!old.ghost && message.ghost && !(vip && message.senderId === actor.id)) throw new Error('Ghost Mode is a VIP feature.');
    const textChanged = String(old.text || '') !== String(message.text || '') || Number(old.editedAt || 0) !== Number(message.editedAt || 0);
    if (textChanged && !(vip && message.senderId === actor.id && message.type === 'text')) throw new Error('Only VIP members can edit their own text messages.');
    if (!!old.pinned !== !!message.pinned && !(vip && message.senderId === actor.id) && !moderator) throw new Error('Only VIP members can pin their own messages.');
  }
}

// Leader-only areas. A Student account can never change these, no matter what the browser sends.
// The founding administrator and approved leaders are not restricted.
const LEADER_ONLY_KEYS = ['leaderChat', 'announcements', 'assignments'];
export function enforceLeaderOnlyAreas(actor, previous, next) {
  const isLeaderActor = actor.isAdmin || (actor.role === 'leader' && actor.status === 'active');
  if (isLeaderActor) return;
  for (const key of LEADER_ONLY_KEYS) {
    const oldValue = previous?.[key] ?? [];
    const newValue = next?.[key] ?? [];
    const contentOnly = (value) => key === 'announcements' || key === 'assignments'
      ? (Array.isArray(value) ? value.map((entry) => { if (!entry || typeof entry !== 'object') return entry; const { replies, ...item } = entry; return { ...item, attachments: Array.isArray(item.attachments) ? item.attachments : [] }; }) : value)
      : value;
    if (JSON.stringify(contentOnly(oldValue)) !== JSON.stringify(contentOnly(newValue))) {
      throw new Error('Only approved leaders can change leader-only areas. A Student account cannot act as a Leader.');
    }
  }
}
export function enforceDiscussionWriteAccess(actor, previous = {}, next = {}) {
  for (const key of ['announcements', 'assignments']) {
    const oldItems = new Map((Array.isArray(previous[key]) ? previous[key] : []).filter((item) => item?.id).map((item) => [item.id, item]));
    const moderator = actor.isAdmin || (actor.role === 'leader' && actor.status === 'active' && (actor.founding || actor.perms?.[key === 'announcements' ? 'announcements' : 'assignments']));
    for (const item of Array.isArray(next[key]) ? next[key] : []) {
      const oldReplies = new Map((oldItems.get(item.id)?.replies || []).filter((reply) => reply?.id).map((reply) => [reply.id, reply]));
      const newReplies = new Map((Array.isArray(item.replies) ? item.replies : []).filter((reply) => reply?.id).map((reply) => [reply.id, reply]));
      for (const [replyId, reply] of newReplies) {
        const old = oldReplies.get(replyId);
        if (!old && reply.authorId !== actor.id) throw new Error('A discussion reply must be posted from your signed-in account.');
        if (old && JSON.stringify(old) !== JSON.stringify(reply) && old.authorId !== actor.id && !moderator) throw new Error('You cannot change another person’s discussion reply.');
      }
      for (const [replyId, old] of oldReplies) {
        if (!newReplies.has(replyId) && old.authorId !== actor.id && !moderator) throw new Error('You cannot remove another person’s discussion reply.');
      }
    }
  }
}
function addContentNotification(notifications, target, actor, event) {
  if (!target || target.id === actor.id || target.status !== 'active') return;
  const category = ({ announcement: 'announcements', assignment: 'assignments' })[event.type];
  if (target.prefs?.[category] === false) return;
  const list = Array.isArray(notifications[target.id]) ? notifications[target.id] : [];
  list.unshift({ id: randomUUID(), read: false, ts: Date.now(), ...event });
  notifications[target.id] = list.slice(0, 500);
}
function notifyContentChanges(actor, communityId, previous = {}, next = {}, accounts = [], notifications = {}) {
  const members = accounts.filter((account) => account.communityId === communityId && account.status === 'active');
  for (const key of ['announcements', 'assignments']) {
    const eventType = key === 'announcements' ? 'announcement' : 'assignment';
    const previousItems = new Map((Array.isArray(previous[key]) ? previous[key] : []).filter((item) => item?.id).map((item) => [item.id, item]));
    for (const item of Array.isArray(next[key]) ? next[key] : []) {
      if (!item?.id) continue;
      if (!previousItems.has(item.id) && item.by === actor.id) {
        for (const target of members) addContentNotification(notifications, target, actor, {
          type: eventType, title: key === 'announcements' ? 'New announcement' : 'New assignment',
          body: String(item.title || '').slice(0, 120), route: key === 'announcements' ? `/announcements/${item.id}` : '/assignments',
        });
      }
      const oldReplies = new Set((previousItems.get(item.id)?.replies || []).map((reply) => reply?.id));
      for (const reply of Array.isArray(item.replies) ? item.replies : []) {
        if (!reply?.id || oldReplies.has(reply.id) || reply.authorId !== actor.id) continue;
        const target = accounts.find((account) => account.id === item.by && account.communityId === communityId);
        addContentNotification(notifications, target, actor, {
          type: eventType, title: key === 'announcements' ? 'New reply on announcement' : 'New reply to assignment',
          body: String(item.title || '').slice(0, 120), route: key === 'announcements' ? `/announcements/${item.id}` : '/assignments',
        });
      }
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
      const record = await readStoreJson(pathFor(communityId));
      const data = record.data && !Array.isArray(record.data) ? record.data : {};
      if (user.isAdmin && user.communityId !== communityId) {
        const k = `${user.id}:${communityId}`;
        if (Date.now() - (opened.get(k) || 0) > 3600000) { opened.set(k, Date.now()); await audit(user, 'open-community', { communityId, name: data.community ? `${data.community.school} · ${data.community.dept} ${data.community.level}L` : '' }); }
      }
      return send(res, 200, { data: visibleClassData(user, data.data || {}), community: data.community || null, notifications: data.notifications?.[user.id] || [], sha: record.sha || null, updatedAt: data.updatedAt || null });
    } catch (e) { return send(res, 503, { error: e.message || 'Could not load class data from the secure service.' }); }
  }
  if (!guard(req, res, { max: 60 })) return;
  try {
    const user = await verifyUser(req);
    if (!user) return send(res, 401, { error: 'Please log in first.' });
    if (user.status !== 'active' && !user.isAdmin) return send(res, 403, { error: 'Your account is not active in this class.' });
    const input = await readJson(req, 4 * 1024 * 1024);
    const communityId = String(input.communityId || '');
    if (!validCommunity(communityId) || user.communityId !== communityId && !user.isAdmin) return send(res, 403, { error: 'You cannot update this class.' });
    if (!input.data || typeof input.data !== 'object' || Array.isArray(input.data)) return send(res, 400, { error: 'Invalid class data.' });
    if (!Array.isArray(input.notifications)) return send(res, 400, { error: 'Invalid notifications.' });
    const path = pathFor(communityId);
    const current = await readStoreJson(path);
    const previousData = current.data?.data || {};
    const accounts = await getAccounts();
    try { enforceDmWriteAccess(user, communityId, previousData, input.data, accounts); } catch (error) { return send(res, 403, { error: error.message }); }
    const expectedSha = String(input.sha || '');
    if ((current.sha || '') !== expectedSha) input.data = mergeSharedData(previousData, input.data);
    input.data = preservePrivateData(user, previousData, input.data);
    try { enforceLeaderOnlyAreas(user, current.data?.data || {}, input.data); enforceDiscussionWriteAccess(user, current.data?.data || {}, input.data); enforceMessagePrivileges(user, current.data?.data || {}, input.data); } catch (error) { return send(res, 403, { error: error.message }); }
    const removed = removedByManager(user, current.data?.data || {}, input.data);
    if (removed.length) await audit(user, 'delete-message', { communityId, count: removed.length, messages: removed.slice(0, 20) });
    const notifications = current.data?.notifications && typeof current.data.notifications === 'object' ? current.data.notifications : {};
    notifications[user.id] = input.notifications.slice(0, 500);
    const mergedNotifications = mergeMessageNotifications({ communityId, previousData: current.data?.data || {}, nextData: input.data, notifications, accounts });
    notifyContentChanges(user, communityId, previousData, input.data, accounts, mergedNotifications);
    const mayEditCommunity = user.isAdmin || (user.role === 'leader' && user.status === 'active');
    const community = mayEditCommunity && input.community && typeof input.community === 'object' && input.community.id === communityId ? input.community : (current.data?.community || null);
    const next = { version: 1, communityId, community, data: input.data, notifications: mergedNotifications, updatedAt: Date.now(), updatedBy: user.id };
    try {
      await writeStoreJson(path, next, current.sha, 'CLASS CONNECT shared class data update');
    } catch (e) {
      if (/409|sha|does not match/i.test(e.message)) return send(res, 409, { error: 'Class data changed on another device. Refresh the latest class data.', conflict: true });
      throw e;
    }
    const saved = await readStoreJson(path);
    await notifyNewMessages({ communityId, previousData, nextData: input.data, accounts }).catch((error) => console.warn('Push notification fan-out failed:', error.message));
    return send(res, 200, { ok: true, sha: saved.sha, updatedAt: next.updatedAt });
  } catch (e) { return send(res, 503, { error: e.message || 'Could not save class data to the secure service.' }); }
}
