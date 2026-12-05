// The Assistant as chat knows it: the Stream user it posts as, and each Student's Assistant Chat (#65).
// No Deno or npm imports, so Vitest can load it.
import type { ChatAdapter } from './chat.ts';

/** The Stream user the Assistant posts as. Students see it as CUNYConnect. */
export const ASSISTANT = { id: 'cuny-connect-assistant', name: 'CUNYConnect' };

/** Where the Assistant's profile picture lives: public app-images bucket, file in supabase/storage/app-images. */
export const ASSISTANT_IMAGE_PATH = 'app-images/cuny-connect-assistant.png';

/** The Assistant as Stream should show it, with its picture loaded from the Supabase URL the app reaches. */
export function assistantChatUser(storageUrl: string) {
  return { ...ASSISTANT, image: `${storageUrl}/storage/v1/object/public/${ASSISTANT_IMAGE_PATH}` };
}

/**
 * The Stream channel id of a Student's one Assistant Chat, such as `assistant-a0000000-…`.
 * A uuid is 36 characters, well inside the 64 Stream allows.
 */
export function assistantChatId(studentId: string): string {
  return `assistant-${studentId}`;
}

/** The cid of a Student's Assistant Chat, as Stream names a channel: "messaging:assistant-…". */
export function assistantChatCid(studentId: string): string {
  return `messaging:${assistantChatId(studentId)}`;
}

/**
 * Makes sure a Student has their Assistant Chat, creating it the first time. Safe to repeat.
 * Its only members are the Student and CUNYConnect, and CUNYConnect owns it, so the Student can never add anyone,
 * and no other Student can read it. The Student must already exist on Stream.
 */
export async function openAssistantChat(chat: ChatAdapter, storageUrl: string, studentId: string): Promise<string> {
  const assistant = assistantChatUser(storageUrl);
  await chat.upsertUser(assistant);
  const id = assistantChatId(studentId);
  const members = [studentId, ASSISTANT.id];
  let existing = await chat.channelInfo(id);
  // Anyone can make a messaging channel with this id from their app before the Student first connects. Its maker
  // owns it and could always add themselves back, so a chat CUNYConnect did not make is deleted and made again.
  if (existing && existing.createdById !== ASSISTANT.id) {
    await chat.deleteChannel(id);
    existing = null;
  }
  const cid = await chat.getOrCreateChannel(id, members, {
    name: ASSISTANT.name,
    image: assistant.image,
    created_by_id: ASSISTANT.id,
  });
  if (existing) {
    // Only the Student and CUNYConnect stay in it, so no one else ever reads it.
    const others = existing.memberIds.filter((memberId) => !members.includes(memberId));
    const missing = members.filter((memberId) => !existing.memberIds.includes(memberId));
    if (others.length) await chat.removeMembers(id, others);
    if (missing.length) await chat.addMembers(id, missing);
  }
  return cid;
}

/** A message the Assistant posts. */
export type AssistantPost = {
  /** The Stream id to give it, when the server needs to know it in advance. */
  id?: string;
  cid: string;
  text: string;
  quotedMessageId?: string;
  mentionedId?: string;
  /** Custom fields the app reads, such as where a private answer was asked. */
  data?: Record<string, unknown>;
};
