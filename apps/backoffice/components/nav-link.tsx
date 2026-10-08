'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export function NavLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // startsWith so /members/<id> keeps the Members row lit.
  const active = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
        active
          ? 'bg-sidebar-accent text-sidebar-foreground'
          : 'text-muted-foreground hover:bg-card hover:text-sidebar-foreground'
      }`}
    >
      {/* Icons draw in currentColor, so the active one picks up the accent. */}
      <span className={active ? 'text-brand' : ''}>{icon}</span>
      {children}
    </Link>
  );
}
