// Translate (#17): automatic translations shown under chat messages, Posts and comments.
// The app guesses which text isn't in the reader's language (language-guess.ts) and only asks the
// translate-message server function for those (Claude runs there, so its key never ships in the app).
// Answers live in a small in-memory store shared by every screen, like a client-side cache:
// scroll away and back, or open the same chat twice, and nothing is fetched again.
import { FunctionsHttpError } from '@supabase/supabase-js';

import type { CunyClient } from './client';

/** What the app can translate: a chat message, a Campus Feed Post or a comment. */
export type TranslationTarget = { messageId: string } | { postId: string } | { commentId: string };

export type Translation =
  | { status: 'loading' }
  | { status: 'done'; text: string }
  | { status: 'same' } // already in the reader's language
  | { status: 'error'; message: string };

/** The device's language, such as "es-US". The server uses the Student's Preferred Language instead when one is set. */
export function deviceLanguage(): string {
  return Intl.DateTimeFormat().resolvedOptions().locale ?? 'en';
}

/** Whether a chat message can be translated at all. */
export function canTranslateMessage(message: { text?: string; type?: string; status?: string }) {
  return Boolean(message.text?.trim()) && message.type !== 'deleted' && message.status !== 'failed' && message.status !== 'sending';
}

/** What to show under a text: a translation, or nothing. */
export type ShownTranslation = { translation: Translation; shown: true } | { translation: null; shown: false };

/** At most this many translate requests at once, so opening a busy chat doesn't fire twenty Claude calls in parallel. */
const MAX_PARALLEL = 3;

/**
 * The translation store. Each app makes one for its signed-in Student's client and shares it with every screen.
 * Subscribe to it with React's useSyncExternalStore (see use-translation.ts).
 */
export class Translations {
  /** Keyed by target and text, so an edited message is translated again. */
  private readonly translations = new Map<string, Translation>();
  /** What the Student chose with Translate / Hide translation, which beats the automatic guess. */
  private readonly choices = new Map<string, 'shown' | 'hidden'>();
  private readonly listeners = new Set<() => void>();
  private readonly queue: (() => Promise<void>)[] = [];
  private running = 0;
  private version = 0;

  constructor(private readonly db: CunyClient) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Changes whenever anything in the store does. */
  getVersion = () => this.version;

  /** Shows the translation of this text even if the app didn't think it needed one. */
  show(target: TranslationTarget, text: string) {
    this.choices.set(keyFor(target, text), 'shown');
    this.request(target, text);
    this.changed();
  }

  /** Hides the translation of this text, automatic or not. */
  hide(target: TranslationTarget, text: string) {
    this.choices.set(keyFor(target, text), 'hidden');
    this.changed();
  }

  /** Whether this text's translation shows: the Student's choice, else `auto` (the app's guess that it needs one). */
  isShown(target: TranslationTarget, text: string, auto: boolean) {
    const choice = this.choices.get(keyFor(target, text));
    return choice === 'shown' || (choice === undefined && auto);
  }

  /**
   * The translation to show under this text. Call `request` for it once it is shown.
   * An automatic translation that turns out to be in the reader's language shows nothing.
   */
  get(target: TranslationTarget, text: string, auto: boolean): ShownTranslation {
    if (!this.isShown(target, text, auto)) return { translation: null, shown: false };
    const key = keyFor(target, text);
    const translation = this.translations.get(key) ?? { status: 'loading' as const };
    // A guess that was wrong shows nothing; a Translate the Student asked for says so.
    if (translation.status === 'same' && this.choices.get(key) !== 'shown') return { translation: null, shown: false };
    return { translation, shown: true };
  }

  /** Fetches this text's translation, unless the store already has it or is fetching it. */
  request(target: TranslationTarget, text: string) {
    const key = keyFor(target, text);
    const current = this.translations.get(key);
    if (current && current.status !== 'error') return;
    this.translations.set(key, { status: 'loading' });
    this.changed();
    this.runQueued(async () => {
      try {
        const data = await fetchTranslation(this.db, target);
        const same = data.sameLanguage || data.translatedText.trim() === text.trim();
        this.translations.set(key, same ? { status: 'same' } : { status: 'done', text: data.translatedText });
      } catch (cause) {
        this.translations.set(key, {
          status: 'error',
          message: cause instanceof Error ? cause.message : 'Translation failed. Please try again.',
        });
      }
      this.changed();
    });
  }

  private changed() {
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  private runQueued(job: () => Promise<void>) {
    this.queue.push(job);
    const next = () => {
      while (this.running < MAX_PARALLEL && this.queue.length > 0) {
        this.running += 1;
        this.queue
          .shift()!()
          .finally(() => {
            this.running -= 1;
            next();
          });
      }
    };
    next();
  }
}

export function keyFor(target: TranslationTarget, text: string) {
  return `${JSON.stringify(target)}|${text}`;
}

async function fetchTranslation(
  db: CunyClient,
  target: TranslationTarget,
): Promise<{ translatedText: string; sameLanguage?: boolean }> {
  const { data, error } = await db.functions.invoke<{ translatedText: string; sameLanguage?: boolean }>(
    'translate-message',
    { body: { ...target, language: deviceLanguage() } },
  );
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    throw new Error(body?.error ?? 'Translation failed. Please try again.');
  }
  if (error || !data?.translatedText) {
    throw error ?? new Error('Translation failed. Please try again.');
  }
  return data;
}
