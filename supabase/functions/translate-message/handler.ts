// Translate (#17): the rules, with every outside service passed in, so tests can swap in fakes
// (the same idea as injecting a fake mailer into a Rails service object).
// One server function translates three kinds of text: a chat message (in Stream), a Post and a comment (in Supabase).
import { ServerFunctionError, uuidField } from '../_shared/validation.ts';

/** What can be translated, and where its text lives. */
export type TranslationSource =
  | { kind: 'message'; id: string } // a Stream chat message
  | { kind: 'post'; id: string } // a Campus Feed Post
  | { kind: 'comment'; id: string }; // a comment on a Post

export type TranslateServices = {
  /** The Student's Preferred Language, or null if they have not set one. */
  preferredLanguage(studentId: string): Promise<string | null>;
  /** The text to translate, or null if it does not exist or the Student may not read it. */
  readText(source: TranslationSource, studentId: string): Promise<string | null>;
  /** A translation made earlier of exactly this text, or null. */
  cachedTranslation(cacheKey: string, language: string, sourceText: string): Promise<string | null>;
  rememberTranslation(cacheKey: string, language: string, sourceText: string, translatedText: string): Promise<void>;
  /** Asks Claude. Returns SAME_LANGUAGE when the text is already in that language. */
  translate(text: string, language: string): Promise<string>;
};

/**
 * What Claude answers, and what the cache stores, when the text is already in the reader's language.
 * The app guesses on the phone which text needs translating; when it guesses wrong, this keeps the
 * answer short (a few tokens, not the whole text again) and makes the next check free.
 */
export const SAME_LANGUAGE = '<<SAME_LANGUAGE>>';

const languagePattern = /^[\p{L} ()_-]{2,40}$/u;

/** Reads which thing to translate from the request body: { messageId }, { postId } or { commentId }. */
export function translationSource(body: Record<string, unknown>): TranslationSource {
  if (body.postId !== undefined) {
    return { kind: 'post', id: uuidField(body, 'postId') };
  }
  if (body.commentId !== undefined) {
    return { kind: 'comment', id: uuidField(body, 'commentId') };
  }
  const messageId = body.messageId;
  if (typeof messageId !== 'string' || messageId.length === 0 || messageId.length > 255) {
    throw new ServerFunctionError(400, 'Send a messageId, postId or commentId to translate.');
  }
  return { kind: 'message', id: messageId };
}

/**
 * The row key in the translations cache. Chat messages keep their bare Stream id (so translations
 * cached before Posts could be translated still count); Posts and comments get a prefix so ids never collide.
 */
export function cacheKey(source: TranslationSource): string {
  return source.kind === 'message' ? source.id : `${source.kind}:${source.id}`;
}

const notFound: Record<TranslationSource['kind'], string> = {
  message: 'That message does not exist.',
  post: 'That Post does not exist.',
  comment: 'That comment does not exist.',
};

export async function translateText(
  services: TranslateServices,
  studentId: string,
  body: Record<string, unknown>,
): Promise<{
  id: string;
  kind: TranslationSource['kind'];
  messageId?: string;
  language: string;
  /** The translation, or the text itself when sameLanguage is true. */
  translatedText: string;
  /** True when the text was already in the reader's language, so there is nothing to show. */
  sameLanguage: boolean;
  cached: boolean;
}> {
  const source = translationSource(body);
  // The app sends the device language; a Preferred Language set on the profile wins.
  const deviceLanguage =
    typeof body.language === 'string' && languagePattern.test(body.language) ? body.language : null;
  const language = (await services.preferredLanguage(studentId)) ?? deviceLanguage ?? 'English';

  const sourceText = await services.readText(source, studentId);
  if (sourceText === null) {
    throw new ServerFunctionError(404, notFound[source.kind]);
  }
  if (sourceText.trim().length === 0) {
    throw new ServerFunctionError(400, 'There is no text to translate.');
  }

  const result = {
    id: source.id,
    kind: source.kind,
    // The chat screen reads messageId, as it did before Posts could be translated.
    ...(source.kind === 'message' && { messageId: source.id }),
    language,
  };
  const key = cacheKey(source);
  const answer = (translated: string, cached: boolean) => {
    const sameLanguage = translated.trim() === SAME_LANGUAGE || translated.trim() === sourceText.trim();
    return { ...result, translatedText: sameLanguage ? sourceText : translated, sameLanguage, cached };
  };
  const cached = await services.cachedTranslation(key, language, sourceText);
  if (cached !== null) {
    return answer(cached, true);
  }
  const translatedText = await services.translate(sourceText, language);
  await services.rememberTranslation(key, language, sourceText, translatedText);
  return answer(translatedText, false);
}
