/**
 * A cheap, on-phone guess at what language a piece of text is in, so the app only asks Claude to translate
 * text that probably isn't in the reader's language (#17 automatic translation).
 * No network, no model: it looks at the alphabet ("script") and at very common words, the way you might
 * spot Spanish by "que", "el" and "¿". It can be wrong; the server double-checks and answers "same language"
 * when it was, and that answer is cached, so a wrong guess costs one small Claude call per message, once.
 */

export type Script = 'Latin' | 'Han' | 'Hangul' | 'Kana' | 'Cyrillic' | 'Arabic' | 'Bengali' | 'Devanagari' | 'Greek' | 'Hebrew' | 'Thai' | 'Other';

/** Latin-alphabet languages we can tell apart by their common words. */
type LatinLanguage = 'en' | 'es' | 'fr' | 'ht' | 'pt' | 'it';

export type LanguageGuess =
  | { script: 'Latin'; language: LatinLanguage | 'other' }
  | { script: Exclude<Script, 'Latin'> }
  | null; // too little text to tell (emoji, a name, "ok", a course code…)

const scriptPatterns: [Exclude<Script, 'Latin' | 'Other'>, RegExp][] = [
  ['Hangul', /\p{Script=Hangul}/u],
  ['Kana', /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
  ['Han', /\p{Script=Han}/u],
  ['Cyrillic', /\p{Script=Cyrillic}/u],
  ['Arabic', /\p{Script=Arabic}/u],
  ['Bengali', /\p{Script=Bengali}/u],
  ['Devanagari', /\p{Script=Devanagari}/u],
  ['Greek', /\p{Script=Greek}/u],
  ['Hebrew', /\p{Script=Hebrew}/u],
  ['Thai', /\p{Script=Thai}/u],
];

// Very common words that are rare in the other languages listed. Short on purpose: precision over recall.
const commonWords: Record<LatinLanguage, Set<string>> = {
  en: new Set(
    'the and you that this with for are have was what not but they will can just your from about there would been how when who did does dont don\'t im i\'m it\'s its yes yeah lol anyone know need thanks thank please see see? hey hi hello is to of in on my me we be do at or if so it our out up get got going want like any has had were all one'.split(' '),
  ),
  es: new Set(
    'que el los las por para con una pero como más mas está esta estoy tengo tienes hay del muy también tambien gracias hola qué cómo dónde donde cuándo yo nosotros ustedes alguien sabe necesito quiero clase mañana manana hoy bueno sí porque pues puedo puede eres soy son'.split(' '),
  ),
  fr: new Set(
    'le les des est une pour pas avec vous nous je suis mais dans sur qui quoi très tres merci bonjour salut cours demain aujourd\'hui ça ca c\'est oui avez êtes sont aussi quelqu\'un'.split(' '),
  ),
  ht: new Set(
    'mwen ou li nou yo pa se nan ak sa kijan kote poukisa mèsi mesi bonjou bonswa kounye a pou gen fè fe konnen vle kapab ki tou kòm'.split(' '),
  ),
  pt: new Set(
    'não nao você voce está obrigado obrigada olá ola isso tem uma muito também então entao amanhã hoje aula alguém'.split(' '),
  ),
  it: new Set(
    'che non sono il gli della per una grazie ciao anche molto domani oggi lezione qualcuno perché'.split(' '),
  ),
};

/** Letters that English text almost never has. */
const nonEnglishLetters = /[ñáéíóúüàèìòùâêîôûçãõœ¿¡ò]/i;

export function guessLanguage(text: string): LanguageGuess {
  const cleaned = text
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' ') // email addresses
    .replace(/@\w+/g, ' ') // @mentions
    .replace(/\b[A-Z]{2,6}\s?\d{2,5}\b/g, ' '); // course codes like CSCI 13500

  const letters = Array.from(cleaned.matchAll(/\p{L}/gu), (match) => match[0]);
  if (letters.length < 2) return null;

  // Count letters by script; anything mostly outside the Latin alphabet is clearly not English.
  const counts = new Map<Script, number>();
  for (const letter of letters) {
    const script = /\p{Script=Latin}/u.test(letter)
      ? 'Latin'
      : (scriptPatterns.find(([, pattern]) => pattern.test(letter))?.[0] ?? 'Other');
    counts.set(script, (counts.get(script) ?? 0) + 1);
  }
  // Japanese mixes Kana with Han, so any Kana means Japanese.
  if ((counts.get('Kana') ?? 0) > 0) return { script: 'Kana' };
  const [topScript, topCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topScript !== 'Latin' && topCount >= letters.length * 0.3) {
    return { script: topScript };
  }

  const words = cleaned
    .toLowerCase()
    .split(/[^\p{L}']+/u)
    .filter((word) => word.length > 0);
  const scores = Object.entries(commonWords).map(
    ([language, set]) => [language as LatinLanguage, words.filter((word) => set.has(word)).length] as const,
  );
  scores.sort((a, b) => b[1] - a[1]);
  const [best, bestScore] = scores[0];
  const englishScore = scores.find(([language]) => language === 'en')![1];

  if (bestScore > 0 && best !== 'en' && bestScore > englishScore) {
    return { script: 'Latin', language: best };
  }
  if (englishScore > 0) return { script: 'Latin', language: 'en' };
  if (nonEnglishLetters.test(cleaned)) return { script: 'Latin', language: 'other' };
  // Three or more words and not one common English word: probably another language.
  return words.length >= 3 ? { script: 'Latin', language: 'other' } : null;
}

/** The reader's language as the app knows it: a Preferred Language name ("Spanish") or a device locale ("es-US"). */
export type ReaderLanguage = { script: Script; language: LatinLanguage | 'other' };

const namedLanguages: Record<string, ReaderLanguage> = {
  english: { script: 'Latin', language: 'en' },
  spanish: { script: 'Latin', language: 'es' },
  french: { script: 'Latin', language: 'fr' },
  'haitian creole': { script: 'Latin', language: 'ht' },
  portuguese: { script: 'Latin', language: 'pt' },
  italian: { script: 'Latin', language: 'it' },
  'chinese (simplified)': { script: 'Han', language: 'other' },
  'chinese (traditional)': { script: 'Han', language: 'other' },
  chinese: { script: 'Han', language: 'other' },
  japanese: { script: 'Kana', language: 'other' },
  korean: { script: 'Hangul', language: 'other' },
  russian: { script: 'Cyrillic', language: 'other' },
  arabic: { script: 'Arabic', language: 'other' },
  urdu: { script: 'Arabic', language: 'other' },
  bengali: { script: 'Bengali', language: 'other' },
  hindi: { script: 'Devanagari', language: 'other' },
};

const localeScripts: Record<string, Exclude<Script, 'Latin'>> = {
  zh: 'Han', ja: 'Kana', ko: 'Hangul', ru: 'Cyrillic', uk: 'Cyrillic', ar: 'Arabic', ur: 'Arabic',
  fa: 'Arabic', bn: 'Bengali', hi: 'Devanagari', el: 'Greek', he: 'Hebrew', th: 'Thai',
};

export function readerLanguage(preferredLanguage: string | null, deviceLocale: string): ReaderLanguage {
  if (preferredLanguage) {
    return namedLanguages[preferredLanguage.trim().toLowerCase()] ?? { script: 'Other', language: 'other' };
  }
  const code = deviceLocale.toLowerCase().split(/[-_]/)[0];
  if (localeScripts[code]) return { script: localeScripts[code], language: 'other' };
  return { script: 'Latin', language: (['en', 'es', 'fr', 'ht', 'pt', 'it'] as const).find((l) => l === code) ?? 'other' };
}

/** Whether text guessed to be in this language is in another language than the reader's. */
function isAnotherLanguage(guess: Exclude<LanguageGuess, null>, reader: ReaderLanguage): boolean {
  if (guess.script !== reader.script) {
    // Chinese readers also read Han inside Japanese poorly, so Kana vs Han still counts as different.
    return true;
  }
  if (guess.script !== 'Latin') return false; // same non-Latin alphabet: assume the same language
  if (reader.language === 'other') return guess.language === 'en'; // e.g. a German reader: translate English
  return guess.language !== reader.language;
}

/** Whether to translate this text for this reader automatically, without them asking. */
export function shouldAutoTranslate(text: string, reader: ReaderLanguage): boolean {
  const guess = guessLanguage(text);
  return guess !== null && isAnotherLanguage(guess, reader);
}

/**
 * A language code the server saved (detect-message-language), such as "es" or "zh-Hant", in the same shape as
 * the phone's guess. "und" (reads the same in any language: "ok", emoji, a link) is null.
 */
function guessFromCode(code: string): LanguageGuess {
  if (code === 'und') return null;
  const base = code.toLowerCase().split('-')[0];
  if (localeScripts[base]) return { script: localeScripts[base] };
  const latin = (['en', 'es', 'fr', 'ht', 'pt', 'it'] as const).find((language) => language === base);
  return { script: 'Latin', language: latin ?? 'other' };
}

/**
 * Whether to translate a chat message for this reader automatically. Claude names each message's language on
 * the server (saved on the message as cuny_language), which beats the phone's guess; until it has, the phone guesses.
 */
export function shouldAutoTranslateMessage(message: { text?: string }, reader: ReaderLanguage): boolean {
  const saved = (message as Record<string, unknown>).cuny_language;
  if (typeof saved !== 'string') return shouldAutoTranslate(message.text ?? '', reader);
  const guess = guessFromCode(saved);
  return guess !== null && isAnotherLanguage(guess, reader);
}
