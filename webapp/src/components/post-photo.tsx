'use client';

import Link from 'next/link';
import { useState } from 'react';

import { PhotoViewer } from '@/components/photo-viewer';

// The tallest and widest shapes a photo keeps in the feed; anything beyond is cropped to fit.
const TALLEST = 4 / 5;
const WIDEST = 1.91;
// Used for older Posts with no saved size, until their photo loads.
const LOADING_RATIO = 4 / 3;

/**
 * A photo in a Post, shown at its own shape so it fills the full width without gray bars.
 * Clicking it opens the Post from a feed (`href`), or the full-window photo on the Post's own page.
 */
export function PostPhoto({
  uri,
  ratio: savedRatio,
  label = 'Post photo',
  href,
}: {
  uri: string;
  /** The photo's width divided by its height, when it was saved with the Post. */
  ratio?: number;
  label?: string;
  href?: string;
}) {
  const [measuredRatio, setMeasuredRatio] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const shown = Math.min(WIDEST, Math.max(TALLEST, savedRatio ?? measuredRatio ?? LOADING_RATIO));

  const photo = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private Storage URL that next/image can't cache */}
      <img
        src={uri}
        alt={label}
        onLoad={
          savedRatio ? undefined : (event) => setMeasuredRatio(event.currentTarget.naturalWidth / event.currentTarget.naturalHeight)
        }
        className="w-full bg-muted object-cover"
        style={{ aspectRatio: shown }}
      />
      {/* A faint edge so white or very light photos don't melt into the page. */}
      <span className="pointer-events-none absolute inset-0 rounded-[14px] border border-foreground/10" />
    </>
  );
  const frame = 'relative my-1.5 block w-full overflow-hidden rounded-[14px] transition-opacity hover:opacity-90';

  if (href) {
    return (
      <Link href={href} className={frame}>
        {photo}
      </Link>
    );
  }
  return (
    <>
      <button type="button" aria-label={`${label}. Open full size`} onClick={() => setOpen(true)} className={frame}>
        {photo}
      </button>
      <PhotoViewer uri={uri} label={label} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
