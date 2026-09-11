import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { ProgramBuilder } from '@/components/program-builder';
import { PageHeader } from '@/components/ui';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { Exercise, Profile } from '@/lib/types';

export default async function NewProgramPage({ searchParams }: PageProps<'/programs/new'>) {
  await requireAdmin();
  const supabase = await createClient();
  // Set when the coach arrives from a member page, so the member is preselected.
  const { member } = await searchParams;

  const [{ data: library }, { data: members }] = await Promise.all([
    supabase.from('exercises').select('*').order('name'),
    supabase
      .from('profiles')
      .select('*')
      .eq('role', 'member')
      .order('full_name', { nullsFirst: false }),
  ]);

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
        title="New programme"
        subtitle="Name it, pick the exercises, set the sets and reps, then assign it."
      />

      <ProgramBuilder
        library={(library ?? []) as Exercise[]}
        members={(members ?? []) as Profile[]}
        defaultMemberId={typeof member === 'string' ? member : undefined}
      />
    </>
  );
}
