// Catch-up (#63): a short private summary of the messages a Student has not read in one chat.
// The catch-up server function asks Claude (its key never ships in the app) and answers only this Student:
// nothing is posted to the chat or saved.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { nsToDate, type Channel } from 'stream-chat';

import { supabase } from './supabase';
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

function readBoundary(channel: Channel, studentId: string | undefined): UnreadBoundary | null {
  const lastRead = studentId ? channel.state.read[studentId]?.last_read : undefined;
  return lastRead ? { lastRead: nsToDate(lastRead).toISOString(), unread: channel.countUnread() } : null;
}

/** A chat already loaded is noted at once; any other waits for watch(). */
function initialState(channel: Channel, studentId: string | undefined) {
  return channel.initialized
    ? { channel, ready: true, boundary: readBoundary(channel, studentId) }
    : { channel, ready: false, boundary: null };
}

/**
 * Notes what the Student had not read, before the chat marks it all read.
 * Stream's <Channel> marks a chat read as it opens, so render it only once `ready` is true.
 * A chat the Chats list already loaded is noted at once; one opened cold (from a banner or a profile) is loaded first.
 */
export function useUnreadBoundary(channel: Channel, studentId: string | undefined) {
  const [state, setState] = useState(() => initialState(channel, studentId));
  // A different chat on the same screen starts over (React's "adjust state when a prop changes").
  if (state.channel !== channel) {
    setState(initialState(channel, studentId));
  }

  useEffect(() => {
    if (channel.initialized) return;
    let cancelled = false;
    channel
      .watch()
      .then(
        () => readBoundary(channel, studentId),
        () => null, // <Channel> retries and shows the error; a Catch-up just isn't offered
      )
      .then((boundary) => {
        if (!cancelled) setState({ channel, ready: true, boundary });
      });
    return () => {
      cancelled = true;
    };
  }, [channel, studentId]);

  return { ready: state.ready, boundary: state.boundary };
}

export async function requestCatchUp(cid: string, boundary: UnreadBoundary): Promise<CatchUp> {
  const { data, error } = await supabase.functions.invoke<CatchUp>('catch-up', {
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
