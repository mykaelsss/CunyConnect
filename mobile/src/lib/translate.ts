import { FunctionsHttpError } from '@supabase/supabase-js';
import type { LocalMessage, MessageResponse } from 'stream-chat';
import type { MessageActionsParams, MessageActionType } from 'stream-chat-expo';
import { Alert } from 'react-native';

import { supabase } from './supabase';

/** Where a translated message keeps its original text, on the local copy only. Stream never sees this field. */
const ORIGINAL_TEXT = 'cuny_original_text';

/** The device's language, such as "es-US". The server uses the Student's Preferred Language instead when one is set. */
function deviceLanguage(): string {
  return Intl.DateTimeFormat().resolvedOptions().locale ?? 'en';
}

/** What the app can translate: a chat message, a Campus Feed Post or a comment. */
export type TranslationTarget = { messageId: string } | { postId: string } | { commentId: string };

/** Asks the translate-message server function (Claude runs there, so its key never ships in the app). */
export async function fetchTranslation(target: TranslationTarget): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ translatedText: string }>('translate-message', {
    body: { ...target, language: deviceLanguage() },
  });
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    throw new Error(body?.error ?? 'Translation failed. Please try again.');
  }
  if (error || !data?.translatedText) {
    throw error ?? new Error('Translation failed. Please try again.');
  }
  return data.translatedText;
}

/**
 * The long-press menu items for a message: Stream's defaults plus Translate (or Show original).
 * Pass `withTranslate(messageActions)` to <Channel messageActions>.
 * Translating swaps the text on this device only, like changing a React component's state, not the database.
 */
export function withTranslate(defaults: (params: MessageActionsParams) => MessageActionType[]) {
  return (params: MessageActionsParams): MessageActionType[] => {
    const { message, updateMessage } = params;
    const actions = defaults(params);
    const original = (message as unknown as Record<string, unknown>)[ORIGINAL_TEXT] as string | undefined;

    if (original !== undefined) {
      actions.unshift({
        actionType: 'showOriginal',
        title: 'Show original',
        type: 'standard',
        action: () => updateMessage({ ...message, text: original, [ORIGINAL_TEXT]: undefined } as LocalMessage),
      });
    } else if (message.text?.trim() && message.type !== 'deleted' && message.status !== 'failed') {
      actions.unshift({
        actionType: 'translate',
        title: 'Translate',
        type: 'standard',
        action: async () => {
          try {
            const translated = await fetchTranslation({ messageId: message.id });
            updateMessage({
              ...message,
              text: `${translated}\n\n_Translated · hold for original_`,
              [ORIGINAL_TEXT]: message.text,
            } as LocalMessage | MessageResponse);
          } catch (cause) {
            Alert.alert('Could not translate', cause instanceof Error ? cause.message : 'Please try again.');
          }
        },
      });
    }
    return actions;
  };
}
