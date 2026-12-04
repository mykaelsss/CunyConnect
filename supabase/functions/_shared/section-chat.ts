// Section Chats: the group conversation for a Section, whose members are exactly the Students enrolled in it.
// Supabase's enrollments table is the source of truth; these functions mirror one enrollment change into Stream
// (see docs/adr/0001). Like a Rails service object: no database access here, so tests can run it with the fake adapter.
import type { ChatAdapter } from './chat.ts';

/** What a Section Chat needs to know about its Section. */
export type SectionForChat = {
  campusShortCode: string; // HTR
  termName: string; // Spring 2027
  classNumber: number; // 12345, unique within a Campus and Term
  courseSubject: string; // PSYCH
  courseNumber: string; // 10000
  courseTitle: string; // Introduction to Psychology
};

export type StudentForChat = { id: string; name: string | null };

/**
 * The Stream user every Section Chat is created by. It owns the channels but is never a member,
 * so no Student becomes owner of a Section Chat and can change who is in it.
 */
export const SECTION_CHAT_CREATOR = { id: 'cuny-connect', name: 'CUNY Connect' };

/**
 * One Stream channel id per Section, from Campus + Term + class number, such as `section-htr-spring-2027-12345`.
 * Stream ids allow only letters, digits, `-`, `_` and `!`, up to 64 characters.
 */
export function sectionChatId({ campusShortCode, termName, classNumber }: SectionForChat): string {
  const term = termName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `section-${campusShortCode.toLowerCase()}-${term}-${classNumber}`;
}

/** The name the Chats tab shows, such as `PSYCH 10000 · Introduction to Psychology`. */
export function sectionChatName({ courseSubject, courseNumber, courseTitle }: SectionForChat): string {
  return `${courseSubject} ${courseNumber} · ${courseTitle}`;
}

/** Puts a Student into their Section's Section Chat, creating the chat the first time anyone joins. Safe to repeat. */
export async function joinSectionChat(chat: ChatAdapter, section: SectionForChat, student: StudentForChat) {
  const channelId = sectionChatId(section);
  // Stream only accepts members it already knows, so make sure both users exist first.
  await Promise.all([
    chat.upsertUser(SECTION_CHAT_CREATOR),
    chat.upsertUser({ id: student.id, name: student.name ?? 'CUNY Student' }),
  ]);
  await chat.getOrCreateChannel(channelId, [student.id], {
    name: sectionChatName(section),
    created_by_id: SECTION_CHAT_CREATOR.id,
  });
  // getOrCreateChannel leaves an existing channel's members alone, so join it explicitly.
  await chat.addMembers(channelId, [student.id]);
}

/** Takes a Student out of their Section's Section Chat. Their earlier messages stay in it. */
export async function leaveSectionChat(chat: ChatAdapter, section: SectionForChat, studentId: string) {
  await chat.removeMembers(sectionChatId(section), [studentId]);
}

/** The columns to select from `sections` for a Section Chat, like an `includes(:campus, :term, :course)` in Rails. */
export const SECTION_FOR_CHAT_COLUMNS =
  'class_number, campuses (short_code), terms (name), courses (subject, number, title)';

type SectionForChatRow = {
  class_number: number;
  campuses: { short_code: string } | null;
  terms: { name: string } | null;
  courses: { subject: string; number: string; title: string } | null;
};

/** Turns a row selected with SECTION_FOR_CHAT_COLUMNS into a SectionForChat. */
export function toSectionForChat(row: SectionForChatRow): SectionForChat {
  if (!row.campuses || !row.terms || !row.courses) {
    throw new Error(`Section ${row.class_number} is missing its Campus, Term or Course.`);
  }
  return {
    campusShortCode: row.campuses.short_code,
    termName: row.terms.name,
    classNumber: row.class_number,
    courseSubject: row.courses.subject,
    courseNumber: row.courses.number,
    courseTitle: row.courses.title,
  };
}
