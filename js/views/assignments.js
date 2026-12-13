// Assignments: swipe-left cards that reveal "View Replies". Replies stay hidden until chosen.
import { ic } from '../core/icons.js';
import { esc, ago, fmtDate, uid, pickPdf } from '../core/util.js';
import { rerender } from '../core/router.js';
import { richText, header, empty, openForm, openSheet, confirmDialog, toast, registerActions, pdfChip, registerAtts, avatar, pdfNote, badge, usernameHTML, vipUserClass } from '../core/ui.js';
import { S, cdata, communityOf, can, me, notifyCommunity, notify, userById, positionOf, subscribe } from '../core/store.js';
import { saveState } from '../core/storage.js';

const asg = (id) => cdata().assignments.find((a) => a.id === id);
const late = (a) => a.due < Date.now();
function refreshAssignmentReplyCount(id) {
  const item = asg(id);
  if (!item) return;
  const count = item.replies.filter((reply) => !reply.deleted).length;
  document.querySelectorAll('[data-as-reply-count]').forEach((node) => {
    if (node.dataset.asReplyCount === id) node.textContent = `${count} ${count === 1 ? 'reply' : 'replies'}`;
  });
}

export const assignments = {
  render() {
    const d = cdata(), ed = can('assignments');
    const list = [...d.assignments].sort((a, b) => a.due - b.due);
    const W = ed ? 168 : 96;
    const card = (a) => { registerAtts(a.attachments); const replyCount = a.replies.filter((r) => !r.deleted).length; return `<div class="swipe" data-id="${a.id}"><div class="swipe-actions" style="width:${W}px"><button class="v" data-a="as-replies" data-id="${a.id}">${ic('eye', 22)}View Replies</button>${ed ? `<button class="m" data-a="as-manage" data-id="${a.id}" style="background:var(--orange)">${ic('sliders', 22)}Manage</button>` : ''}</div>
      <div class="swipe-card ${vipUserClass(userById(a.by))}" data-w="${W}"><div class="as-top"><span class="li-ic">${ic('file', 20)}</span><div class="grow"><b class="wrap-any">${esc(a.title)}</b><br><small class="muted">${esc(a.course)}</small><p style="font-size:13.5px;margin-top:4px" class="wrap-any">${esc(a.body)}</p></div></div>
      ${a.attachments.length ? `<div class="stack" style="margin-top:10px">${a.attachments.map((x) => pdfChip(x)).join('')}</div>` : ''}
      <div class="as-meta"><span class="due ${late(a) ? 'late' : ''}">${late(a) ? 'Closed' : 'Due'}: ${fmtDate(a.due)}</span><button class="link-btn" data-a="as-toggle" aria-label="Show actions" style="margin-left:auto;display:flex;align-items:center;gap:5px">${ic('chat', 15)} <span data-as-reply-count="${esc(a.id)}">${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}</span></button></div>
      <div class="rowbtns" style="margin-top:10px"><a class="btn ${late(a) ? 'outline' : 'orange'} sm" href="#/answers/${a.id}">${ic('reply', 16)} ${late(a) ? 'View answers' : 'Post answer'}</a></div></div></div>`; };
    return `${header({ title: 'Assignments', sub: `${list.filter((a) => !late(a)).length} open`, back: '/academics' })}
    ${list.length ? `<p class="swipe-hint">${ic('chevL', 14)} Swipe a card left to reveal View Replies (or tap the replies count)</p>${list.map(card).join('')}` : empty({ icon: 'clipboard', title: 'No assignments yet', text: ed ? 'Create the first assignment for your class.' : 'New assignments from your leaders will appear here.' })}
    ${ed ? `<div class="fab"><button class="btn orange" data-a="as-new">${ic('plus', 18)} New assignment</button></div>` : ''}`;
  },
  mount(root) {
    let g = null;
    const set = (card, x, anim) => { card.classList.toggle('drag', !anim); card.style.transform = `translateX(${x}px)`; };
    root.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.swipe-card');
      if (!card || e.target.closest('button,a')) return;
      root.querySelectorAll('.swipe-card[data-open="1"]').forEach((o) => { if (o !== card) { o.dataset.open = ''; set(o, 0, true); } });
      g = { card, x: e.clientX, y: e.clientY, W: +card.dataset.w, base: card.dataset.open === '1' ? -card.dataset.w : 0, live: false, t: 0 };
    });
    root.addEventListener('pointermove', (e) => {
      if (!g) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.live) { if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) { g = null; return; } if (Math.abs(dx) < 6) return; g.live = true; }
      g.t = Math.max(-g.W, Math.min(0, g.base + dx));
      set(g.card, g.t, false);
    });
    const end = () => { if (!g) return; if (g.live) { const open = g.t < -g.W / 3; g.card.dataset.open = open ? '1' : ''; set(g.card, open ? -g.W : 0, true); } g = null; };
    root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  },
};

registerActions({
  'as-toggle': (el) => {
    const card = el.closest('.swipe-card'); const open = card.dataset.open === '1';
    document.querySelectorAll('.swipe-card[data-open="1"]').forEach((o) => { o.dataset.open = ''; o.style.transform = 'translateX(0)'; });
    if (!open) { card.dataset.open = '1'; card.classList.remove('drag'); card.style.transform = `translateX(-${card.dataset.w}px)`; }
  },
  'as-new': () => form(null),
  'as-manage': (el) => {
    const a = asg(el.dataset.id);
    const s = openSheet(`<div class="sheet-h"><h3>${esc(a.title)}</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div><div class="menu-list"><button data-k="edit">${ic('edit', 20)}Edit assignment</button><button data-k="del" class="danger">${ic('trash', 20)}Delete assignment</button></div>`);
    s.el.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; s.close();
      if (k === 'edit') return form(a);
      if (await confirmDialog({ title: 'Delete assignment?', message: `"${a.title}" and its ${a.replies.length} replies will be removed.`, confirmLabel: 'Delete', danger: true })) { const d = cdata(); d.assignments = d.assignments.filter((x) => x !== a); d.answers = d.answers.filter((x) => x.qid !== a.id); toast('Assignment deleted.', 'ok'); rerender(); }
    });
  },
  'as-replies': (el) => repliesSheet(el.dataset.id),
});

const dateVal = (ts) => new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function form(a) {
  openForm({
    title: a ? 'Edit assignment' : 'New assignment', submitLabel: a ? 'Save' : 'Publish',
    values: a ? { title: a.title, course: a.course, body: a.body, due: dateVal(a.due), files: a.attachments } : { due: dateVal(Date.now() + 7 * 864e5) },
    fields: [{ name: 'title', label: 'Title', required: true, minLen: 3, max: 90 }, { name: 'course', label: 'Course', type: 'select', options: communityOf().courses }, { name: 'body', label: 'Description', type: 'textarea', rows: 4, required: true, max: 800 }, { name: 'due', label: 'Deadline', type: 'date', required: true }, { name: 'files', type: 'pdf', label: 'PDF attachments' }],
    onSubmit: (v) => {
      const due = new Date(v.due + 'T23:59:00').getTime();
      if (Number.isNaN(due)) return { due: 'Choose a valid date.' };
      if (!a && due < Date.now()) return { due: 'The deadline must be in the future.' };
      const d = cdata();
      if (a) { Object.assign(a, { title: v.title, course: v.course, body: v.body, due, attachments: v.files }); toast('Assignment updated.', 'ok'); }
      else {
        d.assignments.push({ id: uid('as'), title: v.title, course: v.course, body: v.body, due, attachments: v.files, by: me().id, ts: Date.now(), replies: [] });
        notifyCommunity(me().communityId, { type: 'assignment', title: 'New assignment posted', body: v.title, route: '/assignments' }, me().id);
        toast('Assignment published.', 'ok');
      }
      rerender();
    },
  });
}

function repliesSheet(id) {
  const a = asg(id);
  if (!a) return;
  const current = () => asg(id) || a;
  let atts = [];
  const mod = can('assignments');
  const html = () => { const item = current(); return `<div class="sheet-h"><div><h3>Replies</h3><small class="muted">${esc(item.title)}</small></div><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div data-list>${item.replies.filter((r) => !r.deleted).length ? item.replies.filter((r) => !r.deleted).map((r) => { const u = userById(r.authorId); registerAtts(r.attachments || []); return `<div class="reply ${vipUserClass(u)}">${avatar(u?.username || '?', 34)}<div class="grow"><b>${usernameHTML(u)}</b> ${u?.role === 'leader' ? badge(positionOf(u), 'or') : ''} <small>${ago(r.ts)}</small><p>${richText(r.text)}</p>${r.authorId !== me().id ? `<button type="button" class="link-btn" data-tagu="${esc(u?.username || '')}">Reply</button>` : ''}${(r.attachments || []).map((x) => pdfChip(x)).join('')}</div>${mod ? `<button class="icon-btn sm danger" data-rm="${r.id}" aria-label="Remove reply">${ic('trash', 16)}</button>` : ''}</div>`; }).join('') : empty({ icon: 'chat', title: 'No replies yet', text: 'Be the first to reply.' })}</div>
      <form data-f class="card flat" style="margin-top:10px" novalidate><textarea name="t" rows="2" maxlength="800" placeholder="Write a reply…"></textarea>
      <div data-atts class="stack" style="margin-top:8px">${atts.map((x) => pdfChip(x, { removable: true })).join('')}</div><small class="err" data-err hidden></small>
      <div class="row" style="margin-top:8px"><button type="button" class="btn outline sm" data-attach>${ic('clip', 16)} Attach PDF</button><span class="grow"></span><button class="btn primary sm">${ic('send', 16)} Reply</button></div>${pdfNote}</form>`; };
  let syncingPaint = false;
  let unsubscribe = () => {};
  const paint = (keep) => { if (syncingPaint) return; syncingPaint = true; const t = keep ? s.el.querySelector('textarea')?.value || '' : ''; s.el.innerHTML = html(); const ta = s.el.querySelector('textarea'); if (ta) ta.value = t; syncingPaint = false; };
  const s = openSheet(html(), { wide: true, onClose: () => unsubscribe() });
  unsubscribe = subscribe(() => paint(true));
  s.el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-attach]')) { const r = await pickPdf(); if (!r) return; if (r.error) return toast(r.error, 'err'); atts.push(r.file); registerAtts([r.file]); return paint(true); }
    const rmA = e.target.closest('[data-a="remove-att"]');
    if (rmA) { e.stopPropagation(); atts = atts.filter((x) => x.id !== rmA.dataset.id); return paint(true); }
    const tg = e.target.closest('[data-tagu]');
    if (tg) { const ta = s.el.querySelector('textarea'); ta.value = `@${tg.dataset.tagu} ` + ta.value.replace(new RegExp('^@' + tg.dataset.tagu + ' '), ''); ta.focus(); return; }
    const rm = e.target.closest('[data-rm]');
    if (rm && (await confirmDialog({ title: 'Remove reply?', message: 'It will be deleted for everyone.', confirmLabel: 'Remove', danger: true }))) {
      const reply = current().replies.find((r) => r.id === rm.dataset.rm);
      if (reply) {
        const wasDeleted = !!reply.deleted;
        reply.deleted = true;
        if (!(await saveState())) { reply.deleted = wasDeleted; paint(true); toast('The reply could not be removed. Please try again.', 'err'); return; }
        paint(true); refreshAssignmentReplyCount(id); toast('Reply removed.', 'ok');
      }
    }
  }, true);
  s.el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = e.target.t.value.trim();
    if (!t && !atts.length) { const er = s.el.querySelector('[data-err]'); er.textContent = 'Write a reply or attach a PDF.'; er.hidden = false; return; }
    const item = current();
    const reply = { id: uid('rp'), authorId: me().id, text: t, ts: Date.now(), attachments: atts };
    item.replies.push(reply);
    const ids = new Set(); const re = /@([A-Za-z0-9]{2,20})/g; let x;
    while ((x = re.exec(t))) { const o = S.users.find((v) => v.communityId === me().communityId && v.status === 'active' && v.username.toLowerCase() === x[1].toLowerCase()); if (o && o.id !== me().id) ids.add(o.id); }
    if (ids.size) notify([...ids], { type: 'mention', title: `${me().username} mentioned you`, body: `In a reply on "${item.title}"`, route: '/assignments' });
    const submit = s.el.querySelector('button.primary'); if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); }
    if (!(await saveState())) { item.replies = item.replies.filter((r) => r.id !== reply.id); paint(true); toast('Your reply could not be saved. Please try again.', 'err'); return; }
    atts = []; paint(false); refreshAssignmentReplyCount(id); toast('Reply posted.', 'ok');
    const sc = s.el.querySelector('[data-list]'); sc.lastElementChild?.scrollIntoView({ block: 'nearest' });
  });
}
