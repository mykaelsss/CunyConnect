import { FunctionsHttpError } from '@supabase/supabase-js';

import type { Database } from './database.types';
import type { CunyClient } from './client';

export type Term = { id: string; name: string };

export type Course = { id: string; subject: string; number: string; title: string };

export type InstructionMode = 'in_person' | 'online' | 'hybrid';

/** A regular weekly meeting of a Section, such as Tuesdays and Thursdays 8:30 to 9:45. */
export type Meeting = {
  /** Weekdays as CUNY abbreviates them: Mo, Tu, We, Th, Fr, Sa, Su. */
  days: string[];
  /** 24-hour "HH:MM:SS", as the database stores it. */
  startTime: string;
  endTime: string;
  room: string | null;
};

export type Section = {
  id: string;
  classNumber: number;
  /** Such as 01-LEC. */
  sectionCode: string;
  /** Null while the instructor is still TBA. */
  instructor: string | null;
  instructionMode: InstructionMode;
  /** Empty when the meeting times are TBA, or for asynchronous online Sections. */
  meetings: Meeting[];
};

/** Another Student enrolled in the same Section. */
export type Classmate = { id: string; name: string | null; photoPath: string | null };

/** A Section the signed-in Student is enrolled in, with its Course, Term, Classmates and Section Chat. */
export type MySection = Section & {
  course: Course;
  term: Term;
  classmates: Classmate[];
  /** The Section Chat's Stream channel id, for the /chat/[cid] screen. */
  chatCid: string;
};

/**
 * The Section Chat's Stream channel id (cid), such as "messaging:section-bmcc-fall-2026-50000". Must match
 * sectionChatId in supabase/functions/_shared/section-chat.ts, which names the channel when Students join.
 */
export function sectionChatCid(campusShortCode: string, termName: string, classNumber: number): string {
  const term = termName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `messaging:section-${campusShortCode.toLowerCase()}-${term}-${classNumber}`;
}

const sectionColumns =
  'id, class_number, section_code, instructor, instruction_mode, section_meetings (days, start_time, end_time, room)';

type SectionRow = {
  id: string;
  class_number: number;
  section_code: string;
  instructor: string | null;
  instruction_mode: string;
  section_meetings: Pick<
    Database['public']['Tables']['section_meetings']['Row'],
    'days' | 'start_time' | 'end_time' | 'room'
  >[];
};

function toSection(row: SectionRow): Section {
  return {
    id: row.id,
    classNumber: row.class_number,
    sectionCode: row.section_code,
    instructor: row.instructor,
    instructionMode: row.instruction_mode as InstructionMode,
    meetings: row.section_meetings
      .map((meeting) => ({
        days: meeting.days,
        startTime: meeting.start_time,
        endTime: meeting.end_time,
        room: meeting.room,
      }))
      .sort((a, b) => weekdayIndex(a.days[0]) - weekdayIndex(b.days[0]) || a.startTime.localeCompare(b.startTime)),
  };
}

/** Terms in calendar order, such as Fall 2026 then Spring 2027. */
export async function listTerms(db: CunyClient): Promise<Term[]> {
  const { data, error } = await db.from('terms').select('id, name');
  if (error) {
    throw error;
  }
  return data.sort((a, b) => termOrder(a.name) - termOrder(b.name));
}

const seasons = ['Winter', 'Spring', 'Summer', 'Fall'];

/** Sorts "Fall 2026" before "Spring 2027". */
function termOrder(name: string): number {
  const [season, year] = name.split(' ');
  return Number(year) * seasons.length + seasons.indexOf(season);
}

/**
 * Splits what a Student types to find a Course into its subject and number,
 * so "psych 100", "PSYCH100" and "Psych" all work.
 */
export function parseCourseQuery(query: string): { subject: string; number: string } {
  const compact = query.toUpperCase().replace(/\s+/g, '');
  const match = compact.match(/^([A-Z&]*)(\d*)/);
  return { subject: match?.[1] ?? '', number: match?.[2] ?? '' };
}

/** Courses on a Campus whose subject and number start with what the Student typed, such as "PSYCH 100". */
export async function searchCourses(db: CunyClient, campusId: string, query: string): Promise<Course[]> {
  const { subject, number } = parseCourseQuery(query);
  if (!subject && !number) {
    return [];
  }
  let request = db.from('courses').select('id, subject, number, title').eq('campus_id', campusId);
  if (subject) {
    request = request.like('subject', `${subject}%`);
  }
  if (number) {
    request = request.like('number', `${number}%`);
  }
  const { data, error } = await request.order('subject').order('number').limit(50);
  if (error) {
    throw error;
  }
  return data;
}

/** The Sections of a Course in a Term, by class number. */
export async function listSections(db: CunyClient, courseId: string, termId: string): Promise<Section[]> {
  const { data, error } = await db
    .from('sections')
    .select(sectionColumns)
    .eq('course_id', courseId)
    .eq('term_id', termId)
    .order('class_number');
  if (error) {
    throw error;
  }
  return data.map(toSection);
}

/** Every Section the Student is enrolled in, with the Classmates in each. */
export async function listMySections(db: CunyClient, studentId: string): Promise<MySection[]> {
  const { data, error } = await db
    .from('enrollments')
    .select(
      `sections (${sectionColumns},
         courses (id, subject, number, title),
         terms (id, name),
         campuses (short_code),
         enrollments (students (id, name, photo_path)))`,
    )
    .eq('student_id', studentId);
  if (error) {
    throw error;
  }
  const mine: MySection[] = data.flatMap(({ sections: section }) => {
    if (!section) {
      return [];
    }
    return [
      {
        ...toSection(section),
        course: section.courses!,
        term: section.terms!,
        chatCid: sectionChatCid(section.campuses!.short_code, section.terms!.name, section.class_number),
        classmates: section.enrollments
          .flatMap(({ students: classmate }) => (classmate ? [classmate] : []))
          .filter((classmate) => classmate.id !== studentId)
          .map((classmate) => ({
            id: classmate.id,
            name: classmate.name,
            photoPath: classmate.photo_path,
          })),
      },
    ];
  });
  return withFamiliarFacesFirst(mine);
}

/**
 * Lists familiar faces first in each Section's Classmates: those the Student shared a Section with in a past Term
 * (before the current one), most such Sections first. Everyone else follows by name.
 */
export function withFamiliarFacesFirst(sections: MySection[], today: Date = new Date()): MySection[] {
  const now = termOrder(termNameOn(today));
  const pastShared = new Map<string, Set<string>>();
  for (const section of sections.filter((section) => termOrder(section.term.name) < now)) {
    for (const classmate of section.classmates) {
      pastShared.set(classmate.id, (pastShared.get(classmate.id) ?? new Set()).add(section.id));
    }
  }
  const familiarity = (classmateId: string, sectionId: string) => {
    const shared = pastShared.get(classmateId);
    return shared ? shared.size - (shared.has(sectionId) ? 1 : 0) : 0;
  };
  return sections.map((section) => ({
    ...section,
    classmates: [...section.classmates].sort(
      (a, b) =>
        familiarity(b.id, section.id) - familiarity(a.id, section.id) || (a.name ?? '').localeCompare(b.name ?? ''),
    ),
  }));
}

/** My Sections grouped by Term, in calendar order, each Term's Sections sorted by Course. */
export function groupByTerm(sections: MySection[]): TermGroup[] {
  const groups = new Map<string, TermGroup>();
  for (const section of sections) {
    const group = groups.get(section.term.id) ?? { term: section.term, sections: [] };
    group.sections.push(section);
    groups.set(section.term.id, group);
  }
  return [...groups.values()]
    .sort((a, b) => termOrder(a.term.name) - termOrder(b.term.name))
    .map((group) => ({
      term: group.term,
      sections: group.sections.sort(
        (a, b) =>
          a.course.subject.localeCompare(b.course.subject) ||
          a.course.number.localeCompare(b.course.number, 'en', { numeric: true }),
      ),
    }));
}

export type TermGroup = { term: Term; sections: MySection[] };

/**
 * The Term a date falls in, the way CUNY's calendar splits the year: Spring runs January to May,
 * Summer June to August, and Fall September to December. Dec 5, 2026 is in "Fall 2026".
 */
export function termNameOn(date: Date): string {
  const month = date.getMonth(); // 0 = January
  const season = month <= 4 ? 'Spring' : month <= 7 ? 'Summer' : 'Fall';
  return `${season} ${date.getFullYear()}`;
}

export type TermTab = TermGroup & { when: 'past' | 'current' | 'next' };

/**
 * My Sections as one tab per Term in calendar order (past Terms on the left, next Term on the right), and the
 * tab to open first: the current Term, else the nearest Term before it, else the first. A next Term only
 * appears once the Student has registered for it, since only Terms with Sections get a tab.
 */
export function termTabs(sections: MySection[], today: Date = new Date()): { tabs: TermTab[]; openIndex: number } {
  const now = termOrder(termNameOn(today));
  const tabs = groupByTerm(sections).map((group): TermTab => {
    const order = termOrder(group.term.name);
    return { ...group, when: order < now ? 'past' : order === now ? 'current' : 'next' };
  });
  const current = tabs.findIndex((tab) => tab.when === 'current');
  const lastPast = tabs.map((tab) => tab.when).lastIndexOf('past');
  return { tabs, openIndex: current >= 0 ? current : Math.max(lastPast, 0) };
}

/** Enrolls the signed-in Student in a Section on their Home Campus, through the add-section server function. */
export async function addSection(db: CunyClient, sectionId: string): Promise<void> {
  await invokeSectionFunction(db, 'add-section', sectionId, 'Could not add that Section.');
}

/** Calls a server function, turning its refusal into an error whose message the app can show as-is. */
async function invokeSectionFunction(db: CunyClient, name: string, sectionId: string, fallback: string): Promise<void> {
  const { error } = await db.functions.invoke(name, { body: { sectionId } });
  if (!error) {
    return;
  }
  if (error instanceof FunctionsHttpError) {
    const body = await (error.context as Response).json().catch(() => null);
    throw new Error(typeof body?.error === 'string' ? body.error : fallback);
  }
  throw new Error(fallback);
}

const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function weekdayIndex(day: string | undefined): number {
  return day === undefined ? weekdays.length : weekdays.indexOf(day);
}

/** "TuTh 8:30 AM – 9:45 AM" */
export function formatMeeting(meeting: Meeting): string {
  return `${meeting.days.join('')} ${formatTime(meeting.startTime)} – ${formatTime(meeting.endTime)}`;
}

/** "14:30:00" → "2:30 PM" */
function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const meridiem = hours >= 12 ? 'PM' : 'AM';
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${meridiem}`;
}

export const instructionModeLabels: Record<InstructionMode, string> = {
  in_person: 'In person',
  online: 'Online',
  hybrid: 'Hybrid',
};

/** "PSYCH 10000" */
export function courseCode(course: Pick<Course, 'subject' | 'number'>): string {
  return `${course.subject} ${course.number}`;
}
