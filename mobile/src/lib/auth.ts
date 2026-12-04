import { isAuthApiError } from '@supabase/supabase-js';

import { supabase } from './supabase';

/**
 * Emails a 6-digit sign-in code.
 *
 * A new Student's Home Campus travels with the request and is stored on them once they verify the code.
 * A returning Student already has one, so the Campus is ignored for them.
 * The server rejects emails outside cuny.edu, and new Students without a Home Campus,
 * with a message written for the Student, so that message is shown as is.
 */
export async function sendSignInCode(email: string, homeCampusId: string | undefined) {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, data: homeCampusId ? { home_campus_id: homeCampusId } : {} },
  });
  if (error) {
    throw new Error(error.message);
  }
}

/** Signs in with the code from the email. On success the session listener takes the Student onwards. */
export async function verifySignInCode(email: string, code: string) {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
  if (error) {
    throw new Error(
      isAuthApiError(error) && error.code === 'otp_expired'
        ? 'That code is wrong or has expired. Check it, or send yourself a new one.'
        : error.message,
    );
  }
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}
