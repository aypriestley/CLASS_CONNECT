// Read/unread tracking for private student <-> class representative threads.
import { S, cdata, me, isLeader, can, userById } from './store.js';

export function threadsFor(cid = me()?.communityId) {
  const d = S.data[cid];
  if (!d) return [];
  return Object.entries(d.dms)
    .map(([studentId, msgs]) => ({ studentId, msgs, last: msgs[msgs.length - 1] }))
    .filter((t) => t.last && userById(t.studentId))
    .sort((a, b) => b.last.ts - a.last.ts);
}
const reads = () => ((cdata().dmRead ||= {}));
export function leaderUnread(studentId) {
  const t = cdata().dms[studentId] || [];
  const seen = reads()[studentId]?.leader || 0;
  return t.filter((m) => m.senderId === studentId && m.ts > seen).length;
}
export function studentUnread(studentId = me()?.id) {
  const t = cdata().dms[studentId] || [];
  const seen = reads()[studentId]?.student || 0;
  return t.filter((m) => m.senderId !== studentId && m.ts > seen).length;
}
export function markRead(studentId, who) {
  const seen = Number(reads()[studentId]?.[who] || 0);
  const theirs = (cdata().dms[studentId] || []).some((m) => (who === 'leader' ? m.senderId === studentId : m.senderId !== studentId) && Number(m.ts || 0) > seen);
  if (!theirs) return; // nothing new: do not rewrite shared data on every poll
  (reads()[studentId] ||= {})[who] = Date.now() + 1;
}
export function dmUnreadForLeader() {
  const u = me();
  if (!u || !isLeader(u) || !can('inbox', u) || !cdata()) return 0;
  return threadsFor().reduce((n, t) => n + (leaderUnread(t.studentId) ? 1 : 0), 0);
}
