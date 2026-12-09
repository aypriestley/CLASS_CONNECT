// Deliberately public settings only. The Supabase publishable/anon key is intended for browser use.
import { env, provider, send } from './_lib.js';
export default function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('allow', 'GET'); return send(res, 405, { error: 'Use GET.' }); }
  const url = env('SUPABASE_URL').replace(/\/+$/, '');
  const key = env('SUPABASE_ANON_KEY') || env('SUPABASE_PUBLISHABLE_KEY');
  send(res, 200, { provider: provider(), supabaseUrl: url, supabaseAnonKey: key, requireAuth: true, authConfigured: !!(url && key) });
}
