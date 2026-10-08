'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Field, buttonClass, inputClass } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }

    // The admin check lives in the (admin) layout, so a member who signs in here
    // lands on a "not an admin" screen rather than getting in.
    router.replace('/dashboard');
    router.refresh();
  }

  return (
    <main className="grid flex-1 lg:grid-cols-2">
      {/* Brand panel, as on the member app's sign-in. Hidden on a phone, where
          it would push the form below the fold. */}
      <section className="hidden flex-col justify-between bg-brand p-12 text-brand-foreground lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-foreground text-lg font-extrabold text-brand">
            M
          </span>
          <span className="text-lg font-extrabold tracking-tight">Mandigo Coach</span>
        </div>
        <div className="max-w-lg">
          <p className="text-6xl font-extrabold leading-[0.95] tracking-tighter">
            Build the plan.
            <br />
            Watch it land.
          </p>
          <p className="mt-6 text-lg font-medium leading-relaxed opacity-75">
            Programmes, diet plans and progress for every member, in one place. They tick it off;
            you see it the moment they do.
          </p>
        </div>
        <p className="text-xs font-semibold opacity-60">admin.mandigo.fit</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <form onSubmit={onSubmit} className="w-full max-w-sm">
          <div className="mb-10">
            <span className="mb-8 flex size-12 items-center justify-center rounded-2xl bg-brand text-xl font-extrabold text-brand-foreground lg:hidden">
              M
            </span>
            <h1 className="text-4xl font-extrabold tracking-tight">Welcome back</h1>
            <p className="mt-2 text-sm text-muted-foreground">Sign in with your coach account.</p>
          </div>

          <div className="space-y-4">
            <Field label="Email">
              <input
                className={inputClass}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>
            <Field label="Password">
              <input
                className={inputClass}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
          </div>

          {error ? (
            <p className="mt-4 rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={busy} className={`${buttonClass('primary')} mt-6 w-full py-3`}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}
