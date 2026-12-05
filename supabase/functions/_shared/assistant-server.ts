// What ask-assistant and share-assistant-answer share to act as CUNYConnect in Stream. Deno only.
import { StreamChat } from 'npm:stream-chat@8';

import { ASSISTANT, type AssistantPost, assistantChatUser } from './assistant.ts';
import { chat } from './section-chat-server.ts';
import { storageUrl } from './students.ts';

export const stream = StreamChat.getInstance(Deno.env.get('STREAM_API_KEY')!, Deno.env.get('STREAM_API_SECRET')!);

/** Stream needs the Assistant to exist before it posts. Once per warm function is enough. */
let assistantUserReady: Promise<void> | null = null;
export function ensureAssistantUser() {
  assistantUserReady ??= chat.upsertUser(assistantChatUser(storageUrl)).catch((error) => {
    assistantUserReady = null;
    throw error;
  });
  return assistantUserReady;
}

/** The URL of a channel's endpoint, such as ".../channels/messaging/section-.../message". */
export function channelUrl(cid: string, endpoint: string): string {
  const [type, id] = cid.split(':');
  return `${stream.baseURL}/channels/${type}/${encodeURIComponent(id)}/${endpoint}`;
}

/**
 * Posts as CUNYConnect, with Stream's raw request: the channel helpers keep channels in the shared client between
 * requests, so a warm function could carry one request's messages into another.
 */
export async function postAsAssistant({ id, cid, text, quotedMessageId, mentionedId, data }: AssistantPost) {
  await ensureAssistantUser();
  await stream.post(channelUrl(cid, 'message'), {
    message: {
      ...data,
      ...(id && { id }),
      text,
      user_id: ASSISTANT.id,
      ...(quotedMessageId && { quoted_message_id: quotedMessageId }),
      ...(mentionedId && { mentioned_users: [mentionedId] }),
    },
  });
}
