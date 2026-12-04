import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { inject } from 'vitest';

export type LocalSupabase = {
  url: string;
  /** The same public key the app ships with (EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY). */
  publishableKey: string;
  serviceRoleKey: string;
  /** Mailpit, which catches every email local Supabase sends. */
  mailpitUrl: string;
};

declare module 'vitest' {
  export interface ProvidedContext {
    localSupabase: LocalSupabase;
  }
}

/** The pre-verified Hunter Student that `seed.sql` creates for tests. */
export const SEEDED_STUDENT_EMAIL = 'test.student@hunter.cuny.edu';
export const SEEDED_STUDENT_ID = 'a0000000-0000-4000-8000-000000000001';

/** A second pre-verified Student, on BMCC, for tests about other Students' data. */
export const OTHER_SEEDED_STUDENT_EMAIL = 'other.student@stu.bmcc.cuny.edu';
export const OTHER_SEEDED_STUDENT_ID = 'a0000000-0000-4000-8000-000000000002';

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

/** A client with only the publishable key, as the app has before a Student signs in. */
export function signedOutClient(): SupabaseClient {
  const { url, publishableKey } = inject('localSupabase');
  return createClient(url, publishableKey, clientOptions);
}

/**
 * Reads the 6-digit sign-in code from the newest email sent to an address,
 * the way a Student would from their inbox. Waits briefly, since emails are sent asynchronously.
 */
export async function readEmailedCode(email: string): Promise<string> {
  const { mailpitUrl } = inject('localSupabase');
  const query = encodeURIComponent(`to:"${email}"`);
  for (let attempt = 0; attempt < 20; attempt++) {
    const search = (await (await fetch(`${mailpitUrl}/api/v1/search?query=${query}`)).json()) as {
      messages: { ID: string }[];
    };
    const newest = search.messages[0];
    if (newest) {
      const message = (await (await fetch(`${mailpitUrl}/api/v1/message/${newest.ID}`)).json()) as {
        Text: string;
      };
      const code = message.Text.match(/\b\d{6}\b/)?.[0];
      if (!code) {
        throw new Error(`The email to ${email} has no 6-digit code:\n${message.Text}`);
      }
      return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email arrived for ${email}.`);
}

/** The id of a seeded Campus, looked up by its short code (such as HTR). */
export async function campusId(shortCode: string): Promise<string> {
  const { data, error } = await signedOutClient()
    .from('campuses')
    .select('id')
    .eq('short_code', shortCode)
    .single();
  if (error) {
    throw new Error(`Could not find the Campus ${shortCode}: ${error.message}`);
  }
  return data.id;
}

/**
 * Signs in as an existing Student and returns a client acting as them.
 *
 * The 6-digit email code is minted with the admin API instead of read from an inbox,
 * then verified with the same `verifyOtp` call the app makes,
 * so everything after sign-in goes through the backend exactly as the app's requests do.
 */
export async function signInAsStudent(email: string): Promise<SupabaseClient> {
  const { url, serviceRoleKey } = inject('localSupabase');
  const admin = createClient(url, serviceRoleKey, clientOptions);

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
