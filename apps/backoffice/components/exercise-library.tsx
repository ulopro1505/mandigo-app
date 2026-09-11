'use client';

import { Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import { deleteExercise } from '@/lib/actions';
import type { Exercise } from '@/lib/types';
import { Badge, Card, inputClass } from './ui';

const difficultyTone = {
  beginner: 'good',
  intermediate: 'blue',
  advanced: 'bad',
} as const;

export function ExerciseLibrary({ exercises }: { exercises: Exercise[] }) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('All');

  const muscles = useMemo(() => {
    const set = new Set(exercises.map((e) => e.muscle_group).filter((m): m is string => !!m));
    return ['All', ...[...set].sort()];
  }, [exercises]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((e) => {
      if (muscle !== 'All' && e.muscle_group !== muscle) return false;
      if (!q) return true;
      return (
        e.name.toLowerCase().includes(q) ||
        (e.equipment ?? '').toLowerCase().includes(q) ||
        (e.muscle_group ?? '').toLowerCase().includes(q)
      );
    });
  }, [exercises, query, muscle]);

  return (
    <div>
      <div className="relative">
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, muscle, or equipment..."
          className={`${inputClass} pl-9`}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {muscles.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMuscle(m)}
            className={`rounded-full px-3 py-1.5 text-xs transition ${
              muscle === m
                ? 'bg-brand text-brand-foreground'
                : 'bg-secondary text-secondary-foreground hover:bg-accent'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <p className="tabular mt-4 mb-2 text-xs text-muted-foreground">
        {filtered.length} of {exercises.length} exercises
      </p>

      <Card padded={false}>
        <ul className="divide-y divide-border">
          {filtered.map((e) => (
            <li key={e.id} className="flex items-start gap-4 px-5 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{e.name}</span>
                  {e.muscle_group ? <Badge>{e.muscle_group}</Badge> : null}
                  <Badge tone={difficultyTone[e.difficulty]}>{e.difficulty}</Badge>
                  {!e.is_global ? <Badge tone="warn">private</Badge> : null}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {e.equipment ?? 'No equipment'}
                  {e.coaching_cues ? ` — ${e.coaching_cues}` : ''}
                </span>
              </span>

              <form action={deleteExercise}>
                <input type="hidden" name="id" value={e.id} />
                <button
                  type="submit"
                  aria-label={`Delete ${e.name}`}
                  title={`Delete ${e.name}`}
                  onClick={(ev) => {
                    // The database refuses if a programme still prescribes it,
                    // so this asks about removing it from the library only.
                    if (!window.confirm(`Remove ${e.name} from the library?`)) ev.preventDefault();
                  }}
                  className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 size={15} />
                </button>
              </form>
            </li>
          ))}

          {filtered.length === 0 ? (
            <li className="px-5 py-10 text-center text-sm text-muted-foreground">
              Nothing matches that search.
            </li>
          ) : null}
        </ul>
      </Card>
    </div>
  );
}
