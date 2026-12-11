// GET endpoint for a short-lived signed file URL created only after account and community authorisation.
import { githubDownload, getFileMetadata, safeFileName, send, verifyFileSignature } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('allow', 'GET'); return send(res, 405, { error: 'Use GET.' }); }
  const key = String(req.query?.key || '');
  const uid = String(req.query?.uid || '');
  const exp = Number(req.query?.exp);
  const sig = String(req.query?.sig || '');
  if (!/^(att|voice):[0-9a-f-]{36}$/i.test(key) || !/^[0-9a-f-]{36}$/i.test(uid) || !Number.isSafeInteger(exp) || exp < Math.floor(Date.now() / 1000) || exp > Math.floor(Date.now() / 1000) + 240 || !verifyFileSignature({ key, uid, exp, sig })) return send(res, 403, { error: 'This file link is invalid or has expired.' });
  try {
    const file = await getFileMetadata(key);
    if (!file) return send(res, 404, { error: 'File not found.' });
    // Bind the temporary URL to the requested user, and only issue URLs after access checks.
    // The uid is part of the signature and cannot be changed by the client.
    const data = await githubDownload(file.repo_path);
    const range = String(req.headers.range || '');
    let body = data;
    let start = 0;
    let end = data.length - 1;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) { res.setHeader('content-range', `bytes */${data.length}`); return send(res, 416, { error: 'Invalid byte range.' }); }
      if (match[1] === '' && match[2] === '') { res.setHeader('content-range', `bytes */${data.length}`); return send(res, 416, { error: 'Invalid byte range.' }); }
      if (match[1] === '') {
        const suffix = Number(match[2]);
        if (!Number.isSafeInteger(suffix) || suffix < 1) { res.setHeader('content-range', `bytes */${data.length}`); return send(res, 416, { error: 'Invalid byte range.' }); }
        start = Math.max(0, data.length - suffix);
      } else {
        start = Number(match[1]);
        end = match[2] === '' ? end : Number(match[2]);
      }
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= data.length || end < start) { res.setHeader('content-range', `bytes */${data.length}`); return send(res, 416, { error: 'Requested range is not satisfiable.' }); }
      end = Math.min(end, data.length - 1);
      body = data.subarray(start, end + 1);
      res.statusCode = 206;
      res.setHeader('content-range', `bytes ${start}-${end}/${data.length}`);
    } else {
      res.statusCode = 200;
    }
    res.setHeader('accept-ranges', 'bytes');
    res.setHeader('content-type', file.content_type || 'application/octet-stream');
    res.setHeader('content-length', String(body.length));
    const safeName = safeFileName(file.file_name);
    const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\;]/g, '_');
    const encodedName = encodeURIComponent(safeName).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    res.setHeader('content-disposition', `inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`);
    res.setHeader('cache-control', 'private, no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    res.end(body);
  } catch (error) {
    return send(res, 502, { error: error.message || 'Could not retrieve the file.' });
  }
}
