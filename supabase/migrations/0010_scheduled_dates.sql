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
