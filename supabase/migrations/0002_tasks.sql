-- Mandigo 0002: tasks are the central entity. Per the PRD, "every task can become
-- a module" -- category tells the app which detail experience to open, and the
-- workout_id / meal_id links carry the module payload.

do $$
begin
  create type public.task_category as enum ('general', 'fitness', 'nutrition', 'work', 'school');
exception
  when duplicate_object then null;
end $$;
do $$
begin
  create type public.task_status as enum ('not_started', 'in_progress', 'completed');
exception
  when duplicate_object then null;
end $$;
do $$
begin
  create type public.task_priority as enum ('low', 'medium', 'high');
exception
  when duplicate_object then null;
end $$;
do $$
begin
  create type public.task_source as enum ('manual', 'quick_capture', 'assigned');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Null when self-created; set to the admin's id when assigned from the backoffice.
  assigned_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  description text,
  notes text,
  category public.task_category not null default 'general',
  status public.task_status not null default 'not_started',
  priority public.task_priority not null default 'medium',
  source public.task_source not null default 'manual',
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  scheduled_for date,
  due_at timestamptz,
  completed_at timestamptz,
  -- Work shift details, school assignment info, etc. Keeps narrow modules out of the schema.
  metadata jsonb not null default '{}'::jsonb,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_user_scheduled_idx on public.tasks (user_id, scheduled_for);
create index if not exists tasks_user_status_idx on public.tasks (user_id, status);

drop trigger if exists tasks_touch_updated_at on public.tasks;
create trigger tasks_touch_updated_at
  before update on public.tasks
  for each row execute function public.touch_updated_at();

-- Keeps completed_at honest no matter which client writes the row.
create or replace function public.sync_task_completed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'completed' and (old.status is distinct from 'completed') then
    new.completed_at = coalesce(new.completed_at, now());
  elsif new.status <> 'completed' then
    new.completed_at = null;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_sync_completed_at on public.tasks;
create trigger tasks_sync_completed_at
  before insert or update on public.tasks
  for each row execute function public.sync_task_completed_at();

create table if not exists public.task_checklist_items (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  label text not null,
  is_done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists task_checklist_items_task_idx on public.task_checklist_items (task_id);

-- Quick Capture inbox. Sprint 4 fixed "convert to task"; converted_task_id is what
-- makes that conversion idempotent instead of spawning duplicates.
do $$
begin
  create type public.capture_type as enum ('task', 'idea', 'note');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0),
  type public.capture_type not null default 'task',
  converted_task_id uuid references public.tasks (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists captures_user_idx on public.captures (user_id, created_at desc);

alter table public.tasks enable row level security;
alter table public.task_checklist_items enable row level security;
alter table public.captures enable row level security;

drop policy if exists "members manage own tasks" on public.tasks;
create policy "members manage own tasks"
  on public.tasks for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins manage all tasks" on public.tasks;
create policy "admins manage all tasks"
  on public.tasks for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "members manage own checklist items" on public.task_checklist_items;
create policy "members manage own checklist items"
  on public.task_checklist_items for all
  using (exists (
    select 1 from public.tasks t
    where t.id = task_id and t.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.tasks t
    where t.id = task_id and t.user_id = auth.uid()
  ));

drop policy if exists "admins manage all checklist items" on public.task_checklist_items;
create policy "admins manage all checklist items"
  on public.task_checklist_items for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "members manage own captures" on public.captures;
create policy "members manage own captures"
  on public.captures for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins read all captures" on public.captures;
create policy "admins read all captures"
  on public.captures for select
  using (public.is_admin());
