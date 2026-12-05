import { FunctionsHttpError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase } from './supabase';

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

export type MatchedSection = {
  id: string;
  classNumber: number;
  sectionCode: string;
  instructor: string | null;
  course: { id: string; subject: string; number: string; title: string };
};

export type ProposedItem =
  | { read: ReadClass; outcome: 'add' | 'already_added'; section: MatchedSection }
  | { read: ReadClass; outcome: 'not_found' | 'other_campus' };

export type ScheduleProposal =
  | { status: 'no_schedule' }
  | { status: 'proposed'; term: { id: string; name: string }; items: ProposedItem[] }
  | { status: 'term_needed'; terms: string[]; reading: ScheduleReading }
  | { status: 'term_not_offered'; term: string; terms: string[]; reading: ScheduleReading };

/** Where the Student's photo comes from. */
export type PhotoSource = 'camera' | 'library';

/** A photo ready to send: a JPEG, base64-encoded. */
export type SchedulePhoto = { image: string; mediaType: 'image/jpeg' };

/** Claude reads a photo just as well at this size, and it uploads quickly over mobile data. */
const LONGEST_SIDE = 2000;

/**
 * Lets the Student take a photo or choose a screenshot, then shrinks it for sending.
 * Resolves null if they cancel. Throws, with a message to show, if they've denied access.
 */
export async function pickSchedulePhoto(source: PhotoSource): Promise<SchedulePhoto | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new PhotoAccessError(source);
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: 'images', quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) {
    return null;
  }
  const [asset] = result.assets;
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > LONGEST_SIDE) {
    context.resize(asset.width >= asset.height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) {
    throw new Error('Could not prepare that photo. Please try another.');
  }
  return { image: saved.base64, mediaType: 'image/jpeg' };
}

/** The Student hasn't allowed the camera or their photos; the app offers Settings. */
export class PhotoAccessError extends Error {
  readonly source: PhotoSource;

  constructor(source: PhotoSource) {
    super(
      source === 'camera'
        ? 'Allow camera access for CUNY Connect in Settings to take a photo.'
        : 'Allow photo access for CUNY Connect in Settings to choose a screenshot.',
    );
    this.source = source;
  }
}

/** Reads a photo and proposes the Sections it shows. Nothing is added until the Student confirms. */
export function proposeFromPhoto(photo: SchedulePhoto): Promise<ScheduleProposal> {
  return invokeImportSchedule(photo);
}

/** Matches an earlier reading again for the Term the Student chose, without sending the photo again. */
export function proposeForTerm(reading: ScheduleReading, term: string): Promise<ScheduleProposal> {
  return invokeImportSchedule({ reading, term });
}

async function invokeImportSchedule(body: Record<string, unknown>): Promise<ScheduleProposal> {
  const fallback = 'Could not read that photo. Please try again.';
  const { data, error } = await supabase.functions.invoke<ScheduleProposal>('import-schedule', { body });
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
