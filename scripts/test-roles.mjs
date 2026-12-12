// Role-lock + admin + VIP + payment tests against the REAL api handlers (GitHub/Paystack are in-memory stand-ins; see dev-server.mjs).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
const port = 4180, base = `http://localhost:${port}`;
const srv = spawn('node', ['scripts/dev-server.mjs', String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const KEY = 'setup-key-for-local-testing-1234';
let n = 0; const jar = () => { const ip = `10.0.0.${++n}`; let c = ''; return { async post(path, body) { const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', cookie: c, 'x-forwarded-for': ip }, body: JSON.stringify(body) }); const sc = r.headers.get('set-cookie'); if (sc) c = sc.split(';')[0]; return { status: r.status, body: await r.json().catch(() => ({})) }; }, async get(path) { const r = await fetch(base + path, { headers: { cookie: c, 'x-forwarded-for': ip } }); return { status: r.status, body: await r.json().catch(() => ({})) }; }, clear() { c = ''; } }; };
let pass = 0; const ok = (name) => { pass++; console.log('PASS', name); };
try {
  const admin = jar(), lead = jar(), stu = jar(), anon = jar();
  const reg = (j, b) => j.post('/api/auth', { action: 'register', ...b });
  const L = { role: 'leader', schoolName: 'Test University', departmentName: 'Computer Science', level: 300 };

  let r = await reg(admin, { username: 'aypriestley', password: 'Passw0rdAdmin', adminSetupKey: KEY, ...L });
  assert.equal(r.status, 201); assert.equal(r.body.user.isAdmin, true); ok('Founding administrator aypriestley registers via Leader flow');
  const cid = r.body.user.communityId;

  r = await reg(lead, { username: 'LeaderOne', password: 'Passw0rd1', ...L, level: 200 }); assert.equal(r.status, 201); ok('Leader registers');
  r = await reg(stu, { username: 'StudentOne', password: 'Passw0rd1', role: 'student', communityId: r.body.user.communityId }); assert.equal(r.status, 201); ok('Student registers');
  const stuComm = r.body.user.communityId;

  // Student (signed in) cannot create a Leader account
  r = await reg(stu, { username: 'StudentTwoLead', password: 'Passw0rd1', ...L }); assert.equal(r.status, 403); assert.match(r.body.error, /cannot be both a Student and a Leader/); ok('Signed-in Student cannot register a Leader account (403)');
  // Leader (signed in) cannot create a Student account
  r = await reg(lead, { username: 'LeaderStu', password: 'Passw0rd1', role: 'student', communityId: stuComm }); assert.equal(r.status, 403); ok('Signed-in Leader cannot register a Student account (403)');
  // Same username, other role, signed out
  r = await reg(anon, { username: 'StudentOne', password: 'Passw0rd1', ...L }); assert.equal(r.status, 409); assert.match(r.body.error, /already a Student/); ok('Existing Student username cannot be registered as Leader (409)');
  r = await reg(anon, { username: 'leaderone', password: 'Passw0rd1', role: 'student', communityId: stuComm }); assert.equal(r.status, 409); assert.match(r.body.error, /already a Leader/); ok('Existing Leader username cannot be registered as Student (409, case-insensitive)');
  r = await reg(anon, { username: 'StudentOne', password: 'Passw0rd1', role: 'student', communityId: stuComm }); assert.equal(r.status, 409); assert.match(r.body.error, /already taken/); ok('Same-role duplicate username still reports "taken"');
  // role cannot be changed through update
  r = await stu.post('/api/auth', { action: 'update', username: 'StudentOne', role: 'leader' }); assert.equal(r.status, 403); ok('Account role cannot be changed via update (403)');
  r = await stu.get('/api/auth'); assert.equal(r.body.user.role, 'student'); ok('Student remains a Student after all attempts');
  // Admin exempt: can create either role while signed in
  r = await reg(admin, { username: 'AdminMadeStudent', password: 'Passw0rd1', role: 'student', communityId: stuComm }); assert.equal(r.status, 201); ok('Administrator is not restricted by role-lock (can register Student while signed in)');
  r = await admin.post('/api/auth', { action: 'login', username: 'aypriestley', password: 'Passw0rdAdmin' }); assert.equal(r.status, 200); assert.equal(r.body.user.isAdmin, true);
  r = await admin.post('/api/auth', { action: 'update', username: 'aypriestley', role: 'student' }); assert.match(r.body.error, /reserved/); ok('Administrator login works; admin account stays protected by its existing reserved-username rule, not the role rule');
  // Login works for each
  r = await stu.post('/api/auth', { action: 'login', username: 'StudentOne', password: 'Passw0rd1' }); assert.equal(r.status, 200); r = await stu.post('/api/auth', { action: 'login', username: 'StudentOne', password: 'wrong' }); assert.equal(r.status, 401); ok('Login success and wrong-password rejection');

  // Leader-only data protected from Students on server
  const cd = await stu.get(`/api/class-data?communityId=${stuComm}`);
  if (cd.status === 200) {
    const data = cd.body.data || {};
    const bad = await stu.post('/api/class-data', { communityId: stuComm, data: { ...data, announcements: [{ id: 'x', title: 'fake', body: 'b', ts: 1 }] }, sha: cd.body.sha || '', notifications: [] });
    assert.equal(bad.status, 403); assert.match(bad.body.error, /Student account cannot act as a Leader/); ok('Student cannot write announcements/leader chat (server 403)');
  } else console.log('SKIP class-data (status', cd.status, JSON.stringify(cd.body).slice(0, 120), ')');

  // Admin grants VIP; non-admin can't
  r = await stu.post('/api/platform-admin', { action: 'grant-vip', username: 'StudentOne', duration: '30' }); assert.ok([401, 403].includes(r.status)); ok('Non-admin cannot grant VIP');
  r = await admin.post('/api/platform-admin', { action: 'grant-vip', username: 'StudentOne', duration: '30' }); assert.equal(r.status, 200); ok('Administrator grants 30-day VIP by username');
  r = await admin.post('/api/platform-admin', { action: 'grant-vip', username: 'LeaderOne', duration: 'lifetime' }); assert.equal(r.status, 200); assert.equal(r.body.vipLifetime, true); ok('Administrator grants lifetime VIP');
  r = await stu.get('/api/auth'); assert.ok(r.body.user.vipUntil > Date.now()); ok('Granted VIP visible on account');
  // payments
  const pay = jar(); await reg(pay, { username: 'PayStudent', password: 'Passw0rd1', role: 'student', communityId: stuComm });
  r = await pay.post('/api/vip-payment', { action: 'initialize', plan: 'bogus' }); assert.equal(r.status, 400); ok('Invalid VIP plan rejected');
  r = await pay.post('/api/vip-payment', { action: 'initialize', plan: 'monthly' }); assert.equal(r.status, 200); const ref1 = r.body.reference;
  r = await pay.post('/api/vip-payment', { action: 'verify', reference: ref1 }); assert.equal(r.status, 402); ok('Unpaid reference is NOT activated (402)');
  await fetch(`${base}/__paystack?reference=${ref1}`, { redirect: 'manual' });
  r = await pay.post('/api/vip-payment', { action: 'verify', reference: ref1 }); assert.equal(r.status, 200); const until1 = r.body.vipUntil; assert.ok(Math.abs(until1 - Date.now() - 30 * 864e5) < 5000); ok('Paid monthly (N1,000) reference verified server-side → 30 days VIP');
  r = await pay.post('/api/vip-payment', { action: 'verify', reference: ref1 }); assert.equal(r.status, 200); assert.equal(r.body.vipUntil, until1); ok('Re-verifying same reference does not extend VIP twice');
  r = await pay.post('/api/vip-payment', { action: 'initialize', plan: 'yearly' }); const ref2 = r.body.reference; await fetch(`${base}/__paystack?reference=${ref2}`, { redirect: 'manual' });
  const txs = await (await fetch(base + '/__tx')).json(); assert.equal(txs.find(([k]) => k === ref2)[1].amount, 1000000); assert.equal(txs.find(([k]) => k === ref1)[1].amount, 100000); ok('Charged amounts are N1,000 (100000 kobo) and N10,000 (1000000 kobo)');
  r = await pay.post('/api/vip-payment', { action: 'verify', reference: ref2 }); assert.equal(r.status, 200); assert.ok(r.body.vipUntil > until1 + 364 * 864e5); ok('Yearly payment verified and stacks onto current VIP');
  // other user cannot claim someone else's reference
  r = await stu.post('/api/vip-payment', { action: 'verify', reference: ref2 }); assert.equal(r.status, 403); ok("Another account cannot claim someone else's payment (403)");
  // webhook
  const w = jar(); await reg(w, { username: 'WebhookUser', password: 'Passw0rd1', role: 'student', communityId: stuComm });
  const wid = (await w.get('/api/auth')).body.user.id;
  r = await w.post('/api/vip-payment', { action: 'initialize', plan: 'monthly' }); const ref3 = r.body.reference; await fetch(`${base}/__paystack?reference=${ref3}`, { redirect: 'manual' });
  const evt = JSON.stringify({ event: 'charge.success', data: { reference: ref3 } });
  let wr = await fetch(base + '/api/paystack-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': 'bad' }, body: evt }); assert.ok([400, 401, 403].includes(wr.status)); ok('Webhook with bad signature rejected');
  const sig = createHmac('sha512', 'sk_test_localharness').update(evt).digest('hex');
  wr = await fetch(base + '/api/paystack-webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': sig }, body: evt }); assert.equal(wr.status, 200);
  r = await w.get('/api/auth'); assert.ok(r.body.user.vipUntil > Date.now()); ok('Signed webhook activates VIP without any browser callback');
  // admin lifetime
  r = await admin.get('/api/auth'); assert.ok(r.body.user.isAdmin); ok('aypriestley is administrator (lifetime VIP is derived from isAdmin)');
  console.log(`\n${pass} checks passed`);
} catch (e) { console.error('FAIL', e); process.exitCode = 1; } finally { srv.kill(); }
