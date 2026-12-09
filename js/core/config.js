// Public runtime settings served by Vercel. Never add service credentials here.
export const CFG = { provider: 'local', supabaseUrl: '', supabaseAnonKey: '', requireAuth: true };
const localFile = location.protocol === 'file:';
let configPromise;

export function loadConfig() {
  if (localFile) return Promise.resolve(CFG);
  if (!configPromise) configPromise = (async () => {
    try {
      const r = await fetch('/api/config', { headers: { accept: 'application/json' }, cache: 'no-store' });
      if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return CFG;
      const incoming = await r.json();
      if (incoming && typeof incoming === 'object') Object.assign(CFG, incoming);
    } catch (e) { /* display setup guidance; never fall back to local accounts */ }
    return CFG;
  })();
  return configPromise;
}
export const remoteOn = () => CFG.provider === 'github';
