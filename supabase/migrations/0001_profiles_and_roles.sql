-- Mandigo 0001: identity, roles, and the admin/member relationship.

do $$
begin
  create type public.user_role as enum ('admin', 'member');
exception
  when duplicate_object then null;
end $$;
do $$
begin
  create type public.account_status as enum ('active', 'suspended');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  role public.user_role not null default 'member',
  status public.account_status not null default 'active',
  -- The admin who manages this member (the PT/coach relationship in the PRD).
  coach_id uuid references public.profiles (id) on delete set null,
  timezone text not null default 'UTC',
  onboarded_at timestamptz,
  last_active_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_coach_id_idx on public.profiles (coach_id);
create index if not exists profiles_role_idx on public.profiles (role);

-- Reading the caller's role directly from profiles inside a profiles policy would
-- recurse. SECURITY DEFINER bypasses RLS so the check terminates.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Lets admin policies on other tables scope to "members I coach" without recursing.
create or replace function public.coaches(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = target and coach_id = auth.uid()
  );
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Every auth signup gets a profile row, so the app never has to create one.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', ''),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS can gate which ROWS a user updates but not which COLUMNS, so without this a
-- member could promote themselves with: update profiles set role='admin' where id=auth.uid()
create or replace function public.guard_privileged_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- No auth.uid() means this is the service_role, a migration, or the SQL editor --
  -- all already-privileged contexts, and the one way to bootstrap the first admin.
  -- An anonymous API caller can't reach here: no RLS policy on profiles passes
  -- when auth.uid() is null, so the update matches zero rows.
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.status is distinct from old.status
     or new.coach_id is distinct from old.coach_id then
    raise exception 'not allowed to modify role, status, or coach assignment';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_guard_privileged_columns on public.profiles;
create trigger profiles_guard_privileged_columns
  before update on public.profiles
  for each row execute function public.guard_privileged_profile_columns();

alter table public.profiles enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile"
  on public.profiles for select
  using (id = auth.uid());

drop policy if exists "admins read all profiles" on public.profiles;
create policy "admins read all profiles"
  on public.profiles for select
  using (public.is_admin());

drop policy if exists "update own profile" on public.profiles;
create policy "update own profile"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "admins update any profile" on public.profiles;
create policy "admins update any profile"
  on public.profiles for update
  using (public.is_admin())
  with check (public.is_admin());
