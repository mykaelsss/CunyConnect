import { UserIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * A Student's round profile photo.
 * A Student without a photo gets a person icon instead, so the circle is never empty.
 */
export function ProfilePhoto({
  uri,
  size,
  alt,
  className,
}: {
  uri: string | null;
  size: number;
  /** Describe the photo when it means something on its own; leave it out when a name sits next to it. */
  alt?: string;
  className?: string;
}) {
  if (uri) {
    return (
      // Storage URLs come from Supabase, which next/image would need configuring for per deployment.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={uri}
        alt={alt ?? ''}
        width={size}
        height={size}
        className={cn('shrink-0 rounded-full object-cover', className)}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      role={alt ? 'img' : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted', className)}
      style={{ width: size, height: size }}>
      <UserIcon className="text-muted-foreground" fill="currentColor" strokeWidth={0} style={{ width: size * 0.55, height: size * 0.55 }} />
    </span>
  );
}
