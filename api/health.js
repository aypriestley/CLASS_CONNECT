// GET /api/health checks configuration presence only; never returns secret values.
import { env, provider, send } from './_lib.js';
export default function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('allow', 'GET'); return send(res, 405, { error: 'Use GET.' }); }
  const p = provider();
  const known = p === 'github';
  const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO', 'FILE_URL_SECRET'];
  if (env('SUPABASE_PUBLISHABLE_KEY')) required.splice(required.indexOf('SUPABASE_ANON_KEY'), 1);
  const missing = required.filter((name) => !env(name));
  const warnings = [];
  if (!known) warnings.push('Set STORAGE_PROVIDER=github to enable private GitHub storage.');
  if (p === 'local') warnings.push('Local storage is not multi-device storage; class data remains in each browser.');
  if (p === 'github') warnings.push('GitHub storage is suitable for a controlled pilot, not high-volume media hosting. Keep file sizes small and monitor repository growth and API usage.');
  const ready = known && missing.length === 0 && env('REQUIRE_AUTH', 'true') === 'true';
  send(res, ready ? 200 : 503, { ok: ready, provider: p, storageReady: ready, supabaseAuthConfigured: !!(env('SUPABASE_URL') && (env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY'))), requireAuth: env('REQUIRE_AUTH', 'true') === 'true', missing, warnings });
}
