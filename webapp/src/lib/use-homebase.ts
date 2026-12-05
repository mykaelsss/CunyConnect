import { listMyClubs, type MyClub } from '@cuny-connect/shared/clubs';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { loadEvents, type EventSummary } from '@cuny-connect/shared/events';
import { listMySections, termTabs, type MySection } from '@cuny-connect/shared/sections';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Channel } from 'stream-chat';

import { useChatClient } from '@/lib/chat';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';

/** How many upcoming events and Direct Messages the Profile shows before "See all". */
const SHOWN = 3;

/** An event still worth showing: not yet over (or, with no end time, started within the last three hours). */
function stillOn(event: EventSummary, now: Date): boolean {
  const end = event.endsAt ?? new Date(event.startsAt.getTime() + 3 * 3600 * 1000);
  return end >= now;
}

/** A Direct Message for the Profile: who it's with, the last message, and how many are unread. */
export type DirectMessage = {
  cid: string;
  name: string;
  photoUrl: string | null;
  lastMessage: string | null;
  unread: number;
};

export type Homebase = {
  /** Upcoming events the Student is going to or hosting, soonest first (at most three), and how many there are. */
  events: { upcoming: EventSummary[]; total: number } | null;
  /** The Sections of the Term My Sections opens on (the current one), with that Term's name. */
  sections: { termName: string; sections: MySection[] } | null;
  clubs: MyClub[] | null;
  /** Recent Direct Messages, newest first; null until chat has connected. */
  directMessages: DirectMessage[] | null;
  /** Unread messages per chat (Stream cid); empty until chat has connected. */
  unread: Map<string, number>;
  error: string | null;
  busy: boolean;
  reload: () => void;
};

/**
 * Everything the Profile's homebase shows, loaded together and reloaded whenever the Profile comes back into view
 * (so going to an event, adding a Section or reading a chat shows on return).
 */
export function useHomebase(studentId: string | undefined): Homebase {
  const client = useChatClient();
  const [events, setEvents] = useState<Homebase['events']>(null);
  const [sections, setSections] = useState<Homebase['sections']>(null);
  const [clubs, setClubs] = useState<MyClub[] | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[] | null>(null);
  const [unread, setUnread] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const request = useRef(0);

  const loadChats = useCallback(
    async (current: number) => {
      if (!client?.userID) return;
      const userId = client.userID;
      const channels: Channel[] = await client.queryChannelsAndHydrate({
        filter_conditions: { members: { $in: [userId] } },
        sort: [{ field: 'last_message_at', direction: -1 }],
        limit: 30,
        message_limit: 1,
        state: true,
        watch: false,
      });
      if (current !== request.current) return;
      setUnread(new Map(channels.map((channel) => [channel.cid, channel.countUnread()])));
      setDirectMessages(
        channels
          .filter((channel) => (channel.id ?? '').startsWith('dm-'))
          .slice(0, SHOWN)
          .map((channel): DirectMessage => {
            const other = Object.values(channel.state.members).find((member) => member.user_id !== userId)?.user;
            const last = channel.messagePaginator.latestMessage;
            return {
              cid: channel.cid,
              name: other?.name ?? 'A Student',
              photoUrl: typeof other?.image === 'string' ? other.image : null,
              lastMessage: last ? last.text || (last.attachments?.length ? 'Sent a photo' : null) : null,
              unread: channel.countUnread(),
            };
          }),
      );
    },
    [client],
  );

  const reload = useCallback(async () => {
    if (!studentId) return;
    const current = ++request.current;
    setBusy(true);
    setError(null);
    const now = new Date();
    const results = await Promise.allSettled([
      loadEvents(supabase).then((all) => {
        const mine = all
          .filter((event) => (event.going || event.hostId === studentId) && stillOn(event, now))
          .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
        if (current === request.current) setEvents({ upcoming: mine.slice(0, SHOWN), total: mine.length });
      }),
      listMySections(supabase, studentId).then((all) => {
        const { tabs, openIndex } = termTabs(all, now);
        const tab = tabs[openIndex];
        if (current === request.current) setSections(tab ? { termName: tab.term.name, sections: tab.sections } : null);
      }),
      listMyClubs(supabase, studentId).then((mine) => {
        if (current === request.current) setClubs(mine);
      }),
      loadChats(current),
    ]);
    if (current !== request.current) return;
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) setError(errorMessage(failed.reason, 'Some of your homebase didn’t load. Try again.'));
    setBusy(false);
  }, [studentId, loadChats]);

  // `reload` changes once chat connects (a moment after sign-in), so this also runs again to pick up
  // unread counts and Direct Messages then.
  const invalidate = useCallback(() => {
    request.current++;
  }, []);
  useRefetchOnFocus(reload);
  useEffect(() => {
    let live = true;
    void Promise.resolve().then(() => {
      if (live) void reload();
    });
    return () => {
      live = false;
      invalidate();
    };
  }, [reload, invalidate]);

  return { events, sections, clubs, directMessages, unread, error, busy, reload };
}
