import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from './database.types';

/**
 * The Supabase client every shared function takes as its first argument, signed in as the Student it acts for.
 * The mobile app passes its one client; the web app passes its browser client, or a per-request server client in
 * server components, so one request can never act with another Student's session.
 */
export type CunyClient = SupabaseClient<Database>;
