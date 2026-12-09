// Public screens: landing, account type, registration (student + leader), login, application status, school directory.
import { ic, logoFull, logoMark } from '../core/icons.js';
import { esc, ago } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { registerActions, fieldErr, confirmDialog, toast } from '../core/ui.js';
import { registerForms, registerChanges, registerInputs } from '../core/events.js';
import { themeToggle } from '../core/theme.js';
import { installButton } from '../core/pwa.js';
import { enterExample } from '../core/sandbox.js';
import { signUpAccount, signInAccount, signOutAccount, authConfigured, authStatusMessage, resubmitLeaderApplication } from '../core/auth.js';
import {
  S, LEVELS, POSITIONS, me, communityOf, findCommunity, logout,
  membersOf, positionOf, communityName, cleanName, schoolMatch, deptMatch, joinableSchools, joinableDepts, joinableLevels,
  levelsInDept,
} from '../core/store.js';

const fld = (name, label, input, hint = '') => `<div class="field" data-field="${name}"><label for="f_${name}">${label}</label>${input}${hint ? `<small class="muted">${hint}</small>` : ''}<small class="err" hidden></small></div>`;
const top = (back) => `<div class="plain-top"><a class="icon-btn" href="#${back}" aria-label="Back">${ic('back')}</a>${logoFull(34)}${themeToggle()}</div>`;
const opts = (list, val, ph) => `<option value="">${esc(ph)}</option>${list.map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(val) ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}`;
const clearErr = (f) => { f.querySelectorAll('.err').forEach((e) => (e.hidden = true)); f.querySelectorAll('.has-err').forEach((e) => e.classList.remove('has-err')); };
const emailField = () => fld('email', 'Email address', '<input id="f_email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required>', 'Used for secure Supabase sign-in and important account notices. Your username remains your public name.');
const pwField = (label = 'Password') => fld('password', label, '<input id="f_password" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters" required>', 'Use at least 8 characters with a letter and a number.');
const authNotice = () => !authConfigured()
  ? `<div class="banner wn" role="status">${ic('info',18)}<span>Supabase sign-in is not configured yet. Add the Supabase environment variables in Vercel before enabling registrations.</span></div>`
  : (authStatusMessage() ? `<div class="banner wn" role="status">${ic('alert',18)}<span>${esc(authStatusMessage())}</span></div>` : '');

/* ---------- landing ---------- */
export const landing = {
  shell: 'plain',
  render() {
    return `<div class="landing">
    <svg class="swoosh" viewBox="0 0 620 320" aria-hidden="true"><path class="sw1" d="M0 250C140 270 330 230 470 130S600 20 620 0V320H0z"/><path class="sw2" d="M0 285C160 300 340 250 490 150 560 100 600 60 620 36V80C560 130 470 200 360 250S120 310 0 310z"/><path class="sw3" d="M0 310C150 322 330 285 470 205 540 165 590 130 620 100V130C540 190 450 250 330 290S100 330 0 330z"/></svg>
    <header class="landing-top">${logoFull(40)}<div class="row">${themeToggle()}${installButton('btn outline sm', 'Install App')}</div></header>
    <main class="landing-body"><div>
      <h1 class="display">One school.<br>Every class.<br><em>Connected.</em></h1>
      <p class="subtitle">Your complete academic communication platform. Connect with your classmates, access resources and stay organized.</p>
      <div class="land-actions"><a class="btn orange lg" href="#/account-type">Sign Up</a><a class="btn outline lg" href="#/login">Log In</a></div>
      <div class="banner wn" role="note" style="margin-top:16px;max-width:470px">${ic('info', 18)}<span><b>Secure account setup.</b> Sign-in uses Supabase. Class content sync and realtime features must pass the release checks before real classes are onboarded.</span></div>
      <p class="land-links"><a href="#/directory">${ic('globe', 16)} Browse schools</a><span>·</span><button class="link-btn" data-a="example-open">${ic('eye', 16)} Explore an example</button></p>
      <div class="mini-grid"><div class="mini">${ic('chat', 24)}General Chat</div><div class="mini">${ic('book', 24)}Resources</div><div class="mini">${ic('clipboard', 24)}Assignments</div></div>
    </div>
    <div class="land-visual"><div class="phone-demo"><div class="ph-head"><div class="row">${logoMark(34)}<div><b>Welcome, Student</b><small>Computer Science · 100 Level</small></div></div></div>
      <div class="ph-tiles"><div>${ic('chat', 22)}Chat</div><div>${ic('book', 22)}Resources</div><div>${ic('clipboard', 22)}Assignments</div><div>${ic('calendar', 22)}Timetable</div><div>${ic('info', 22)}Class Info</div><div>${ic('megaphone', 22)}News</div></div></div></div>
    </main></div>`;
  },
};
registerActions({
  'example-open': () => {
    import('../core/ui.js').then(({ openSheet }) => {
      const s = openSheet(`<div class="sheet-h"><h3>Explore an example</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <p class="muted">See how CLASS CONNECT works with a made-up sample community. It runs in a separate sandbox: nothing is saved, nothing is shared and it never appears in the real school directory.</p>
      <div class="stack" style="margin-top:14px"><button class="btn primary block" data-role="student">${ic('cap', 18)} View as a student</button><button class="btn outline block" data-role="leader">${ic('crown', 18)} View as a Founding Leader</button></div>`);
      s.el.addEventListener('click', (e) => { const b = e.target.closest('[data-role]'); if (!b) return; s.close(); enterExample(b.dataset.role); go(b.dataset.role === 'leader' ? '/leader' : '/home', { replace: true }); });
    });
  },
});

/* ---------- account type ---------- */
export const accountType = {
  shell: 'plain',
  render() {
    return `<div class="plain"><div class="plain-in">${top('/')}<h1 class="page-t">Create Account</h1><p class="page-s">Choose your account type</p>
    <div class="choice-grid"><a class="choice" href="#/register/student">${ic('cap', 44)}<span>STUDENT</span><small>Join an existing community</small></a>
    <a class="choice or" href="#/register/leader">${ic('crown', 44)}<span>LEADER</span><small>Create or manage a community</small></a></div>
    <p class="muted" style="text-align:center;font-size:13.5px">Already have an account? <a href="#/login"><b>Log in</b></a></p></div></div>`;
  },
};

/* ---------- STUDENT registration: choose only from records leaders have established ---------- */
const st = { schoolId: '', deptId: '', level: '' };
const studentSelects = () => {
  const schools = joinableSchools();
  const depts = st.schoolId ? joinableDepts(st.schoolId) : [];
  const levels = st.deptId ? joinableLevels(st.deptId) : [];
  return `${fld('schoolId', 'School', `<select name="schoolId" id="f_schoolId" data-change="reg-student">${opts(schools.map((s) => ({ v: s.id, l: s.name })), st.schoolId, 'Select your school')}</select>`)}
  ${fld('deptId', 'Department', `<select name="deptId" id="f_deptId" data-change="reg-student" ${st.schoolId ? '' : 'disabled'}>${opts(depts.map((d) => ({ v: d.id, l: d.name })), st.deptId, st.schoolId ? 'Select your department' : 'Choose a school first')}</select>`)}
  ${fld('level', 'Level', `<select name="level" id="f_level" data-change="reg-student" ${st.deptId ? '' : 'disabled'}>${opts(levels.map((l) => ({ v: l, l: l + ' Level' })), st.level, st.deptId ? 'Select your level' : 'Choose a department first')}</select>`)}`;
};
const studentPanel = () => {
  if (!st.level) return `<div class="steps-note">${ic('info', 18)}<span>Choose your school, department and level. You can only join communities that class leaders have already created.</span></div>`;
  const c = findCommunity(st.schoolId, st.deptId, st.level);
  if (!c || c.status !== 'published') return `<div class="banner wn">${ic('hourglass', 20)}<div><b>This community is not open yet</b><br>Its leader hasn't published it.</div></div>`;
  return `<div class="path"><b>${esc(c.school)}</b>${ic('chevR', 14)}<b>${esc(c.dept)}</b>${ic('chevR', 14)}<b>${c.level} Level</b></div><div class="banner">${ic('check', 20)}<div><b>${esc(communityName(c))} Community found</b><br>${membersOf(c.id).length} member${membersOf(c.id).length === 1 ? '' : 's'}. You can join it now.</div></div>`;
};
export const registerStudent = {
  shell: 'plain',
  render() {
    const none = joinableSchools().length === 0;
    return `<div class="plain"><div class="plain-in">${top('/account-type')}<h1 class="page-t">Student Registration</h1><p class="page-s">Join your class community</p>${authNotice()}
    ${none ? `<div class="card empty" style="margin-bottom:14px"><span class="empty-ic">${ic('globe', 28)}</span><h3>No communities yet</h3><p>Students can only join communities that class leaders have created. Ask your class representative to register as a leader first, or register as one if that is you.</p><a class="btn orange sm" href="#/register/leader">Register as a leader</a></div>` : `
    <form data-form="register-student" novalidate>
      ${fld('username', 'Username', '<input id="f_username" name="username" maxlength="20" pattern="[A-Za-z0-9_.]{3,20}" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="e.g. JohnDoe">', '3–20 letters, numbers, dots or underscores.')}
      ${emailField()}
      <div id="sel">${studentSelects()}</div><div id="match">${studentPanel()}</div>
      ${pwField('Create a password')}
      <button class="btn primary block" type="submit" ${authConfigured() ? '' : 'disabled'}>Join Community</button></form>`}
    <p class="muted" style="text-align:center;font-size:13.5px;margin-top:18px">Already registered? <a href="#/login"><b>Log in</b></a></p></div></div>`;
  },
};
registerChanges({
  'reg-student': (el) => {
    const f = el.closest('form');
    if (el.name === 'schoolId') { st.schoolId = el.value; st.deptId = ''; st.level = ''; }
    if (el.name === 'deptId') { st.deptId = el.value; st.level = ''; }
    if (el.name === 'level') st.level = el.value;
    const keep = { u: f.username.value, p: f.password.value, e: f.email.value };
    f.querySelector('#sel').innerHTML = studentSelects();
    f.querySelector('#match').innerHTML = studentPanel();
    f.username.value = keep.u; f.password.value = keep.p; f.email.value = keep.e;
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
    html += exists
      ? `<div class="banner wn">${ic('hourglass', 20)}<div><b>${esc(exists.dept)} ${r.level} Level already exists</b><br>Your application goes to its existing leaders for approval. You will have no admin access until approved.</div></div>`
      : `<div class="banner">${ic('crown', 20)}<div><b>You'll be the Founding Leader</b><br>This creates the ${esc(r.dName)} ${r.level} Level community and opens the setup wizard.</div></div>`;
  }
  f.querySelector('#match').innerHTML = html;
  return { blocked, r };
}
registerInputs({
  'lead-live': (el) => { if (el.name === 'school') ov.school = false; if (el.name === 'dept') ov.dept = false; liveHint(el.closest('form')); },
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
    return `<div class="plain"><div class="plain-in">${top('/account-type')}<h1 class="page-t">Leader Registration</h1><p class="page-s">Establish your class community, or apply to lead an existing one</p>${authNotice()}
    <form data-form="register-leader" novalidate>
      ${fld('username', 'Username', '<input id="f_username" name="username" maxlength="20" pattern="[A-Za-z0-9_.]{3,20}" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="e.g. Leader01">', '3–20 letters, numbers, dots or underscores.')}
      ${emailField()}
      ${fld('school', 'School name', '<input id="f_school" name="school" maxlength="90" autocomplete="off" data-input="lead-live" placeholder="Full name, e.g. Federal University of Technology, Akure">', 'Type the institution\'s full official name.')}
      ${fld('dept', 'Department name', '<input id="f_dept" name="dept" maxlength="80" autocomplete="off" data-input="lead-live" placeholder="Full name, e.g. Computer Science">')}
      ${fld('level', 'Level', `<select name="level" id="f_level" data-change="reg-level-l"><option value="">Select level</option>${LEVELS.map((l) => `<option value="${l}">${l} Level</option>`).join('')}</select>`)}
      ${fld('position', 'Leadership position', `<select name="position" id="f_position" data-change="reg-position"><option value="">Select position</option>${POSITIONS.map((p) => `<option>${p}</option>`).join('')}</select>`)}
      <div data-other hidden>${fld('custom', 'Your position', '<input id="f_custom" name="custom" maxlength="40" placeholder="e.g. Social Director">')}</div>
      ${pwField('Create a password')}
      <div id="match"></div>
      <button class="btn orange block" type="submit" ${authConfigured() ? '' : 'disabled'}>Register as Leader</button></form>
    <p class="muted" style="text-align:center;font-size:13.5px;margin-top:18px">Already registered? <a href="#/login"><b>Log in</b></a></p></div></div>`;
  },
};

const checkUser = (f) => {
  const u = f.username.value.trim();
  if (!/^[A-Za-z0-9_.]{3,20}$/.test(u)) { fieldErr(f, 'username', 'Use 3–20 letters, numbers, dots or underscores.'); return null; }
  if (S.users.some((x) => x.username.toLowerCase() === u.toLowerCase())) { fieldErr(f, 'username', 'That username is already taken.'); return null; }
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
const busy = (f, on) => { const b = f.querySelector('button[type=submit]'); if (b) b.disabled = on; };
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
const accountRoute = (u) => u.role === 'leader' && u.status !== 'active' ? '/status'
  : u.role === 'leader' ? (communityOf(u)?.status === 'setup' ? '/setup' : '/leader') : '/home';

registerForms({
  'register-student': async (f) => {
    clearErr(f);
    const u = checkUser(f);
    let ok = true;
    if (!validEmail(f.email.value)) { fieldErr(f, 'email', 'Enter a valid email address.'); ok = false; }
    if (!st.schoolId) { fieldErr(f, 'schoolId', 'Choose your school.'); ok = false; }
    else if (!st.deptId) { fieldErr(f, 'deptId', 'Choose your department.'); ok = false; }
    else if (!st.level) { fieldErr(f, 'level', 'Choose your level.'); ok = false; }
    if (!checkPw(f) || !u || !ok) return;
    const c = findCommunity(st.schoolId, st.deptId, st.level);
    if (!c || c.status !== 'published') return fieldErr(f, 'level', 'That community is not open yet.');
    busy(f, true);
    try {
      const result = await signUpAccount({ email: f.email.value, password: f.password.value, username: u, role: 'student', schoolName: c.school, departmentName: c.dept, level: c.level, communityId: c.id });
      st.schoolId = st.deptId = st.level = '';
      if (result.needsVerification) {
        toast('Check your email and confirm your address, then log in.', 'ok');
        go('/login', { replace: true });
      } else {
        toast(`Welcome, ${u}!`, 'ok'); go('/home', { replace: true });
      }
    } catch (e) { busy(f, false); toast(e.message || 'Could not create the account.', 'err'); }
  },
  'register-leader': async (f) => {
    clearErr(f);
    const u = checkUser(f);
    const { blocked, r } = liveHint(f);
    let ok = true;
    if (!validEmail(f.email.value)) { fieldErr(f, 'email', 'Enter a valid email address.'); ok = false; }
    if (r.sName.length < 3) { fieldErr(f, 'school', 'Enter the school\'s full name.'); ok = false; }
    if (r.dName.length < 2) { fieldErr(f, 'dept', 'Enter the department\'s full name.'); ok = false; }
    if (!r.level) { fieldErr(f, 'level', 'Select your level.'); ok = false; }
    if (!f.position.value) { fieldErr(f, 'position', 'Select a leadership position.'); ok = false; }
    let custom = '';
    if (f.position.value === 'Other') { custom = cleanName(f.custom.value); if (custom.length < 3) { fieldErr(f, 'custom', 'Enter your position (at least 3 characters).'); ok = false; } }
    if (blocked) { fieldErr(f, r.sm.kind === 'near' && !ov.school ? 'school' : 'dept', 'Please confirm the match shown below the form.'); ok = false; }
    if (!checkPw(f) || !u || !ok) return;
    busy(f, true);
    try {
      const result = await signUpAccount({ email: f.email.value, password: f.password.value, username: u, role: 'leader', schoolName: r.sName, departmentName: r.dName, level: Number(r.level), position: f.position.value, customPosition: custom });
      if (result.needsVerification) {
        toast('Check your email and confirm your address, then log in to complete leader setup.', 'ok');
        go('/login', { replace: true });
      } else {
        const user = result.user;
        toast(user?.founding ? 'Community created. You are its Founding Leader.' : 'Your leader application has been submitted.', 'ok');
        go(accountRoute(user), { replace: true });
      }
    } catch (e) { busy(f, false); toast(e.message || 'Could not create the account.', 'err'); }
  },
  login: async (f) => {
    clearErr(f);
    if (!validEmail(f.email.value)) return fieldErr(f, 'email', 'Enter the email address on your account.');
    if (!f.password.value) return fieldErr(f, 'password', 'Enter your password.');
    busy(f, true);
    try {
      const user = await signInAccount(f.email.value, f.password.value);
      if (!user) throw new Error('Your account could not be loaded. Check your email and password.');
      go(accountRoute(user), { replace: true });
    } catch (e) { busy(f, false); fieldErr(f, 'password', e.message || 'Sign-in failed.'); }
  },
});

/* ---------- login ---------- */
export const loginView = {
  shell: 'plain',
  render() {
    return `<div class="plain"><div class="plain-in">${top('/')}<h1 class="page-t">Welcome back</h1><p class="page-s">Log in to your class community</p>
    ${authNotice()}<form data-form="login" novalidate>${fld('email', 'Email address', '<input id="f_email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required>')}
    ${fld('password', 'Password', '<input id="f_password" name="password" type="password" autocomplete="current-password" placeholder="Your password" required>')}
    <button class="btn primary block" type="submit" ${authConfigured() ? '' : 'disabled'}>Log In</button></form>
    <p class="muted" style="text-align:center;font-size:13.5px;margin-top:18px">New here? <a href="#/account-type"><b>Create account</b></a></p>
    <p class="muted" style="text-align:center;font-size:12.5px;margin-top:10px">Sign in with the email address you verified. Your username is shown to classmates.</p></div></div>`;
  },
};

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
    <div class="stack" style="margin-top:16px">${rejected ? `<button class="btn orange block" data-a="reapply">Apply again</button>` : `<button class="btn primary block" data-a="refresh-status">Check status</button>`}<button class="btn outline block" data-a="do-logout">Log out</button></div></div></div>`;
  },
};
registerActions({
  'refresh-status': async () => { try { const sbUser = await import('../core/auth.js'); const u = await sbUser.hydrateSignedInUser(); if (u?.status === 'active') { toast('You were approved!', 'ok'); go(accountRoute(u)); } else { toast('Still pending.'); rerender(); } } catch (e) { toast(e.message || 'Could not refresh your application.', 'err'); } },
  reapply: async () => {
    if (!(await confirmDialog({ title: 'Apply again?', message: 'This sends a new application to the community leaders.', confirmLabel: 'Apply again' }))) return;
    try { await resubmitLeaderApplication(); toast('Your application has been resubmitted.', 'ok'); rerender(); } catch (e) { toast(e.message || 'Could not resubmit the application.', 'err'); }
  },
  'do-logout': async () => { try { await signOutAccount(); logout(); go('/', { replace: true }); } catch (e) { toast(e.message || 'Could not log out.', 'err'); } },
});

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
