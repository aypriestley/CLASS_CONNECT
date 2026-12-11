import assert from 'node:assert/strict';
import { saveFileMetadata } from '../api/_lib.js';

process.env.GITHUB_TOKEN = 'test-token';
process.env.GITHUB_OWNER = 'test-owner';
process.env.GITHUB_REPO = 'test-storage';
process.env.GITHUB_BRANCH = 'main';

const row = {
  key: 'voice:123e4567-e89b-12d3-a456-426614174000',
  community_id: 'community-1',
  owner_id: 'user-1',
  visibility: 'community',
  thread_user: null,
  group_id: null,
  file_kind: 'voice',
  file_name: 'voice-note.webm',
  content_type: 'audio/webm',
  byte_size: 12,
  repo_path: 'uploads/community-1/user-1/voice/123e4567-e89b-12d3-a456-426614174000.webm',
};
const existing = { ...row, key: 'voice:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64');
const calls = [];
let readCount = 0;

globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  const method = options.method || 'GET';
  calls.push({ method, path: url.pathname, body: options.body ? JSON.parse(options.body) : null });
  if (method === 'GET') {
    readCount += 1;
    if (readCount === 1) return new Response('', { status: 404 });
    return Response.json({ content: encode([existing]), sha: 'fresh-files-sha' });
  }
  assert.equal(method, 'PUT');
  if (calls.filter((x) => x.method === 'PUT').length === 1) {
    return Response.json({ message: 'is at newer-sha but expected stale-sha' }, { status: 409 });
  }
  const body = calls.at(-1).body;
  assert.equal(body.sha, 'fresh-files-sha');
  const saved = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
  assert.deepEqual(saved, [existing, row], 'retry merges the latest metadata record instead of overwriting it');
  return Response.json({ content: { sha: 'saved-files-sha' } });
};

await saveFileMetadata(row);
assert.equal(calls.filter((x) => x.method === 'GET').length, 2, 'metadata save rereads after a SHA conflict');
assert.equal(calls.filter((x) => x.method === 'PUT').length, 2, 'metadata save retries the failed write');
console.log('File metadata retry test passed: concurrent files.json updates no longer orphan uploaded voice notes.');
