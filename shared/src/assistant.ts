// CUNYConnect, the Assistant. A Student asks it with @CUNYConnect in a Section Chat (#64), or in their own private
// Assistant Chat (#65), where questions that need their own information are answered and can be shared back.
// Right after the Student's own message reaches Stream, the app asks the ask-assistant server function to answer it.
// The server checks everything again (the chat, the mention, the daily limit), so this only decides when to ask.
import { FunctionsHttpError } from '@supabase/supabase-js';
import {
  createMentionsMiddleware,
  MentionsSearchSource,
  type Channel,
  type InstanceSetupFunction,
  type SearchQueryOptions,
  type TextComposerMiddleware,
  type UserResponse,
} from 'stream-chat';

import type { CunyClient } from './client';

/** The Assistant's Stream user, as the ask-assistant server function creates it. */
export const ASSISTANT = {
  id: 'cuny-connect-assistant',
  name: 'CUNYConnect',
};

/** The Assistant's picture, as the ask-assistant server function saves it on Stream. */
export function assistantImageUrl(db: CunyClient): string {
  return db.storage.from('app-images').getPublicUrl('cuny-connect-assistant.png').data.publicUrl;
}

/**
 * Stream's @ list only offers the chat's members, and the Assistant is not one.
 * This list puts CUNYConnect first while what follows the @ could still be its name.
 */
class AssistantMentionsSearchSource extends MentionsSearchSource {
  constructor(
    channel: Channel,
    private readonly assistant: typeof ASSISTANT & { image: string },
  ) {
    super(channel);
  }

  async query(searchQuery: string, queryOptions: SearchQueryOptions = {}) {
    const isFirstPage = (this.offset ?? 0) === 0;
    const result = await super.query(searchQuery, queryOptions);
    if (queryOptions.signal?.aborted || !isFirstPage || !this.matchesPrefixSearchQuery(ASSISTANT.name, searchQuery)) {
      return result;
    }
    return {
      ...result,
      items: [
        // A suggestion only needs the id and name; the rest of a Stream user is filled in by the server.
        this.toUserSuggestion(this.assistant as UserResponse, searchQuery),
        ...result.items.filter((item) => item.id !== ASSISTANT.id),
      ],
    };
  }
}

const mentionedUserId = (user: string | { id: string }) => (typeof user === 'string' ? user : user.id);

/**
 * Register with client.config.setSetupFunction('messageComposer', offerAssistantMention(assistantImageUrl(db))).
 * In a Section Chat's main composer, @ offers CUNYConnect. Choosing it writes "@CUNYConnect" into the text,
 * which is what the server looks for. The Assistant is left out of the message's mentioned users,
 * because it is not a member of the chat and need not exist on Stream yet.
 */
export const offerAssistantMention =
  (assistantImage: string): InstanceSetupFunction<'messageComposer'> =>
  ({ composer }) => {
  if (!isSectionChat(composer.channel.id) || composer.threadId) return;
  const { channel } = composer;
  composer.textComposer.middlewareExecutor.replace([
    // Same id as Stream's mentions middleware, so it takes that one's place. The cast is the one Stream's own executor makes.
    createMentionsMiddleware(channel, {
      searchSource: new AssistantMentionsSearchSource(channel, { ...ASSISTANT, image: assistantImage }),
    }) as TextComposerMiddleware,
  ]);
  composer.compositionMiddlewareExecutor.use({
    id: 'cuny-connect/assistant-mention',
    handlers: {
      compose: ({ state, next }) => {
        const mentioned = state.message.mentioned_users as (string | { id: string })[] | undefined;
        if (!mentioned?.some((user) => mentionedUserId(user) === ASSISTANT.id)) return next(state);
        return next({
          ...state,
          message: {
            ...state.message,
            mentioned_users: mentioned.filter((user) => mentionedUserId(user) !== ASSISTANT.id),
          } as typeof state.message,
        });
      },
    },
  });
};

/** "@CUNYConnect" as its own word, not inside an email address such as help@CUNYConnect.edu. Same as the server's. */
const mentionPattern = /(?<![\w@.])@cunyconnect(?![\w@])/i;

export function mentionsAssistant(text: string | undefined): boolean {
  return Boolean(text) && mentionPattern.test(text!);
}

/** Section Chats only: Direct Messages start with "dm-" and Club chats with "club-". */
export function isSectionChat(channelId: string | undefined): boolean {
  return Boolean(channelId?.startsWith('section-'));
}

/** The id of a Student's own Assistant Chat with CUNYConnect, which Get Chat Token creates for each of them. */
export function assistantChatId(studentId: string): string {
  return `assistant-${studentId}`;
}

export function assistantChatCid(studentId: string): string {
  return `messaging:${assistantChatId(studentId)}`;
}

export function isAssistantChat(channelId: string | undefined): boolean {
  return Boolean(channelId?.startsWith('assistant-'));
}

/** Calls a server function, turning its error into one with the message the server wrote for the Student. */
async function invoke<T>(db: CunyClient, name: string, body: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await db.functions.invoke<T>(name, { body });
  if (error instanceof FunctionsHttpError) {
    const response = await error.context.json().catch(() => null);
    throw new Error(response?.error ?? fallback);
  }
  if (error) throw error;
  return data as T;
}

async function askAssistant(db: CunyClient, messageId: string): Promise<void> {
  await invoke(db, 'ask-assistant', { messageId }, 'CUNYConnect could not answer. Please try again.');
}

/** A custom field CUNYConnect put on a message. Stream may keep custom fields on the message or under `custom`. */
function customField(message: object, name: string): unknown {
  const fields = message as Record<string, unknown>;
  return (fields.custom as Record<string, unknown> | undefined)?.[name] ?? fields[name];
}

/** Where a private answer in the Assistant Chat was asked, when it answers a Section Chat question. */
export type AskedIn = { cid: string; name: string; question: string };

export function askedInOf(message: object): AskedIn | null {
  const askedIn = customField(message, 'asked_in') as Partial<AskedIn> | undefined;
  return typeof askedIn?.cid === 'string' && typeof askedIn.name === 'string'
    ? { cid: askedIn.cid, name: askedIn.name, question: askedIn.question ?? '' }
    : null;
}

/** Whether the Student already shared this private answer into its Section Chat. */
export function isSharedAnswer(message: object): boolean {
  return typeof customField(message, 'shared_message_id') === 'string';
}

/** The Section Chat a private draft is for, and whether the Student already sent it. */
export function assistantDraftOf(message: object) {
  const draft = customField(message, 'assistant_draft') as { cid?: unknown; name?: unknown } | undefined;
  if (typeof draft?.cid !== 'string' || typeof draft.name !== 'string') return null;
  return { name: draft.name, sent: typeof customField(message, 'sent_message_id') === 'string' };
}

export function sendAssistantDraft(db: CunyClient, draftId: string): Promise<{ cid: string; messageId: string }> {
  return invoke(db, 'send-assistant-draft', { draftId }, 'Could not send that draft. Please try again.');
}

/** The Student a Section Chat note says CUNYConnect answered privately, or null for any other message. */
export function sentPrivatelyTo(message: object): string | null {
  const studentId = customField(message, 'sent_privately_to');
  return typeof studentId === 'string' ? studentId : null;
}

/**
 * Share to chat: posts CUNYConnect's private answer, unchanged, into the Section Chat it was asked in.
 * Answers that chat and the shared message, to take the Student back to.
 */
export function shareAssistantAnswer(db: CunyClient, messageId: string): Promise<{ cid: string; messageId: string }> {
  return invoke(db, 'share-assistant-answer', { messageId }, 'Could not share that answer. Please try again.');
}

/** Whether CUNYConnect should answer this message, which the Student just sent in this chat. */
function isQuestion(channelId: string | undefined, studentId: string, text: string | undefined) {
  if (channelId === assistantChatId(studentId)) return Boolean(text?.trim());
  return isSectionChat(channelId) && mentionsAssistant(text);
}

/**
 * While a chat is open, sends the signed-in Student's own questions to CUNYConnect: every message in their Assistant
 * Chat, and mentions of @CUNYConnect in a Section Chat. Stream sends message.new once the message is saved, so the
 * server can read it. Only the asker sees an error, such as having used today's questions, through `onError`.
 * Returns a function that stops watching.
 */
export function watchAssistantQuestions(
  db: CunyClient,
  channel: Channel,
  studentId: string | undefined,
  onError: (message: string) => void,
): () => void {
  if (!studentId || !(isSectionChat(channel.id) || channel.id === assistantChatId(studentId))) return () => {};
  const subscription = channel.on('message.new', (event) => {
    const message = event.message;
    if (!message || message.user?.id !== studentId || message.parent_id || !isQuestion(channel.id, studentId, message.text)) {
      return;
    }
    askAssistant(db, message.id).catch((cause) =>
      onError(cause instanceof Error ? cause.message : 'Check your connection and try again.'),
    );
  });
  return () => subscription.unsubscribe();
}
