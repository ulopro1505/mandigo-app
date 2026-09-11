import { Activity, CheckCircle2, Dumbbell, Salad, Users } from 'lucide-react';
import Link from 'next/link';

import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  SectionHeader,
  Stat,
  buttonClass,
} from '@/components/ui';
import { createClient } from '@/lib/supabase/server';
import type { Profile, Task } from '@/lib/types';

/* toISOString() would shift the date backwards for anyone west of UTC, so the
   "today" the coach sees has to be built from local parts. */
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const today = localToday();

  const [members, tasksToday, recent, programs, plans, doneToday] = await Promise.all([
    supabase.from('profiles').select('*').order('created_at', { ascending: false }),
    supabase.from('tasks').select('id, status').eq('scheduled_for', today),
    supabase
      .from('tasks')
      .select('id, title, category, status, user_id, created_at')
      .order('created_at', { ascending: false })
      .limit(8),
    supabase.from('workouts').select('id', { count: 'exact', head: true }).not('user_id', 'is', null),
    supabase.from('diet_plans').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase
      .from('workout_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'completed')
      .eq('scheduled_for', today),
  ]);

  const all = (members.data ?? []) as Profile[];
  const active = all.filter((p) => p.status === 'active');
  const todays = tasksToday.data ?? [];
  const done = todays.filter((t) => t.status === 'completed').length;
  const nameById = new Map(all.map((p) => [p.id, p.full_name ?? p.email]));

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="How the whole roster is doing right now."
        action={
          <Link href="/programs/new" className={buttonClass('primary')}>
            <Dumbbell size={16} />
            New programme
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Members" value={all.length} icon={<Users size={16} />} />
        <Stat
          label="Active"
          value={active.length}
          unit={`of ${all.length}`}
          icon={<CheckCircle2 size={16} />}
        />
        <Stat
          label="Programmes assigned"
          value={programs.count ?? 0}
          icon={<Dumbbell size={16} />}
        />
        <Stat label="Diet plans live" value={plans.count ?? 0} icon={<Salad size={16} />} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Workouts done today"
          value={doneToday.count ?? 0}
          icon={<CheckCircle2 size={16} />}
        />
        <Stat label="Tasks today" value={todays.length} icon={<Activity size={16} />} />
        <Stat
          label="Completed today"
          value={todays.length ? `${Math.round((done / todays.length) * 100)}%` : '—'}
          unit={`${done} of ${todays.length}`}
          icon={<CheckCircle2 size={16} />}
        />
      </div>

      <div className="mt-8">
        <SectionHeader title="Latest activity" icon={<Activity size={16} />} />

        {recent.data?.length ? (
          <Card padded={false}>
            <ul className="divide-y divide-border">
              {(
                recent.data as Pick<
                  Task,
                  'id' | 'title' | 'category' | 'status' | 'user_id' | 'created_at'
                >[]
              ).map((t) => (
                <li key={t.id} className="flex items-center gap-4 px-5 py-3.5">
                  <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                  <Link
                    href={`/members/${t.user_id}`}
                    className="hidden truncate text-sm text-muted-foreground transition hover:text-foreground sm:block"
                  >
                    {nameById.get(t.user_id) ?? 'Unknown'}
                  </Link>
                  <Badge tone={t.status === 'completed' ? 'good' : 'neutral'}>{t.category}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        ) : (
          <EmptyState
            title="Nothing here yet"
            message="Once members sign up on the mobile app and start training, their activity shows up here."
          />
        )}
      </div>
    </>
  );
}
