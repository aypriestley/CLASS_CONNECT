// Announcements: list, detail, publish/edit/delete/pin (leaders), PDF attachments.
import { ic } from '../core/icons.js';
import { esc, ago, fmtDate, uid } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { header, empty, openForm, confirmDialog, toast, registerActions, pdfChip, registerAtts, badge, usernameHTML, vipUserClass } from '../core/ui.js';
import { cdata, communityOf, can, me, notifyCommunity, userById } from '../core/store.js';

const sorted = (d) => [...d.announcements].sort((a, b) => b.pinned - a.pinned || b.ts - a.ts);
const fab = () => (can('announcements') ? `<div class="fab"><button class="btn orange" data-a="ann-new">${ic('plus', 18)} New announcement</button></div>` : '');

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
    return `${header({ title: 'Announcement', back: '/announcements' })}
    <div class="card ${vipUserClass(userById(a.by))}"><div style="display:flex;gap:6px;margin-bottom:8px">${a.pinned ? badge('Pinned', 'or') : ''}</div><h2 style="font-size:19px" class="wrap-any">${esc(a.title)}</h2>
    <p class="muted" style="font-size:13px;margin:4px 0 12px">${usernameHTML(userById(a.by))} · ${fmtDate(a.ts)}${a.edited ? ' · edited' : ''}</p><p class="q-body">${esc(a.body)}</p>
    ${a.attachments.length ? `<div class="hr"></div><h3 style="margin-bottom:8px">Attached documents</h3><div class="stack">${a.attachments.map((x) => pdfChip(x)).join('')}</div>` : ''}</div>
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
      const n = { id: uid('a'), title: v.title, body: v.body, pinned: v.pinned, attachments: v.files, ts: Date.now(), by: me().id };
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
  'ann-pin': (el) => { const a = cdata().announcements.find((x) => x.id === el.dataset.id); a.pinned = !a.pinned; toast(a.pinned ? 'Pinned.' : 'Unpinned.', 'ok'); rerender(); },
  'ann-del': async (el) => {
    if (!(await confirmDialog({ title: 'Delete announcement?', message: 'Students will no longer see it.', confirmLabel: 'Delete', danger: true }))) return;
    const d = cdata(); d.announcements = d.announcements.filter((x) => x.id !== el.dataset.id); toast('Announcement deleted.', 'ok'); go('/announcements');
  },
});
