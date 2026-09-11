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
