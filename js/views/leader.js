// Leaders' dashboard: overview, applications, members, leadership team + permissions, community settings.
import { ic } from '../core/icons.js';
import { esc, ago, fmtDate, uid } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { header, empty, searchBox, openForm, openSheet, confirmDialog, toast, registerActions, badge, avatar, usernameHTML, vipUserClass } from '../core/ui.js';
import { S, PERMS, levelsInDept, me, communityOf, cdata, can, isFounder, positionOf, membersOf, userById, communityName, notify, isAdmin } from '../core/store.js';
import { dmUnreadForLeader } from '../core/dmstate.js';
import { reviewLeaderApplication, adminEnterCommunity, getInviteCode } from '../core/auth.js';
import { installBanner } from '../core/pwa.js';
import { themeToggle } from '../core/theme.js';

const pendingList = () => S.users.filter((u) => u.communityId === me().communityId && u.role === 'leader' && u.status === 'pending');
const leaders = () => S.users.filter((u) => u.communityId === me().communityId && u.role === 'leader' && u.status === 'active');

const appRow = (u, act) => `<div class="li ${vipUserClass(u)}" style="flex-wrap:wrap">${avatar(u.username, 44)}<span class="li-t"><b>${usernameHTML(u)}</b><small>${esc(positionOf(u))} · ${u.level} Level</small><small>Applied ${ago(u.appliedAt || Date.now())}</small></span>
  ${act ? `<span class="row"><button class="btn ok sm" data-a="app-ok" data-id="${u.id}">Approve</button><button class="btn danger-o sm" data-a="app-no" data-id="${u.id}">Reject</button></span>` : ''}</div>`;

export const dashboard = {
  render() {
    const u = me(), c = communityOf(), d = cdata();
    const pend = pendingList();
    const tiles = [
      ...(isAdmin(u) ? [['/leader/platform', 'shield', 'Platform Console', null]] : []),
      ['/academics', 'book', 'Resources', 'resources'], ['/questions', 'help', 'Questions', 'questions'], ['/answers', 'reply', 'Answers', 'answers'],
      ['/assignments', 'clipboard', 'Assignments', 'assignments'], ['/announcements', 'megaphone', 'Announcements', 'announcements'], ['/leader/inbox', 'inbox', 'Inbox', 'inbox'],
      ['/leader/moderation', 'shield', 'Chat moderation', 'moderation'], ['/leader/lounge', 'lock', 'Leaders only', null], ['/leader/settings', 'sliders', 'Settings', 'settings'],
    ];
    return `${header({ title: 'Department Overview', sub: `${c.school} · ${communityName(c)}`, actions: themeToggle() + `<button class="avatar-btn" data-a="profile-menu" aria-label="Profile and settings">${avatar(u.username, 38)}</button>` })}
    ${installBanner()}
    <div class="stat-grid"><div class="stat"><span class="li-ic">${ic('users', 22)}</span><div><b>${membersOf(c.id).length}</b><small>Members</small></div></div><div class="stat"><span class="li-ic gr">${ic('book', 22)}</span><div><b>${d.resources.length}</b><small>Resources</small></div></div>
    <div class="stat"><span class="li-ic or">${ic('clipboard', 22)}</span><div><b>${d.assignments.length}</b><small>Assignments</small></div></div><div class="stat"><span class="li-ic rd">${ic('inbox', 22)}</span><div><b>${dmUnreadForLeader()}</b><small>Unread chats</small></div></div></div>
    <div class="two-col" style="margin-top:6px"><div>
      <div class="sec-h"><h2>Pending Leader Applications</h2><a href="#/leader/applications">View All →</a></div>
      ${pend.length ? `<div class="list">${pend.slice(0, 3).map((p) => appRow(p, can('applications'))).join('')}</div>${can('applications') ? '' : `<p class="muted" style="font-size:12.5px;margin-top:6px">You can see applications but can't decide on them.</p>`}` : empty({ icon: 'users', title: 'No pending applications', text: 'Other leaders who apply to this community will appear here.' })}
      <div class="sec-h"><h2>Invite your class</h2></div>
      <div class="card"><div class="row"><span class="li-ic or">${ic('globe', 20)}</span><span class="li-t grow"><b>Invite link and code</b><small>Share it so classmates land straight in this community.</small></span><button class="btn orange sm" data-a="invite-share">Share invite</button></div></div>
      <div class="sec-h"><h2>Manage</h2></div>
      <div class="tiles" style="margin-top:0;grid-template-columns:repeat(3,1fr)">${tiles.map(([h, i, t, p], n) => { const ok = !p || can(p); const tone = ['t-teal', 't-sky', 't-coral', 't-amber', 't-mint', 't-rose'][n % 6]; return ok ? `<a class="tile" href="#${h}"><span class="tile-ic ${tone}">${ic(i, 24)}</span><span>${t}</span></a>` : `<button class="tile locked" data-a="locked"><span class="tile-ic">${ic('lock', 22)}</span><span>${t}</span></button>`; }).join('')}</div>
      </div><div><div class="sec-h"><h2>Leadership Team</h2><a href="#/leader/team">Manage →</a></div><div class="list">${leaders().map((l) => `<div class="li ${vipUserClass(l)}">${avatar(l.username, 40)}<span class="li-t"><b>${usernameHTML(l)}</b><small>${esc(positionOf(l))}</small></span>${l.founding ? badge('Founding', 'dark') : ''}</div>`).join('')}</div></div></div>`;
  },
};

export const applications = {
  perm: 'applications',
  render() {
    const pend = pendingList();
    const rej = S.users.filter((u) => u.communityId === me().communityId && u.role === 'leader' && u.status === 'rejected');
    return `${header({ title: 'Leader applications', sub: 'Pending leaders have no admin access until approved', back: '/leader' })}
    ${pend.length ? `<div class="list">${pend.map((p) => appRow(p, true)).join('')}</div>` : empty({ icon: 'users', title: 'No pending applications', text: 'When another leader applies to this community, you will review them here.' })}
    ${rej.length ? `<div class="sec-h"><h2>Rejected</h2></div><div class="list">${rej.map((p) => `<div class="li ${vipUserClass(p)}">${avatar(p.username, 40)}<span class="li-t"><b>${usernameHTML(p)}</b><small>${esc(positionOf(p))}</small></span>${badge('Rejected', 'rd')}</div>`).join('')}</div>` : ''}`;
  },
};

export const team = {
  render() {
    const f = isFounder();
    const ls = leaders();
    return `${header({ title: 'Leadership team', sub: f ? 'Assign what each leader can do' : 'Approved leaders', back: '/leader' })}
    ${f ? '' : `<div class="banner">${ic('lock', 20)}<span>Only the Founding Leader can change permissions.</span></div>`}
    <div class="list">${ls.map((l) => { const n = l.founding ? PERMS.length : PERMS.filter((p) => l.perms?.[p.k]).length; return `<div class="li ${vipUserClass(l)}">${avatar(l.username, 44)}<span class="li-t"><b>${usernameHTML(l)} ${l.founding ? badge('Founding Leader', 'dark') : ''}</b><small>${esc(positionOf(l))} · ${l.founding ? 'All permissions' : n + ' of ' + PERMS.length + ' permissions'}</small></span>${f && !l.founding ? `<button class="btn outline sm" data-a="perm-edit" data-id="${l.id}">${ic('key', 14)} Permissions</button><button class="icon-btn sm danger" data-a="lead-remove" data-id="${l.id}" aria-label="Remove ${esc(l.username)}">${ic('trash', 16)}</button>` : ''}</div>`; }).join('')}</div>`;
  },
};

export function permsSheet(id) {
  const l = userById(id);
  const s = openSheet(`<div class="sheet-h"><div><h3>Permissions</h3><small class="muted">${esc(l.username)} · ${esc(positionOf(l))}</small></div><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
  <div>${PERMS.map((p) => `<label class="switch-row"><span><b>${p.label}</b><small>${p.hint}</small></span><input type="checkbox" class="switch" data-k="${p.k}" ${l.perms?.[p.k] ? 'checked' : ''}></label>`).join('')}</div>
  <div class="sheet-actions"><button class="btn ghost" data-sheet-close>Cancel</button><button class="btn primary" data-save>Save permissions</button></div>`, { wide: true });
  s.el.querySelector('[data-save]').onclick = () => {
    l.perms = {}; s.el.querySelectorAll('[data-k]').forEach((i) => (l.perms[i.dataset.k] = i.checked));
    notify([l.id], { type: 'info', title: 'Your permissions changed', body: 'A leader updated what you can manage.', route: '/leader' });
    s.close(); toast('Permissions saved.', 'ok'); rerender();
  };
}

const simName = (n) => String(n || '').toLowerCase().replace(/[0o]/g, 'o').replace(/[1il]/g, 'l').replace(/[5s]/g, 's').replace(/\d+$/, '');
/** Name of another account this one looks like (same name elsewhere, or a copy of the manager's name), else ''. */
const lookalike = (a, all) => {
  if (a.isAdmin) return '';
  const mine = simName(a.username);
  if (mine.length >= 4 && mine === simName('aypriestley')) return 'the platform manager';
  const other = all.find((x) => x.id !== a.id && x.communityId !== a.communityId && simName(x.username) === mine && mine.length >= 4);
  return other ? `${other.username} (${other.school || 'another school'})` : '';
};
export const platformAdmin = {
  perm: 'platform',
  render() {
    return `${header({ title: 'Platform Console', sub: 'Global oversight across every school and community', back: '/leader' })}
      <div id="platform-console"><div class="card"><p class="muted">Loading platform activity…</p></div></div>`;
  },
  mount(root) {
    const host = root.querySelector('#platform-console');
    if (!host) return;
    const load = async () => {
      host.innerHTML = '<div class="card"><p class="muted">Loading all communities and activity…</p></div>';
      try {
        const response = await fetch('/api/platform-admin', { credentials: 'include', cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load platform activity.');
        const communities = data.communities || [];
        const accounts = data.accounts || [];
        const activity = data.activity || [];
        const viewCommunity = communityOf(me());
        host.innerHTML = `<div class="banner wn admin-privacy-notice">${ic('shield',18)}<span><b>Platform-wide moderation access.</b> As the founding administrator, aypriestley can inspect chat activity — including private-message records — across schools and remove accounts when necessary. Users are informed of this access in Account settings.</span></div><div class="card platform-view-context"><div class="row platform-view-context-row"><span class="li-ic">${ic('globe',22)}</span><span class="li-t"><b>Current community view</b><small>${viewCommunity ? `${esc(viewCommunity.school)} · ${esc(viewCommunity.dept)} ${esc(viewCommunity.level)}L` : 'No community selected.'}</small></span><button class="btn outline sm" data-a="admin-switch">Switch community</button></div><small class="muted platform-view-note">Switching changes only the manager’s view; the account, role, and community settings stay unchanged.</small></div><div class="stat-grid"><div class="stat"><span class="li-ic">${ic('users',22)}</span><div><b>${accounts.length}</b><small>Accounts platform-wide</small></div></div><div class="stat"><span class="li-ic gr">${ic('globe',22)}</span><div><b>${communities.length}</b><small>Communities</small></div></div><div class="stat"><span class="li-ic or">${ic('activity',22)}</span><div><b>${activity.length}</b><small>Recent activity items</small></div></div></div>
          <div class="sec-h"><h2>All schools and communities</h2></div>
          ${communities.length ? `<div class="stack">${communities.map(c=>`<div class="card"><div class="row"><div class="grow"><b>${esc(c.school)} · ${esc(c.dept)} ${c.level}L</b><small class="muted">${esc(c.status)} · ${c.memberCount} accounts · ${c.leaderCount} leaders · ${c.reportCount} reports</small></div><span class="badge">${c.activityCount} activities</span><button class="btn orange sm" data-a="admin-enter" data-cid="${esc(c.id)}">Open community</button><button class="btn outline sm" data-admin-inspect-community data-cid="${esc(c.id)}">Inspect activity</button><button class="btn danger-o sm" data-admin-remove-community data-cid="${esc(c.id)}">Delete community</button></div><div class="row" style="flex-wrap:wrap;margin-top:10px;gap:7px">${(c.courses||[]).map(course=>`<span class="badge">${esc(course)} <button class="icon-btn sm" data-admin-remove-course data-cid="${esc(c.id)}" data-course="${esc(course)}" aria-label="Remove course ${esc(course)}">${ic('close',12)}</button></span>`).join('')}</div></div>`).join('')}</div>` : empty({icon:'globe',title:'No communities found'})}
          <div class="sec-h"><h2>Platform-wide recent activity</h2></div>
          ${activity.length ? `<div class="list">${activity.map(a=>`<div class="li"><span class="li-ic">${ic(a.type.toLowerCase().includes('message')||a.type.toLowerCase().includes('chat')?'chat':'activity',18)}</span><span class="li-t"><b>${esc(a.type)} · ${esc(a.by)}</b><small>${esc(a.community)}</small><small>${esc(a.text)}</small></span><small class="muted">${a.ts?ago(a.ts):''}</small></div>`).join('')}</div>` : '<p class="muted">No activity has been recorded yet.</p>'}
          <div class="sec-h"><h2>Grant free VIP access</h2></div><form class="card stack" data-admin-vip-form><p class="muted" style="margin:0">Enter an exact username and choose how long their free VIP access should last. Lifetime access never expires.</p><input type="hidden" name="userId" value=""><label class="field"><span>Username</span><input name="username" required minlength="3" maxlength="20" pattern="[A-Za-z0-9]{3,20}" autocomplete="off" placeholder="e.g. Student123"></label><label class="field"><span>VIP duration</span><select name="duration"><option value="30">30 days</option><option value="7">7 days</option><option value="90">90 days</option><option value="180">180 days</option><option value="365">1 year</option><option value="lifetime">Lifetime</option></select></label><button class="btn orange" type="submit">Grant free VIP</button></form>
          
          <div class="sec-h"><h2>All registered accounts</h2></div><label class="search" style="margin-bottom:8px">${ic('search', 18)}<input type="search" data-admin-account-search placeholder="Search username, school or email…" autocomplete="off"></label><p class="muted" style="font-size:12.5px;margin:0 0 8px">Accounts marked <b>Look-alike</b> share a name with, or closely copy, another account. Delete any impersonator with the button on its row.</p><div class="card"><div class="list" data-admin-account-list>${accounts.map(a=>`<div class="li ${vipUserClass(a)}" data-admin-q="${esc((a.username+' '+(a.school||'')+' '+(a.dept||'')+' '+(a.email||'')).toLowerCase())}"><span class="li-t"><b>${usernameHTML(a)}</b><small>${esc(a.role)} · ${esc(a.school||'')} · ${esc(a.dept||'')} ${a.level||''}L · ${esc(a.status||'')}${a.email?' · '+esc(a.email):''}</small></span>${lookalike(a,accounts)?`<span class="badge wn" title="Similar to ${esc(lookalike(a,accounts))}">Look-alike</span>`:''}${a.status==='pending'&&a.role==='leader'?`<span class="row"><button class="btn ok sm" data-admin-leader-decision="approve" data-id="${esc(a.id)}">Approve</button><button class="btn danger-o sm" data-admin-leader-decision="reject" data-id="${esc(a.id)}">Reject</button></span>`:a.isAdmin?badge('Platform admin','dark'):(a.vipLifetime||a.vipUntil>Date.now())?badge(a.vipLifetime?'Lifetime VIP':'VIP','or'):''}<button class="btn outline sm" data-admin-pick-vip data-id="${esc(a.id)}" data-username="${esc(a.username)}">Give VIP</button><button class="btn danger-o sm" data-admin-remove-account data-id="${esc(a.id)}" ${a.isAdmin?'disabled title="Protected administrator"':''}>Delete account</button></div>`).join('')}</div></div>
          <div class="sec-h"><h2>Manager audit log</h2></div>
          ${(data.audit||[]).length ? `<div class="list">${data.audit.map(l=>`<div class="li"><span class="li-ic">${ic('shield',18)}</span><span class="li-t"><b>${esc(String(l.action||'').replace(/-/g,' '))}</b><small>${esc(l.details?.username||l.details?.name||l.details?.course||(l.details?.count?l.details.count+' message(s)':'')||'')}${l.details?.community?' · '+esc(l.details.community):''}</small></span><small class="muted">${l.created_at?ago(new Date(l.created_at).getTime()):''}</small></div>`).join('')}</div>` : '<p class="muted">Nothing logged yet. Actions you take as manager (opening communities, deleting messages or accounts, granting VIP) appear here.</p>'}`;
      } catch (error) { host.innerHTML = `<div class="banner wn">${ic('alert',18)}<span>${esc(error.message || 'Could not load platform activity.')}</span></div>`; }
    };
    void load();
    host.addEventListener('input', (event) => {
      const box = event.target.closest('[data-admin-account-search]');
      if (!box) return;
      const q = box.value.trim().toLowerCase();
      host.querySelectorAll('[data-admin-q]').forEach((row) => { row.hidden = !!q && !row.dataset.adminQ.includes(q); });
    });
    host.addEventListener('submit', async (event) => {
      const form = event.target.closest('[data-admin-vip-form]');
      if (!form) return;
      event.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      const values = new FormData(form);
      submit.disabled = true;
      try {
        const response = await fetch('/api/platform-admin', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'grant-vip', userId: String(values.get('userId') || ''), username: String(values.get('username') || '').trim(), duration: String(values.get('duration') || '30') }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not grant VIP access.');
        toast(result.vipLifetime ? `${result.username} now has lifetime VIP access.` : `Free VIP granted to ${result.username}.`, 'ok');
        form.reset();
        await load();
      } catch (error) { toast(error.message || 'Could not grant VIP access.', 'err'); submit.disabled = false; }
    });
    host.addEventListener('click', async (event) => {
      const pickVip = event.target.closest('[data-admin-pick-vip]');
      if (pickVip) {
        const f = host.querySelector('[data-admin-vip-form]');
        f.elements.userId.value = pickVip.dataset.id; f.elements.username.value = pickVip.dataset.username;
        f.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast(`Choose how long ${pickVip.dataset.username} gets VIP, then press Grant.`);
        return;
      }
      const inspectButton = event.target.closest('[data-admin-inspect-community]');
      if (inspectButton) {
        inspectButton.disabled = true;
        try {
          const response = await fetch(`/api/platform-admin?communityId=${encodeURIComponent(inspectButton.dataset.cid)}`, { credentials: 'include', cache: 'no-store' });
          const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not load community activity.');
          const items = (result.activity || []).sort((a,b)=>b.ts-a.ts);
          openSheet(`<div class="sheet-h"><div><h3>${esc(result.community.school)} · ${esc(result.community.dept)} ${result.community.level}L</h3><small class="muted">All recorded community activity and chat messages · ${items.length} records</small></div><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>${items.length?`<div class="list">${items.map(a=>`<div class="li"><span class="li-t"><b>${esc(a.type)} · ${esc(a.by)}</b><small>${esc(a.text)}</small><small class="muted">${a.ts?new Date(a.ts).toLocaleString():''}</small></span></div>`).join('')}</div>`:'<p class="muted">No activity recorded in this community.</p>'}`, { wide: true });
        } catch (error) { toast(error.message || 'Could not inspect community activity.', 'err'); }
        finally { inspectButton.disabled = false; }
        return;
      }
      const accountButton = event.target.closest('[data-admin-remove-account]');
      if (accountButton) {
        if (accountButton.disabled) return;
        if (!(await confirmDialog({ title: 'Delete this account?', message: 'This removes the account from the shared account directory and blocks future sign-in. Existing class content and historical messages may remain in community records.', confirmLabel: 'Delete account', danger: true }))) return;
        accountButton.disabled = true;
        try {
          const response = await fetch('/api/platform-admin', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'remove-account', userId: accountButton.dataset.id }) });
          const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not delete account.');
          toast(`${result.username || 'Account'} deleted.`, 'ok'); await load();
        } catch (error) { accountButton.disabled = false; toast(error.message || 'Could not delete account.', 'err'); }
        return;
      }
      const communityButton = event.target.closest('[data-admin-remove-community]');
      if (communityButton) {
        if (!(await confirmDialog({ title: 'Delete this community?', message: 'This permanently removes the community, its saved class activity and every account registered in it. Affected students and leaders will need to register again in another community.', confirmLabel: 'Delete community', danger: true }))) return;
        communityButton.disabled = true;
        try { const response = await fetch('/api/platform-admin', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'remove-community', communityId: communityButton.dataset.cid }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Could not delete community.'); toast('Community deleted.', 'ok'); await load(); } catch (error) { communityButton.disabled = false; toast(error.message || 'Could not delete community.', 'err'); }
        return;
      }
      const decisionButton = event.target.closest('[data-admin-leader-decision]');
      if (decisionButton) {
        decisionButton.disabled = true;
        try { await reviewLeaderApplication(decisionButton.dataset.id, decisionButton.dataset.adminLeaderDecision); toast(`Leader application ${decisionButton.dataset.adminLeaderDecision}d.`, 'ok'); await load(); }
        catch (error) { decisionButton.disabled = false; toast(error.message || 'Could not update leader application.', 'err'); }
        return;
      }
      const button = event.target.closest('[data-admin-remove-course]');
      if (!button) return;
      if (!(await confirmDialog({ title: 'Remove this course?', message: `Remove “${button.dataset.course}” from this community? This action affects its shared course list.`, confirmLabel: 'Remove course', danger: true }))) return;
      button.disabled = true;
      try {
        const response = await fetch('/api/platform-admin', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'remove-course', communityId: button.dataset.cid, course: button.dataset.course }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not remove course.');
        toast('Course removed.', 'ok'); await load();
      } catch (error) { button.disabled = false; toast(error.message || 'Could not remove course.', 'err'); }
    });
  },
};

registerActions({
  'app-ok': async (el) => {
    const u = userById(el.dataset.id);
    if (!can('applications') || u.status !== 'pending') return;
    if (!(await confirmDialog({ title: `Approve ${u.username}?`, message: `They become a leader of ${communityName(communityOf())} with no permissions until you assign some.`, confirmLabel: 'Approve' }))) return;
    try { await reviewLeaderApplication(u.id, 'approve'); } catch (e) { toast(e.message || 'Could not approve this application.', 'err'); return; }
    notify([u.id], { type: 'application', title: 'Application approved', body: `You are now a leader of ${communityName(communityOf())}.`, route: '/leader' });
    toast(`${u.username} approved.`, 'ok');
    rerender();
    if (isFounder()) setTimeout(() => permsSheet(u.id), 150);
  },
  'app-no': async (el) => {
    const u = userById(el.dataset.id);
    if (!can('applications') || u.status !== 'pending') return;
    if (!(await confirmDialog({ title: `Reject ${u.username}?`, message: 'They will keep student-level access only and can reapply.', confirmLabel: 'Reject', danger: true }))) return;
    try { await reviewLeaderApplication(u.id, 'reject'); } catch (e) { toast(e.message || 'Could not reject this application.', 'err'); return; }
    notify([u.id], { type: 'application', title: 'Application not approved', body: 'Your leadership application was declined.', route: '/status' });
    toast(`${u.username} rejected.`); rerender();
  },
  'perm-edit': (el) => permsSheet(el.dataset.id),
  'lead-remove': async (el) => {
    const u = userById(el.dataset.id);
    if (await confirmDialog({ title: `Remove ${u.username} as leader?`, message: 'They become a student in this community and lose all admin access.', confirmLabel: 'Remove', danger: true })) { Object.assign(u, { role: 'student', position: null, perms: {} }); toast('Leader removed.', 'ok'); rerender(); }
  },
  locked: () => toast("You don't have permission for that. Ask the Founding Leader.", 'err'),
});

export const members = {
  perm: 'members',
  render() {
    const l = membersOf(me().communityId).sort((a, b) => a.username.localeCompare(b.username));
    return `${header({ title: 'Members', sub: `${l.length} active`, back: '/leader' })}${searchBox('Search members…', '#mem')}
    <div id="mem"><div class="list">${l.map((u) => `<div class="member ${vipUserClass(u)}" data-q="${esc(u.username.toLowerCase())}">${avatar(u.username, 40)}<span class="grow"><b>${usernameHTML(u)}</b><br><small class="muted">${u.role === 'leader' ? esc(positionOf(u)) : 'Student'} · ${u.level} Level</small></span>${badge('Active', 'ok')}${u.role === 'student' && u.id !== me().id ? `<button class="btn outline sm" data-a="mem-remove" data-id="${u.id}">Remove</button>` : ''}</div>`).join('')}</div><p class="no-results muted" style="text-align:center;margin-top:16px" hidden>No members match.</p></div>`;
  },
};
registerActions({
  'mem-remove': async (el) => {
    const u = userById(el.dataset.id);
    if (await confirmDialog({ title: `Remove ${u.username}?`, message: 'They lose access to this community and its private messages.', confirmLabel: 'Remove member', danger: true })) { S.users = S.users.filter((x) => x !== u); delete S.notifs[u.id]; toast('Member removed.', 'ok'); rerender(); }
  },
});

export const settings = {
  perm: 'settings',
  render() {
    const c = communityOf();
    const F = (k, t, s) => `<label class="switch-row"><span><b>${t}</b><small>${s}</small></span><input type="checkbox" class="switch" data-a="set-feature" data-k="${k}" ${c.features[k] ? 'checked' : ''}></label>`;
    return `${header({ title: 'Community settings', sub: communityName(c), back: '/leader' })}
    <div class="card"><div class="kv"><span>School</span><span>${esc(c.school)}</span></div><div class="kv"><span>Department</span><span>${esc(c.dept)}</span></div><div class="kv"><span>Level</span><span>${c.level} Level</span></div><div class="kv"><span>Description</span><span>${esc(c.description || 'None')}</span></div><div class="rowbtns"><button class="btn outline sm" data-a="set-desc">${ic('edit', 14)} Edit description</button></div></div>
    <div class="sec-h"><h2>Sections</h2></div><div class="card">${F('questions', 'Questions', 'Leaders publish academic questions')}${F('answers', 'Answers', 'Students submit text or PDF answers')}${F('reviewAnswers', 'Review answers first', 'Only approved answers are visible to others')}${F('announcements', 'Announcements', 'Pinned notices with PDF attachments')}${F('ghost', 'Ghost Mode', 'Anonymous posting in General Chat')}</div>
    <div class="sec-h"><h2>Levels in this department</h2></div><div class="card"><div class="lvl-chips">${levelsInDept(c.deptId).map((x) => `<span class="lvl-chip ${x.status === 'published' ? 'on' : ''}">${x.level} Level${x.id === c.id ? ' (yours)' : ''}</span>`).join('')}</div><p class="muted" style="font-size:12.5px;margin-top:8px">Other levels are created by their own class leaders.</p></div>
    <div class="sec-h"><h2>Courses</h2></div><div class="card"><div class="row" style="flex-wrap:wrap">${c.courses.map((x) => `<span class="badge">${esc(x)}<button class="icon-btn sm" style="width:20px;height:20px" data-a="set-course-del" data-n="${esc(x)}" aria-label="Remove ${esc(x)}">${ic('close', 12)}</button></span>`).join('')}</div><div class="rowbtns"><button class="btn outline sm" data-a="set-course-add">${ic('plus', 14)} Add course</button></div></div>
    <div class="sec-h"><h2>Library sections</h2></div><a class="btn outline block" href="#/academics">${ic('folder', 18)} Manage categories and PDFs</a>`;
  },
};
registerActions({
  'set-feature': (el) => { communityOf().features[el.dataset.k] = el.checked; toast('Saved.', 'ok'); },
  'set-desc': () => openForm({ title: 'Description', values: { d: communityOf().description }, fields: [{ name: 'd', label: 'Description', type: 'textarea', rows: 3, max: 240 }], onSubmit: (v) => { communityOf().description = v.d; rerender(); } }),
  'set-course-add': () => openForm({ title: 'Add course', submitLabel: 'Add', fields: [{ name: 'n', label: 'Course code or name', required: true, max: 24, minLen: 2 }], onSubmit: (v) => { const c = communityOf(); if (c.courses.some((x) => x.toLowerCase() === v.n.toLowerCase())) return { n: 'That course already exists.' }; c.courses = [...c.courses.filter((x) => x !== 'General'), v.n]; rerender(); } }),
  'set-course-del': (el) => { const c = communityOf(); if (c.courses.length <= 1) return toast('Keep at least one course.', 'err'); c.courses = c.courses.filter((x) => x !== el.dataset.n); rerender(); },
});

registerActions({
  'admin-switch': () => {
    if (!isAdmin()) return;
    const list = [...S.communities].sort((a, b) => `${a.school}${a.dept}${a.level}`.localeCompare(`${b.school}${b.dept}${b.level}`));
    const s = openSheet(`<div class="sheet-h"><h3>Switch community</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <p class="muted" style="font-size:13px">As platform manager you can open any community and see all its chats, groups and private messages, and remove any message.</p>
      <div class="list">${list.map((c) => `<button type="button" class="li" data-a="admin-enter" data-cid="${esc(c.id)}"><span class="li-t grow"><b>${esc(c.school)}</b><small>${esc(c.dept)} · ${c.level} Level</small></span>${c.id === me().communityId ? badge('Current', 'dark') : ''}</button>`).join('') || '<p class="muted">No communities yet.</p>'}</div>`);
    return s;
  },
  'admin-enter': (el) => { if (isAdmin() && el.dataset.cid) adminEnterCommunity(el.dataset.cid); },
});

registerActions({
  'invite-share': async (el) => {
    el.disabled = true;
    try {
      const code = await getInviteCode(isAdmin() ? me().communityId : undefined);
      const link = `${location.origin}${location.pathname}#/join/${code}`;
      const c = communityOf();
      const sh = openSheet(`<div class="sheet-h"><h3>Invite your class</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
        <p class="muted" style="font-size:13.5px">Anyone who opens this link goes straight to joining <b>${esc(communityName(c))}</b>${c.status === 'published' ? '' : ' (publish your community first so people can join)'}.</p>
        <div class="card" style="text-align:center;margin:12px 0"><small class="muted">Invite code</small><br><b style="font-size:22px;letter-spacing:.18em;font-family:ui-monospace,monospace">${esc(code)}</b></div>
        <div class="sheet-actions"><button class="btn outline" data-copy>Copy link</button><button class="btn orange" data-share>Share</button></div>`);
      sh.el.querySelector('[data-copy]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); toast('Invite link copied.', 'ok'); } catch { toast(link); } });
      sh.el.querySelector('[data-share]').addEventListener('click', async () => {
        const text = `Join ${communityName(c)} on CLASS CONNECT: ${link}`;
        try { if (navigator.share) await navigator.share({ title: 'CLASS CONNECT invite', text, url: link }); else { await navigator.clipboard.writeText(link); toast('Invite link copied.', 'ok'); } } catch {}
      });
    } catch (e) { toast(e.message || 'Could not create the invite.', 'err'); }
    el.disabled = false;
  },
});
