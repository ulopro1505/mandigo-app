import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Globe,
  ListChecks,
  CheckCircle2,
  Plus,
  KeyRound,
  Salad,
  Trash2,
  UserCog,
} from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import {
  Badge,
  Card,
  EmptyState,
  Field,
  PageHeader,
  SectionHeader,
  Stat,
  buttonClass,
  inputClass,
} from '@/components/ui';
import { ConfirmSubmit } from '@/components/confirm-submit';
import {
  assignCoach,
  assignTask,
  deleteMemberAccount,
  deleteProgram,
  deleteTask,
  setMemberPassword,
  updateMemberAccount,
  updateMemberRole,
} from '@/lib/actions';
import { createClient } from '@/lib/supabase/server';
import type { DietPlan, Profile, Task, Workout, WorkoutSession } from '@/lib/types';
import {
  WEEKDAYS,
  isoDayOfWeek,
  shiftWeek,
  shortDate,
  todayIso,
  weekDates,
} from '@/lib/weekdays';

const categories = ['general', 'fitness', 'nutrition', 'work', 'school'] as const;
const priorities = ['low', 'medium', 'high'] as const;

export default async function MemberDetailPage({
  params,
  searchParams,
}: PageProps<'/members/[id]'>) {
  const { id } = await params;
  // Which week the grid shows. A query param rather than client state keeps the
  // page a server component and makes a week linkable.
  const { week } = await searchParams;
  const anchor = typeof week === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : todayIso();
  const supabase = await createClient();

  const [profileRes, tasksRes, adminsRes, programsRes, plansRes, sessionsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).single(),
    supabase
      .from('tasks')
      .select('*')
      .eq('user_id', id)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase.from('profiles').select('id, full_name, email').eq('role', 'admin'),
    supabase
      .from('workouts')
      .select('*, workout_exercises(count)')
      .eq('user_id', id)
      .order('day_of_week', { nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('diet_plans')
      .select('*')
      .eq('user_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('workout_sessions')
      .select('*')
      .eq('user_id', id)
      .order('scheduled_for', { ascending: false })
      .limit(200),
  ]);

  if (!profileRes.data) notFound();

  const member = profileRes.data as Profile;
  const tasks = (tasksRes.data ?? []) as Task[];
  const admins = (adminsRes.data ?? []) as Pick<Profile, 'id' | 'full_name' | 'email'>[];
  const programs = (programsRes.data ?? []) as (Workout & { workout_exercises: { count: number }[] })[];
  const plans = (plansRes.data ?? []) as DietPlan[];
  const activePlan = plans.find((p) => p.is_active);
  const unscheduled = programs.filter((p) => p.day_of_week === null && p.scheduled_date === null);
  const days = weekDates(anchor);
  const today = todayIso();

  /* Completion is per programme per day: a weekly programme finished last
     Monday is unfinished again this Monday, so the key carries the date. */
  const sessions = (sessionsRes.data ?? []) as WorkoutSession[];
  const statusByKey = new Map(
    sessions.map((x) => [`${x.workout_id}|${x.scheduled_for}`, x.status]),
  );
  const statusOn = (workoutId: string, date: string) => statusByKey.get(`${workoutId}|${date}`);

  /** What the member trains on one date: anything pinned to that exact day,
   *  plus the weekly repeats that land on it. */
  function programmesOn(date: string) {
    const dow = isoDayOfWeek(date);
    return programs.filter((p) => p.scheduled_date === date || p.day_of_week === dow);
  }
  const completed = tasks.filter((t) => t.status === 'completed').length;

  return (
    <>
      <Link
        href="/members"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft size={15} />
        Members
      </Link>

      <PageHeader
        title={member.full_name ?? member.email}
        subtitle={member.full_name ? member.email : undefined}
        action={
          <div className="flex gap-2">
            {member.role === 'admin' ? <Badge tone="brand">coach</Badge> : null}
            <Badge tone={member.status === 'active' ? 'good' : 'bad'}>{member.status}</Badge>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Programmes" value={programs.length} icon={<Dumbbell size={16} />} />
        <Stat
          label="Done this week"
          value={days.filter((d) => programmesOn(d).some((p) => statusOn(p.id, d) === 'completed')).length}
          unit={`of ${days.filter((d) => programmesOn(d).length > 0).length}`}
          icon={<CheckCircle2 size={16} />}
        />
        <Stat label="Tasks completed" value={completed} unit={`of ${tasks.length}`} icon={<ListChecks size={16} />} />
        <Stat label="Timezone" value={member.timezone} icon={<Globe size={16} />} />
      </div>

      {/* Training */}
      <div className="mt-8">
        <SectionHeader
          title="Weekly plan"
          count={programs.length}
          icon={<Dumbbell size={16} />}
          action={
            <Link
              href={`/programs/new?member=${member.id}`}
              className={buttonClass('secondary', 'sm')}
            >
              <Plus size={14} />
              Assign a programme
            </Link>
          }
        />

        <Card padded={false}>
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <Link
              href={`/members/${member.id}?week=${shiftWeek(anchor, -1)}`}
              aria-label="Previous week"
              className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <ChevronLeft size={16} />
            </Link>
            <span className="text-sm font-medium">
              {shortDate(days[0])} – {shortDate(days[6])}
            </span>
            <Link
              href={`/members/${member.id}?week=${shiftWeek(anchor, 1)}`}
              aria-label="Next week"
              className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <ChevronRight size={16} />
            </Link>
          </div>

          {/* Every day gets a row, so a gap in the week reads as deliberate
              rest rather than as missing data. */}
          <ul className="divide-y divide-border">
            {days.map((date, i) => {
              const onThisDay = programmesOn(date);
              const isToday = date === today;

              return (
                <li key={date} className="flex items-start gap-3 px-4 py-3 sm:gap-4 sm:px-5">
                  <span className="w-20 shrink-0 pt-0.5 sm:w-28">
                    <span
                      className={`block text-sm font-medium ${isToday ? 'text-brand' : ''}`}
                    >
                      {WEEKDAYS[i + 1]}
                    </span>
                    <span className="tabular block text-xs text-muted-foreground">
                      {shortDate(date)}
                      {isToday ? ' · today' : ''}
                    </span>
                  </span>

                  {onThisDay.length === 0 ? (
                    <span className="flex-1 pt-1 text-sm text-muted-foreground">Rest day</span>
                  ) : (
                    <span className="flex flex-1 flex-col gap-2">
                      {onThisDay.map((p) => (
                        <span key={p.id} className="flex items-center gap-2">
                          <Link
                            href={`/programs/${p.id}`}
                            className="flex flex-1 flex-wrap items-center gap-2 transition hover:opacity-80"
                          >
                            <span className="text-sm font-medium">{p.name}</span>
                            {statusOn(p.id, date) === 'completed' ? (
                              <Badge tone="good">done</Badge>
                            ) : statusOn(p.id, date) === 'in_progress' ? (
                              <Badge tone="warn">in progress</Badge>
                            ) : (
                              <Badge tone="brand">{p.type}</Badge>
                            )}
                            {p.day_of_week ? <Badge tone="blue">weekly</Badge> : null}
                            <span className="tabular text-xs text-muted-foreground">
                              {p.workout_exercises[0]?.count ?? 0} exercises
                              {p.duration_minutes ? ` · ${p.duration_minutes} min` : ''}
                            </span>
                          </Link>

                          <form action={deleteProgram}>
                            <input type="hidden" name="id" value={p.id} />
                            <input
                              type="hidden"
                              name="return_to"
                              value={`/members/${member.id}`}
                            />
                            <ConfirmSubmit
                              label={`Delete ${p.name}`}
                              message={`Delete "${p.name}"? Its exercises go with it, and this cannot be undone.`}
                              className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 size={14} />
                            </ConfirmSubmit>
                          </form>
                        </span>
                      ))}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        {unscheduled.length > 0 ? (
          <>
            <p className="mt-4 mb-2 text-xs text-muted-foreground">
              Not pinned to a day — the member sees these under their programme list, not in the
              week.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {unscheduled.map((p) => (
                <Link key={p.id} href={`/programs/${p.id}`} className="block">
                  <Card className="h-full transition hover:border-brand/40">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="brand">{p.type}</Badge>
                      <Badge>{p.difficulty}</Badge>
                    </div>
                    <p className="mt-2.5 font-semibold">{p.name}</p>
                    <p className="tabular mt-2 text-xs text-muted-foreground">
                      {p.workout_exercises[0]?.count ?? 0} exercises
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* Nutrition */}
      <div className="mt-8">
        <SectionHeader
          title="Diet plan"
          icon={<Salad size={16} />}
          action={
            <Link
              href={`/nutrition/new?member=${member.id}`}
              className={buttonClass('secondary', 'sm')}
            >
              <Plus size={14} />
              Write one
            </Link>
          }
        />

        {activePlan ? (
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{activePlan.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {activePlan.starts_on ? `From ${activePlan.starts_on}` : 'No start date'}
                  {activePlan.ends_on ? ` to ${activePlan.ends_on}` : ''}
                </p>
              </div>
              <Link href={`/nutrition/${activePlan.id}`} className={buttonClass('outline', 'sm')}>
                Edit
              </Link>
            </div>

            {activePlan.calories ? (
              <div className="tabular mt-4 grid grid-cols-4 gap-2 text-center">
                {[
                  ['kcal', activePlan.calories],
                  ['P', activePlan.protein_g],
                  ['C', activePlan.carbs_g],
                  ['F', activePlan.fats_g],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-xl bg-secondary py-2">
                    <p className="font-semibold">{value ?? '—'}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                ))}
              </div>
            ) : null}

            {activePlan.body ? (
              <p className="mt-4 line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">
                {activePlan.body}
              </p>
            ) : null}
          </Card>
        ) : (
          <Card className="py-8 text-center text-sm text-muted-foreground">
            No diet plan yet.
          </Card>
        )}

        {plans.length > 1 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {plans.length - 1} earlier {plans.length - 1 === 1 ? 'plan' : 'plans'} kept as history.
          </p>
        ) : null}
      </div>

      {/* Account */}
      <div className="mt-8">
        <SectionHeader title="Account" icon={<UserCog size={16} />} />
        <div className="grid gap-3 lg:grid-cols-2">
          <Card>
            <h2 className="mb-1 font-semibold">Name and sign-in email</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Changing the email changes what they sign in with, immediately.
            </p>
            <form action={updateMemberAccount} className="space-y-4">
              <input type="hidden" name="id" value={member.id} />
              <Field label="Full name">
                <input
                  name="full_name"
                  defaultValue={member.full_name ?? ''}
                  placeholder="Ada Lovelace"
                  className={inputClass}
                />
              </Field>
              <Field label="Email">
                <input
                  name="email"
                  type="email"
                  defaultValue={member.email}
                  required
                  className={inputClass}
                />
              </Field>
              <button type="submit" className={buttonClass('secondary')}>
                Save account
              </button>
            </form>
          </Card>

          <Card>
            <h2 className="mb-1 font-semibold">Set a password</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Replaces their current one straight away. Tell them what you set --
              they are not emailed about it.
            </p>
            <form action={setMemberPassword} className="space-y-4">
              <input type="hidden" name="id" value={member.id} />
              <Field label="New password" hint="At least 8 characters.">
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className={inputClass}
                />
              </Field>
              <Field label="Repeat password">
                <input
                  name="password_confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  className={inputClass}
                />
              </Field>
              <button type="submit" className={buttonClass('secondary')}>
                <KeyRound size={15} />
                Set password
              </button>
            </form>
          </Card>
        </div>
      </div>

      {/* Admin controls */}
      <div className="mt-8 grid gap-3 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">Access</h2>
          <form action={updateMemberRole} className="space-y-4">
            <input type="hidden" name="id" value={member.id} />
            <Field label="Role">
              <select name="role" defaultValue={member.role} className={inputClass}>
                <option value="member">member</option>
                <option value="admin">admin (coach)</option>
              </select>
            </Field>
            <Field label="Status">
              <select name="status" defaultValue={member.status} className={inputClass}>
                <option value="active">active</option>
                <option value="suspended">suspended</option>
              </select>
            </Field>
            <button type="submit" className={buttonClass('secondary')}>
              Save access
            </button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-4 font-semibold">Coach</h2>
          <form action={assignCoach} className="space-y-4">
            <input type="hidden" name="id" value={member.id} />
            <Field label="Managed by">
              <select name="coach_id" defaultValue={member.coach_id ?? ''} className={inputClass}>
                <option value="">No coach</option>
                {admins
                  .filter((a) => a.id !== member.id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name ?? a.email}
                    </option>
                  ))}
              </select>
            </Field>
            <button type="submit" className={buttonClass('secondary')}>
              Save coach
            </button>
          </form>
        </Card>
      </div>

      {/* Tasks */}
      <div className="mt-8">
        <SectionHeader title="Assign a task" icon={<ListChecks size={16} />} />
        <Card>
          <form action={assignTask} className="grid gap-4 lg:grid-cols-2">
            <input type="hidden" name="user_id" value={member.id} />
            <Field label="Title">
              <input name="title" className={inputClass} required />
            </Field>
            <Field label="Scheduled for">
              <input name="scheduled_for" type="date" className={inputClass} />
            </Field>
            <Field label="Category">
              <select name="category" className={inputClass} defaultValue="general">
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Priority">
              <select name="priority" className={inputClass} defaultValue="medium">
                {priorities.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
            <div className="lg:col-span-2">
              <Field label="Description">
                <textarea name="description" rows={3} className={inputClass} />
              </Field>
            </div>
            <div>
              <button type="submit" className={buttonClass('primary')}>
                Assign task
              </button>
            </div>
          </form>
        </Card>
      </div>

      <div className="mt-8">
        <SectionHeader title="Recent tasks" count={tasks.length} />
        {tasks.length === 0 ? (
          <EmptyState
            title="No tasks"
            message="Assign one above, or wait for them to create their own."
          />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-border">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{t.title}</span>
                    {t.scheduled_for ? (
                      <span className="block text-xs text-muted-foreground">{t.scheduled_for}</span>
                    ) : null}
                  </span>
                  {t.source === 'assigned' ? <Badge tone="blue">assigned</Badge> : null}
                  <Badge tone={t.status === 'completed' ? 'good' : 'neutral'}>{t.status}</Badge>

                  <form action={deleteTask}>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="user_id" value={member.id} />
                    <ConfirmSubmit
                      label={`Delete ${t.title}`}
                      message={`Delete "${t.title}"? This cannot be undone.`}
                      className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 size={15} />
                    </ConfirmSubmit>
                  </form>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      {/* Danger zone */}
      <div className="mt-8">
        <SectionHeader title="Danger zone" icon={<Trash2 size={16} />} />
        <Card className="border-destructive/30">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold">Delete this account</p>
              <p className="mt-0.5 max-w-lg text-sm text-muted-foreground">
                Removes the sign-in itself, and with it every programme, session
                and diet plan belonging to them. There is no undo.
              </p>
            </div>
            <form action={deleteMemberAccount}>
              <input type="hidden" name="id" value={member.id} />
              <ConfirmSubmit
                label="Delete this account"
                message={`Delete ${member.full_name ?? member.email} and everything they own? This cannot be undone.`}
                className={buttonClass('danger')}
              >
                <Trash2 size={15} />
                Delete account
              </ConfirmSubmit>
            </form>
          </div>
        </Card>
      </div>
    </>
  );
}
