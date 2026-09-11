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
