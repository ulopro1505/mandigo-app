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
