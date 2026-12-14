// Notification centre and account settings.
import { ic } from '../core/icons.js';
import { esc, ago } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { showRecoveryCode } from './public.js';
import { header, empty, openForm, openSheet, confirmDialog, toast, registerActions, badge, avatar, usernameHTML, isVip, vipStyleOf, vipUserClass } from '../core/ui.js';
import { themePicker } from '../core/theme.js';
import { installButton, isInstalled, enablePushNotifications, pushSupported, pushPermission } from '../core/pwa.js';
import { registerForms, registerChanges } from '../core/events.js';
import { saveState } from '../core/storage.js';
import { S, me, NOTIF_CATS, isLeader, positionOf, communityOf, communityName, logout } from '../core/store.js';
import { setRecovery, signOutAccount, deleteAccount, updateRemoteUsername, updateRemotePrefs, joinCommunity, updateVipStyle, startVipPayment } from '../core/auth.js';

const ICONS = { assignment: ['clipboard', 'gr'], announcement: ['megaphone', 'or'], timetable: ['calendar', ''], resource: ['book', ''], question: ['help', ''], answer: ['reply', 'or'], dm: ['chat', ''], mention: ['at', 'or'], application: ['users', 'or'], info: ['info', ''] };
const TABS = [['all', 'All'], ['assignments', 'Assignments'], ['announcements', 'Announcements'], ['academics', 'Academics'], ['messages', 'Messages'], ['updates', 'Updates']];
let tab = 'all', onlyUnread = false;

export const notifications = {
  render() {
    const all = S.notifs[me().id] || [];
    const l = all.filter((n) => (tab === 'all' || (NOTIF_CATS[n.type] || 'updates') === tab) && (!onlyUnread || !n.read));
    const unread = all.filter((n) => !n.read).length;
    return `${header({ title: 'Notifications', sub: unread ? `${unread} unread` : 'All caught up', actions: `<button class="btn ghost sm" data-a="n-unread">${onlyUnread ? 'Show all' : 'Unread only'}</button>${unread ? `<button class="btn outline sm" data-a="n-readall">Mark all read</button>` : ''}<a class="icon-btn" href="#/account" aria-label="Notification preferences">${ic('sliders', 20)}</a>` })}
    <div class="tabs">${TABS.map(([k, t]) => `<button class="tab ${tab === k ? 'on' : ''}" data-a="n-tab" data-t="${k}">${t}</button>`).join('')}</div>
    ${l.length ? `<div class="list">${l.map((n) => { const [i, c] = ICONS[n.type] || ['bell', '']; return `<button class="notif ${n.read ? '' : 'unread'}" data-a="n-open" data-id="${n.id}"><span class="li-ic ${c}">${ic(i, 20)}</span><span class="li-t"><b>${esc(n.title)}</b><small>${esc(n.body)}</small></span><span class="li-end" style="flex-direction:column;align-items:flex-end;gap:6px">${ago(n.ts)}${n.read ? '' : '<i class="unread-dot" style="margin:0"></i>'}</span></button>`; }).join('')}</div>` : empty({ icon: 'bell', title: onlyUnread ? 'No unread notifications' : 'No notifications here', text: 'New assignments, announcements, resources and messages will show up here.' })}`;
  },
};
registerActions({
  'n-tab': (el) => { tab = el.dataset.t; rerender(); },
  'n-unread': () => { onlyUnread = !onlyUnread; rerender(); },
  'n-readall': () => { (S.notifs[me().id] || []).forEach((n) => (n.read = true)); void saveState(); toast('All marked as read.', 'ok'); rerender(); },
  'n-open': (el) => {
    const n = (S.notifs[me().id] || []).find((x) => x.id === el.dataset.id);
    if (!n) return; n.read = true; void saveState();
    go(n.route || (isLeader() ? '/leader' : '/home'));
  },
});

/* ---------- account ---------- */
const PREFS = [['assignments', 'Assignments', 'New assignments and deadlines'], ['announcements', 'Announcements', 'Notices from leaders'], ['academics', 'Academics', 'Resources, questions, answers, timetable'], ['messages', 'Messages', 'Private messages and inbox'], ['updates', 'Updates', 'Leader applications and community news']];

export const account = {
  render() {
    const u = me(), c = communityOf(u), lead = isLeader(u);
    const vipOn = isVip(u);
    const forever = u.isAdmin || u.vipLifetime;
    return `${header({ title: 'Account', sub: 'Profile, membership and settings' })}
    <div class="profile-card ${vipUserClass(u)}">${avatar(u.username, 64)}<div class="grow"><b class="nm wrap-any">${usernameHTML(u)}</b><br><small class="muted leader-position">${lead ? esc(positionOf(u)) : 'Student'}</small>${u.founding ? `<div style="margin-top:6px">${badge('Founding Leader', 'dark')}</div>` : ''}</div><button class="btn outline sm" data-a="acc-name">${ic('edit', 14)} Edit</button></div>
    <div class="card"><div class="kv"><span>Username</span><span>${usernameHTML(u)}</span></div><div class="kv"><span>Account type</span><span>${u.isAdmin ? 'Platform administrator' : lead ? 'Leader' : 'Student'}</span></div><div class="kv"><span>School</span><span>${esc(u.school)}</span></div><div class="kv"><span>Department</span><span>${esc(u.dept)}</span></div><div class="kv"><span>Level</span><span>${u.level} Level</span></div><div class="kv"><span>Community</span><span>${esc(communityName(c))}</span></div>
      ${lead ? `<div class="kv"><span>Leadership position</span><span>${esc(positionOf(u))}</span></div><div class="kv"><span>Status</span><span>${u.bootstrapLeader ? 'Class representative' : u.founding ? 'Founding Leader' : 'Approved leader'}</span></div>` : ''}
      ${lead ? `<p class="muted" style="font-size:12.5px;margin-top:8px">Leaders are tied to the community they lead, so school, department and level can't be changed here.</p>` : `<div class="rowbtns"><button class="btn outline sm" data-a="acc-class">${ic('users', 16)} Change class</button></div>`}</div>
    <div class="sec-h"><h2>CLASS CONNECT VIP</h2><a href="#/vip">Membership &amp; checkout →</a></div>
    <div class="vip-card ${vipOn ? `vip-active vip-${vipStyleOf(u)}` : 'vip-upsell vip-aurora'}">
      <div class="vip-card-top"><div><span class="vip-overline">${vipOn ? 'VIP MEMBER' : 'VIP MEMBERSHIP'}</span><h3>${vipOn ? (forever ? 'Your VIP is active for life' : 'Your VIP is active') : 'Stand out in every conversation'}</h3><p>${vipOn ? (forever ? 'Lifetime VIP access' + (u.isAdmin ? ' · Founding administrator privilege' : '') : `Active until ${new Date(u.vipUntil).toLocaleDateString()}`) : 'A decorative username, an insignia, anonymous posting with Ghost Mode, and a distinctive message container that everyone in your class can see.'}</p></div><span class="vip-emblem vip-emblem-text">VIP</span></div>
      <div class="vip-benefits"><span>${ic('check', 16)} Decorative username and VIP insignia, visible to everyone</span><span>${ic('check', 16)} Distinctive container around your messages in every chat</span><span>${ic('check', 16)} Edit your sent text messages and pin your own messages</span><span>${ic('check', 16)} Post anonymously in General Chat with Ghost Mode</span></div>
      ${vipOn ? (forever ? `<div class="vip-active-note">Lifetime VIP access · no payment or renewal required</div>` : `<div class="vip-active-note">VIP membership active · you can extend it anytime</div><div class="vip-prices" style="margin-top:10px"><button class="btn orange" data-a="vip-buy" data-plan="monthly">Extend monthly · ₦1,000</button><button class="btn outline" data-a="vip-buy" data-plan="yearly">Extend yearly · ₦10,000 <span class="save-chip">Save 16.7%</span></button></div>`) : `<div class="vip-prices"><button class="btn orange" data-a="vip-buy" data-plan="monthly">Monthly · ₦1,000</button><button class="btn outline" data-a="vip-buy" data-plan="yearly">Yearly · ₦10,000 <span class="save-chip">Save 16.7%</span></button></div><a class="vip-see" href="#/vip">See the looks and message examples →</a>`}
      ${vipOn ? `<label class="field vip-style-field"><span>Choose your VIP look</span><select data-change="vip-style" aria-label="Choose your VIP look"><option value="aurora" ${vipStyleOf(u)==='aurora'?'selected':''}>Aurora · sea-glass</option><option value="royal" ${vipStyleOf(u)==='royal'?'selected':''}>Royal · amethyst and gold</option><option value="ember" ${vipStyleOf(u)==='ember'?'selected':''}>Ember · sunset copper</option><option value="starlight" ${vipStyleOf(u)==='starlight'?'selected':''}>Starlight · celestial blue</option></select><small class="vip-style-status">Saved to your account. Everyone sees your look on your name and messages.</small></label>` : '<small class="vip-footnote">Payments are processed securely by Paystack. VIP activates after server-side payment verification.</small>'}
    </div>
    <div class="sec-h"><h2>Account recovery</h2></div>
    <div class="card"><div class="row"><span class="li-ic ${u.hasRecovery ? 'gr' : 'or'}">${ic(u.hasRecovery ? 'check' : 'key', 20)}</span><span class="li-t grow"><b>${u.hasRecovery ? 'Recovery is set up' : 'Add an email and recovery code'}</b><small>${u.hasRecovery ? 'You can reset your password with your email and recovery code. Making a new code replaces the old one.' : 'Without it, a forgotten password cannot be recovered. One email can only be used on one account.'}</small></span><button class="btn outline sm" data-a="acc-recovery">${u.hasRecovery ? 'New code' : 'Set up'}</button></div></div>
    <div class="sec-h"><h2>Notification preferences</h2></div>
    <div class="card">${PREFS.map(([k, t, s]) => `<label class="switch-row"><span><b>${t}</b><small>${s}</small></span><input type="checkbox" class="switch" data-a="pref" data-k="${k}" ${u.prefs[k] !== false ? 'checked' : ''}></label>`).join('')}</div>
    <div class="card" style="margin-top:12px"><div class="row"><span class="li-ic or">${ic('bell', 20)}</span><span class="li-t grow"><b>Push notifications</b><small>${pushPermission() === 'granted' ? 'Enabled on this device for new messages and group updates.' : 'Get an alert even when CLASS CONNECT is closed.'}</small></span>${pushSupported() ? `<button class="btn ${pushPermission() === 'granted' ? 'outline' : 'orange'} sm" data-a="push-enable">${pushPermission() === 'granted' ? 'Refresh' : 'Enable'}</button>` : '<small class="muted">Not supported</small>'}</div></div>
    <div class="sec-h"><h2>Appearance</h2></div><div class="card">${themePicker()}<p class="muted" style="font-size:12.5px;margin-top:8px">System follows your phone's light or dark setting.</p></div>
    <div class="sec-h"><h2>Install app</h2></div><div class="card"><div class="row"><span class="li-ic or">${ic('phone', 20)}</span><span class="li-t grow"><b>${isInstalled() ? 'Installed' : 'Install on this device'}</b><small>${isInstalled() ? 'CLASS CONNECT is installed on this device.' : 'Tap Install App for your browser’s install prompt when available.'}</small></span>${installButton('btn orange sm')}</div></div>
    <div class="sec-h"><h2>Complaints &amp; suggestions</h2></div>
    <div class="card feedback-card"><div class="contact-card"><span class="li-ic or">${ic('message-square', 20)}</span><div class="li-t"><b>Help us improve CLASS CONNECT</b><small>Report a problem, make a complaint or suggest a feature. You can also email <a href="mailto:priestleyayeni@gmail.com">priestleyayeni@gmail.com</a> directly.</small></div></div><label class="field"><span>Your message</span><textarea id="cc-feedback-message" rows="4" maxlength="3000" placeholder="Tell us what happened or what you would like us to improve…"></textarea></label><button class="btn orange block" type="button" data-a="send-feedback">Send feedback to Priestley</button><small class="muted" style="display:block;margin-top:8px">The founding administrator, aypriestley, manages the platform and can add or remove content and accounts when needed.</small></div>
    <div class="sec-h"><h2>Your data</h2></div><div class="card"><p class="muted" style="font-size:13.5px">${S.sandbox ? 'You are viewing the example. Nothing here is saved.' : 'Your account and shared class content are stored securely. This device keeps a temporary cache so the app can reopen more smoothly. Platform administrator aypriestley can review chats across schools for platform safety and moderation, and can remove accounts that violate platform rules.'}</p></div>
    <div class="stack" style="margin-top:6px"><a class="btn ghost block" href="#/privacy">Privacy Policy</a><button class="btn outline block" data-a="logout">${ic('logout', 18)} Log out</button><button class="btn danger-o block" data-a="acc-delete">${ic('trash', 18)} Delete account</button></div>`;
  },
};

registerChanges({ 'vip-style': async (el) => {
  const savedStyle = vipStyleOf(me());
  el.disabled = true;
  try { await updateVipStyle(el.value); toast('Your VIP look is saved. Everyone now sees it on your name and messages.', 'ok'); rerender(); }
  catch (e) { el.value = savedStyle; toast(e.message || 'Could not update VIP look.', 'err'); }
  finally { if (el.isConnected) el.disabled = false; }
} });

registerActions({
  'send-feedback': (el) => { const message = document.querySelector('#cc-feedback-message')?.value?.trim() || ''; if (!message) { toast('Write your complaint or suggestion first.', 'err'); return; } const subject = encodeURIComponent('CLASS CONNECT — Complaint / Improvement Suggestion'); const body = encodeURIComponent(message + '\n\nUsername: ' + (me()?.username || 'Not signed in')); location.href = `mailto:priestleyayeni@gmail.com?subject=${subject}&body=${body}`; },
  'vip-buy': async (el) => { try { const url = await startVipPayment(el.dataset.plan); if (url) location.href = url; } catch (e) { toast(e.message || 'Could not start Paystack checkout.', 'err'); } },
  pref: async (el) => { if (S.sandbox) { me().prefs[el.dataset.k] = el.checked; return; } const previous = me().prefs[el.dataset.k]; me().prefs[el.dataset.k] = el.checked; try { await updateRemotePrefs(me().prefs); toast(`${el.checked ? 'Enabled' : 'Muted'} ${el.dataset.k} notifications.`, 'ok'); } catch (e) { me().prefs[el.dataset.k] = previous; el.checked = previous; toast(e.message || 'Could not save preference.', 'err'); } },
  'push-enable': async (el) => { el.disabled = true; try { await enablePushNotifications(); toast('Push notifications enabled on this device.', 'ok'); rerender(); } catch (e) { toast(e.message || 'Could not enable push notifications.', 'err'); } finally { if (el.isConnected) el.disabled = false; } },
  logout: async () => { if (await confirmDialog({ title: 'Log out?', message: 'You can log back in with your username and password.', confirmLabel: 'Log out' })) { try { await signOutAccount(); logout(); go('/', { replace: true }); } catch (e) { toast(e.message || 'Could not log out.', 'err'); } } },
  'acc-recovery': () => openForm({
    title: 'Account recovery', intro: 'Enter your email and your current password. You will get a one-time recovery code to keep safe.', submitLabel: 'Continue',
    fields: [{ name: 'email', label: 'Email', type: 'email', required: true, max: 120 }, { name: 'password', label: 'Current password', type: 'password', required: true, max: 100 }],
    onSubmit: async (v) => {
      try { const code = await setRecovery(v.email, v.password); rerender(); setTimeout(() => showRecoveryCode(code), 150); }
      catch (e) { return { password: e.message || 'Could not set up recovery.' }; }
    },
  }),
  'acc-name': () => openForm({
    title: 'Edit username', submitLabel: 'Save', values: { username: me().username },
    fields: [{ name: 'username', label: 'Username', required: true, max: 20 }],
    onSubmit: async (v) => {
      if (!/^[A-Za-z0-9]{3,20}$/.test(v.username)) return { username: 'Use 3–20 letters and numbers only.' };
      if (S.users.some((x) => x.id !== me().id && x.username.toLowerCase() === v.username.toLowerCase())) return { username: 'Someone in your class already uses that username.' };
      try { await updateRemoteUsername(v.username); me().username = v.username; toast('Username updated.', 'ok'); rerender(); } catch (e) { return { username: e.message || 'Could not update username.' }; }
    },
  }),
  'acc-class': () => {
    const u = me();
    const list = S.communities.filter((c) => c.status === 'published' && c.id !== u.communityId);
    if (!list.length) return toast('There are no other communities to move to yet.');
    openForm({
      title: 'Change class', intro: 'You can only move to a community that a leader has already created and published.', submitLabel: 'Move',
      fields: [{ name: 'cid', label: 'Community', type: 'select', options: list.map((c) => ({ value: c.id, label: `${c.school} · ${c.dept} ${c.level}L` })) }],
      onSubmit: async (v) => { const c = S.communities.find((x) => x.id === v.cid); try { await joinCommunity(c.id); toast(`Moved to ${communityName(c)}.`, 'ok'); go('/home'); } catch (e) { return { cid: e.message || 'Could not change community.' }; } },
    });
  },
  'profile-menu': () => {
    const u = me();
    const s = openSheet(`<div class="sheet-h"><div class="row ${vipUserClass(u)}">${avatar(u.username, 44)}<div><b>${usernameHTML(u)}</b><br><small class="muted">${isLeader(u) ? esc(positionOf(u)) : 'Student'} · ${esc(communityName(communityOf(u)))}</small></div></div><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <h4 style="margin:6px 0 8px">Theme</h4>${themePicker()}
      <div class="menu-list" style="margin-top:12px"><a class="menu-link" href="#/account" data-sheet-close>${ic('user', 20)}Account settings</a><a class="menu-link" href="#/privacy" data-sheet-close>Privacy Policy</a><a class="menu-link" href="#/vip" data-sheet-close>${ic('gem', 20)}VIP membership</a>${isInstalled() ? '' : `<button data-pwa data-a="pwa-install">${ic('download', 20)}Install app</button>`}<button class="danger" data-a="logout">${ic('logout', 20)}Log out</button></div>`);
    s.el.addEventListener('click', (e) => { if (e.target.closest('[data-a="pwa-install"],[data-a="logout"]')) s.close(); });
  },
  'acc-delete': async (el) => {
    if (!(await confirmDialog({ title: 'Delete your account?', message: 'This permanently removes your account from CLASS CONNECT. You will be logged out and can register again with a new account.', confirmLabel: 'Delete account' }))) return;
    const label = el.textContent; el.disabled = true; el.setAttribute('aria-busy', 'true'); el.textContent = 'Deleting account…';
    try { await deleteAccount(); logout(); go('/', { replace: true }); toast('Your account has been deleted.', 'ok'); } catch (e) { if (el.isConnected) { el.disabled = false; el.removeAttribute('aria-busy'); el.textContent = label; } toast(e.message || 'Could not delete your account.', 'err'); }
  },
});
