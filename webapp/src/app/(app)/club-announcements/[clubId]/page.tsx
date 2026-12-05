'use client';

import { requestJump } from '@cuny-connect/shared/chat-library';
import { loadAnnouncements } from '@cuny-connect/shared/club-tools';
import { clubChatCid } from '@cuny-connect/shared/clubs';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useParams, useRouter } from 'next/navigation';

import { AnnouncementCard } from '@/components/club-rows';
import { PageColumn, PageHeader } from '@/components/page-header';
import { PageSpinner } from '@/components/page-spinner';
import { chatDetailsHref, chatHref } from '@/lib/routes';
import { supabase } from '@/lib/supabase/browser';

/** Every Announcement in a Club Chat, newest first. Click one to see it in the chat. */
export default function ClubAnnouncementsPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const router = useRouter();
  const cid = clubChatCid(clubId);
  const { state } = useAsyncData(() => loadAnnouncements(supabase, clubId), [clubId], 'Could not load announcements.');

  return (
    <PageColumn>
      <PageHeader title="Announcements" fallbackHref={chatDetailsHref(cid)} />
      {state.status === 'loading' && <PageSpinner />}
      {state.status === 'error' && <p className="text-destructive">{state.message}</p>}
      {state.status === 'loaded' &&
        (state.data.length === 0 ? (
          <p className="text-muted-foreground">No announcements yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {state.data.map((item) => (
              <li key={item.messageId}>
                <AnnouncementCard
                  item={item}
                  full
                  onOpen={() => {
                    requestJump(cid, item.messageId);
                    router.push(chatHref(cid));
                  }}
                />
              </li>
            ))}
          </ul>
        ))}
    </PageColumn>
  );
}
