import { send } from './_lib.js';
export default function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return send(res, 405, { error: 'Use POST.' }); }
  return send(res, 410, { error: 'This endpoint has been retired. Use /api/upload-file.' });
}
