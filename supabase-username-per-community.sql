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
