export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* Deliberately unprefixed. Next inlines NEXT_PUBLIC_ variables into the client
   bundle, and this key bypasses every row level security policy -- it must stay
   on the server. Optional: everything except changing another account's email
   or password works without it, so a deployment that has not set it still runs.
   See lib/supabase/admin.ts. */
export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error(
    'Missing Supabase credentials. Copy .env.example to .env.local and fill in ' +
      'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, then restart `npm run dev`.',
  );
}
