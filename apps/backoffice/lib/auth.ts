import { redirect } from 'next/navigation';

import type { Profile } from './types';
import { createClient } from './supabase/server';

/** Every admin page goes through here. Returns the signed-in admin's profile, or
 *  bounces to /login. RLS enforces the same rule server-side, so this is UX, not
 *  the security boundary. */
export async function requireAdmin(): Promise<Profile> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', auth.user.id)
    .single();

  if (!profile || profile.role !== 'admin') redirect('/not-admin');

  return profile as Profile;
}
