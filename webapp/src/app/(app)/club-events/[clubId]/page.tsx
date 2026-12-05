'use client';

import { isPastClubEvent, loadClubEvents } from '@cuny-connect/shared/club-tools';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import { useParams } from 'next/navigation';

import { ClubEventRow } from '@/components/club-rows';
import { PageColumn, PageHeader } from '@/components/page-header';
import { PageSpinner } from '@/components/page-spinner';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';

/** Every event of a Club: Upcoming, then Past. */
export default function ClubEventsPage() {
  const { clubId } = useParams<{ clubId: string }>();
  const { state, reload } = useAsyncData(() => loadClubEvents(supabase, clubId), [clubId], 'Could not load events.');
  useRefetchOnFocus(reload);

  const events = state.status === 'loaded' ? state.data : [];
  const upcoming = events.filter((event) => !isPastClubEvent(event));
  const past = events.filter(isPastClubEvent);

  return (
    <PageColumn>
      <PageHeader title="Club events" fallbackHref="/clubs" />
      {state.status === 'loading' && <PageSpinner />}
      {state.status === 'error' && <p className="text-destructive">{state.message}</p>}
      {state.status === 'loaded' && (
        <>
          <section>
            <h2 className="text-sm font-semibold">Upcoming ({upcoming.length})</h2>
            {upcoming.map((event) => (
              <ClubEventRow key={event.id} event={event} />
            ))}
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold">Past ({past.length})</h2>
              {past.map((event) => (
                <ClubEventRow key={event.id} event={event} past />
              ))}
            </section>
          )}
        </>
      )}
    </PageColumn>
  );
}
