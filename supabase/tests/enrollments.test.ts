import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { campusId, signUpNewStudent } from './support/local-supabase';

/** The id of a seeded Section, looked up the way the app's Section picker finds it. */
async function sectionId(
  client: SupabaseClient,
  campus: string,
  term: string,
  classNumber: number,
): Promise<string> {
  const { data, error } = await client
    .from('sections')
    .select('id, campuses!inner (short_code), terms!inner (name)')
    .eq('campuses.short_code', campus)
    .eq('terms.name', term)
    .eq('class_number', classNumber)
    .single();
  if (error) {
    throw new Error(`No ${campus} ${term} Section ${classNumber}: ${error.message}`);
  }
  return data.id;
}

/** Any one Section of a Campus in a Term. */
async function anySectionId(client: SupabaseClient, campus: string, term: string): Promise<string> {
  const { data, error } = await client
    .from('sections')
    .select('id, campuses!inner (short_code), terms!inner (name)')
    .eq('campuses.short_code', campus)
    .eq('terms.name', term)
    .limit(1)
    .single();
  if (error) {
    throw new Error(`No ${campus} ${term} Section: ${error.message}`);
  }
  return data.id;
}

/** The HTTP status and message a server function refused a request with. */
async function refusal(error: unknown): Promise<{ status: number; message: string }> {
  if (!(error instanceof FunctionsHttpError)) {
    throw new Error(`Expected the server function to refuse the request, but got: ${error}`);
  }
  const response = error.context as Response;
  return { status: response.status, message: (await response.json()).error };
}

/** The ids of the Sections the signed-in Student is enrolled in. */
async function mySectionIds(client: SupabaseClient): Promise<string[]> {
  const { data: user } = await client.auth.getUser();
  const { data, error } = await client
    .from('enrollments')
    .select('section_id')
    .eq('student_id', user.user!.id);
  expect(error).toBeNull();
  return data!.map((row) => row.section_id);
}

describe('Add Section', () => {
  it('enrolls a Student in a Section on their Home Campus', async () => {
    const { client: student } = await signUpNewStudent();
    const section = await sectionId(student, 'HTR', 'Spring 2027', 1535);

    const { error } = await student.functions.invoke('add-section', { body: { sectionId: section } });

    expect(error).toBeNull();
    expect(await mySectionIds(student)).toEqual([section]);
  });

  it('refuses a Section on another Campus, so a Student only enrolls on their Home Campus', async () => {
    const { client: hunterStudent } = await signUpNewStudent();
    const bmccSection = await anySectionId(hunterStudent, 'BMCC', 'Spring 2027');

    const { error } = await hunterStudent.functions.invoke('add-section', {
      body: { sectionId: bmccSection },
    });

    expect(await refusal(error)).toEqual({
      status: 403,
      message: 'You can only add Sections on your Home Campus.',
    });
    expect(await mySectionIds(hunterStudent)).toEqual([]);
  });
});

describe("A Section's enrollments", () => {
  /** The Students enrolled in a Section, as one Student sees them. */
  async function enrolledStudentIds(client: SupabaseClient, section: string): Promise<string[]> {
    const { data, error } = await client.from('enrollments').select('student_id').eq('section_id', section);
    expect(error).toBeNull();
    return data!.map((row) => row.student_id);
  }

  it('are visible to a Student only once they are enrolled in that Section themselves', async () => {
    const first = await signUpNewStudent();
    const second = await signUpNewStudent();
    const firstId = (await first.client.auth.getUser()).data.user!.id;
    const secondId = (await second.client.auth.getUser()).data.user!.id;
    const section = await anySectionId(first.client, 'HTR', 'Fall 2026');
    await first.client.functions.invoke('add-section', { body: { sectionId: section } });

    expect(await enrolledStudentIds(second.client, section)).toEqual([]);

    await second.client.functions.invoke('add-section', { body: { sectionId: section } });

    // Other tests' Students may be enrolled in the same Section too.
    expect(await enrolledStudentIds(second.client, section)).toEqual(expect.arrayContaining([firstId, secondId]));
  });

  it('cannot be written by a Student directly, only through Add Section', async () => {
    const { client: student } = await signUpNewStudent();
    const studentId = (await student.auth.getUser()).data.user!.id;
    const section = await anySectionId(student, 'HTR', 'Fall 2026');

    const { error } = await student
      .from('enrollments')
      .insert({ student_id: studentId, section_id: section, campus_id: await campusId('HTR') });

    expect(error?.code).toBe('42501'); // insufficient_privilege
    expect(await mySectionIds(student)).toEqual([]);
  });
});

describe('Remove Section', () => {
  it("removes the Student's enrollment, so they leave the Section's Classmates", async () => {
    const leaving = await signUpNewStudent();
    const staying = await signUpNewStudent();
    const leavingId = (await leaving.client.auth.getUser()).data.user!.id;
    const section = await anySectionId(leaving.client, 'HTR', 'Spring 2027');
    for (const { client } of [leaving, staying]) {
      await client.functions.invoke('add-section', { body: { sectionId: section } });
    }

    const { error } = await leaving.client.functions.invoke('remove-section', {
      body: { sectionId: section },
    });

    expect(error).toBeNull();
    expect(await mySectionIds(leaving.client)).toEqual([]);
    const { data: classmates } = await staying.client
      .from('enrollments')
      .select('student_id')
      .eq('section_id', section);
    expect(classmates!.map((row) => row.student_id)).not.toContain(leavingId);
  });
});
