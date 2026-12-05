import { isAuthApiError } from '@supabase/supabase-js';
import { uuid } from 'expo';

import { supabase } from './supabase';

/** The shortest password the server accepts (minimum_password_length in supabase/config.jsonc). */
export const PASSWORD_MIN_LENGTH = 8;

/**
 * Why a Student asks for a 6-digit code by email:
 * to sign up (proving they own a CUNY inbox), to sign in without their password, or to reset a forgotten one.
 */
export type CodeRequest = { purpose: 'signUp' | 'signIn' | 'resetPassword'; email: string };

/** Starts email confirmation for a new account and detects a repeated signup without sending a sign-in code. */
export async function startSignUp(email: string, homeCampusId: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    // Supabase requires a password for signup. Students choose theirs after proving they own the email.
    password: `Aa1!${uuid.v4()}`,
    options: { data: { home_campus_id: homeCampusId } },
  });
  if (isAuthApiError(error) && (error.code === 'user_already_exists' || error.code === 'email_exists')) {
    return 'existingAccount';
  }
  if (error) {
    throw new Error(error.message);
  }
  // With signup confirmation enabled, Supabase can return a synthetic user with no identities.
  return data.user?.identities?.length === 0 ? 'existingAccount' : 'codeSent';
}

/**
 * Emails a 6-digit code.
 *
 * For signup this only resends the confirmation code from startSignUp.
 * A reset request for an email with no account sends nothing and reports no error, so nobody can probe for accounts that way.
 */
export async function sendCode(request: CodeRequest) {
  const email = request.email.trim();
  switch (request.purpose) {
    case 'signUp': {
      const { error } = await supabase.auth.resend({ type: 'signup', email });
      if (error) {
        throw new Error(error.message);
      }
      return;
    }
    case 'signIn': {
      const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
      if (error) {
        throw new Error(
          isAuthApiError(error) && error.code === 'otp_disabled'
            ? 'No Student has signed up with that email yet. Go back and sign up first.'
            : error.message,
        );
      }
      return;
    }
    case 'resetPassword': {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) {
        throw new Error(error.message);
      }
      return;
    }
  }
}

/**
 * Checks the code from the email. On success the Student is signed in and the session takes them onwards:
 * to create a password if they have none, to choose a new one if they are resetting it, or into the app.
 */
export async function verifyCode(request: CodeRequest, code: string) {
  const { error } = await supabase.auth.verifyOtp({
    email: request.email.trim(),
    token: code,
    type: request.purpose === 'resetPassword' ? 'recovery' : 'email',
  });
  if (error) {
    throw new Error(
      isAuthApiError(error) && error.code === 'otp_expired'
        ? 'That code is wrong or has expired. Check it, or send yourself a new one.'
        : error.message,
    );
  }
}

export async function signInWithPassword(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    throw new Error(
      isAuthApiError(error) && error.code === 'invalid_credentials'
        ? 'That email and password do not match. Check them, or sign in with a code instead.'
        : error.message,
    );
  }
}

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
  await signInWithPassword('other.student@stu-mail.bmcc.cuny.edu', 'cuny-connect-local');
}

/** Sets the signed-in Student's password, whether they are creating their first one or resetting a forgotten one. */
export async function setPassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Whether the signed-in Student has chosen a password.
 * A new Student signs up with a code and has none until they create one.
 */
export async function hasPassword(): Promise<boolean> {
  const { data, error } = await supabase.rpc('has_password');
  if (error) {
    throw error;
  }
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}
