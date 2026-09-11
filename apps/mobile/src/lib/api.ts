import { supabase } from './supabase';
import type {
  CalendarEvent,
  Capture,
  DietPlan,
  Meal,
  MealLog,
  NutritionTarget,
  Task,
  TaskCategory,
  Workout,
  WorkoutExercise,
  WorkoutSession,
  WorkoutSessionSet,
} from './types';

/** Local calendar date as YYYY-MM-DD. Avoids toISOString(), which is UTC and
 *  silently shifts the day for anyone west of Greenwich in the evening. */
export function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return (data ?? []) as T;
}

export async function fetchTasks(opts: { date?: string } = {}) {
  let q = supabase.from('tasks').select('*').order('position').order('created_at');
  if (opts.date) q = q.eq('scheduled_for', opts.date);
  return unwrap<Task[]>(await q);
}

export async function fetchAllTasks() {
  return unwrap<Task[]>(await supabase.from('tasks').select('*').order('created_at', { ascending: false }));
}

export async function setTaskStatus(id: string, status: Task['status']) {
  const { error } = await supabase.from('tasks').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function createTask(input: {
  userId: string;
  title: string;
  category?: TaskCategory;
  description?: string;
  durationMinutes?: number;
  scheduledFor?: string | null;
  source?: Task['source'];
}) {
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      user_id: input.userId,
      title: input.title,
      category: input.category ?? 'general',
      description: input.description ?? null,
      duration_minutes: input.durationMinutes ?? null,
      scheduled_for: input.scheduledFor === undefined ? today() : input.scheduledFor,
      source: input.source ?? 'manual',
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Task;
}

export async function fetchCaptures() {
  return unwrap<Capture[]>(
    await supabase.from('captures').select('*').order('created_at', { ascending: false }).limit(20),
  );
}

export async function createCapture(userId: string, content: string, type: Capture['type'] = 'task') {
  const { data, error } = await supabase
    .from('captures')
    .insert({ user_id: userId, content, type })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Capture;
}

/** Quick Capture -> Task. Ideas and notes become General tasks too, matching the
 *  Sprint 4 spec. converted_task_id keeps a second tap from making a duplicate. */
export async function convertCaptureToTask(capture: Capture, userId: string) {
  if (capture.converted_task_id) return null;

  const task = await createTask({
    userId,
    title: capture.content,
    category: 'general',
    description: 'Created from Quick Capture',
    durationMinutes: 15,
    source: 'quick_capture',
  });

  const { error } = await supabase
    .from('captures')
    .update({ converted_task_id: task.id })
    .eq('id', capture.id);
  if (error) throw new Error(error.message);

  return task;
}

export async function fetchEvents(date: string) {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return unwrap<CalendarEvent[]>(
    await supabase
      .from('calendar_events')
      .select('*')
      .gte('starts_at', start.toISOString())
      .lt('starts_at', end.toISOString())
      .order('starts_at'),
  );
}

export async function fetchUpcomingEvents(limit = 25) {
  return unwrap<CalendarEvent[]>(
    await supabase
      .from('calendar_events')
      .select('*')
      .gte('starts_at', new Date().toISOString())
      .order('starts_at')
      .limit(limit),
  );
}

export async function fetchWorkoutExercises(workoutId: string) {
  return unwrap<WorkoutExercise[]>(
    await supabase
      .from('workout_exercises')
      .select('*, exercise:exercises(*)')
      .eq('workout_id', workoutId)
      .order('position'),
  );
}

export async function fetchMealLogs(date: string) {
  return unwrap<MealLog[]>(
    await supabase.from('meal_logs').select('*, meal:meals(*)').eq('logged_for', date).order('slot'),
  );
}

export async function fetchMealTemplates() {
  return unwrap<Meal[]>(await supabase.from('meals').select('*').eq('is_template', true).order('name'));
}

export async function setMealLogCompleted(id: string, isCompleted: boolean) {
  const { error } = await supabase
    .from('meal_logs')
    .update({ is_completed: isCompleted, completed_at: isCompleted ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function logMeal(userId: string, meal: Meal, slot: MealLog['slot'], date: string) {
  const { error } = await supabase.from('meal_logs').insert({
    user_id: userId,
    meal_id: meal.id,
    slot,
    logged_for: date,
    // Snapshot the macros so later recipe edits don't rewrite history.
    calories: meal.calories,
    protein_g: meal.protein_g,
    carbs_g: meal.carbs_g,
    fats_g: meal.fats_g,
  });
  if (error) throw new Error(error.message);
}

/** A date-specific target wins over the standing default (effective_date null). */
export async function fetchNutritionTarget(date: string) {
  const { data, error } = await supabase
    .from('nutrition_targets')
    .select('*')
    .or(`effective_date.eq.${date},effective_date.is.null`)
    .order('effective_date', { ascending: false, nullsFirst: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return (data?.[0] as NutritionTarget) ?? null;
}

export async function fetchHydration(date: string) {
  const { data, error } = await supabase
    .from('hydration_logs')
    .select('amount_ml')
    .eq('logged_for', date);
  if (error) throw new Error(error.message);
  return (data ?? []).reduce((sum, row) => sum + (row.amount_ml ?? 0), 0);
}

export async function addHydration(userId: string, amountMl: number, date: string) {
  const { error } = await supabase
    .from('hydration_logs')
    .insert({ user_id: userId, amount_ml: amountMl, logged_for: date });
  if (error) throw new Error(error.message);
}

/** Programmes a coach has assigned to the signed-in member.
 *
 *  Migration 0009 narrowed RLS so a member can only read their own workouts at
 *  all; the is_template filter is belt and braces. Ordered by weekday so the
 *  week view can group without sorting client-side. */
export async function fetchMyPrograms() {
  return unwrap<Workout[]>(
    await supabase
      .from('workouts')
      .select('*, workout_exercises(count)')
      .eq('is_template', false)
      .order('day_of_week', { nullsFirst: false })
      .order('created_at', { ascending: false }),
  );
}

/** The member's current diet plan, or null if their coach has not written one.
 *  A single active plan is guaranteed by a database trigger. */
export async function fetchActiveDietPlan(): Promise<DietPlan | null> {
  const { data, error } = await supabase
    .from('diet_plans')
    .select('*')
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as DietPlan) ?? null;
}

/* ------------------------------------------------------- training progress */

/** The member's session for one programme on one day, created on first use.
 *
 *  Upserted rather than inserted: a unique index covers (user, workout, day),
 *  so opening the same workout twice -- or on two devices -- lands on the same
 *  row instead of forking the member's progress. */
export async function openSession(userId: string, workoutId: string, date = today()) {
  const { data, error } = await supabase
    .from('workout_sessions')
    .upsert(
      { user_id: userId, workout_id: workoutId, scheduled_for: date },
      { onConflict: 'user_id,workout_id,scheduled_for' },
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as WorkoutSession;
}

export async function fetchSessionSets(sessionId: string) {
  return unwrap<WorkoutSessionSet[]>(
    await supabase.from('workout_session_sets').select('*').eq('session_id', sessionId),
  );
}

/** Marks one prescribed exercise finished, or unfinished.
 *
 *  Writes a row per prescribed set rather than one row for the exercise, so the
 *  session status trigger can compare completed sets against the prescription
 *  and the data stays meaningful if per-set logging arrives later.
 *
 *  The session's status and timestamps are NOT set here -- a database trigger
 *  derives them. A client that wrote the sets and then died would otherwise
 *  leave a finished workout showing as in progress on the coach's screen. */
export async function setExerciseCompleted(
  sessionId: string,
  workoutExercise: Pick<WorkoutExercise, 'id' | 'exercise_id' | 'sets'>,
  done: boolean,
) {
  if (!done) {
    const { error } = await supabase
      .from('workout_session_sets')
      .delete()
      .eq('session_id', sessionId)
      .eq('workout_exercise_id', workoutExercise.id);
    if (error) throw new Error(error.message);
    return;
  }

  const rows = Array.from({ length: workoutExercise.sets }, (_, i) => ({
    session_id: sessionId,
    workout_exercise_id: workoutExercise.id,
    exercise_id: workoutExercise.exercise_id,
    set_number: i + 1,
    is_completed: true,
    completed_at: new Date().toISOString(),
  }));

  const { error } = await supabase
    .from('workout_session_sets')
    .upsert(rows, { onConflict: 'session_id,workout_exercise_id,set_number' });
  if (error) throw new Error(error.message);
}

/** Recent sessions, for the dashboard and the training tab. */
export async function fetchRecentSessions(limit = 30) {
  return unwrap<WorkoutSession[]>(
    await supabase
      .from('workout_sessions')
      .select('*')
      .order('scheduled_for', { ascending: false })
      .limit(limit),
  );
}
