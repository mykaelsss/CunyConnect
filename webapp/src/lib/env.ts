/**
 * The public settings the web app reads at build time. Next inlines NEXT_PUBLIC_ values only when they are
 * written out in full like this, so they cannot be read through a variable name.
 */
function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`${name} must be set. Copy webapp/.env.example to webapp/.env.local.`);
  }
  return value;
}

export const supabaseUrl = required('NEXT_PUBLIC_SUPABASE_URL', process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabasePublishableKey = required(
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
export const streamApiKey = required('NEXT_PUBLIC_STREAM_API_KEY', process.env.NEXT_PUBLIC_STREAM_API_KEY);

/** Whether the app talks to local Supabase in Docker, which has the seeded test Students, rather than a hosted project. */
export const isLocalSupabase = /^https?:\/\/(127\.0\.0\.1|localhost)(?=[:/]|$)/.test(supabaseUrl);
