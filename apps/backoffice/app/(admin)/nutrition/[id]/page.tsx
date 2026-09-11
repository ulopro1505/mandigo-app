import { ArrowLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { DietPlanForm } from '@/components/diet-plan-form';
import { ConfirmSubmit } from '@/components/confirm-submit';
import { PageHeader, buttonClass } from '@/components/ui';
import { deleteDietPlan } from '@/lib/actions';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { DietPlan, Profile } from '@/lib/types';

export default async function DietPlanPage({ params }: PageProps<'/nutrition/[id]'>) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: plan }, { data: members }] = await Promise.all([
    supabase.from('diet_plans').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('profiles')
      .select('*')
      .eq('role', 'member')
      .order('full_name', { nullsFirst: false }),
  ]);

  if (!plan) notFound();

  return (
    <>
      <Link
        href="/nutrition"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft size={15} />
        Nutrition
      </Link>

      <PageHeader
        title={(plan as DietPlan).title}
        subtitle="The member sees this text exactly as you write it."
        action={
          <form action={deleteDietPlan}>
            <input type="hidden" name="id" value={id} />
            <ConfirmSubmit
              label="Delete this plan"
              message="Delete this plan? This cannot be undone."
              className={buttonClass('outline')}
            >
              <Trash2 size={15} />
              Delete
            </ConfirmSubmit>
          </form>
        }
      />

      <DietPlanForm members={(members ?? []) as Profile[]} plan={plan as DietPlan} />
    </>
  );
}
