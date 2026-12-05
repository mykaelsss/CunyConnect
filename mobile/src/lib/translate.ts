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

/** Each Preferred Language's code, in the same form the server saves on chat messages (see readerLanguage). */
const preferredLanguageCodes: Record<string, string> = {
  English: 'en',
  Spanish: 'es',
  'Chinese (Simplified)': 'zh-Hans',
  'Chinese (Traditional)': 'zh-Hant',
  Bengali: 'bn',
  'Haitian Creole': 'ht',
  Russian: 'ru',
  Arabic: 'ar',
  Korean: 'ko',
  French: 'fr',
  Urdu: 'ur',
};

/**
 * The language a Student reads, as a code such as "es" or "zh-Hant": their Preferred Language when set,
 * otherwise the device's language. Translate turns text into this same language on the server.
 */
export function readerLanguage(preferredLanguage: string | null | undefined): string {
  const preferred = preferredLanguage ? preferredLanguageCodes[preferredLanguage] : undefined;
  if (preferred) return preferred;
  const [base, ...rest] = deviceLanguage().split(/[-_]/);
  const language = base.toLowerCase();
  if (language !== 'zh') return language;
  // Chinese is told apart by its script: Traditional in Taiwan, Hong Kong and Macau, or when the locale says so.
  return rest.some((part) => ['Hant', 'TW', 'HK', 'MO'].includes(part)) ? 'zh-Hant' : 'zh-Hans';
}

/** Where the server saves the language a chat message is written in (detect-message-language). */
const MESSAGE_LANGUAGE = 'cuny_language';

/**
 * Whether a chat message is written in a language other than the reader's, so a Translate link is worth showing.
 * False while the server has not named the message's language yet, or when it reads the same in any language ("und").
 */
export function isInAnotherLanguage(message: LocalMessage, reader: string): boolean {
  const language = (message as unknown as Record<string, unknown>)[MESSAGE_LANGUAGE];
  if (typeof language !== 'string' || language === 'und') return false;
  // Plain "zh" (no script named) counts as the reader's language for any Chinese reader.
  return language !== reader && !(language === 'zh' && reader.startsWith('zh-'));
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

/** The text a chat message had before it was translated on this device, or undefined if it is not translated. */
export function originalTextOf(message: LocalMessage): string | undefined {
  return (message as unknown as Record<string, unknown>)[ORIGINAL_TEXT] as string | undefined;
}

/** Whether a chat message can be translated: someone else's text message that is sent and not deleted. */
export function canTranslateChatMessage(message: LocalMessage, isMyMessage: boolean): boolean {
  return (
    !isMyMessage && !!message.text?.trim() && message.type !== 'deleted' && message.status !== 'failed'
  );
}

type UpdateMessage = (message: LocalMessage | MessageResponse) => void;

/**
 * Swaps a chat message's text for its translation, on this device only, like changing a React component's state.
 * The original is kept on the local copy, so Show original can bring it back. Throws if translating fails.
 */
export async function translateChatMessage(message: LocalMessage, updateMessage: UpdateMessage) {
  const translated = await fetchTranslation({ messageId: message.id });
  updateMessage({ ...message, text: translated, [ORIGINAL_TEXT]: message.text } as LocalMessage);
}

/** Puts back the text a translated chat message had. */
export function showOriginalChatMessage(message: LocalMessage, updateMessage: UpdateMessage) {
  const original = originalTextOf(message);
  if (original === undefined) return;
  updateMessage({ ...message, text: original, [ORIGINAL_TEXT]: undefined } as LocalMessage);
}

/**
 * The long-press menu items for a message: Stream's defaults plus Translate (or Show original).
 * Pass `withTranslate(messageActions)` to <Channel messageActions>.
 * ChatTranslateLink offers the same two actions right on the message.
 */
export function withTranslate(defaults: (params: MessageActionsParams) => MessageActionType[]) {
  return (params: MessageActionsParams): MessageActionType[] => {
    const { message, updateMessage, isMyMessage } = params;
    const actions = defaults(params);

    if (originalTextOf(message) !== undefined) {
      actions.unshift({
        actionType: 'showOriginal',
        title: 'Show original',
        type: 'standard',
        action: () => showOriginalChatMessage(message, updateMessage),
      });
    } else if (canTranslateChatMessage(message, isMyMessage)) {
      actions.unshift({
        actionType: 'translate',
        title: 'Translate',
        type: 'standard',
        action: async () => {
          try {
            await translateChatMessage(message, updateMessage);
          } catch (cause) {
            Alert.alert('Could not translate', cause instanceof Error ? cause.message : 'Please try again.');
          }
        },
      });
    }
    return actions;
  };
}
