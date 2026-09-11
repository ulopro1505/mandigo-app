// Mirrors supabase/migrations. Once your project is live you can replace this
// with the generated version:
//   npx supabase gen types typescript --project-id <id> > src/lib/types.ts

export type UserRole = 'admin' | 'member';
export type AccountStatus = 'active' | 'suspended';
export type TaskCategory = 'general' | 'fitness' | 'nutrition' | 'work' | 'school';
export type TaskStatus = 'not_started' | 'in_progress' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskSource = 'manual' | 'quick_capture' | 'assigned';
export type CaptureType = 'task' | 'idea' | 'note';
export type WorkoutType =
  | 'hypertrophy' | 'strength' | 'endurance' | 'recovery' | 'mobility' | 'conditioning';
export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';
export type SessionStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';
export type MealSlot =
  | 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'pre_workout' | 'post_workout';

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  status: AccountStatus;
  coach_id: string | null;
  timezone: string;
  onboarded_at: string | null;
  last_active_at: string | null;
  created_at: string;
};

export type Task = {
  id: string;
  user_id: string;
  assigned_by: string | null;
  title: string;
  description: string | null;
  notes: string | null;
  category: TaskCategory;
  status: TaskStatus;
  priority: TaskPriority;
  source: TaskSource;
  duration_minutes: number | null;
  scheduled_for: string | null;
  due_at: string | null;
  completed_at: string | null;
  metadata: Record<string, unknown>;
  position: number;
  created_at: string;
};

export type ChecklistItem = {
  id: string;
  task_id: string;
  label: string;
  is_done: boolean;
  position: number;
};

export type Capture = {
  id: string;
  user_id: string;
  content: string;
  type: CaptureType;
  converted_task_id: string | null;
  created_at: string;
};

export type CalendarEvent = {
  id: string;
  user_id: string;
  task_id: string | null;
  title: string;
  description: string | null;
  location: string | null;
  category: TaskCategory;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  color: string | null;
};

export type Exercise = {
  id: string;
  name: string;
  muscle_group: string | null;
  equipment: string | null;
  difficulty: DifficultyLevel;
  instructions: string | null;
  common_mistakes: string | null;
  coaching_cues: string | null;
  video_url: string | null;
  image_url: string | null;
  is_global: boolean;
};

export type Workout = {
  id: string;
  user_id: string | null;
  name: string;
  type: WorkoutType;
  difficulty: DifficultyLevel;
  duration_minutes: number | null;
  target_muscles: string[];
  goal: string | null;
  estimated_calories: number | null;
  notes: string | null;
  is_template: boolean;
  /** Every week on this ISO weekday: 1 = Monday, 7 = Sunday. */
  day_of_week: number | null;
  /** A single calendar day, YYYY-MM-DD. Mutually exclusive with day_of_week. */
  scheduled_date: string | null;
};

export type WorkoutExercise = {
  id: string;
  workout_id: string;
  exercise_id: string;
  position: number;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes: string | null;
  exercise?: Exercise;
};

export type WorkoutSession = {
  id: string;
  user_id: string;
  workout_id: string | null;
  task_id: string | null;
  status: SessionStatus;
  scheduled_for: string | null;
  started_at: string | null;
  completed_at: string | null;
  duration_minutes: number | null;
  total_volume: number | null;
};

/** One prescribed set the member ticked off. The parent session's status is
 *  derived from these rows by a trigger, never written by a client. */
export type WorkoutSessionSet = {
  id: string;
  session_id: string;
  workout_exercise_id: string | null;
  exercise_id: string | null;
  set_number: number;
  reps_completed: number | null;
  weight: number | null;
  is_completed: boolean;
  completed_at: string | null;
};

export type Meal = {
  id: string;
  user_id: string | null;
  name: string;
  description: string | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  recipe: string | null;
  prep_steps: string[];
  prep_minutes: number | null;
  image_url: string | null;
  video_url: string | null;
  is_template: boolean;
};

export type MealLog = {
  id: string;
  user_id: string;
  meal_id: string | null;
  slot: MealSlot;
  logged_for: string;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  is_completed: boolean;
  meal?: Meal;
};

export type NutritionTarget = {
  id: string;
  user_id: string;
  effective_date: string | null;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  water_ml: number;
};

/** A coach-written nutrition programme assigned to one member. Prose rather
 *  than rows -- see supabase/migrations/0007_diet_plans.sql. */
export type DietPlan = {
  id: string;
  user_id: string;
  created_by: string | null;
  title: string;
  body: string;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fats_g: number | null;
  starts_on: string | null;
  ends_on: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
