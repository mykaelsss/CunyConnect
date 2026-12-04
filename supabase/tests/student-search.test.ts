import { describe, expect, it } from 'vitest';

import { OTHER_SEEDED_STUDENT_ID, SEEDED_STUDENT_ID, signUpNewStudent } from './support/local-supabase';

// Student search is the search_students database function, which the app calls with `supabase.rpc`.

describe('Student search', () => {
  it('finds Students on the searcher’s Home Campus by part of their name', async () => {
    const findable = await signUpNewStudent();
    const searcher = await signUpNewStudent();
    const uniqueName = `Findable ${Date.now()}`;
    await findable.client
      .from('students')
      .update({ name: uniqueName, major: 'History', class_year: 2028 })
      .eq('id', (await findable.client.auth.getUser()).data.user!.id);

    const { data, error } = await searcher.client.rpc('search_students', {
      query: uniqueName.slice(3).toLowerCase(),
    });

    expect(error).toBeNull();
    expect(data).toEqual([expect.objectContaining({ name: uniqueName, major: 'History', class_year: 2028 })]);
  });

  it('only returns Students on the searcher’s Home Campus', async () => {
    // A new Hunter Student; the seeded "Test Student" is on Hunter and "Other Student" is on BMCC.
    const { client: hunterStudent } = await signUpNewStudent();

    const { data, error } = await hunterStudent.rpc('search_students', { query: 'Student' });

    expect(error).toBeNull();
    const ids = data!.map((student: { id: string }) => student.id);
    expect(ids).toContain(SEEDED_STUDENT_ID);
    expect(ids).not.toContain(OTHER_SEEDED_STUDENT_ID);
  });

  it('leaves out the searcher themselves', async () => {
    const { client: student } = await signUpNewStudent();
    const id = (await student.auth.getUser()).data.user!.id;
    const uniqueName = `Myself ${Date.now()}`;
    await student.from('students').update({ name: uniqueName, major: 'Math', class_year: 2027 }).eq('id', id);

    const { data } = await student.rpc('search_students', { query: uniqueName });

    expect(data).toEqual([]);
  });

  it('treats % and _ as plain text, so they cannot match every Student', async () => {
    const { client: student } = await signUpNewStudent();

    const { data } = await student.rpc('search_students', { query: '%' });

    expect(data).toEqual([]);
  });
});
