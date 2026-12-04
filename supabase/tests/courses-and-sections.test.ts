import { describe, expect, it } from 'vitest';

import {
  SEEDED_STUDENT_EMAIL,
  serviceRoleClient,
  signedOutClient,
  signInAsStudent,
} from './support/local-supabase';

describe('Terms', () => {
  it('lists the current Term and the upcoming one to a signed-in Student', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data, error } = await student.from('terms').select('name');

    expect(error).toBeNull();
    expect(data).toEqual(expect.arrayContaining([{ name: 'Fall 2026' }, { name: 'Spring 2027' }]));
  });
});

describe('Courses', () => {
  it("can be searched by subject and number within a Campus's catalog", async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data, error } = await student
      .from('courses')
      .select('subject, number, title, campuses!inner(short_code)')
      .eq('campuses.short_code', 'HTR')
      .eq('subject', 'PSYCH')
      .like('number', '100%');

    expect(error).toBeNull();
    expect(data).toContainEqual({
      subject: 'PSYCH',
      number: '10000',
      title: 'Introduction to Psychology',
      campuses: { short_code: 'HTR' },
    });
  });
});

describe('Sections', () => {
  it('of a Course in a Term show their class number, meeting days and times, instructor and instruction mode', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data, error } = await student
      .from('sections')
      .select(
        `class_number, section_code, instructor, instruction_mode,
         section_meetings (days, start_time, end_time, room),
         courses!inner (subject, number), terms!inner (name), campuses!inner (short_code)`,
      )
      .eq('campuses.short_code', 'HTR')
      .eq('terms.name', 'Spring 2027')
      .eq('courses.subject', 'PSYCH')
      .eq('courses.number', '10000');

    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(1);
    // As listed on CUNY Global Class Search when the seed was scraped.
    expect(data).toContainEqual({
      class_number: 1535,
      section_code: '01-LEC',
      instructor: 'Madeleine Miller',
      instruction_mode: 'in_person',
      section_meetings: [
        { days: ['Tu', 'Th'], start_time: '08:30:00', end_time: '09:45:00', room: 'West Bldg W415' },
      ],
      courses: { subject: 'PSYCH', number: '10000' },
      terms: { name: 'Spring 2027' },
      campuses: { short_code: 'HTR' },
    });
  });

  it('are identified by Campus + Term + class number, so the seed cannot load the same one twice', async () => {
    const admin = serviceRoleClient();
    const { data: existing, error: readError } = await admin
      .from('sections')
      .select('course_id, campus_id, term_id, class_number, campuses!inner (short_code), terms!inner (name)')
      .eq('campuses.short_code', 'HTR')
      .eq('terms.name', 'Spring 2027')
      .eq('class_number', 1535)
      .single();
    expect(readError).toBeNull();

    const { error } = await admin.from('sections').insert({
      course_id: existing!.course_id,
      campus_id: existing!.campus_id,
      term_id: existing!.term_id,
      class_number: existing!.class_number,
      section_code: '99-LEC',
      instruction_mode: 'online',
    });

    expect(error?.code).toBe('23505'); // unique_violation
  });
});

describe('Seed data from Global Search', () => {
  const campusesAndTerms = ['HTR', 'BMCC'].flatMap((campus) =>
    ['Fall 2026', 'Spring 2027'].map((term) => ({ campus, term })),
  );

  it.each(campusesAndTerms)(
    'covers at least 5 subjects with multiple Sections each at $campus in $term',
    async ({ campus, term }) => {
      const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

      const { data: termRow } = await student.from('terms').select('id').eq('name', term).single();
      const { data, error } = await student
        .from('courses')
        .select('subject, campuses!inner (short_code), sections!inner (count)')
        .eq('campuses.short_code', campus)
        .eq('sections.term_id', termRow!.id);

      expect(error).toBeNull();
      const sectionsPerSubject = new Map<string, number>();
      for (const course of data!) {
        const sections = (course.sections as unknown as { count: number }[])[0].count;
        sectionsPerSubject.set(course.subject, (sectionsPerSubject.get(course.subject) ?? 0) + sections);
      }
      const subjectsWithMultipleSections = [...sectionsPerSubject].filter(([, sections]) => sections > 1);
      expect(subjectsWithMultipleSections.length).toBeGreaterThanOrEqual(5);
    },
  );
});

describe('Access to Terms, Courses and Sections', () => {
  it.each(['terms', 'courses', 'sections', 'section_meetings'])(
    'hides %s from someone who has not signed in',
    async (table) => {
      const { data, error } = await signedOutClient().from(table).select('id');

      expect(error).toBeNull();
      expect(data).toEqual([]);
    },
  );

  it('does not let a Student change a Section', async () => {
    const student = await signInAsStudent(SEEDED_STUDENT_EMAIL);

    const { data } = await student
      .from('sections')
      .update({ instructor: 'Someone Else' })
      .eq('class_number', 1535)
      .select('id');
    const { data: section } = await student
      .from('sections')
      .select('instructor, campuses!inner (short_code), terms!inner (name)')
      .eq('campuses.short_code', 'HTR')
      .eq('terms.name', 'Spring 2027')
      .eq('class_number', 1535)
      .single();

    expect(data ?? []).toEqual([]);
    expect(section?.instructor).toBe('Madeleine Miller');
  });
});
