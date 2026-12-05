import { useEffect, useState } from 'react';
import { nsToDate, type Channel } from 'stream-chat';

import type { UnreadBoundary } from './catch-up';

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
