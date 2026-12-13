// Announcements: list, detail, publish/edit/delete/pin (leaders), PDF attachments.
import { ic } from '../core/icons.js';
import { esc, ago, fmtDate, uid } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { header, empty, openForm, openSheet, confirmDialog, toast, registerActions, pdfChip, registerAtts, badge, usernameHTML, vipUserClass, avatar } from '../core/ui.js';
import { cdata, communityOf, can, me, notifyCommunity, userById, subscribe } from '../core/store.js';
import { saveState } from '../core/storage.js';

const sorted = (d) => [...d.announcements].sort((a, b) => b.pinned - a.pinned || b.ts - a.ts);
const fab = () => (can('announcements') ? `<div class="fab"><button class="btn orange" data-a="ann-new">${ic('plus', 18)} New announcement</button></div>` : '');
function refreshAnnouncementReplyCount(id) {
  const item = cdata().announcements.find((announcement) => announcement.id === id);
  if (!item) return;
  document.querySelectorAll('[data-ann-reply-count]').forEach((node) => {
    if (node.dataset.annReplyCount === id) node.textContent = String(item.replies?.length || 0);
  });
}

export const announcements = {
  render() {
    const c = communityOf(), d = cdata();
    if (!c.features.announcements) return `${header({ title: 'Announcements', back: '/academics' })}${empty({ icon: 'megaphone', title: 'Announcements are turned off', text: 'Leaders have disabled announcements for this community.' })}`;
    const l = sorted(d);
    return `${header({ title: 'Announcements', sub: l.length + ' notice' + (l.length === 1 ? '' : 's'), back: '/academics' })}
    ${l.length ? `<div class="list">${l.map((a) => { registerAtts(a.attachments); return `<a class="ann-row ${vipUserClass(userById(a.by))}" href="#/announcements/${a.id}"><span class="li-ic or">${ic(a.pinned ? 'pin' : 'megaphone', 20)}</span><span class="grow"><b>${esc(a.title)}</b><small class="li-t" style="display:block"><span class="clamp">${esc(a.body)}</span></small><span style="display:flex;gap:6px;margin-top:6px">${a.pinned ? badge('Pinned', 'or') : ''}${a.attachments.length ? badge(a.attachments.length + ' PDF', 'gy') : ''}</span></span><small>${ago(a.ts)}</small></a>`; }).join('')}</div>` : empty({ icon: 'megaphone', title: 'No announcements yet', text: can('announcements') ? 'Publish your first announcement to your class.' : 'Official notices from your leaders will appear here.' })}${fab()}`;
  },
};

export const announcement = {
  render({ id }) {
    const d = cdata(); const a = d.announcements.find((x) => x.id === id);
    if (!a) return `${header({ title: 'Announcement', back: '/announcements' })}${empty({ icon: 'megaphone', title: 'Announcement not found', text: 'It may have been deleted.' })}`;
    registerAtts(a.attachments);
    const ed = can('announcements');
    a.replies ||= [];
    return `${header({ title: 'Announcement', back: '/announcements' })}
    <div class="card ${vipUserClass(userById(a.by))}"><div style="display:flex;gap:6px;margin-bottom:8px">${a.pinned ? badge('Pinned', 'or') : ''}</div><h2 style="font-size:19px" class="wrap-any">${esc(a.title)}</h2>
    <p class="muted" style="font-size:13px;margin:4px 0 12px">${usernameHTML(userById(a.by))} · ${fmtDate(a.ts)}${a.edited ? ' · edited' : ''}</p><p class="q-body">${esc(a.body)}</p>
    ${a.attachments.length ? `<div class="hr"></div><h3 style="margin-bottom:8px">Attached documents</h3><div class="stack">${a.attachments.map((x) => pdfChip(x)).join('')}</div>` : ''}</div>
    <div class="rowbtns"><button class="btn outline" data-a="ann-replies" data-id="${a.id}">${ic('chat', 17)} Replies (<span data-ann-reply-count="${esc(a.id)}">${a.replies.length}</span>)</button></div>
    ${ed ? `<div class="rowbtns"><button class="btn outline sm" data-a="ann-edit" data-id="${a.id}">${ic('edit', 16)} Edit</button><button class="btn outline sm" data-a="ann-pin" data-id="${a.id}">${ic('pin', 16)} ${a.pinned ? 'Unpin' : 'Pin'}</button><button class="btn danger-o sm" data-a="ann-del" data-id="${a.id}">${ic('trash', 16)} Delete</button></div>` : ''}`;
  },
};

const form = (a) => openForm({
  title: a ? 'Edit announcement' : 'New announcement', submitLabel: a ? 'Save changes' : 'Publish',
  values: a ? { title: a.title, body: a.body, pinned: a.pinned, files: a.attachments } : {},
  fields: [{ name: 'title', label: 'Title', required: true, minLen: 3, max: 90 }, { name: 'body', label: 'Message', type: 'textarea', rows: 6, required: true, minLen: 5, max: 2000 }, { name: 'pinned', type: 'toggle', label: 'Pin to the top', hint: 'Important notices stay first' }, { name: 'files', type: 'pdf', label: 'Attachments' }],
  onSubmit: (v) => {
    const d = cdata();
    if (a) { Object.assign(a, { title: v.title, body: v.body, pinned: v.pinned, attachments: v.files, edited: true }); toast('Announcement updated.', 'ok'); }
    else {
      const n = { id: uid('a'), title: v.title, body: v.body, pinned: v.pinned, attachments: v.files, replies: [], ts: Date.now(), by: me().id };
      d.announcements.push(n);
      notifyCommunity(me().communityId, { type: 'announcement', title: 'New announcement', body: v.title, route: '/announcements/' + n.id }, me().id);
      toast('Published.', 'ok');
    }
    rerender();
  },
});
registerActions({
  'ann-new': () => form(null),
  'ann-edit': (el) => form(cdata().announcements.find((x) => x.id === el.dataset.id)),
  'ann-replies': (el) => announcementReplies(el.dataset.id),
  'ann-pin': (el) => { const a = cdata().announcements.find((x) => x.id === el.dataset.id); a.pinned = !a.pinned; toast(a.pinned ? 'Pinned.' : 'Unpinned.', 'ok'); rerender(); },
  'ann-del': async (el) => {
    if (!(await confirmDialog({ title: 'Delete announcement?', message: 'Students will no longer see it.', confirmLabel: 'Delete', danger: true }))) return;
    const d = cdata(); d.announcements = d.announcements.filter((x) => x.id !== el.dataset.id); toast('Announcement deleted.', 'ok'); go('/announcements');
  },
});

function announcementReplies(id) {
  const initial = cdata().announcements.find((x) => x.id === id);
  if (!initial) return;
  initial.replies ||= [];
  const current = () => cdata().announcements.find((x) => x.id === id) || initial;
  const html = () => {
    const a = current();
    a.replies ||= [];
    return `<div class="sheet-h"><div><h3>Replies</h3><small class="muted">${esc(a.title)}</small></div><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <div data-reply-list>${a.replies.length ? a.replies.map((r) => { const u = userById(r.authorId); return `<div class="reply ${vipUserClass(u)}">${avatar(u?.username || '?', 34)}<div class="grow"><b>${usernameHTML(u)}</b><small>${ago(r.ts)}</small><p>${esc(r.text)}</p></div></div>`; }).join('') : empty({ icon: 'chat', title: 'No replies yet', text: 'Be the first to reply.' })}</div>
      <form class="card flat" data-reply-form style="margin-top:10px" novalidate><textarea name="reply" rows="2" maxlength="800" placeholder="Write a reply…"></textarea><small class="err" data-reply-error hidden></small><div class="row" style="margin-top:8px"><span class="grow"></span><button class="btn primary sm">${ic('send', 16)} Reply</button></div></form>`;
  };
  let sheet;
  let unsubscribe = () => {};
  const paint = (preserveDraft) => {
    const draft = preserveDraft ? sheet.el.querySelector('textarea')?.value || '' : '';
    sheet.el.innerHTML = html();
    const textarea = sheet.el.querySelector('textarea');
    if (textarea) textarea.value = draft;
  };
  sheet = openSheet(html(), { wide: true, onClose: () => unsubscribe() });
  unsubscribe = subscribe(() => paint(true));
  sheet.el.addEventListener('submit', async (event) => {
    if (!event.target.matches('[data-reply-form]')) return;
    event.preventDefault();
    const text = event.target.reply.value.trim();
    if (!text) { const error = sheet.el.querySelector('[data-reply-error]'); error.textContent = 'Write a reply first.'; error.hidden = false; return; }
    const a = current();
    a.replies ||= [];
    const reply = { id: uid('ar'), authorId: me().id, text, ts: Date.now() };
    a.replies.push(reply);
    const button = sheet.el.querySelector('button.primary');
    if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
    if (!(await saveState())) {
      a.replies = a.replies.filter((item) => item.id !== reply.id);
      paint(true);
      toast('Your reply could not be saved. Please try again.', 'err');
      return;
    }
    paint(false);
    refreshAnnouncementReplyCount(id);
    toast('Reply posted.', 'ok');
  });
}
