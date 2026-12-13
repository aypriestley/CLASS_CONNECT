import * as webpush from 'web-push';
import { env, send, guard, readJson, verifyUser, rest } from './_lib.js';

const table = 'cc_push_subscriptions';
const validEndpoint = (value) => /^https:\/\/[^\s]{20,2000}$/.test(String(value || ''));
const vapidReady = () => env('VAPID_PUBLIC_KEY').length > 40 && env('VAPID_PRIVATE_KEY').length > 30;
const configure = () => { if (vapidReady()) webpush.setVapidDetails(env('VAPID_SUBJECT', 'mailto:priestleyayeni@gmail.com'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY')); };
const accountCanReceive = (account, communityId) => account?.status === 'active' && account.communityId === communityId && account.prefs?.messages !== false;

function subscriptionRow(user, communityId, subscription) {
  const endpoint = String(subscription.endpoint);
  return { endpoint, user_id: user.id, community_id: communityId, subscription_data: subscription, updated_at: new Date().toISOString() };
}

export async function notifyNewMessages({ communityId, previousData = {}, nextData = {}, accounts = [] }) {
  if (!vapidReady()) return { sent: 0, skipped: 'VAPID keys are not configured.' };
  configure();
  const previousIds = new Set(messagesFrom(previousData).map(({ message }) => message.id));
  const events = messagesFrom(nextData).filter(({ message }) => message?.id && !message.deleted && !previousIds.has(message.id));
  if (!events.length) return { sent: 0 };
  const subscriptions = await rest(table, `community_id=eq.${encodeURIComponent(communityId)}&select=*`);
  const byUser = new Map();
  for (const row of subscriptions || []) { const list = byUser.get(row.user_id) || []; list.push(row); byUser.set(row.user_id, list); }
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  let sent = 0;
  for (const event of events.slice(-20)) {
    const recipients = recipientsFor(event, accounts, communityId);
    const sender = accountById.get(event.message.senderId);
    const title = event.kind === 'dm' ? `New message from ${sender?.username || 'your class'}` : event.kind === 'group' ? `New message in ${event.name || 'your group'}` : 'New message in CLASS CONNECT';
    const body = String(event.message.text || 'Sent an attachment').replace(/\s+/g, ' ').trim().slice(0, 140);
    for (const recipient of recipients) {
      const route = event.kind === 'dm' && recipient.role === 'student' ? '/contact-rep' : event.route;
      const payload = JSON.stringify({ title, body, url: route, tag: `cc-${event.kind}-${event.message.id}`, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' });
      for (const row of byUser.get(recipient.id) || []) {
        try { await webpush.sendNotification(row.subscription_data, payload, { TTL: 86400 }); sent++; }
        catch (error) {
          if (error.statusCode === 404 || error.statusCode === 410) await rest(table, `endpoint=eq.${encodeURIComponent(row.endpoint)}`, { method: 'DELETE' }).catch(() => {});
          else console.warn('Web Push delivery failed:', error.message);
        }
      }
    }
  }
  return { sent };
}

export function mergeMessageNotifications({ communityId, previousData = {}, nextData = {}, notifications = {}, accounts = [] }) {
  const previousIds = new Set(messagesFrom(previousData).map(({ message }) => message.id));
  const events = messagesFrom(nextData).filter(({ message }) => message?.id && !message.deleted && !previousIds.has(message.id));
  const merged = Object.fromEntries(Object.entries(notifications || {}).map(([id, list]) => [id, Array.isArray(list) ? list.slice(0, 500) : []]));
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  for (const event of events.slice(-20)) {
    const sender = accountById.get(event.message.senderId);
    const body = String(event.message.text || 'Sent an attachment').replace(/\s+/g, ' ').trim().slice(0, 140);
    for (const recipient of recipientsFor(event, accounts, communityId)) {
      const route = event.kind === 'dm' && recipient.role === 'student' ? '/contact-rep' : event.route;
      const list = (merged[recipient.id] ||= []);
      const id = `message:${event.message.id}`;
      if (list.some((item) => item?.id === id)) continue;
      list.unshift({ id, read: false, ts: Number(event.message.ts || Date.now()), type: 'dm', title: event.kind === 'dm' ? `New message from ${sender?.username || 'your class representative'}` : event.kind === 'group' ? `New message in ${event.name || 'your group'}` : 'New message in CLASS CONNECT', body, route });
      merged[recipient.id] = list.slice(0, 500);
    }
  }
  return merged;
}

function messagesFrom(data) {
  const out = [];
  const add = (items, kind, extra = {}) => { for (const message of Array.isArray(items) ? items : []) out.push({ message, kind, ...extra }); };
  add(data.chat, 'general', { route: '/chat/general' });
  add(data.leaderChat, 'leader', { route: '/leader/lounge' });
  for (const group of Array.isArray(data.groups) ? data.groups : []) add(group.messages, 'group', { groupId: group.id, members: group.members, name: group.name, route: `/chat/g/${group.id}` });
  for (const [threadId, messages] of Object.entries(data.dms || {})) add(messages, 'dm', { threadId, route: `/leader/inbox/${threadId}` });
  return out;
}

function recipientsFor(event, accounts, communityId) {
  const candidates = accounts.filter((account) => account.id !== event.message.senderId && accountCanReceive(account, communityId));
  if (event.kind === 'group') return candidates.filter((account) => event.members === 'all' || (Array.isArray(event.members) && event.members.includes(account.id)));
  if (event.kind === 'dm') {
    const target = accounts.find((account) => account.id === event.threadId);
    if (target?.role === 'student') return candidates.filter((account) => account.id === event.threadId || (account.role === 'leader' && (account.isAdmin || account.founding || account.perms?.inbox === true)));
    return candidates.filter((account) => account.id === event.threadId);
  }
  if (event.kind === 'leader') return candidates.filter((account) => account.role === 'leader');
  return candidates;
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (String(req.query?.action || '') !== 'public-key' || !vapidReady()) return send(res, vapidReady() ? 400 : 503, { error: 'Push notifications are not configured yet.' });
    return send(res, 200, { publicKey: env('VAPID_PUBLIC_KEY') });
  }
  if (!guard(req, res, { max: 30 })) return;
  try {
    const user = await verifyUser(req);
    if (!user) return send(res, 401, { error: 'Please log in first.' });
    const input = await readJson(req, 64 * 1024);
    const action = String(input.action || 'subscribe');
    const communityId = String(user.communityId || '');
    if (action === 'unsubscribe') {
      if (!validEndpoint(input.endpoint)) return send(res, 400, { error: 'Invalid push subscription.' });
      await rest(table, `endpoint=eq.${encodeURIComponent(input.endpoint)}&user_id=eq.${encodeURIComponent(user.id)}`, { method: 'DELETE' });
      return send(res, 200, { ok: true });
    }
    const subscription = input.subscription;
    if (!subscription || !validEndpoint(subscription.endpoint) || !subscription.keys?.p256dh || !subscription.keys?.auth) return send(res, 400, { error: 'Invalid push subscription.' });
    await rest(table, 'on_conflict=endpoint', { method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([subscriptionRow(user, communityId, subscription)]) });
    return send(res, 200, { ok: true });
  } catch (error) { return send(res, 503, { error: error.message || 'Push notification setup failed.' }); }
}
