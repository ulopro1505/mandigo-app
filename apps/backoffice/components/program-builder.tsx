'use client';

import { ArrowDown, ArrowUp, GripVertical, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { saveProgram } from '@/lib/actions';
import type { DifficultyLevel, Exercise, Profile, Workout, WorkoutExercise } from '@/lib/types';
import { CalendarPicker } from './calendar-picker';
import { Badge, Card, Field, SectionHeader, buttonClass, inputClass } from './ui';

/* A row in the programme being built. `key` is client-side only -- two rows can
   prescribe the same exercise (say, squats at the start and again as a burnout),
   so exercise_id cannot be the React key. */
type Row = {
  key: string;
  exercise: Exercise;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes: string;
};

const difficultyTone = {
  beginner: 'good',
  intermediate: 'blue',
  advanced: 'bad',
} as const;

let nextKey = 0;

export function ProgramBuilder({
  library,
  members,
  program,
  programExercises,
  defaultMemberId,
}: {
  library: Exercise[];
  members: Profile[];
  program?: Workout;
  programExercises?: (WorkoutExercise & { exercise: Exercise })[];
  /** Set when the coach came from a member page, so that member is preselected. */
  defaultMemberId?: string;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    (programExercises ?? []).map((we) => ({
      key: `existing-${we.id}`,
      exercise: we.exercise,
      sets: we.sets,
      reps: we.reps,
      rest_seconds: we.rest_seconds,
      notes: we.notes ?? '',
    })),
  );
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('All');

  const muscles = useMemo(() => {
    const set = new Set(library.map((e) => e.muscle_group).filter((m): m is string => !!m));
    return ['All', ...[...set].sort()];
  }, [library]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return library.filter((e) => {
      if (muscle !== 'All' && e.muscle_group !== muscle) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        (e.equipment ?? '').toLowerCase().includes(q) ||
        (e.muscle_group ?? '').toLowerCase().includes(q)
      );
    });
  }, [library, query, muscle]);

  function add(exercise: Exercise) {
    setRows((r) => [
      ...r,
      { key: `new-${nextKey++}`, exercise, sets: 3, reps: '10', rest_seconds: 60, notes: '' },
    ]);
  }

  function update(key: string, patch: Partial<Row>) {
    setRows((r) => r.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function remove(key: string) {
    setRows((r) => r.filter((row) => row.key !== key));
  }

  function move(index: number, delta: number) {
    setRows((r) => {
      const next = [...r];
      const target = index + delta;
      if (target < 0 || target >= next.length) return r;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  const totalSets = rows.reduce((sum, r) => sum + r.sets, 0);

  // What the server action reads. Kept in a hidden field so the whole builder is
  // one plain form submit -- no fetch, no client-side Supabase call.
  const payload = JSON.stringify(
    rows.map((r) => ({
      exercise_id: r.exercise.id,
      sets: r.sets,
      reps: r.reps,
      rest_seconds: r.rest_seconds,
      notes: r.notes.trim() || null,
    })),
  );

  return (
    <form action={saveProgram} className="space-y-5">
      {program ? <input type="hidden" name="id" value={program.id} /> : null}
      <input type="hidden" name="exercises" value={payload} />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Programme name">
            <input
              name="name"
              defaultValue={program?.name ?? ''}
              placeholder="Leg Day"
              required
              className={inputClass}
            />
          </Field>

          <Field label="Assign to" hint="Leave on Library to build a reusable template.">
            <select
              name="user_id"
              defaultValue={program?.user_id ?? defaultMemberId ?? ''}
              className={inputClass}
            >
              <option value="">Library template (nobody yet)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name ?? m.email}
                  {m.role === 'admin' ? ' (coach)' : ''}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Type">
            <select name="type" defaultValue={program?.type ?? 'hypertrophy'} className={inputClass}>
              {['hypertrophy', 'strength', 'endurance', 'conditioning', 'mobility', 'recovery'].map(
                (t) => (
                  <option key={t} value={t}>
                    {t[0].toUpperCase() + t.slice(1)}
                  </option>
                ),
              )}
            </select>
          </Field>

          <Field label="Difficulty">
            <select
              name="difficulty"
              defaultValue={program?.difficulty ?? 'intermediate'}
              className={inputClass}
            >
              {(['beginner', 'intermediate', 'advanced'] as DifficultyLevel[]).map((d) => (
                <option key={d} value={d}>
                  {d[0].toUpperCase() + d.slice(1)}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Duration (minutes)">
            <input
              name="duration_minutes"
              type="number"
              min={0}
              defaultValue={program?.duration_minutes ?? 60}
              className={inputClass}
            />
          </Field>

          <CalendarPicker
            defaultDate={program?.scheduled_date}
            defaultDayOfWeek={program?.day_of_week}
          />
        </div>

        <div className="mt-4">
          <Field label="Goal" hint="One line the member sees at the top of the workout.">
            <input
              name="goal"
              defaultValue={program?.goal ?? ''}
              placeholder="Build lower body strength and total leg volume"
              className={inputClass}
            />
          </Field>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        {/* The programme itself */}
        <div>
          <SectionHeader
            title="Exercises in this programme"
            count={rows.length}
            action={
              rows.length > 0 ? (
                <span className="tabular text-xs text-muted-foreground">{totalSets} total sets</span>
              ) : null
            }
          />

          {rows.length === 0 ? (
            <Card className="py-12 text-center">
              <p className="font-semibold">No exercises yet</p>
              <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
                Pick movements from the library on the right. They land here in the order the
                member will train them.
              </p>
            </Card>
          ) : (
            <ul className="space-y-2">
              {rows.map((row, i) => (
                <li key={row.key}>
                  <Card className="p-4">
                    <div className="flex items-start gap-3">
                      <span className="mt-1 flex flex-col items-center gap-0.5 text-muted-foreground">
                        <button
                          type="button"
                          onClick={() => move(i, -1)}
                          disabled={i === 0}
                          aria-label="Move up"
                          className="rounded transition hover:text-foreground disabled:opacity-25"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <GripVertical size={14} className="opacity-40" />
                        <button
                          type="button"
                          onClick={() => move(i, 1)}
                          disabled={i === rows.length - 1}
                          aria-label="Move down"
                          className="rounded transition hover:text-foreground disabled:opacity-25"
                        >
                          <ArrowDown size={14} />
                        </button>
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tabular text-xs text-muted-foreground">{i + 1}</span>
                          <span className="font-medium">{row.exercise.name}</span>
                          {row.exercise.muscle_group ? (
                            <Badge>{row.exercise.muscle_group}</Badge>
                          ) : null}
                          <Badge tone={difficultyTone[row.exercise.difficulty]}>
                            {row.exercise.difficulty}
                          </Badge>
                        </div>

                        <div className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2">
                          <label className="block">
                            <span className="mb-1 block text-xs text-muted-foreground">Sets</span>
                            <input
                              type="number"
                              min={1}
                              value={row.sets}
                              onChange={(e) =>
                                update(row.key, { sets: Math.max(1, Number(e.target.value) || 1) })
                              }
                              className={inputClass}
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-xs text-muted-foreground">Reps</span>
                            <input
                              value={row.reps}
                              onChange={(e) => update(row.key, { reps: e.target.value })}
                              placeholder="8-10"
                              className={inputClass}
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-xs text-muted-foreground">
                              Rest (s)
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={row.rest_seconds}
                              onChange={(e) =>
                                update(row.key, {
                                  rest_seconds: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className={inputClass}
                            />
                          </label>
                        </div>

                        <input
                          value={row.notes}
                          onChange={(e) => update(row.key, { notes: e.target.value })}
                          placeholder="Note for this exercise (optional)"
                          className={`${inputClass} mt-2`}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => remove(row.key)}
                        aria-label={`Remove ${row.exercise.name}`}
                        className="mt-1 rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 flex items-center gap-3">
            <button type="submit" className={buttonClass('primary')} disabled={rows.length === 0}>
              {program ? 'Save changes' : 'Create programme'}
            </button>
            {rows.length === 0 ? (
              <span className="text-xs text-muted-foreground">Add an exercise to save.</span>
            ) : null}
          </div>
        </div>

        {/* The library to pick from */}
        <div className="lg:sticky lg:top-20 lg:self-start">
          <SectionHeader title="Exercise library" count={filtered.length} />
          <Card padded={false} className="overflow-hidden">
            <div className="border-b border-border p-3">
              <div className="relative">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search exercises..."
                  className={`${inputClass} pl-9`}
                />
              </div>

              <div className="mt-2 flex flex-wrap gap-1">
                {muscles.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMuscle(m)}
                    className={`rounded-full px-2.5 py-1 text-xs transition ${
                      muscle === m
                        ? 'bg-brand text-brand-foreground'
                        : 'bg-secondary text-secondary-foreground hover:bg-accent'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <ul className="max-h-[32rem] overflow-y-auto">
              {filtered.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => add(e)}
                    className="flex w-full items-center gap-3 border-b border-border px-4 py-2.5 text-left transition last:border-0 hover:bg-secondary"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[e.muscle_group, e.equipment].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <Plus size={16} className="shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
              {filtered.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Nothing matches that search.
                </li>
              ) : null}
            </ul>
          </Card>
        </div>
      </div>
    </form>
  );
}
