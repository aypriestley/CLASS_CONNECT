// LOCAL TEST HARNESS (not used in production). Serves the static app and runs the REAL /api handlers,
// with GitHub storage and Paystack replaced by in-memory stand-ins so flows can be exercised offline.
// Usage: node scripts/dev-server.mjs [port]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';

Object.assign(process.env, { GITHUB_TOKEN: 't', GITHUB_OWNER: 'o', GITHUB_REPO: 'r', GITHUB_BRANCH: 'main', AUTH_SECRET: 'x'.repeat(40), FILE_URL_SECRET: 'y'.repeat(40), ADMIN_SETUP_KEY: 'setup-key-for-local-testing-1234', PAYSTACK_SECRET_KEY: 'sk_test_localharness', CRON_SECRET: 'c'.repeat(40) });
const port = Number(process.argv[2] || 4173);
const files = new Map(); // path -> {content(base64), sha}
const tx = new Map();    // reference -> {amount, metadata, paid}
const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(String(url));
  if (u.hostname === 'api.github.com') {
    const path = decodeURIComponent(u.pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ''));
    const m = (o.method || 'GET').toUpperCase();
    if (m === 'GET') { const f = files.get(path); if (!f) { if (!path.includes('.')) { const kids = [...files.keys()].filter((k) => k.startsWith(path + '/')); if (kids.length) return json(kids.map((k) => ({ name: k.split('/').pop(), path: k, type: 'file', sha: files.get(k).sha }))); } return json({ message: 'Not Found' }, 404); } return json({ content: f.content, sha: f.sha, path }); }
    if (m === 'PUT') { const b = JSON.parse(o.body); const f = files.get(path); if (f && b.sha !== f.sha) return json({ message: 'sha mismatch' }, 409); const sha = randomBytes(8).toString('hex'); files.set(path, { content: b.content, sha }); return json({ content: { sha } }); }
    if (m === 'DELETE') { files.delete(path); return json({}); }
  }
  if (u.hostname === 'api.paystack.co') {
    if (u.pathname.endsWith('/transaction/initialize')) { const b = JSON.parse(o.body); const reference = 'ref_' + randomBytes(6).toString('hex'); tx.set(reference, { amount: b.amount, metadata: b.metadata, paid: false }); return json({ status: true, data: { authorization_url: `http://localhost:${port}/__paystack?reference=${reference}`, reference } }); }
    const m = u.pathname.match(/transaction\/verify\/(.+)$/);
    if (m) { const t = tx.get(decodeURIComponent(m[1])); if (!t) return json({ status: false, message: 'not found' }, 404); return json({ status: true, data: { status: t.paid ? 'success' : 'abandoned', reference: decodeURIComponent(m[1]), amount: t.amount, currency: 'NGN', metadata: t.metadata } }); }
  }
  return realFetch(url, o);
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff': 'font/woff', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__paystack') { const t = tx.get(url.searchParams.get('reference')); if (t) t.paid = true; res.writeHead(302, { location: `/?paystack_callback=1&reference=${url.searchParams.get('reference')}` }); return res.end(); }
  if (url.pathname === '/__tx') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify([...tx.entries()])); }
  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5).replace(/[^a-z-]/g, '');
    try {
      const mod = await import(pathToFileURL(join(process.cwd(), 'api', name + '.js')).href);
      const chunks = []; for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks);
      if (!mod.config?.api?.bodyParser === false || name !== 'paystack-webhook') { try { req.body = raw.length ? JSON.parse(raw.toString()) : undefined; } catch { req.body = undefined; } }
      if (name === 'paystack-webhook') { req[Symbol.asyncIterator] = async function* () { yield raw; }; }
      req.query = Object.fromEntries(url.searchParams);
      res.status = (c) => { res.statusCode = c; return res; };
      res.json = (b) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); };
      await mod.default(req, res);
    } catch (e) { res.statusCode = 500; res.end(String(e)); }
    return;
  }
  let p = normalize(url.pathname).replace(/^(\.\.[/\\])+/, ''); if (p === '/' || p === '\\') p = '/index.html';
  try { const b = await readFile(join(process.cwd(), p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { const b = await readFile(join(process.cwd(), 'index.html')); res.writeHead(200, { 'content-type': 'text/html' }); res.end(b); }
}).listen(port, () => console.log('harness on', port));
