// Translate (#17): automatic translations shown under chat messages, Posts and comments.
// The phone guesses which text isn't in the reader's language (lib/language-guess.ts) and only asks the
// translate-message server function for those (Claude runs there, so its key never ships in the app).
// Answers live in a small in-memory store shared by every screen, like a client-side cache in a React app:
// scroll away and back, or open the same chat twice, and nothing is fetched again.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useEffect, useSyncExternalStore } from 'react';
import type { MessageActionsParams, MessageActionType } from 'stream-chat-expo';

import { readerLanguage, shouldAutoTranslateMessage, type ReaderLanguage } from './language-guess';
import { useSignedInStudent } from './session';
import { supabase } from './supabase';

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

/** The reader's language: their Preferred Language from Settings, or the phone's. */
export function useReaderLanguage(): ReaderLanguage {
  const student = useSignedInStudent();
  return readerLanguage(student?.preferredLanguage ?? null, deviceLanguage());
}

// ---- The store ------------------------------------------------------------------------------------------

/** Keyed by target and text, so an edited message is translated again. */
const translations = new Map<string, Translation>();
/** What the Student chose with Translate / Hide translation, which beats the automatic guess. */
const choices = new Map<string, 'shown' | 'hidden'>();
const listeners = new Set<() => void>();
let version = 0;

function changed() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function keyFor(target: TranslationTarget, text: string) {
  return `${JSON.stringify(target)}|${text}`;
}

// At most three requests at once, so opening a busy chat doesn't fire twenty Claude calls in parallel.
const queue: (() => Promise<void>)[] = [];
let running = 0;
function runQueued(job: () => Promise<void>) {
  queue.push(job);
  const next = () => {
    while (running < 3 && queue.length > 0) {
      running += 1;
      queue
        .shift()!()
        .finally(() => {
          running -= 1;
          next();
        });
    }
  };
  next();
}

async function fetchTranslation(target: TranslationTarget): Promise<{ translatedText: string; sameLanguage?: boolean }> {
  const { data, error } = await supabase.functions.invoke<{ translatedText: string; sameLanguage?: boolean }>(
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

function request(target: TranslationTarget, text: string) {
  const key = keyFor(target, text);
  const current = translations.get(key);
  if (current && current.status !== 'error') return;
  translations.set(key, { status: 'loading' });
  changed();
  runQueued(async () => {
    try {
      const data = await fetchTranslation(target);
      const same = data.sameLanguage || data.translatedText.trim() === text.trim();
      translations.set(key, same ? { status: 'same' } : { status: 'done', text: data.translatedText });
    } catch (cause) {
      translations.set(key, {
        status: 'error',
        message: cause instanceof Error ? cause.message : 'Translation failed. Please try again.',
      });
    }
    changed();
  });
}

/** Shows the translation of this text even if the app didn't think it needed one. */
export function showTranslation(target: TranslationTarget, text: string) {
  choices.set(keyFor(target, text), 'shown');
  request(target, text);
  changed();
}

/** Hides the translation of this text, automatic or not. */
export function hideTranslation(target: TranslationTarget, text: string) {
  choices.set(keyFor(target, text), 'hidden');
  changed();
}

function isShown(target: TranslationTarget, text: string, auto: boolean) {
  const choice = choices.get(keyFor(target, text));
  return choice === 'shown' || (choice === undefined && auto);
}

/**
 * The translation to show under this text, or null to show none.
 * `auto` says the app guessed this text isn't in the reader's language; pass a null target for text that can't be translated.
 * An automatic translation that turns out to be in the reader's language shows nothing.
 */
export function useTranslation(target: TranslationTarget | null, text: string, auto: boolean) {
  useSyncExternalStore(subscribe, () => version);
  const shown = target !== null && isShown(target, text, auto);
  const key = target ? keyFor(target, text) : '';
  useEffect(() => {
    if (shown && target) request(target, text);
    // The key covers the target and the text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, key]);
  if (!shown || !target) return { translation: null, shown: false };
  const translation = translations.get(key) ?? { status: 'loading' as const };
  // A guess that was wrong shows nothing; a Translate the Student asked for says so.
  if (translation.status === 'same' && choices.get(key) !== 'shown') return { translation: null, shown: false };
  return { translation, shown: true };
}

// ---- Chat long-press menu -------------------------------------------------------------------------------

/** Set by the chat screen, so the long-press menu knows the reader's language. */
let chatReader: ReaderLanguage | null = null;
export function setChatReader(reader: ReaderLanguage) {
  chatReader = reader;
}

/** Whether a chat message can be translated at all. */
export function canTranslateMessage(message: { text?: string; type?: string; status?: string }) {
  return Boolean(message.text?.trim()) && message.type !== 'deleted' && message.status !== 'failed' && message.status !== 'sending';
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
    const shown = isShown(target, text, auto);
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
