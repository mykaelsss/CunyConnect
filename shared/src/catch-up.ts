// Catch-up (#63): a short private summary of the messages a Student has not read in one chat.
// The catch-up server function asks Claude (its key never ships in the app) and answers only this Student:
// nothing is posted to the chat or saved.
import { FunctionsHttpError } from '@supabase/supabase-js';

import type { CunyClient } from './client';
import { deviceLanguage } from './translate';

/** A Catch-up is offered in a chat with at least this many unread messages. */
export const CATCH_UP_MIN_UNREAD = 10;

/** What the Student had not read when they opened the chat. */
export type UnreadBoundary = {
  /** ISO time the Student last read the chat. Messages after it are unread. */
  lastRead: string;
  unread: number;
};

export type CatchUp = {
  bullets: string[];
  /** How many messages it covers. */
  messageCount: number;
  /** True when there were more unread messages than one Catch-up reads. */
  truncated: boolean;
};

export const catchUpFailed = 'Could not catch you up. Please try again.';

export async function requestCatchUp(db: CunyClient, cid: string, boundary: UnreadBoundary): Promise<CatchUp> {
  const { data, error } = await db.functions.invoke<CatchUp>('catch-up', {
    body: { cid, since: boundary.lastRead, language: deviceLanguage() },
  });
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null);
    throw new Error(body?.error ?? catchUpFailed);
  }
  if (error || !data?.bullets?.length) {
    throw error ?? new Error(catchUpFailed);
  }
  return data;
}
