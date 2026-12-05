'use client';

import { audienceLabel, mutualsBanner, whenLabel, type EventSummary } from '@cuny-connect/shared/events';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { CircleCheckIcon, MailIcon, StarIcon } from 'lucide-react';
import Link from 'next/link';

import { ProfilePhoto } from '@/components/profile-photo';
import { supabase } from '@/lib/supabase/browser';
import { cn } from '@/lib/utils';

/** Colors for events without a poster, picked from the event's id so each keeps its own. */
const POSTER_COLORS = ['#3B2A8C', '#8C2A5E', '#1F6E5C', '#A3541B', '#23508F', '#6B2A8C'];

function fallbackColor(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return POSTER_COLORS[Math.abs(hash) % POSTER_COLORS.length];
}

/** An event's poster, or a colored square with its title when it has none. Fills the width it is given. */
export function EventPoster({ event, large, className }: { event: EventSummary; large?: boolean; className?: string }) {
  if (event.posterUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- posters come from Supabase Storage at any size
      <img src={event.posterUrl} alt="" className={cn('aspect-square w-full object-cover', className)} />
    );
  }
  return (
    <div
      className={cn('flex aspect-square w-full flex-col justify-end p-3.5', className)}
      style={{ backgroundColor: fallbackColor(event.id) }}>
      <span
        className={cn(
          'line-clamp-4 font-extrabold [overflow-wrap:anywhere] text-white',
          large ? 'text-[26px] leading-[30px]' : 'text-base leading-[19px]',
        )}>
        {event.title}
      </span>
    </div>
  );
}

/**
 * One event as a square poster card: who among your mutuals is going in a banner at the top, "You're invited!" at
 * the bottom left, and a star at the bottom right to mark it Interested. Clicking the card opens the event.
 */
export function EventCard({
  event,
  size,
  onToggleInterested,
  compact = false,
}: {
  event: EventSummary;
  size: number;
  /** Leave out to hide the star, as in Recently viewed. */
  onToggleInterested?: (event: EventSummary) => void;
  /** Smaller text and no banner, for Recently viewed. */
  compact?: boolean;
}) {
  const banner = compact ? null : mutualsBanner(event, { short: true });
  const when = whenLabel(event.startsAt);

  return (
    <div className="relative shrink-0" style={{ width: size }}>
      <Link
        href={`/event/${event.id}`}
        aria-label={`${event.title}, ${when}${banner ? `, ${mutualsBanner(event)}` : ''}`}
        className="group block transition-opacity hover:opacity-90">
        <div className="relative">
          <EventPoster event={event} large={size > 200} className={compact ? 'rounded-xl' : 'rounded-2xl'} />
          {banner && (
            <div className="absolute inset-x-2.5 top-2.5 flex items-center gap-1.5">
              <div className="flex">
                {event.mutualsGoing.slice(0, 3).map((mutual, index) => (
                  <span key={mutual.id} className={cn('rounded-full border-2 border-white', index > 0 && '-ml-2')}>
                    <ProfilePhoto
                      uri={mutual.photo_path ? profilePhotoUrl(supabase, mutual.photo_path) : null}
                      size={20}
                    />
                  </span>
                ))}
              </div>
              <span className="truncate rounded-full bg-white px-2.5 py-1 text-sm font-semibold text-[#111]">
                {banner}
              </span>
            </div>
          )}
          {!compact && (event.going || event.invitedBy) && (
            <span className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-[#111]/82 px-2.5 py-1.5 text-sm font-semibold text-white">
              {event.going ? (
                <>
                  <CircleCheckIcon className="size-3.5 text-[#30A46C]" strokeWidth={2.5} />
                  Going
                </>
              ) : (
                <>
                  <MailIcon className="size-3.5 text-[#E5484D]" strokeWidth={2.5} />
                  You&apos;re invited!
                </>
              )}
            </span>
          )}
        </div>
        <p className={cn('mt-2 line-clamp-2 font-bold', compact && 'text-sm')}>{event.title}</p>
        <p className="truncate text-sm text-muted-foreground">
          {compact ? when : `${when} · ${audienceLabel(event)}`}
        </p>
      </Link>
      {onToggleInterested && (
        <button
          type="button"
          aria-label={event.interested ? 'Remove from Interested' : 'Mark as Interested'}
          aria-pressed={event.interested}
          onClick={() => onToggleInterested(event)}
          className="absolute right-2.5 flex size-10 items-center justify-center rounded-full border border-white/60 bg-[#111]/55 transition-opacity hover:opacity-80"
          style={{ top: size - 50 }}>
          <StarIcon
            className={cn('size-5', event.interested ? 'fill-[#FFD23F] text-[#FFD23F]' : 'text-white')}
            strokeWidth={2}
          />
        </button>
      )}
    </div>
  );
}
