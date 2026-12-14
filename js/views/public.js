// Public screens: landing, account type, registration (student + leader), login, application status, school directory.
import { ic, logoFull, logoMark } from '../core/icons.js';
import { esc, ago } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { registerActions, fieldErr, confirmDialog, toast, openSheet } from '../core/ui.js';
import { registerForms, registerChanges, registerInputs } from '../core/events.js';
import { themeToggle } from '../core/theme.js';
import { installButton } from '../core/pwa.js';
import { enterExample } from '../core/sandbox.js';
import { signUpAccount, signInAccount, signOutAccount, deleteAccount, authConfigured, authStatusMessage, resubmitLeaderApplication, resolveInvite, resetPassword } from '../core/auth.js';
import {
  S, LEVELS, POSITIONS, me, communityOf, findCommunity, logout,
  membersOf, positionOf, communityName, cleanName, schoolMatch, deptMatch, joinableSchools, joinableDepts, joinableLevels, registeredSchools, registeredDepts, registeredLevels,
  levelsInDept,
} from '../core/store.js';

const fld = (name, label, input, hint = '') => `<div class="field" data-field="${name}"><label for="f_${name}">${label}</label>${input}${hint ? `<small class="muted">${hint}</small>` : ''}<small class="err" hidden></small></div>`;
const top = (back) => `<div class="plain-top"><a class="icon-btn" href="#${back}" data-back="${back}" aria-label="Back">${ic('back')}</a>${logoFull(34)}${themeToggle()}</div>`;
const opts = (list, val, ph) => `<option value="">${esc(ph)}</option>${list.map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(val) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}`;
const clearErr = (f) => { f.querySelectorAll('.err').forEach((e) => (e.hidden = true)); f.querySelectorAll('.has-err').forEach((e) => e.classList.remove('has-err')); };

const eyeBtn = `<button type="button" class="pw-eye" data-a="pw-toggle" aria-label="Show password" aria-pressed="false">${ic('eye', 19)}</button>`;
const pwInput = (autocomplete, placeholder) => `<div class="pw-wrap"><input id="f_password" name="password" type="password" autocomplete="${autocomplete}" placeholder="${placeholder}" required>${eyeBtn}</div>`;
const pwField = (label = 'Password') => fld('password', label, pwInput('new-password', 'At least 8 characters'), 'Use at least 8 characters with a letter and a number.');
export const SUPPORT_EMAIL = 'priestleyayeni@gmail.com';
const supportLine = () => `<p class="support-line">${ic('mail', 15)}<span>Suggestions or complaints? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></span></p>`;
const aside = (title, text) => `<aside class="auth-aside">${logoFull(44)}<div><h2>${title}</h2><p style="margin-top:12px">${text}</p></div>
  <div class="aside-points"><div class="aside-point"><span class="li-ic">${ic('chat', 18)}</span>Class chat, groups and private messages</div><div class="aside-point"><span class="li-ic or">${ic('clipboard', 18)}</span>Assignments, announcements and timetables</div><div class="aside-point"><span class="li-ic gr">${ic('book', 18)}</span>PDF resources and text messaging in one place</div></div></aside>`;
const authWrap = (a, inner) => `<div class="plain"><div class="auth">${a}<div class="plain-in">${inner}</div></div></div>`;
const authNotice = () => !authConfigured()
  ? `<div class="banner wn" role="status">${ic('info',18)}<span>The secure account service is not configured yet. Please try again later.</span></div>`
  : (authStatusMessage() ? `<div class="banner wn" role="status">${ic('alert',18)}<span>${esc(authStatusMessage())}</span></div>` : '');

/* ---------- landing ---------- */
export const landing = {
  shell: 'plain',
  render() {
    return `<div class="landing">
    <svg class="swoosh" viewBox="0 0 620 320" aria-hidden="true"><path class="sw1" d="M0 250C140 270 330 230 470 130S600 20 620 0V320H0z"/><path class="sw2" d="M0 285C160 300 340 250 490 150 560 100 600 60 620 36V80C560 130 470 200 360 250S120 310 0 310z"/><path class="sw3" d="M0 310C150 322 330 285 470 205 540 165 590 130 620 100V130C540 190 450 250 330 290S100 330 0 330z"/></svg>
    <header class="landing-top">${logoFull(40)}<div class="row">${themeToggle()}${installButton('btn outline sm', 'Install App')}<a class="btn primary sm" href="#/login">Log In</a></div></header>
    <main class="landing-body"><div>
      <span class="eyebrow"><i></i>For students and class representatives</span>
      <h1 class="display">One school.<br>Every class.<br><em>Connected.</em></h1>
      <p class="subtitle">Your complete academic communication platform. Connect with your classmates, access resources and stay organized.</p>
      <div class="land-actions"><a class="btn orange lg" href="#/account-type">Sign Up</a><a class="btn outline lg" href="#/login">Log In</a></div>
      <p class="land-links"><a href="#/directory">${ic('globe', 16)} Browse schools</a><span>·</span><button class="link-btn" data-a="example-open">${ic('eye', 16)} Explore an example</button></p>
      <div class="mini-grid"><div class="mini"><span class="mi">${ic('chat', 18)}</span>General chat</div><div class="mini"><span class="mi">${ic('megaphone', 18)}</span>Announcements</div><div class="mini"><span class="mi">${ic('clipboard', 18)}</span>Assignments</div><div class="mini"><span class="mi">${ic('help', 18)}</span>Questions</div><div class="mini"><span class="mi">${ic('calendar', 18)}</span>Timetables</div><div class="mini"><span class="mi">${ic('message-square', 18)}</span>Text messaging</div></div>
    </div>
    <div class="land-visual"><div class="phone-demo"><div class="ph-head"><div class="row">${logoMark(34)}<div><b>Your class, together</b><small>Chat · Resources · Assignments</small></div></div></div>
      <div class="ph-tiles"><div><span>${ic('chat', 18)}</span>Chat</div><div><span>${ic('book', 18)}</span>Resources</div><div><span>${ic('clipboard', 18)}</span>Tasks</div><div><span>${ic('calendar', 18)}</span>Timetable</div><div><span>${ic('info', 18)}</span>Class Info</div><div><span>${ic('megaphone', 18)}</span>News</div></div>
      <div class="ph-msg"><span>Reminder: timetable updated</span><span class="me">Thanks, got it</span></div></div></div>
    </main>
    <footer class="land-foot"><span>Suggestions or complaints? <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></span><span>Platform managed by the founding administrator, aypriestley</span></footer></div>`;
  },
};
registerActions({
  'example-open': () => {
    import('../core/ui.js').then(({ openSheet }) => {
      const s = openSheet(`<div class="sheet-h"><h3>Explore an example</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <p class="muted">See how CLASS CONNECT works with a made-up sample community. It runs in a separate sandbox: nothing is saved, nothing is shared and it never appears in the real school directory.</p>
      <div class="stack" style="margin-top:14px"><button class="btn primary block" data-role="student">${ic('cap', 18)} Join a community (example)</button><button class="btn outline block" data-role="leader">${ic('crown', 18)} View as a Founding Leader</button></div>`);
      s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-role]'); if (!b) return; s.close(); enterExample(b.dataset.role); go(b.dataset.role === 'leader' ? '/leader' : '/home', { replace: true }); });
    });
  },
});

/* ---------- account type ---------- */
export const accountType = {
  shell: 'plain',
  render() {
    return authWrap(aside('Join your class, <em>not just a group chat.</em>', 'Lead a class by registering as a leader, or join a community a leader has already created. Each person can only have one account.'), `${top('/')}<h1 class="page-t">Create account</h1><p class="page-s">How do you want to start?</p>
    <div class="choice-grid"><a class="choice" href="#/register/student"><span class="choice-ic">${ic('cap', 32)}</span><span>Join a community</span><small>Choose from communities leaders have already created</small></a>
    <a class="choice or" href="#/register/leader"><span class="choice-ic">${ic('crown', 32)}</span><span>Register as a leader</span><small>Create a community or apply to lead one</small></a></div>
    <p class="steps-note">${ic('info', 18)}<span>Each person can only have one account.</span></p>
    <p class="auth-foot">Already have an account? <a href="#/login">Log in</a></p>${supportLine()}`);
  },
};

/* ---------- STUDENT registration: choose only from records leaders have established ---------- */
const st = { schoolId: '', deptId: '', level: '' };
const studentSelects = () => {
  const schools = registeredSchools();
  const depts = st.schoolId ? registeredDepts(st.schoolId) : [];
  const levels = st.deptId ? registeredLevels(st.deptId) : [];
  return `${fld('schoolId', 'School', `<select name="schoolId" id="f_schoolId" data-change="reg-student">${opts(schools.map((s) => ({ v: s.id, l: s.name })), st.schoolId, 'Select your school')}</select>`)}
  ${fld('deptId', 'Department', `<select name="deptId" id="f_deptId" data-change="reg-student" ${st.schoolId ? '' : 'disabled'}>${opts(depts.map((d) => ({ v: d.id, l: d.name })), st.deptId, st.schoolId ? 'Select your department' : 'Choose a school first')}</select>`)}
  ${fld('level', 'Level', `<select name="level" id="f_level" data-change="reg-student" ${st.deptId ? '' : 'disabled'}>${opts(levels.map((l) => ({ v: l, l: l + ' Level' })), st.level, st.deptId ? 'Select your level' : 'Choose a department first')}</select>`)}`;
};
const studentPanel = () => {
  if (!st.level) return `<div class="steps-note">${ic('info', 18)}<span>Choose a school, department and level already registered by a leader. You can join once that community is published.</span></div>`;
  const c = findCommunity(st.schoolId, st.deptId, st.level);
  if (!c || c.status !== 'published') return `<div class="banner wn">${ic('hourglass', 20)}<div><b>This community is not open yet</b><br>Its leader hasn't published it.</div></div>`;
  return `<div class="path"><b>${esc(c.school)}</b>${ic('chevR', 14)}<b>${esc(c.dept)}</b>${ic('chevR', 14)}<b>${c.level} Level</b></div><div class="banner">${ic('check', 20)}<div><b>${esc(communityName(c))} Community found</b><br>${membersOf(c.id).length} member${membersOf(c.id).length === 1 ? '' : 's'}. You can join it now.</div></div>`;
};
export const registerStudent = {
  shell: 'plain',
  render() {
    const none = registeredSchools().length === 0;
    return authWrap(aside('Find your class and <em>get connected.</em>', 'Pick your school, department and level from communities that class leaders have already created.'), `${top('/account-type')}<h1 class="page-t">Join a community</h1><p class="page-s">Only communities created by leaders can be joined</p>${authNotice()}
    ${none ? `<div class="card empty" style="margin-bottom:14px"><span class="empty-ic">${ic('globe', 28)}</span><h3>No communities yet</h3><p>You can only join communities that class leaders have created. Ask your class representative to register as a leader first, or register as a leader if that is you.</p><a class="btn orange sm" href="#/register/leader">Register as a leader</a></div>` : `
    <form data-form="register-student" novalidate>
      ${fld('username', 'Username', '<input id="f_username" name="username" maxlength="20" pattern="[A-Za-z0-9]{3,20}" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="e.g. JohnDoe">', '3–20 letters and numbers only.')}
            <div id="sel">${studentSelects()}</div><div id="match">${studentPanel()}</div>
      ${fld('email', 'Email', '<input id="f_email" name="email" type="email" maxlength="120" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com">', 'Used to recover your account. One email = one account.')}
      ${pwField('Create a password')}
      <button class="btn primary block" type="submit" >Join Community</button></form>`}
    <p class="auth-foot">Already registered? <a href="#/login">Log in</a></p>${supportLine()}`);
  },
};
registerChanges({
  'reg-student': (el) => {
    const f = el.closest('form');
    if (el.name === 'schoolId') { st.schoolId = el.value; st.deptId = ''; st.level = ''; }
    if (el.name === 'deptId') { st.deptId = el.value; st.level = ''; }
    if (el.name === 'level') st.level = el.value;
    const keep = { u: f.username.value, p: f.password.value };
    f.querySelector('#sel').innerHTML = studentSelects();
    f.querySelector('#match').innerHTML = studentPanel();
    f.username.value = keep.u; f.password.value = keep.p;
    f.querySelector('#' + (el.name === 'schoolId' ? 'f_deptId' : el.name === 'deptId' ? 'f_level' : 'f_level'))?.focus?.();
  },
  'reg-position': (el) => { el.closest('form').querySelector('[data-other]').hidden = el.value !== 'Other'; },
  'reg-level-l': () => liveHint(document.querySelector('form[data-form="register-leader"]')),
});

/* ---------- LEADER registration: type school + department; duplicates are detected ---------- */
const ov = { school: false, dept: false };
function resolveNames(f) {
  const sName = cleanName(f.school.value), dName = cleanName(f.dept.value);
  const sm = sName ? schoolMatch(sName) : { kind: 'new', rec: null };
  const schoolRec = sm.kind === 'exact' ? sm.rec : null;
  const dm = dName && schoolRec ? deptMatch(schoolRec.id, dName) : { kind: 'new', rec: null };
  const deptRec = dm.kind === 'exact' ? dm.rec : null;
  return { sName, dName, sm, dm, schoolRec, deptRec, level: f.level.value };
}
const nearBox = (what, typed, rec, useAct, keepAct) => `<div class="banner or"><div>${ic('alert', 18)} <b>Did you mean “${esc(rec.name)}”?</b><br><small>“${esc(typed)}” looks very similar to a ${what} that already exists. Using the existing record avoids duplicates.</small><div class="rowbtns"><button type="button" class="btn primary sm" data-a="${useAct}" data-v="${esc(rec.name)}">Use “${esc(rec.name)}”</button><button type="button" class="btn ghost sm" data-a="${keepAct}">No, it's different</button></div></div></div>`;
function liveHint(f) {
  if (!f) return { blocked: false };
  const r = resolveNames(f);
  let html = '';
  let blocked = false;
  if (r.sName) {
    if (r.sm.kind === 'exact') html += `<div class="banner">${ic('check', 20)}<span><b>${esc(r.sm.rec.name)}</b> is already on CLASS CONNECT. Your department will be added to it.</span></div>`;
    else if (r.sm.kind === 'near' && !ov.school) { html += nearBox('school', r.sName, r.sm.rec, 'use-school', 'keep-school'); blocked = true; }
    else html += `<div class="banner or">${ic('plus', 20)}<span><b>${esc(r.sName)}</b> is new. It will be added to the school directory.</span></div>`;
  }
  if (r.dName && !blocked) {
    if (r.dm.kind === 'exact') html += `<div class="banner">${ic('check', 20)}<span><b>${esc(r.dm.rec.name)}</b> already exists at this school.</span></div>`;
    else if (r.dm.kind === 'near' && !ov.dept) { html += nearBox('department', r.dName, r.dm.rec, 'use-dept', 'keep-dept'); blocked = true; }
    else html += `<div class="banner or">${ic('plus', 20)}<span><b>${esc(r.dName)}</b> is new and will be added to ${esc(r.sName || 'the school')}.</span></div>`;
  }
  if (r.sName && r.dName && r.level && !blocked) {
    const exists = r.schoolRec && r.deptRec ? findCommunity(r.schoolRec.id, r.deptRec.id, r.level) : null;
    const futaCs = r.sName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim() === 'federal university of technology akure' && r.dName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim() === 'computer science';
    html += futaCs
      ? `<div class="banner">${ic('check', 20)}<div><b>Computer Science class representatives can register now</b><br>This leader account becomes active without platform approval. The app administrator can still see and manage all leaders.</div></div>`
      : exists?.hasActiveLeader
        ? `<div class="banner wn">${ic('hourglass', 20)}<div><b>${esc(exists.dept)} ${r.level} Level already has an active leader</b><br>Your application goes to an active leader of this same class community for approval.</div></div>`
        : `<div class="banner">${ic('crown', 20)}<div><b>You'll lead this class community</b><br>No active leader exists for this ${esc(r.dName)} ${r.level} Level community, so you can establish it without approval.</div></div>`;
  }
  f.querySelector('#match').innerHTML = html;
  return { blocked, r };
}
registerInputs({
  'lead-live': (el) => { if (el.name === 'school') ov.school = false; if (el.name === 'dept') ov.dept = false; liveHint(el.closest('form')); },
  'admin-name': (el) => { const box = el.closest('form')?.querySelector('#admin-key-field'); if (box) box.hidden = el.value.trim().toLowerCase() !== 'aypriestley'; },
});
registerActions({
  'use-school': (el) => { const f = el.closest('form'); f.school.value = el.dataset.v; ov.school = false; liveHint(f); },
  'keep-school': (el) => { ov.school = true; liveHint(el.closest('form')); },
  'use-dept': (el) => { const f = el.closest('form'); f.dept.value = el.dataset.v; ov.dept = false; liveHint(f); },
  'keep-dept': (el) => { ov.dept = true; liveHint(el.closest('form')); },
});
export const registerLeader = {
  shell: 'plain',
  render() {
    ov.school = ov.dept = false;
    return authWrap(aside('Lead your class <em>with the right tools.</em>', 'Create your class community or apply to lead an existing one.'), `${top('/account-type')}<h1 class="page-t">Leader registration</h1><p class="page-s">Establish your class community, or apply to lead an existing one</p>${authNotice()}
    <form data-form="register-leader" novalidate>
      ${fld('username', 'Username', '<input id="f_username" name="username" maxlength="20" pattern="[A-Za-z0-9]{3,20}" autocomplete="username" autocapitalize="off" spellcheck="false" data-input="admin-name" placeholder="e.g. Leader01">', '3–20 letters and numbers only.')}
      <div id="admin-key-field" hidden>${fld('adminSetupKey', 'Administrator setup key', '<input id="f_adminSetupKey" name="adminSetupKey" type="password" autocomplete="off" placeholder="Enter the private setup key">', 'Only the project owner should have this key.')}</div>
            ${fld('school', 'School name', '<input id="f_school" name="school" maxlength="90" autocomplete="off" data-input="lead-live" placeholder="Full name, e.g. Federal University of Technology, Akure">', 'Type the institution\'s full official name.')}
      ${fld('dept', 'Department name', '<input id="f_dept" name="dept" maxlength="80" autocomplete="off" data-input="lead-live" placeholder="Full name, e.g. Computer Science">')}
      ${fld('level', 'Level', `<select name="level" id="f_level" data-change="reg-level-l"><option value="">Select level</option>${LEVELS.map((l) => `<option value="${l}">${l} Level</option>`).join('')}</select>`)}
      ${fld('position', 'Leadership position', `<select name="position" id="f_position" data-change="reg-position"><option value="">Select position</option>${POSITIONS.map((p) => `<option>${p}</option>`).join('')}</select>`)}
      <div data-other hidden>${fld('custom', 'Your position', '<input id="f_custom" name="custom" maxlength="40" placeholder="e.g. Social Director">')}</div>
      ${fld('email', 'Email', '<input id="f_email" name="email" type="email" maxlength="120" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com">', 'Used to recover your account. One email = one account.')}
      ${pwField('Create a password')}
      <div id="match"></div>
      <button class="btn orange block" type="submit" >Register as Leader</button></form>
    <p class="auth-foot">Already registered? <a href="#/login">Log in</a></p>${supportLine()}`);
  },
};

const checkUser = (f) => {
  const u = f.username.value.trim();
  if (!/^[A-Za-z0-9]{3,20}$/.test(u)) { fieldErr(f, 'username', 'Use 3–20 letters and numbers only.'); return null; }
  return u;
};
const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwertyui', 'qwerty123', 'iloveyou', 'abc12345', '11111111', '00000000', 'admin123', 'welcome1', 'letmein1', 'classconnect']);
const checkPw = (f) => {
  const pw = f.password.value, un = (f.username?.value || '').trim().toLowerCase();
  if (pw.length < 8) { fieldErr(f, 'password', 'Use at least 8 characters.'); return false; }
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) { fieldErr(f, 'password', 'Include at least one letter and one number.'); return false; }
  if (COMMON.has(pw.toLowerCase()) || (un && pw.toLowerCase().includes(un))) { fieldErr(f, 'password', 'That password is too easy to guess. Choose another.'); return false; }
  return true;
};

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const checkEmail = (f) => {
  const v = f.email.value.trim().toLowerCase();
  if (!EMAIL_RE.test(v)) { fieldErr(f, 'email', 'Enter a valid email address.'); return null; }
  return v;
};
/** Shows the one-time recovery code and only continues once the person confirms they saved it. */
export function showRecoveryCode(code, then) {
  if (!code) { then?.(); return; }
  const s = openSheet(`<div class="sheet-h"><h3>Save your recovery code</h3></div>
    <p class="muted" style="font-size:13.5px">If you forget your password, this code and your email are the only way back into your account. It is shown <b>once</b>, so write it down or screenshot it now.</p>
    <div class="card" style="text-align:center;margin:12px 0"><b style="font-size:20px;letter-spacing:.12em;font-family:ui-monospace,monospace" data-rc>${esc(code)}</b></div>
    <div class="sheet-actions"><button class="btn outline" data-copy>Copy code</button><button class="btn orange" data-done>I have saved it</button></div>`);
  s.el.querySelector('[data-copy]').addEventListener('click', async () => { try { await navigator.clipboard.writeText(code); toast('Recovery code copied.', 'ok'); } catch { toast('Copy failed. Please write the code down.', 'err'); } });
  s.el.querySelector('[data-done]').addEventListener('click', () => { s.close(); then?.(); });
}
const busy = (f, on, label = 'Please wait…') => { const b = f.querySelector('button[type=submit]'); if (!b) return; b.dataset.readyLabel ||= b.textContent; b.disabled = on; b.setAttribute('aria-busy', String(on)); b.textContent = on ? label : b.dataset.readyLabel; };
const registrationError = (f, e) => {
  busy(f, false);
  if (e?.code === 'USERNAME_TAKEN') {
    fieldErr(f, 'username', e.message);
    f.username.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    return;
  }
  toast(e.message || 'Could not create the account. Please try again.', 'err');
};
const accountRoute = (u) => u.role === 'leader' && u.status !== 'active' ? '/status'
  : u.role === 'leader' ? (communityOf(u)?.status === 'setup' ? '/setup' : '/leader') : '/home';

registerForms({
  'register-student': async (f) => {
    clearErr(f);
    const u = checkUser(f);
    let ok = true;
    if (!st.schoolId) { fieldErr(f, 'schoolId', 'Choose your school.'); ok = false; }
    else if (!st.deptId) { fieldErr(f, 'deptId', 'Choose your department.'); ok = false; }
    else if (!st.level) { fieldErr(f, 'level', 'Choose your level.'); ok = false; }
    const email = checkEmail(f);
    if (!checkPw(f) || !u || !ok || !email) return;
    const c = findCommunity(st.schoolId, st.deptId, st.level);
    if (!c || c.status !== 'published') return fieldErr(f, 'level', 'That community is not open yet.');
    busy(f, true, 'Creating account…');
    try {
      const result = await signUpAccount({ password: f.password.value, username: u, role: 'student', email, schoolName: c.school, departmentName: c.dept, level: c.level, communityId: c.id });
      st.schoolId = st.deptId = st.level = '';
      toast(`Welcome, ${u}!`, 'ok'); showRecoveryCode(result.recoveryCode, () => go('/home', { replace: true }));
    } catch (e) { registrationError(f, e); }
  },
  'register-leader': async (f) => {
    clearErr(f);
    const u = checkUser(f);
    const { blocked, r } = liveHint(f);
    let ok = true;
    if (r.sName.length < 3) { fieldErr(f, 'school', 'Enter the school\'s full name.'); ok = false; }
    if (r.dName.length < 2) { fieldErr(f, 'dept', 'Enter the department\'s full name.'); ok = false; }
    if (!r.level) { fieldErr(f, 'level', 'Select your level.'); ok = false; }
    if (!f.position.value) { fieldErr(f, 'position', 'Select a leadership position.'); ok = false; }
    let custom = '';
    if (f.position.value === 'Other') { custom = cleanName(f.custom.value); if (custom.length < 3) { fieldErr(f, 'custom', 'Enter your position (at least 3 characters).'); ok = false; } }
    if (blocked) { fieldErr(f, r.sm.kind === 'near' && !ov.school ? 'school' : 'dept', 'Please confirm the match shown below the form.'); ok = false; }
    const email = checkEmail(f);
    if (!checkPw(f) || !u || !ok || !email) return;
    busy(f, true, 'Creating account…');
    try {
      const result = await signUpAccount({ password: f.password.value, username: u, role: 'leader', email, schoolName: r.sName, departmentName: r.dName, level: Number(r.level), position: f.position.value, customPosition: custom, adminSetupKey: f.adminSetupKey?.value || '' });
      const user = result.user;
      toast(user?.bootstrapLeader ? 'Your class representative account is active.' : user?.founding ? 'Community created. You are its Founding Leader.' : 'Your leader account has been created.', 'ok');
      showRecoveryCode(result.recoveryCode, () => go(accountRoute(user), { replace: true }));
    } catch (e) { registrationError(f, e); }
  },
  'forgot-reset': async (f) => {
    clearErr(f);
    const email = f.email.value.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return fieldErr(f, 'email', 'Enter the email on your account.');
    if (!f.recoveryCode.value.trim()) return fieldErr(f, 'recoveryCode', 'Enter your recovery code.');
    if (!checkPw(f)) return;
    busy(f, true, 'Updating password…');
    try {
      const result = await resetPassword(email, f.recoveryCode.value, f.password.value);
      toast('Password changed. You are signed in.', 'ok');
      showRecoveryCode(result.recoveryCode, () => go(accountRoute(result.user), { replace: true }));
    } catch (e) { busy(f, false); fieldErr(f, 'recoveryCode', e.message || 'Could not reset the password.'); }
  },
  login: async (f) => {
    clearErr(f);
    if (!f.username.value.trim()) return fieldErr(f, 'username', 'Enter your username.');
    if (!f.password.value) return fieldErr(f, 'password', 'Enter your password.');
    busy(f, true, 'Signing in…');
    try {
      const user = await signInAccount(f.username.value, f.password.value);
      if (!user) throw new Error('Your account could not be loaded. Check your username and password.');
      go(accountRoute(user), { replace: true });
    } catch (e) { busy(f, false); fieldErr(f, 'password', e.message || 'Sign-in failed.'); }
  },
});

/* ---------- login ---------- */
export const loginView = {
  shell: 'plain',
  render() {
    return authWrap(aside('Welcome back to <em>your class.</em>', 'Pick up your chats, assignments and announcements where you left off.'), `${top('/')}<h1 class="page-t">Welcome back</h1><p class="page-s">Log in to your class community</p>
    ${authNotice()}<form data-form="login" novalidate>${fld('username', 'Username', '<input id="f_username" name="username" type="text" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="Your username" required>')}
    ${fld('password', 'Password', pwInput('current-password', 'Your password'))}
    <button class="btn primary block" type="submit">Log In</button></form>
    <p class="auth-foot"><a href="#/forgot">Forgot your password?</a></p>
    <p class="auth-foot">New here? <a href="#/account-type">Create account</a></p>${supportLine()}`);
  },
};

/* ---------- forgot password (email + one-time recovery code) ---------- */
export const forgot = {
  shell: 'plain',
  render() {
    return authWrap(aside('Back into <em>your class.</em>', 'Use the email on your account and the recovery code you saved when you registered.'), `${top('/login')}<h1 class="page-t">Reset your password</h1><p class="page-s">You need your email and your recovery code</p>
    ${authNotice()}<form data-form="forgot-reset" novalidate>
      ${fld('email', 'Email', '<input id="f_email" name="email" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com">')}
      ${fld('recoveryCode', 'Recovery code', '<input id="f_recoveryCode" name="recoveryCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX">')}
      ${pwField('New password')}
      <button class="btn primary block" type="submit">Reset password</button></form>
    <p class="auth-foot">Lost your recovery code? Write to <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> from your account email.</p>`);
  },
};

/* ---------- invite link: opens the join page with the class already chosen ---------- */
export const joinByCode = {
  shell: 'plain',
  render() {
    return authWrap(aside('You were invited to <em>join your class.</em>', 'Your class leader shared this link so you land in the right community.'), `${top('/')}<h1 class="page-t">Checking your invite…</h1><div id="invite-result" class="muted">One moment.</div>`);
  },
  async mount(root, params) {
    const box = root.querySelector('#invite-result');
    try {
      const c = await resolveInvite(params.code);
      st.schoolId = c.schoolId; st.deptId = c.deptId; st.level = String(c.level);
      go('/register/student', { replace: true });
    } catch (e) {
      if (box) box.innerHTML = `<div class="banner wn">${ic('alert', 18)}<span>${esc(e.message || 'That invite is not valid.')}</span></div><a class="btn primary block" href="#/register/student" style="margin-top:10px">Browse communities instead</a>`;
    }
  },
};
registerActions({
  'pw-toggle': (el) => {
    const input = el.closest('.pw-wrap')?.querySelector('input');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    el.innerHTML = ic(show ? 'eye-off' : 'eye', 19);
    el.setAttribute('aria-pressed', String(show));
    el.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  },
});

/* ---------- leader application status ---------- */
export const status = {
  shell: 'plain',
  render() {
    const u = me(); const c = communityOf(u);
    const rejected = u.status === 'rejected';
    const step = (cls, t, s) => `<div class="tl ${cls}"><i>${cls === 'done' ? ic('check', 14) : ''}</i><div><b>${t}</b><small>${s}</small></div></div>`;
    return `<div class="plain"><div class="plain-in">${top('/')}
    <div class="status-hero"><span class="status-ic ${rejected ? 'rd' : 'or'}">${ic(rejected ? 'close' : 'hourglass', 46)}</span>
    <h1 class="page-t" style="margin-top:0">${rejected ? 'Application not approved' : 'Application Submitted!'}</h1>
    <p class="page-s" style="margin-bottom:0">${rejected ? 'The leaders of this community did not approve your application.' : 'Your leadership application is pending approval.'}</p></div>
    <div class="timeline">${step('done', 'Application submitted', ago(u.appliedAt || Date.now()))}
      ${rejected ? step('done', 'Reviewed', 'A leader reviewed your application') + step('now', 'Not approved', 'You have no leader access') : step('now', 'Waiting for review', `An authorised leader of ${esc(c ? communityName(c) : 'the community')} will decide`) + step('', 'Decision', "You'll be notified here")}</div>
    <div class="card flat"><div class="kv"><span>Community</span><span>${esc(c ? `${c.school} · ${communityName(c)}` : '')}</span></div><div class="kv"><span>Position applied for</span><span>${esc(positionOf(u))}</span></div><div class="kv"><span>Access</span><span>${rejected ? 'None' : 'No admin access until approved'}</span></div></div>
    <div class="stack" style="margin-top:16px">${rejected ? `<button class="btn orange block" data-a="reapply">Apply again</button>` : `<button class="btn primary block" data-a="refresh-status">Check status</button><button class="btn danger-o block" data-a="cancel-leader-application">Cancel application &amp; delete account</button>`}<button class="btn outline block" data-a="do-logout">Log out</button></div></div></div>`;
  },
};
registerActions({
  'refresh-status': async () => { try { const sbUser = await import('../core/auth.js'); const u = await sbUser.hydrateSignedInUser(); if (u?.status === 'active') { toast('You were approved!', 'ok'); go(accountRoute(u)); } else { toast('Still pending.'); rerender(); } } catch (e) { toast(e.message || 'Could not refresh your application.', 'err'); } },
  'cancel-leader-application': async (el) => {
    if (!(await confirmDialog({ title: 'Cancel leader application?', message: 'This permanently removes your pending application and this account. You can then register again with the correct account type.', confirmLabel: 'Cancel application & delete account', danger: true }))) return;
    const label = el.textContent; el.disabled = true; el.setAttribute('aria-busy', 'true'); el.textContent = 'Cancelling application…';
    try { await deleteAccount(); logout(); go('/', { replace: true }); toast('Your application and account have been deleted.', 'ok'); }
    catch (e) { if (el.isConnected) { el.disabled = false; el.removeAttribute('aria-busy'); el.textContent = label; } toast(e.message || 'Could not cancel the application.', 'err'); }
  },
  reapply: async () => {
    if (!(await confirmDialog({ title: 'Apply again?', message: 'This sends a new application to the community leaders.', confirmLabel: 'Apply again' }))) return;
    try { await resubmitLeaderApplication(); toast('Your application has been resubmitted.', 'ok'); rerender(); } catch (e) { toast(e.message || 'Could not resubmit the application.', 'err'); }
  },
  'do-logout': async () => { try { await signOutAccount(); logout(); go('/', { replace: true }); } catch (e) { toast(e.message || 'Could not log out.', 'err'); } },
});

export const privacy = {
  shell: 'plain',
  render() {
    return `<div class="plain"><div class="plain-in">${top('/')}<h1 class="page-t">Privacy Policy</h1><p class="page-s">How CLASS CONNECT handles account and class information</p><div class="card"><h3>Information we use</h3><p class="muted">CLASS CONNECT uses the account details you provide, class membership information, messages, resources and activity needed to operate your community.</p><h3>How it is used</h3><p class="muted">Information is used to provide class communication, account recovery, moderation and platform maintenance. The founding administrator may review platform activity and remove accounts or communities when necessary to keep the service safe.</p><h3>Your choices</h3><p class="muted">You can log out, request account help, or delete your account from Account settings. For privacy questions, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p></div></div></div>`;
  },
};

/* ---------- public directory ---------- */
export const directory = {
  shell: 'plain',
  render() {
    const schools = joinableSchools();
    return `<div class="plain"><div class="plain-in" style="max-width:560px">${top('/')}<h1 class="page-t">Schools on CLASS CONNECT</h1><p class="page-s">Communities created by class leaders</p>
    ${schools.length ? schools.map((s) => `<div class="card" style="margin-bottom:12px"><div class="row"><span class="li-ic">${ic('cap', 20)}</span><h3 class="grow wrap-any">${esc(s.name)}</h3></div>
      ${joinableDepts(s.id).map((d) => `<div class="kv" style="align-items:flex-start"><span style="color:var(--ink)">${esc(d.name)}</span><span class="lvl-chips" style="justify-content:flex-end">${levelsInDept(d.id).filter((c) => c.status === 'published').map((c) => `<span class="badge">${c.level}L</span>`).join('')}</span></div>`).join('')}</div>`).join('')
      : `<div class="empty"><span class="empty-ic">${ic('globe', 28)}</span><h3>No schools yet</h3><p>Schools appear here once a class leader has created and published a community.</p><a class="btn orange sm" href="#/register/leader">Register as a leader</a></div>`}
    <a class="btn primary block" href="#/register/student" style="margin-top:8px">Join a community</a></div></div>`;
  },
};
