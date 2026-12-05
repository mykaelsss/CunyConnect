// @CUNYConnect (#64): a Student mentions the Assistant in a Section Chat and it replies in that chat.
// Right after the Student's own message reaches Stream, the app asks the ask-assistant server function to answer it.
// The server checks everything again (the chat, the mention, the daily limit), so this only decides when to ask.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import {
  createMentionsMiddleware,
  MentionsSearchSource,
  type Channel,
  type InstanceSetupFunction,
  type SearchQueryOptions,
  type TextComposerMiddleware,
  type UserResponse,
} from 'stream-chat';

import { supabase } from './supabase';

/** The Assistant's Stream user, as the ask-assistant server function creates it, picture included. */
const ASSISTANT = {
  id: 'cuny-connect-assistant',
  name: 'CUNYConnect',
  image: supabase.storage.from('app-images').getPublicUrl('cuny-connect-assistant.png').data.publicUrl,
};

/**
 * Stream's @ list only offers the chat's members, and the Assistant is not one.
 * This list puts CUNYConnect first while what follows the @ could still be its name.
 */
class AssistantMentionsSearchSource extends MentionsSearchSource {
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
        this.toUserSuggestion(ASSISTANT as UserResponse, searchQuery),
        ...result.items.filter((item) => item.id !== ASSISTANT.id),
      ],
    };
  }
}

const mentionedUserId = (user: string | { id: string }) => (typeof user === 'string' ? user : user.id);

/**
 * Register with client.config.setSetupFunction('messageComposer', ...).
 * In a Section Chat's main composer, @ offers CUNYConnect. Choosing it writes "@CUNYConnect" into the text,
 * which is what the server looks for. The Assistant is left out of the message's mentioned users,
 * because it is not a member of the chat and need not exist on Stream yet.
 */
export const offerAssistantMention: InstanceSetupFunction<'messageComposer'> = ({ composer }) => {
  if (!isSectionChat(composer.channel.id) || composer.threadId) return;
  const { channel } = composer;
  composer.textComposer.middlewareExecutor.replace([
    // Same id as Stream's mentions middleware, so it takes that one's place. The cast is the one Stream's own executor makes.
    createMentionsMiddleware(channel, {
      searchSource: new AssistantMentionsSearchSource(channel),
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

async function askAssistant(messageId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('ask-assistant', { body: { messageId } });
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    throw new Error(body?.error ?? 'CUNYConnect could not answer. Please try again.');
  }
  if (error) throw error;
}

/**
 * While a Section Chat is open, answers the signed-in Student's own messages that mention @CUNYConnect.
 * Stream sends message.new once the message is saved, so the server can read it. Only the asker sees an error,
 * such as having used today's questions.
 */
export function useAssistantMentions(channel: Channel, studentId: string | undefined) {
  useEffect(() => {
    if (!studentId || !isSectionChat(channel.id)) return;
    const subscription = channel.on('message.new', (event) => {
      const message = event.message;
      if (!message || message.user?.id !== studentId || message.parent_id || !mentionsAssistant(message.text)) {
        return;
      }
      askAssistant(message.id).catch((cause) =>
        Alert.alert(
          "CUNYConnect couldn't answer",
          cause instanceof Error ? cause.message : 'Check your connection and try again.',
        ),
      );
    });
    return () => subscription.unsubscribe();
  }, [channel, studentId]);
}
