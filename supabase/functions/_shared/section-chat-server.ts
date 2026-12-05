// What add-section and remove-section share for Section Chats: the real Stream adapter, and loading a Section and
// Student from the database in the shape section-chat.ts wants. Deno only.
import type { ChatAdapter, ChatUser } from './chat.ts';
import { chatUserFor } from './chat-students.ts';
import { SECTION_FOR_CHAT_COLUMNS, type SectionForChat, sectionChatId, toSectionForChat } from './section-chat.ts';
import { database, ServerFunctionError } from './server-function.ts';
import { createStreamChatAdapter } from './stream-chat.ts';
import { findStudent, storageUrl } from './students.ts';

export const chat: ChatAdapter = streamOrSkip();

export async function loadSectionForChat(sectionId: string): Promise<SectionForChat> {
  const { data, error } = await database.from('sections').select(SECTION_FOR_CHAT_COLUMNS).eq('id', sectionId).single();
  if (error) {
    throw error;
  }
  return toSectionForChat(data as never);
}

/** Whether the Student is enrolled in the Section a Section Chat belongs to. Leaving a Section deletes its enrollment. */
export async function isInSectionChat(cid: string, studentId: string): Promise<boolean> {
  const { data, error } = await database
    .from('enrollments')
    .select(`sections (${SECTION_FOR_CHAT_COLUMNS})`)
    .eq('student_id', studentId);
  if (error) throw error;
  return ((data ?? []) as unknown as { sections: Parameters<typeof toSectionForChat>[0] | null }[]).some(
    ({ sections: row }) => row && `messaging:${sectionChatId(toSectionForChat(row))}` === cid,
  );
}

/** The Student as Stream shows them: profile name, photo and Home Campus, the same as Get Chat Token sends. */
export async function loadChatUser(studentId: string): Promise<ChatUser> {
  const student = await findStudent(studentId);
  if (!student) {
    throw new ServerFunctionError(403, 'Only Students can add Sections.');
  }
  return chatUserFor(student, storageUrl);
}

/**
 * Without Stream keys in functions/.env (say, a teammate working only on Sections), Add and Remove Section still work
 * and Section Chats are skipped with a warning. Run scripts/sync-section-chats.ts later to catch Stream up.
 */
function streamOrSkip(): ChatAdapter {
  const apiKey = Deno.env.get('STREAM_API_KEY');
  const apiSecret = Deno.env.get('STREAM_API_SECRET');
  if (apiKey && apiSecret) {
    return createStreamChatAdapter(apiKey, apiSecret);
  }
  const skip = async () => console.warn('STREAM_API_KEY is not set, so Section Chats are not updated.');
  return {
    upsertUser: skip,
    createToken: async () => '',
    getOrCreateChannel: async (id) => (await skip(), `messaging:${id}`),
    addMembers: skip,
    removeMembers: skip,
    channelInfo: async () => null,
    deleteChannel: skip,
    blockedUserIds: async () => [],
  };
}
