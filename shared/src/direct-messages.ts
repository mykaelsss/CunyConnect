import { FunctionsHttpError } from '@supabase/supabase-js';

import type { CunyClient } from './client';

/**
 * Opens the Direct Message with another Student on the same Home Campus, creating it the first time,
 * and returns its Stream channel id (cid), such as "messaging:dm-1a2b…", for the /chat/[cid] screen.
 * Our start-direct-message server function does the creating, since only it holds the Stream secret.
 */
export async function startDirectMessage(db: CunyClient, studentId: string): Promise<string> {
  const fallback = 'Could not open a Direct Message. Please try again.';
  const { data, error } = await db.functions.invoke<{ cid: string }>('start-direct-message', {
    body: { studentId },
  });
  if (error instanceof FunctionsHttpError) {
    // The function refused, such as for a Student on another Campus: show its message as-is.
    const body = await (error.context as Response).json().catch(() => null);
    throw new Error(typeof body?.error === 'string' ? body.error : fallback);
  }
  if (error || !data?.cid) {
    throw new Error(fallback);
  }
  return data.cid;
}
