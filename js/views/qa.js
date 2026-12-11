// Questions (published by leaders) and Answers (submitted by students) — deliberately separate sections.
import { ic } from '../core/icons.js';
import { esc, ago, fmtDate, uid, pickPdf } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { richText, header, empty, openForm, openSheet, confirmDialog, toast, registerActions, registerAtts, pdfChip, avatar, pdfNote, badge, usernameHTML, vipUserClass } from '../core/ui.js';
import { registerForms } from '../core/events.js';
import { S, cdata, communityOf, can, me, isLeader, notify, notifyCommunity, userById } from '../core/store.js';

const q_ = (id) => cdata().questions.find((x) => x.id === id);
const answersOf = (qid) => cdata().answers.filter((a) => a.qid === qid);
const mine = (qid) => cdata().answers.find((a) => a.qid === qid && a.authorId === me().id);
const stKind = (s) => ({ Approved: 'ok', 'Pending review': 'wn', 'Needs revision': 'rd', Open: 'ok', Closed: 'gy' }[s] || 'gy');
const off = (what) => `${header({ title: what, back: '/academics' })}${empty({ icon: 'help', title: `${what} are turned off`, text: 'Leaders have disabled this section.' })}`;
let qTab = 'All';
const drafts = {}; // answer drafts survive re-renders while attaching PDFs

/* ================= QUESTIONS ================= */
export const questions = {
  render() {
    const c = communityOf(), ed = can('questions');
    if (!c.features.questions) return off('Questions');
    const all = [...cdata().questions].sort((a, b) => b.ts - a.ts);
    const l = all.filter((x) => qTab === 'All' || x.status === qTab);
    return `${header({ title: 'Questions', sub: 'Published by your leaders', back: '/academics' })}
    <div class="banner">${ic('help', 20)}<span>Questions are <b>published by leaders</b>. To respond to one, open it and choose <b>Answer</b>.</span></div>
    <div class="tabs">${['All', 'Open', 'Closed'].map((t) => `<button class="tab ${qTab === t ? 'on' : ''}" data-a="q-tab" data-t="${t}">${t}</button>`).join('')}</div>
    ${l.length ? `<div class="list">${l.map((x) => { registerAtts(x.attachments); return `<a class="li ${vipUserClass(userById(x.by))}" href="#/questions/${x.id}" style="align-items:flex-start"><span class="li-ic">${ic('help', 20)}</span><span class="li-t"><b>${esc(x.title)}</b><small>${esc(x.course)} · Published ${fmtDate(x.ts)}</small><span style="display:flex;gap:6px;margin-top:6px">${badge(x.status, stKind(x.status))}${x.attachments.length ? badge('PDF', 'gy') : ''}</span></span><span class="li-end">View ${ic('chevR', 16)}</span></a>`; }).join('')}</div>` : empty({ icon: 'help', title: all.length ? 'No ' + qTab.toLowerCase() + ' questions' : 'No questions yet', text: ed ? 'Publish a question for your class.' : 'Questions published by your leaders will appear here.' })}
    ${ed ? `<div class="fab"><button class="btn orange" data-a="q-new">${ic('plus', 18)} New question</button></div>` : ''}`;
  },
};
export const question = {
  render({ id }) {
    const c = communityOf(); const x = q_(id); const ed = can('questions');
    if (!c.features.questions) return off('Questions');
    if (!x) return `${header({ title: 'Question', back: '/questions' })}${empty({ icon: 'help', title: 'Question not found', text: 'It may have been removed.' })}`;
    registerAtts(x.attachments);
    const n = answersOf(id).length;
    return `${header({ title: 'Question', back: '/questions' })}
    <div class="card ${vipUserClass(userById(x.by))}"><div style="display:flex;gap:6px;margin-bottom:8px">${badge(x.status, stKind(x.status))}${badge(x.course, 'dark')}</div><h2 style="font-size:19px" class="wrap-any">${esc(x.title)}</h2>
    <p class="muted" style="font-size:13px;margin:4px 0 12px">Published ${fmtDate(x.ts)} by ${usernameHTML(userById(x.by))}</p><p class="q-body">${esc(x.body)}</p>
    ${x.attachments.length ? `<div class="hr"></div><h3 style="margin-bottom:8px">Attached documents</h3><div class="stack">${x.attachments.map((a) => pdfChip(a)).join('')}</div>` : ''}</div>
    ${c.features.answers ? `<div class="rowbtns"><a class="btn orange" href="#/answers/${id}">${ic('reply', 18)} ${isLeader() ? `Manage answers (${n})` : x.status === 'Open' ? 'Answer this question' : 'View answers'}</a></div>` : ''}
    ${ed ? `<div class="hr"></div><div class="rowbtns"><button class="btn outline sm" data-a="q-edit" data-id="${id}">${ic('edit', 16)} Edit</button><button class="btn outline sm" data-a="q-status" data-id="${id}">${x.status === 'Open' ? 'Close question' : 'Reopen question'}</button><button class="btn danger-o sm" data-a="q-del" data-id="${id}">${ic('trash', 16)} Remove</button></div>` : ''}`;
  },
};
const qForm = (x) => openForm({
  title: x ? 'Edit question' : 'New question', submitLabel: x ? 'Save' : 'Publish',
  values: x ? { title: x.title, course: x.course, body: x.body, files: x.attachments } : {},
  fields: [{ name: 'title', label: 'Question title', required: true, minLen: 4, max: 120 }, { name: 'course', label: 'Course or subject', type: 'select', options: communityOf().courses }, { name: 'body', label: 'Detailed description', type: 'textarea', rows: 6, required: true, minLen: 10, max: 2000 }, { name: 'files', type: 'pdf', label: 'PDF attachment (optional)' }],
  onSubmit: (v) => {
    const d = cdata();
    if (x) { Object.assign(x, { title: v.title, course: v.course, body: v.body, attachments: v.files }); toast('Question updated.', 'ok'); }
    else {
      const n = { id: uid('q'), title: v.title, course: v.course, body: v.body, attachments: v.files, ts: Date.now(), status: 'Open', by: me().id };
      d.questions.push(n);
      notifyCommunity(me().communityId, { type: 'question', title: 'New question published', body: v.title, route: '/questions/' + n.id }, me().id);
      toast('Question published.', 'ok');
    }
    rerender();
  },
});
registerActions({
  'q-tab': (el) => { qTab = el.dataset.t; rerender(); },
  'q-new': () => qForm(null),
  'q-edit': (el) => qForm(q_(el.dataset.id)),
  'q-status': (el) => { const x = q_(el.dataset.id); x.status = x.status === 'Open' ? 'Closed' : 'Open'; toast('Question ' + x.status.toLowerCase() + '.', 'ok'); rerender(); },
  'q-del': async (el) => {
    const x = q_(el.dataset.id); const n = answersOf(x.id).length;
    if (!(await confirmDialog({ title: 'Remove question?', message: n ? `Its ${n} submitted answer${n > 1 ? 's' : ''} will be removed too.` : 'Students will no longer see it.', confirmLabel: 'Remove', danger: true }))) return;
    const d = cdata(); d.questions = d.questions.filter((y) => y !== x); d.answers = d.answers.filter((a) => a.qid !== x.id); toast('Question removed.', 'ok'); go('/questions');
  },
});

/* ================= ANSWERS =================
   Answers are posted against a "target": a published question or an assignment. Everyone in the community can answer,
   and every answer is tagged with the thing it answers. */
const DAY = 864e5;
const asg_ = (id) => (cdata().assignments || []).find((x) => x.id === id);
/** A question or an assignment, in one shape. */
function item(id) {
  const q = q_(id);
  if (q) return { kind: 'q', id, title: q.title, course: q.course, body: q.body, attachments: q.attachments || [], ts: q.ts, status: q.status, by: q.by, href: '/questions/' + id };
  const a = asg_(id);
  if (a) return { kind: 'a', id, title: a.title, course: a.course, body: a.body, attachments: a.attachments || [], ts: a.ts || a.due - 7 * DAY, status: a.due > Date.now() ? 'Open' : 'Closed', by: a.by, href: '/assignments', due: a.due };
  return null;
}
const allItems = () => [...cdata().questions.map((x) => item(x.id)), ...(cdata().assignments || []).map((x) => item(x.id))];
const kindName = (it) => (it.kind === 'q' ? 'Question' : 'Assignment');
const tag = (it) => `<span class="tagchip" title="${kindName(it)}">${ic(it.kind === 'q' ? 'help' : 'clipboard', 13)} Re: ${esc(it.title)}</span>`;
let aTab = 'All';

export const answers = {
  render() {
    const c = communityOf(), lead = isLeader();
    if (!c.features.answers) return off('Answers');
    const all = allItems();
    const l = all.filter((x) => aTab === 'All' || (aTab === 'Questions' ? x.kind === 'q' : x.kind === 'a'))
      .sort((a, b) => (a.status === b.status ? b.ts - a.ts : a.status === 'Open' ? -1 : 1));
    return `${header({ title: 'Answers', sub: lead ? 'Review and post answers' : 'Post your answers', back: '/academics' })}
    <div class="banner or">${ic('reply', 20)}<span>Everyone can post answers here. Each answer is <b>tagged with the question or assignment</b> it replies to.</span></div>
    <div class="tabs">${['All', 'Questions', 'Assignments'].map((t) => `<button class="tab ${aTab === t ? 'on' : ''}" data-a="a-tab" data-t="${t}">${t}</button>`).join('')}</div>
    ${l.length ? `<div class="list">${l.map((x) => { const sub = answersOf(x.id); const m = mine(x.id); const pend = sub.filter((a) => a.status === 'Pending review').length;
      return `<a class="li" href="#/answers/${x.id}" style="align-items:flex-start"><span class="li-ic ${x.kind === 'q' ? 'or' : 'gr'}">${ic(x.kind === 'q' ? 'help' : 'clipboard', 20)}</span><span class="li-t"><b>${esc(x.title)}</b><small>${kindName(x)} · ${esc(x.course)} · ${badge(x.status, stKind(x.status))}</small><span style="margin-top:6px;display:block">${lead ? badge(`${sub.length} posted`, 'gy') + ' ' + (pend ? badge(`${pend} to review`, 'wn') : '') : m ? badge(m.status, stKind(m.status)) : x.status === 'Open' ? badge('Not answered', 'or') : badge('Closed', 'gy')}</span></span><span class="li-end">${ic('chevR', 16)}</span></a>`; }).join('')}</div>` : empty({ icon: 'reply', title: all.length ? 'Nothing in ' + aTab.toLowerCase() : 'Nothing to answer yet', text: 'Once leaders publish a question or an assignment, you can post your answer here.' })}`;
  },
};

const subCard = (a, mod, showTag = true) => {
  const u = userById(a.authorId); registerAtts(a.attachments);
  const it = item(a.qid);
  return `<div class="ans-card ${vipUserClass(u)}"><div class="row">${avatar(u?.username || '?', 32)}<div class="grow"><b>${usernameHTML(u)}</b> ${u?.role === 'leader' ? badge('Leader', 'or') : ''}<br><small class="muted">${ago(a.ts)}</small></div>${badge(a.status, stKind(a.status))}</div>
  ${showTag && it ? `<div style="margin:8px 0 2px">${tag(it)}</div>` : ''}
  ${a.text ? `<p>${richText(a.text)}</p>` : ''}${a.note ? `<div class="banner rd" style="margin:6px 0">${ic('alert', 18)}<span><b>Leader note:</b> ${esc(a.note)}</span></div>` : ''}${a.attachments.map((x) => pdfChip(x)).join('')}
  ${mod ? `<div class="rowbtns"><button class="btn ok sm" data-a="ans-approve" data-id="${a.id}" ${a.status === 'Approved' ? 'disabled' : ''}>${ic('check', 14)} Approve</button><button class="btn outline sm" data-a="ans-revise" data-id="${a.id}">Request revision</button><button class="btn danger-o sm" data-a="ans-del" data-id="${a.id}">${ic('trash', 14)} Remove</button></div>` : ''}</div>`;
};

export const answerPage = {
  render({ id }) {
    const c = communityOf(); const x = item(id);
    if (!c.features.answers) return off('Answers');
    if (!x) return `${header({ title: 'Answer', back: '/answers' })}${empty({ icon: 'reply', title: 'Not found', text: 'The question or assignment may have been removed.' })}`;
    registerAtts(x.attachments);
    const lead = isLeader(), all = answersOf(id), m = mine(id), mod = can('answers');
    const qCard = `<div class="card ${vipUserClass(userById(x.by))}"><div style="display:flex;gap:6px;margin-bottom:8px">${badge(kindName(x), 'dark')}${badge(x.status, stKind(x.status))}${badge(x.course, 'gy')}</div><h2 class="wrap-any" style="font-size:18px">${esc(x.title)}</h2>${x.due ? `<p class="muted" style="font-size:13px;margin-top:2px">${x.status === 'Open' ? 'Due' : 'Closed'} ${fmtDate(x.due)}</p>` : ''}<p class="q-body" style="margin-top:8px">${esc(x.body)}</p>${x.attachments.length ? `<div class="stack" style="margin-top:10px">${x.attachments.map((a) => pdfChip(a)).join('')}</div>` : ''}<a class="link-btn" href="#${x.href}" style="display:inline-block;margin-top:8px">Open ${kindName(x).toLowerCase()} page →</a></div>`;
    const dr = (drafts[id] ||= { text: m?.text || '', atts: [...(m?.attachments || [])], editing: false });
    const canSubmit = x.status === 'Open';
    const showForm = canSubmit && (!m || dr.editing) && m?.status !== 'Approved';
    const mineHTML = m && !showForm ? `<div class="card ${vipUserClass(me())}"><div class="row" style="margin-bottom:6px"><b class="grow">Posted ${ago(m.ts)}</b>${badge(m.status, stKind(m.status))}</div><div style="margin-bottom:8px">${tag(x)}</div>${m.text ? `<p class="q-body">${richText(m.text)}</p>` : ''}${m.note ? `<div class="banner rd" style="margin:8px 0 0">${ic('alert', 18)}<span><b>Revision requested:</b> ${esc(m.note)}</span></div>` : ''}${m.attachments.map((a) => `<div style="margin-top:8px">${pdfChip(a)}</div>`).join('')}${canSubmit && m.status !== 'Approved' ? `<div class="rowbtns"><button class="btn outline sm" data-a="ans-edit" data-id="${id}">${ic('edit', 16)} Edit answer</button></div>` : ''}</div>` :
      !canSubmit && !m ? `<div class="banner wn">${ic('lock', 18)}<span>This ${kindName(x).toLowerCase()} is closed. New answers can't be posted.</span></div>` :
      `<form data-form="answer-submit" data-id="${id}" class="card" novalidate><div style="margin-bottom:8px">${tag(x)}</div><div class="field" data-field="text" style="margin-bottom:10px"><label for="f_text">Your answer</label><textarea id="f_text" name="text" rows="6" maxlength="3000" placeholder="Type your answer…">${esc(dr.text)}</textarea><small class="err" hidden></small></div>
      <div class="pdf-field">${dr.atts.map((a) => pdfChip(a, { removable: true })).join('')}</div><button type="button" class="btn outline sm" data-a="ans-attach" data-id="${id}">${ic('clip', 16)} Attach PDF</button>${pdfNote}
      <div class="form-err" hidden></div><button class="btn primary block" style="margin-top:14px">${ic('send', 18)} ${m ? 'Repost answer' : 'Post answer'}</button><p class="muted" style="font-size:12.5px;margin-top:8px">${lead ? 'Answers from leaders are approved automatically.' : c.features.reviewAnswers ? 'Leaders review answers before other students can see them.' : 'Your answer is visible to your class once posted.'}</p></form>`;
    const visible = all.filter((a) => lead || a.authorId === me().id || !c.features.reviewAnswers || a.status === 'Approved').sort((a, b) => b.ts - a.ts);
    return `${header({ title: lead ? 'Answers' : 'Answer', sub: x.title, back: '/answers' })}${qCard}
    ${lead && !mod ? `<div class="banner wn">${ic('lock', 18)}<span>You can read answers, but approving or removing needs the "Moderate answers" permission.</span></div>` : ''}
    <div class="sec-h"><h2>Your answer</h2></div>${mineHTML}
    <div class="sec-h"><h2>${lead ? `${all.length} answer${all.length === 1 ? '' : 's'}` : 'Responses'}</h2></div>
    ${lead || visible.length ? (visible.length ? visible.map((a) => subCard(a, lead && mod && a.authorId !== me().id, false)).join('') : empty({ icon: 'reply', title: 'No answers yet', text: 'Answers will appear here.' })) : `<p class="muted" style="font-size:13.5px">${c.features.reviewAnswers ? 'You see your own answer and answers approved by leaders.' : 'No answers yet.'}</p>`}`;
  },
};

registerForms({
  'answer-submit': (f) => {
    const id = f.dataset.id; const dr = drafts[id]; const text = f.text.value.trim(); dr.text = text;
    const er = f.querySelector('.form-err');
    if (text.length < 5 && !dr.atts.length) { er.textContent = 'Write an answer (at least 5 characters) or attach a PDF.'; er.hidden = false; return; }
    const d = cdata(); const x = item(id); if (!x || x.status !== 'Open') { er.textContent = 'This is no longer open for answers.'; er.hidden = false; return; }
    const m = mine(id); const status = isLeader() ? 'Approved' : 'Pending review';
    if (m) Object.assign(m, { text, attachments: dr.atts, ts: Date.now(), status, note: '' });
    else d.answers.push({ id: uid('an'), qid: id, authorId: me().id, text, attachments: dr.atts, ts: Date.now(), status });
    const posted = m || d.answers[d.answers.length - 1];
    const tagged = new Set();
    const re = /@([A-Za-z0-9]{2,20})/g; let t;
    while ((t = re.exec(text))) { const o = S.users.find((u) => u.communityId === me().communityId && u.status === 'active' && u.username.toLowerCase() === t[1].toLowerCase()); if (o && o.id !== me().id) tagged.add(o.id); }
    if (tagged.size) notify([...tagged], { type: 'mention', title: `${me().username} mentioned you`, body: `In an answer to "${x.title}"`, route: '/answers/' + id });
    if (!isLeader()) notify(S.users.filter((u) => u.communityId === me().communityId && u.role === 'leader' && u.status === 'active' && !tagged.has(u.id) && (u.founding || u.perms?.answers)).map((u) => u.id), { type: 'answer', title: 'New answer posted', body: `${me().username} answered "${x.title}"`, route: '/answers/' + id });
    delete drafts[id]; toast('Answer posted.', 'ok'); rerender();
  },
});
registerActions({
  'ans-attach': async (el) => {
    const id = el.dataset.id; const dr = drafts[id]; const ta = document.getElementById('f_text'); if (ta) dr.text = ta.value;
    const r = await pickPdf(); if (!r) return; if (r.error) return toast(r.error, 'err'); dr.atts.push(r.file); rerender();
  },
  'ans-edit': (el) => { const m = mine(el.dataset.id); drafts[el.dataset.id] = { text: m.text, atts: [...m.attachments], editing: true }; rerender(); },
  'a-tab': (el) => { aTab = el.dataset.t; rerender(); },
  'ans-approve': (el) => { const a = cdata().answers.find((x) => x.id === el.dataset.id); a.status = 'Approved'; a.note = ''; notify([a.authorId], { type: 'answer', title: 'Your answer was approved', body: item(a.qid)?.title || '', route: '/answers/' + a.qid }); toast('Approved.', 'ok'); rerender(); },
  'ans-revise': (el) => {
    const a = cdata().answers.find((x) => x.id === el.dataset.id);
    openForm({ title: 'Request revision', submitLabel: 'Send to student', fields: [{ name: 'note', label: 'What should the student fix?', type: 'textarea', rows: 3, required: true, minLen: 5, max: 400 }],
      onSubmit: (v) => { a.status = 'Needs revision'; a.note = v.note; notify([a.authorId], { type: 'answer', title: 'Revision requested on your answer', body: v.note, route: '/answers/' + a.qid }); toast('Revision requested.', 'ok'); rerender(); } });
  },
  'ans-del': async (el) => { if (await confirmDialog({ title: 'Remove submission?', message: 'The student can submit again while the question is open.', confirmLabel: 'Remove', danger: true })) { const d = cdata(); d.answers = d.answers.filter((x) => x.id !== el.dataset.id); toast('Submission removed.', 'ok'); rerender(); } },
});
