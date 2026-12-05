// @CUNYConnect (#64): a Student mentions the Assistant in a Section Chat and it replies in that chat.
// Right after the Student's own message reaches Stream, the app asks the ask-assistant server function to answer it.
// The server checks everything again (the chat, the mention, the daily limit), so this only decides when to ask.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import type { Channel } from 'stream-chat';

import { supabase } from './supabase';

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
