// Student home: identity header, six core tiles, class representative card, recent announcements.
import { ic, logoAvatar } from '../core/icons.js';
import { esc, ago } from '../core/util.js';
import { me, communityOf, cdata, classRep, positionOf, unreadCount, communityName } from '../core/store.js';
import { avatar, badge, empty, usernameHTML, vipUserClass } from '../core/ui.js';
import { installBanner } from '../core/pwa.js';
import { studentUnread } from '../core/dmstate.js';

export const tile = (href, icon, label, tone = '', note = '') =>
  `<a class="tile" href="#${href}"><span class="tile-ic ${tone === 'or' ? 't-coral' : tone}">${ic(icon, 24)}</span><span>${label}</span>${note ? `<span class="t-n">${note}</span>` : ''}</a>`;

export const home = {
  render() {
    const u = me();
    const c = communityOf(u);
    const d = cdata();
    const rep = classRep();
    const n = unreadCount();
    const open = d.assignments.filter((a) => a.due > Date.now()).length;
    const ann = [...d.announcements].sort((a, b) => b.pinned - a.pinned || b.ts - a.ts).slice(0, 2);
    const dm = studentUnread();
    return `<section class="hero"><div class="hero-top">${logoAvatar(40)}<div class="grow"><b>CLASS CONNECT</b><small class="hero-sub">${esc(c.school)}</small></div>
      <a class="icon-btn bell ${n ? 'has-new' : ''}" href="#/notifications" aria-label="Notifications${n ? ', ' + n + ' unread' : ''}">${ic('bell', 22)}${n ? `<span class="n">${n}</span>` : ''}</a><button class="avatar-btn" data-a="profile-menu" aria-label="Profile and settings">${avatar(u.username, 38)}</button></div>
      <p class="hello">Welcome back</p><h1>${usernameHTML(u)}</h1>
      <div class="hero-chips"><span class="chip">${ic('cap', 14)} ${esc(c.dept)}</span><span class="chip">${c.level} Level</span></div>
      <div class="hero-stats"><a href="#/assignments"><b>${open}</b><small>Open assignments</small></a><a href="#/notifications"><b>${n}</b><small>Unread</small></a><a href="#/chat"><b>${dm}</b><small>New messages</small></a></div></section>
    <div class="tiles">${tile('/chat', 'chat', 'Chats', 't-teal')}${tile('/academics', 'book', 'Resources', 't-sky')}${tile('/assignments', 'clipboard', 'Assignments', 't-amber', open ? `${open} open` : '')}
      ${tile('/timetable', 'calendar', 'Timetable', 't-coral')}${tile('/info', 'info', 'Class Info', 't-mint')}${tile('/announcements', 'megaphone', 'Announcements', 't-rose')}</div>
    ${installBanner() ? `<div style="margin-top:14px">${installBanner()}</div>` : ''}
    <div class="sec-h"><h2>Class representative</h2></div>
    ${rep ? `<div class="rep-card ${vipUserClass(rep)}">${avatar(rep.username, 52)}<div class="grow"><b>${usernameHTML(rep)}</b><br><small class="muted">${esc(positionOf(rep))}</small></div><a class="btn orange sm" href="#/contact-rep">${ic('chat', 16)} Message${dm ? ` (${dm})` : ''}</a></div>` : empty({ icon: 'crown', title: 'No class representative yet' })}
    <div class="list">
      ${c.features.questions ? `<a class="li" href="#/questions"><span class="li-ic">${ic('help', 20)}</span><span class="li-t"><b>Questions</b><small>Academic questions from your leaders</small></span><span class="li-end">${ic('chevR', 18)}</span></a>` : ''}
      ${c.features.answers ? `<a class="li" href="#/answers"><span class="li-ic or">${ic('reply', 20)}</span><span class="li-t"><b>Answers</b><small>Submit and view answers</small></span><span class="li-end">${ic('chevR', 18)}</span></a>` : ''}
    </div>
    <div class="sec-h"><h2>Recent Announcements</h2><a href="#/announcements">View All →</a></div>
    ${ann.length ? `<div class="list">${ann.map((a) => `<a class="ann-row" href="#/announcements/${a.id}"><span class="li-ic or">${ic('megaphone', 20)}</span><span class="grow"><b>${esc(a.title)}</b><small class="clamp-1">${esc(a.body.slice(0, 90))}${a.body.length > 90 ? '…' : ''}</small></span><small>${a.pinned ? ic('pin', 13) + ' ' : ''}${ago(a.ts)}</small></a>`).join('')}</div>` : empty({ icon: 'megaphone', title: 'No announcements yet', text: 'Official notices from your leaders will appear here.' })}`;
  },
};
