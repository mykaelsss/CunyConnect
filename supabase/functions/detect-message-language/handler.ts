// Message Language: Stream calls this server function (a webhook) whenever a chat message is sent or edited.
// Claude names the language the message is written in, and it is saved on the message as `cuny_language`,
// so the app can offer Translate only on messages that are not in the reader's language.
// Every outside service is passed in, so tests can swap in fakes. No Deno imports here, so Vitest can load it.

/** The fields of a Stream message this function reads. Custom fields sit beside Stream's own. */
export type WebhookMessage = {
  id: string;
  type?: string;
  text?: string;
  user?: { id: string };
  cuny_language?: string;
  cuny_language_for?: string;
};

export type DetectLanguageServices = {
  /** Asks Claude which language the text is in. Returns its raw answer. */
  detectLanguage(text: string): Promise<string>;
  /** Saves custom fields on the message, as the Student who sent it. */
  saveLanguage(messageId: string, senderId: string, fields: { cuny_language: string; cuny_language_for: string }): Promise<void>;
};

/** "und" (undetermined) means the text reads the same in any language, like "ok", emoji or a link. */
export const UNDETERMINED = 'und';

/** A language code: ISO 639-1 such as "es", or "zh-Hans" / "zh-Hant" for Chinese, or "und". */
const languageCodePattern = /^(?:[a-z]{2,3}|zh-Hans|zh-Hant)$/;

/** Turns Claude's answer into a language code, or "und" when the answer is not one. */
export function toLanguageCode(answer: string): string {
  const trimmed = answer.trim().replace(/^["'`]|["'`.]$/g, '');
  const [base, ...rest] = trimmed.split('-');
  const code = [base.toLowerCase(), ...rest].join('-');
  return languageCodePattern.test(code) ? code : UNDETERMINED;
}

/** A short fingerprint of the text the language was detected for, so the same text is never sent to Claude twice. */
export async function textFingerprint(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest).slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Checks Stream's X-Signature header: an HMAC-SHA256 of the raw body, keyed with the Stream API secret.
 * Without it anyone could post fake messages here and spend Claude calls.
 */
export async function hasValidSignature(rawBody: string, signature: string | null, apiSecret: string): Promise<boolean> {
  if (!signature) {
    return false;
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(apiSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody));
  const expected = Array.from(new Uint8Array(mac), (byte) => byte.toString(16).padStart(2, '0')).join('');
  // Compared in constant time, so the answer's timing gives nothing away.
  if (expected.length !== signature.length) {
    return false;
  }
  let difference = 0;
  for (let i = 0; i < expected.length; i++) {
    difference |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return difference === 0;
}

/** The message a webhook event is about, when it is a regular message whose language needs detecting. */
export function messageToDetect(event: Record<string, unknown>): (WebhookMessage & { text: string; user: { id: string } }) | null {
  if (event.type !== 'message.new' && event.type !== 'message.updated') {
    return null;
  }
  const message = event.message as WebhookMessage | undefined;
  // Only regular messages: not system notices, deleted messages or /commands.
  if (!message?.id || !message.user?.id || (message.type !== undefined && message.type !== 'regular')) {
    return null;
  }
  if (!message.text?.trim()) {
    return null;
  }
  return message as WebhookMessage & { text: string; user: { id: string } };
}

/**
 * Detects and saves one message's language. Saving the language edits the message, which makes Stream send
 * message.updated again; the fingerprint of the text stops that from looping (or asking Claude twice).
 * Returns the language saved, or null when there was nothing to do.
 */
export async function detectMessageLanguage(
  services: DetectLanguageServices,
  event: Record<string, unknown>,
): Promise<string | null> {
  const message = messageToDetect(event);
  if (!message) {
    return null;
  }
  const fingerprint = await textFingerprint(message.text);
  if (message.cuny_language && message.cuny_language_for === fingerprint) {
    return null;
  }
  const language = toLanguageCode(await services.detectLanguage(message.text));
  await services.saveLanguage(message.id, message.user.id, { cuny_language: language, cuny_language_for: fingerprint });
  return language;
}
