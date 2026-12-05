// Club Chats: the group conversation for a Club, whose members are exactly the Club's Members (club_members).
// Supabase is the source of truth and these functions mirror it into Stream (docs/adr/0001), the same way
// section-chat.ts does for Sections. No database access here, so tests run it against the fake chat adapter.
import type { ChatAdapter, ChatUser } from './chat.ts';
import { SECTION_CHAT_CREATOR } from './section-chat.ts';

/** What a Club Chat needs to know about its Club. */
export type ClubForChat = { id: string; name: string };

/**
 * One Stream channel id per Club, such as `club-0b6c…` (5 + 36 characters, inside Stream's 64).
 * Must match clubChatCid in mobile/src/lib/clubs.ts.
 */
export function clubChatId({ id }: Pick<ClubForChat, 'id'>): string {
  return `club-${id}`;
}

/** Puts a Member into their Club's Club Chat, creating it the first time. Safe to repeat. */
export async function joinClubChat(chat: ChatAdapter, club: ClubForChat, student: ChatUser) {
  const channelId = clubChatId(club);
  // The same non-member creator as Section Chats, so no Student owns the chat and can change who is in it.
  await Promise.all([chat.upsertUser(SECTION_CHAT_CREATOR), chat.upsertUser(student)]);
  await chat.getOrCreateChannel(channelId, [student.id], { name: club.name, created_by_id: SECTION_CHAT_CREATOR.id });
  await chat.addMembers(channelId, [student.id]);
}

/** Takes a Student out of a Club Chat. Their earlier messages stay in it. */
export async function leaveClubChat(chat: ChatAdapter, club: Pick<ClubForChat, 'id'>, studentId: string) {
  await chat.removeMembers(clubChatId(club), [studentId]);
}
