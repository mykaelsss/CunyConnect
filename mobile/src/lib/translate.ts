// The mobile app's translation store (see @cuny-connect/shared/translate) and the chat long-press menu items.
import { readerLanguage, shouldAutoTranslateMessage, type ReaderLanguage } from '@cuny-connect/shared/language-guess';
import {
  canTranslateMessage,
  deviceLanguage,
  Translations,
  type TranslationTarget,
} from '@cuny-connect/shared/translate';
import { useTranslation as useSharedTranslation } from '@cuny-connect/shared/use-translation';
import type { MessageActionsParams, MessageActionType } from 'stream-chat-expo';

import { useSignedInStudent } from './session';
import { supabase } from './supabase';

const translations = new Translations(supabase);

/** The reader's language: their Preferred Language from Settings, or the phone's. */
export function useReaderLanguage(): ReaderLanguage {
  const student = useSignedInStudent();
  return readerLanguage(student?.preferredLanguage ?? null, deviceLanguage());
}

/** The translation to show under this text, or null to show none. See the shared useTranslation. */
export function useTranslation(target: TranslationTarget | null, text: string, auto: boolean) {
  return useSharedTranslation(translations, target, text, auto);
}

/** Shows the translation of this text even if the app didn't think it needed one. */
export function showTranslation(target: TranslationTarget, text: string) {
  translations.show(target, text);
}

/** Hides the translation of this text, automatic or not. */
export function hideTranslation(target: TranslationTarget, text: string) {
  translations.hide(target, text);
}

// ---- Chat long-press menu -------------------------------------------------------------------------------

/** Set by the chat screen, so the long-press menu knows the reader's language. */
let chatReader: ReaderLanguage | null = null;
export function setChatReader(reader: ReaderLanguage) {
  chatReader = reader;
}

/**
 * The long-press menu items for a message: Stream's defaults plus Translate or Hide translation.
 * Pass `withTranslate(messageActions)` to <Channel messageActions>.
 */
export function withTranslate(defaults: (params: MessageActionsParams) => MessageActionType[]) {
  return (params: MessageActionsParams): MessageActionType[] => {
    const { message, isMyMessage } = params;
    const actions = defaults(params);
    if (!canTranslateMessage(message)) return actions;
    const text = message.text ?? '';
    const target = { messageId: message.id };
    const auto = !isMyMessage && chatReader !== null && shouldAutoTranslateMessage(message, chatReader);
    const shown = translations.isShown(target, text, auto);
    actions.unshift(
      shown
        ? {
            actionType: 'hideTranslation',
            title: 'Hide translation',
            type: 'standard',
            action: () => hideTranslation(target, text),
          }
        : {
            actionType: 'translate',
            title: 'Translate',
            type: 'standard',
            action: () => showTranslation(target, text),
          },
    );
    return actions;
  };
}
