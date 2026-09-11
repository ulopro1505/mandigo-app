-- Mandigo: full database setup, in one file.
--
-- GENERATED -- do not edit by hand. Regenerate after changing any migration or
-- seed file:
--   npm run db:bundle
--
-- Paste the whole file into the Supabase SQL editor and press Run. It creates
-- every table and row level security policy, then loads the starter library.


-- ===========================================================================
-- migrations/0001_profiles_and_roles.sql
-- ===========================================================================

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


-- ===========================================================================
-- migrations/0002_tasks.sql
-- ===========================================================================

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


-- ===========================================================================
-- migrations/0003_calendar.sql
-- ===========================================================================

-- Mandigo 0003: calendar events. task_id lets a workout task and its calendar
-- slot stay in sync, which the Fitness spec calls out explicitly.

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  description text,
  location text,
  category public.task_category not null default 'general',
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_valid_range check (ends_at is null or ends_at >= starts_at)
);

create index if not exists calendar_events_user_starts_idx on public.calendar_events (user_id, starts_at);

drop trigger if exists calendar_events_touch_updated_at on public.calendar_events;
create trigger calendar_events_touch_updated_at
  before update on public.calendar_events
  for each row execute function public.touch_updated_at();

alter table public.calendar_events enable row level security;

drop policy if exists "members manage own events" on public.calendar_events;
create policy "members manage own events"
  on public.calendar_events for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins manage all events" on public.calendar_events;
create policy "admins manage all events"
  on public.calendar_events for all
  using (public.is_admin())
  with check (public.is_admin());


-- ===========================================================================
-- migrations/0004_fitness.sql
-- ===========================================================================

-- Mandigo 0004: fitness. Split into library (exercises, workouts) and
-- performance (sessions), so an admin can build a workout once and assign it to
-- many members without their logged results colliding.

do $$
begin
  create type public.workout_type as enum ('hypertrophy', 'strength', 'endurance', 'recovery', 'mobility', 'conditioning');
exception
  when duplicate_object then null;
end $$;
do $$
begin
  create type public.difficulty_level as enum ('beginner', 'intermediate', 'advanced');
exception
  when duplicate_object then null;
end $$;
do $$
begin
  create type public.session_status as enum ('not_started', 'in_progress', 'completed', 'skipped');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles (id) on delete set null,
  -- Global exercises form the shared Exercise Library every member can browse.
  is_global boolean not null default false,
  name text not null check (char_length(trim(name)) > 0),
  muscle_group text,
  equipment text,
  difficulty public.difficulty_level not null default 'beginner',
  instructions text,
  common_mistakes text,
  coaching_cues text,
  video_url text,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists exercises_muscle_group_idx on public.exercises (muscle_group);
create index if not exists exercises_global_idx on public.exercises (is_global);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  -- Null = reusable library template. Non-null = belongs to / assigned to that member.
  user_id uuid references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  name text not null check (char_length(trim(name)) > 0),
  type public.workout_type not null default 'hypertrophy',
  difficulty public.difficulty_level not null default 'intermediate',
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  target_muscles text[] not null default '{}',
  goal text,
  estimated_calories integer,
  notes text,
  is_template boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workouts_user_idx on public.workouts (user_id);
create index if not exists workouts_template_idx on public.workouts (is_template);

-- The prescription: how this workout programs a given exercise.
create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position integer not null default 0,
  sets integer not null default 3 check (sets > 0),
  reps text not null default '10',
  rest_seconds integer not null default 60 check (rest_seconds >= 0),
  notes text
);

create index if not exists workout_exercises_workout_idx on public.workout_exercises (workout_id, position);

-- The performance: one row each time a member actually trains the workout.
create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid references public.workouts (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  status public.session_status not null default 'not_started',
  scheduled_for date,
  started_at timestamptz,
  completed_at timestamptz,
  duration_minutes integer,
  total_volume numeric,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workout_sessions_user_idx on public.workout_sessions (user_id, scheduled_for);

create table if not exists public.workout_session_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  workout_exercise_id uuid references public.workout_exercises (id) on delete set null,
  exercise_id uuid references public.exercises (id) on delete set null,
  set_number integer not null default 1,
  reps_completed integer,
  weight numeric,
  is_completed boolean not null default false,
  completed_at timestamptz
);

create index if not exists workout_session_sets_session_idx on public.workout_session_sets (session_id);

drop trigger if exists exercises_touch_updated_at on public.exercises;
create trigger exercises_touch_updated_at
  before update on public.exercises
  for each row execute function public.touch_updated_at();

drop trigger if exists workouts_touch_updated_at on public.workouts;
create trigger workouts_touch_updated_at
  before update on public.workouts
  for each row execute function public.touch_updated_at();

drop trigger if exists workout_sessions_touch_updated_at on public.workout_sessions;
create trigger workout_sessions_touch_updated_at
  before update on public.workout_sessions
  for each row execute function public.touch_updated_at();

alter table public.exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_session_sets enable row level security;

drop policy if exists "read global or own exercises" on public.exercises;
create policy "read global or own exercises"
  on public.exercises for select
  using (is_global or created_by = auth.uid());

drop policy if exists "members write own exercises" on public.exercises;
create policy "members write own exercises"
  on public.exercises for insert
  with check (created_by = auth.uid() and not is_global);

drop policy if exists "members update own exercises" on public.exercises;
create policy "members update own exercises"
  on public.exercises for update
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

drop policy if exists "admins manage all exercises" on public.exercises;
create policy "admins manage all exercises"
  on public.exercises for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "read own or template workouts" on public.workouts;
create policy "read own or template workouts"
  on public.workouts for select
  using (user_id = auth.uid() or (user_id is null and is_template));

drop policy if exists "members manage own workouts" on public.workouts;
create policy "members manage own workouts"
  on public.workouts for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins manage all workouts" on public.workouts;
create policy "admins manage all workouts"
  on public.workouts for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "read exercises of visible workouts" on public.workout_exercises;
create policy "read exercises of visible workouts"
  on public.workout_exercises for select
  using (exists (
    select 1 from public.workouts w
    where w.id = workout_id
      and (w.user_id = auth.uid() or (w.user_id is null and w.is_template))
  ));

drop policy if exists "members write exercises of own workouts" on public.workout_exercises;
create policy "members write exercises of own workouts"
  on public.workout_exercises for all
  using (exists (
    select 1 from public.workouts w where w.id = workout_id and w.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.workouts w where w.id = workout_id and w.user_id = auth.uid()
  ));

drop policy if exists "admins manage all workout exercises" on public.workout_exercises;
create policy "admins manage all workout exercises"
  on public.workout_exercises for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "members manage own sessions" on public.workout_sessions;
create policy "members manage own sessions"
  on public.workout_sessions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins read all sessions" on public.workout_sessions;
create policy "admins read all sessions"
  on public.workout_sessions for select
  using (public.is_admin());

drop policy if exists "members manage own session sets" on public.workout_session_sets;
create policy "members manage own session sets"
  on public.workout_session_sets for all
  using (exists (
    select 1 from public.workout_sessions s
    where s.id = session_id and s.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.workout_sessions s
    where s.id = session_id and s.user_id = auth.uid()
  ));

drop policy if exists "admins read all session sets" on public.workout_session_sets;
create policy "admins read all session sets"
  on public.workout_session_sets for select
  using (public.is_admin());


-- ===========================================================================
-- migrations/0005_nutrition.sql
-- ===========================================================================

-- Mandigo 0005: nutrition. Same library/log split as fitness -- a meal is a
-- reusable recipe, a meal_log is one member eating it on one day.

do $$
begin
  create type public.meal_slot as enum ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  is_template boolean not null default false,
  name text not null check (char_length(trim(name)) > 0),
  description text,
  calories integer check (calories is null or calories >= 0),
  protein_g numeric check (protein_g is null or protein_g >= 0),
  carbs_g numeric check (carbs_g is null or carbs_g >= 0),
  fats_g numeric check (fats_g is null or fats_g >= 0),
  recipe text,
  prep_steps text[] not null default '{}',
  prep_minutes integer,
  image_url text,
  video_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists meals_user_idx on public.meals (user_id);
create index if not exists meals_template_idx on public.meals (is_template);

create table if not exists public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  meal_id uuid references public.meals (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  slot public.meal_slot not null default 'lunch',
  logged_for date not null default current_date,
  -- Snapshotted so editing a recipe later never rewrites history.
  calories integer,
  protein_g numeric,
  carbs_g numeric,
  fats_g numeric,
  is_completed boolean not null default false,
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists meal_logs_user_date_idx on public.meal_logs (user_id, logged_for);

create table if not exists public.nutrition_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  set_by uuid references public.profiles (id) on delete set null,
  -- Null = the member's standing default; a date = an override for that day.
  effective_date date,
  calories integer not null default 2500,
  protein_g numeric not null default 180,
  carbs_g numeric not null default 300,
  fats_g numeric not null default 75,
  water_ml integer not null default 3000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists nutrition_targets_user_date_idx
  on public.nutrition_targets (user_id, coalesce(effective_date, '1970-01-01'::date));

create table if not exists public.hydration_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  logged_for date not null default current_date,
  amount_ml integer not null check (amount_ml > 0),
  created_at timestamptz not null default now()
);

create index if not exists hydration_logs_user_date_idx on public.hydration_logs (user_id, logged_for);

drop trigger if exists meals_touch_updated_at on public.meals;
create trigger meals_touch_updated_at
  before update on public.meals
  for each row execute function public.touch_updated_at();

drop trigger if exists nutrition_targets_touch_updated_at on public.nutrition_targets;
create trigger nutrition_targets_touch_updated_at
  before update on public.nutrition_targets
  for each row execute function public.touch_updated_at();

alter table public.meals enable row level security;
alter table public.meal_logs enable row level security;
alter table public.nutrition_targets enable row level security;
alter table public.hydration_logs enable row level security;

drop policy if exists "read own or template meals" on public.meals;
create policy "read own or template meals"
  on public.meals for select
  using (user_id = auth.uid() or (user_id is null and is_template));

drop policy if exists "members manage own meals" on public.meals;
create policy "members manage own meals"
  on public.meals for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins manage all meals" on public.meals;
create policy "admins manage all meals"
  on public.meals for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "members manage own meal logs" on public.meal_logs;
create policy "members manage own meal logs"
  on public.meal_logs for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins read all meal logs" on public.meal_logs;
create policy "admins read all meal logs"
  on public.meal_logs for select
  using (public.is_admin());

drop policy if exists "members read own targets" on public.nutrition_targets;
create policy "members read own targets"
  on public.nutrition_targets for select
  using (user_id = auth.uid());

drop policy if exists "admins manage all targets" on public.nutrition_targets;
create policy "admins manage all targets"
  on public.nutrition_targets for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "members manage own hydration" on public.hydration_logs;
create policy "members manage own hydration"
  on public.hydration_logs for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "admins read all hydration" on public.hydration_logs;
create policy "admins read all hydration"
  on public.hydration_logs for select
  using (public.is_admin());


-- ===========================================================================
-- migrations/0006_library_uniqueness.sql
-- ===========================================================================

-- Mandigo 0006: the shared libraries need real uniqueness.
--
-- Without these, "on conflict do nothing" has no constraint to infer and quietly
-- inserts duplicates, so re-seeding or an admin re-adding an entry silently
-- forks the library. Partial + lower() so uniqueness applies to the global
-- library only; members stay free to name their own copies whatever they like.

create unique index if not exists exercises_global_name_key
  on public.exercises (lower(name)) where is_global;

create unique index if not exists workouts_template_name_key
  on public.workouts (lower(name)) where is_template;

create unique index if not exists meals_template_name_key
  on public.meals (lower(name)) where is_template;

-- An exercise should also appear at most once in a given workout.
create unique index if not exists workout_exercises_unique_per_workout
  on public.workout_exercises (workout_id, exercise_id);


-- ===========================================================================
-- migrations/0007_diet_plans.sql
-- ===========================================================================

-- Mandigo 0007: diet plans. A coach writes a nutrition programme as a document
-- and assigns it to one member.
--
-- Deliberately separate from meals/meal_logs: those model a reusable recipe and
-- one member eating it on one day. A diet plan is the coach's written
-- prescription -- prose, not rows -- and needs to survive unchanged even if the
-- recipe library is edited later.
--
-- Written to be re-runnable: these files get pasted into the Supabase SQL
-- editor by hand, often twice, and a failure halfway through leaves the schema
-- in a state nobody can reason about.

create table if not exists public.diet_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  -- The programme itself, as the coach typed it.
  body text not null default '',
  -- Optional macro targets shown alongside the text.
  calories integer check (calories is null or calories >= 0),
  protein_g numeric check (protein_g is null or protein_g >= 0),
  carbs_g numeric check (carbs_g is null or carbs_g >= 0),
  fats_g numeric check (fats_g is null or fats_g >= 0),
  starts_on date,
  ends_on date,
  -- Only one plan is the member's current one; older plans stay as history.
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint diet_plans_date_order check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create index if not exists diet_plans_user_idx
  on public.diet_plans (user_id, is_active, created_at desc);

drop trigger if exists diet_plans_touch_updated_at on public.diet_plans;
create trigger diet_plans_touch_updated_at
  before update on public.diet_plans
  for each row execute function public.touch_updated_at();

-- Activating a plan retires the member's previous one. Done in the database so
-- it holds no matter which client writes the row.
create or replace function public.deactivate_other_diet_plans()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_active then
    update public.diet_plans
      set is_active = false
      where user_id = new.user_id and id <> new.id and is_active;
  end if;
  return new;
end;
$$;

drop trigger if exists diet_plans_single_active on public.diet_plans;
create trigger diet_plans_single_active
  after insert or update of is_active on public.diet_plans
  for each row execute function public.deactivate_other_diet_plans();

alter table public.diet_plans enable row level security;

drop policy if exists "members read own diet plans" on public.diet_plans;
create policy "members read own diet plans"
  on public.diet_plans for select
  using (user_id = auth.uid());

drop policy if exists "admins manage all diet plans" on public.diet_plans;
create policy "admins manage all diet plans"
  on public.diet_plans for all
  using (public.is_admin())
  with check (public.is_admin());


-- ===========================================================================
-- migrations/0008_repeatable_exercises.sql
-- ===========================================================================

-- Mandigo 0008: an exercise may appear more than once in a programme.
--
-- 0006 added workout_exercises_unique_per_workout back when rows were only ever
-- written by the idempotent seed, where it stood in for a re-run guard. The
-- coach-facing programme builder changed that: it sends a complete ordered list,
-- and prescribing the same movement twice in one session is normal programming
-- -- heavy squats first, a light burnout set at the end. The constraint turned
-- that into a raw unique-violation error at save time.
--
-- Ordering now comes from workout_exercises.position, and the seed still guards
-- itself with an explicit `not exists` rather than relying on this index, so
-- dropping it does not make re-seeding unsafe. The "seeded Push Day has its 4
-- exercises exactly once" test in supabase/tests/rls.test.mjs is what actually
-- proves that.

drop index if exists public.workout_exercises_unique_per_workout;


-- ===========================================================================
-- migrations/0009_weekly_schedule.sql
-- ===========================================================================

-- Mandigo 0009: a weekly split, and templates stop leaking to members.
--
-- Two changes, both driven by how coaching actually works.
--
-- 1. A programme belongs to a day. Coaches program a week -- Monday push,
--    Tuesday pull, Wednesday rest -- so the member can open the app and see
--    what today is. ISO numbering (1 = Monday ... 7 = Sunday) so it lines up
--    with extract(isodow) without an off-by-one.
--
-- 2. Members no longer see the template library. 0004 let them read any
--    workout with user_id null and is_template true, which was fine when
--    templates were demo content. Now they are the coach's working drafts, and
--    a member browsing them sees exercises nobody prescribed for them.
--    Admins keep full access through the separate "admins manage all workouts"
--    policy, so the coach panel is unaffected.

alter table public.workouts
  add column if not exists day_of_week smallint;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'workouts_day_of_week_check'
  ) then
    alter table public.workouts
      add constraint workouts_day_of_week_check
        check (day_of_week is null or day_of_week between 1 and 7);
  end if;
end $$;

comment on column public.workouts.day_of_week is
  'ISO day this programme is trained on: 1 = Monday, 7 = Sunday. Null = unscheduled.';

create index if not exists workouts_user_day_idx on public.workouts (user_id, day_of_week);

drop policy if exists "read own or template workouts" on public.workouts;
drop policy if exists "members read only their own workouts" on public.workouts;
create policy "members read only their own workouts"
  on public.workouts for select
  using (user_id = auth.uid());

drop policy if exists "read exercises of visible workouts" on public.workout_exercises;
drop policy if exists "read exercises of own workouts" on public.workout_exercises;
create policy "read exercises of own workouts"
  on public.workout_exercises for select
  using (exists (
    select 1 from public.workouts w
    where w.id = workout_id and w.user_id = auth.uid()
  ));


-- ===========================================================================
-- migrations/0010_scheduled_dates.sql
-- ===========================================================================

-- Mandigo 0010: a programme can be pinned to a real calendar date.
--
-- 0009 gave programmes a weekday, which covers the common case: a split that
-- repeats every week. It cannot express "deload on the 14th" or "extra session
-- this Saturday only", and a coach picking from a year calendar expects a date,
-- not a weekday.
--
-- Both columns stay, and they mean different things:
--
--   scheduled_date  this exact day, once
--   day_of_week     every week on that weekday, indefinitely
--
-- A programme sets one or the other, never both -- otherwise "Monday" and
-- "14 November" would disagree the moment the 14th is a Tuesday, and neither
-- the coach nor the member could tell which one the app believed.

alter table public.workouts
  add column if not exists scheduled_date date;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'workouts_one_schedule_kind'
  ) then
    alter table public.workouts
      add constraint workouts_one_schedule_kind
        check (scheduled_date is null or day_of_week is null);
  end if;
end $$;

comment on column public.workouts.scheduled_date is
  'A single calendar day this programme is trained on. Mutually exclusive with day_of_week.';

create index if not exists workouts_user_date_idx on public.workouts (user_id, scheduled_date);


-- ===========================================================================
-- migrations/0011_session_progress.sql
-- ===========================================================================

-- Mandigo 0011: recording what the member actually trained.
--
-- 0004 modelled sessions and sets but nothing ever wrote them, so two gaps never
-- bit. Both do now that the app records progress.
--
-- 1. Uniqueness. Without it, tapping an exercise twice, or opening a workout on
--    two devices, silently creates a second session -- and the coach sees one
--    workout half-finished twice instead of finished once. With it, both writes
--    become upserts against a stable key.
--
-- 2. Session status. It is derived from the sets, so it is computed here rather
--    than by the app. A client that writes the sets and then dies before
--    updating the row would otherwise leave a finished workout showing as still
--    in progress on the coach's screen, with no way to notice.

create unique index if not exists workout_sessions_user_workout_day_idx
  on public.workout_sessions (user_id, workout_id, scheduled_for);

create unique index if not exists workout_session_sets_unique_idx
  on public.workout_session_sets (session_id, workout_exercise_id, set_number);

/* Recomputes one session's status from its completed sets.
 *
 * SECURITY DEFINER so the trigger can read workout_exercises for the
 * prescription total: row level security hides another member's workouts, and
 * the session owner is allowed to know how much of their own programme is left.
 * search_path is pinned so the function cannot be redirected by a caller's
 * settings. */
create or replace function public.sync_workout_session_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_session uuid := coalesce(new.session_id, old.session_id);
  prescribed integer;
  finished integer;
begin
  select coalesce(sum(we.sets), 0) into prescribed
  from public.workout_sessions s
  join public.workout_exercises we on we.workout_id = s.workout_id
  where s.id = target_session;

  select count(*) into finished
  from public.workout_session_sets
  where session_id = target_session and is_completed;

  update public.workout_sessions
    set status = case
          when finished = 0 then 'not_started'::public.session_status
          when prescribed > 0 and finished >= prescribed then 'completed'::public.session_status
          else 'in_progress'::public.session_status
        end,
        -- Stamped on the way in, cleared if the member unticks something. A
        -- completed_at left behind on a reopened session would read as a
        -- finished workout in every report that filters on it.
        completed_at = case
          when prescribed > 0 and finished >= prescribed then coalesce(completed_at, now())
          else null
        end,
        started_at = case when finished > 0 then coalesce(started_at, now()) else started_at end,
        updated_at = now()
  where id = target_session;

  return null;
end;
$$;

drop trigger if exists workout_session_sets_sync_status on public.workout_session_sets;
create trigger workout_session_sets_sync_status
  after insert or update or delete on public.workout_session_sets
  for each row execute function public.sync_workout_session_status();


-- ===========================================================================
-- seed/01_exercises.sql
-- ===========================================================================

-- Mandigo seed: the global exercise library.
--
-- This is what a coach picks from when building a programme, so it aims for
-- gym-floor coverage rather than a curated shortlist. Coaches add their own on
-- top through the backoffice (is_global = false, owned by them).
--
-- Safe to re-run: the unique index on lower(name) where is_global absorbs
-- repeats, so new blocks can be appended and the whole file replayed.

insert into public.exercises (name, muscle_group, equipment, difficulty, coaching_cues, is_global)
values
  -- Chest
  ('Bench Press', 'Chest', 'Barbell', 'intermediate', 'Bend the bar. Drive your feet into the floor. Touch the same spot every rep.', true),
  ('Incline Barbell Press', 'Upper chest', 'Barbell', 'intermediate', 'Set the bench near 30 degrees. Keep the elbows under the bar.', true),
  ('Decline Barbell Press', 'Lower chest', 'Barbell', 'intermediate', 'Lock the legs in first. Touch low on the chest.', true),
  ('Dumbbell Bench Press', 'Chest', 'Dumbbells', 'beginner', 'Stretch at the bottom, meet the bells over the sternum.', true),
  ('Incline Dumbbell Press', 'Upper chest', 'Dumbbells', 'intermediate', 'Set the bench near 30 degrees. Stretch at the bottom.', true),
  ('Decline Dumbbell Press', 'Lower chest', 'Dumbbells', 'intermediate', 'Keep the elbows tucked, press in a slight arc.', true),
  ('Dumbbell Fly', 'Chest', 'Dumbbells', 'beginner', 'Soft elbows, hug a barrel. Stop at the stretch, not at the shoulder.', true),
  ('Incline Dumbbell Fly', 'Upper chest', 'Dumbbells', 'intermediate', 'Lead with the pinkies. Keep tension at the top.', true),
  ('Cable Crossover', 'Chest', 'Cable', 'beginner', 'Step into a stagger stance. Cross slightly past the midline.', true),
  ('Low Cable Fly', 'Upper chest', 'Cable', 'beginner', 'Drive up and in, finish at collarbone height.', true),
  ('High Cable Fly', 'Lower chest', 'Cable', 'beginner', 'Drive down and in, squeeze at the belt line.', true),
  ('Pec Deck', 'Chest', 'Machine', 'beginner', 'Set the seat so the handles sit at chest height. Squeeze for a beat.', true),
  ('Machine Chest Press', 'Chest', 'Machine', 'beginner', 'Shoulder blades back and down against the pad the whole set.', true),
  ('Push-Up', 'Chest', 'Bodyweight', 'beginner', 'Body in one line. Push the floor away, do not sag at the hips.', true),
  ('Incline Push-Up', 'Chest', 'Bodyweight', 'beginner', 'Hands on a bench. Same straight line, easier angle.', true),
  ('Decline Push-Up', 'Upper chest', 'Bodyweight', 'intermediate', 'Feet elevated. Keep the ribs down so the lower back stays neutral.', true),
  ('Diamond Push-Up', 'Triceps', 'Bodyweight', 'intermediate', 'Hands under the sternum, elbows brush the ribs.', true),
  ('Chest Dip', 'Lower chest', 'Bodyweight', 'intermediate', 'Lean the torso forward 30 degrees to bias the chest over the triceps.', true),
  ('Smith Machine Bench Press', 'Chest', 'Smith machine', 'beginner', 'Set the bench so the bar path lands on the mid chest.', true),
  ('Plate Squeeze Press', 'Chest', 'Plate', 'beginner', 'Crush the plates together the entire time, then press straight out.', true),

  -- Back
  ('Deadlift', 'Back', 'Barbell', 'advanced', 'Bar over midfoot. Take the slack out, then push the floor away.', true),
  ('Barbell Row', 'Back', 'Barbell', 'intermediate', 'Hinge to about 45 degrees. Row to the belly button, not the chest.', true),
  ('Pendlay Row', 'Back', 'Barbell', 'advanced', 'Dead stop every rep. Flat back, explosive pull.', true),
  ('T-Bar Row', 'Back', 'Barbell', 'intermediate', 'Chest tall, drive the elbows back past the ribs.', true),
  ('Dumbbell Row', 'Back', 'Dumbbells', 'beginner', 'Do not rotate the torso. Pull the elbow to the hip.', true),
  ('Chest-Supported Row', 'Back', 'Dumbbells', 'beginner', 'The pad takes the momentum out. Pure back work.', true),
  ('Seated Cable Row', 'Back', 'Cable', 'beginner', 'Stay upright. Let the shoulder blades travel, then squeeze.', true),
  ('Lat Pulldown', 'Lats', 'Cable', 'beginner', 'Lead with the elbows. Shoulder blades into your back pockets.', true),
  ('Wide-Grip Lat Pulldown', 'Lats', 'Cable', 'beginner', 'Grip just outside the shoulders. Pull to the collarbone.', true),
  ('Close-Grip Lat Pulldown', 'Lats', 'Cable', 'beginner', 'Neutral handle, drive the elbows straight down.', true),
  ('Straight-Arm Pulldown', 'Lats', 'Cable', 'beginner', 'Arms stay locked. Move only at the shoulder.', true),
  ('Pull-Up', 'Lats', 'Bodyweight', 'advanced', 'Start from a dead hang. Chest to the bar, no kipping.', true),
  ('Chin-Up', 'Lats', 'Bodyweight', 'intermediate', 'Supinated grip. Pull the elbows into the ribs.', true),
  ('Neutral-Grip Pull-Up', 'Lats', 'Bodyweight', 'intermediate', 'Easiest on the shoulders of the three grips.', true),
  ('Assisted Pull-Up', 'Lats', 'Machine', 'beginner', 'Use the least assistance you can control for full range.', true),
  ('Inverted Row', 'Back', 'Bodyweight', 'beginner', 'Straight line heels to head. Touch the chest to the bar.', true),
  ('Machine Row', 'Back', 'Machine', 'beginner', 'Chest on the pad, drive the elbows back and hold.', true),
  ('Meadows Row', 'Back', 'Barbell', 'advanced', 'Landmine setup, staggered stance, pull in an arc.', true),
  ('Rack Pull', 'Back', 'Barbell', 'intermediate', 'Set the pins just below the knee. Heavy top-end work.', true),
  ('Good Morning', 'Lower back', 'Barbell', 'advanced', 'Light weight. Hinge back, keep the spine rigid.', true),
  ('Back Extension', 'Lower back', 'Bodyweight', 'beginner', 'Round up one vertebra at a time, do not hyperextend.', true),
  ('Reverse Hyperextension', 'Lower back', 'Machine', 'intermediate', 'Control the swing. Squeeze the glutes at the top.', true),

  -- Traps and carries
  ('Barbell Shrug', 'Traps', 'Barbell', 'beginner', 'Straight up, not in circles. Pause at the top.', true),
  ('Dumbbell Shrug', 'Traps', 'Dumbbells', 'beginner', 'Let the shoulders drop fully between reps.', true),
  ('Face Pull', 'Rear delts', 'Cable', 'beginner', 'Pull to the forehead, thumbs back, elbows high.', true),
  ('Cable Shrug', 'Traps', 'Cable', 'beginner', 'Constant tension top to bottom.', true),
  ('Farmer Walk', 'Traps', 'Dumbbells', 'intermediate', 'Tall chest, ribs down, small quick steps.', true),

  -- Shoulders
  ('Overhead Press', 'Shoulders', 'Barbell', 'intermediate', 'Squeeze your glutes. Move your head through at the top.', true),
  ('Push Press', 'Shoulders', 'Barbell', 'advanced', 'Short dip, hard drive. The legs start it, the arms finish it.', true),
  ('Seated Dumbbell Press', 'Shoulders', 'Dumbbells', 'beginner', 'Back flat on the pad. Press in a slight arc.', true),
  ('Arnold Press', 'Shoulders', 'Dumbbells', 'intermediate', 'Rotate as you press, palms end facing forward.', true),
  ('Lateral Raise', 'Side delts', 'Dumbbells', 'beginner', 'Lead with the elbow. Stop at shoulder height.', true),
  ('Cable Lateral Raise', 'Side delts', 'Cable', 'beginner', 'Cable behind the body keeps tension at the bottom.', true),
  ('Front Raise', 'Front delts', 'Dumbbells', 'beginner', 'No swinging. Raise to eye level and control it down.', true),
  ('Rear Delt Fly', 'Rear delts', 'Dumbbells', 'beginner', 'Hinge over, thumbs down, sweep wide.', true),
  ('Reverse Pec Deck', 'Rear delts', 'Machine', 'beginner', 'Chest on the pad, sweep back with straight arms.', true),
  ('Machine Shoulder Press', 'Shoulders', 'Machine', 'beginner', 'Set the seat so the handles start at ear height.', true),
  ('Upright Row', 'Shoulders', 'Barbell', 'intermediate', 'Wider grip, stop at chest height to spare the shoulder.', true),
  ('Landmine Press', 'Shoulders', 'Barbell', 'intermediate', 'Shoulder-friendly arc. Press up and slightly across.', true),
  ('Handstand Push-Up', 'Shoulders', 'Bodyweight', 'advanced', 'Hollow body against the wall. Head to the floor under control.', true),
  ('Pike Push-Up', 'Shoulders', 'Bodyweight', 'intermediate', 'Hips high, crown of the head to the floor.', true),

  -- Biceps
  ('Barbell Curl', 'Biceps', 'Barbell', 'beginner', 'Elbows pinned to the ribs. No hip swing.', true),
  ('EZ Bar Curl', 'Biceps', 'EZ bar', 'beginner', 'The angled grip is kinder to the wrists.', true),
  ('Dumbbell Curl', 'Biceps', 'Dumbbells', 'beginner', 'Supinate hard at the top, squeeze for a beat.', true),
  ('Hammer Curl', 'Biceps', 'Dumbbells', 'beginner', 'Neutral grip the whole way. Hits the brachialis.', true),
  ('Incline Dumbbell Curl', 'Biceps', 'Dumbbells', 'intermediate', 'Let the arms hang behind the torso for a deep stretch.', true),
  ('Concentration Curl', 'Biceps', 'Dumbbells', 'beginner', 'Elbow braced on the thigh. Slow negative.', true),
  ('Preacher Curl', 'Biceps', 'EZ bar', 'intermediate', 'Armpits into the pad. Do not fully lock out at the bottom.', true),
  ('Cable Curl', 'Biceps', 'Cable', 'beginner', 'Constant tension, no rest at the top.', true),
  ('Spider Curl', 'Biceps', 'Dumbbells', 'intermediate', 'Chest on an incline bench, arms straight down.', true),
  ('Zottman Curl', 'Forearms', 'Dumbbells', 'intermediate', 'Curl up supinated, rotate, lower pronated.', true),
  ('Machine Curl', 'Biceps', 'Machine', 'beginner', 'Fixed path. Good for burnout sets to failure.', true),

  -- Triceps
  ('Close-Grip Bench Press', 'Triceps', 'Barbell', 'intermediate', 'Shoulder-width grip. Elbows tucked at 45 degrees.', true),
  ('Triceps Pushdown', 'Triceps', 'Cable', 'beginner', 'Pin your elbows to your ribs. Pause at full extension.', true),
  ('Rope Pushdown', 'Triceps', 'Cable', 'beginner', 'Split the rope apart at the bottom.', true),
  ('Overhead Cable Extension', 'Triceps', 'Cable', 'beginner', 'The deep stretch overhead is the point. Keep the elbows narrow.', true),
  ('Skull Crusher', 'Triceps', 'EZ bar', 'intermediate', 'Lower to the forehead or just behind it. Elbows stay put.', true),
  ('Dumbbell Overhead Extension', 'Triceps', 'Dumbbells', 'beginner', 'Elbows point forward, not out.', true),
  ('Triceps Kickback', 'Triceps', 'Dumbbells', 'beginner', 'Upper arm parallel to the floor and frozen there.', true),
  ('Triceps Dip', 'Triceps', 'Bodyweight', 'intermediate', 'Stay upright to keep the load on the triceps.', true),
  ('Bench Dip', 'Triceps', 'Bodyweight', 'beginner', 'Hips close to the bench. Stop if the shoulders pinch.', true),
  ('JM Press', 'Triceps', 'Barbell', 'advanced', 'Half skull crusher, half close-grip press.', true),

  -- Forearms and grip
  ('Wrist Curl', 'Forearms', 'Barbell', 'beginner', 'Let the bar roll to the fingertips, then curl it back.', true),
  ('Reverse Wrist Curl', 'Forearms', 'Barbell', 'beginner', 'Light weight, full range, slow.', true),
  ('Reverse Curl', 'Forearms', 'EZ bar', 'beginner', 'Pronated grip. Builds the brachioradialis.', true),
  ('Plate Pinch Hold', 'Forearms', 'Plate', 'beginner', 'Pinch two smooth plates together and hold for time.', true),
  ('Dead Hang', 'Forearms', 'Bodyweight', 'beginner', 'Relax the shoulders, breathe, hold for time.', true),

  -- Quads
  ('Squat', 'Quads', 'Barbell', 'advanced', 'Big air, tight brace. Spread the floor. Drive your back into the bar.', true),
  ('Front Squat', 'Quads', 'Barbell', 'advanced', 'Elbows high the whole rep. Stay upright.', true),
  ('Box Squat', 'Quads', 'Barbell', 'intermediate', 'Sit back to the box, pause, then explode up.', true),
  ('Pause Squat', 'Quads', 'Barbell', 'advanced', 'Three seconds in the hole without losing the brace.', true),
  ('Hack Squat', 'Quads', 'Machine', 'intermediate', 'Feet low on the platform to bias the quads.', true),
  ('Leg Press', 'Quads', 'Machine', 'beginner', 'Do not let the lower back round off the pad at the bottom.', true),
  ('Leg Extension', 'Quads', 'Machine', 'beginner', 'Pause and squeeze at lockout.', true),
  ('Goblet Squat', 'Quads', 'Kettlebell', 'beginner', 'Elbows inside the knees. Great for learning depth.', true),
  ('Bulgarian Split Squat', 'Quads', 'Dumbbells', 'intermediate', 'Front shin vertical. Most of the weight through the front heel.', true),
  ('Walking Lunge', 'Quads', 'Dumbbells', 'intermediate', 'Long step, tall torso, knee kisses the floor.', true),
  ('Reverse Lunge', 'Quads', 'Dumbbells', 'beginner', 'Easier on the knees than a forward lunge.', true),
  ('Step-Up', 'Quads', 'Dumbbells', 'beginner', 'Do not push off the trailing leg. Drive through the top foot.', true),
  ('Sissy Squat', 'Quads', 'Bodyweight', 'advanced', 'Knees travel forward, hips stay extended.', true),
  ('Wall Sit', 'Quads', 'Bodyweight', 'beginner', 'Thighs parallel, hold for time.', true),
  ('Smith Machine Squat', 'Quads', 'Smith machine', 'beginner', 'Feet slightly forward. Fixed path, easier to learn.', true),
  ('Zercher Squat', 'Quads', 'Barbell', 'advanced', 'Bar in the crooks of the elbows. Brutal on the core.', true),
  ('Belt Squat', 'Quads', 'Machine', 'intermediate', 'Loads the legs with no spinal compression.', true),

  -- Hamstrings and glutes
  ('Romanian Deadlift', 'Hamstrings', 'Barbell', 'intermediate', 'Push your hips back. Keep the bar shaving your legs.', true),
  ('Stiff-Leg Deadlift', 'Hamstrings', 'Barbell', 'intermediate', 'Minimal knee bend, deep stretch, flat back.', true),
  ('Sumo Deadlift', 'Glutes', 'Barbell', 'advanced', 'Wide stance, toes out, open the hips as you pull.', true),
  ('Lying Leg Curl', 'Hamstrings', 'Machine', 'beginner', 'Hips stay down on the pad. Slow negative.', true),
  ('Seated Leg Curl', 'Hamstrings', 'Machine', 'beginner', 'Stretched position, great for hamstring growth.', true),
  ('Nordic Curl', 'Hamstrings', 'Bodyweight', 'advanced', 'Lower as slowly as you can. Hips stay extended.', true),
  ('Glute Ham Raise', 'Hamstrings', 'Machine', 'advanced', 'Straight line knees to shoulders throughout.', true),
  ('Hip Thrust', 'Glutes', 'Barbell', 'intermediate', 'Chin tucked, ribs down, squeeze hard at lockout.', true),
  ('Glute Bridge', 'Glutes', 'Bodyweight', 'beginner', 'Push through the heels. Pause two seconds at the top.', true),
  ('Single-Leg Hip Thrust', 'Glutes', 'Bodyweight', 'intermediate', 'Keep the hips level, do not let one side drop.', true),
  ('Cable Kickback', 'Glutes', 'Cable', 'beginner', 'Small range, hard squeeze. Do not arch the lower back.', true),
  ('Hip Abduction Machine', 'Glutes', 'Machine', 'beginner', 'Lean forward slightly to bias the upper glute.', true),
  ('Lateral Band Walk', 'Glutes', 'Bands', 'beginner', 'Stay low, keep tension, do not let the knees cave.', true),
  ('Kettlebell Swing', 'Glutes', 'Kettlebell', 'intermediate', 'It is a hinge, not a squat. Snap the hips.', true),
  ('Single-Leg Romanian Deadlift', 'Hamstrings', 'Dumbbells', 'intermediate', 'Hips square. Free leg extends behind as a counterweight.', true),
  ('Frog Pump', 'Glutes', 'Bodyweight', 'beginner', 'Soles together, knees out, pulse from the glutes.', true),

  -- Calves
  ('Standing Calf Raise', 'Calves', 'Machine', 'beginner', 'Full stretch at the bottom, full contraction at the top.', true),
  ('Seated Calf Raise', 'Calves', 'Machine', 'beginner', 'Bent knee biases the soleus. Go slow.', true),
  ('Donkey Calf Raise', 'Calves', 'Machine', 'intermediate', 'Hinged position gives the deepest stretch.', true),
  ('Single-Leg Calf Raise', 'Calves', 'Bodyweight', 'beginner', 'Off a step for extra range. Pause at the bottom.', true),
  ('Leg Press Calf Raise', 'Calves', 'Machine', 'beginner', 'Toes on the edge of the platform, knees soft.', true),

  -- Core
  ('Plank', 'Core', 'Bodyweight', 'beginner', 'Tuck your ribs down. Squeeze your glutes. Breathe normally.', true),
  ('Side Plank', 'Obliques', 'Bodyweight', 'beginner', 'Stack the hips, push the floor away, do not sag.', true),
  ('Hanging Leg Raise', 'Core', 'Bodyweight', 'advanced', 'No swing. Curl the pelvis up, do not just lift the legs.', true),
  ('Hanging Knee Raise', 'Core', 'Bodyweight', 'intermediate', 'Knees to chest, control the way down.', true),
  ('Cable Crunch', 'Core', 'Cable', 'beginner', 'Crunch the ribs to the pelvis. Hips stay still.', true),
  ('Crunch', 'Core', 'Bodyweight', 'beginner', 'Short range. Lift the shoulder blades, not the whole back.', true),
  ('Bicycle Crunch', 'Obliques', 'Bodyweight', 'beginner', 'Slow and deliberate. Opposite elbow to opposite knee.', true),
  ('Russian Twist', 'Obliques', 'Medicine ball', 'beginner', 'Rotate from the ribs, not the arms.', true),
  ('Ab Wheel Rollout', 'Core', 'Ab wheel', 'advanced', 'Ribs down, no lower back arch. Go only as far as you can hold.', true),
  ('Dead Bug', 'Core', 'Bodyweight', 'beginner', 'Lower back stays glued to the floor the whole time.', true),
  ('Bird Dog', 'Core', 'Bodyweight', 'beginner', 'Opposite arm and leg. Do not let the hips rotate.', true),
  ('Pallof Press', 'Obliques', 'Cable', 'intermediate', 'Resist the rotation. That is the whole exercise.', true),
  ('Hollow Body Hold', 'Core', 'Bodyweight', 'intermediate', 'Lower back pressed flat. Lower the limbs to make it harder.', true),
  ('V-Up', 'Core', 'Bodyweight', 'intermediate', 'Reach for the toes, meet in the middle.', true),
  ('Mountain Climber', 'Core', 'Bodyweight', 'beginner', 'Hips stay low. Drive the knees, do not bounce.', true),
  ('Toes to Bar', 'Core', 'Bodyweight', 'advanced', 'Control the backswing to stay tight.', true),
  ('Cable Woodchopper', 'Obliques', 'Cable', 'intermediate', 'Pivot the back foot. Rotate through the trunk.', true),
  ('Decline Sit-Up', 'Core', 'Bodyweight', 'intermediate', 'Roll up one segment at a time.', true),
  ('Suitcase Carry', 'Obliques', 'Dumbbells', 'intermediate', 'Weight on one side only. Do not lean.', true),

  -- Full body and power
  ('Clean and Jerk', 'Full body', 'Barbell', 'advanced', 'Coach-led lift. Patience off the floor, fast under the bar.', true),
  ('Power Clean', 'Full body', 'Barbell', 'advanced', 'Jump, shrug, catch. Elbows whip through fast.', true),
  ('Hang Clean', 'Full body', 'Barbell', 'advanced', 'Start above the knee. Explosive hip extension.', true),
  ('Snatch', 'Full body', 'Barbell', 'advanced', 'Coach-led lift. Wide grip, one continuous movement overhead.', true),
  ('Thruster', 'Full body', 'Barbell', 'advanced', 'Front squat straight into an overhead press, one motion.', true),
  ('Burpee', 'Full body', 'Bodyweight', 'intermediate', 'Chest to floor, full hip extension at the top.', true),
  ('Box Jump', 'Quads', 'Box', 'intermediate', 'Land soft and quiet. Step down, do not rebound.', true),
  ('Jump Squat', 'Quads', 'Bodyweight', 'intermediate', 'Land in the same position you took off from.', true),
  ('Broad Jump', 'Full body', 'Bodyweight', 'intermediate', 'Swing the arms, jump for distance, stick the landing.', true),
  ('Battle Ropes', 'Full body', 'Ropes', 'intermediate', 'Stay athletic. Power comes from the hips.', true),
  ('Sled Push', 'Full body', 'Sled', 'intermediate', 'Low body angle, short choppy steps.', true),
  ('Sled Drag', 'Full body', 'Sled', 'intermediate', 'Lean back into the harness, walk it out.', true),
  ('Turkish Get-Up', 'Full body', 'Kettlebell', 'advanced', 'Eyes on the bell the whole way up and down.', true),
  ('Medicine Ball Slam', 'Full body', 'Medicine ball', 'beginner', 'Full overhead reach, slam with intent.', true),
  ('Wall Ball', 'Full body', 'Medicine ball', 'intermediate', 'Squat to depth, throw from the hips.', true),
  ('Bear Crawl', 'Full body', 'Bodyweight', 'beginner', 'Knees an inch off the floor. Hips stay low and level.', true),
  ('Devil Press', 'Full body', 'Dumbbells', 'advanced', 'Burpee into a double dumbbell snatch.', true),

  -- Cardio
  ('Treadmill Run', 'Cardio', 'Treadmill', 'beginner', 'Relaxed shoulders, quick light steps.', true),
  ('Incline Treadmill Walk', 'Cardio', 'Treadmill', 'beginner', 'No holding the rails. That is the whole point.', true),
  ('Stationary Bike', 'Cardio', 'Bike', 'beginner', 'Set the saddle so the knee is slightly bent at the bottom.', true),
  ('Assault Bike', 'Cardio', 'Bike', 'intermediate', 'Push and pull with the arms. Brutal conditioning.', true),
  ('Rowing Machine', 'Cardio', 'Rower', 'beginner', 'Legs, then back, then arms. Reverse it on the way in.', true),
  ('Stair Climber', 'Cardio', 'Machine', 'beginner', 'Stand tall, do not lean on the handles.', true),
  ('Elliptical', 'Cardio', 'Machine', 'beginner', 'Low impact steady state option.', true),
  ('Jump Rope', 'Cardio', 'Jump rope', 'beginner', 'Small jumps, turn the rope from the wrists.', true),
  ('Sprint Intervals', 'Cardio', 'Bodyweight', 'advanced', 'Full effort, full recovery. Quality over quantity.', true),
  ('Ski Erg', 'Cardio', 'Machine', 'intermediate', 'Hinge at the hips and drive down through the core.', true),
  ('Shadow Boxing', 'Cardio', 'Bodyweight', 'beginner', 'Stay on the balls of the feet, hands up.', true),

  -- Mobility and recovery
  ('Cat-Cow', 'Mobility', 'Bodyweight', 'beginner', 'Move slowly with the breath, segment by segment.', true),
  ('Deep Lunge Stretch', 'Mobility', 'Bodyweight', 'beginner', 'Lunge, drop the elbow inside the foot, then rotate open.', true),
  ('Hip Flexor Stretch', 'Mobility', 'Bodyweight', 'beginner', 'Tuck the pelvis first, then lean. That is where the stretch is.', true),
  ('Pigeon Pose', 'Mobility', 'Bodyweight', 'beginner', 'Square the hips. Breathe into the glute.', true),
  ('Thoracic Rotation', 'Mobility', 'Bodyweight', 'beginner', 'Rotate from the upper back, keep the hips still.', true),
  ('Band Shoulder Dislocate', 'Mobility', 'Bands', 'beginner', 'Wide grip, straight arms, slow over and back.', true),
  ('Foam Roll Quads', 'Mobility', 'Foam roller', 'beginner', 'Slow passes. Pause on the tender spots and breathe.', true),
  ('Foam Roll Upper Back', 'Mobility', 'Foam roller', 'beginner', 'Support the head. Do not roll the lower back.', true),
  ('Hamstring Stretch', 'Mobility', 'Bodyweight', 'beginner', 'Hinge from the hip with a flat back.', true),
  ('Couch Stretch', 'Mobility', 'Bodyweight', 'intermediate', 'Rear foot up the wall, pelvis tucked. Intense but effective.', true),
  ('Ankle Mobilization', 'Mobility', 'Bodyweight', 'beginner', 'Knee travels over the toe, heel stays planted.', true),
  ('90/90 Hip Switch', 'Mobility', 'Bodyweight', 'beginner', 'Switch sides without using the hands.', true),
  ('Downward Dog', 'Mobility', 'Bodyweight', 'beginner', 'Hips high, pedal the heels to the floor.', true),
  ('Child Pose', 'Mobility', 'Bodyweight', 'beginner', 'Knees wide, reach long, let the ribs drop.', true),
  ('Band Pull-Apart', 'Rear delts', 'Bands', 'beginner', 'Straight arms, pull to the chest, squeeze the blades.', true),
  ('Scapular Pull-Up', 'Lats', 'Bodyweight', 'intermediate', 'Arms stay straight. Move only the shoulder blades.', true)
on conflict (lower(name)) where is_global do nothing;


-- ===========================================================================
-- seed/02_templates.sql
-- ===========================================================================

-- Mandigo seed: the global exercise library and workout templates from
-- prompts/fitness-module-v0.1. Safe to re-run.

insert into public.exercises (name, muscle_group, equipment, difficulty, instructions, common_mistakes, coaching_cues, is_global)
values
  ('Bench Press', 'Chest', 'Barbell', 'intermediate',
   'Keep your shoulder blades retracted, control the eccentric phase, and press explosively without losing tension.',
   'Flaring the elbows to 90 degrees; bouncing the bar off the chest; lifting the hips off the bench.',
   'Bend the bar. Drive your feet into the floor. Touch the same spot every rep.', true),
  ('Incline Dumbbell Press', 'Upper chest', 'Dumbbells', 'intermediate',
   'Keep elbows slightly tucked, lower the dumbbells under control, and press through the upper chest.',
   'Setting the bench too steep, which turns it into a shoulder press.',
   'Set the bench near 30 degrees. Stretch at the bottom.', true),
  ('Shoulder Press', 'Shoulders', 'Barbell', 'intermediate',
   'Brace your core, avoid excessive lower back arching, and press overhead with control.',
   'Overarching the lower back; stopping short of lockout.',
   'Squeeze your glutes. Move your head through at the top.', true),
  ('Triceps Pushdown', 'Triceps', 'Cable', 'beginner',
   'Keep elbows fixed at your sides and fully extend the arms while controlling the return.',
   'Letting the elbows drift forward; using torso momentum.',
   'Pin your elbows to your ribs. Pause at full extension.', true),
  ('Lat Pulldown', 'Back', 'Cable', 'beginner',
   'Pull the bar to your upper chest by driving the elbows down, then control the return.',
   'Leaning back excessively; pulling with the arms instead of the back.',
   'Lead with the elbows. Think about putting your shoulder blades in your back pockets.', true),
  ('Squat', 'Quads', 'Barbell', 'advanced',
   'Brace hard, sit between your hips, keep the bar over midfoot, and drive up through the whole foot.',
   'Knees caving in; heels rising; losing brace at the bottom.',
   'Big air, tight brace. Spread the floor. Drive your back into the bar.', true),
  ('Romanian Deadlift', 'Hamstrings', 'Barbell', 'intermediate',
   'Hinge at the hips with a soft knee bend, keep the bar close, and feel the hamstring stretch.',
   'Rounding the lower back; turning it into a squat.',
   'Push your hips back to the wall behind you. Keep the bar shaving your legs.', true),
  ('Plank', 'Core', 'Bodyweight', 'beginner',
   'Hold a straight line from head to heels with the core and glutes engaged.',
   'Letting the hips sag or pike up; holding the breath.',
   'Tuck your ribs down. Squeeze your glutes. Breathe normally.', true)
on conflict (lower(name)) where is_global do nothing;

-- Template workouts (user_id null = available to everyone as a library entry).
insert into public.workouts (name, type, difficulty, duration_minutes, target_muscles, goal, is_template, estimated_calories)
values
  ('Push Day Workout', 'hypertrophy', 'intermediate', 65, array['Chest','Shoulders','Triceps'], 'Build pressing volume', true, 480),
  ('Pull Day Workout', 'strength', 'intermediate', 70, array['Back','Biceps','Rear delts'], 'Build pulling strength', true, 500),
  ('Leg Day Workout', 'strength', 'advanced', 75, array['Quads','Hamstrings','Glutes','Calves'], 'Lower body strength', true, 620),
  ('Mobility Recovery', 'recovery', 'beginner', 25, array['Full body mobility'], 'Restore range of motion', true, 120)
on conflict (lower(name)) where is_template do nothing;

-- Program the Push Day template with its four exercises.
insert into public.workout_exercises (workout_id, exercise_id, position, sets, reps, rest_seconds)
select w.id, e.id, x.position, x.sets, x.reps, x.rest
from public.workouts w
join (values
  ('Bench Press', 1, 4, '8', 90),
  ('Incline Dumbbell Press', 2, 3, '10', 75),
  ('Shoulder Press', 3, 3, '10', 75),
  ('Triceps Pushdown', 4, 3, '12', 60)
) as x(exercise_name, position, sets, reps, rest) on true
join public.exercises e on e.name = x.exercise_name and e.is_global
where w.name = 'Push Day Workout' and w.is_template
  and not exists (
    select 1 from public.workout_exercises we where we.workout_id = w.id and we.exercise_id = e.id
  );

-- Template meals from prompts/nutrition-module-v0.1.
insert into public.meals (name, description, calories, protein_g, carbs_g, fats_g, is_template, prep_minutes, prep_steps)
values
  ('Chicken Rice Bowl', 'High protein staple built around lean chicken and jasmine rice.', 850, 55, 90, 22, true, 25,
   array['Season and sear the chicken breast.','Cook the rice.','Steam the vegetables.','Portion into containers.']),
  ('Greek Yogurt Protein Snack', 'Fast high-protein snack with berries and honey.', 420, 45, 35, 10, true, 5,
   array['Add yogurt to a bowl.','Top with berries and honey.','Add a scoop of protein if needed.']),
  ('Salmon and Sweet Potato', 'Omega-3 rich dinner with slow-digesting carbs.', 650, 35, 55, 30, true, 35,
   array['Roast the sweet potato.','Pan-sear the salmon skin-side down.','Steam greens.','Plate and season.'])
on conflict (lower(name)) where is_template do nothing;
