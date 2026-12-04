import { describe, expect, it } from 'vitest';

import { SEEDED_STUDENT_EMAIL, signedOutClient, signInAsStudent } from './support/local-supabase';

/** The Campuses that `seed.sql` creates. */
const seededCampuses = [
  { name: 'Hunter College', short_code: 'HTR' },
  { name: 'Borough of Manhattan Community College', short_code: 'BMCC' },
];

describe('Campuses', () => {
  it('can be listed while signed out, so a Student can pick their Home Campus before entering their email', async () => {
    const { data, error } = await signedOutClient().from('campuses').select('name, short_code');

    expect(error).toBeNull();
    expect(data).toEqual(expect.arrayContaining(seededCampuses));
  });

  it('can be listed by a signed-in Student with their name and short code', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data, error } = await student.from('campuses').select('name, short_code');

    expect(error).toBeNull();
    expect(data).toEqual(expect.arrayContaining(seededCampuses));
  });
});
