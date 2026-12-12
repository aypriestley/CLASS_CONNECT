// Private Supabase Storage through same-origin Vercel API routes.
// Supabase credentials never enter browser JavaScript.
import { CFG, remoteOn, loadConfig } from './config.js';

async function api(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Cloud file request failed.');
  return data;
}

function base64FromBytes(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Uploads a PDF or voice note to the configured private Supabase Storage bucket. */
export async function uploadRemote(key, blob, options = {}) {
  await loadConfig();
  if (!remoteOn()) return null;
  if (blob.size > 2.5 * 1024 * 1024) throw new Error('Uploads are limited to 2.5 MB per file.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const result = await api('/api/upload-file', {
    key,
    type: blob.type || (String(key).startsWith('att:') ? 'application/pdf' : 'audio/webm'),
    size: blob.size,
    name: options.name || 'attachment',
    visibility: options.visibility || 'community',
    threadUser: options.threadUser || null,
    groupId: options.groupId || null,
    communityId: options.communityId || undefined,
    contentBase64: base64FromBytes(bytes),
  });
  return result.key;
}

/** Resolves an authorised, short-lived app URL for a file. */
export async function remoteUrl(key) {
  await loadConfig();
  if (!remoteOn()) return null;
  try { return (await api('/api/download-url', { key })).url; }
  catch (error) { console.warn('Cloud file access denied or unavailable:', error.message); return null; }
}
export { CFG };
