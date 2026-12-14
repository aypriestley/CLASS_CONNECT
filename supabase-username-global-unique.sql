-- CLASS CONNECT: usernames are globally unique, case-insensitively.
-- Run once in the Supabase SQL editor. Safe to run again.
-- Keep this schema rule aligned with server/handlers/auth.js and the cc_accounts
-- username conflict message. Existing global constraints/indexes are preserved.

-- Remove the former community-scoped rule; it allowed names which production rejects.
drop index if exists public.cc_accounts_username_per_community;
drop index if exists public.cc_accounts_admin_username;

-- If production already has the cc_accounts_username_unique constraint, its
-- backing index satisfies this IF NOT EXISTS. Otherwise create the same rule.
create unique index if not exists cc_accounts_username_unique
  on public.cc_accounts (lower(username));
