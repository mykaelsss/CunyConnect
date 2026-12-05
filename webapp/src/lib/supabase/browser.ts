import type { CunyClient } from '@cuny-connect/shared/client';
import { createBrowserClient } from '@supabase/ssr';

import { supabasePublishableKey, supabaseUrl } from '@/lib/env';

/**
 * The browser's one Supabase client, signed in as the Student using this browser.
 * The session lives in cookies, so the proxy and server-rendered pages see the same Student.
 */
export const supabase: CunyClient = createBrowserClient(supabaseUrl, supabasePublishableKey);
