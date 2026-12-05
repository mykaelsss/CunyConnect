'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  googleMapsDirectionsUrl,
  loadAttendees,
  loadEvent,
  mutualsBanner,
  recordView,
  setGoing,
  setInterested,
  whenLabel,
  type EventSummary,
} from '@cuny-connect/shared/events';
import { stageShare } from '@cuny-connect/shared/share';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { useAsyncData } from '@cuny-connect/shared/use-async-data';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { EventPoster } from '@/components/event-card';
import { confirmDestructive } from '@/lib/confirm';
import { useSignedInStudent } from '@/lib/session';
import { PageColumn, PageHeader } from '@/components/page-header';
import { ProfilePhoto } from '@/components/profile-photo';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase/browser';

export default function EventPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const student = useSignedInStudent();
  const { state, reload } = useAsyncData(
    () =>
      Promise.all([loadEvent(supabase, id), loadAttendees(supabase, id)]).then(([event, attendees]) => ({
        event,
        attendees,
      })),
    [id],
    'Could not load this event.',
  );
  // A change made on this screen, shown until the next load of the event replaces it.
  const [override, setOverride] = useState<{ base: typeof state; event: EventSummary } | null>(null);
  const loaded = state.status === 'loaded' ? state.data.event : null;
  const event = override && override.base === state ? override.event : loaded;
  const setEvent = (next: EventSummary) => setOverride({ base: state, event: next });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Only for Recently viewed: failing to record it should not get in the way of the event.
    recordView(supabase, id).catch(() => {});
  }, [id]);

  async function toggleGoing() {
    if (!event || !student) return;
    setBusy(true);
    setError(null);
    try {
      await setGoing(supabase, event.id, student.id, !event.going);
      setEvent({ ...event, going: !event.going, goingCount: event.goingCount + (event.going ? -1 : 1) });
      reload();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not save your RSVP.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmNotGoing() {
    const confirmed = await confirmDestructive(
      'Changed your mind?',
      'You’ll be taken off the going list for this event.',
      'I’m not going',
    );
    if (confirmed) await toggleGoing();
  }

  async function toggleStar() {
    if (!event || !student) return;
    setBusy(true);
    const interested = !event.interested;
    setEvent({ ...event, interested, interestedCount: event.interestedCount + (interested ? 1 : -1) });
    try {
      await setInterested(supabase, event.id, student.id, interested);
    } catch (cause) {
      setEvent(event);
      setError(errorMessage(cause, 'Could not save your star.'));
    } finally {
      setBusy(false);
    }
  }

  function shareEvent() {
    if (!event) return;
    stageShare({
      kind: 'event',
      id: event.id,
      title: event.title,
      snippet: `${whenLabel(event.startsAt)} · ${event.location}`,
      imageUrl: event.posterUrl ?? undefined,
    });
    router.push('/share-to');
  }

  return (
    <PageColumn>
      <PageHeader title={event?.title ?? 'Event'} fallbackHref="/events" />
      {state.status === 'loading' && <p>Loading event…</p>}
      {state.status === 'error' && (
        <p role="alert">
          {state.message} <Button onClick={reload}>Try again</Button>
        </p>
      )}
      {state.status === 'loaded' && !event && <p>This event no longer exists.</p>}
      {event && (
        <>
          <EventPoster event={event} large className="max-w-[520px] rounded-2xl" />
          {event.invitedBy && <strong>{event.invitedBy} invited you</strong>}
          <div className="space-y-1">
            <p>{whenLabel(event.startsAt)}</p>
            <p>
              {event.location} · {event.campusShortCode}
            </p>
            {event.address && (
              <a className="underline" href={googleMapsDirectionsUrl(event.address)}>
                {event.address}
              </a>
            )}
            <p>{event.scope === 'cuny' ? 'Open to all CUNY students' : 'For ' + event.campusShortCode + ' students'}</p>
            <p>Hosted by {event.hostLabel ?? event.hostName ?? 'a Student'}</p>
            <p>
              {event.goingCount} going · {event.interestedCount} interested {mutualsBanner(event)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} aria-pressed={event.going} onClick={event.going ? confirmNotGoing : toggleGoing}>
              {event.going ? 'Going ✓' : 'I’m going'}
            </Button>
            <Button variant="outline" disabled={busy} aria-pressed={event.interested} onClick={toggleStar}>
              {event.interested ? '★ Interested' : '☆ Interested'}
            </Button>
            <Button variant="outline" onClick={shareEvent}>
              Share to chat
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
          <p className="whitespace-pre-line">{event.description}</p>
          {state.status === 'loaded' && state.data.attendees.length > 0 && (
            <section>
              <h2 className="font-semibold">Going</h2>
              {state.data.attendees.map(
                (person) =>
                  person && (
                    <Link
                      className="flex items-center gap-2 py-2"
                      key={person.id}
                      href={person.id === student?.id ? '/profile' : '/students/' + person.id}
                    >
                      <ProfilePhoto
                        size={36}
                        uri={person.photo_path ? profilePhotoUrl(supabase, person.photo_path) : null}
                      />
                      {person.id === student?.id ? 'You' : (person.name ?? 'A Student')}
                      {event.mutualsGoing.some((m) => m.id === person.id) && ' · mutual'}
                    </Link>
                  ),
              )}
            </section>
          )}
          <Link href={'/invite/' + id} className="text-primary">
            Invite mutuals
          </Link>
        </>
      )}
    </PageColumn>
  );
}
