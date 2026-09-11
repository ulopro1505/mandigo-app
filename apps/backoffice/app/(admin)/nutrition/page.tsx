import { Plus, Salad, Trash2 } from 'lucide-react';
import Link from 'next/link';

import { Badge, Card, EmptyState, PageHeader, SectionHeader, buttonClass } from '@/components/ui';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { deleteDietPlan } from '@/lib/actions';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { DietPlan, Profile } from '@/lib/types';

export default async function NutritionPage() {
  await requireAdmin();
  const supabase = await createClient();

  const [{ data: plans }, { data: members }] = await Promise.all([
    supabase.from('diet_plans').select('*').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name, email'),
  ]);

  const rows = (plans ?? []) as DietPlan[];
  const nameById = new Map(
    ((members ?? []) as Profile[]).map((m) => [m.id, m.full_name ?? m.email ?? 'Member']),
  );

  const live = rows.filter((p) => p.is_active);
  const past = rows.filter((p) => !p.is_active);

  function PlanCard({ plan }: { plan: DietPlan }) {
    return (
      <Card className="flex h-full flex-col transition hover:border-brand/40">
        {/* The delete form has to sit outside the link -- a <form> nested in an
            <a> is invalid HTML and browsers recover from it unpredictably. */}
        <Link href={`/nutrition/${plan.id}`} className="flex-1">
          <div className="flex items-center gap-2">
            {plan.is_active ? <Badge tone="good">current</Badge> : <Badge>archived</Badge>}
            <span className="truncate text-xs text-muted-foreground">
              {nameById.get(plan.user_id) ?? 'Member'}
            </span>
          </div>

          <p className="mt-2.5 font-semibold">{plan.title}</p>

          {plan.calories ? (
            <p className="tabular mt-1 text-sm text-muted-foreground">
              {plan.calories} kcal · P{plan.protein_g ?? '—'} · C{plan.carbs_g ?? '—'} · F
              {plan.fats_g ?? '—'}
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">No macro targets set</p>
          )}

          <p className="mt-3 line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground">
            {plan.body || 'Empty plan.'}
          </p>
        </Link>

        <div className="mt-3 flex justify-end border-t border-border pt-2">
          <form action={deleteDietPlan}>
            <input type="hidden" name="id" value={plan.id} />
            <ConfirmSubmit
              label={`Delete ${plan.title}`}
              message={`Delete "${plan.title}"? This cannot be undone.`}
              className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 size={15} />
            </ConfirmSubmit>
          </form>
        </div>
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        title="Nutrition"
        subtitle="Write a diet plan and assign it. One plan is current per member."
        icon={<Salad size={20} />}
        action={
          <Link href="/nutrition/new" className={buttonClass('primary')}>
            <Plus size={16} />
            New diet plan
          </Link>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          title="No diet plans yet"
          message="Write one for a member and it appears in their app straight away."
          action={
            <Link href="/nutrition/new" className={buttonClass('primary')}>
              <Plus size={16} />
              New diet plan
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          <section>
            <SectionHeader title="Current plans" count={live.length} />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {live.map((p) => (
                <PlanCard key={p.id} plan={p} />
              ))}
            </div>
          </section>

          {past.length > 0 ? (
            <section>
              <SectionHeader title="History" count={past.length} />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {past.map((p) => (
                  <PlanCard key={p.id} plan={p} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
