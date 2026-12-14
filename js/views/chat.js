// Messaging screens: General Chat, private class representative messages, leader inbox, leaders-only lounge, chat moderation.
import { ic, logoAvatar } from '../core/icons.js';
import { esc, uid, ago, fmtTime } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { chatHTML, mountChat } from '../core/chatui.js';
import { avatar, badge, empty, confirmDialog, toast, openSheet, header, registerActions, usernameHTML, vipUserClass } from '../core/ui.js';
import { registerForms } from '../core/events.js';
import { saveState } from '../core/storage.js';
import { appendMessageAndPersist } from '../core/chat-persistence.js';
import { markRead, markChatRead, threadsFor, leaderUnread, studentUnread } from '../core/dmstate.js';
import {
  S, me, cdata, communityOf, communityName, classRep, positionOf, userById, can, isLeader, membersOf, notify, anonLabel,
} from '../core/store.js';

const rolePart = (u) => (u?.isAdmin ? 'Administrator' : u && u.role === 'leader' && u.status === 'active' ? positionOf(u) : '');
const grpOf = (id) => (cdata().groups || []).find((g) => g.id === id);
const canSee = (g, u = me()) => !!u && (isLeader(u) || g.members === 'all' || (g.members || []).includes(u.id));

/** Notifies people who were @tagged, and the author of the message being replied to. Anonymous senders stay anonymous. */
function mentions(m, list, c, route, audience = () => true) {
  const u = me(); const ids = new Map();
  const who = m.ghost ? 'Someone' : u.username;
  const body = m.type === 'voice' ? 'sent a message' : (m.text || '').slice(0, 90);
  const re = /@([A-Za-z0-9]{2,20})/g; let x;
  while ((x = re.exec(m.text || ''))) {
    const t = S.users.find((v) => v.communityId === c.id && v.status === 'active' && v.username.toLowerCase() === x[1].toLowerCase());
    if (t && t.id !== u.id && audience(t)) ids.set(t.id, `${who} mentioned you`);
  }
  const orig = m.replyTo && list.find((y) => y.id === m.replyTo);
  if (orig && orig.senderId !== u.id) { const t = userById(orig.senderId); if (t && audience(t)) ids.set(orig.senderId, orig.ghost ? `${who} replied to your anonymous message` : `${who} replied to you`); }
  ids.forEach((title, id) => notify([id], { type: 'mention', title, body, route }));
}
const newMsg = (extra) => ({ id: uid('m'), senderId: me().id, ts: Date.now(), ...extra });

/* ============ General chat ============ */
export const chat = {
  flush: true, nav: 'none',
  render() {
    const c = communityOf();
    const head = `<div class="chat-head"><a class="icon-btn" href="#/chat" data-back="/chat" aria-label="All chats">${ic('back')}</a>${logoAvatar(40)}<div class="t"><b>${esc(communityName(c))}</b><small>${membersOf(c.id).length} members · General Chat</small></div>
      <button class="icon-btn" data-a="chat-info" aria-label="About this chat">${ic('info', 22)}</button></div>`;
    const banner = `<div class="banner" style="margin:0;border-radius:0;font-size:12.5px;padding:8px 14px">${ic('lock', 16)}<span>Text messages only. ${c.features.ghost ? 'VIP members can use Ghost Mode to post anonymously.' : ''}</span></div>`;
    return chatHTML({ head, banner });
  },
  mount(root) {
    const u = me();
    const c = communityOf();
    const d = cdata();
    if (markChatRead('general', d.chat)) void saveState();
    const leaderView = isLeader(u);
    const cfg = {
      key: 'general:' + c.id,
      getMessages: () => d.chat,
      emptyTitle: 'No messages yet',
      emptyText: 'Be the first to say hello to your class.',
      allowVoice: false, allowPdf: false, allowGhost: !!c.features.ghost,
      fileVisibility: 'community',
      showFlags: can('moderation'),
      canPin: () => can('moderation'),
      me: () => u.id,
      onEdit: saveState,
      ghostName: () => anonLabel(u.id, c.id),
      who: (m) => {
        const s = userById(m.senderId);
        if (m.ghost) {
          const mine = m.senderId === u.id;
          const reveal = can('ghost') && d.ghostLog.some((g) => g.mid === m.id && g.by === u.id);
          return { mine, ghost: true, name: mine ? 'You' : anonLabel(m.senderId, c.id), role: reveal ? `Identified: ${s?.username || 'unknown'}` : '' };
        }
        return { mine: m.senderId === u.id, ghost: false, name: s?.username || 'Member', role: rolePart(s), user: s };
      },
      removedText: (m) => (m.removedBy ? 'Removed by a leader' : 'This message was deleted'),
      onSend: async (p) => {
        const m = await appendMessageAndPersist(d.chat, newMsg(p), saveState, 'Your message could not be saved. Check your connection and try again.');
        mentions(m, d.chat, c, '/chat/general');
        void saveState();
      },
      menu: (m) => {
        const out = [];
        const mine = m.senderId === u.id;
        if (mine) out.push({ k: 'delete', label: 'Delete my message', icon: 'trash', danger: true });
        if (!mine && !leaderView) out.push({ k: 'report', label: 'Report message', icon: 'flag' });
        if (can('moderation') && !mine) out.push({ k: 'remove', label: 'Remove as moderator', icon: 'shield', danger: true });
        if (can('ghost') && m.ghost && !mine) out.push({ k: 'identify', label: 'Identify sender', icon: 'key' });
        return out;
      },
      onAction: async (k, m, { refresh }) => {
        if (k === 'delete' || k === 'remove') {
          if (!(await confirmDialog({ title: k === 'delete' ? 'Delete message?' : 'Remove message?', message: k === 'delete' ? 'It will be replaced by a "deleted" note for everyone.' : 'Everyone will see that a leader removed it.', confirmLabel: k === 'delete' ? 'Delete' : 'Remove', danger: true }))) return;
          m.deleted = true; if (k === 'remove') m.removedBy = u.id;
          refresh(); toast('Message removed.', 'ok');
        }
        if (k === 'report') {
          if (d.reports.some((r) => r.mid === m.id && r.by === u.id)) return toast('You already reported this message.');
          d.reports.push({ id: uid('rep'), mid: m.id, by: u.id, ts: Date.now() }); m.flagged = true;
          toast('Reported to your leaders. Thank you.', 'ok');
        }
        if (k === 'identify') identify(m, refresh);
      },
    };
    cfg.refresh = mountChat(root, cfg).refresh;
    root._chatRefresh = cfg.refresh;
  },
};

export function identify(m, refresh) {
  const d = cdata();
  const u = me();
  const sender = userById(m.senderId);
  const s = openSheet(`<div class="sheet-h"><h3>Identify Ghost Mode sender</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div class="banner or">${ic('lock', 20)}<span>Only leaders with this permission can see this. It is recorded in the moderation log, and it must never be shared with other students.</span></div>
    <div class="card flat"><p class="muted" style="font-size:13px">${esc(anonLabel(m.senderId, communityOf().id))} wrote:</p><p style="margin-top:4px">${esc(m.type === 'voice' ? 'Voice note is no longer supported' : m.text)}</p></div>
    <div class="sheet-actions"><button class="btn ghost" data-sheet-close>Cancel</button><button class="btn primary" data-reveal>Reveal identity</button></div>`);
  s.el.querySelector('[data-reveal]').onclick = () => {
    if (!d.ghostLog.some((g) => g.mid === m.id && g.by === u.id)) d.ghostLog.push({ mid: m.id, by: u.id, ts: Date.now() });
    s.el.innerHTML = `<div class="sheet-h"><h3>Sender identified</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <div class="rep-card">${avatar(sender?.username || '?', 52)}<div><b>${esc(sender?.username || 'Member')}</b><br><small class="muted">${esc(anonLabel(m.senderId, communityOf().id))} · ${sender ? (sender.role === 'leader' ? positionOf(sender) : 'Student') : ''}</small></div></div>
      <p class="muted" style="font-size:13px">Visible to you only in this session. Ordinary students still see the anonymous label.</p>
      <div class="sheet-actions"><button class="btn primary" data-sheet-close>Done</button></div>`;
    refresh?.();
  };
}

registerActions({
  'chat-info': () => {
    const c = communityOf();
    openSheet(`<div class="sheet-h"><h3>${esc(communityName(c))}</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div class="kv"><span>School</span><span>${esc(c.school)}</span></div><div class="kv"><span>Members</span><span>${membersOf(c.id).length}</span></div>
    <div class="kv"><span>Allowed content</span><span>Text messages</span></div>
    <div class="kv"><span>Ghost Mode</span><span>${c.features.ghost ? 'VIP feature' : 'Disabled'}</span></div>
    <p class="muted" style="font-size:13px;margin-top:10px">Stickers, images and videos are not supported anywhere in CLASS CONNECT. Send PDFs privately to your class representative.</p>
    <div class="sheet-actions"><button class="btn primary" data-sheet-close>Close</button></div>`);
  },
  'rep-profile': () => {
    const r = classRep();
    if (!r) return;
    openSheet(`<div class="sheet-h"><h3>Class representative</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div class="rep-card ${vipUserClass(r)}" style="box-shadow:none">${avatar(r.username, 60)}<div><b style="font-size:17px">${usernameHTML(r)}</b><br>${badge(positionOf(r), 'or')}</div></div>
    <div class="kv"><span>Community</span><span>${esc(communityName(communityOf()))}</span></div><div class="kv"><span>Role</span><span>${r.founding ? 'Founding Leader' : 'Leader'}</span></div>
    <p class="muted" style="font-size:13px;margin-top:10px">Messages here are private between you and the leaders who handle the class inbox. Use it for receipts, academic documents and personal matters.</p>
    <div class="sheet-actions"><button class="btn primary" data-sheet-close>Close</button></div>`);
  },
});

/* ============ Student -> class rep ============ */
export const contactRep = {
  flush: true, nav: 'none',
  render() {
    const rep = classRep();
    const u = me();
    if (!rep) return `<div class="screen">${header({ title: 'Contact Class Representative', back: '/home' })}${empty({ icon: 'crown', title: 'No class representative yet', text: 'This community does not have an active leader yet.' })}</div>`;
    const head = `<div class="chat-head ${vipUserClass(rep)}"><a class="icon-btn" href="#/home" data-back="/home" aria-label="Back">${ic('back')}</a>${avatar(rep.username, 40)}<div class="t"><b>${usernameHTML(rep)}</b><small>${esc(positionOf(rep))} · <span data-presence>Checking status…</span></small><small data-typing class="typing-status" hidden></small></div>
      <button class="icon-btn" data-a="rep-profile" aria-label="Representative profile">${ic('user', 22)}</button></div>`;
    const banner = `<div class="banner" style="margin:0;border-radius:0;font-size:12.5px;padding:8px 14px">${ic('lock', 16)}<span>Private channel. Only you and your class leaders can read this. Send receipts and documents as <b>PDF</b>.</span></div>`;
    return chatHTML({ head, banner });
  },
  mount(root) {
    const u = me();
    const d = cdata();
    const rep = classRep();
    if (!rep) return;
    const thread = () => (d.dms[u.id] ||= []);
    markRead(u.id, 'student');
    mountChat(root, {
      key: 'dm:' + u.id,
      getMessages: thread,
      emptyTitle: 'Start a private conversation',
      emptyText: `Message ${rep.username} about dues, documents or anything personal. You can attach PDF files.`,
      allowVoice: false, allowPdf: true, allowGhost: false, tagOnReply: false,
      fileVisibility: 'dm', fileThreadUser: rep.id,
      placeholder: 'Message your representative…',
      presenceTargetId: rep.id, presenceTargetName: rep.username,
      readAt: () => Number(cdata().dmRead?.[u.id]?.leader || 0),
      onPresencePoll: () => markRead(u.id, 'student'),
      me: () => u.id,
      onEdit: saveState,
      who: (m) => { const sender = userById(m.senderId) || (m.senderId === rep.id ? rep : null); return { mine: m.senderId === u.id, name: m.senderId === u.id ? 'You' : sender?.username || rep.username, role: rolePart(sender), user: sender }; },
      onSend: async (p) => {
        const messages = thread();
        const message = newMsg(p);
        await appendMessageAndPersist(messages, message, saveState, 'Your message is still not saved. Check your connection and try again.');
        markRead(u.id, 'student');
        notify(S.users.filter((x) => x.communityId === u.communityId && x.role === 'leader' && x.status === 'active' && (x.founding || x.perms?.inbox)).map((x) => x.id),
          { type: 'dm', title: 'New private message', body: `${u.username} sent ${p.type === 'pdf' ? 'a PDF' : 'a message'}`, route: '/leader/inbox/' + u.id });
        void saveState();
      },
      onAction: () => {},
    });
  },
};

/* ============ Leader inbox ============ */
const lastPreview = (m) => (m.type === 'voice' ? 'Voice note is no longer supported' : m.type === 'pdf' ? 'PDF: ' + m.file.name : m.text);

export const inbox = {
  perm: 'inbox',
  render() {
    const ts = threadsFor();
    const body = ts.length
      ? `<div class="list" id="inbox">${ts.map((t) => {
        const s = userById(t.studentId);
        const un = leaderUnread(t.studentId);
        return `<a class="li inbox-li ${vipUserClass(s)}" href="#/leader/inbox/${t.studentId}" data-q="${esc(s.username.toLowerCase())}">${avatar(s.username, 44)}<span class="li-t"><b>${usernameHTML(s)}${un ? ` <span class="badge or">${un} new</span>` : ''}</b><small>${esc(lastPreview(t.last))}</small></span><span class="li-end">${ago(t.last.ts)}</span></a>`;
      }).join('')}</div>`
      : empty({ icon: 'inbox', title: 'Inbox is empty', text: 'Private messages from students in your class will appear here.' });
    return `${header({ title: 'Direct message inbox', sub: 'Private messages from students', actions: `<button class="btn orange sm" data-a="inbox-new">${ic('plus', 16)} New message</button>` })}
    <div class="banner">${ic('lock', 20)}<span>Private to leaders with inbox permission. Students can send text and PDFs.</span></div>${body}`;
  },
};

export const inboxThread = {
  flush: true, nav: 'none', perm: 'inbox',
  render({ id }) {
    const s = userById(id);
    if (!s || s.role !== 'student' || s.status !== 'active' || s.communityId !== communityOf().id) return `<div class="screen">${header({ title: 'Conversation', back: '/leader/inbox' })}${empty({ icon: 'inbox', title: 'Conversation not found' })}</div>`;
    const head = `<div class="chat-head ${vipUserClass(s)}"><a class="icon-btn" href="#/leader/inbox" data-back="/leader/inbox" aria-label="Back to inbox">${ic('back')}</a>${avatar(s.username, 40)}<div class="t"><b>${usernameHTML(s)}</b><small>Student · ${s.level} Level · <span data-presence>Checking status…</span></small><small data-typing class="typing-status" hidden></small></div></div>`;
    return chatHTML({ head, banner: '' });
  },
  mount(root, { id }) {
    const u = me();
    const d = cdata();
    const s = userById(id);
    if (!s || s.role !== 'student' || s.status !== 'active' || s.communityId !== communityOf().id) return;
    markRead(id, 'leader');
    mountChat(root, {
      key: 'inbox:' + id,
      getMessages: () => (d.dms[id] ||= []),
      emptyTitle: 'No messages', emptyText: 'Nothing here yet.',
      allowVoice: false, allowPdf: true, allowGhost: false, tagOnReply: false,
      fileVisibility: 'dm', fileThreadUser: id,
      placeholder: `Reply to ${s.username}…`,
      presenceTargetId: s.id, presenceTargetName: s.username,
      readAt: () => Number(cdata().dmRead?.[id]?.student || 0),
      onPresencePoll: () => markRead(id, 'leader'),
      me: () => u.id,
      onEdit: saveState,
      who: (m) => { const sender = userById(m.senderId) || (m.senderId === id ? s : null); return { mine: m.senderId === u.id, name: sender?.username || (m.senderId === id ? s.username : 'Leader'), role: rolePart(sender), user: sender }; },
      onSend: async (p) => {
        const messages = (d.dms[id] ||= []);
        const message = newMsg(p);
        await appendMessageAndPersist(messages, message, saveState, 'Your reply is still not saved. Check your connection and try again.');
        markRead(id, 'leader');
        notify([id], { type: 'dm', title: 'Message from your class representative', body: p.type === 'pdf' ? 'Sent you a PDF' : p.type === 'voice' ? 'Sent a message' : p.text.slice(0, 80), route: '/contact-rep' });
        void saveState();
      },
      removedText: (m) => (m.removedBy ? 'Removed by the platform manager' : 'This message was deleted'),
      menu: (m) => (u.isAdmin ? [{ k: 'remove', label: m.senderId === u.id ? 'Delete my message' : 'Delete as platform manager', icon: 'trash', danger: true }] : []),
      onAction: async (k, m, { refresh }) => {
        if (k !== 'remove' || !u.isAdmin) return;
        if (!(await confirmDialog({ title: 'Delete message?', message: 'It will be replaced by a "removed" note in this conversation.', confirmLabel: 'Delete', danger: true }))) return;
        m.deleted = true; m.removedBy = u.id;
        refresh(); toast('Message deleted.', 'ok');
      },
    });
  },
};

/* ============ Leaders-only lounge ============ */
export const lounge = {
  flush: true, nav: 'none',
  render() {
    const c = communityOf();
    const n = S.users.filter((x) => x.communityId === c.id && x.role === 'leader' && x.status === 'active').length;
    const head = `<div class="chat-head"><a class="icon-btn" href="#/leader" data-back="/leader" aria-label="Back">${ic('back')}</a><span class="li-ic" style="background:var(--teal);color:#fff">${ic('lock', 20)}</span><div class="t"><b>Leaders only</b><small>${n} verified leaders · hidden from students</small></div></div>`;
    return chatHTML({ head, banner: `<div class="banner" style="margin:0;border-radius:0;font-size:12.5px;padding:8px 14px">${ic('shield', 16)}<span>Visible only to approved leaders of ${esc(communityName(c))}. Pending applicants and students cannot see this.</span></div>` });
  },
  mount(root) {
    const u = me();
    const d = cdata();
    if (markChatRead('lounge', d.leaderChat)) void saveState();
    mountChat(root, {
      key: 'lounge:' + communityOf().id,
      getMessages: () => d.leaderChat,
      emptyTitle: 'Leaders discussion', emptyText: 'Coordinate decisions, plan announcements and share documents with the other leaders.',
      allowVoice: false, allowPdf: true, allowGhost: false,
      fileVisibility: 'leaders',
      placeholder: 'Message leaders…',
      who: (m) => { const s = userById(m.senderId); return { mine: m.senderId === u.id, name: s?.username || 'Leader', role: rolePart(s), user: s }; },
      removedText: () => 'This message was deleted',
      menu: (m) => (m.senderId === u.id || can('moderation') ? [{ k: 'delete', label: m.senderId === u.id ? 'Delete my message' : 'Delete as moderator', icon: 'trash', danger: true }] : []),
      onAction: async (k, m, { refresh }) => { if (k === 'delete' && (await confirmDialog({ title: 'Delete message?', message: 'It will be replaced by a note for all leaders.', confirmLabel: 'Delete', danger: true }))) { m.deleted = true; refresh(); } },
      canPin: () => true, me: () => u.id,
      onEdit: saveState,
      onSend: async (p) => {
        const m = await appendMessageAndPersist(d.leaderChat, newMsg(p), saveState, 'Your message could not be saved. Check your connection and try again.');
        mentions(m, d.leaderChat, communityOf(), '/leader/lounge', (t) => isLeader(t));
        void saveState();
      },
    });
  },
};

/* ============ Chat moderation ============ */
export const moderation = {
  perm: 'moderation',
  render() {
    const d = cdata();
    const c = communityOf();
    const flagged = d.chat.filter((m) => m.flagged && !m.deleted);
    const recent = [...d.chat].filter((m) => !m.deleted).slice(-8).reverse();
    const row = (m, rep) => {
      const s = userById(m.senderId);
      const who = m.ghost ? `${anonLabel(m.senderId, c.id)} (Ghost)` : s?.username;
      const rev = d.ghostLog.some((g) => g.mid === m.id && g.by === me().id);
      return `<div class="li" style="align-items:flex-start"><span class="li-ic ${rep ? 'or' : ''}">${ic(m.ghost ? 'ghost' : 'chat', 20)}</span><span class="li-t"><b>${esc(who)}${rev ? ` <span class="badge dark">${esc(s?.username)}</span>` : ''}${rep ? ` ${badge('Reported', 'or')}` : ''}</b><small>${esc(m.type === 'voice' ? 'Voice note is no longer supported' : m.text)} · ${fmtTime(m.ts)}</small>
        <span class="rowbtns">${can('ghost') && m.ghost && !rev ? `<button class="btn outline sm" data-a="mod-identify" data-id="${m.id}">${ic('key', 14)} Identify</button>` : ''}${rep ? `<button class="btn ghost sm" data-a="mod-dismiss" data-id="${m.id}">Dismiss report</button>` : ''}<button class="btn danger-o sm" data-a="mod-remove" data-id="${m.id}">${ic('trash', 14)} Remove</button></span></span></div>`;
    };
    return `${header({ title: 'Chat moderation', sub: 'General Chat · ' + communityName(c), back: '/leader' })}
    <div class="stat-grid"><div class="stat"><span class="li-ic or">${ic('flag', 22)}</span><div><b>${flagged.length}</b><small>Reported</small></div></div><div class="stat"><span class="li-ic">${ic('chat', 22)}</span><div><b>${d.chat.filter((m) => !m.deleted).length}</b><small>Messages</small></div></div>
    <div class="stat"><span class="li-ic">${ic('ghost', 22)}</span><div><b>${d.chat.filter((m) => m.ghost && !m.deleted).length}</b><small>Ghost messages</small></div></div><div class="stat"><span class="li-ic gr">${ic('key', 22)}</span><div><b>${d.ghostLog.length}</b><small>Identifications</small></div></div></div>
    <div class="sec-h"><h2>Reported messages</h2></div>${flagged.length ? `<div class="list">${flagged.map((m) => row(m, true)).join('')}</div>` : empty({ icon: 'shield', title: 'Nothing reported', text: 'Reports from students will be listed here.' })}
    <div class="sec-h"><h2>Recent messages</h2></div>${recent.length ? `<div class="list">${recent.map((m) => row(m, false)).join('')}</div>` : empty({ icon: 'chat', title: 'No messages yet' })}
    ${can('ghost') ? `<div class="sec-h"><h2>Ghost identification log</h2></div>${d.ghostLog.length ? `<div class="list">${d.ghostLog.map((g) => `<div class="li"><span class="li-ic">${ic('key', 20)}</span><span class="li-t"><b>${usernameHTML(userById(g.by))} identified a sender</b><small>${ago(g.ts)}</small></span></div>`).join('')}</div>` : '<p class="muted">No identifications yet.</p>'}` : ''}`;
  },
};
registerActions({
  'inbox-new': () => {
    const students = membersOf(communityOf().id).filter((u) => u.role === 'student').sort((a, b) => a.username.localeCompare(b.username));
    if (!students.length) return toast('There are no active students in this community yet.');
    openSheet(`<div class="sheet-h"><h3>Start a conversation</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <p class="muted" style="font-size:13px">Choose a student to open a private message thread.</p>
      <div class="list">${students.map((student) => `<a class="li" href="#/leader/inbox/${encodeURIComponent(student.id)}">${avatar(student.username, 40)}<span class="li-t"><b>${usernameHTML(student)}</b><small>Student · ${student.level || ''} Level</small></span>${ic('chevR', 18)}</a>`).join('')}</div>`);
  },
  'mod-remove': async (el) => {
    const m = cdata().chat.find((x) => x.id === el.dataset.id);
    if (!m || !(await confirmDialog({ title: 'Remove message?', message: 'Everyone will see that a leader removed it.', confirmLabel: 'Remove', danger: true }))) return;
    m.deleted = true; m.removedBy = me().id; toast('Message removed.', 'ok'); rerender();
  },
  'mod-dismiss': (el) => { const m = cdata().chat.find((x) => x.id === el.dataset.id); if (m) { m.flagged = false; cdata().reports = cdata().reports.filter((r) => r.mid !== m.id); } toast('Report dismissed.'); rerender(); },
  'mod-identify': (el) => { const m = cdata().chat.find((x) => x.id === el.dataset.id); if (m) identify(m, rerender); },
});

/* ============ Chat hub + groups ============ */
export const chatHub = {
  render() {
    const c = communityOf(), d = cdata(), u = me();
    const groups = (d.groups || []).filter((g) => canSee(g, u));
    const last = (g) => { const m = [...g.messages].reverse().find((x) => !x.deleted); return m ? (m.type === 'voice' ? 'Voice note is no longer supported' : m.text) : g.desc || 'No messages yet'; };
    const lastGen = [...d.chat].reverse().find((x) => !x.deleted);
    return `${header({ title: 'Chats', sub: communityName(c), actions: can('groups') ? `<button class="btn orange sm" data-a="grp-new">${ic('plus', 16)} New group</button>` : '' })}
    <div class="list"><a class="chat-item" href="#/chat/general">${logoAvatar(46)}<span class="li-t"><b>General Chat</b><small>${lastGen ? esc(lastGen.ghost ? 'Anonymous: ' : '') + esc(lastGen.type === 'voice' ? 'Voice note is no longer supported' : lastGen.text) : 'Everyone in ' + esc(communityName(c))}</small></span>${ic('chevR', 18)}</a>
    ${groups.map((g) => `<a class="chat-item" href="#/chat/g/${g.id}">${avatar(g.name, 46)}<span class="li-t"><b>${esc(g.name)}</b><small>${esc(last(g))}</small></span>${ic('chevR', 18)}</a>`).join('')}</div>
    ${groups.length ? '' : `<p class="muted" style="text-align:center;margin-top:18px;font-size:14px">${can('groups') ? 'Create a group for a study team, project or course.' : 'Groups created by your leaders will appear here.'}</p>`}`;
  },
};

export const groupChat = {
  flush: true, nav: 'none',
  render({ id }) {
    const g = grpOf(id);
    if (!g || !canSee(g)) return `<div class="screen">${header({ title: 'Group', back: '/chat' })}${empty({ icon: 'users', title: 'Group not found', text: 'It may have been deleted, or you are not a member.' })}</div>`;
    const n = g.members === 'all' ? membersOf(communityOf().id).length : (g.members || []).length + 1;
    const head = `<div class="chat-head"><a class="icon-btn" href="#/chat" data-back="/chat" aria-label="All chats">${ic('back')}</a>${avatar(g.name, 40)}<div class="t"><b>${esc(g.name)}</b><small>${n} members${g.desc ? ' · ' + esc(g.desc) : ''}</small></div>${can('groups') ? `<button class="icon-btn" data-a="grp-manage" data-id="${g.id}" aria-label="Group settings">${ic('sliders', 22)}</button>` : ''}</div>`;
    return chatHTML({ head, banner: '' });
  },
  mount(root, { id }) {
    if (!grpOf(id) || !canSee(grpOf(id))) return;
    const u = me(); const c = communityOf();
    // Always read the group fresh: every sync replaces the group objects, so a captured one goes stale and loses messages.
    const live = () => grpOf(id) || { id, name: '', messages: [], members: [] };
    const g = new Proxy({}, { get: (_, k) => live()[k] });
    if (markChatRead('group:' + id, live().messages)) void saveState();
    const aud = (t) => canSee(live(), t);
    mountChat(root, {
      key: 'group:' + id,
      getMessages: () => live().messages,
      emptyTitle: 'No messages yet', emptyText: `Say hello to ${g.name}.`,
      allowVoice: false, allowPdf: false, allowGhost: false,
      fileVisibility: 'group', fileGroupId: id,
      showFlags: false,
      canPin: () => can('moderation') || can('groups'), me: () => u.id,
      onEdit: saveState,
      who: (m) => { const s = userById(m.senderId); return { mine: m.senderId === u.id, name: s?.username || 'Member', role: rolePart(s), user: s }; },
      removedText: (m) => (m.removedBy ? 'Removed by a leader' : 'This message was deleted'),
      onSend: async (p) => {
        const m = await appendMessageAndPersist(live().messages, newMsg(p), saveState, 'Your message could not be saved. Check your connection and try again.');
        mentions(m, live().messages, c, '/chat/g/' + id, aud);
        void saveState();
      },
      menu: (m) => {
        const out = [];
        if (m.senderId === u.id) out.push({ k: 'delete', label: 'Delete my message', icon: 'trash', danger: true });
        else if (can('moderation') || can('groups')) out.push({ k: 'remove', label: 'Delete as leader', icon: 'shield', danger: true });
        return out;
      },
      onAction: async (k, m, { refresh }) => {
        if (k !== 'delete' && k !== 'remove') return;
        if (!(await confirmDialog({ title: 'Delete message?', message: 'Everyone in the group will see it was removed.', confirmLabel: 'Delete', danger: true }))) return;
        m.deleted = true; if (k === 'remove') m.removedBy = u.id;
        refresh(); toast('Message deleted.', 'ok');
      },
    });
  },
};

function grpForm(g) {
  const c = communityOf(); const u = me();
  const people = membersOf(c.id).filter((x) => x.id !== u.id).sort((a, b) => a.username.localeCompare(b.username));
  const all = !g || g.members === 'all';
  const s = openSheet(`<form class="form" novalidate><div class="sheet-h"><h3>${g ? 'Group settings' : 'New group'}</h3><button type="button" class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div class="field" data-field="name"><label>Group name</label><input name="name" maxlength="40" value="${esc(g?.name || '')}" placeholder="e.g. Project Group A"><small class="err" hidden></small></div>
    <div class="field"><label>Description (optional)</label><input name="desc" maxlength="90" value="${esc(g?.desc || '')}" placeholder="What is this group for?"></div>
    <label class="switch-row"><span><b>Everyone in the community</b><small>Every member can see and post</small></span><input type="checkbox" class="switch" name="all" ${all ? 'checked' : ''}></label>
    <div data-pick ${all ? 'hidden' : ''} style="margin-top:10px"><label style="font-weight:700;font-size:13px;display:block;margin-bottom:6px">Choose members <small class="muted">(leaders can always see every group)</small></label>
      <div class="check-list">${people.map((x) => `<label class="${vipUserClass(x)}"><input type="checkbox" name="m" value="${x.id}" ${Array.isArray(g?.members) && g.members.includes(x.id) ? 'checked' : ''}>${usernameHTML(x)}<small class="muted" style="margin-left:auto">${x.role === 'leader' ? esc(positionOf(x)) : 'Student'}</small></label>`).join('')}</div></div>
    <div class="form-err" hidden></div>
    <div class="sheet-actions">${g ? `<button type="button" class="btn danger-o" data-del>Delete</button>` : ''}<button type="button" class="btn ghost" data-sheet-close>Cancel</button><button class="btn primary">${g ? 'Save' : 'Create group'}</button></div></form>`, { wide: true });
  const f = s.el.querySelector('form');
  f.all.addEventListener('change', () => { f.querySelector('[data-pick]').hidden = f.all.checked; });
  f.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: `Delete "${g.name}"?`, message: 'All of its messages will be removed for everyone.', confirmLabel: 'Delete group', danger: true }))) return;
    const d = cdata(); d.groups = d.groups.filter((x) => x !== g); s.close(); toast('Group deleted.', 'ok'); go('/chat');
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = f.name.value.replace(/\s+/g, ' ').trim();
    const er = f.querySelector('.err'); const fe = f.querySelector('.form-err'); er.hidden = true; fe.hidden = true;
    const d = cdata(); d.groups ||= [];
    if (name.length < 2) { er.textContent = 'Give the group a name (at least 2 characters).'; er.hidden = false; return; }
    if (d.groups.some((x) => x !== g && x.name.toLowerCase() === name.toLowerCase())) { er.textContent = 'A group with that name already exists.'; er.hidden = false; return; }
    const picked = [...f.querySelectorAll('input[name=m]:checked')].map((i) => i.value);
    if (!f.all.checked && !picked.length) { fe.textContent = 'Choose at least one member, or switch on Everyone.'; fe.hidden = false; return; }
    const members = f.all.checked ? 'all' : picked;
    const before = g ? (g.members === 'all' ? [] : g.members) : [];
    if (g) Object.assign(g, { name, desc: f.desc.value.trim(), members });
    else { g = { id: uid('g'), name, desc: f.desc.value.trim(), members, createdBy: u.id, ts: Date.now(), messages: [] }; d.groups.push(g); }
    const added = members === 'all' ? people.map((x) => x.id) : picked.filter((x) => !before.includes(x));
    notify(added, { type: 'info', title: `You were added to ${name}`, body: 'Open Chats to join the conversation.', route: '/chat/g/' + g.id });
    s.close(); toast(before.length || e.target.dataset.edit ? 'Group updated.' : 'Group created.', 'ok'); go('/chat/g/' + g.id);
  });
}
registerActions({
  'grp-new': () => grpForm(null),
  'grp-manage': (el) => grpForm(grpOf(el.dataset.id)),
});
