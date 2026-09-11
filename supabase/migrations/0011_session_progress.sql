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
