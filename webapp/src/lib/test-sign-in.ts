import { signInWithPassword } from '@cuny-connect/shared/auth';

import { isLocalSupabase } from '@/lib/env';
import { supabase } from '@/lib/supabase/browser';

/**
 * Whether to offer signing in as the test Student from supabase/seed.sql, to try the app without signing up.
 * Only against local Supabase, which is the only place that Student and password exist.
 */
export const canSignInAsTestStudent = isLocalSupabase;

/** Signs in as Test Student (other.student@stu-mail.bmcc.cuny.edu), who has a profile on BMCC. */
export async function signInAsTestStudent() {
  if (!canSignInAsTestStudent) {
    throw new Error('Test sign-in only works against local Supabase.');
  }
  // The password every seeded Student has (see supabase/seed.sql).
  await signInWithPassword(supabase, 'other.student@stu-mail.bmcc.cuny.edu', 'cuny-connect-local');
}
