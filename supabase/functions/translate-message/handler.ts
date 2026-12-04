// Translate Message: the rules, with every outside service passed in, so tests can swap in fakes
// (the same idea as injecting a fake mailer into a Rails service object).
import { ServerFunctionError } from '../_shared/server-function.ts';

export type TranslateMessageServices = {
  /** The Student's Preferred Language, or null if they have not set one. */
  preferredLanguage(studentId: string): Promise<string | null>;
  /** The message's text, or null if it does not exist or the Student is not in its chat. */
  readMessage(messageId: string, studentId: string): Promise<string | null>;
  /** A translation made earlier of exactly this text, or null. */
  cachedTranslation(messageId: string, language: string, sourceText: string): Promise<string | null>;
  rememberTranslation(messageId: string, language: string, sourceText: string, translatedText: string): Promise<void>;
  /** Asks Claude. */
  translate(text: string, language: string): Promise<string>;
};

const languagePattern = /^[\p{L} ()_-]{2,40}$/u;

export async function translateMessage(
  services: TranslateMessageServices,
  studentId: string,
  body: Record<string, unknown>,
): Promise<{ messageId: string; language: string; translatedText: string; cached: boolean }> {
  const messageId = body.messageId;
  if (typeof messageId !== 'string' || messageId.length === 0 || messageId.length > 255) {
    throw new ServerFunctionError(400, 'messageId must be a message id.');
  }
  // The app sends the device language; a Preferred Language set on the profile wins.
  const deviceLanguage =
    typeof body.language === 'string' && languagePattern.test(body.language) ? body.language : null;
  const language = (await services.preferredLanguage(studentId)) ?? deviceLanguage ?? 'English';

  const sourceText = await services.readMessage(messageId, studentId);
  if (sourceText === null) {
    throw new ServerFunctionError(404, 'That message does not exist.');
  }
  if (sourceText.trim().length === 0) {
    throw new ServerFunctionError(400, 'That message has no text to translate.');
  }

  const cached = await services.cachedTranslation(messageId, language, sourceText);
  if (cached !== null) {
    return { messageId, language, translatedText: cached, cached: true };
  }
  const translatedText = await services.translate(sourceText, language);
  await services.rememberTranslation(messageId, language, sourceText, translatedText);
  return { messageId, language, translatedText, cached: false };
}
