import { FunctionsHttpError } from '@supabase/supabase-js';

import type { Course, Section, Term } from './sections';
import type { CunyClient } from './client';

// Schedule Import (#14): the app's side of the import-schedule server function.
// These types mirror what that function answers (supabase/functions/import-schedule/handler.ts).

/** One class as the photo shows it; anything the photo doesn't show is null. */
export type ReadClass = {
  subject: string | null;
  number: string | null;
  classNumber: number | null;
  sectionCode: string | null;
  college: string | null;
  title: string | null;
  days: string | null;
  times: string | null;
  instructor: string | null;
};

export type ScheduleReading = { foundSchedule: true; term: string | null; classes: ReadClass[] };

/** A Section the import found, with its Course, as the review screen shows it. */
export type MatchedSection = Section & { course: Course };

export type ProposedItem =
  | { read: ReadClass; outcome: 'add' | 'already_added'; section: MatchedSection }
  | { read: ReadClass; outcome: 'not_found' | 'other_campus' };

export type ScheduleProposal =
  | { status: 'no_schedule' }
  | { status: 'proposed'; term: Term; items: ProposedItem[] }
  | { status: 'term_needed'; terms: string[]; reading: ScheduleReading }
  | { status: 'term_not_offered'; term: string; terms: string[]; reading: ScheduleReading };

/** A photo ready to send: a JPEG, base64-encoded. */
export type SchedulePhoto = { image: string; mediaType: 'image/jpeg' };

/** Claude reads a photo just as well at this size, and it uploads quickly over mobile data. Shrink photos to fit. */
export const SCHEDULE_PHOTO_LONGEST_SIDE = 2000;

/** Reads a photo and proposes the Sections it shows. Nothing is added until the Student confirms. */
export function proposeFromPhoto(db: CunyClient, photo: SchedulePhoto): Promise<ScheduleProposal> {
  return invokeImportSchedule(db, photo);
}

/** Matches an earlier reading again for the Term the Student chose, without sending the photo again. */
export function proposeForTerm(db: CunyClient, reading: ScheduleReading, term: string): Promise<ScheduleProposal> {
  return invokeImportSchedule(db, { reading, term });
}

async function invokeImportSchedule(db: CunyClient, body: Record<string, unknown>): Promise<ScheduleProposal> {
  const fallback = 'Could not read that photo. Please try again.';
  const { data, error } = await db.functions.invoke<ScheduleProposal>('import-schedule', { body });
  if (error instanceof FunctionsHttpError) {
    // The function refused, such as for an unreadable image: show its message as-is.
    const refusal = await (error.context as Response).json().catch(() => null);
    throw new Error(typeof refusal?.error === 'string' ? refusal.error : fallback);
  }
  if (error || !data?.status) {
    throw new Error(fallback);
  }
  return data;
}
