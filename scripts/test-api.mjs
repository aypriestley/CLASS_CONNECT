// Offline endpoint tests with mocked Supabase and GitHub responses. These are not live service tests.
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { objectPath, allowedType, sameOrigin, rateLimited, guard, readJson, createFileSignature, verifyFileSignature } from '../api/_lib.js';
import health from '../api/health.js';
import uploadFile from '../api/upload-file.js';
import downloadUrl from '../api/download-url.js';
import githubDownloadEndpoint from '../api/github-download.js';

const UUID = '123e4567-e89b-42d3-a456-426614174000';
const USER = '223e4567-e89b-42d3-a456-426614174000';
const OTHER = '323e4567-e89b-42d3-a456-426614174000';
const COMMUNITY = '423e4567-e89b-42d3-a456-426614174000';
const oldEnv = { ...process.env };
const oldFetch = globalThis.fetch;

function responseMock() {
  const headers = {};
  return {
    headers,
    statusCode: 0,
    setHeader(name, value) { headers[name.toLowerCase()] = value; },
    end(body) { this.body = body; },
    json() { return this.body ? JSON.parse(String(this.body)) : null; },
  };
}
const req = (method, body = {}, extra = {}) => ({
  method,
  headers: { host: 'class-connect.example', origin: 'https://class-connect.example', authorization: 'Bearer valid-session', ...(extra.headers || {}) },
  body,
  query: extra.query || {},
  socket: { remoteAddress: '127.0.0.1' },
});

try {
  assert.deepEqual(objectPath(`att:${UUID}`), { kind: 'pdf', id: UUID });
  assert.deepEqual(objectPath(`voice:${UUID}`), { kind: 'voice', id: UUID });
  for (const bad of ['../etc/passwd', 'att:../x', 'att:', 'img:abcd1234', 'att:bad-id', '', null]) assert.equal(objectPath(bad), null, `rejects ${bad}`);
  assert.ok(allowedType('pdf', 'application/pdf'));
  assert.ok(!allowedType('pdf', 'image/png'));
  assert.ok(allowedType('voice', 'audio/webm;codecs=opus'));
  assert.ok(allowedType('voice', 'audio/x-m4a'));
  assert.ok(!allowedType('voice', 'video/webm'));
  assert.ok(sameOrigin({ headers: { host: 'a.com', origin: 'https://a.com' } }));
  assert.ok(!sameOrigin({ headers: { host: 'a.com', origin: 'https://evil.example' } }));
  let res = responseMock();
  assert.equal(guard({ method: 'GET', headers: {} }, res), false);
  assert.equal(res.statusCode, 405);
  res = responseMock();
  assert.equal(guard({ method: 'POST', headers: { host: 'a.com', origin: 'https://evil.example' } }, res), false);
  assert.equal(res.statusCode, 403);
  const limitReq = { headers: { 'x-forwarded-for': '198.51.100.77' } };
  let blocked = 0;
  for (let i = 0; i < 40; i++) if (rateLimited(limitReq, 30)) blocked++;
  assert.equal(blocked, 10);
  assert.deepEqual(await readJson({ body: { key: `att:${UUID}` } }), { key: `att:${UUID}` });
  await assert.rejects(() => readJson({ body: { data: 'x'.repeat(200) } }, 50), /too large/i);
  await assert.rejects(() => readJson(Readable.from(['{bad json'])), /invalid json/i);
  await assert.rejects(() => readJson(Readable.from(['x'.repeat(100)]), 20), /too large/i);

  process.env.STORAGE_PROVIDER = 'github';
  process.env.REQUIRE_AUTH = 'true';
  process.env.SUPABASE_URL = 'https://project-ref.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'public-test-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'server-test-key';
  process.env.GITHUB_TOKEN = 'github-test-token';
  process.env.GITHUB_OWNER = 'class-connect-owner';
  process.env.GITHUB_REPO = 'class-connect-private-files';
  process.env.GITHUB_BRANCH = 'main';
  process.env.FILE_URL_SECRET = 'a'.repeat(64);

  const signed = createFileSignature({ key: `att:${UUID}`, uid: USER, exp: 2000000000 });
  assert.ok(verifyFileSignature({ key: `att:${UUID}`, uid: USER, exp: 2000000000, sig: signed }));
  assert.ok(!verifyFileSignature({ key: `att:${UUID}`, uid: OTHER, exp: 2000000000, sig: signed }));
  assert.ok(!verifyFileSignature({ key: `att:${UUID}`, uid: USER, exp: 2000000001, sig: signed }));

  // An unauthenticated upload must be rejected before profile lookup or GitHub access.
  let githubCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes('/auth/v1/user')) return { ok: false, status: 401, json: async () => ({}) };
    githubCalls++;
    throw new Error('GitHub should not be called for an unauthenticated request');
  };
  res = responseMock();
  await uploadFile(req('POST', { key: `att:${UUID}`, type: 'application/pdf', size: 6, name: 'file.pdf', contentBase64: 'JVBERi0x' }), res);
  assert.equal(res.statusCode, 401);
  assert.equal(githubCalls, 0);

  // A valid student upload writes privately to GitHub, then stores metadata in Supabase.
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url); calls.push({ url: target, options });
    if (target.endsWith('/auth/v1/user')) return { ok: true, json: async () => ({ id: USER, email: 'student@example.test' }) };
    if (target.includes('/rest/v1/profiles?')) return { ok: true, text: async () => JSON.stringify([{ id: USER, role: 'student', status: 'active', community_id: COMMUNITY }]) };
    if (target.includes('/contents/uploads/')) {
      if ((options.method || 'GET') === 'GET') return { ok: false, status: 404, json: async () => ({}) };
      assert.equal(options.method, 'PUT');
      const payload = JSON.parse(options.body);
      assert.equal(payload.branch, 'main');
      assert.equal(Buffer.from(payload.content, 'base64').toString(), '%PDF-1');
      return { ok: true, json: async () => ({ content: { sha: 'test-sha' } }) };
    }
    if (target.includes('/rest/v1/file_objects')) return { ok: true, status: 201, text: async () => '' };
    throw new Error(`Unexpected mock fetch: ${target}`);
  };
  res = responseMock();
  await uploadFile(req('POST', { key: `att:${UUID}`, type: 'application/pdf', size: 6, name: 'sample.pdf', visibility: 'community', contentBase64: 'JVBERi0x' }), res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.json().key, `att:${UUID}`);
  assert.ok(calls.some((c) => c.url.includes('/contents/uploads/')));
  assert.ok(calls.some((c) => c.url.includes('/rest/v1/file_objects')));

  // A student cannot write to the leaders-only channel.
  const githubBeforeDenied = calls.filter((c) => c.url.includes('api.github.com')).length;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.endsWith('/auth/v1/user')) return { ok: true, json: async () => ({ id: USER }) };
    if (target.includes('/rest/v1/profiles?')) return { ok: true, text: async () => JSON.stringify([{ id: USER, role: 'student', status: 'active', community_id: COMMUNITY }]) };
    if (target.includes('api.github.com')) throw new Error('GitHub must not be reached after permission denial');
    throw new Error(`Unexpected fetch ${target}`);
  };
  res = responseMock();
  await uploadFile(req('POST', { key: `att:${OTHER}`, type: 'application/pdf', size: 6, name: 'private.pdf', visibility: 'leaders', contentBase64: 'JVBERi0x' }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.json().error, /only active leaders/i);

  // Download URL issues only after a caller-scoped RLS query returns the file record.
  const downloadKey = `att:${UUID}`;
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.endsWith('/auth/v1/user')) return { ok: true, json: async () => ({ id: USER }) };
    if (target.includes('/rest/v1/file_objects?select=key,community_id')) {
      return { ok: true, text: async () => JSON.stringify([{ key: downloadKey, repo_path: `uploads/${COMMUNITY}/${USER}/pdf/${UUID}.pdf`, content_type: 'application/pdf', file_name: 'lecture notes.pdf' }]) };
    }
    if (target.includes('/rest/v1/file_objects?select=key&')) {
      assert.equal(options.headers.authorization, 'Bearer valid-session');
      return { ok: true, text: async () => JSON.stringify([{ key: downloadKey }]) };
    }
    throw new Error(`Unexpected fetch ${target}`);
  };
  res = responseMock();
  await downloadUrl(req('POST', { key: downloadKey }), res);
  assert.equal(res.statusCode, 200);
  const fileUrl = new URL(res.json().url, 'https://class-connect.example');
  assert.equal(fileUrl.pathname, '/api/github-download');
  assert.equal(fileUrl.searchParams.get('uid'), USER);

  // Signed route rejects tampering, then streams raw bytes from the private GitHub repository.
  const q = Object.fromEntries(fileUrl.searchParams.entries());
  res = responseMock();
  await githubDownloadEndpoint(req('GET', {}, { query: { ...q, sig: '0'.repeat(64) } }), res);
  assert.equal(res.statusCode, 403);
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes('/rest/v1/file_objects?select=key,community_id')) return { ok: true, text: async () => JSON.stringify([{ key: downloadKey, repo_path: `uploads/${COMMUNITY}/${USER}/pdf/${UUID}.pdf`, content_type: 'application/pdf', file_name: 'lecture notes.pdf' }]) };
    if (target.includes('api.github.com')) {
      assert.equal(options.headers.accept, 'application/vnd.github.raw+json');
      return { ok: true, arrayBuffer: async () => Buffer.from('%PDF-1') };
    }
    throw new Error(`Unexpected fetch ${target}`);
  };
  res = responseMock();
  await githubDownloadEndpoint(req('GET', {}, { query: q }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(Buffer.from(res.body).toString(), '%PDF-1');
  assert.match(res.headers['content-disposition'], /filename\*=UTF-8''lecture%20notes\.pdf/);
  assert.equal(res.headers['cache-control'], 'private, no-store');

  // Health reports missing credentials without exposing their values.
  const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO', 'FILE_URL_SECRET'];
  const keep = Object.fromEntries(required.map((key) => [key, process.env[key]]));
  for (const key of required) delete process.env[key];
  res = responseMock(); health({ method: 'GET' }, res);
  assert.equal(res.statusCode, 503);
  assert.ok(Array.isArray(res.json().missing));
  assert.ok(!JSON.stringify(res.json()).includes('server-test-key'));
  for (const [key, value] of Object.entries(keep)) if (value !== undefined) process.env[key] = value;

  console.log('Offline API endpoint tests passed (Supabase and GitHub were mocked).');
} finally {
  globalThis.fetch = oldFetch;
  for (const key of Object.keys(process.env)) if (!(key in oldEnv)) delete process.env[key];
  for (const [key, value] of Object.entries(oldEnv)) process.env[key] = value;
}
