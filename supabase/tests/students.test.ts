import { describe, expect, it, onTestFinished } from 'vitest';

import {
  campusId,
  OTHER_SEEDED_STUDENT_EMAIL,
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
  signedOutClient,
  signInAsStudent,
} from './support/local-supabase';

/** The seeded Student's profile, as `seed.sql` sets it. */
const seededProfile = {
  name: 'Test Student',
  major: 'Psychology',
  class_year: 2028,
  bio: 'The Student the tests sign in as.',
  student_type: null,
  transferred_from_campus_id: null,
  photo_path: null,
};

describe('Student profiles', () => {
  it('can be updated by the Student who owns them', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const bmcc = await campusId('BMCC');
    onTestFinished(async () => {
      await student.from('students').update(seededProfile).eq('id', SEEDED_STUDENT_ID);
    });
    const profile = {
      name: 'Updated Student',
      major: 'Nursing',
      class_year: 2029,
      bio: 'Transferred from BMCC this year.',
      student_type: 'transfer',
      transferred_from_campus_id: bmcc,
      photo_path: `${SEEDED_STUDENT_ID}/photo.jpg`,
    } as const;

    const { data, error } = await student
      .from('students')
      .update(profile)
      .eq('id', SEEDED_STUDENT_ID)
      .select('name, major, class_year, bio, student_type, transferred_from_campus_id, photo_path')
      .single();

    expect(error).toBeNull();
    expect(data).toEqual(profile);
  });

  it('keeps the Preferred Language its Student picks for Translate, and clears it again', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    onTestFinished(async () => {
      await student.from('students').update({ preferred_language: null }).eq('id', SEEDED_STUDENT_ID);
    });

    const picked = await student
      .from('students')
      .update({ preferred_language: 'Chinese (Simplified)' })
      .eq('id', SEEDED_STUDENT_ID)
      .select('preferred_language')
      .single();
    const cleared = await student
      .from('students')
      .update({ preferred_language: null })
      .eq('id', SEEDED_STUDENT_ID)
      .select('preferred_language')
      .single();

    expect(picked).toMatchObject({ error: null, data: { preferred_language: 'Chinese (Simplified)' } });
    expect(cleared).toMatchObject({ error: null, data: { preferred_language: null } });
  });

  it("cannot change another Student's Preferred Language", async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data } = await student
      .from('students')
      .update({ preferred_language: 'Korean' })
      .eq('id', OTHER_SEEDED_STUDENT_ID)
      .select();

    expect(data).toEqual([]);
  });

  it('cannot be updated by another Student', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data: updated } = await student
      .from('students')
      .update({ name: 'Hijacked' })
      .eq('id', OTHER_SEEDED_STUDENT_ID)
      .select();
    const { data: other } = await student
      .from('students')
      .select('name')
      .eq('id', OTHER_SEEDED_STUDENT_ID)
      .single();

    expect(updated).toEqual([]);
    expect(other).toEqual({ name: 'Other Student' });
  });

  it('keeps the Home Campus chosen at sign-up, even against the Student who owns it', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { error } = await student
      .from('students')
      .update({ home_campus_id: await campusId('BMCC') })
      .eq('id', SEEDED_STUDENT_ID);
    const { data } = await student
      .from('students')
      .select('home_campus_id')
      .eq('id', SEEDED_STUDENT_ID)
      .single();

    expect(error?.message).toMatch(/permission denied/);
    expect(data).toEqual({ home_campus_id: await campusId('HTR') });
  });

  it('can be read by any signed-in Student, on any Campus', async () => {
    const student = await signInAsStudent(OTHER_SEEDED_STUDENT_EMAIL);

    const { data, error } = await student
      .from('students')
      .select('id, home_campus_id')
      .eq('id', SEEDED_STUDENT_ID)
      .single();

    expect(error).toBeNull();
    expect(data).toEqual({ id: SEEDED_STUDENT_ID, home_campus_id: await campusId('HTR') });
  });

  it('cannot be read while signed out', async () => {
    const { error } = await signedOutClient().from('students').select('id');

    expect(error?.message).toMatch(/permission denied/);
  });
});
