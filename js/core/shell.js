// App shell: desktop sidebar + mobile bottom navigation, driven by the signed-in role.
import { ic, logoFull } from './icons.js';
import { esc } from './util.js';
import { avatar, usernameHTML, vipUserClass } from './ui.js';
import { themeToggle } from './theme.js';
import { me, isLeader, isAdmin, can, unreadCount, S, communityOf, positionOf } from './store.js';
import { dmUnreadForLeader, unreadChatCount } from './dmstate.js';

const pendingCount = () => S.users.filter((u) => u.communityId === me()?.communityId && u.role === 'leader' && u.status === 'pending').length;
const managerNoticeHidden = (u) => { try { return sessionStorage.getItem(`cc_hide_manager_banner:${u?.id || ''}`) === '1'; } catch { return false; } };

/** Reminds paying VIP members before their membership ends, and once after it has ended. */
function vipReminder(u) {
  if (!u || u.isAdmin || u.vipLifetime) return '';
  const until = Number(u.vipUntil || 0);
  if (!until) return '';
  const left = until - Date.now();
  const day = 86400000;
  if (left > 0 && left <= 7 * day) {
    const n = Math.ceil(left / day);
    return `<div class="banner wn vip-expired-notice">${ic('sparkle', 18)}<span><b>Your VIP ends in ${n} day${n === 1 ? '' : 's'}.</b> Extend it to keep your VIP label and glass interface.</span><a class="btn orange sm" href="#/vip">Extend VIP</a></div>`;
  }
  if (left <= 0 && left > -30 * day) return `<div class="banner wn vip-expired-notice">${ic('sparkle', 18)}<span><b>Your VIP has ended.</b> Renew to get your VIP label and glass interface back.</span><a class="btn orange sm" href="#/vip">Renew VIP</a></div>`;
  return '';
}

export function studentTabs() {
  return [
    { href: '/home', label: 'Home', icon: 'home', m: ['/home'] },
    { href: '/chat', label: 'Chats', icon: 'chat', m: ['/chat'], badge: unreadChatCount() },
    { href: '/academics', label: 'Academics', icon: 'book', m: ['/academics', '/resources', '/resource', '/timetable', '/info', '/assignments', '/announcements', '/questions', '/answers'] },
    { href: '/notifications', label: 'Notifications', icon: 'bell', m: ['/notifications'], badge: unreadCount() },
    { href: '/account', label: 'Account', icon: 'user', m: ['/account', '/vip'] },
  ];
}
export function leaderTabs() {
  return [
    { href: '/leader', label: 'Dashboard', icon: 'grid', m: ['/leader/applications', '/leader/members', '/leader/team', '/leader/settings', '/leader/moderation', '/leader/lounge', '/notifications'], exact: ['/leader'] },
    { href: '/chat', label: 'Chats', icon: 'chat', m: ['/chat'], badge: unreadChatCount() },
    { href: '/academics', label: 'Academics', icon: 'book', m: ['/academics', '/resources', '/resource', '/timetable', '/info', '/assignments', '/announcements', '/questions', '/answers'] },
    { href: '/leader/inbox', label: 'Inbox', icon: 'inbox', m: ['/leader/inbox'], badge: dmUnreadForLeader() },
    { href: '/account', label: 'Account', icon: 'user', m: ['/account', '/vip'] },
  ];
}

const on = (it, path) => (it.exact && it.exact.includes(path)) || (it.m || []).some((m) => path === m || path.startsWith(m + '/'));

function sideItems(u) {
  if (!isLeader(u)) {
    return [
      ['', [
        { href: '/home', label: 'Home', icon: 'home', m: ['/home'] },
        { href: '/chat', label: 'Chats', icon: 'chat', m: ['/chat'], badge: unreadChatCount() },
        { href: '/contact-rep', label: 'Class Representative', icon: 'crown', m: ['/contact-rep'] },
      ]],
      ['Academics', [
        { href: '/academics', label: 'Resources', icon: 'book', m: ['/academics', '/resources', '/resource'] },
        { href: '/assignments', label: 'Assignments', icon: 'clipboard', m: ['/assignments'] },
        { href: '/announcements', label: 'Announcements', icon: 'megaphone', m: ['/announcements'] },
        { href: '/questions', label: 'Questions', icon: 'help', m: ['/questions'] },
        { href: '/answers', label: 'Answers', icon: 'reply', m: ['/answers'] },
        { href: '/timetable', label: 'Timetable', icon: 'calendar', m: ['/timetable'] },
        { href: '/info', label: 'Class Info', icon: 'info', m: ['/info'] },
      ]],
      ['You', [
        { href: '/notifications', label: 'Notifications', icon: 'bell', m: ['/notifications'], badge: unreadCount() },
        { href: '/vip', label: 'VIP membership', icon: 'gem', m: ['/vip'] },
        { href: '/account', label: 'Account', icon: 'user', m: ['/account'] },
      ]],
    ];
  }
  const L = (href, label, icon, perm, extra = {}) => ({ href, label, icon, perm, m: [href], ...extra });
  return [
    ['Overview', [L('/leader', 'Dashboard', 'grid', null, { m: [], exact: ['/leader'] })]],
    ['Community', [
      L('/leader/applications', 'Applications', 'users', 'applications', { badge: pendingCount() }),
      L('/leader/members', 'Members', 'users', 'members'),
      L('/leader/team', 'Leadership team', 'crown', null),
    ]],
    ['Academics', [
      L('/academics', 'Resources', 'book', 'resources', { m: ['/academics', '/resources', '/resource', '/timetable', '/info'] }),
      L('/questions', 'Questions', 'help', 'questions'),
      L('/answers', 'Answers', 'reply', 'answers'),
      L('/assignments', 'Assignments', 'clipboard', 'assignments'),
      L('/announcements', 'Announcements', 'megaphone', 'announcements'),
    ]],
    ['Communication', [
      L('/leader/inbox', 'Direct inbox', 'inbox', 'inbox', { badge: dmUnreadForLeader() }),
      L('/chat', 'Chats and groups', 'chat', null, { badge: unreadChatCount() }),
      L('/leader/moderation', 'Chat moderation', 'shield', 'moderation'),
      L('/leader/lounge', 'Leaders only', 'lock', null),
    ]],
    ['Manage', [
      ...(isAdmin(u) ? [L('/leader/platform', 'Platform console', 'shield', 'platform')] : []),
      L('/leader/settings', 'Community settings', 'sliders', 'settings'),
      L('/notifications', 'Notifications', 'bell', null, { badge: unreadCount() }),
      L('/vip', 'VIP membership', 'gem', null),
      L('/account', 'Account', 'user', null),
    ]],
  ];
}

export function shell(view, inner, path) {
  const u = me();
  const tabs = isLeader(u) ? leaderTabs() : studentTabs();
  const showBottom = view.nav !== 'none';
  const c = communityOf(u);
  const side = sideItems(u)
    .map(([sec, items]) => `${sec ? `<div class="side-sec">${sec}</div>` : ''}${items
      .map((it) => {
        const locked = it.perm && !can(it.perm);
        return `<a class="side-link ${on(it, path) ? 'on' : ''} ${locked ? 'locked' : ''}" ${locked ? 'data-a="locked" href="#' + path + '"' : `href="#${it.href}"`}>${ic(locked ? 'lock' : it.icon, 19)}<span>${it.label}</span>${it.badge ? `<span class="dot">${it.badge}</span>` : ''}</a>`;
      })
      .join('')}`)
    .join('');
  return `<div class="shell ${u && (u.isAdmin || u.vipLifetime || Number(u.vipUntil || 0) > Date.now() ) ? `vip-experience vip-${u.vipStyle || 'aurora'}` : ''}">
    <aside class="side">${logoFull(34, true)}${side}
      <button type="button" class="side-user ${vipUserClass(u)}" data-a="profile-menu" aria-label="Profile and settings">${avatar(u.username, 38)}<div class="grow"><b>${usernameHTML(u)}</b><span>${isLeader(u) ? esc(positionOf(u)) : 'Student'}${c ? ' · ' + c.level + 'L' : ''}</span></div></button></aside>
    <main class="main" id="main">${S.sandbox ? `<div class="mode-banner" role="status">${ic('info', 18)}<span>Example mode: sample data, nothing is saved.</span><button class="btn sm" data-a="exit-example">Exit example</button></div>` : ''}${vipReminder(u)}${u?.isAdmin && c && !managerNoticeHidden(u) ? `<div class="mode-banner manager-banner" role="status">${ic('shield', 18)}<span>Managing <b>${esc(c.school)} · ${esc(c.dept)} ${c.level}L</b> as platform manager.</span><button class="btn sm" data-a="admin-switch">Switch community</button><button type="button" class="icon-btn sm" data-a="dismiss-manager-banner" aria-label="Dismiss management notice" title="Dismiss">${ic('close', 16)}</button></div>` : ''}<div class="screen ${view.flush ? 'flush' : ''}">${inner}</div></main>
    ${showBottom ? `<nav class="bottom" aria-label="Primary">${tabs
      .map((t) => `<a class="${on(t, path) ? 'on' : ''}" href="#${t.href}"><span class="ni">${ic(t.icon, 22)}</span><span>${t.label}</span>${t.badge ? `<span class="dot">${t.badge}</span>` : ''}</a>`)
      .join('')}</nav>` : ''}
  </div>`;
}
