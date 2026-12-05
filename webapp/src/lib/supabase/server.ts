import 'server-only';

import type { CunyClient } from '@cuny-connect/shared/client';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { supabasePublishableKey, supabaseUrl } from '@/lib/env';

/**
 * A Supabase client for one server request, signed in as the Student whose session cookie came with it
 * (or anonymous). Make a new one for each request so one request never acts with another Student's session.
 */
export async function createServerSupabase(): Promise<CunyClient> {
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        // Server components cannot set cookies. The proxy refreshes the session before they render, so this
        // only matters for route handlers and server actions, where it works.
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {}
      },
    },
  });
}
