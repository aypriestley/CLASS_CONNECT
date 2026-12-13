-- CLASS CONNECT: browser push notification subscriptions.
-- Run once in Supabase after the existing schema migrations.

create table if not exists public.cc_push_subscriptions (
  endpoint text primary key,
  user_id text not null,
  community_id text not null,
  subscription_data jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists cc_push_subscriptions_user_idx
  on public.cc_push_subscriptions (user_id, community_id);

create index if not exists cc_push_subscriptions_community_idx
  on public.cc_push_subscriptions (community_id);

alter table public.cc_push_subscriptions enable row level security;
revoke all on public.cc_push_subscriptions from anon, authenticated;
grant all on public.cc_push_subscriptions to service_role;
