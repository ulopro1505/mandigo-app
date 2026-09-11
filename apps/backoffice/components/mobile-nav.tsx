'use client';

import { Menu, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * The sidebar as a drawer, for screens too narrow to give it 240px permanently.
 * Above `md` this renders nothing at all -- the desktop layout keeps its own
 * static sidebar, untouched.
 *
 * The overlay is portalled to <body> rather than rendered where this component
 * sits. The header it lives in has `backdrop-blur`, and a backdrop-filter -- like
 * transform -- makes an element the containing block for its fixed-position
 * descendants. Rendered in place, `fixed inset-0` resolved against a 56px-tall
 * header instead of the viewport, and the drawer opened inside the header bar.
 */
export function MobileNav({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();

  // There is no document during the server render, so the portal can only be
  // created after mount.
  useEffect(() => {
    setMounted(true);
  }, []);

  // Tapping a link navigates without unmounting this component, so without
  // this the drawer stays open over the page you just asked for.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // A drawer that scrolls the page behind it feels broken on a phone.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const drawer = (
    <div className="fixed inset-0 z-50 md:hidden">
      <button
        type="button"
        aria-label="Close menu"
        onClick={() => setOpen(false)}
        className="absolute inset-0 bg-black/50"
      />

      <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar p-4">
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close menu"
          className="absolute right-3 top-3 flex size-9 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          <X size={18} />
        </button>
        {children}
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        aria-expanded={open}
        className="flex size-9 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-secondary hover:text-foreground md:hidden"
      >
        <Menu size={20} />
      </button>

      {open && mounted ? createPortal(drawer, document.body) : null}
    </>
  );
}
