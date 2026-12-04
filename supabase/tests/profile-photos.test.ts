import { describe, expect, it } from 'vitest';

import {
  OTHER_SEEDED_STUDENT_ID,
  SEEDED_STUDENT_EMAIL,
  SEEDED_STUDENT_ID,
  signInAsStudent,
} from './support/local-supabase';

/** The smallest valid PNG: one transparent pixel. */
const onePixelPng = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  (char) => char.charCodeAt(0),
);

describe('Profile photos', () => {
  it('can be uploaded by a Student into their own folder, and fetched from the public URL', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);
    const path = `${SEEDED_STUDENT_ID}/${Date.now()}.png`;

    const { error } = await student.storage
      .from('profile-photos')
      .upload(path, onePixelPng, { contentType: 'image/png' });
    expect(error).toBeNull();

    const { publicUrl } = student.storage.from('profile-photos').getPublicUrl(path).data;
    const response = await fetch(publicUrl);
    expect(response.status).toBe(200);
  });

  it("cannot be uploaded into another Student's folder", async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { error } = await student.storage
      .from('profile-photos')
      .upload(`${OTHER_SEEDED_STUDENT_ID}/${Date.now()}.png`, onePixelPng, {
        contentType: 'image/png',
      });

    expect(error?.message).toMatch(/row-level security/);
  });

  it('must be an image', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { error } = await student.storage
      .from('profile-photos')
      .upload(`${SEEDED_STUDENT_ID}/${Date.now()}.txt`, 'not a photo', { contentType: 'text/plain' });

    expect(error?.message).toMatch(/mime type text\/plain is not supported/);
  });
});
