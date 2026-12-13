// Single Vercel serverless entry point. Existing /api/* URLs and HTTP methods
// are dispatched to their original handlers without changing client routes.
export const config = { api: { bodyParser: false } };
const handlers = {
  auth: () => import('../server/handlers/auth.js'),
  'class-data': () => import('../server/handlers/class-data.js'),
  'cleanup-messages': () => import('../server/handlers/cleanup-messages.js'),
  config: () => import('../server/handlers/config.js'),
  'dm-presence': () => import('../server/handlers/dm-presence.js'),
  'download-url': () => import('../server/handlers/download-url.js'),
  'file-download': () => import('../server/handlers/file-download.js'),
  'github-download': () => import('../server/handlers/file-download.js'),
  health: () => import('../server/handlers/health.js'),
  'paystack-webhook': () => import('../server/handlers/paystack-webhook.js'),
  'platform-admin': () => import('../server/handlers/platform-admin.js'),
  push: () => import('../server/handlers/push.js'),
  'upload-file': () => import('../server/handlers/upload-file.js'),
  'upload-url': () => import('../server/handlers/upload-url.js'),
  'vip-payment': () => import('../server/handlers/vip-payment.js'),
};

function routeName(req) {
  const queryPath = req.query?.path;
  const queryValue = Array.isArray(queryPath) ? queryPath.join('/') : queryPath;
  const urlPath = String(req.url || '').split('?')[0].replace(/^\/api\/?/, '');
  return decodeURIComponent(String(queryValue || urlPath).split('/')[0] || '').trim().toLowerCase();
}

export default async function handler(req, res) {
  const route = routeName(req);
  const load = handlers[route];
  if (!load) { res.statusCode = 404; res.setHeader('content-type','application/json'); return res.end(JSON.stringify({error:'API route not found.'})); }
  const mod = await load();
  return mod.default(req, res);
}
