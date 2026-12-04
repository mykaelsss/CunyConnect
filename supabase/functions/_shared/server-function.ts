// What every server function shares: answering the app (including its web build, which needs CORS),
// knowing which Student is calling, and a database client with the service role.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** A failure to report to the app: an HTTP status and a message the app can show the Student as-is. */
export class ServerFunctionError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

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

/** Reads a uuid field from a request body, or refuses the request. */
export function uuidField(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new ServerFunctionError(400, `${field} must be an id.`);
  }
  return value;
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
