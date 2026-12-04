import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { inject } from 'vitest';

export type LocalSupabase = {
  url: string;
  /** The same public key the app ships with (EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY). */
  publishableKey: string;
  serviceRoleKey: string;
};

declare module 'vitest' {
  export interface ProvidedContext {
    localSupabase: LocalSupabase;
  }
}

/** The pre-verified Student that `seed.sql` creates for tests. */
export const SEEDED_STUDENT_EMAIL = 'test.student@hunter.cuny.edu';

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

/** A client with only the publishable key, as the app has before a Student signs in. */
export function signedOutClient(): SupabaseClient {
  const { url, publishableKey } = inject('localSupabase');
  return createClient(url, publishableKey, clientOptions);
}

/**
 * A client with the service role key, which bypasses row-level security.
 * The app never has this key: use it only to act as the seed or a server function would.
 */
export function serviceRoleClient(): SupabaseClient {
  const { url, serviceRoleKey } = inject('localSupabase');
  return createClient(url, serviceRoleKey, clientOptions);
}

/**
 * Signs in as an existing Student and returns a client acting as them.
 *
 * The 6-digit email code is minted with the admin API instead of read from an inbox,
 * then verified with the same `verifyOtp` call the app makes,
 * so everything after sign-in goes through the backend exactly as the app's requests do.
 */
export async function signInAsStudent(email: string): Promise<SupabaseClient> {
  const admin = serviceRoleClient();

  // generateLink silently creates a user for an unknown email, so check the Student was seeded first.
  const { data: existing, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) {
    throw new Error(`Could not list Students: ${listError.message}`);
  }
  if (!existing.users.some((user) => user.email === email)) {
    throw new Error(`${email} is not a seeded Student. Add them to supabase/seed.sql.`);
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (linkError) {
    throw new Error(`Could not mint a sign-in code for ${email}: ${linkError.message}`);
  }

  const student = signedOutClient();
  const { error: verifyError } = await student.auth.verifyOtp({
    email,
    token: link.properties.email_otp,
    type: 'email',
  });
  if (verifyError) {
    throw new Error(`Could not sign in as ${email}: ${verifyError.message}`);
  }
  return student;
}
