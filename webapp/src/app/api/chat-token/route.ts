import { FunctionsHttpError } from '@supabase/supabase-js';

import { createServerSupabase } from '@/lib/supabase/server';

const headers = { 'Cache-Control': 'private, no-store' };

export async function POST() {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.functions.invoke<{ token: string }>('get-chat-token', { method: 'POST' });
  if (error || typeof data?.token !== 'string' || !data.token) {
    const status = error instanceof FunctionsHttpError ? error.context.status : 502;
    return Response.json({ error: 'Could not obtain a chat token.' }, { status, headers });
  }
  return Response.json({ token: data.token }, { headers });
}
