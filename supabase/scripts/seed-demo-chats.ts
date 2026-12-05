// Fills the demo (issue #11): creates the fictional Students in scripts/demo-chats/content.ts with profile photos,
// enrolls them (and the two sign-in Students from seed.sql) in Fall 2026 and Spring 2027 Sections, mirrors those
// Sections into Section Chats on Stream, posts the messages and Direct Messages from content.ts, and fills both
// Campus Feeds with the Posts, comments and likes in feed.ts. Safe to re-run, like a Rails db:seed that uses
// find_or_create_by: Students, enrollments, chats, messages and Posts that already exist are left as they are.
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
import { commentId, POSTS, replyId, type DemoComment } from './demo-chats/feed.ts';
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
  await addProfilePhoto(id, student.photo);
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

// 4. Campus Feeds: Posts, then comments, then likes. Fixed ids make the inserts skip what is already there.
const postRows = POSTS.map((post) => ({
  id: post.id,
  author_id: studentId(post.from),
  campus_id: campusIds.get(studentCampus(post.from))!,
  body: post.text,
  created_at: minutesAgo(post.minutesAgo),
}));
// Comments, then their replies depth-first (#96), so every reply comes after the comment it answers.
type CommentRow = { id: string; post_id: string; parent_id: string | null; author_id: string; body: string; created_at: string };
const commentRows: CommentRow[] = [];
const commentLikeRows: { comment_id: string; student_id: string; created_at: string }[] = [];
const deletedIds: string[] = [];
POSTS.forEach((post, postIndex) => {
  const postNumber = Number(post.id.slice(-12));
  let replies = 0;
  const add = (comment: DemoComment, id: string, parentId: string | null) => {
    commentRows.push({
      id,
      post_id: post.id,
      parent_id: parentId,
      author_id: studentId(comment.from),
      body: comment.text,
      created_at: minutesAgo(comment.minutesAgo),
    });
    for (const [n, key] of (comment.likedBy ?? []).entries()) {
      // Likes arrive one minute apart after the comment, so the latest liker is well defined.
      commentLikeRows.push({ comment_id: id, student_id: studentId(key), created_at: minutesAgo(comment.minutesAgo - n - 1) });
    }
    if (comment.deleted) deletedIds.push(id);
    for (const reply of comment.replies ?? []) add(reply, replyId(postNumber, ++replies), id);
  };
  post.comments.forEach((comment, index) => add(comment, commentId(postIndex + 1, index + 1), null));
});
const likeRows = POSTS.flatMap((post) => post.likedBy.map((key) => ({ post_id: post.id, student_id: studentId(key) })));
for (const [table, rows, onConflict] of [
  ['posts', postRows, 'id'],
  ['comments', commentRows, 'id'],
  ['likes', likeRows, 'post_id,student_id'],
  ['comment_likes', commentLikeRows, 'comment_id,student_id'],
] as const) {
  const { error } = await database.from(table).upsert(rows as never, { onConflict, ignoreDuplicates: true });
  if (error) {
    throw error;
  }
}
// Deleting a comment with replies keeps it as "Comment deleted"; doing it again changes nothing.
if (deletedIds.length) {
  const { error } = await database.from('comments').delete().in('id', deletedIds);
  if (error) throw error;
}
console.log(
  `Campus Feeds: ${postRows.length} Posts, ${commentRows.length} comments and replies, ${likeRows.length} Post likes, ${commentLikeRows.length} comment likes, ${deletedIds.length} deleted`,
);

console.log(`
Demo data is ready. Every Student's password is ${password === 'cuny-connect-local' ? 'cuny-connect-local' : 'DEMO_STUDENT_PASSWORD'}.
  Demo Transfer Student (BMCC → Hunter, Spring 2027): ${DEMO_STUDENTS.camila.email}
  Seeded test Students: test.student@stu-mail.hunter.cuny.edu, other.student@stu-mail.bmcc.cuny.edu`);

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function studentCampus(key: StudentKey): 'HTR' | 'BMCC' {
  return ({ ...SIGN_IN_STUDENTS, ...DEMO_STUDENTS } as Record<StudentKey, { campus: 'HTR' | 'BMCC' }>)[key].campus;
}

/**
 * Gives a demo Student a stock portrait from randomuser.me, once: like attaching an Active Storage file in a seed.
 * Skipped if they already have a photo; if the download fails the Student just keeps their initials.
 */
async function addProfilePhoto(id: string, photo: string): Promise<void> {
  const { data: row } = await database.from('students').select('photo_path').eq('id', id).single();
  if (row?.photo_path) {
    return;
  }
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
    const createdAt = minutesAgo(message.minutesAgo);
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
