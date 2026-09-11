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
