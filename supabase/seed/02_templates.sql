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
