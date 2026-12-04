// What every server function shares: answering the app (including its web build, which needs CORS),
// knowing which Student is calling, and a database client with the service role.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

// Kept in their own file, with no Deno imports, so handlers that use them can be tested with Vitest.
import { ServerFunctionError, uuidField } from './validation.ts';

export { ServerFunctionError, uuidField };

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** The service role client bypasses row-level security, so each server function does its own checks. */
export const database: SupabaseClient = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/**
 * Serves a server function that the app calls with `supabase.functions.invoke(name, { body })`.
 * The handler gets the calling Student's id and the JSON body, and returns the JSON to answer with.
 */
export function serveForStudent(
  handler: (studentId: string, body: Record<string, unknown>) => Promise<Record<string, unknown>>,
) {
  Deno.serve(async (request) => {
    if (request.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }
    try {
      const studentId = await callingStudentId(request);
      const body = await request.json().catch(() => {
        throw new ServerFunctionError(400, 'The request body must be JSON.');
      });
      return jsonResponse(200, await handler(studentId, body));
    } catch (error) {
      if (error instanceof ServerFunctionError) {
        return jsonResponse(error.status, { error: error.message });
      }
      console.error(error);
      return jsonResponse(500, { error: 'Something went wrong. Please try again.' });
    }
  });
}

async function callingStudentId(request: Request): Promise<string> {
  const token = request.headers.get('Authorization')?.replace(/^Bearer /, '');
  const { data, error } = token ? await database.auth.getUser(token) : { data: null, error: true };
  if (error || !data?.user) {
    throw new ServerFunctionError(401, 'Sign in to do that.');
  }
  return data.user.id;
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
