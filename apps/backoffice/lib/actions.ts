'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireAdmin } from './auth';
import { createAdminClient } from './supabase/admin';
import { createClient } from './supabase/server';
import type {
  AccountStatus,
  DifficultyLevel,
  TaskCategory,
  TaskPriority,
  UserRole,
  WorkoutType,
} from './types';

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

/* ------------------------------------------------------------------ members */

export async function updateMemberRole(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get('id'));
  const role = String(formData.get('role')) as UserRole;
  const status = String(formData.get('status')) as AccountStatus;

  const { error } = await supabase.from('profiles').update({ role, status }).eq('id', id);
  if (error) throw new Error(error.message);

  revalidatePath(`/members/${id}`);
  revalidatePath('/members');
}

export async function assignCoach(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get('id'));
  const raw = String(formData.get('coach_id'));

  const { error } = await supabase
    .from('profiles')
    .update({ coach_id: raw === '' ? null : raw })
    .eq('id', id);
  if (error) throw new Error(error.message);

  revalidatePath(`/members/${id}`);
}

/* -------------------------------------------------------------------- tasks */

export async function assignTask(formData: FormData) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const userId = String(formData.get('user_id'));
  const title = String(formData.get('title')).trim();
  if (!title) throw new Error('A task needs a title.');

  const scheduledFor = String(formData.get('scheduled_for'));

  const { error } = await supabase.from('tasks').insert({
    user_id: userId,
    assigned_by: admin.id,
    title,
    description: String(formData.get('description')) || null,
    category: String(formData.get('category')) as TaskCategory,
    priority: String(formData.get('priority')) as TaskPriority,
    source: 'assigned',
    scheduled_for: scheduledFor === '' ? null : scheduledFor,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/members/${userId}`);
}

export async function deleteTask(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const userId = String(formData.get('user_id') ?? '');

  const { error } = await supabase.from('tasks').delete().eq('id', String(formData.get('id')));
  if (error) throw new Error(error.message);

  if (userId) revalidatePath(`/members/${userId}`);
}

/** Where to land after a delete. Read from the form so a delete on a member
 *  page returns there instead of jumping to the programme list.
 *
 *  Validated rather than trusted: the value arrives in a POST body, and a bare
 *  redirect() to an attacker-supplied value is an open redirect. Only a single
 *  leading slash passes, so "//evil.com" and "https://evil.com" both fall back. */
function safeReturnTo(formData: FormData, fallback: string): string {
  const raw = String(formData.get('return_to') ?? '');
  return /^\/(?!\/)[\w\-/?=&.]*$/.test(raw) ? raw : fallback;
}

/* --------------------------------------------------------------- programmes */

/** One exercise row as the builder holds it before saving. */
type DraftExercise = {
  exercise_id: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes: string | null;
};

/** Creates or replaces a workout and its ordered exercise list.
 *
 *  The exercise rows are rewritten wholesale rather than diffed: the builder
 *  always sends the complete list, reordering is just a different array, and a
 *  half-applied diff would leave a member holding a programme nobody wrote. */
export async function saveProgram(formData: FormData) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get('id') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  if (!name) throw new Error('A programme needs a name.');

  const rows = JSON.parse(String(formData.get('exercises') ?? '[]')) as DraftExercise[];
  if (rows.length === 0) throw new Error('Add at least one exercise before saving.');

  const assignedTo = String(formData.get('user_id') ?? '');
  const duration = String(formData.get('duration_minutes') ?? '');
  const day = String(formData.get('day_of_week') ?? '');
  const date = String(formData.get('scheduled_date') ?? '');

  // Derived from the chosen exercises so the coach never types it twice.
  const { data: picked } = await supabase
    .from('exercises')
    .select('muscle_group')
    .in(
      'id',
      rows.map((r) => r.exercise_id),
    );
  const targetMuscles = [
    ...new Set((picked ?? []).map((e) => e.muscle_group).filter((m): m is string => !!m)),
  ];

  const fields = {
    name,
    // Null user_id plus is_template = a reusable library entry. A real user_id
    // means the programme belongs to that one member.
    user_id: assignedTo === '' ? null : assignedTo,
    is_template: assignedTo === '',
    created_by: admin.id,
    type: String(formData.get('type') ?? 'hypertrophy') as WorkoutType,
    difficulty: String(formData.get('difficulty') ?? 'intermediate') as DifficultyLevel,
    duration_minutes: duration === '' ? null : Number(duration),
    // The schema allows only one of these; the calendar picker guarantees it.
    day_of_week: day === '' ? null : Number(day),
    scheduled_date: date === '' ? null : date,
    goal: String(formData.get('goal') ?? '').trim() || null,
    notes: String(formData.get('notes') ?? '').trim() || null,
    target_muscles: targetMuscles,
  };

  let workoutId = id;
  if (workoutId) {
    const { error } = await supabase.from('workouts').update(fields).eq('id', workoutId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await supabase.from('workouts').insert(fields).select('id').single();
    if (error) throw new Error(error.message);
    workoutId = data.id as string;
  }

  const { error: clearError } = await supabase
    .from('workout_exercises')
    .delete()
    .eq('workout_id', workoutId);
  if (clearError) throw new Error(clearError.message);

  const { error: insertError } = await supabase.from('workout_exercises').insert(
    rows.map((r, i) => ({
      workout_id: workoutId,
      exercise_id: r.exercise_id,
      position: i + 1,
      sets: r.sets,
      reps: r.reps,
      rest_seconds: r.rest_seconds,
      notes: r.notes,
    })),
  );
  if (insertError) throw new Error(insertError.message);

  revalidatePath('/programs');
  if (fields.user_id) {
    // Land back on the member's training week: the coach's next question after
    // saving is almost always "what does their week look like now".
    revalidatePath(`/members/${fields.user_id}`);
    redirect(`/members/${fields.user_id}`);
  }
  redirect(`/programs/${workoutId}`);
}

export async function deleteProgram(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase.from('workouts').delete().eq('id', String(formData.get('id')));
  if (error) throw new Error(error.message);

  revalidatePath('/programs');
  redirect(safeReturnTo(formData, '/programs'));
}

/** Copies a template into a member's own programme. A copy rather than a
 *  reference, so tweaking one member's sets later never rewrites the template
 *  or anybody else's assigned copy. */
export async function assignProgram(formData: FormData) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const sourceId = String(formData.get('program_id'));
  const userId = String(formData.get('user_id'));

  const { data: source, error: readError } = await supabase
    .from('workouts')
    .select('*, workout_exercises(exercise_id, position, sets, reps, rest_seconds, notes)')
    .eq('id', sourceId)
    .single();
  if (readError) throw new Error(readError.message);

  const { data: copy, error: copyError } = await supabase
    .from('workouts')
    .insert({
      name: source.name,
      user_id: userId,
      is_template: false,
      created_by: admin.id,
      type: source.type,
      difficulty: source.difficulty,
      duration_minutes: source.duration_minutes,
      day_of_week: source.day_of_week,
      scheduled_date: source.scheduled_date,
      goal: source.goal,
      notes: source.notes,
      target_muscles: source.target_muscles,
      estimated_calories: source.estimated_calories,
    })
    .select('id')
    .single();
  if (copyError) throw new Error(copyError.message);

  const rows = (source.workout_exercises ?? []) as (DraftExercise & { position: number })[];
  if (rows.length > 0) {
    const { error } = await supabase
      .from('workout_exercises')
      .insert(rows.map((r) => ({ ...r, workout_id: copy.id })));
    if (error) throw new Error(error.message);
  }

  revalidatePath(`/members/${userId}`);
  revalidatePath('/programs');
}

/* -------------------------------------------------------------- diet plans */

export async function saveDietPlan(formData: FormData) {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const id = String(formData.get('id') ?? '');
  const userId = String(formData.get('user_id') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  if (!userId) throw new Error('Pick the member this plan is for.');
  if (!title) throw new Error('A diet plan needs a title.');

  const num = (key: string) => {
    const raw = String(formData.get(key) ?? '').trim();
    return raw === '' ? null : Number(raw);
  };
  const date = (key: string) => {
    const raw = String(formData.get(key) ?? '').trim();
    return raw === '' ? null : raw;
  };

  const fields = {
    user_id: userId,
    created_by: admin.id,
    title,
    body: String(formData.get('body') ?? ''),
    calories: num('calories'),
    protein_g: num('protein_g'),
    carbs_g: num('carbs_g'),
    fats_g: num('fats_g'),
    starts_on: date('starts_on'),
    ends_on: date('ends_on'),
    // A database trigger retires the member's previous active plan.
    is_active: formData.get('is_active') === 'on',
  };

  if (id) {
    const { error } = await supabase.from('diet_plans').update(fields).eq('id', id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('diet_plans').insert(fields);
    if (error) throw new Error(error.message);
  }

  revalidatePath('/nutrition');
  revalidatePath(`/members/${userId}`);
  redirect('/nutrition');
}

export async function deleteDietPlan(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase.from('diet_plans').delete().eq('id', String(formData.get('id')));
  if (error) throw new Error(error.message);

  revalidatePath('/nutrition');
  redirect(safeReturnTo(formData, '/nutrition'));
}

/* ---------------------------------------------------------------- exercises */

/** Adds a movement the seeded library does not cover. Global, so every coach
 *  and member can use it. RLS already restricts writes here to admins. */
export async function createExercise(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const name = String(formData.get('name') ?? '').trim();
  if (!name) throw new Error('An exercise needs a name.');

  const { error } = await supabase.from('exercises').insert({
    name,
    muscle_group: String(formData.get('muscle_group') ?? '').trim() || null,
    equipment: String(formData.get('equipment') ?? '').trim() || null,
    difficulty: String(formData.get('difficulty') ?? 'beginner') as DifficultyLevel,
    coaching_cues: String(formData.get('coaching_cues') ?? '').trim() || null,
    video_url: String(formData.get('video_url') ?? '').trim() || null,
    is_global: true,
  });
  if (error) throw new Error(error.message);

  revalidatePath('/library');
}

export async function deleteExercise(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase.from('exercises').delete().eq('id', String(formData.get('id')));
  // workout_exercises.exercise_id is ON DELETE RESTRICT, so this fails loudly
  // rather than silently gutting a programme that still prescribes the movement.
  if (error) throw new Error(`${error.message} (it is still used by a programme)`);

  revalidatePath('/library');
}

/* ----------------------------------------------------------- credentials */

/* Changing another account's email or password goes through Supabase's admin
   API, which needs the service_role key. Both actions below therefore run with
   a client that ignores row level security, so each one re-establishes who is
   asking before touching anything. requireAdmin() is the only thing standing
   between a member and every other member's account. */

/** Renames a member, and optionally moves their sign-in email.
 *
 *  auth.users and public.profiles both hold the email. Supabase is the source
 *  of truth for signing in; the profile copy is what every screen reads. Both
 *  are updated, auth first -- if it rejects the address as taken, the profile
 *  is left alone rather than pointing at an email nobody can sign in with. */
export async function updateMemberAccount(formData: FormData) {
  await requireAdmin();

  const id = String(formData.get('id') ?? '');
  const fullName = String(formData.get('full_name') ?? '').trim();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();

  if (!id) throw new Error('Missing member.');
  if (!email) throw new Error('An account needs an email address.');

  const supabase = await createClient();
  const { data: current } = await supabase
    .from('profiles')
    .select('email')
    .eq('id', id)
    .single();

  if (current && current.email.toLowerCase() !== email) {
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(id, {
      email,
      // The address came from a coach, not from the member's inbox, so there is
      // nobody to click a confirmation link.
      email_confirm: true,
    });
    if (error) throw new Error(`Could not change the email: ${error.message}`);
  }

  const { error } = await supabase
    .from('profiles')
    .update({ full_name: fullName || null, email })
    .eq('id', id);
  if (error) throw new Error(error.message);

  revalidatePath(`/members/${id}`);
  revalidatePath('/members');
}

/** Sets a member's password directly.
 *
 *  A coach onboarding someone in the gym needs to hand them working
 *  credentials. The alternative -- a reset email -- depends on an inbox the
 *  member may not have to hand, and Supabase's built-in mailer is rate limited
 *  and routinely filed as spam. */
export async function setMemberPassword(formData: FormData) {
  await requireAdmin();

  const id = String(formData.get('id') ?? '');
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('password_confirm') ?? '');

  if (!id) throw new Error('Missing member.');
  if (password.length < 8) throw new Error('Use at least 8 characters.');
  if (password !== confirm) throw new Error('The two passwords do not match.');

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) throw new Error(`Could not set the password: ${error.message}`);

  revalidatePath(`/members/${id}`);
}

/** Removes the account itself, not just the profile row.
 *
 *  profiles.id references auth.users with ON DELETE CASCADE, so deleting the
 *  auth user takes the profile, their programmes, sessions and diet plans with
 *  it. Deleting only the profile would leave an account that can still sign in
 *  to an app with no data. */
export async function deleteMemberAccount(formData: FormData) {
  const me = await requireAdmin();

  const id = String(formData.get('id') ?? '');
  if (!id) throw new Error('Missing member.');
  if (id === me.id) throw new Error('You cannot delete the account you are signed in as.');

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) throw new Error(`Could not delete the account: ${error.message}`);

  revalidatePath('/members');
  redirect('/members');
}
