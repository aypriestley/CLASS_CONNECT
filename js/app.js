// CLASS CONNECT — app entry: route table, access guards, rendering.
import { setRoutes, start, go, match, here, rerender } from './core/router.js';
import { shell } from './core/shell.js';
import { ic } from './core/icons.js';
import { header, empty, registerActions, toast, closeAllSheets } from './core/ui.js';
import './core/events.js';
import { S, me, isLeader, isPending, can, communityOf, subscribe, unreadCount } from './core/store.js';
import { dmUnreadForLeader } from './core/dmstate.js';
import { clearBlobCache, loadState, startAutosave } from './core/storage.js';
import { initTheme } from './core/theme.js';
import { initPwa } from './core/pwa.js';
import { loadConfig, remoteOn } from './core/config.js';
import { initAuth, verifyVipPayment } from './core/auth.js';
import { exitExample } from './core/sandbox.js';
import * as pub from './views/public.js';
import { setup } from './views/setup.js';
import { home } from './views/home.js';
import * as msg from './views/chat.js';
import * as ac from './views/academics.js';
import * as an from './views/announcements.js';
import { assignments } from './views/assignments.js';
import * as qa from './views/qa.js';
import * as nt from './views/account.js';
import * as ld from './views/leader.js';
import { vip as vipView } from './views/vip.js';

let paymentNotice = null;
// Restore the signed-in account from the secure server cookie before rendering routes.
async function boot() {
  await loadConfig();
  if (remoteOn()) clearBlobCache(); // remove any legacy on-device copies when private cloud files are enabled
  await initAuth();
  const paystackReference = new URLSearchParams(location.search).get('reference');
  if (paystackReference && location.search.includes('paystack_callback')) {
    try { await verifyVipPayment(paystackReference); history.replaceState(null, '', location.pathname); location.hash = '/vip'; paymentNotice = { ok: true, text: 'Payment verified. Your VIP membership is active.' }; }
    catch (error) { history.replaceState(null, '', location.pathname); location.hash = '/vip'; paymentNotice = { ok: false, text: error.message || 'We could not verify that payment yet. If you were charged, VIP will activate automatically once Paystack confirms it.' }; }
  }
  await loadState(); // loads the shared class records from Supabase
  initTheme();
  initPwa();
  // Supabase is the shared class-data source; local storage is only an offline cache.
  startAutosave();
}

// [pattern, view, access]  access: 'public' | 'auth' | 'student' | 'leader'
setRoutes([
  ['/', pub.landing, 'public'], ['/account-type', pub.accountType, 'public'], ['/register/student', pub.registerStudent, 'public'],
  ['/register/leader', pub.registerLeader, 'public'], ['/login', pub.loginView, 'public'], ['/forgot', pub.forgot, 'public'], ['/join/:code', pub.joinByCode, 'public'], ['/directory', pub.directory, 'any'],
  ['/status', pub.status, 'applicant'], ['/setup', setup, 'founder'],
  ['/home', home, 'student'], ['/contact-rep', msg.contactRep, 'student'],
  ['/chat', msg.chatHub, 'member'], ['/chat/general', msg.chat, 'member'], ['/chat/g/:id', msg.groupChat, 'member'],
  ['/academics', ac.academics, 'member'], ['/resources/:id', ac.category, 'member'], ['/timetable', ac.timetable, 'member'], ['/info', ac.info, 'member'],
  ['/announcements', an.announcements, 'member'], ['/announcements/:id', an.announcement, 'member'],
  ['/assignments', assignments, 'member'],
  ['/questions', qa.questions, 'member'], ['/questions/:id', qa.question, 'member'], ['/answers', qa.answers, 'member'], ['/answers/:id', qa.answerPage, 'member'],
  ['/notifications', nt.notifications, 'member'], ['/account', nt.account, 'member'], ['/vip', vipView, 'member'],
  ['/leader', ld.dashboard, 'leader'], ['/leader/platform', ld.platformAdmin, 'leader'], ['/leader/applications', ld.applications, 'leader'], ['/leader/members', ld.members, 'leader'], ['/leader/team', ld.team, 'leader'],
  ['/leader/settings', ld.settings, 'leader'], ['/leader/inbox', msg.inbox, 'leader'], ['/leader/inbox/:id', msg.inboxThread, 'leader'],
  ['/leader/lounge', msg.lounge, 'leader'], ['/leader/moderation', msg.moderation, 'leader'],
]);

const app = document.getElementById('app');

const denied = (text) => `${header({ title: 'Access restricted', back: isLeader() ? '/leader' : '/home' })}${empty({ icon: 'lock', title: 'You do not have access', text })}`;

/** Decides where the signed-in state is allowed to be. Returns a redirect path or null. */
function guard(path, route) {
  const u = me();
  const a = route.access;
  if (a === 'any') return null;
  if (!u) return a === 'public' ? null : '/';
  if (u.role === 'leader' && u.status !== 'active') return path === '/status' ? null : '/status';
  const c = communityOf(u);
  if (u.role === 'leader' && c?.status === 'setup' && !u.isAdmin) return path === '/setup' ? null : '/setup';
  if (a === 'public') return u.role === 'leader' ? '/leader' : '/home';
  if (a === 'applicant') return u.role === 'leader' ? '/leader' : '/home';
  if (a === 'founder') return u.founding && c?.status === 'setup' ? null : '/leader';
  if (a === 'student') return isLeader(u) ? (path === '/contact-rep' ? '/leader/inbox' : '/leader') : null;
  if (a === 'leader') return isLeader(u) ? null : '/home';
  return null;
}

function render() {
  closeAllSheets();
  const path = here();
  const m = match(path);
  if (!m) { app.innerHTML = `<div class="plain"><div class="plain-in">${empty({ icon: 'alert', title: 'Page not found', text: 'That screen does not exist.', action: '<a class="btn primary" href="#/">Go home</a>' })}</div></div>`; return; }
  const redirect = guard(path, m.route);
  if (redirect) return go(redirect, { replace: true });
  const view = m.route.view;
  if (view.perm && !can(view.perm)) {
    app.innerHTML = shell({}, denied('Ask the Founding Leader to grant you this permission in the Leadership team.'), path);
    return;
  }
  const html = view.render(m.params);
  if (view.shell === 'plain') app.innerHTML = html;
  else app.innerHTML = shell(view, html, path);
  const root = app.querySelector('.screen') || app;
  if (!arguments[0]) { const t = app.querySelector('.screen') || app.firstElementChild; t?.classList.add('page-enter'); setTimeout(() => t?.classList.remove('page-enter'), 900); }
  view.mount?.(root, m.params);
  if (!arguments[0]) document.getElementById('main')?.scrollTo(0, 0);
}

function updateBadge(anchor, count) {
  let badge = anchor.querySelector('.dot');
  if (!count) { badge?.remove(); return; }
  if (!badge) { badge = document.createElement('span'); badge.className = 'dot'; anchor.appendChild(badge); }
  badge.textContent = String(count);
}
let pendingLiveRender = false;
function renderLiveStateWhenSafe() {
  const active = document.activeElement;
  if (active?.matches('input,textarea,select')) { pendingLiveRender = true; return; }
  pendingLiveRender = false;
  rerender();
}
document.addEventListener('focusout', () => {
  if (pendingLiveRender) setTimeout(() => { if (pendingLiveRender) renderLiveStateWhenSafe(); }, 0);
});
subscribe(() => {
  document.querySelectorAll('.side-link[href="#/notifications"], .bottom a[href="#/notifications"]').forEach((el) => updateBadge(el, unreadCount()));
  if (isLeader()) document.querySelectorAll('.side-link[href="#/leader/inbox"], .bottom a[href="#/leader/inbox"]').forEach((el) => updateBadge(el, dmUnreadForLeader()));
  if (here() === '/home' || here() === '/notifications' || here() === '/leader/inbox') {
    renderLiveStateWhenSafe();
  }
});

registerActions({ 'exit-example': () => { exitExample(); go('/', { replace: true }); },
  'dismiss-manager-banner': () => { try { sessionStorage.setItem(`cc_hide_manager_banner:${me()?.id || ''}`, '1'); } catch {} rerender(); },
  locked: () => toast("You don't have permission for that. Ask the Founding Leader.", 'err') });
boot().then(() => { start((rerender) => render.call(null, rerender), () => me() ? '/home' : '/'); if (paymentNotice) toast(paymentNotice.text, paymentNotice.ok ? 'ok' : 'err'); }).catch((error) => {
  const node = document.getElementById('app');
  if (node) node.innerHTML = `<div class="plain"><div class="plain-in"><h1 class="page-t">CLASS CONNECT could not start</h1><p class="page-s">${String(error?.message || 'A startup error occurred.').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</p></div></div>`;
});
