// Static release audit. This checks source contracts only; it is not a live penetration test or SQL execution.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.git', '.vercel'].includes(name)) continue;
    const path = join(dir, name);
    statSync(path).isDirectory() ? walk(path) : files.push(path);
  }
})(root);
const rel = (path) => relative(root, path).replaceAll('\\', '/');
const read = (path) => readFileSync(join(root, path), 'utf8');
let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const sql = read('supabase/schema.sql');
const appJs = files.filter((path) => path.endsWith('.js') || path.endsWith('.mjs'));
const browserJs = appJs.filter((path) => rel(path).startsWith('js/') || rel(path).startsWith('boot/'));
const apiJs = appJs.filter((path) => rel(path).startsWith('api/'));
const tableNames = [...sql.matchAll(/create table public\.(\w+)/gi)].map((m) => m[1]);
const rlsNames = [...sql.matchAll(/alter table public\.(\w+) enable row level security/gi)].map((m) => m[1]);

check('All JavaScript files parse', appJs.every((path) => {
  try { execFileSync('node', ['--check', path], { stdio: 'pipe' }); return true; } catch { return false; }
}));
check('RLS is enabled for every application table', tableNames.length > 0 && tableNames.every((name) => rlsNames.includes(name)), `tables=${tableNames.length}`);
check('Every application table has an explicit policy', tableNames.every((name) => new RegExp(`create policy \\w+ on public\\.${name}\\b`, 'i').test(sql)));
check('Service-only file metadata writes are defined', /alter table public\.file_objects enable row level security/i.test(sql) && /grant select \(key, community_id, owner_id, visibility, thread_user, group_id, file_kind, file_name, content_type, byte_size, created_at\)\s+on public\.file_objects to authenticated/i.test(sql) && /grant all on public\.file_objects to service_role/i.test(sql));
check('Private file metadata has a scoped access policy', /create policy file_objects_read on public\.file_objects[^;]*can_access_file/i.test(sql) && /create function public\.can_access_file/i.test(sql));
check('Registration RPC is authenticated and protected', /create or replace function public\.complete_registration/i.test(sql) && /revoke all on function public\.complete_registration\([^;]+from public, anon/i.test(sql) && /grant execute on function public\.complete_registration\([^;]+to authenticated/i.test(sql));
check('Username/profile changes do not grant client role changes', /grant update \(username, prefs\) on public\.profiles to authenticated/i.test(sql) && /create trigger trg_protect_profile before update on public\.profiles/i.test(sql));
check('Community directory exposes only published communities', /create view public\.community_directory[\s\S]*?where status = 'published'/i.test(sql) && /grant select on public\.community_directory to anon, authenticated/i.test(sql));
check('Ghost Mode uses a masked message feed', /create view public\.messages_feed/i.test(sql) && /grant select on public\.messages_feed to authenticated/i.test(sql));
check('Server secrets are not referenced by browser source', browserJs.every((path) => !/SUPABASE_SERVICE_ROLE_KEY|GITHUB_TOKEN|FILE_URL_SECRET|GITHUB_OWNER|GITHUB_REPO/.test(readFileSync(path, 'utf8'))));
check('The service role key is read only from server API code', apiJs.some((path) => /SUPABASE_SERVICE_ROLE_KEY/.test(readFileSync(path, 'utf8'))));
check('GitHub is the only configured file provider', /STORAGE_PROVIDER=github/.test(read('.env.example')) && !/R2_|SUPABASE_BUCKET/.test(read('.env.example')));
check('Upload size is below Vercel request-body ceiling', /2\.5 \* 1024 \* 1024/.test(read('api/_lib.js')) && /sizeLimit: '4mb'/.test(read('api/upload-file.js')));
check('Auth configuration exposes only public Supabase key', /SUPABASE_ANON_KEY.*SUPABASE_PUBLISHABLE_KEY/.test(read('api/config.js')) && !/SERVICE_ROLE/.test(read('api/config.js')));
check('Health endpoint requires Supabase and GitHub server config', /SUPABASE_SERVICE_ROLE_KEY/.test(read('api/health.js')) && /GITHUB_TOKEN/.test(read('api/health.js')) && /FILE_URL_SECRET/.test(read('api/health.js')));
check('Service worker precache includes all first-party app modules', (() => {
  const sw = read('sw.js');
  const block = sw.split('const SHELL = [', 1)[1]?.split('];', 1)[0] || '';
  const cached = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  return cached.every((asset) => asset === '/' || files.includes(join(root, asset.replace(/^\//, ''))));
})());
check('Vercel CSP permits Supabase Auth but does not permit legacy R2 origins', /connect-src[^\"]*https:\/\/\*\.supabase\.co/.test(read('vercel.json')) && !/r2\.cloudflarestorage/.test(read('vercel.json')));
check('Documentation discloses incomplete cross-device sync', /Full application data synchronisation is not finished/i.test(read('README.md')) && /not yet fully synchronised/i.test(read('DEPLOY.md')));
check('Prelaunch release checklist includes data repository and Realtime gates', /Feature database repository/.test(read('RELEASE_CHECKLIST.md')) && /Realtime/.test(read('RELEASE_CHECKLIST.md')));

console.log(failures ? `\n${failures} static audit check(s) failed.` : '\nAll static audit checks passed. Live Supabase, GitHub and multi-device tests remain separate.');
process.exit(failures ? 1 : 0);
