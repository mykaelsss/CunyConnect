// Makes every Section Chat on Stream match the enrollments in Supabase: creates missing Section Chats, adds missing
// Students and removes Students who are no longer enrolled. Use it once after deploying Section Chats, for
// enrollments made before then, or any time the two drift apart. Safe to re-run (like an idempotent rake task).
//
// Run from supabase/:  node --env-file=functions/.env scripts/sync-section-chats.ts
// It reads STREAM_API_KEY and STREAM_API_SECRET from that file. Against hosted Supabase, also set SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY; otherwise it uses the local stack that `npm run db:start` runs.
import type { ChatUser } from '../functions/_shared/chat.ts';
import { chatUserFor } from '../functions/_shared/chat-students.ts';
import {
  joinSectionChat,
  leaveSectionChat,
  SECTION_FOR_CHAT_COLUMNS,
  type SectionForChat,
  sectionChatId,
  toSectionForChat,
} from '../functions/_shared/section-chat.ts';
import { nodeChatAdapter, serviceDatabase, streamServerClient, supabaseCredentials } from './support/environment.ts';

const stream = streamServerClient();
const chat = nodeChatAdapter(stream);
const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);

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

