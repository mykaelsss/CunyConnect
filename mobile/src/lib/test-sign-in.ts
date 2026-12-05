import { signInWithPassword } from '@cuny-connect/shared/auth';

import { supabase } from './supabase';

/**
 * Whether to offer signing in as the test Student from supabase/seed.sql, to try the app without signing up.
 * Always in development builds. In release builds only when EXPO_PUBLIC_TEST_SIGN_IN=true in mobile/.env,
 * for builds installed on our own phones; leave it off for anything shared, since the password then ships in the app.
 */
export const canSignInAsTestStudent = __DEV__ || process.env.EXPO_PUBLIC_TEST_SIGN_IN === 'true';

/** Signs in as Test Student (other.student@stu-mail.bmcc.cuny.edu), who has a profile on BMCC. */
export async function signInAsTestStudent() {
  if (!canSignInAsTestStudent) {
    throw new Error('Test sign-in is turned off in this build.');
  }
  // The password every seeded Student has (see supabase/seed.sql and the prod seed).
  await signInWithPassword(supabase, 'other.student@stu-mail.bmcc.cuny.edu', 'cuny-connect-local');
}
