'use client';

import {
  matchesFilter,
  myEventsFilters,
  openInviteCount,
  recentlyViewed,
  trending,
  type EventSummary,
  type MyEventsFilter,
} from '@cuny-connect/shared/events';
import { PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { EventCard } from '@/components/event-card';
import { useCampus } from '@/lib/use-campus';
import { useEvents } from '@/lib/use-events';
import { cn } from '@/lib/utils';

const BIG_CARD = 220;
const SMALL_CARD = 132;

/**
 * The hub for what's happening: the Student's own events (going, invited, hosting, starred), what's trending on their
 * Home Campus and across CUNY, and the events they looked at recently.
 */
export default function Events() {
  const { student, events, busy, error, toggleInterested } = useEvents();
  const campus = useCampus(student?.homeCampusId);
  const [filter, setFilter] = useState<MyEventsFilter>('all');

  const sections = useMemo(() => {
    if (!student) return null;
    return {
      mine: events.filter((event) => matchesFilter(event, filter, student.id)),
      invites: openInviteCount(events),
      home: trending(events, student.homeCampusId).slice(0, 12),
      // CUNY-wide events show in both rows: on every Campus, and across CUNY.
      cuny: trending(events).slice(0, 12),
      recent: recentlyViewed(events),
    };
  }, [events, filter, student]);
  const loading = busy && events.length === 0;

  return (
    <main className="mx-auto w-full max-w-5xl pb-10 md:pt-6">
      <title>Events · CUNY Connect</title>
      <header className="flex items-center justify-between px-5 pt-2">
        <h1 className="font-heading text-[34px] leading-11 font-semibold tracking-[-1.2px]">Events</h1>
        <Link
          href="/host-event"
          className="flex min-h-10 items-center gap-1.5 rounded-full bg-muted px-3.5 text-sm font-semibold transition-opacity hover:opacity-80">
          <PlusIcon className="size-4" />
          Host
        </Link>
      </header>
      {error && (
        <p role="alert" className="px-5 text-destructive">
          {error}
        </p>
      )}

      <SectionTitle>My Events</SectionTitle>
      <div role="tablist" aria-label="My Events" className="no-scrollbar mb-3 flex gap-2 overflow-x-auto px-5">
        {myEventsFilters.map((option) => {
          const selected = option.value === filter;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setFilter(option.value)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border-[1.5px] px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-80',
                selected ? 'border-foreground bg-accent' : 'border-transparent bg-muted',
              )}>
              {option.label}
              {option.value === 'invites' && (sections?.invites ?? 0) > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E5484D] px-1.5 text-xs text-white">
                  {sections?.invites}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <EventRow
        events={sections?.mine ?? []}
        size={BIG_CARD}
        onToggleInterested={toggleInterested}
        empty={loading ? 'Loading…' : emptyMessage(filter)}
      />

      <hr className="mt-6 border-muted" />
      <SectionTitle>Trending at {campus?.shortCode ?? 'your campus'}</SectionTitle>
      <EventRow
        events={sections?.home ?? []}
        size={BIG_CARD}
        onToggleInterested={toggleInterested}
        empty={loading ? 'Loading…' : 'Nothing on your campus yet. Host the first one!'}
      />

      <SectionTitle>Trending CUNY-wide</SectionTitle>
      <EventRow
        events={sections?.cuny ?? []}
        size={BIG_CARD}
        onToggleInterested={toggleInterested}
        empty={loading ? 'Loading…' : 'No CUNY-wide events yet.'}
      />

      {(sections?.recent.length ?? 0) > 0 && (
        <>
          <SectionTitle>Recently viewed</SectionTitle>
          <EventRow events={sections?.recent ?? []} size={SMALL_CARD} compact empty="" />
        </>
      )}
    </main>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-6 mb-3 px-5 text-2xl font-semibold">{children}</h2>;
}

function emptyMessage(filter: MyEventsFilter): string {
  switch (filter) {
    case 'going':
      return 'Open an event and say you’re going.';
    case 'invites':
      return 'No invites yet. When a mutual invites you, it shows up here.';
    case 'hosting':
      return 'Events you host show up here. Choose Host to start one.';
    case 'interested':
      return 'Star any event to save it here.';
    case 'all':
      return 'Events you’re going to, invited to, hosting or starred show up here.';
  }
}

function EventRow({
  events,
  size,
  empty,
  compact,
  onToggleInterested,
}: {
  events: EventSummary[];
  size: number;
  empty: string;
  compact?: boolean;
  onToggleInterested?: (event: EventSummary) => void;
}) {
  if (events.length === 0) {
    return <p className="px-5 py-3 text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="no-scrollbar flex gap-3.5 overflow-x-auto px-5 pb-1">
      {events.map((event) => (
        <li key={event.id}>
          <EventCard event={event} size={size} compact={compact} onToggleInterested={onToggleInterested} />
        </li>
      ))}
    </ul>
  );
}
