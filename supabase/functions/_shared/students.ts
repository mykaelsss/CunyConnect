// Looks up Students with the service role, for server functions. Deno only (it imports server-function.ts).
import type { ChatStudent } from './chat-students.ts';
import { database } from './server-function.ts';

/** Like Student.find_by(id:) in Rails: the Student, or null. */
export async function findStudent(id: string): Promise<ChatStudent | null> {
  const { data, error } = await database
    .from('students')
    .select('id, home_campus_id, name, photo_path')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data && { id: data.id, homeCampusId: data.home_campus_id, name: data.name, photoPath: data.photo_path };
}

/**
 * The Supabase URL as the app reaches it, for links to profile photos.
 * Inside local Supabase, SUPABASE_URL points at an internal address the phone can't reach, so it can be overridden.
 */
export const storageUrl = Deno.env.get('APP_SUPABASE_URL') ?? Deno.env.get('SUPABASE_URL')!;
