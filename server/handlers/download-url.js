// POST { key } -> a short-lived signed same-origin URL. Account and community checks happen before signing.
import { canReadFile, createFileSignature, env, guard, getFileMetadata, provider, readJson, send, verifyUser } from './_lib.js';
export default async function handler(req, res) {
  if (!guard(req, res, { max: 50 })) return;
  if (provider() !== 'supabase') return send(res, 503, { error: 'Private file storage is not available.' });
  const user = await verifyUser(req);
  if (!user) return send(res, 401, { error: 'Sign in first.' });
  let input;
  try { input = await readJson(req, 2048); } catch (error) { return send(res, 400, { error: error.message }); }
  const key = String(input.key || '');
  if (!/^(att|voice):[0-9a-f-]{36}$/i.test(key)) return send(res, 400, { error: 'Invalid file key.' });
  try {
    if (!(await canReadFile(user, key))) return send(res, 404, { error: 'This file is unavailable or you do not have permission to access it.' });
    const file = await getFileMetadata(key);
    if (!file) return send(res, 404, { error: 'File record not found.' });
    const exp = Math.floor(Date.now() / 1000) + 180;
    const sig = createFileSignature({ key, uid: user.id, exp });
    return send(res, 200, { url: `/api/file-download?key=${encodeURIComponent(key)}&uid=${encodeURIComponent(user.id)}&exp=${exp}&sig=${sig}` });
  } catch (error) { return send(res, 502, { error: error.message || 'Could not create file link.' }); }
}
