-- CLASS CONNECT v4: manager audit log. Run once in the Supabase SQL editor (safe to run again).
-- Also run supabase-username-per-community.sql if you have not already.

create table if not exists public.cc_audit_log (
  id bigserial primary key,
  actor_id text not null default '',
  actor_username text not null default '',
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists cc_audit_log_created_idx on public.cc_audit_log (created_at desc);
alter table public.cc_audit_log enable row level security; -- server uses the service role key; no public access
