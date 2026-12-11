import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import handler from '../api/class-data.js';

process.env.GITHUB_TOKEN = 'test-token';
process.env.GITHUB_OWNER = 'test-owner';
process.env.GITHUB_REPO = 'test-storage';
process.env.GITHUB_BRANCH = 'main';
process.env.AUTH_SECRET = 'test-auth-secret-that-is-at-least-thirty-two-characters';
const user = { id: 'user-1', communityId: 'abcdef12-3456', status: 'active', role: 'leader' };
const payload = Buffer.from(JSON.stringify({ id: user.id, exp: Date.now() + 60_000 })).toString('base64url');
const signature = createHmac('sha256', process.env.AUTH_SECRET).update(payload).digest('base64url');
const cookie = `cc_session=${payload}.${signature}`;
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64');
const calls = [];
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  const method = options.method || 'GET';
  calls.push({ path: url.pathname, method });
  if (url.pathname.endsWith('/contents/class-connect-data/accounts.json') && method === 'GET') {
    return Response.json({ content: encode({ version: 1, accounts: [user] }), sha: 'accounts-sha' });
  }
  if (url.pathname.endsWith('/contents/class-connect-data/communities/abcdef12-3456.json') && method === 'GET') {
    return Response.json({ content: encode({ version: 1, communityId: 'abcdef12-3456', community: { id: 'abcdef12-3456' }, data: { chat: [] }, notifications: {} }), sha: 'old-class-sha' });
  }
  if (url.pathname.endsWith('/contents/class-connect-data/communities/abcdef12-3456.json') && method === 'PUT') {
    const body = JSON.parse(options.body);
    assert.equal(body.sha, 'old-class-sha');
    assert.equal(body.branch, 'main');
    return Response.json({ content: { sha: 'new-class-sha' } });
  }
  throw new Error(`Unexpected GitHub request: ${method} ${url.pathname}`);
};

const req = {
  method: 'POST',
  headers: { cookie, host: 'app.test', origin: 'https://app.test', 'x-forwarded-for': '192.0.2.1' },
  socket: { remoteAddress: '192.0.2.1' },
  body: { communityId: 'abcdef12-3456', community: { id: 'abcdef12-3456' }, data: { chat: [{ id: 'message-1', ts: 1, text: 'Saved' }] }, notifications: [], sha: 'old-class-sha' },
};
const res = { headers: {}, setHeader(key, value) { this.headers[key] = value; }, end(value) { this.body = value; } };
await handler(req, res);
const response = JSON.parse(res.body);
assert.equal(res.statusCode, 200);
assert.equal(response.sha, 'new-class-sha');
assert.equal(calls.filter((call) => call.path.endsWith('/communities/abcdef12-3456.json')).length, 2, 'save uses one current-file read and one PUT');
assert.equal(calls.filter((call) => call.path.endsWith('/communities/abcdef12-3456.json') && call.method === 'GET').length, 1, 'no post-write reread');
console.log('Class-data save API test passed: GitHub SHA conflict checks remain, and the write response avoids one GitHub API request per successful save.');
