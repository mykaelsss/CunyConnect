// Makes every Section Chat on Stream match the enrollments in Supabase: creates missing Section Chats, adds missing
// Students and removes Students who are no longer enrolled. Use it once after deploying Section Chats, for
// enrollments made before then, or any time the two drift apart. Safe to re-run (like an idempotent rake task).
//
// Run from supabase/:  node --env-file=functions/.env scripts/sync-section-chats.ts
// It reads STREAM_API_KEY and STREAM_API_SECRET from that file. Against hosted Supabase, also set SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY; otherwise it uses the local stack that `npm run db:start` runs.
import { execFileSync } from 'node:child_process';

import { createClient } from '@supabase/supabase-js';
import { StreamChat } from 'stream-chat';

import type { ChatAdapter, ChatUser } from '../functions/_shared/chat.ts';
import { chatUserFor } from '../functions/_shared/chat-students.ts';
import {
  joinSectionChat,
  leaveSectionChat,
  SECTION_FOR_CHAT_COLUMNS,
  type SectionForChat,
  sectionChatId,
  toSectionForChat,
} from '../functions/_shared/section-chat.ts';

const stream = StreamChat.getInstance(required('STREAM_API_KEY'), required('STREAM_API_SECRET'));
const { url, serviceRoleKey } = supabaseCredentials();
const database = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

// The same calls the server functions' Stream adapter makes (functions/_shared/chat.ts), with Node's import.
const chat: ChatAdapter = {
  async upsertUser(user) {
    await stream.upsertUser(user);
  },
  async createToken(userId) {
    return stream.createToken(userId);
  },
  async getOrCreateChannel(id, memberIds, data = {}) {
    const channel = stream.channel('messaging', id, { members: memberIds, created_by_id: memberIds[0], ...data });
    await channel.create();
    return channel.cid;
  },
  async addMembers(channelId, userIds) {
    await stream.channel('messaging', channelId).addMembers(userIds);
  },
  async removeMembers(channelId, userIds) {
    await stream.channel('messaging', channelId).removeMembers(userIds);
  },
  async blockedUserIds(userId) {
    const { blocks } = await stream.getBlockedUsers(userId);
    return blocks.map((block) => block.blocked_user_id);
  },
};

// Every enrollment, with its Student and Section, grouped by Section.
const { data: enrollments, error } = await database
  .from('enrollments')
  .select(`section_id, students (id, home_campus_id, name, photo_path), sections (${SECTION_FOR_CHAT_COLUMNS})`);
if (error) {
  throw error;
}
const sections = new Map<string, { section: SectionForChat; students: ChatUser[] }>();
for (const enrollment of enrollments as unknown as EnrollmentRow[]) {
  const entry = sections.get(enrollment.section_id) ?? {
    section: toSectionForChat(enrollment.sections),
    students: [],
  };
  const student = enrollment.students;
  entry.students.push(
    chatUserFor(
      { id: student.id, homeCampusId: student.home_campus_id, name: student.name, photoPath: student.photo_path },
      process.env.APP_SUPABASE_URL ?? url,
    ),
  );
  sections.set(enrollment.section_id, entry);
}

for (const { section, students } of sections.values()) {
  for (const student of students) {
    await joinSectionChat(chat, section, student);
  }

  // Anyone else in the chat is no longer enrolled.
  const enrolled = new Set(students.map((student) => student.id));
  const { members } = await stream.channel('messaging', sectionChatId(section)).queryMembers({});
  const stale = members.map((member) => member.user_id!).filter((id) => !enrolled.has(id));
  for (const studentId of stale) {
    await leaveSectionChat(chat, section, studentId);
  }

  console.log(
    `${sectionChatId(section)}: ${students.length} enrolled` + (stale.length ? `, removed ${stale.length}` : ''),
  );
}
console.log(`Synced ${sections.size} Section Chats.`);

type EnrollmentRow = {
  section_id: string;
  students: { id: string; home_campus_id: string; name: string | null; photo_path: string | null };
  sections: Parameters<typeof toSectionForChat>[0];
};

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Set ${name} (see the comment at the top of this script).`);
  }
  return value;
}

function supabaseCredentials(): { url: string; serviceRoleKey: string } {
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { url: process.env.SUPABASE_URL, serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY };
  }
  const status = JSON.parse(
    execFileSync('node_modules/.bin/supabase', ['status', '--output', 'json'], { encoding: 'utf8' }),
  );
  return { url: status.API_URL, serviceRoleKey: status.SERVICE_ROLE_KEY };
}
