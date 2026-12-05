// Schedule Import (#14): the rules for turning a photo of a Student's Schedule into the Sections it proposes.
// Proposing never enrolls anyone; the app adds the Sections the Student confirms through Add Section (ADR 0002).
// The image reader (Claude, in the deployed function) is passed in, so tests can use a fake one.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { ServerFunctionError } from '../_shared/validation.ts';

/** One class as the image shows it. Any part the image doesn't show is null. */
export type ReadClass = {
  subject: string | null;
  number: string | null;
  classNumber: number | null;
  sectionCode: string | null;
  /** The college printed next to the class or at the top of the page, such as "Hunter College". */
  college: string | null;
  title: string | null;
  days: string | null;
  times: string | null;
  instructor: string | null;
};

/** What the image reader found: either no class Schedule at all, or a Term and the classes it lists. */
export type ScheduleReading =
  | { foundSchedule: false }
  | { foundSchedule: true; term: string | null; classes: ReadClass[] };

export type ScheduleImage = { data: string; mediaType: string };

export type ScheduleImportServices = {
  /** The service role client; the handler checks everything itself. */
  database: SupabaseClient;
  readSchedule(image: ScheduleImage): Promise<ScheduleReading>;
};

export type ProposedTerm = { id: string; name: string };

/** A regular weekly meeting of a Section, as the database stores it. */
export type SectionMeeting = { days: string[]; startTime: string; endTime: string; room: string | null };

/** A Section the import found, with what the review screen shows about it. */
export type MatchedSection = {
  id: string;
  classNumber: number;
  sectionCode: string;
  instructor: string | null;
  instructionMode: 'in_person' | 'online' | 'hybrid';
  meetings: SectionMeeting[];
  course: { id: string; subject: string; number: string; title: string };
};

/** What identifies a Campus in what CUNYfirst prints. */
type CampusNames = { name: string; short_code: string };

/**
 * One class read from the image and what will happen to it:
 * - add: a Section the Student can confirm adding;
 * - already_added: a Section already in their Schedule (the import never removes or re-adds one);
 * - not_found: no Section in the catalog matches it, so the Student adds it by searching;
 * - other_campus: the image shows it at another college, where the Student cannot enroll.
 */
export type ProposedItem =
  | { read: ReadClass; outcome: 'add' | 'already_added'; section: MatchedSection }
  | { read: ReadClass; outcome: 'not_found' | 'other_campus' };

/** What the app can show next. Every answer but `proposed` carries the reading, to send back with a chosen Term. */
export type ScheduleProposal =
  | { status: 'no_schedule' }
  | { status: 'proposed'; term: ProposedTerm; items: ProposedItem[] }
  | { status: 'term_needed'; terms: string[]; reading: FoundReading }
  | { status: 'term_not_offered'; term: string; terms: string[]; reading: FoundReading };

type FoundReading = Extract<ScheduleReading, { foundSchedule: true }>;

/**
 * Proposes the Sections a Schedule shows on the Student's Home Campus. The request is either
 * `{ image, mediaType }`, a photo to read, or `{ reading, term }`: an earlier answer's reading,
 * matched again for the Term the Student chose, without reading the image a second time.
 */
export async function proposeSchedule(
  services: ScheduleImportServices,
  studentId: string,
  body: Record<string, unknown>,
): Promise<ScheduleProposal> {
  const { database } = services;
  // Check the whole request, and who is asking, before anything reads the image.
  const request: { image: ScheduleImage } | { reading: FoundReading } =
    body.reading === undefined
      ? { image: imageField(body) }
      : { reading: { ...readingField(body), term: termField(body) } };

  const { data: student, error: studentError } = await database
    .from('students')
    .select('home_campus_id')
    .eq('id', studentId)
    .maybeSingle();
  if (studentError) {
    throw studentError;
  }
  if (!student) {
    throw new ServerFunctionError(403, 'Only Students can import a Schedule.');
  }
  const { data: campusRow, error: campusError } = await database
    .from('campuses')
    .select('name, short_code')
    .eq('id', student.home_campus_id)
    .single();
  if (campusError || !campusRow) {
    throw campusError ?? new Error(`Student ${studentId} has no Home Campus.`);
  }
  const homeCampus: CampusNames = campusRow;

  const reading: ScheduleReading = 'image' in request ? await services.readSchedule(request.image) : request.reading;
  if (!reading.foundSchedule || reading.classes.length === 0) {
    return { status: 'no_schedule' };
  }
  const classes = reading.classes.slice(0, MAX_CLASSES);
  const terms = await offeredTerms(database);
  const termName = reading.term === null ? null : canonicalTermName(reading.term);
  if (termName === null) {
    return { status: 'term_needed', terms: terms.map((term) => term.name), reading };
  }
  const term = terms.find((offered) => offered.name === termName);
  if (!term) {
    return { status: 'term_not_offered', term: termName, terms: terms.map((offered) => offered.name), reading };
  }

  const [candidates, enrolled] = await Promise.all([
    candidateSections(database, student.home_campus_id, term.id, classes),
    enrolledSectionIds(database, studentId),
  ]);
  const seen = new Set<string>();
  const items = classes.flatMap((read): ProposedItem[] => {
    const item = proposedItem(read);
    // A weekly calendar shows a class once per meeting; propose it once.
    const key = 'section' in item ? item.section.id : `${item.outcome}|${classKey(read)}`;
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [item];
  });
  return { status: 'proposed', term, items };

  function proposedItem(read: ReadClass): ProposedItem {
    if (!isHomeCampus(read.college, homeCampus)) {
      return { read, outcome: 'other_campus' };
    }
    const section = matchSection(read, candidates);
    if (!section) {
      return { read, outcome: 'not_found' };
    }
    return { read, outcome: enrolled.has(section.id) ? 'already_added' : 'add', section };
  }
}

/** What identifies a class read that matched no Section, to list it once. */
function classKey(read: ReadClass): string {
  return [read.subject, read.number, read.sectionCode, read.classNumber].map((part) => normalized(String(part ?? ''))).join('|');
}

/** Uppercase with spaces removed, so "psych 100" and "PSYCH100" compare equal. */
function normalized(text: string | null): string {
  return (text ?? '').toUpperCase().replace(/\s+/g, '');
}

/** Words in college names that don't tell one CUNY college from another ("City" does: City College). */
const genericCollegeWords = new Set(['the', 'of', 'at', 'and', 'cuny', 'university', 'college', 'community', 'cc', 'school']);

/** A college name's distinctive words, lowercase, without codes' digits: "HTR01" becomes "htr". */
function collegeWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[0-9]/g, '')
    .split(/[^a-z]+/)
    .filter((word) => word !== '' && !genericCollegeWords.has(word));
}

/**
 * Whether the college printed beside a class is the Student's Home Campus. CUNYfirst prints the full
 * name ("Hunter College") or a code ("HTR01"), so it must name exactly that Campus: "City College" or
 * "Borough of Manhattan CC" is not Hunter. A class with no college printed, or only generic words,
 * counts as the Home Campus: matching still needs a real Section there to propose anything.
 */
function isHomeCampus(college: string | null, campus: CampusNames): boolean {
  const read = new Set(collegeWords(college ?? ''));
  if (read.size === 0) {
    return true;
  }
  const shortCode = campus.short_code.toLowerCase();
  if (read.size === 1 && read.has(shortCode)) {
    return true;
  }
  const name = new Set(collegeWords(campus.name));
  return read.size === name.size && [...read].every((word) => name.has(word));
}

/** A section code's letters and digits without leading zeros, so "01-LEC", "1LEC" and "1 LEC" compare equal. */
function sectionCodeKey(code: string | null): string {
  return normalized(code).replace(/[^A-Z0-9]/g, '').replace(/^0+(?=\d)/, '');
}

function sameCourse(read: ReadClass, section: MatchedSection): boolean {
  return (
    normalized(read.subject) !== '' &&
    normalized(read.subject) === normalized(section.course.subject) &&
    normalized(read.number) === normalized(section.course.number)
  );
}

/**
 * The Section a class read from the image is, if it can be told for certain:
 * the one with its class number, as long as the Course agrees (a misread digit could point at a stranger's
 * Section), or else the only Section of its Course with its section code.
 */
function matchSection(read: ReadClass, candidates: MatchedSection[]): MatchedSection | null {
  const byClassNumber = candidates.find((section) => section.classNumber === read.classNumber);
  if (byClassNumber && sameCourse(read, byClassNumber)) {
    return byClassNumber;
  }
  const bySectionCode = candidates.filter(
    (section) =>
      sameCourse(read, section) &&
      sectionCodeKey(read.sectionCode) !== '' &&
      sectionCodeKey(section.sectionCode) === sectionCodeKey(read.sectionCode),
  );
  return bySectionCode.length === 1 ? bySectionCode[0] : null;
}

const sectionColumns =
  'id, class_number, section_code, instructor, instruction_mode, section_meetings (days, start_time, end_time, room), courses!inner (id, subject, number, title)';

type SectionRow = {
  id: string;
  class_number: number;
  section_code: string;
  instructor: string | null;
  instruction_mode: MatchedSection['instructionMode'];
  section_meetings: { days: string[]; start_time: string; end_time: string; room: string | null }[];
  courses: unknown;
};

function toMatchedSection(row: SectionRow): MatchedSection {
  return {
    id: row.id,
    classNumber: row.class_number,
    sectionCode: row.section_code,
    instructor: row.instructor,
    instructionMode: row.instruction_mode,
    meetings: row.section_meetings
      .map((meeting) => ({
        days: meeting.days,
        startTime: meeting.start_time,
        endTime: meeting.end_time,
        room: meeting.room,
      }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    course: row.courses as MatchedSection['course'],
  };
}

/**
 * Every Section on the Campus in the Term that a class read could be: those with a class number read,
 * and those of a Course read. Two narrow queries, since a Campus can have more Sections in a Term than
 * one query returns.
 */
async function candidateSections(
  database: SupabaseClient,
  campusId: string,
  termId: string,
  classes: ReadClass[],
): Promise<MatchedSection[]> {
  const classNumbers = classes.flatMap((read) => (read.classNumber === null ? [] : [read.classNumber]));
  const subjects = [...new Set(classes.flatMap((read) => (read.subject ? [normalized(read.subject)] : [])))];

  const [byNumber, bySubject] = await Promise.all([
    classNumbers.length === 0
      ? { data: [], error: null }
      : database
          .from('sections')
          .select(sectionColumns)
          .eq('campus_id', campusId)
          .eq('term_id', termId)
          .in('class_number', classNumbers),
    subjects.length === 0
      ? { data: [], error: null }
      : database
          .from('sections')
          .select(sectionColumns)
          .eq('campus_id', campusId)
          .eq('term_id', termId)
          .in('courses.subject', subjects),
  ]);
  if (byNumber.error) {
    throw byNumber.error;
  }
  if (bySubject.error) {
    throw bySubject.error;
  }
  const sections = new Map<string, MatchedSection>();
  for (const row of [...(byNumber.data as SectionRow[]), ...(bySubject.data as SectionRow[])]) {
    sections.set(row.id, toMatchedSection(row));
  }
  return [...sections.values()];
}

/** The Sections the Student is enrolled in. */
async function enrolledSectionIds(database: SupabaseClient, studentId: string): Promise<Set<string>> {
  const { data, error } = await database.from('enrollments').select('section_id').eq('student_id', studentId);
  if (error) {
    throw error;
  }
  return new Set(data.map((row) => row.section_id as string));
}

const seasons = ['Winter', 'Spring', 'Summer', 'Fall'];

/** "2027 Spring Term", "SPRING 2027" and "Spring 2027" all become "Spring 2027"; anything else, null. */
function canonicalTermName(written: string): string | null {
  const season = seasons.find((name) => new RegExp(`\\b${name}\\b`, 'i').test(written));
  const year = written.match(/\b(20\d{2})\b/)?.[1];
  return season && year ? `${season} ${year}` : null;
}

/** The Terms the app offers, in calendar order, such as Fall 2026 then Spring 2027. */
async function offeredTerms(database: SupabaseClient): Promise<ProposedTerm[]> {
  const { data, error } = await database.from('terms').select('id, name');
  if (error) {
    throw error;
  }
  const order = (name: string) => {
    const [season, year] = name.split(' ');
    return Number(year) * seasons.length + seasons.indexOf(season);
  };
  return (data as ProposedTerm[]).sort((a, b) => order(a.name) - order(b.name));
}

/** The Term the Student chose, from the request body. */
function termField(body: Record<string, unknown>): string {
  if (typeof body.term !== 'string' || canonicalTermName(body.term) === null) {
    throw new ServerFunctionError(400, 'term must be a Term, such as Spring 2027.');
  }
  return body.term;
}

/** The most classes one Schedule Import considers; a real Schedule has far fewer. */
const MAX_CLASSES = 20;

const readTextFields = ['subject', 'number', 'sectionCode', 'college', 'title', 'days', 'times', 'instructor'] as const;

/** An earlier reading the app sent back, checked field by field since it comes from the app. */
function readingField(body: Record<string, unknown>): FoundReading {
  const invalid = () => new ServerFunctionError(400, 'reading must be an earlier Schedule Import reading.');
  const reading = body.reading as { foundSchedule?: unknown; classes?: unknown } | null;
  if (
    typeof reading !== 'object' ||
    reading === null ||
    reading.foundSchedule !== true ||
    !Array.isArray(reading.classes) ||
    reading.classes.length > MAX_CLASSES
  ) {
    throw invalid();
  }
  const classes = reading.classes.map((value): ReadClass => {
    const read = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
    const classNumber = read.classNumber;
    if (classNumber !== null && !(Number.isInteger(classNumber) && (classNumber as number) > 0)) {
      throw invalid();
    }
    const text = Object.fromEntries(
      readTextFields.map((field) => {
        const fieldValue = read[field];
        if (fieldValue !== null && (typeof fieldValue !== 'string' || fieldValue.length > 200)) {
          throw invalid();
        }
        return [field, fieldValue];
      }),
    ) as Omit<ReadClass, 'classNumber'>;
    return { ...text, classNumber: classNumber as number | null };
  });
  return { foundSchedule: true, term: null, classes };
}

/** The image types Claude reads, as the app sends them. */
const imageMediaTypes = ['image/jpeg', 'image/png', 'image/webp'];

/** About 5 MB: the app shrinks photos well below this before sending them. */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** The photo in the request body, checked before anything reads it. */
function imageField(body: Record<string, unknown>): ScheduleImage {
  const { image, mediaType } = body;
  if (typeof mediaType !== 'string' || !imageMediaTypes.includes(mediaType)) {
    throw new ServerFunctionError(400, 'Choose a photo or screenshot: a JPEG, PNG or WebP image.');
  }
  if (typeof image !== 'string' || image.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
    throw new ServerFunctionError(400, 'image must be the photo, base64-encoded.');
  }
  if ((image.length * 3) / 4 > MAX_IMAGE_BYTES) {
    throw new ServerFunctionError(413, 'That image is too large. Try a screenshot instead.');
  }
  return { data: image, mediaType };
}
