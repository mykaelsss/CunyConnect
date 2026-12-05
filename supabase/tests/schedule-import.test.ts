// Schedule Import (#14) rules, with a fake image reader in place of Claude,
// against local Supabase and its seeded Sections (the same idea as the Translate tests' fake Claude).
import { FunctionsHttpError } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  proposeSchedule,
  type ReadClass,
  type ScheduleImportServices,
  type ScheduleReading,
} from '../functions/import-schedule/handler.ts';

import { serviceRoleClient, signedOutClient, signUpNewStudent } from './support/local-supabase';

/** A tiny stand-in for a photo; the fake reader never looks at it. */
const photo = { image: 'iVBORw0KGgo=', mediaType: 'image/png' };

/** A seeded Section as a test needs it: its ids, and what CUNYfirst would print for it. */
type SeededSection = {
  id: string;
  classNumber: number;
  sectionCode: string;
  subject: string;
  number: string;
};

/** Seeded Sections of a Campus in a Term, each of a different Course, by class number. */
async function seededSections(campus: string, term: string, count: number): Promise<SeededSection[]> {
  const { data, error } = await serviceRoleClient()
    .from('sections')
    .select('id, class_number, section_code, courses!inner (subject, number), campuses!inner (short_code), terms!inner (name)')
    .eq('campuses.short_code', campus)
    .eq('terms.name', term)
    .order('class_number')
    .limit(200);
  if (error) {
    throw error;
  }
  const sections = data.map((row) => {
    const course = row.courses as unknown as { subject: string; number: string };
    return {
      id: row.id,
      classNumber: row.class_number,
      sectionCode: row.section_code,
      subject: course.subject,
      number: course.number,
    };
  });
  const oneEachCourse = sections.filter(
    (section, index) =>
      sections.findIndex((other) => other.subject === section.subject && other.number === section.number) === index,
  );
  return oneEachCourse.slice(0, count);
}

/** What the image reader returns for a class as CUNYfirst prints it. */
function readClass(section: SeededSection, changes: Partial<ReadClass> = {}): ReadClass {
  return {
    subject: section.subject,
    number: section.number,
    classNumber: section.classNumber,
    sectionCode: section.sectionCode,
    college: 'Hunter College',
    title: null,
    days: null,
    times: null,
    instructor: null,
    ...changes,
  };
}

/** Services with the real local database and a reader that always returns `reading`. */
function withReading(reading: ScheduleReading): ScheduleImportServices {
  return {
    database: serviceRoleClient(),
    async readSchedule() {
      return reading;
    },
  };
}

let studentId: string;
let hunterSpring: SeededSection[];

beforeAll(async () => {
  const { client } = await signUpNewStudent();
  studentId = (await client.auth.getUser()).data.user!.id;
  hunterSpring = await seededSections('HTR', 'Spring 2027', 4);
});

describe('Schedule Import proposes Sections', () => {
  it('proposes the Section with the class number read, when its Course agrees', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [readClass(section)] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({
      status: 'proposed',
      term: { name: 'Spring 2027' },
      items: [{ outcome: 'add', section: { id: section.id } }],
    });
  });

  it('falls back to the Course and section code when the class number read belongs to another Course', async () => {
    const [misread, meant] = hunterSpring;
    // A misread digit: the class number of one Section, printed beside another Course.
    const read = readClass(meant, { classNumber: misread.classNumber });
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [read] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'add', section: { id: meant.id } }] });
  });

  it('lists a class as Not found when its class number belongs to another Course and its section code matches nothing', async () => {
    const [misread, meant] = hunterSpring;
    const read = readClass(meant, { classNumber: misread.classNumber, sectionCode: '99-XYZ' });
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [read] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'not_found' }] });
  });

  it('matches by Course and section code when the image shows no class number', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [readClass(section, { classNumber: null })] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'add', section: { id: section.id } }] });
  });

  it('matches a section code printed without its zero or dash, such as 1LEC for 01-LEC', async () => {
    const section = hunterSpring.find((candidate) => /^0\d-/.test(candidate.sectionCode))!;
    const compact = section.sectionCode.replace(/^0/, '').replace('-', ''); // "01-LEC" printed as "1LEC"
    const result = await proposeSchedule(
      withReading({
        foundSchedule: true,
        term: 'Spring 2027',
        classes: [readClass(section, { classNumber: null, sectionCode: compact })],
      }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'add', section: { id: section.id } }] });
  });

  it('lists a class the catalog does not have as Not found, and creates no Section', async () => {
    const before = await sectionCount();
    const biology = {
      subject: 'BIOL',
      number: '10000',
      classNumber: 99999,
      sectionCode: '01-LEC',
      college: 'Hunter College',
      title: 'Principles of Biology',
      days: 'MoWe',
      times: '9:45AM - 11:00AM',
      instructor: null,
    };
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [biology] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'not_found', read: { subject: 'BIOL' } }] });
    expect(await sectionCount()).toBe(before);
  });

  it('lists a class at another college as Not on your Home Campus', async () => {
    const [section] = hunterSpring;
    // An ePermit class: CUNYfirst prints the other college beside it.
    const atBmcc = readClass(section, { college: 'Borough of Manhattan Community College' });
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [atBmcc] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'other_campus' }] });
  });

  it('lists a class at City College as Not on your Home Campus for a Hunter Student', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [readClass(section, { college: 'City College' })] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'other_campus' }] });
  });

  it('treats a class with no college printed as on the Home Campus', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [readClass(section, { college: null })] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'add', section: { id: section.id } }] });
  });

  it('lists a Section the Student is already in as Already in your Schedule', async () => {
    const section = hunterSpring[2];
    const { data: row } = await serviceRoleClient().from('sections').select('campus_id').eq('id', section.id).single();
    const { error } = await serviceRoleClient()
      .from('enrollments')
      .insert({ student_id: studentId, section_id: section.id, campus_id: row!.campus_id });
    expect(error).toBeNull();

    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [readClass(section)] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ outcome: 'already_added', section: { id: section.id } }] });
  });
});

describe('Schedule Import and the Term', () => {
  it('reads a Term written another way, such as "2027 Spring Term"', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: '2027 Spring Term', classes: [readClass(section)] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ status: 'proposed', term: { name: 'Spring 2027' } });
  });

  it('asks the Student to choose the Term when the image does not show one', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: null, classes: [readClass(section)] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ status: 'term_needed', terms: ['Fall 2026', 'Spring 2027'] });
  });

  it('proposes nothing for a Term the app does not offer yet', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Fall 2027', classes: [readClass(section)] }),
      studentId,
      photo,
    );

    expect(result).toEqual(
      expect.objectContaining({ status: 'term_not_offered', term: 'Fall 2027', terms: ['Fall 2026', 'Spring 2027'] }),
    );
  });

  it('matches an earlier reading again for the Term the Student chose, without reading the image again', async () => {
    const [section] = hunterSpring;
    const neverReads: ScheduleImportServices = {
      database: serviceRoleClient(),
      async readSchedule() {
        throw new Error('The image should not be read again.');
      },
    };
    const result = await proposeSchedule(neverReads, studentId, {
      reading: { foundSchedule: true, term: null, classes: [readClass(section)] },
      term: 'Spring 2027',
    });

    expect(result).toMatchObject({
      status: 'proposed',
      term: { name: 'Spring 2027' },
      items: [{ outcome: 'add', section: { id: section.id } }],
    });
  });
});

describe('Schedule Import and the image', () => {
  it('refuses someone signed in who is not a Student, without reading the image', async () => {
    const readerCalls: unknown[] = [];
    const services: ScheduleImportServices = {
      database: serviceRoleClient(),
      async readSchedule(image) {
        readerCalls.push(image);
        return { foundSchedule: false };
      },
    };

    await expect(proposeSchedule(services, crypto.randomUUID(), photo)).rejects.toMatchObject({ status: 403 });
    expect(readerCalls).toEqual([]);
  });

  it('refuses someone who is not signed in', async () => {
    const { error } = await signedOutClient().functions.invoke('import-schedule', { body: photo });

    expect(error).toBeInstanceOf(FunctionsHttpError);
    expect(((error as FunctionsHttpError).context as Response).status).toBe(401);
  });

  it('says so when the image shows no class Schedule, instead of proposing an empty or invented one', async () => {
    const result = await proposeSchedule(withReading({ foundSchedule: false }), studentId, photo);

    expect(result).toEqual({ status: 'no_schedule' });
  });

  it('refuses an image that is not a JPEG, PNG or WebP, without reading it', async () => {
    const readerCalls: unknown[] = [];
    const services: ScheduleImportServices = {
      database: serviceRoleClient(),
      async readSchedule(image) {
        readerCalls.push(image);
        return { foundSchedule: false };
      },
    };

    await expect(proposeSchedule(services, studentId, { image: 'JVBERi0=', mediaType: 'application/pdf' })).rejects.toMatchObject(
      { status: 400 },
    );
    expect(readerCalls).toEqual([]);
  });

  it('refuses an image over about 5 MB, without reading it', async () => {
    const sixMegabytes = 'A'.repeat(8_000_000); // base64 for about 6 MB
    await expect(
      proposeSchedule(withReading({ foundSchedule: false }), studentId, { image: sixMegabytes, mediaType: 'image/jpeg' }),
    ).rejects.toMatchObject({ status: 413 });
  });

  it('proposes a class once when the image shows it more than once, as a weekly calendar does', async () => {
    const [section] = hunterSpring;
    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: [readClass(section), readClass(section)] }),
      studentId,
      photo,
    );

    expect(result).toMatchObject({ items: [{ section: { id: section.id } }] });
    expect(result.status === 'proposed' && result.items).toHaveLength(1);
  });

  it('enrolls the Student in nothing', async () => {
    const { client } = await signUpNewStudent();
    const newStudentId = (await client.auth.getUser()).data.user!.id;

    const result = await proposeSchedule(
      withReading({ foundSchedule: true, term: 'Spring 2027', classes: hunterSpring.map((section) => readClass(section)) }),
      newStudentId,
      photo,
    );

    expect(result).toMatchObject({ status: 'proposed' });
    const { count } = await serviceRoleClient()
      .from('enrollments')
      .select('section_id', { count: 'exact', head: true })
      .eq('student_id', newStudentId);
    expect(count).toBe(0);
  });
});

async function sectionCount(): Promise<number> {
  const { count, error } = await serviceRoleClient().from('sections').select('id', { count: 'exact', head: true });
  if (error) {
    throw error;
  }
  return count!;
}
