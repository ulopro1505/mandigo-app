import { Clock, Dumbbell, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';

import { Badge, Card, EmptyState, PageHeader, SectionHeader, buttonClass } from '@/components/ui';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { deleteProgram } from '@/lib/actions';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Profile, Workout } from '@/lib/types';
import { WEEKDAY_SHORT, shortDate } from '@/lib/weekdays';

type Row = Workout & {
  workout_exercises: { count: number }[];
};

const typeTone = {
  hypertrophy: 'brand',
  strength: 'blue',
  endurance: 'good',
  conditioning: 'warn',
  mobility: 'neutral',
  recovery: 'good',
} as const;

function ProgramCard({ program, ownerName }: { program: Row; ownerName?: string }) {
  const count = program.workout_exercises[0]?.count ?? 0;

  return (
    <Card className="flex h-full flex-col transition hover:border-brand/40">
      {/* Link and form are siblings: a <form> nested inside an <a> is invalid
          HTML, and browsers recover from it unpredictably. */}
      <Link href={`/programs/${program.id}`} className="flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={typeTone[program.type] ?? 'neutral'}>{program.type}</Badge>
          <Badge>{program.difficulty}</Badge>
          {program.duration_minutes ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock size={12} />
              {program.duration_minutes} min
            </span>
          ) : null}
        </div>

        <p className="mt-2.5 font-semibold">{program.name}</p>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">
          {program.target_muscles.length > 0
            ? program.target_muscles.join(' · ')
            : 'No muscle groups yet'}
        </p>
      </Link>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
        <span className="tabular text-xs text-muted-foreground">
          {count} {count === 1 ? 'exercise' : 'exercises'}
        </span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {program.day_of_week ? (
            <Badge tone="blue">Every {WEEKDAY_SHORT[program.day_of_week]}</Badge>
          ) : null}
          {program.scheduled_date ? (
            <Badge tone="blue">{shortDate(program.scheduled_date)}</Badge>
          ) : null}
          {ownerName ?? 'Template'}

          <form action={deleteProgram}>
            <input type="hidden" name="id" value={program.id} />
            <ConfirmSubmit
              label={`Delete ${program.name}`}
              message={`Delete "${program.name}"? Its exercises go with it, and this cannot be undone.`}
              className="rounded-lg p-1 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 size={14} />
            </ConfirmSubmit>
          </form>
        </span>
      </div>
    </Card>
  );
}

export default async function ProgramsPage() {
  await requireAdmin();
  const supabase = await createClient();

  const [{ data: programs }, { data: members }] = await Promise.all([
    supabase
      .from('workouts')
      .select('*, workout_exercises(count)')
      .order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name, email'),
  ]);

  const rows = (programs ?? []) as Row[];
  const nameById = new Map(
    ((members ?? []) as Profile[]).map((m) => [m.id, m.full_name ?? m.email ?? 'Member']),
  );

  const templates = rows.filter((p) => p.user_id === null);
  const assigned = rows.filter((p) => p.user_id !== null);

  return (
    <>
      <PageHeader
        title="Programmes"
        subtitle="Build a workout from the exercise library, then assign it to a member."
        icon={<Dumbbell size={20} />}
        action={
          <Link href="/programs/new" className={buttonClass('primary')}>
            <Plus size={16} />
            New programme
          </Link>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          title="No programmes yet"
          message="Create your first one, pick the exercises, and assign it to a member."
          action={
            <Link href="/programs/new" className={buttonClass('primary')}>
              <Plus size={16} />
              New programme
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          <section>
            <SectionHeader title="Assigned to members" count={assigned.length} />
            {assigned.length === 0 ? (
              <Card className="py-8 text-center text-sm text-muted-foreground">
                Nothing assigned yet. Open a template and pick a member to give it to.
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {assigned.map((p) => (
                  <ProgramCard
                    key={p.id}
                    program={p}
                    ownerName={nameById.get(p.user_id!) ?? 'Member'}
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <SectionHeader title="Templates" count={templates.length} />
            {templates.length === 0 ? (
              <Card className="py-8 text-center text-sm text-muted-foreground">
                No reusable templates yet.
              </Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {templates.map((p) => (
                  <ProgramCard key={p.id} program={p} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
