import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { campusId, serviceRoleClient, signUpNewStudent } from './support/local-supabase';

// Every test signs up its own new Hunter Students, so enrollments left by other tests never get in the way.

type SectionQuery = { campus: string; term: string; classNumber?: number };

/**
 * The id of a seeded Section, looked up the way the app's Section picker finds it:
 * the one with that class number, or else any Section of the Campus in the Term.
 */
async function sectionId(client: SupabaseClient, { campus, term, classNumber }: SectionQuery): Promise<string> {
  let query = client
    .from('sections')
    .select('id, campuses!inner (short_code), terms!inner (name)')
    .eq('campuses.short_code', campus)
    .eq('terms.name', term);
  if (classNumber !== undefined) {
    query = query.eq('class_number', classNumber);
  }
  const { data, error } = await query.order('class_number').limit(1).single();
  if (error) {
    throw new Error(`No ${campus} ${term} Section ${classNumber ?? ''}: ${error.message}`);
  }
  return data.id;
}

/** Two different Sections of one Course in one Term, such as two Sections of PSYCH 10000. */
async function twoSectionsOfOneCourse(client: SupabaseClient): Promise<[string, string]> {
  const { data, error } = await client
    .from('sections')
    .select('id, course_id, campuses!inner (short_code), terms!inner (name)')
    .eq('campuses.short_code', 'HTR')
    .eq('terms.name', 'Spring 2027')
    .order('class_number');
  if (error) {
    throw error;
  }
  const first = data.find((section) =>
    data.some((other) => other.course_id === section.course_id && other.id !== section.id),
  )!;
  const second = data.find((other) => other.course_id === first.course_id && other.id !== first.id)!;
  return [first.id, second.id];
}

async function studentIdOf(client: SupabaseClient): Promise<string> {
  return (await client.auth.getUser()).data.user!.id;
}

function addSection(client: SupabaseClient, section: string) {
  return client.functions.invoke('add-section', { body: { sectionId: section } });
}

/** The ids of the Sections the signed-in Student is enrolled in. */
async function mySectionIds(client: SupabaseClient): Promise<string[]> {
  const { data, error } = await client
    .from('enrollments')
    .select('section_id')
    .eq('student_id', await studentIdOf(client));
  expect(error).toBeNull();
  return data!.map((row) => row.section_id);
}

/** The Students enrolled in a Section, as one Student sees them. */
async function enrolledStudentIds(client: SupabaseClient, section: string): Promise<string[]> {
  const { data, error } = await client.from('enrollments').select('student_id').eq('section_id', section);
  expect(error).toBeNull();
  return data!.map((row) => row.student_id);
}

/** The HTTP status and message a server function refused a request with. */
async function refusal(error: unknown): Promise<{ status: number; message: string }> {
  if (!(error instanceof FunctionsHttpError)) {
    throw new Error(`Expected the server function to refuse the request, but got: ${error}`);
  }
  const response = error.context as Response;
  return { status: response.status, message: (await response.json()).error };
}

describe('Add Section', () => {
  it('enrolls a Student in a Section on their Home Campus', async () => {
    const { client: student } = await signUpNewStudent();
    const section = await sectionId(student, { campus: 'HTR', term: 'Spring 2027', classNumber: 1535 });

    const { error } = await addSection(student, section);

    expect(error).toBeNull();
    expect(await mySectionIds(student)).toEqual([section]);
  });

  it('refuses a Section on another Campus, so a Student only enrolls on their Home Campus', async () => {
    const { client: hunterStudent } = await signUpNewStudent();
    const bmccSection = await sectionId(hunterStudent, { campus: 'BMCC', term: 'Spring 2027' });

    const { error } = await addSection(hunterStudent, bmccSection);

    expect(await refusal(error)).toEqual({
      status: 403,
      message: 'You can only add Sections on your Home Campus.',
    });
    expect(await mySectionIds(hunterStudent)).toEqual([]);
  });
});

describe("A Section's enrollments", () => {
  it('are visible to a Student only once they are enrolled in that Section themselves', async () => {
    const first = await signUpNewStudent();
    const second = await signUpNewStudent();
    const section = await sectionId(first.client, { campus: 'HTR', term: 'Fall 2026' });
    await addSection(first.client, section);

    expect(await enrolledStudentIds(second.client, section)).toEqual([]);

    await addSection(second.client, section);

    // Other tests' Students may be enrolled in the same Section too.
    expect(await enrolledStudentIds(second.client, section)).toEqual(
      expect.arrayContaining([await studentIdOf(first.client), await studentIdOf(second.client)]),
    );
  });

  it('stay hidden from a Student in a different Section of the same Course, who is not a Classmate', async () => {
    const inOne = await signUpNewStudent();
    const inOther = await signUpNewStudent();
    const [oneSection, otherSection] = await twoSectionsOfOneCourse(inOne.client);
    await addSection(inOne.client, oneSection);
    await addSection(inOther.client, otherSection);

    expect(await enrolledStudentIds(inOther.client, oneSection)).toEqual([]);
  });

  it('cannot be written by a Student directly, only through Add Section', async () => {
    const { client: student } = await signUpNewStudent();
    const section = await sectionId(student, { campus: 'HTR', term: 'Fall 2026' });

    const { error } = await student.from('enrollments').insert({
      student_id: await studentIdOf(student),
      section_id: section,
      campus_id: await campusId('HTR'),
    });

    expect(error?.code).toBe('42501'); // insufficient_privilege
    expect(await mySectionIds(student)).toEqual([]);
  });
});

describe('Sections are permanent', () => {
  it('refuses Remove Section and keeps the Student in the Section', async () => {
    const student = await signUpNewStudent();
    const section = await sectionId(student.client, { campus: 'HTR', term: 'Spring 2027' });
    await addSection(student.client, section);

    const { error } = await student.client.functions.invoke('remove-section', { body: { sectionId: section } });

    expect(await refusal(error)).toEqual({ status: 403, message: 'Sections cannot be removed.' });
    expect(await mySectionIds(student.client)).toEqual([section]);
  });

  it('refuses to delete an enrollment even with the service role', async () => {
    const student = await signUpNewStudent();
    const section = await sectionId(student.client, { campus: 'HTR', term: 'Spring 2027' });
    await addSection(student.client, section);

    const { error } = await serviceRoleClient()
      .from('enrollments')
      .delete()
      .eq('student_id', await studentIdOf(student.client))
      .eq('section_id', section);

    expect(error?.message).toBe('Sections cannot be removed.');
    expect(await mySectionIds(student.client)).toEqual([section]);
  });

  it('still lets a deleted Student take their enrollments with them', async () => {
    const student = await signUpNewStudent();
    const section = await sectionId(student.client, { campus: 'HTR', term: 'Spring 2027' });
    await addSection(student.client, section);
    const id = await studentIdOf(student.client);

    const { error } = await serviceRoleClient().auth.admin.deleteUser(id);

    expect(error).toBeNull();
    const { data } = await serviceRoleClient().from('enrollments').select('section_id').eq('student_id', id);
    expect(data).toEqual([]);
  });
});
