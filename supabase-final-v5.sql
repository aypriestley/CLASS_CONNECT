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
