// Makes every Club Chat on Stream match club_members in Supabase: creates missing Club Chats, adds missing Members and
// removes Students who are no longer Members. Run it after Members change server-side (seeds, approvals). Safe to
// re-run, like an idempotent rake task. Clubs with no Members get no chat yet.
//
// Run from supabase/:  node --env-file=functions/.env scripts/sync-club-chats.ts
// Against hosted:      node --env-file=functions/.env --env-file=.env.hosted scripts/sync-club-chats.ts
import type { ChatUser } from '../functions/_shared/chat.ts';
import { chatUserFor } from '../functions/_shared/chat-students.ts';
import { clubChatId, type ClubForChat, joinClubChat, leaveClubChat } from '../functions/_shared/club-chat.ts';
import { nodeChatAdapter, serviceDatabase, streamServerClient, supabaseCredentials } from './support/environment.ts';

const stream = streamServerClient();
const chat = nodeChatAdapter(stream);
const { url, serviceRoleKey } = supabaseCredentials();
const database = serviceDatabase(url, serviceRoleKey);

const { data: rows, error } = await database
  .from('club_members')
  .select('club_id, clubs (id, name), students (id, home_campus_id, name, photo_path)');
if (error) throw error;

const clubs = new Map<string, { club: ClubForChat; members: ChatUser[] }>();
for (const row of rows as unknown as MemberRow[]) {
  const entry = clubs.get(row.club_id) ?? { club: row.clubs, members: [] };
  const s = row.students;
  entry.members.push(
    chatUserFor(
      { id: s.id, homeCampusId: s.home_campus_id, name: s.name, photoPath: s.photo_path },
      process.env.APP_SUPABASE_URL ?? url,
    ),
  );
  clubs.set(row.club_id, entry);
}

for (const { club, members } of clubs.values()) {
  for (const member of members) await joinClubChat(chat, club, member);

  const current = new Set(members.map((m) => m.id));
  const { members: inChat } = await stream.channel('messaging', clubChatId(club)).queryMembers({});
  const stale = inChat.map((m) => m.user_id!).filter((id) => !current.has(id));
  for (const studentId of stale) await leaveClubChat(chat, club, studentId);

  console.log(`${club.name}: ${members.length} Members` + (stale.length ? `, removed ${stale.length}` : ''));
}
console.log(`Synced ${clubs.size} Club Chats.`);

type MemberRow = {
  club_id: string;
  clubs: ClubForChat;
  students: { id: string; home_campus_id: string; name: string | null; photo_path: string | null };
};
