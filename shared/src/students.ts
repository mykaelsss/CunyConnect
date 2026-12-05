import type { Database } from './database.types';
import type { CunyClient } from './client';

export type StudentType = Database['public']['Enums']['student_type'];

/** Every Student Type, in the order the app lists them, with how each reads to a Student. */
export const studentTypes: { value: StudentType; label: string }[] = [
  { value: 'freshman', label: 'Freshman' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'international', label: 'International' },
  { value: 'returning_adult', label: 'Returning adult' },
  { value: 'student_parent', label: 'Student parent' },
];

/** How a Student Type reads to a Student, such as "Returning adult". */
export function studentTypeLabel(type: StudentType): string {
  return studentTypes.find((candidate) => candidate.value === type)?.label ?? type;
}

/** The parts of a Student's profile they can edit themselves. */
export type Profile = {
  name: string;
  major: string;
  classYear: number;
  bio: string;
  /** Path in the profile-photos bucket, or null for no photo. */
  photoPath: string | null;
  studentType: StudentType | null;
  /** Only for Transfer Students. */
  transferredFromCampusId: string | null;
};

export type Student = {
  id: string;
  homeCampusId: string;
  /** The language Translate uses for this Student, such as "Spanish", or null to use the phone's language. */
  preferredLanguage: string | null;
  /** Null until the Student has set up their profile after their first sign-in. */
  profile: Profile | null;
};

/** A photo picked on the device that has not been uploaded yet. */
/** A photo the Student picked from their library, with its size in pixels. */
export type PickedPhoto = { uri: string; mimeType: string; width: number; height: number };

const PROFILE_PHOTOS_BUCKET = 'profile-photos';

export async function getStudent(db: CunyClient, id: string): Promise<Student> {
  const { data, error } = await db
    .from('students')
    .select(
      'id, home_campus_id, preferred_language, name, major, class_year, bio, photo_path, student_type, transferred_from_campus_id',
    )
    .eq('id', id)
    .single();
  if (error) {
    throw error;
  }
  return {
    id: data.id,
    homeCampusId: data.home_campus_id,
    preferredLanguage: data.preferred_language,
    // Profile setup saves the name, major and class year together, so the name marks a set-up profile.
    profile:
      data.name === null
        ? null
        : {
            name: data.name,
            major: data.major ?? '',
            classYear: data.class_year ?? 0,
            bio: data.bio ?? '',
            photoPath: data.photo_path,
            studentType: data.student_type,
            transferredFromCampusId: data.transferred_from_campus_id,
          },
  };
}

export async function saveProfile(db: CunyClient, studentId: string, profile: Profile): Promise<void> {
  const { error } = await db
    .from('students')
    .update({
      name: profile.name.trim(),
      major: profile.major.trim(),
      class_year: profile.classYear,
      bio: profile.bio.trim() || null,
      photo_path: profile.photoPath,
      student_type: profile.studentType,
      transferred_from_campus_id:
        profile.studentType === 'transfer' ? profile.transferredFromCampusId : null,
    })
    .eq('id', studentId);
  if (error) {
    throw error;
  }
}

/**
 * Languages a Student can pick for Translate, common across CUNY Campuses.
 * The name itself is saved and handed to Claude, so it reads as plain English.
 */
export const preferredLanguages = [
  'English',
  'Spanish',
  'Chinese (Simplified)',
  'Chinese (Traditional)',
  'Bengali',
  'Haitian Creole',
  'Russian',
  'Arabic',
  'Korean',
  'French',
  'Urdu',
] as const;

/** Saves the language Translate uses for this Student; null goes back to the phone's language. */
export async function savePreferredLanguage(db: CunyClient, studentId: string, language: string | null): Promise<void> {
  const { error } = await db
    .from('students')
    .update({ preferred_language: language })
    .eq('id', studentId);
  if (error) {
    throw error;
  }
}

/**
 * Uploads a photo picked on the device into the Student's own folder and returns its path,
 * ready to save on their profile. Each upload gets a new name, so a cached old photo never shows.
 */
export async function uploadProfilePhoto(
  db: CunyClient,
  studentId: string,
  photo: PickedPhoto,
): Promise<string> {
  const extension = photo.mimeType.split('/')[1] ?? 'jpg';
  const path = `${studentId}/${Date.now()}.${extension}`;
  const body = await (await fetch(photo.uri)).arrayBuffer();
  const { error } = await db.storage
    .from(PROFILE_PHOTOS_BUCKET)
    .upload(path, body, { contentType: photo.mimeType });
  if (error) {
    throw error;
  }
  return path;
}

/** Removes a photo the Student has replaced. Failing to do so only leaves an unused file behind. */
export async function removeProfilePhoto(db: CunyClient, path: string): Promise<void> {
  await db.storage.from(PROFILE_PHOTOS_BUCKET).remove([path]);
}

export function profilePhotoUrl(db: CunyClient, path: string): string {
  return db.storage.from(PROFILE_PHOTOS_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** A Student as they appear in search results. */
export type StudentSearchResult = {
  id: string;
  name: string;
  major: string | null;
  classYear: number | null;
  photoPath: string | null;
};

/**
 * Students on the signed-in Student's Home Campus whose name contains the query, excluding themselves.
 * The database function search_students decides the Home Campus from the session, so the app can't widen it.
 */
export async function searchStudents(db: CunyClient, query: string): Promise<StudentSearchResult[]> {
  if (query.trim() === '') {
    return [];
  }
  const { data, error } = await db.rpc('search_students', { query });
  if (error) {
    throw error;
  }
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    major: row.major,
    classYear: row.class_year,
    photoPath: row.photo_path,
  }));
}

export type InCommonItem = {
  kind: 'section' | 'club' | 'event';
  id: string;
  label: string;
  detail: string | null;
};

/**
 * What the signed-in Student shares with another Student: Sections taken together, Clubs both belong to,
 * and Events both are Going to. The database function profile_in_common takes "me" from the session.
 */
export async function getInCommon(db: CunyClient, otherId: string): Promise<InCommonItem[]> {
  const { data } = await db.rpc('profile_in_common', { other_id: otherId }).throwOnError();
  return data.map((row) => ({
    kind: row.kind as InCommonItem['kind'],
    id: row.id,
    label: row.label,
    detail: row.detail,
  }));
}
