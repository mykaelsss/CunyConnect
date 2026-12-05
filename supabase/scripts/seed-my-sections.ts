// Seeds Umarbin's demo Sections (scripts/demo-sections/content.ts) in every Term, with Classmates, and puts each
// member in the Section Chat on Stream, as add-section would. Safe to re-run, like a Rails db:seed built on
// find_or_create_by: Terms, Courses, Sections and enrollments that already exist are left alone. It touches Stream
// only for these Sections' chats (and their members' Stream users).
//
// Run from supabase/ against the local stack:   node --env-file=functions/.env scripts/seed-my-sections.ts
// Against hosted, add its credentials:           node --env-file=functions/.env --env-file=.env.hosted scripts/seed-my-sections.ts
import type { ChatAdapter } from '../functions/_shared/chat.ts';
import { chatUserFor } from '../functions/_shared/chat-students.ts';
import { joinSectionChat, SECTION_FOR_CHAT_COLUMNS, toSectionForChat } from '../functions/_shared/section-chat.ts';
import { OWNER, SECTIONS, type DemoSection } from './demo-sections/content.ts';
import { nodeChatAdapter, serviceDatabase, streamServerClient, supabaseCredentials } from './support/environment.ts';

const stream = streamServerClient();
const chat: ChatAdapter = nodeChatAdapter(stream);
const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);
const storageUrl = process.env.APP_SUPABASE_URL ?? url;

const campusId = await single(database.from('campuses').select('id').eq('short_code', 'BMCC'), 'the BMCC Campus');

// Students by email. Anyone missing (say, a local stack without the team's demo accounts) is skipped with a note.
const emails = [...new Set([OWNER, ...SECTIONS.flatMap((section) => section.members)])];
const idsByEmail = await authIdsByEmail();
const students = await rows(
  database
    .from('students')
    .select('id, home_campus_id, name, photo_path')
    .in('id', emails.flatMap((email) => idsByEmail.get(email) ?? [])),
);
const byEmail = new Map(
  emails.flatMap((email) => {
    const student = students.find((row) => row.id === idsByEmail.get(email));
    return student ? [[email, student] as const] : [];
  }),
);
for (const email of emails.filter((email) => !byEmail.has(email))) {
  console.warn(`Skipping ${email}: no such Student here.`);
}
if (!byEmail.has(OWNER)) {
  throw new Error(`${OWNER} must exist first.`);
}

for (const section of SECTIONS) {
  const sectionId = await findOrCreateSection(section);
  const members = [OWNER, ...section.members].flatMap((email) => byEmail.get(email) ?? []);

  const { error } = await database.from('enrollments').upsert(
    members.map((student) => ({ student_id: student.id, section_id: sectionId, campus_id: campusId })),
    { onConflict: 'student_id,section_id', ignoreDuplicates: true },
  );
  if (error) {
    throw error;
  }

  const forChat = toSectionForChat(
    (await single(database.from('sections').select(SECTION_FOR_CHAT_COLUMNS).eq('id', sectionId), 'the Section')) as never,
  );
  for (const student of members) {
    const user = chatUserFor(
      { id: student.id, homeCampusId: student.home_campus_id, name: student.name, photoPath: student.photo_path },
      storageUrl,
    );
    await joinSectionChat(chat, forChat, user);
  }
  console.log(`${section.term} ${section.subject} ${section.number} (#${forChat.classNumber}): ${members.length} members`);
}
console.log('My Sections demo data is ready.');

/** Every account's id by email (Supabase Auth owns emails, like Devise). listUsers pages, so read until a short page. */
async function authIdsByEmail(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      throw error;
    }
    data.users.forEach((user) => user.email && ids.set(user.email, user.id));
    if (data.users.length < 1000) {
      return ids;
    }
  }
}

/** The Section's id: the real class number if given, else the Course's existing Section in the Term, else a new one. */
async function findOrCreateSection(section: DemoSection): Promise<string> {
  const termId = await findOrCreate('terms', { name: section.term }, 'name');
  const courseId = await findOrCreate(
    'courses',
    { campus_id: campusId, subject: section.subject, number: section.number, title: section.title },
    'campus_id,subject,number',
  );

  // Ask for exact rows, like Rails find_by: a whole Term can pass the API's 1,000-row limit.
  const inTerm = () =>
    database.from('sections').select('id, course_id, class_number').eq('campus_id', campusId).eq('term_id', termId);
  const wanted = section.classNumber ?? section.fallbackNumber!;
  const [atNumber] = await rows(inTerm().eq('class_number', wanted));
  if (atNumber && atNumber.course_id !== courseId) {
    throw new Error(`${section.term} class number ${wanted} already belongs to another Course.`);
  }
  const existing =
    atNumber ??
    (section.classNumber === undefined
      ? (await rows(inTerm().eq('course_id', courseId).order('class_number').limit(1)))[0]
      : undefined);
  if (existing) {
    await fillInDetails(existing.id, section);
    return existing.id;
  }

  const created = await single(
    database
      .from('sections')
      .insert({
        course_id: courseId,
        campus_id: campusId,
        term_id: termId,
        class_number: wanted,
        section_code: section.sectionCode,
        instruction_mode: section.mode,
      })
      .select('id'),
    'the new Section',
  );
  await fillInDetails(created, section);
  return created;
}

/**
 * Gives a Section the demo instructor and meeting times, but only where it has none, so real catalog data and
 * earlier runs are left alone (a second run changes nothing).
 */
async function fillInDetails(sectionId: string, section: DemoSection): Promise<void> {
  if (section.instructor) {
    const { error } = await database
      .from('sections')
      .update({ instructor: section.instructor })
      .eq('id', sectionId)
      .is('instructor', null);
    if (error) {
      throw error;
    }
  }
  if (section.meetings?.length) {
    const existing = await rows(database.from('section_meetings').select('id').eq('section_id', sectionId).limit(1));
    if (existing.length === 0) {
      const { error } = await database.from('section_meetings').insert(
        section.meetings.map((meeting) => ({
          section_id: sectionId,
          days: meeting.days,
          start_time: meeting.start,
          end_time: meeting.end,
          room: meeting.room,
        })),
      );
      if (error) {
        throw error;
      }
    }
  }
}

/** Inserts the row unless one with the same unique columns exists (keeping the existing one), and returns its id. */
async function findOrCreate(table: 'terms' | 'courses', row: Record<string, string>, onConflict: string): Promise<string> {
  const { error } = await database.from(table).upsert(row as never, { onConflict, ignoreDuplicates: true });
  if (error) {
    throw error;
  }
  let query = database.from(table).select('id');
  for (const column of onConflict.split(',')) {
    query = query.eq(column, row[column]);
  }
  return single(query, `the ${table} row`);
}

async function rows<T extends Record<string, any>>(query: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return data ?? [];
}

async function single(query: PromiseLike<{ data: any[] | null; error: unknown }>, what: string): Promise<any> {
  const [first] = await rows(query);
  if (!first) {
    throw new Error(`Could not find ${what}.`);
  }
  return first.id ?? first;
}
