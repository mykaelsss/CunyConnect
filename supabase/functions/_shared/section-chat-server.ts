// What add-section and remove-section share for Section Chats: the real Stream adapter, and loading a Section and
// Student from the database in the shape section-chat.ts wants.
import { type ChatAdapter, createStreamChatAdapter } from './chat.ts';
import { SECTION_FOR_CHAT_COLUMNS, type SectionForChat, type StudentForChat, toSectionForChat } from './section-chat.ts';
import { database } from './server-function.ts';

export const chat: ChatAdapter = streamOrSkip();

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
  return { upsertUser: skip, createToken: async () => '', getOrCreateChannel: skip, addMembers: skip, removeMembers: skip };
}

export async function loadSectionForChat(sectionId: string): Promise<SectionForChat> {
  const { data, error } = await database.from('sections').select(SECTION_FOR_CHAT_COLUMNS).eq('id', sectionId).single();
  if (error) {
    throw error;
  }
  return toSectionForChat(data as never);
}

export async function loadStudentForChat(studentId: string): Promise<StudentForChat> {
  const { data, error } = await database.from('students').select('id, name').eq('id', studentId).single();
  if (error) {
    throw error;
  }
  return data;
}
