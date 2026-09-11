import { Users } from 'lucide-react';
import Link from 'next/link';

import { Badge, Card, EmptyState, PageHeader } from '@/components/ui';
import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/lib/types';

export default async function MembersPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  const members = (data ?? []) as Profile[];

  return (
    <>
      <PageHeader
        title="Members"
        subtitle="Everyone with a Mandigo account. New members appear the moment they sign up."
        icon={<Users size={20} />}
      />

      {members.length === 0 ? (
        <EmptyState
          title="No members yet"
          message="Sign up from the mobile app to create the first account."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-border">
            {members.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/members/${m.id}`}
                  className="flex items-center gap-4 px-5 py-4 transition hover:bg-secondary"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">
                    {(m.full_name ?? m.email).charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {m.full_name ?? m.email}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{m.email}</span>
                  </span>
                  {m.role === 'admin' ? <Badge tone="brand">coach</Badge> : null}
                  <Badge tone={m.status === 'active' ? 'good' : 'bad'}>{m.status}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
