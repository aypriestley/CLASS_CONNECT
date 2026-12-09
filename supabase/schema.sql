-- CLASS CONNECT: Supabase schema for Auth, directory, community data and GitHub file metadata.
-- Apply to a NEW Supabase project only unless you have reviewed and adapted it as a migration.
-- Run in the Supabase SQL Editor, then complete the live acceptance tests in RELEASE_CHECKLIST.md.

begin;
create extension if not exists pgcrypto;

-- ---------- Directory ----------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 90),
  key text not null unique check (char_length(key) between 2 and 120),
  created_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  key text not null check (char_length(key) between 2 and 120),
  created_at timestamptz not null default now(),
  unique (school_id, key),
  unique (id, school_id)
);

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  dept_id uuid not null,
  level integer not null check (level in (100,200,300,400,500,600,700)),
  status text not null default 'setup' check (status in ('setup','published','suspended')),
  founder_id uuid not null references auth.users(id) on delete restrict,
  description text not null default '',
  courses text[] not null default array['General']::text[],
  features jsonb not null default '{"questions":true,"answers":true,"announcements":true,"ghost":true,"reviewAnswers":true}'::jsonb check (jsonb_typeof(features) = 'object'),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default now(),
  constraint communities_dept_school_fk foreign key (dept_id, school_id)
    references public.departments(id, school_id) on delete restrict,
  unique (dept_id, level)
);

-- ---------- Account profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_.]{3,20}$'),
  role text not null default 'student' check (role in ('student','leader')),
  status text not null default 'active' check (status in ('active','pending','rejected','suspended')),
  position text,
  custom_position text not null default '',
  founding boolean not null default false,
  perms jsonb not null default '{}'::jsonb check (jsonb_typeof(perms) = 'object'),
  prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(prefs) = 'object'),
  community_id uuid references public.communities(id) on delete set null,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_username_lower_uidx on public.profiles (lower(username));
create unique index schools_name_lower_uidx on public.schools (lower(name));
create unique index departments_name_lower_uidx on public.departments (school_id, lower(name));
create index profiles_community_idx on public.profiles (community_id, status, role);

-- Public directory view intentionally omits founder IDs and private settings/features.
create view public.community_directory with (security_barrier = true) as
select id, school_id, dept_id, level, description, courses, created_at
from public.communities where status = 'published';

-- ---------- Community content ----------
create table public.chat_groups (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  description text not null default '',
  everyone boolean not null default true,
  members uuid[] not null default '{}',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  scope text not null check (scope in ('general','leaders','dm','group')),
  group_id uuid references public.chat_groups(id) on delete cascade,
  thread_user uuid references public.profiles(id) on delete restrict,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  ghost boolean not null default false,
  type text not null check (type in ('text','voice','pdf')),
  body text check (body is null or char_length(body) <= 3000),
  file_key text,
  reply_to uuid references public.messages(id) on delete set null,
  pinned boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  constraint messages_scope_shape check (
    (scope = 'group' and group_id is not null) or
    (scope <> 'group' and group_id is null)
  ),
  constraint messages_dm_target check (
    (scope = 'dm' and thread_user is not null) or
    (scope <> 'dm' and thread_user is null)
  )
);
create index messages_community_scope_created_idx on public.messages (community_id, scope, created_at desc);
create index messages_group_created_idx on public.messages (group_id, created_at desc) where group_id is not null;
create index messages_dm_thread_idx on public.messages (thread_user, created_at desc) where scope = 'dm';

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  kind text not null check (kind in ('announcement','question','assignment','resource')),
  title text not null check (char_length(title) between 1 and 140),
  body text not null default '',
  course text not null default '',
  due timestamptz,
  file_keys text[] not null default '{}',
  pinned boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index posts_community_kind_created_idx on public.posts (community_id, kind, created_at desc);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 3000),
  file_keys text[] not null default '{}',
  status text not null default 'Pending review' check (status in ('Pending review','Approved','Needs revision')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, author_id)
);
create index answers_post_created_idx on public.answers (post_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null default 'info',
  title text not null check (char_length(title) between 1 and 140),
  body text not null default '',
  route text not null default '/',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_read_created_idx on public.notifications (user_id, read, created_at desc);

create table public.resource_categories (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '',
  visible boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (community_id, name),
  unique (id, community_id)
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  category_id uuid,
  title text not null check (char_length(title) between 1 and 140),
  description text not null default '',
  file_key text not null,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint resources_category_community_fk foreign key (category_id, community_id)
    references public.resource_categories(id, community_id) on delete set null (category_id)
);
create index resources_community_created_idx on public.resources (community_id, created_at desc);

create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  day text not null check (day in ('Mon','Tue','Wed','Thu','Fri','Sat','Sun')),
  start_time time not null,
  end_time time not null,
  course text not null,
  venue text not null default '',
  created_by uuid not null references public.profiles(id) on delete restrict,
  check (end_time > start_time)
);

create table public.community_info (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  body text not null default '',
  sort_order integer not null default 0,
  updated_by uuid not null references public.profiles(id) on delete restrict,
  updated_at timestamptz not null default now()
);

create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  community_id uuid not null references public.communities(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null default '',
  status text not null default 'open' check (status in ('open','dismissed','actioned')),
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);

-- ---------- Security helper functions ----------
create function public.my_community() returns uuid
language sql stable security definer set search_path = public, pg_temp
as $$ select p.community_id from public.profiles p where p.id = auth.uid() $$;

create function public.is_published_community(target_community uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.communities c where c.id = target_community and c.status = 'published') $$;

create function public.is_active_member(cid uuid default public.my_community()) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active' and p.community_id = cid) $$;

create function public.is_leader() returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select coalesce((select p.role = 'leader' and p.status = 'active' from public.profiles p where p.id = auth.uid()), false) $$;

create function public.has_perm(permission_key text) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce((select p.role = 'leader' and p.status = 'active' and
    (p.founding or coalesce((p.perms ->> permission_key)::boolean, false))
    from public.profiles p where p.id = auth.uid()), false)
$$;

create function public.message_belongs_to_community(mid uuid, cid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.messages m where m.id = mid and m.community_id = cid) $$;

create function public.can_dm_target(target_user uuid, cid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select cid = public.my_community() and public.is_active_member(cid) and
    exists (select 1 from public.profiles p where p.id = target_user and p.community_id = cid and p.status = 'active')
$$;

create function public.post_permission(kind_key text) returns text
language sql immutable
as $$ select case kind_key when 'announcement' then 'announcements' when 'question' then 'questions' when 'assignment' then 'assignments' else 'resources' end $$;

-- New leaders can only be made founders by inserting a community tied to their own
-- pending profile. This trigger performs the one-time promotion transactionally.
create function public.make_founder() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if new.founder_id <> auth.uid() then raise exception 'Founder must be the signed-in user'; end if;
  perform set_config('cc.profile_bypass', '1', true);
  update public.profiles
     set role = 'leader', status = 'active', founding = true,
         community_id = new.id, perms = '{}'::jsonb, updated_at = now()
   where id = new.founder_id and role = 'leader' and status = 'pending'
     and community_id is null and not founding;
  if not found then raise exception 'A pending leader profile is required before creating a community'; end if;
  perform set_config('cc.profile_bypass', '0', true);
  return new;
end $$;
create trigger trg_make_founder after insert on public.communities
for each row execute function public.make_founder();

create function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if current_setting('cc.profile_bypass', true) = '1' then return new; end if;
  if (new.role, new.status, new.founding, new.perms, new.community_id)
      is distinct from (old.role, old.status, old.founding, old.perms, old.community_id) then
    if auth.uid() = old.id then raise exception 'You cannot change your own role, approval, permissions or community'; end if;
    if not (public.has_perm('applications') or public.has_perm('members'))
       or old.community_id is distinct from public.my_community()
       or new.community_id is distinct from old.community_id then
      raise exception 'Not authorised to change protected profile fields';
    end if;
  end if;
  return new;
end $$;
create trigger trg_protect_profile before update on public.profiles
for each row execute function public.protect_profile();

create function public.protect_community() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if current_setting('cc.community_bypass', true) = '1' then return new; end if;
  if (new.founder_id, new.school_id, new.dept_id, new.level, new.status)
       is distinct from (old.founder_id, old.school_id, old.dept_id, old.level, old.status) then
    raise exception 'Community identity and publishing state can only be changed through approved actions';
  end if;
  return new;
end $$;
create trigger trg_protect_community before update on public.communities
for each row execute function public.protect_community();

-- Approval is a database action, not a client-side role toggle.
create function public.review_leader_application(target_user uuid, approve boolean, granted_permissions jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.has_perm('applications') then raise exception 'Not authorised'; end if;
  if coalesce(jsonb_typeof(granted_permissions), '') <> 'object' then raise exception 'Permissions must be an object'; end if;
  if exists (select 1 from jsonb_each(granted_permissions) e
             where e.key not in ('announcements','resources','questions','answers','assignments','inbox','moderation','ghost','groups','members','applications','settings')
                or jsonb_typeof(e.value) <> 'boolean') then
    raise exception 'Unknown permission or non-boolean permission value';
  end if;
  perform set_config('cc.profile_bypass', '1', true);
  update public.profiles
     set status = case when approve then 'active' else 'rejected' end,
         perms = case when approve then granted_permissions else '{}'::jsonb end,
         updated_at = now()
   where id = target_user and role = 'leader' and status = 'pending' and not founding
     and community_id = public.my_community() and id <> auth.uid();
  if not found then
    perform set_config('cc.profile_bypass', '0', true);
    raise exception 'Application not found or already reviewed';
  end if;
  perform set_config('cc.profile_bypass', '0', true);
end $$;

create function public.resubmit_leader_application() returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  perform set_config('cc.profile_bypass', '1', true);
  update public.profiles set status = 'pending', perms = '{}'::jsonb, updated_at = now()
   where id = auth.uid() and role = 'leader' and status = 'rejected' and community_id is not null;
  if not found then
    perform set_config('cc.profile_bypass', '0', true);
    raise exception 'No rejected application is available to resubmit';
  end if;
  perform set_config('cc.profile_bypass', '0', true);
end $$;

create function public.set_leader_permissions(target_user uuid, granted_permissions jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.founding and p.role = 'leader' and p.status = 'active') then
    raise exception 'Only the Founding Leader can change leader permissions';
  end if;
  if coalesce(jsonb_typeof(granted_permissions), '') <> 'object' then raise exception 'Permissions must be an object'; end if;
  if exists (select 1 from jsonb_each(granted_permissions) e
             where e.key not in ('announcements','resources','questions','answers','assignments','inbox','moderation','ghost','groups','members','applications','settings')
                or jsonb_typeof(e.value) <> 'boolean') then
    raise exception 'Unknown permission or non-boolean permission value';
  end if;
  perform set_config('cc.profile_bypass', '1', true);
  update public.profiles set perms = granted_permissions, updated_at = now()
   where id = target_user and role = 'leader' and status = 'active' and not founding
     and community_id = public.my_community() and id <> auth.uid();
  if not found then
    perform set_config('cc.profile_bypass', '0', true);
    raise exception 'Leader not found';
  end if;
  perform set_config('cc.profile_bypass', '0', true);
end $$;

create function public.remove_leader(target_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.founding and p.role = 'leader' and p.status = 'active') then
    raise exception 'Only the Founding Leader can remove another leader';
  end if;
  perform set_config('cc.profile_bypass', '1', true);
  update public.profiles set role = 'student', position = null, custom_position = '',
      perms = '{}'::jsonb, founding = false, community_id = null, updated_at = now()
   where id = target_user and role = 'leader' and status = 'active' and not founding
     and community_id = public.my_community() and id <> auth.uid();
  if not found then
    perform set_config('cc.profile_bypass', '0', true);
    raise exception 'Leader not found';
  end if;
  perform set_config('cc.profile_bypass', '0', true);
end $$;

create function public.remove_member(target_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.has_perm('members') then raise exception 'Not authorised'; end if;
  perform set_config('cc.profile_bypass', '1', true);
  update public.profiles set community_id = null, updated_at = now()
   where id = target_user and role = 'student' and status = 'active'
     and community_id = public.my_community() and id <> auth.uid();
  if not found then
    perform set_config('cc.profile_bypass', '0', true);
    raise exception 'Student member not found';
  end if;
  perform set_config('cc.profile_bypass', '0', true);
end $$;

create function public.join_community(target_community uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.communities c where c.id = target_community and c.status = 'published') then
    raise exception 'Community is not open';
  end if;
  perform set_config('cc.profile_bypass', '1', true);
  update public.profiles set community_id = target_community, role = 'student', status = 'active',
      founding = false, perms = '{}'::jsonb, position = null, custom_position = '', updated_at = now()
   where id = auth.uid() and role = 'student' and status = 'active' and community_id is distinct from target_community;
  if not found then
    perform set_config('cc.profile_bypass', '0', true);
    raise exception 'This account cannot join another community';
  end if;
  perform set_config('cc.profile_bypass', '0', true);
end $$;

create function public.publish_community() returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.has_perm('settings') then raise exception 'Not authorised'; end if;
  perform set_config('cc.community_bypass', '1', true);
  update public.communities set status = 'published' where id = public.my_community() and status = 'setup';
  if not found then
    perform set_config('cc.community_bypass', '0', true);
    raise exception 'Community is not awaiting publication';
  end if;
  perform set_config('cc.community_bypass', '0', true);
end $$;

create function public.delete_message(message_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare m public.messages;
begin
  select * into m from public.messages where id = message_id;
  if m.id is null or m.community_id is distinct from public.my_community() then raise exception 'Message not found'; end if;
  if m.sender_id = auth.uid() or ((public.has_perm('moderation') or public.has_perm('groups')) and m.scope in ('general','leaders','group')) then
    update public.messages set deleted = true, body = null, file_key = null where id = message_id;
  else raise exception 'Not authorised'; end if;
end $$;

create function public.pin_message(message_id uuid, should_pin boolean) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.has_perm('moderation') then raise exception 'Not authorised'; end if;
  update public.messages set pinned = should_pin
   where id = message_id and community_id = public.my_community() and scope in ('general','leaders','group');
  if not found then raise exception 'Message not found'; end if;
end $$;

-- ---------- RLS on every exposed table ----------
alter table public.schools enable row level security;
alter table public.departments enable row level security;
alter table public.communities enable row level security;
alter table public.profiles enable row level security;
alter table public.chat_groups enable row level security;
alter table public.messages enable row level security;
alter table public.posts enable row level security;
alter table public.answers enable row level security;
alter table public.notifications enable row level security;
alter table public.resource_categories enable row level security;
alter table public.resources enable row level security;
alter table public.timetable_entries enable row level security;
alter table public.community_info enable row level security;
alter table public.message_reports enable row level security;

-- Directory: public read; only a not-yet-attached leader applicant may add a new school/dept.
create policy schools_read on public.schools for select to anon, authenticated using (true);
create policy schools_add on public.schools for insert to authenticated with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'leader' and p.status = 'pending' and p.community_id is null));
create policy depts_read on public.departments for select to anon, authenticated using (true);
create policy depts_add on public.departments for insert to authenticated with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'leader' and p.status = 'pending' and p.community_id is null));

-- Published community directory is public; private setup state is founder-only.
create policy communities_read on public.communities for select to authenticated using (
  founder_id = auth.uid() or id = public.my_community());
create policy communities_add on public.communities for insert to authenticated with check (
  status = 'setup' and founder_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid()
    and p.role = 'leader' and p.status = 'pending' and p.community_id is null));
create policy communities_update on public.communities for update to authenticated using (
  id = public.my_community() and public.has_perm('settings')) with check (
  id = public.my_community() and public.has_perm('settings'));

-- New profiles can only be created for the authenticated user. An account can never
-- create itself as an active leader or grant itself permissions.
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or (community_id = public.my_community() and
    (public.has_perm('members') or public.has_perm('applications'))));
create policy profiles_add on public.profiles for insert to authenticated with check (
  id = auth.uid() and not founding and perms = '{}'::jsonb and
  ((role = 'student' and status = 'active' and community_id is not null) or
   (role = 'leader' and status = 'pending')) and
  (community_id is null or public.is_published_community(community_id)));
create policy profiles_self_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Ordinary members need a class directory, not everyone else's permission JSON.
create view public.community_profiles with (security_barrier = true) as
select p.id, p.username, p.role, p.status, p.position, p.custom_position,
       p.founding, p.community_id, p.joined_at
from public.profiles p
where p.community_id = public.my_community() and p.status = 'active' and public.is_active_member();

-- Groups are limited to the caller's active community.
create function public.can_see_group(g public.chat_groups) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select g.community_id = public.my_community() and public.is_active_member(g.community_id)
  and (g.everyone or auth.uid() = any(g.members) or public.is_leader()) $$;
create policy groups_read on public.chat_groups for select to authenticated using (public.can_see_group(chat_groups));
create policy groups_add on public.chat_groups for insert to authenticated with check (
  community_id = public.my_community() and public.has_perm('groups') and created_by = auth.uid());
create policy groups_edit on public.chat_groups for update to authenticated using (
  community_id = public.my_community() and public.has_perm('groups'))
  with check (community_id = public.my_community() and public.has_perm('groups'));
create policy groups_delete on public.chat_groups for delete to authenticated using (
  community_id = public.my_community() and public.has_perm('groups'));

-- Raw messages are not granted to clients. The view below masks Ghost Mode identities.
create policy messages_add on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and pinned = false and deleted = false and
  community_id = public.my_community() and public.is_active_member(community_id) and
  ((scope = 'general') or
   (scope = 'leaders' and public.is_leader() and not ghost) or
   (scope = 'group' and not ghost and exists (select 1 from public.chat_groups g where g.id = group_id and public.can_see_group(g))) or
   (scope = 'dm' and not ghost and public.can_dm_target(thread_user, community_id)))
);

-- Posts: every active member reads; relevant leaders publish/edit/remove.
create policy posts_read on public.posts for select to authenticated using (
  community_id = public.my_community() and public.is_active_member(community_id));
create policy posts_add on public.posts for insert to authenticated with check (
  community_id = public.my_community() and public.has_perm(public.post_permission(kind)) and created_by = auth.uid());
create policy posts_edit on public.posts for update to authenticated using (
  community_id = public.my_community() and public.has_perm(public.post_permission(kind)))
  with check (community_id = public.my_community() and public.has_perm(public.post_permission(kind)));
create policy posts_delete on public.posts for delete to authenticated using (
  community_id = public.my_community() and public.has_perm(public.post_permission(kind)));

-- Answers: members answer published questions/assignments; authors see their own, others see approved;
-- assigned leaders can moderate all answers in their community.
create policy answers_read on public.answers for select to authenticated using (
  exists (select 1 from public.posts p where p.id = post_id and p.community_id = public.my_community()) and
  (author_id = auth.uid() or status = 'Approved' or public.has_perm('answers')));
create policy answers_add on public.answers for insert to authenticated with check (
  author_id = auth.uid() and
  (status = 'Pending review' or (status = 'Approved' and exists (select 1 from public.communities c where c.id = public.my_community() and c.features ->> 'reviewAnswers' = 'false'))) and
  exists (select 1 from public.posts p where p.id = post_id and p.community_id = public.my_community() and p.kind in ('question','assignment')));
create policy answers_own_update on public.answers for update to authenticated using (
  author_id = auth.uid() and status <> 'Approved') with check (
  author_id = auth.uid() and status = 'Pending review' and
  exists (select 1 from public.posts p where p.id = post_id and p.community_id = public.my_community() and p.kind in ('question','assignment')));
create policy answers_moderate on public.answers for update to authenticated using (
  public.has_perm('answers') and exists (select 1 from public.posts p where p.id = post_id and p.community_id = public.my_community()))
  with check (public.has_perm('answers') and exists (select 1 from public.posts p where p.id = post_id and p.community_id = public.my_community()));
create policy answers_delete on public.answers for delete to authenticated using (
  author_id = auth.uid() or (public.has_perm('answers') and exists (select 1 from public.posts p where p.id = post_id and p.community_id = public.my_community())));

-- Notifications: private to their recipient. Only the recipient can mark as read.
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = auth.uid());

-- Academic category and timetable data.
create policy categories_read on public.resource_categories for select to authenticated using (community_id = public.my_community() and public.is_active_member(community_id));
create policy categories_add on public.resource_categories for insert to authenticated with check (
  community_id = public.my_community() and public.has_perm('resources') and created_by = auth.uid());
create policy categories_edit on public.resource_categories for update to authenticated using (
  community_id = public.my_community() and public.has_perm('resources'))
  with check (community_id = public.my_community() and public.has_perm('resources'));
create policy categories_delete on public.resource_categories for delete to authenticated using (
  community_id = public.my_community() and public.has_perm('resources'));
create policy resources_read on public.resources for select to authenticated using (community_id = public.my_community() and public.is_active_member(community_id));
create policy resources_add on public.resources for insert to authenticated with check (
  community_id = public.my_community() and public.has_perm('resources') and uploaded_by = auth.uid());
create policy resources_update on public.resources for update to authenticated using (
  community_id = public.my_community() and public.has_perm('resources'))
  with check (community_id = public.my_community() and public.has_perm('resources'));
create policy resources_delete on public.resources for delete to authenticated using (
  community_id = public.my_community() and public.has_perm('resources'));
create policy timetable_read on public.timetable_entries for select to authenticated using (community_id = public.my_community() and public.is_active_member(community_id));
create policy timetable_add on public.timetable_entries for insert to authenticated with check (
  community_id = public.my_community() and public.has_perm('settings') and created_by = auth.uid());
create policy timetable_edit on public.timetable_entries for update to authenticated using (
  community_id = public.my_community() and public.has_perm('settings'))
  with check (community_id = public.my_community() and public.has_perm('settings'));
create policy timetable_delete on public.timetable_entries for delete to authenticated using (
  community_id = public.my_community() and public.has_perm('settings'));
create policy community_info_read on public.community_info for select to authenticated using (community_id = public.my_community() and public.is_active_member(community_id));
create policy community_info_manage on public.community_info for all to authenticated
  using (community_id = public.my_community() and public.has_perm('settings'))
  with check (community_id = public.my_community() and public.has_perm('settings') and updated_by = auth.uid());

-- Reports can be filed by a community member; only moderation leaders can review them.
create policy reports_add on public.message_reports for insert to authenticated with check (
  reporter_id = auth.uid() and community_id = public.my_community() and public.is_active_member(community_id) and
  public.message_belongs_to_community(message_reports.message_id, message_reports.community_id));
create policy reports_read on public.message_reports for select to authenticated using (
  reporter_id = auth.uid() or (community_id = public.my_community() and public.has_perm('moderation')));
create policy reports_review on public.message_reports for update to authenticated using (
  community_id = public.my_community() and public.has_perm('moderation')) with check (
  community_id = public.my_community() and public.has_perm('moderation'));

-- Ghost-masked feed: this view is intentionally owner-executed; direct access to the raw
-- messages table is revoked below. The predicates explicitly enforce community/scope privacy.
create view public.messages_feed with (security_barrier = true) as
select m.id, m.community_id, m.scope, m.group_id, m.thread_user, m.type, m.body,
       m.file_key, m.reply_to, m.pinned, m.deleted, m.created_at, m.ghost,
       case when m.ghost and m.sender_id <> auth.uid() and not public.has_perm('ghost') then null else m.sender_id end as sender_id,
       case when m.ghost then 'Anonymous ' || lpad((100 + ((hashtext(m.sender_id::text || m.community_id::text)::bigint & 2147483647) % 900))::text, 3, '0') end as anon_label
from public.messages m
where m.community_id = public.my_community() and public.is_active_member(m.community_id) and (
  m.scope = 'general' or
  (m.scope = 'leaders' and public.is_leader()) or
  (m.scope = 'group' and exists (select 1 from public.chat_groups g where g.id = m.group_id and public.can_see_group(g))) or
  (m.scope = 'dm' and (m.sender_id = auth.uid() or m.thread_user = auth.uid() or public.has_perm('inbox')))
);

-- ---------- Explicit grants: least privilege, especially for raw messages and protected columns ----------
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
grant select on public.schools, public.departments to anon, authenticated;
grant select on public.communities to authenticated;
grant select on public.community_directory to anon, authenticated;
grant insert on public.schools, public.departments, public.communities to authenticated;
grant update (description, courses, features, settings) on public.communities to authenticated;
grant select on public.profiles to authenticated;
grant select on public.community_profiles to authenticated;
grant insert on public.profiles to authenticated;
grant update (username, prefs) on public.profiles to authenticated;
grant select, insert, delete on public.chat_groups to authenticated;
grant update (name, description, everyone, members) on public.chat_groups to authenticated;
grant insert on public.messages to authenticated;
grant select on public.messages_feed to authenticated;
grant select, insert, delete on public.posts to authenticated;
grant update (title, body, course, due, file_keys, pinned, updated_at) on public.posts to authenticated;
grant select, insert, delete on public.answers to authenticated;
grant update (body, file_keys, status, note, updated_at) on public.answers to authenticated;
grant select, update (read), delete on public.notifications to authenticated;
grant select, insert, update, delete on public.resource_categories to authenticated;
grant select, insert, delete on public.resources to authenticated;
grant update (category_id, title, description) on public.resources to authenticated;
grant select, insert, delete on public.timetable_entries to authenticated;
grant update (day, start_time, end_time, course, venue) on public.timetable_entries to authenticated;
grant select, insert, update, delete on public.community_info to authenticated;
grant select, insert on public.message_reports to authenticated;
grant update (status) on public.message_reports to authenticated;

revoke all on function public.make_founder() from public, anon, authenticated;
revoke all on function public.protect_profile() from public, anon, authenticated;
revoke all on function public.protect_community() from public, anon, authenticated;
revoke all on function public.is_published_community(uuid) from public, anon;
revoke all on function public.my_community() from public;
revoke all on function public.is_active_member(uuid) from public, anon;
revoke all on function public.is_leader() from public, anon;
revoke all on function public.has_perm(text) from public, anon;
revoke all on function public.post_permission(text) from public, anon;
revoke all on function public.message_belongs_to_community(uuid, uuid) from public, anon;
revoke all on function public.can_dm_target(uuid, uuid) from public, anon;
revoke all on function public.can_see_group(public.chat_groups) from public, anon;
revoke all on function public.review_leader_application(uuid, boolean, jsonb) from public, anon;
revoke all on function public.resubmit_leader_application() from public, anon;
revoke all on function public.set_leader_permissions(uuid, jsonb) from public, anon;
revoke all on function public.remove_leader(uuid) from public, anon;
revoke all on function public.remove_member(uuid) from public, anon;
revoke all on function public.join_community(uuid) from public, anon;
revoke all on function public.publish_community() from public, anon;
revoke all on function public.delete_message(uuid) from public, anon;
revoke all on function public.pin_message(uuid, boolean) from public, anon;
grant execute on function public.is_published_community(uuid) to authenticated;
grant execute on function public.my_community() to anon, authenticated;
grant execute on function public.is_active_member(uuid) to authenticated;
grant execute on function public.is_leader() to authenticated;
grant execute on function public.has_perm(text) to authenticated;
grant execute on function public.post_permission(text) to authenticated;
grant execute on function public.message_belongs_to_community(uuid, uuid) to authenticated;
grant execute on function public.can_dm_target(uuid, uuid) to authenticated;
grant execute on function public.can_see_group(public.chat_groups) to authenticated;
grant execute on function public.review_leader_application(uuid, boolean, jsonb) to authenticated;
grant execute on function public.resubmit_leader_application() to authenticated;
grant execute on function public.set_leader_permissions(uuid, jsonb) to authenticated;
grant execute on function public.remove_leader(uuid) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.join_community(uuid) to authenticated;
grant execute on function public.publish_community() to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.pin_message(uuid, boolean) to authenticated;

-- Add supported content tables to Supabase Realtime when the standard publication exists.
do $$
declare tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['profiles','communities','chat_groups','messages','posts','answers','notifications','resource_categories','resources','timetable_entries','community_info'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end $$;


commit;


-- ---------- Auth registration transaction ----------
-- Supabase Auth stores the email/password. This function creates the matching
-- profile and either joins the requested published community or establishes a
-- new Founding Leader community. Role/approval fields are never client-editable.
create or replace function public.complete_registration(
  username_in text,
  role_in text,
  school_name_in text,
  department_name_in text,
  level_in integer,
  position_in text default null,
  custom_position_in text default '',
  community_id_in uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  uid uuid := auth.uid();
  sch public.schools;
  dep public.departments;
  comm public.communities;
  prof public.profiles;
  school_clean text := regexp_replace(btrim(coalesce(school_name_in,'')), '\s+', ' ', 'g');
  dept_clean text := regexp_replace(btrim(coalesce(department_name_in,'')), '\s+', ' ', 'g');
  school_key text;
  dept_key text;
begin
  if uid is null then raise exception 'Sign in before completing registration'; end if;
  if exists (select 1 from public.profiles where id = uid) then
    select * into prof from public.profiles where id = uid;
    select * into comm from public.communities where id = prof.community_id;
    return jsonb_build_object('profile', to_jsonb(prof), 'community', case when comm.id is null then null else to_jsonb(comm) end);
  end if;
  if username_in !~ '^[A-Za-z0-9_.]{3,20}$' then raise exception 'Username must be 3–20 letters, numbers, dots or underscores'; end if;
  if exists (select 1 from public.profiles where lower(username) = lower(username_in)) then raise exception 'That username is already taken'; end if;
  if level_in not in (100,200,300,400,500,600,700) then raise exception 'Choose a valid level'; end if;

  if role_in = 'student' then
    if community_id_in is null then raise exception 'Choose an existing class community'; end if;
    select * into comm from public.communities where id = community_id_in and status = 'published';
    if comm.id is null then raise exception 'That community is not open for registration'; end if;
    select * into sch from public.schools where id = comm.school_id;
    select * into dep from public.departments where id = comm.dept_id;
    insert into public.profiles(id, username, role, status, community_id, prefs)
    values(uid, username_in, 'student', 'active', comm.id,
      '{"assignments":true,"announcements":true,"academics":true,"messages":true,"updates":true}'::jsonb)
    returning * into prof;
  elsif role_in = 'leader' then
    if char_length(school_clean) not between 3 and 90 then raise exception 'Enter the full school name'; end if;
    if char_length(dept_clean) not between 2 and 80 then raise exception 'Enter the department name'; end if;
    if position_in is null or position_in not in ('Class Representative','Assistant Class Representative','Governor','Deputy Governor','Other') then
      raise exception 'Choose a valid leadership position';
    end if;
    if position_in = 'Other' and char_length(btrim(coalesce(custom_position_in,''))) < 3 then
      raise exception 'Enter your leadership position';
    end if;
    school_key := lower(regexp_replace(regexp_replace(school_clean, '[^[:alnum:]]+', ' ', 'g'), '\s+', ' ', 'g'));
    dept_key := lower(regexp_replace(regexp_replace(dept_clean, '[^[:alnum:]]+', ' ', 'g'), '\s+', ' ', 'g'));
    insert into public.schools(name, key) values(school_clean, school_key)
      on conflict (key) do nothing;
    select * into sch from public.schools where key = school_key;
    insert into public.departments(school_id, name, key) values(sch.id, dept_clean, dept_key)
      on conflict (school_id, key) do nothing;
    select * into dep from public.departments where school_id = sch.id and key = dept_key;
    select * into comm from public.communities where dept_id = dep.id and level = level_in;
    if comm.id is not null and comm.status = 'suspended' then
      raise exception 'This community is not accepting leader applications';
    end if;
    if comm.id is not null then
      insert into public.profiles(id, username, role, status, position, custom_position, community_id, prefs)
      values(uid, username_in, 'leader', 'pending', position_in, coalesce(custom_position_in,''), comm.id,
        '{"assignments":true,"announcements":true,"academics":true,"messages":true,"updates":true}'::jsonb)
      returning * into prof;
    else
      insert into public.profiles(id, username, role, status, position, custom_position, community_id, prefs)
      values(uid, username_in, 'leader', 'pending', position_in, coalesce(custom_position_in,''), null,
        '{"assignments":true,"announcements":true,"academics":true,"messages":true,"updates":true}'::jsonb)
      returning * into prof;
      insert into public.communities(school_id, dept_id, level, status, founder_id)
      values(sch.id, dep.id, level_in, 'setup', uid)
      returning * into comm;
      insert into public.resource_categories(community_id, name, description, visible, created_by)
      values
        (comm.id, 'ORC', '', true, uid),
        (comm.id, 'Manuals', '', true, uid),
        (comm.id, 'Timetables', '', true, uid),
        (comm.id, 'Class Information', '', true, uid)
      on conflict (community_id, name) do nothing;
      select * into prof from public.profiles where id = uid;
    end if;
  else
    raise exception 'Choose Student or Leader';
  end if;
  return jsonb_build_object('profile', to_jsonb(prof), 'community', case when comm.id is null then null else to_jsonb(comm) end,
    'school', case when sch.id is null then null else to_jsonb(sch) end,
    'department', case when dep.id is null then null else to_jsonb(dep) end);
end $$;

-- ---------- GitHub private-file metadata ----------
-- The GitHub token and repository path are server-only. Clients can see only
-- metadata for files that their Supabase identity is authorised to retrieve.
create table public.file_objects (
  key text primary key check (key ~ '^(att|voice):[A-Za-z0-9_-]{4,64}$'),
  community_id uuid not null references public.communities(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  visibility text not null check (visibility in ('community','leaders','dm','group')),
  thread_user uuid references public.profiles(id) on delete cascade,
  group_id uuid references public.chat_groups(id) on delete cascade,
  file_kind text not null check (file_kind in ('pdf','voice')),
  file_name text not null check (char_length(file_name) between 1 and 180),
  content_type text not null check (content_type like 'application/%' or content_type like 'audio/%'),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 2621440),
  repo_path text not null unique,
  created_at timestamptz not null default now(),
  constraint file_visibility_shape check (
    (visibility = 'dm' and thread_user is not null and group_id is null) or
    (visibility = 'group' and group_id is not null and thread_user is null) or
    (visibility in ('community','leaders') and thread_user is null and group_id is null)
  )
);
create index file_objects_community_idx on public.file_objects (community_id, visibility, created_at desc);
alter table public.file_objects enable row level security;
create function public.can_access_file(f public.file_objects) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'active' and p.community_id = f.community_id
      and case f.visibility
        when 'community' then true
        when 'leaders' then p.role = 'leader'
        when 'dm' then (auth.uid() = f.owner_id or auth.uid() = f.thread_user or public.has_perm('inbox'))
        when 'group' then exists (
          select 1 from public.chat_groups g where g.id = f.group_id and g.community_id = f.community_id
            and (g.everyone or auth.uid() = any(g.members) or p.role = 'leader')
        )
        else false
      end
  );
$$;
create policy file_objects_read on public.file_objects for select to authenticated using (public.can_access_file(file_objects));
grant select (key, community_id, owner_id, visibility, thread_user, group_id, file_kind, file_name, content_type, byte_size, created_at)
  on public.file_objects to authenticated;
revoke all on public.file_objects from anon;
revoke all on function public.can_access_file(public.file_objects) from public, anon;
grant execute on function public.can_access_file(public.file_objects) to authenticated;
grant usage on schema public to service_role;
grant all on public.file_objects to service_role;

revoke all on function public.complete_registration(text,text,text,text,integer,text,text,uuid) from public, anon;
grant execute on function public.complete_registration(text,text,text,text,integer,text,text,uuid) to authenticated;

-- Keep file metadata in realtime so clients can resolve attachments after login.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and
     not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'file_objects') then
    alter publication supabase_realtime add table public.file_objects;
  end if;
end $$;
