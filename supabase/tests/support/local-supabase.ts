import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { inject } from 'vitest';

export type LocalSupabase = {
  url: string;
  /** The same public key the app ships with (EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY). */
  publishableKey: string;
  /** Mailpit, which catches every email local Supabase sends. */
  mailpitUrl: string;
  serviceRoleKey: string;
};

declare module 'vitest' {
  export interface ProvidedContext {
    localSupabase: LocalSupabase;
  }
}

/** The pre-verified Hunter Student that `seed.sql` creates for tests. */
export const SEEDED_STUDENT_EMAIL = 'test.student@stu-mail.hunter.cuny.edu';
export const SEEDED_STUDENT_ID = 'a0000000-0000-4000-8000-000000000001';

/** The password `seed.sql` gives every seeded Student. */
export const SEEDED_STUDENT_PASSWORD = 'cuny-connect-local';

/** A second pre-verified Student, on BMCC, for tests about other Students' data. */
export const OTHER_SEEDED_STUDENT_EMAIL = 'other.student@stu-mail.bmcc.cuny.edu';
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
 * A client with the service role key, which bypasses row-level security.
 * The app never has this key: use it only to act as the seed or a server function would.
 */
export function serviceRoleClient(): SupabaseClient {
  const { url, serviceRoleKey } = inject('localSupabase');
  return createClient(url, serviceRoleKey, clientOptions);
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
 * Signs in as a seeded Student with their password, the way the app does,
 * and returns a client acting as them.
 */
export async function signInAsStudent(email: string): Promise<SupabaseClient> {
  const student = signedOutClient();
  const { error } = await student.auth.signInWithPassword({ email, password: SEEDED_STUDENT_PASSWORD });
  if (error) {
    throw new Error(`Could not sign in as ${email}: ${error.message}. Is it a Student in supabase/seed.sql?`);
  }
  return student;
}

/**
 * Signs up a brand-new Hunter Student the way the app does (emailed code, then verify)
 * and returns their email and a client acting as them, before they have set a password.
 * Use it for tests that change a Student's account, so the seeded Students stay as `seed.sql` made them.
 */
export async function signUpNewStudent(): Promise<{ email: string; client: SupabaseClient }> {
  const email = `new.student.${Date.now()}.${Math.floor(Math.random() * 1e6)}@hunter.cuny.edu`;
  const client = signedOutClient();
  const { error: sendError } = await client.auth.signInWithOtp({
    email,
    options: { data: { home_campus_id: await campusId('HTR') } },
  });
  if (sendError) {
    throw new Error(`Could not send a sign-up code to ${email}: ${sendError.message}`);
  }
  const { error: verifyError } = await client.auth.verifyOtp({
    email,
    token: await readEmailedCode(email),
    type: 'email',
  });
  if (verifyError) {
    throw new Error(`Could not verify the sign-up code for ${email}: ${verifyError.message}`);
  }
  return { email, client };
}
