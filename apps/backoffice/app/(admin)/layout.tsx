import { Dumbbell, LayoutGrid, ListChecks, LogOut, Salad, Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { MobileNav } from '@/components/mobile-nav';
import { NavLink } from '@/components/nav-link';
import { signOut } from '@/lib/actions';
import { requireAdmin } from '@/lib/auth';
import type { Profile } from '@/lib/types';

const modules = [
  { href: '/dashboard', label: 'Dashboard', icon: <LayoutGrid size={17} /> },
  { href: '/members', label: 'Members', icon: <Users size={17} /> },
  { href: '/programs', label: 'Programmes', icon: <Dumbbell size={17} /> },
  { href: '/nutrition', label: 'Nutrition', icon: <Salad size={17} /> },
  { href: '/library', label: 'Exercise library', icon: <ListChecks size={17} /> },
] as const;

/* The sidebar's contents, rendered twice: once as the static desktop column and
   once inside the mobile drawer. Sharing it is what stops the two drifting --
   a module added to one and forgotten in the other is invisible until someone
   goes looking for it on a phone. */
function SidebarContents({ admin }: { admin: Profile }) {
  const initial = (admin.full_name ?? admin.email ?? 'A').trim().charAt(0).toUpperCase();

  return (
    <>
      <Link href="/dashboard" className="mb-9 flex items-center gap-3 px-2 pt-2">
        <span className="flex size-9 items-center justify-center rounded-xl bg-brand text-base font-extrabold text-brand-foreground">
          M
        </span>
        <span className="leading-tight">
          <span className="block text-lg font-extrabold tracking-tight">Mandigo</span>
          <span className="block text-xs font-medium text-muted-foreground">Coach</span>
        </span>
      </Link>

      <nav className="flex flex-col gap-1">
        {modules.map((m) => (
          <NavLink key={m.href} href={m.href} icon={m.icon}>
            {m.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-sm font-bold">
          {initial}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-bold">{admin.full_name ?? 'Coach'}</span>
          <span className="block truncate text-xs text-muted-foreground">{admin.email}</span>
        </span>
        <form action={signOut}>
          <button
            type="submit"
            aria-label="Sign out"
            title="Sign out"
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <LogOut size={16} />
          </button>
        </form>
      </div>
    </>
  );
}

export default async function AdminLayout({ children }: LayoutProps<'/'>) {
  const admin = await requireAdmin();
  const sidebar: ReactNode = <SidebarContents admin={admin} />;

  return (
    <div className="flex flex-1">
      {/* Below md the column would take two thirds of a phone screen, so it is
          replaced by the drawer in the header. */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-4 py-5 md:flex">
        {sidebar}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Only a phone needs a header: it is where the drawer opens from. On a
            desktop the sidebar already carries the brand and the navigation. */}
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur md:hidden">
          <MobileNav>{sidebar}</MobileNav>
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-brand text-xs font-extrabold text-brand-foreground">
              M
            </span>
            <span className="font-extrabold tracking-tight">Mandigo</span>
          </Link>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10 xl:px-12">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
