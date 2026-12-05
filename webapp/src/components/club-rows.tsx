// Rows shared by a Club Chat's details and its "See all" pages.
import type { Announcement, ClubEvent, Officer } from '@cuny-connect/shared/club-tools';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { ChevronRightIcon, MegaphoneIcon } from 'lucide-react';
import Link from 'next/link';

import { ProfilePhoto } from '@/components/profile-photo';
import { supabase } from '@/lib/supabase/browser';
import { cn } from '@/lib/utils';

export function AnnouncementCard({
  item,
  onOpen,
  lines = 3,
  full = false,
}: {
  item: Announcement;
  onOpen: () => void;
  lines?: 2 | 3;
  /** Show the whole announcement, as on the "See all" page. */
  full?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title="Show this announcement in the chat"
      className="flex w-full flex-col gap-1 rounded-xl bg-muted p-3 text-left hover:bg-muted/70">
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <MegaphoneIcon aria-hidden className="size-3.5 text-primary" />
        <span className="truncate">
          {item.senderName ?? 'Officer'} · {item.sentAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
        </span>
      </span>
      <span className={cn('whitespace-pre-wrap', !full && (lines === 2 ? 'line-clamp-2' : 'line-clamp-3'))}>{item.text}</span>
    </button>
  );
}

export function whenShort(date: Date) {
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** One Club event, opening its event page. */
export function ClubEventRow({ event, past }: { event: ClubEvent; past?: boolean }) {
  return (
    <Link
      href={`/event/${event.id}`}
      className={cn('flex items-center gap-3 rounded-lg py-2 hover:bg-muted/50', past && 'opacity-60')}>
      <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-muted leading-tight">
        <span className="text-xs text-primary">{event.startsAt.toLocaleDateString(undefined, { month: 'short' })}</span>
        <span className="font-semibold">{event.startsAt.getDate()}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold">{event.title}</span>
        <span className="block truncate text-sm text-muted-foreground">
          {whenShort(event.startsAt)} · {event.location}
        </span>
      </span>
      <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
    </Link>
  );
}

/** One Officer: photo, name and title, opening their profile. */
export function OfficerRow({ officer }: { officer: Officer }) {
  return (
    <Link
      href={`/students/${officer.studentId}`}
      className="flex w-22 shrink-0 flex-col items-center gap-1 rounded-lg p-1 text-center hover:bg-muted/50">
      <ProfilePhoto uri={officer.photoPath ? profilePhotoUrl(supabase, officer.photoPath) : null} size={52} />
      <span className="w-full truncate text-sm font-semibold">{officer.name ?? 'Student'}</span>
      <span className="w-full truncate text-xs text-muted-foreground">{officer.title}</span>
    </Link>
  );
}

/** A section heading with an optional "See all (N)" link. */
export function SectionHeading({ title, count, seeAllHref }: { title: string; count?: number; seeAllHref?: string }) {
  return (
    <div className="mt-2 flex items-center justify-between">
      <h2 className="font-semibold">{title}</h2>
      {seeAllHref && (
        <Link href={seeAllHref} className="text-sm text-primary hover:underline">
          See all{count !== undefined ? ` (${count})` : ''}
        </Link>
      )}
    </div>
  );
}
