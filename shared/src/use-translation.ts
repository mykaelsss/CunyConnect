import { useEffect, useSyncExternalStore } from 'react';

import { keyFor, type ShownTranslation, type TranslationTarget, type Translations } from './translate';

/**
 * The translation to show under this text, or none, fetching it when it shows.
 * `auto` says the app guessed this text isn't in the reader's language; pass a null target for text that can't be translated.
 */
export function useTranslation(
  translations: Translations,
  target: TranslationTarget | null,
  text: string,
  auto: boolean,
): ShownTranslation {
  useSyncExternalStore(translations.subscribe, translations.getVersion, translations.getVersion);
  const shown = target !== null && translations.isShown(target, text, auto);
  const key = target ? keyFor(target, text) : '';
  useEffect(() => {
    if (shown && target) translations.request(target, text);
    // The key covers the target and the text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [translations, shown, key]);
  return target ? translations.get(target, text, auto) : { translation: null, shown: false };
}
