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
