import { Dumbbell, LayoutGrid, ListChecks, LogOut, Salad, Users } from 'lucide-react';
import Link from 'next/link';

import { NavLink } from '@/components/nav-link';
import { ThemeToggle } from '@/components/theme-toggle';
import { signOut } from '@/lib/actions';
import { requireAdmin } from '@/lib/auth';

const modules = [
  { href: '/dashboard', label: 'Dashboard', icon: <LayoutGrid size={17} /> },
  { href: '/members', label: 'Members', icon: <Users size={17} /> },
  { href: '/programs', label: 'Programmes', icon: <Dumbbell size={17} /> },
  { href: '/nutrition', label: 'Nutrition', icon: <Salad size={17} /> },
  { href: '/library', label: 'Exercise library', icon: <ListChecks size={17} /> },
] as const;

export default async function AdminLayout({ children }: LayoutProps<'/'>) {
  const admin = await requireAdmin();
  const initial = (admin.full_name ?? admin.email ?? 'A').trim().charAt(0).toUpperCase();

  return (
    <div className="flex flex-1">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4">
        <Link href="/dashboard" className="mb-7 flex items-center gap-2.5 px-2 pt-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-brand text-sm font-bold text-brand-foreground">
            M
          </span>
          <span className="leading-tight">
            <span className="block font-semibold tracking-tight">Mandigo</span>
            <span className="block text-xs text-muted-foreground">Coach panel</span>
          </span>
        </Link>

        <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">Modules</p>
        <nav className="flex flex-col gap-0.5">
          {modules.map((m) => (
            <NavLink key={m.href} href={m.href} icon={m.icon}>
              {m.label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-2.5 rounded-xl px-2 py-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-brand-foreground">
            {initial}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-medium">{admin.full_name ?? 'Coach'}</span>
            <span className="block truncate text-xs text-muted-foreground">{admin.email}</span>
          </span>
          <form action={signOut}>
            <button
              type="submit"
              aria-label="Sign out"
              className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-end border-b border-border bg-background/80 px-6 backdrop-blur">
          <ThemeToggle />
        </header>
        <main className="min-w-0 flex-1 px-6 py-8 xl:px-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
