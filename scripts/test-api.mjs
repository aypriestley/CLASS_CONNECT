import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { verifyUser, getProfile } from '../api/_lib.js';
import authHandler from '../api/auth.js';
import classDataHandler from '../api/class-data.js';

const auth = readFileSync('api/auth.js', 'utf8');
const classData = readFileSync('api/class-data.js', 'utf8');
const ui = readFileSync('js/views/public.js', 'utf8');
const storage = readFileSync('js/core/storage.js', 'utf8');
const chat = readFileSync('js/views/chat.js', 'utf8');
assert.match(auth, /scrypt/);
assert.match(auth, /timingSafeEqual/);
assert.match(auth, /HttpOnly/);
assert.match(auth, /action==='delete'/);
assert.match(auth, /action==='update-vip-style'/);
assert.match(classData, /enforceMessagePrivileges/);
assert.match(ui, /name="username"/);
assert.doesNotMatch(ui, /name="email"|type="email"/);
assert.match(storage, /latest class data: \$\{error\.message/);
assert.match(chat, /<div class="rep-card">\$\{avatar\(sender\?\.username/);
assert.doesNotMatch(chat, /vipUserClass\(sender\)/);

const oldEnv = Object.fromEntries(['GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO', 'GITHUB_BRANCH', 'AUTH_SECRET'].map((key) => [key, process.env[key]]));
Object.assign(process.env, {
  GITHUB_TOKEN: 'test-token',
  GITHUB_OWNER: 'class-connect-test',
  GITHUB_REPO: 'private-files-test',
  GITHUB_BRANCH: 'main',
  AUTH_SECRET: 'test-only-secret-with-at-least-thirty-two-characters',
});

const communityId = '0123456789abcdef0123456789abcdef';
const userId = 'vip-account-for-tests';
let storedAccounts = [{
  id: userId,
  username: 'VipTester',
  role: 'student',
  status: 'active',
  communityId,
  vipUntil: Date.now() + 86400000,
  vipStyle: 'aurora',
  salt: 'private-salt',
  passwordHash: 'private-password-hash',
}];
let putCount = 0;
const classRecord = {
  version: 1,
  communityId,
  community: { id: communityId, status: 'published' },
  data: { chat: [{ id: 'message-1', text: 'Saved class content' }] },
  notifications: { [userId]: [] },
  updatedAt: 123456,
};
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const contentsResponse = (value, sha) => jsonResponse({ content: Buffer.from(JSON.stringify(value)).toString('base64'), sha });
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  const target = String(url);
  if (options.method === 'PUT') {
    putCount++;
    const payload = JSON.parse(options.body);
    storedAccounts = JSON.parse(Buffer.from(payload.content, 'base64').toString('utf8')).accounts;
    return jsonResponse({ content: { sha: 'accounts-sha-after-save' } });
  }
  if (target.includes('/class-connect-data/communities/')) return contentsResponse(classRecord, 'community-sha');
  return contentsResponse({ version: 1, accounts: storedAccounts }, 'accounts-sha');
};

const signedCookie = (id = userId) => {
  const payload = Buffer.from(JSON.stringify({ id, exp: Date.now() + 60000 })).toString('base64url');
  const signature = createHmac('sha256', process.env.AUTH_SECRET).update(payload).digest('base64url');
  return `cc_session=${payload}.${signature}`;
};
const makeReq = (method, body, query = {}) => ({
  method,
  headers: { cookie: signedCookie(), host: 'class-connect.test', 'content-type': 'application/json' },
  socket: { remoteAddress: '127.0.0.1' },
  body,
  query,
});
const call = async (handler, req) => {
  const res = { headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(raw) { this.body = JSON.parse(raw); } };
  await handler(req, res);
  return res;
};

try {
  // The production account file is wrapped as {version, accounts}, not a bare array.
  assert.equal((await verifyUser({ headers: { cookie: signedCookie() } }))?.id, userId);
  assert.equal((await getProfile(userId))?.username, 'VipTester');

  // Ensure the reported GitHub class-data loading failure no longer misclassifies a valid session.
  const classResponse = await call(classDataHandler, makeReq('GET', undefined, { communityId }));
  assert.equal(classResponse.statusCode, 200);
  assert.equal(classResponse.body.data.chat[0].text, 'Saved class content');

  // Save an allowed look through the account API and ensure private credentials stay private.
  const styleResponse = await call(authHandler, makeReq('POST', { action: 'update-vip-style', vipStyle: 'royal' }));
  assert.equal(styleResponse.statusCode, 200);
  assert.equal(styleResponse.body.user.vipStyle, 'royal');
  assert.equal('passwordHash' in styleResponse.body.user, false);
  assert.equal('salt' in styleResponse.body.user, false);
  assert.equal(storedAccounts[0].vipStyle, 'royal');
  assert.equal(putCount, 1);

  const invalidStyleResponse = await call(authHandler, makeReq('POST', { action: 'update-vip-style', vipStyle: 'not-a-style' }));
  assert.equal(invalidStyleResponse.statusCode, 400);
  assert.equal(putCount, 1);

  storedAccounts[0].vipUntil = 0;
  const nonVipResponse = await call(authHandler, makeReq('POST', { action: 'update-vip-style', vipStyle: 'ember' }));
  assert.equal(nonVipResponse.statusCode, 403);
  assert.equal(putCount, 1);
  console.log('Account and shared class-data behavior checks passed, including GitHub account-wrapper authentication and protected VIP style persistence.');
} finally {
  globalThis.fetch = realFetch;
  for (const [key, value] of Object.entries(oldEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
