'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

/* The choice lives in localStorage and is applied by the inline script in
   app/layout.tsx before first paint. This component only has to keep the
   button's icon in sync and write the new preference. */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('mandigo-theme', next ? 'dark' : 'light');
    } catch {
      // Private browsing can refuse writes. The toggle still works for this
      // page load; it just will not be remembered.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="flex size-9 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-secondary hover:text-foreground"
    >
      {dark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
