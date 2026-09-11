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
