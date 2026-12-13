// GET endpoint for a short-lived signed file URL created only after account and community authorisation.
import { downloadStoredFile, getFileMetadata, safeFileName, send, verifyFileSignature } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('allow', 'GET'); return send(res, 405, { error: 'Use GET.' }); }
  const key = String(req.query?.key || '');
  const uid = String(req.query?.uid || '');
  const exp = Number(req.query?.exp);
  const sig = String(req.query?.sig || '');
  if (!/^(att|voice):[0-9a-f-]{36}$/i.test(key) || !/^([0-9a-f]{32}|[0-9a-f-]{36})$/i.test(uid) || !Number.isSafeInteger(exp) || exp < Math.floor(Date.now() / 1000) || exp > Math.floor(Date.now() / 1000) + 240 || !verifyFileSignature({ key, uid, exp, sig })) return send(res, 403, { error: 'This file link is invalid or has expired.' });
  try {
    const file = await getFileMetadata(key);
    if (!file) return send(res, 404, { error: 'File not found.' });
    // Bind the temporary URL to the requested user, and only issue URLs after access checks.
    // The uid is part of the signature and cannot be changed by the client.
    const data = await downloadStoredFile(file.storage_path);
    res.statusCode = 200;
    res.setHeader('content-type', file.content_type || 'application/octet-stream');
    res.setHeader('content-length', String(data.length));
    const safeName = safeFileName(file.file_name);
    const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\;]/g, '_');
    const encodedName = encodeURIComponent(safeName).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    res.setHeader('content-disposition', `inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`);
    res.setHeader('cache-control', 'private, no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.end(data);
  } catch (error) {
    return send(res, 502, { error: error.message || 'Could not retrieve the file.' });
  }
}
