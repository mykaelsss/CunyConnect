'use client';

// The web app's translation store (see @cuny-connect/shared/translate).
import { readerLanguage, type ReaderLanguage } from '@cuny-connect/shared/language-guess';
import { deviceLanguage, Translations, type TranslationTarget } from '@cuny-connect/shared/translate';
import { useTranslation as useSharedTranslation } from '@cuny-connect/shared/use-translation';

import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

export const translations = new Translations(supabase);

/** The reader's language: their Preferred Language from Settings, or the browser's. */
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
