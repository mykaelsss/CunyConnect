// Fills the demo with chat history: creates the fictional Students in scripts/demo-chats/content.ts, enrolls them
// (and the two sign-in Students from seed.sql) in a few Fall 2026 Sections, mirrors those Sections into Section Chats
// on Stream, and posts the messages and Direct Messages from content.ts. Safe to re-run, like a Rails db:seed that
// uses find_or_create_by: Students, enrollments, chats and messages that already exist are left as they are.
//
// Run from supabase/, after `npm run db:start` (or with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for hosted):
//   node --env-file=functions/.env scripts/seed-demo-chats.ts
// Demo Students sign in with DEMO_STUDENT_PASSWORD if it is set, otherwise with cuny-connect-local like seed.sql's.
import type { ChatAdapter, ChatUser } from '../functions/_shared/chat.ts';
import { chatUserFor } from '../functions/_shared/chat-students.ts';
import {
  joinSectionChat,
  SECTION_FOR_CHAT_COLUMNS,
  type SectionForChat,
  sectionChatId,
  toSectionForChat,
} from '../functions/_shared/section-chat.ts';
import { directMessageChannelId } from '../functions/start-direct-message/handler.ts';
import {
  DEMO_STUDENTS,
  type DemoMessage,
  type DemoSection,
  DIRECT_MESSAGES,
  SECTION_CHATS,
  SIGN_IN_STUDENTS,
  type StudentKey,
} from './demo-chats/content.ts';
import { nodeChatAdapter, serviceDatabase, streamServerClient, supabaseCredentials } from './support/environment.ts';

const stream = streamServerClient();
const chat: ChatAdapter = nodeChatAdapter(stream);
const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);
// Avatars load from the phone, so use the URL the app reaches (see functions/.env.example).
const storageUrl = process.env.APP_SUPABASE_URL ?? url;
const password = process.env.DEMO_STUDENT_PASSWORD ?? 'cuny-connect-local';
let backdate = true;

const campusIds = await idsByName('campuses', 'short_code');
const termIds = await idsByName('terms', 'name');

// 1. Students. Supabase Auth owns accounts (like Devise), and creating a confirmed account creates the Student row.
const authUsers = await allAuthUsersByEmail();
const studentIds = new Map<StudentKey, string>();
for (const [key, student] of Object.entries(SIGN_IN_STUDENTS) as [StudentKey, { email: string }][]) {
  const id = authUsers.get(student.email);
  if (!id) {
    throw new Error(`${student.email} is missing. Run \`npm run db:reset\` so seed.sql creates it.`);
  }
  studentIds.set(key, id);
}
for (const [key, student] of Object.entries(DEMO_STUDENTS) as [StudentKey, (typeof DEMO_STUDENTS)[keyof typeof DEMO_STUDENTS]][]) {
  let id = authUsers.get(student.email);
  if (!id) {
    const { data, error } = await database.auth.admin.createUser({
      email: student.email,
      password,
      email_confirm: true, // pre-verified, so no code is ever emailed
      user_metadata: { home_campus_id: campusIds.get(student.campus) },
    });
    if (error) {
      throw error;
    }
    id = data.user.id;
    console.log(`Created ${student.name} (${student.email})`);
  }
  studentIds.set(key, id);

  // Always write the profile, so edits to content.ts show up on the next run.
  const { error } = await database
    .from('students')
    .update({
      name: student.name,
      major: student.major,
      class_year: student.classYear,
      bio: student.bio,
      student_type: student.studentType,
      transferred_from_campus_id: student.transferredFrom ? campusIds.get(student.transferredFrom) : null,
    })
    .eq('id', id);
  if (error) {
    throw error;
  }
}

// Stream users for every Student, with name, Home Campus and photo, as Get Chat Token makes them.
const chatUsers = await loadChatUsers();
await stream.upsertUsers([...chatUsers.values()]);

// 2. Section Chats: enroll the members, mirror into Stream, then post the history.
for (const { section, members, messages } of SECTION_CHATS) {
  const { sectionId, sectionForChat } = await findSection(section);
  const rows = members.map((key) => ({
    student_id: studentId(key),
    section_id: sectionId,
    campus_id: campusIds.get(section.campus)!,
  }));
  const { error } = await database
    .from('enrollments')
    .upsert(rows, { onConflict: 'student_id,section_id', ignoreDuplicates: true });
  if (error) {
    throw error;
  }

  for (const key of members) {
    await joinSectionChat(chat, sectionForChat, chatUsers.get(studentId(key))!);
  }
  const channelId = sectionChatId(sectionForChat);
  const sent = await postMissingMessages(channelId, messages);
  console.log(`${section.label} (${channelId}): ${members.length} members, ${sent} new messages`);
}

// 3. Direct Messages, with the same channel id the app's Start Direct Message uses for the pair.
for (const { between, messages } of DIRECT_MESSAGES) {
  const [one, other] = between.map(studentId);
  const channelId = await directMessageChannelId(one, other);
  await chat.getOrCreateChannel(channelId, [one, other]);
  const sent = await postMissingMessages(channelId, messages);
  console.log(`Direct Message ${between.join(' ↔ ')} (${channelId}): ${sent} new messages`);
}

console.log('Demo chats are ready. Sign in as test.student@hunter.cuny.edu or other.student@stu.bmcc.cuny.edu.');

function studentId(key: StudentKey): string {
  const id = studentIds.get(key);
  if (!id) {
    throw new Error(`content.ts mentions a Student "${key}" it does not define.`);
  }
  return id;
}

async function loadChatUsers(): Promise<Map<string, ChatUser>> {
  const { data, error } = await database
    .from('students')
    .select('id, home_campus_id, name, photo_path')
    .in('id', [...studentIds.values()]);
  if (error) {
    throw error;
  }
  return new Map(
    data.map((row) => [
      row.id,
      chatUserFor({ id: row.id, homeCampusId: row.home_campus_id, name: row.name, photoPath: row.photo_path }, storageUrl),
    ]),
  );
}

/**
 * Posts the messages a channel does not have yet. Each has a fixed id (channel id + its place in content.ts),
 * so a second run finds them and skips them, like a unique index in Mongo.
 */
async function postMissingMessages(channelId: string, messages: DemoMessage[]): Promise<number> {
  const channel = stream.channel('messaging', channelId);
  const { messages: existing } = await channel.query({ messages: { limit: 300 } });
  const existingIds = new Set(existing.map((message) => message.id));

  let sent = 0;
  for (const [index, message] of messages.entries()) {
    const id = `${channelId}-demo-${index}`;
    if (existingIds.has(id)) {
      continue;
    }
    const createdAt = new Date(Date.now() - message.minutesAgo * 60_000).toISOString();
    const toSend = { id, text: message.text, user_id: studentId(message.from) };
    if (backdate) {
      try {
        // Backdating makes the chat read as the last couple of days, not the last minute.
        await channel.sendMessage({ ...toSend, created_at: createdAt }, { skip_push: true });
        sent += 1;
        continue;
      } catch (error) {
        if (!String(error).includes('created_at')) {
          throw error;
        }
        console.warn('Stream would not backdate messages, so they show the time this script ran.');
        backdate = false;
      }
    }
    await channel.sendMessage(toSend, { skip_push: true });
    sent += 1;
  }
  return sent;
}

async function findSection(section: DemoSection): Promise<{ sectionId: string; sectionForChat: SectionForChat }> {
  const { data, error } = await database
    .from('sections')
    .select(`id, ${SECTION_FOR_CHAT_COLUMNS}`)
    .eq('campus_id', campusIds.get(section.campus)!)
    .eq('term_id', termIds.get(section.term)!)
    .eq('class_number', section.classNumber)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw new Error(`No ${section.term} Section ${section.classNumber} (${section.label}) at ${section.campus}.`);
  }
  return { sectionId: data.id, sectionForChat: toSectionForChat(data as never) };
}

async function idsByName(table: 'campuses' | 'terms', column: 'short_code' | 'name'): Promise<Map<string, string>> {
  const { data, error } = await database.from(table).select(`id, ${column}`);
  if (error) {
    throw error;
  }
  return new Map((data as Record<string, string>[]).map((row) => [row[column], row.id]));
}

/** Every account's id by email. listUsers pages like Rails' find_each, so read until a short page. */
async function allAuthUsersByEmail(): Promise<Map<string, string>> {
  const byEmail = new Map<string, string>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) {
      throw error;
    }
    data.users.forEach((user) => user.email && byEmail.set(user.email, user.id));
    if (data.users.length < 1000) {
      return byEmail;
    }
  }
}
