-- CLASS CONNECT: COMPLETE SQL SETUP (paste once into the Supabase SQL editor and run). Safe to run again.
-- Order: 1 base schema, 2 usernames per community, 3 audit log, 4 final v5 steps.

-- ===== PART 1: BASE SCHEMA =====
-- CLASS CONNECT: Supabase database foundation
-- Private backend access only. Do not expose service-role credentials.

-- 1. USER ACCOUNTS
CREATE TABLE IF NOT EXISTS public.cc_accounts (
id TEXT PRIMARY KEY,
username TEXT NOT NULL,
password_hash TEXT NOT NULL,
password_salt TEXT NOT NULL,
role TEXT NOT NULL CHECK (role IN ('student', 'leader')),
status TEXT NOT NULL DEFAULT 'active',
is_admin BOOLEAN NOT NULL DEFAULT FALSE,
community_id TEXT,
school TEXT,
department TEXT,
level INTEGER,
vip_until BIGINT NOT NULL DEFAULT 0,
vip_lifetime BOOLEAN NOT NULL DEFAULT FALSE,
vip_style TEXT NOT NULL DEFAULT 'aurora',
account_data JSONB NOT NULL DEFAULT '{}'::jsonb,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS cc_accounts_username_unique
ON public.cc_accounts (LOWER(username));

CREATE INDEX IF NOT EXISTS cc_accounts_community_idx
ON public.cc_accounts (community_id);

CREATE INDEX IF NOT EXISTS cc_accounts_role_idx
ON public.cc_accounts (role, status);

-- 2. CLASS COMMUNITIES
CREATE TABLE IF NOT EXISTS public.cc_communities (
id TEXT PRIMARY KEY,
school_id TEXT,
department_id TEXT,
school_name TEXT NOT NULL,
department_name TEXT NOT NULL,
level INTEGER NOT NULL,
status TEXT NOT NULL DEFAULT 'setup',
founder_id TEXT,
community_data JSONB NOT NULL DEFAULT '{}'::jsonb,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cc_communities_school_idx
ON public.cc_communities (school_name);

CREATE INDEX IF NOT EXISTS cc_communities_department_idx
ON public.cc_communities (department_name);

-- 3. SHARED CLASS DATA
-- Holds chats, groups, announcements, assignments, questions,
-- answers, resources, timetables, reports and other class content.
CREATE TABLE IF NOT EXISTS public.cc_community_data (
community_id TEXT PRIMARY KEY,
data JSONB NOT NULL DEFAULT '{}'::jsonb,
notifications JSONB NOT NULL DEFAULT '{}'::jsonb,
updated_by TEXT,
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. LEADER APPROVALS
CREATE TABLE IF NOT EXISTS public.cc_leader_approvals (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
community_id TEXT NOT NULL,
applicant_id TEXT NOT NULL,
approver_id TEXT,
status TEXT NOT NULL DEFAULT 'pending'
CHECK (status IN ('pending', 'approved', 'rejected')),
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
reviewed_at TIMESTAMPTZ,
UNIQUE (community_id, applicant_id)
);

-- 5. PRIVATE MESSAGE PRESENCE
CREATE TABLE IF NOT EXISTS public.cc_dm_presence (
community_id TEXT NOT NULL,
user_id TEXT NOT NULL,
presence_data JSONB NOT NULL DEFAULT '{}'::jsonb,
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
PRIMARY KEY (community_id, user_id)
);

-- 6. FILE METADATA
-- Actual PDFs and voice notes go into the private Storage bucket.
CREATE TABLE IF NOT EXISTS public.cc_files (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
file_key TEXT NOT NULL UNIQUE,
community_id TEXT NOT NULL,
owner_id TEXT NOT NULL,
storage_path TEXT NOT NULL UNIQUE,
file_kind TEXT NOT NULL CHECK (file_kind IN ('pdf', 'voice')),
mime_type TEXT NOT NULL,
byte_size BIGINT NOT NULL CHECK (byte_size > 0),
visibility TEXT NOT NULL DEFAULT 'community',
thread_user TEXT,
group_id TEXT,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cc_files_community_idx
ON public.cc_files (community_id);

CREATE INDEX IF NOT EXISTS cc_files_owner_idx
ON public.cc_files (owner_id);

-- 7. VIP PAYMENT RECORDS
CREATE TABLE IF NOT EXISTS public.cc_vip_payments (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
account_id TEXT NOT NULL,
payment_reference TEXT NOT NULL UNIQUE,
plan TEXT NOT NULL CHECK (plan IN ('monthly', 'yearly')),
amount_kobo BIGINT NOT NULL,
currency TEXT NOT NULL DEFAULT 'NGN',
status TEXT NOT NULL DEFAULT 'pending',
provider_data JSONB NOT NULL DEFAULT '{}'::jsonb,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
verified_at TIMESTAMPTZ
);

-- 8. PLATFORM SETTINGS
-- Supports global VIP trials and other platform-wide settings.
CREATE TABLE IF NOT EXISTS public.cc_platform_settings (
setting_key TEXT PRIMARY KEY,
setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.cc_platform_settings (setting_key, setting_value)
VALUES
('global_vip_trial', '{"active": false, "ends_at": null}'::jsonb),
('message_retention_days', '60'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;

-- 9. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.cc_notifications (
id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
user_id TEXT NOT NULL,
community_id TEXT,
notification_data JSONB NOT NULL DEFAULT '{}'::jsonb,
is_read BOOLEAN NOT NULL DEFAULT FALSE,
created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cc_notifications_user_idx
ON public.cc_notifications (user_id, created_at DESC);

-- 10. PRIVATE STORAGE BUCKET FOR PDFs AND VOICE NOTES
INSERT INTO storage.buckets (
id,
name,
public,
file_size_limit,
allowed_mime_types
)
VALUES (
'class-connect-files',
'class-connect-files',
FALSE,
26214400,
ARRAY[
'application/pdf',
'audio/webm',
'audio/ogg',
'audio/mpeg',
'audio/mp4',
'audio/wav',
'audio/aac',
'audio/mp3'
]
)
ON CONFLICT (id) DO UPDATE SET
public = FALSE,
file_size_limit = 26214400,
allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 11. SECURITY: ENABLE ROW LEVEL SECURITY
ALTER TABLE public.cc_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_community_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_leader_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_dm_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_vip_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cc_notifications ENABLE ROW LEVEL SECURITY;

-- No direct public or authenticated access.
-- The Vercel server will perform authorised operations.
REVOKE ALL ON public.cc_accounts FROM anon, authenticated;
REVOKE ALL ON public.cc_communities FROM anon, authenticated;
REVOKE ALL ON public.cc_community_data FROM anon, authenticated;
REVOKE ALL ON public.cc_leader_approvals FROM anon, authenticated;
REVOKE ALL ON public.cc_dm_presence FROM anon, authenticated;
REVOKE ALL ON public.cc_files FROM anon, authenticated;
REVOKE ALL ON public.cc_vip_payments FROM anon, authenticated;
REVOKE ALL ON public.cc_platform_settings FROM anon, authenticated;
REVOKE ALL ON public.cc_notifications FROM anon, authenticated;

GRANT ALL ON public.cc_accounts TO service_role;
GRANT ALL ON public.cc_communities TO service_role;
GRANT ALL ON public.cc_community_data TO service_role;
GRANT ALL ON public.cc_leader_approvals TO service_role;
GRANT ALL ON public.cc_dm_presence TO service_role;
GRANT ALL ON public.cc_files TO service_role;
GRANT ALL ON public.cc_vip_payments TO service_role;
GRANT ALL ON public.cc_platform_settings TO service_role;
GRANT ALL ON public.cc_notifications TO service_role;
-- ===== PART 2: USERNAMES PER COMMUNITY =====
-- CLASS CONNECT: usernames are unique per school + department + level (one community), not platform-wide.
-- Run once in the Supabase SQL editor. Safe to run again.

-- 1. Drop any existing platform-wide unique rule on username (constraints, then standalone indexes).
do $$
declare r record;
begin
  for r in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.cc_accounts'::regclass
      and c.contype = 'u'
      and exists (
        select 1 from pg_attribute a
        where a.attrelid = c.conrelid and a.attnum = any (c.conkey) and a.attname = 'username'
      )
      and not exists (
        select 1 from pg_attribute a
        where a.attrelid = c.conrelid and a.attnum = any (c.conkey) and a.attname = 'community_id'
      )
  loop
    execute format('alter table public.cc_accounts drop constraint %I', r.conname);
  end loop;

  for r in
    select indexname
    from pg_indexes
    where schemaname = 'public' and tablename = 'cc_accounts'
      and indexdef ilike 'create unique index%'
      and indexdef ilike '%username%'
      and indexdef not ilike '%community_id%'
      and indexname <> 'cc_accounts_pkey'
  loop
    execute format('drop index if exists public.%I', r.indexname);
  end loop;
end $$;

-- 2. Same username allowed in different communities, never twice inside one community.
create unique index if not exists cc_accounts_username_per_community
  on public.cc_accounts (coalesce(community_id::text, ''), lower(username));

-- 3. The reserved administrator username stays unique across the whole platform.
create unique index if not exists cc_accounts_admin_username
  on public.cc_accounts (lower(username)) where lower(username) = 'aypriestley';

-- ===== PART 3: AUDIT LOG =====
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

-- ===== PART 4: FINAL v5 =====
-- CLASS CONNECT: final database step (v5). Safe to run more than once.
-- Run AFTER: (1) the base schema, (2) supabase-username-per-community.sql, (3) supabase-vip-update-v4.sql.

-- 1. Make sure the audit log is private like every other table.
alter table if exists public.cc_audit_log enable row level security;
revoke all on public.cc_audit_log from anon, authenticated;
grant all on public.cc_audit_log to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 2. One person = one account: enforce unique email in the database too (the server already checks it).
create unique index if not exists cc_accounts_email_unique
  on public.cc_accounts (lower(account_data->>'email'))
  where coalesce(account_data->>'email', '') <> '';

-- 3. Faster lookups used by the app.
create index if not exists cc_vip_payments_account_idx on public.cc_vip_payments (account_id, created_at desc);
create index if not exists cc_accounts_vip_idx on public.cc_accounts (vip_until, vip_lifetime);

-- 4. aypriestley: permanent administrator, leader and lifetime VIP (no effect until that account is registered).
update public.cc_accounts
set is_admin = true, vip_lifetime = true, role = 'leader', status = 'active', updated_at = now()
where lower(username) = 'aypriestley';

-- 5. Platform settings: VIP trial stays off (glass is a VIP-only privilege).
insert into public.cc_platform_settings (setting_key, setting_value)
values ('global_vip_trial', '{"active": false, "ends_at": null}'::jsonb)
on conflict (setting_key) do update set setting_value = '{"active": false, "ends_at": null}'::jsonb;

-- 6. Check: should list aypriestley after you register it, and the audit table.
select username, role, is_admin, vip_lifetime from public.cc_accounts where lower(username) = 'aypriestley';
select count(*) as audit_rows from public.cc_audit_log;
