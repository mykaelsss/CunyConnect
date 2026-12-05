// Seeds Umarbin's demo Sections (scripts/demo-sections/content.ts) in every Term, each with 20 to 30 Students
// (creating the fictional extra Students first), and puts each new member in the Section Chat on Stream. Safe to
// re-run, like a Rails db:seed built on find_or_create_by: Students, Terms, Courses, Sections and enrollments that
// already exist are left alone. It touches Stream only for new enrollments in these Sections' chats.
//
// Run from supabase/ against the local stack:   node --env-file=functions/.env scripts/seed-my-sections.ts
// Against hosted, add its credentials:           node --env-file=functions/.env --env-file=.env.hosted scripts/seed-my-sections.ts
import type { ChatAdapter, ChatUser } from '../functions/_shared/chat.ts';
import { chatUserFor } from '../functions/_shared/chat-students.ts';
import {
  SECTION_CHAT_CREATOR,
  SECTION_FOR_CHAT_COLUMNS,
  sectionChatId,
  sectionChatName,
  toSectionForChat,
  type SectionForChat,
} from '../functions/_shared/section-chat.ts';
import { CLASS_SIZE, EXTRA_STUDENTS, OWNER, SECTIONS, type DemoSection } from './demo-sections/content.ts';
import { nodeChatAdapter, serviceDatabase, streamServerClient, supabaseCredentials } from './support/environment.ts';

const stream = streamServerClient();
const chat: ChatAdapter = nodeChatAdapter(stream);
const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);
const storageUrl = process.env.APP_SUPABASE_URL ?? url;
const password = process.env.DEMO_STUDENT_PASSWORD ?? 'cuny-connect-local';

const campusId = await single(database.from('campuses').select('id').eq('short_code', 'BMCC'), 'the BMCC Campus');

// 1. The extra Students who fill out each roster. Creating a confirmed account creates the Student row (like Devise
// plus an after_create callback); the profile is written only on creation, so a re-run leaves them alone.
const idsByEmail = await authIdsByEmail();
for (const extra of EXTRA_STUDENTS.filter((extra) => !idsByEmail.has(extra.email))) {
  const { data, error } = await database.auth.admin.createUser({
    email: extra.email,
    password,
    email_confirm: true, // pre-verified, so no code is ever emailed
    user_metadata: { home_campus_id: campusId },
    app_metadata: { has_password: true }, // or the app asks them to create a password
  });
  if (error) {
    throw error;
  }
  idsByEmail.set(extra.email, data.user.id);
  const update = await database
    .from('students')
    .update({ name: extra.name, major: extra.major, class_year: extra.classYear })
    .eq('id', data.user.id);
  if (update.error) {
    throw update.error;
  }
  await addProfilePhoto(data.user.id, extra.photo);
  console.log(`Created ${extra.name} (${extra.email})`);
}

// Students by email. Anyone missing (say, a local stack without the team's demo accounts) is skipped with a note.
const emails = [
  ...new Set([OWNER, ...SECTIONS.flatMap((section) => section.members), ...EXTRA_STUDENTS.map((extra) => extra.email)]),
];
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
const pool = emails.filter((email) => email !== OWNER && byEmail.has(email));

// 2. Enrollments: each Section's explicit members, topped up from the pool to a class size between CLASS_SIZE.min
// and .max. The picks come from a random generator seeded by the Section, so every run picks the same Students.
const joined: { section: SectionForChat; newIds: string[] }[] = [];
for (const section of SECTIONS) {
  const sectionId = await findOrCreateSection(section);
  const random = seededRandom(`${section.term} ${section.subject} ${section.number} ${section.classNumber ?? section.fallbackNumber}`);
  const size = CLASS_SIZE.min + Math.floor(random() * (CLASS_SIZE.max - CLASS_SIZE.min + 1));
  const chosen = [OWNER, ...section.members.filter((email) => byEmail.has(email))];
  for (const email of shuffled(pool, random)) {
    if (chosen.length >= size) {
      break;
    }
    if (!chosen.includes(email)) {
      chosen.push(email);
    }
  }
  const members = chosen.map((email) => byEmail.get(email)!);

  // ignoreDuplicates skips existing enrollments, so the rows that come back are only the new ones.
  const { data: inserted, error } = await database
    .from('enrollments')
    .upsert(
      members.map((student) => ({ student_id: student.id, section_id: sectionId, campus_id: campusId })),
      { onConflict: 'student_id,section_id', ignoreDuplicates: true },
    )
    .select('student_id');
  if (error) {
    throw error;
  }
  const forChat = toSectionForChat(
    (await single(database.from('sections').select(SECTION_FOR_CHAT_COLUMNS).eq('id', sectionId), 'the Section')) as never,
  );
  joined.push({ section: forChat, newIds: inserted.map((row) => row.student_id) });
  console.log(`${section.term} ${section.subject} ${section.number} (#${forChat.classNumber}): ${members.length} members, ${inserted.length} new`);
}

// 3. Section Chats on Stream, as add-section would, but only for the new enrollments and in bulk, so Stream's rate
// limit isn't hit (a re-run makes no Stream calls at all).
const newIds = [...new Set(joined.flatMap(({ newIds }) => newIds))];
if (newIds.length > 0) {
  const chatUsers: ChatUser[] = students
    .filter((student) => newIds.includes(student.id))
    .map((student) =>
      chatUserFor(
        { id: student.id, homeCampusId: student.home_campus_id, name: student.name, photoPath: student.photo_path },
        storageUrl,
      ),
    );
  const everyone = [SECTION_CHAT_CREATOR, ...chatUsers];
  for (let start = 0; start < everyone.length; start += 100) {
    await stream.upsertUsers(everyone.slice(start, start + 100));
  }
  for (const { section, newIds: ids } of joined.filter(({ newIds }) => newIds.length > 0)) {
    const channelId = sectionChatId(section);
    await chat.getOrCreateChannel(channelId, ids, {
      name: sectionChatName(section),
      created_by_id: SECTION_CHAT_CREATOR.id,
    });
    await chat.addMembers(channelId, ids);
  }
  console.log(`Section Chats: ${newIds.length} Students joined.`);
}
console.log('My Sections demo data is ready.');

/** A repeatable random number generator (mulberry32) seeded by a string, so the same seed gives the same picks. */
function seededRandom(seed: string): () => number {
  let state = [...seed].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy (Fisher-Yates) using the given random number generator. */
function shuffled<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Uploads a randomuser.me portrait as the Student's profile photo, as seed-demo-chats does. A failure only warns. */
async function addProfilePhoto(id: string, photo: string): Promise<void> {
  try {
    const response = await fetch(`https://randomuser.me/api/portraits/${photo}.jpg`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const path = `${id}/demo.jpg`;
    const upload = await database.storage
      .from('profile-photos')
      .upload(path, await response.arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
    if (upload.error) {
      throw upload.error;
    }
    const { error } = await database.from('students').update({ photo_path: path }).eq('id', id);
    if (error) {
      throw error;
    }
  } catch (error) {
    console.warn(`No profile photo for ${id}: ${error}`);
  }
}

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
