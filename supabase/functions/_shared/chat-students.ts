// How a Student from Supabase becomes a user in Stream. No Deno imports, so Vitest can load it.
import type { ChatUser } from './chat.ts';

/** The columns of a students row that chat needs. */
export type ChatStudent = {
  id: string;
  homeCampusId: string;
  /** Null until the Student sets up their profile. */
  name: string | null;
  photoPath: string | null;
};

/** Looks up one Student by id, or null if there is none. Passed in, so tests can use a fake. */
export type FindStudent = (id: string) => Promise<ChatStudent | null>;

/**
 * The Stream user for a Student: their profile name and photo, and their Home Campus.
 * `storageUrl` is the Supabase URL the app reaches, since Stream's avatars load the photo from the phone.
 */
export function chatUserFor(student: ChatStudent, storageUrl: string): ChatUser {
  return {
    id: student.id,
    name: student.name ?? 'New Student',
    // profile-photos is a public bucket, so its files load from a plain URL (see its migration).
    ...(student.photoPath && {
      image: `${storageUrl}/storage/v1/object/public/profile-photos/${student.photoPath}`,
    }),
    home_campus_id: student.homeCampusId,
  };
}
