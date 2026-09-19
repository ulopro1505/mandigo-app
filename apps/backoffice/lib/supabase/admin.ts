import 'server-only';

import { createClient } from '@supabase/supabase-js';

import { SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL } from '../env';

/**
 * A Supabase client holding the service_role key, which bypasses every row
 * level security policy.
 *
 * It exists for one reason: changing another account's email or password goes
 * through Supabase's admin API, and there is no other way to do it. Nothing
 * else should use it -- a normal query belongs on the session client in
 * ./server.ts, where RLS still applies and a mistake is contained.
 *
 * `import 'server-only'` turns any attempt to pull this into a client component
 * into a build error rather than a key shipped to every browser. The env var
 * has no NEXT_PUBLIC_ prefix for the same reason: Next only inlines prefixed
 * variables into the client bundle.
 *
 * Every caller must have already established that the request comes from an
 * admin, via requireAdmin(). This client will not do it for them.
 */
export function createAdminClient() {
  if (!SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is not set, so account credentials cannot be ' +
        'changed. Add it to .env.local (local) or /srv/mandigo/backoffice.env ' +
        '(server) from Supabase -> Project Settings -> API Keys -> service_role.',
    );
  }

  return createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
