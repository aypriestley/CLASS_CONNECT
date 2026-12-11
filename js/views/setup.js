// Community setup wizard shown to a Founding Leader before the community goes live (6 steps).
import { ic, logoFull } from '../core/icons.js';
import { esc, uid } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { registerActions, confirmDialog, toast, fieldErr } from '../core/ui.js';
import { registerForms } from '../core/events.js';
import { flushSaveState, scheduleSaveState } from '../core/storage.js';
import { publishCommunity } from '../core/auth.js';
import { S, me, communityOf, cdata, communityName, logout, notify, levelsInDept } from '../core/store.js';

const TOTAL = 6;
const DEFAULT_CATS = [
  ['ORC', 'Official result check and registration documents'],
  ['Manuals', 'Lab and course manuals'],
  ['Timetables', 'Lecture and exam timetables'],
  ['Class Information', 'General information for the class'],
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const sync = () => {
  const c = communityOf();
  const d = document.getElementById('f_desc');
  if (d) c.description = d.value.trim();
};
const head = (n, t, s) => `<div class="progress" role="progressbar" aria-valuenow="${n}" aria-valuemin="1" aria-valuemax="${TOTAL}"><i style="width:${(n / TOTAL) * 100}%"></i></div><h1 class="page-t" style="text-align:left;font-size:22px">${t}</h1><p class="muted" style="margin:4px 0 16px">${s}</p>`;
const removable = (label, kind, id) => `<span class="badge">${esc(label)}<button type="button" class="icon-btn sm" style="width:20px;height:20px" data-a="setup-del" data-kind="${kind}" data-id="${esc(id)}" aria-label="Remove ${esc(label)}">${ic('close', 12)}</button></span>`;

const steps = {
  1(c) {
    return `${head(1, 'Department Identity', 'Confirm your department details')}
    <div class="card flat"><div class="kv"><span>School</span><span>${esc(c.school)}</span></div><div class="kv"><span>Department</span><span>${esc(c.dept)}</span></div><div class="kv"><span>Your community</span><span>${esc(communityName(c))}</span></div></div>
    <div class="field" style="margin-top:16px"><label for="f_desc">Short description (optional)</label><textarea id="f_desc" rows="3" maxlength="240" placeholder="What is this community for?">${esc(c.description)}</textarea></div>
    <div class="field"><label>Levels in this department</label><div class="lvl-chips">${levelsInDept(c.deptId).map((x) => `<span class="lvl-chip ${x.status === 'published' ? 'on' : x.id === c.id ? 'sel' : ''}">${x.level} Level${x.id === c.id ? ' (yours)' : ''}</span>`).join('')}</div><small class="muted">Each level has its own independent community, created by its own class leader. Students can join yours once you publish it.</small></div>`;
  },
  2(c) {
    const d = cdata();
    return `${head(2, 'Academic Categories', 'Choose the sections of your academic library and add course tags for assignments')}
    ${DEFAULT_CATS.map(([n, desc]) => { const on = d.categories.some((x) => x.name === n); return `<label class="toggle-card ${on ? 'on' : ''}"><span class="grow"><b>${n}</b><br><small class="muted">${desc}</small></span><input type="checkbox" class="switch" ${on ? 'checked' : ''} data-a="setup-cat" data-n="${n}"></label>`; }).join('')}
    <div class="hr"></div><h3>Courses (assignment categories)</h3><p class="muted" style="font-size:13.5px;margin:2px 0 10px">Used to tag assignments and questions.</p>
    <div class="row" style="flex-wrap:wrap;margin-bottom:10px">${c.courses.map((x) => removable(x, 'course', x)).join('')}</div>
    <form data-form="setup-add-course" class="row" novalidate><input name="course" maxlength="24" placeholder="e.g. CSC 101" style="flex:1" data-sync><button class="btn outline sm" style="min-height:48px">${ic('plus', 16)} Add</button></form><small class="err" id="course-err" hidden></small>`;
  },
  3(c) {
    const d = cdata();
    return `${head(3, 'Timetable & Class Information', 'Add your lecture timetable and the information students ask about most')}
    <h3>Timetable</h3>
    ${d.timetable.length ? `<div class="list" style="margin:10px 0">${d.timetable.map((t) => `<div class="slot"><span class="day-pill">${t.day}</span><div class="grow"><b>${esc(t.course)}</b><br><small class="muted">${esc(t.time)} · ${esc(t.venue)}</small></div><button class="icon-btn sm danger" data-a="setup-del" data-kind="slot" data-id="${t.id}" aria-label="Remove slot">${ic('trash', 16)}</button></div>`).join('')}</div>` : '<p class="muted" style="margin:6px 0 10px;font-size:13.5px">No lectures added yet. You can also upload a PDF timetable later.</p>'}
    <form data-form="setup-add-slot" novalidate class="card flat"><div class="row" style="margin-bottom:8px"><select name="day" style="max-width:96px">${DAYS.map((x) => `<option>${x}</option>`).join('')}</select><input name="time" placeholder="8:00 – 10:00" maxlength="20" style="flex:1"></div>
      <div class="row"><select name="course" style="flex:1">${c.courses.map((x) => `<option>${esc(x)}</option>`).join('')}</select><input name="venue" placeholder="Venue" maxlength="20" style="flex:1"></div><small class="err" id="slot-err" hidden></small>
      <button class="btn outline sm" style="margin-top:10px">${ic('plus', 16)} Add lecture</button></form>
    <div class="hr"></div><h3>Class information</h3>
    ${d.info.length ? `<div class="list" style="margin:10px 0">${d.info.map((i) => `<div class="li"><span class="li-t"><b>${esc(i.title)}</b><small>${esc(i.body)}</small></span><button class="icon-btn sm danger" data-a="setup-del" data-kind="info" data-id="${i.id}" aria-label="Remove">${ic('trash', 16)}</button></div>`).join('')}</div>` : ''}
    <form data-form="setup-add-info" novalidate class="card flat"><input name="title" placeholder="Title, e.g. Lecture venues" maxlength="60" style="margin-bottom:8px"><textarea name="body" rows="2" maxlength="300" placeholder="Details"></textarea><small class="err" id="info-err" hidden></small><button class="btn outline sm" style="margin-top:10px">${ic('plus', 16)} Add information</button></form>`;
  },
  4(c) {
    const F = (k, t, s) => `<label class="toggle-card ${c.features[k] ? 'on' : ''}"><span class="grow"><b>${t}</b><br><small class="muted">${s}</small></span><input type="checkbox" class="switch" ${c.features[k] ? 'checked' : ''} data-a="setup-feature" data-k="${k}"></label>`;
    return `${head(4, 'Questions, Answers & Announcements', 'Decide how academic communication works in your community')}
    ${F('questions', 'Questions', 'Leaders publish academic questions, with optional PDFs')}
    ${F('answers', 'Answers', 'Students submit text or PDF answers to published questions')}
    ${F('reviewAnswers', 'Review answers before class can see them', 'Only approved answers are visible to other students')}
    ${F('announcements', 'Announcements', 'Pin notices and attach PDFs')}
    ${F('ghost', 'Ghost Mode in General Chat', 'Students can post anonymously. Permitted leaders can identify senders')}`;
  },
  5(c) {
    const custom = cdata().categories.filter((x) => x.custom);
    return `${head(5, 'Custom Sections', 'Add your own PDF library sections, for example "Past Questions" or "Lab Reports"')}
    ${custom.length ? `<div class="list" style="margin-bottom:12px">${custom.map((x) => `<div class="li"><span class="li-ic or">${ic('folder', 20)}</span><span class="li-t"><b>${esc(x.name)}</b><small>${esc(x.desc || 'No description')}</small></span><button class="icon-btn sm danger" data-a="setup-del" data-kind="section" data-id="${x.id}" aria-label="Remove ${esc(x.name)}">${ic('trash', 16)}</button></div>`).join('')}</div>` : `<div class="banner">${ic('info', 20)}<span>No custom sections yet. This step is optional.</span></div>`}
    <form data-form="setup-add-section" novalidate class="card flat"><div class="field" data-field="name" style="margin-bottom:10px"><input name="name" maxlength="30" placeholder="Section name"><small class="err" hidden></small></div><input name="desc" maxlength="80" placeholder="Short description (optional)"><button class="btn outline sm" style="margin-top:10px">${ic('plus', 16)} Add section</button></form>`;
  },
  6(c) {
    const d = cdata();
    const row = (ico, t, v) => `<div class="li"><span class="li-ic">${ic(ico, 20)}</span><span class="li-t"><b>${t}</b></span><span class="li-end"><b style="color:var(--ink)">${v}</b></span></div>`;
    return `${head(6, 'Review & Publish', 'Check your community, then publish it so students can join')}
    <div class="list">${row('cap', 'Community', esc(communityName(c)))}${row('cap', 'Levels in department', levelsInDept(c.deptId).length)}${row('folder', 'Library sections', d.categories.length)}${row('book', 'Courses', c.courses.length)}${row('calendar', 'Timetable slots', d.timetable.length)}${row('info', 'Class info entries', d.info.length)}${row('help', 'Questions & answers', c.features.questions && c.features.answers ? 'On' : c.features.questions ? 'Questions only' : 'Off')}${row('megaphone', 'Announcements', c.features.announcements ? 'On' : 'Off')}${row('ghost', 'Ghost Mode', c.features.ghost ? 'On' : 'Off')}</div>
    <div class="banner or" style="margin-top:14px">${ic('info', 20)}<span>Once published, students from ${esc(c.school)} can join ${esc(communityName(c))}. You can change all of this later in Community settings.</span></div>`;
  },
};

export const setup = {
  shell: 'plain',
  render() {
    const c = communityOf();
    const n = c.setupStep || 1;
    const last = n === TOTAL;
    return `<div class="plain"><div class="plain-in" style="max-width:560px"><div class="plain-top"><button class="icon-btn" data-a="setup-back" aria-label="Back" ${n === 1 ? 'style="visibility:hidden"' : ''}>${ic('back')}</button>${logoFull(32)}<span class="icon-btn"></span></div>
    <p class="muted" style="text-align:center;font-size:13px;margin-bottom:6px">Community Setup · Step ${n} of ${TOTAL}</p>
    ${steps[n](c)}
    <div class="sticky-actions"><button class="btn ghost" data-a="${n === 1 ? 'setup-cancel' : 'setup-back'}" style="background:var(--teal-50)">${n === 1 ? 'Cancel' : 'Back'}</button>
      ${last ? `<button class="btn orange" data-a="setup-publish">${ic('check', 18)} Publish Community</button>` : `<button class="btn orange" data-a="setup-next">Next ${ic('chevR', 18)}</button>`}</div></div></div>`;
  },
};

registerActions({
  'setup-next': () => { sync(); const c = communityOf(); c.setupStep = Math.min(TOTAL, (c.setupStep || 1) + 1); scheduleSaveState(0); rerender(); scrollTo(0, 0); },
  'setup-back': () => { sync(); const c = communityOf(); c.setupStep = Math.max(1, (c.setupStep || 1) - 1); scheduleSaveState(0); rerender(); },
  'setup-cancel': async () => {
    if (await confirmDialog({ title: 'Leave setup?', message: 'Your community is created but not published. Log back in to continue from where you stopped.', confirmLabel: 'Leave setup' })) { logout(); go('/', { replace: true }); }
  },
  'setup-cat': (el) => {
    sync(); const d = cdata(); const n = el.dataset.n;
    const ex = d.categories.find((x) => x.name === n);
    if (ex) d.categories = d.categories.filter((x) => x !== ex);
    else d.categories.unshift({ id: uid('cat'), name: n, desc: '', visible: true, custom: false });
    scheduleSaveState(0);
    rerender();
  },
  'setup-feature': (el) => { sync(); const c = communityOf(); c.features[el.dataset.k] = el.checked; scheduleSaveState(0); rerender(); },
  'setup-del': (el) => {
    const d = cdata(); const c = communityOf(); const { kind, id } = el.dataset;
    if (kind === 'course') { if (c.courses.length <= 1) return toast('Keep at least one course.', 'err'); c.courses = c.courses.filter((x) => x !== id); }
    if (kind === 'slot') d.timetable = d.timetable.filter((x) => x.id !== id);
    if (kind === 'info') d.info = d.info.filter((x) => x.id !== id);
    if (kind === 'section') d.categories = d.categories.filter((x) => x.id !== id);
    scheduleSaveState(0);
    rerender();
  },
  'setup-publish': async () => {
    const c = communityOf();
    if (!(await confirmDialog({ title: 'Publish community?', message: `Students can join ${communityName(c)} immediately after you publish.`, confirmLabel: 'Publish Community' }))) return;
    c.status = 'published';
    c.setupStep = TOTAL;
    notify([me().id], { type: 'info', title: 'Community published', body: `${communityName(c)} is live. Share it with your classmates.`, route: '/leader' });
    try {
      await publishCommunity();
      if (!(await flushSaveState())) return toast('Your community is published, but the latest setup details are still syncing. Keep this page open and try again shortly.', 'err');
      toast('Community published!', 'ok');
      go('/leader', { replace: true });
    } catch (error) {
      c.status = 'setup';
      toast(error.message || 'The community could not be published yet.', 'err');
    }
  },
});

registerForms({
  'setup-add-course': (f) => {
    sync(); const c = communityOf(); const v = f.course.value.trim();
    const e = document.getElementById('course-err');
    if (v.length < 2) { e.textContent = 'Enter a course code or name.'; e.hidden = false; return; }
    if (c.courses.some((x) => x.toLowerCase() === v.toLowerCase())) { e.textContent = 'That course already exists.'; e.hidden = false; return; }
    c.courses = [...c.courses.filter((x) => x !== 'General' || c.courses.length === 1), v];
    if (c.courses.length > 1) c.courses = c.courses.filter((x) => x !== 'General');
    scheduleSaveState(0);
    rerender();
  },
  'setup-add-slot': (f) => {
    sync(); const e = document.getElementById('slot-err');
    if (!f.time.value.trim() || !f.venue.value.trim()) { e.textContent = 'Enter a time and venue.'; e.hidden = false; return; }
    cdata().timetable.push({ id: uid('t'), day: f.day.value, time: f.time.value.trim(), course: f.course.value, venue: f.venue.value.trim() });
    scheduleSaveState(0);
    rerender();
  },
  'setup-add-info': (f) => {
    sync(); const e = document.getElementById('info-err');
    if (!f.title.value.trim() || !f.body.value.trim()) { e.textContent = 'Add a title and some details.'; e.hidden = false; return; }
    cdata().info.push({ id: uid('i'), title: f.title.value.trim(), body: f.body.value.trim() });
    scheduleSaveState(0);
    rerender();
  },
  'setup-add-section': (f) => {
    sync(); const n = f.name.value.trim(); const d = cdata();
    if (n.length < 2) return fieldErr(f, 'name', 'Give the section a name.');
    if (d.categories.some((x) => x.name.toLowerCase() === n.toLowerCase())) return fieldErr(f, 'name', 'A section with that name exists.');
    d.categories.push({ id: uid('cat'), name: n, desc: f.desc.value.trim(), visible: true, custom: true });
    scheduleSaveState(0);
    rerender();
  },
});
