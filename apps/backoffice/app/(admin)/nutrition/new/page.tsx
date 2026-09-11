import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { DietPlanForm } from '@/components/diet-plan-form';
import { PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/lib/types';

export default async function NewDietPlanPage({ searchParams }: PageProps<'/nutrition/new'>) {
  await requireAdmin();
  const supabase = await createClient();
  // Set when the coach arrives from a member page, so the member is preselected.
  const { member } = await searchParams;

  const { data: members } = await supabase
    .from('profiles')
    .select('*')
    .eq('role', 'member')
    .order('full_name', { nullsFirst: false });

  return (
    <>
      <Link
        href="/nutrition"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft size={15} />
        Nutrition
      </Link>

      <PageHeader title="New diet plan" subtitle="Write it once, assign it to a member." />

      <DietPlanForm
        members={(members ?? []) as Profile[]}
        defaultMemberId={typeof member === 'string' ? member : undefined}
      />
    </>
  );
}
