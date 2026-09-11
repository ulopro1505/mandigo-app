import { ArrowLeft, Copy, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ProgramBuilder } from '@/components/program-builder';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { Card, Field, PageHeader, buttonClass, inputClass } from '@/components/ui';
import { assignProgram, deleteProgram } from '@/lib/actions';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Exercise, Profile, Workout, WorkoutExercise } from '@/lib/types';

export default async function ProgramPage({ params }: PageProps<'/programs/[id]'>) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: program }, { data: rows }, { data: library }, { data: members }] =
    await Promise.all([
      supabase.from('workouts').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('workout_exercises')
        .select('*, exercise:exercises(*)')
        .eq('workout_id', id)
        .order('position'),
      supabase.from('exercises').select('*').order('name'),
      supabase.from('profiles').select('*').order('full_name', { nullsFirst: false }),
    ]);

  if (!program) notFound();

  return (
    <>
      <Link
        href="/programs"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft size={15} />
        Programmes
      </Link>

      <PageHeader
        title={(program as Workout).name}
        subtitle="Changes replace the whole exercise list when you save."
        action={
          <form action={deleteProgram}>
            <input type="hidden" name="id" value={id} />
            <ConfirmSubmit
              label="Delete this programme"
              message="Delete this programme? Its exercises go with it, and this cannot be undone."
              className={buttonClass('outline')}
            >
              <Trash2 size={15} />
              Delete
            </ConfirmSubmit>
          </form>
        }
      />

      {/* Only templates offer this. An already-assigned programme belongs to one
          member, and handing the same object to a second one would mean edits
          for one silently rewriting the other's sets. */}
      {(program as Workout).is_template ? (
        <Card className="mb-5">
          <h2 className="mb-1 font-semibold">Give this to a member</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Copies the programme and its exercises onto that member. Editing their
            copy afterwards leaves this template untouched.
          </p>
          <form action={assignProgram} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="program_id" value={id} />
            <div className="min-w-56 flex-1">
              <Field label="Member">
                <select name="user_id" required defaultValue="" className={inputClass}>
                  <option value="">Pick a member...</option>
                  {((members ?? []) as Profile[]).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name ?? m.email}
                      {m.role === 'admin' ? ' (coach)' : ''}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <button type="submit" className={buttonClass('secondary')}>
              <Copy size={15} />
              Copy to member
            </button>
          </form>
        </Card>
      ) : null}

      <ProgramBuilder
        library={(library ?? []) as Exercise[]}
        members={(members ?? []) as Profile[]}
        program={program as Workout}
        programExercises={(rows ?? []) as (WorkoutExercise & { exercise: Exercise })[]}
      />
    </>
  );
}
