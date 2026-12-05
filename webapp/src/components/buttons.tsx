import type { CampusColors } from '@cuny-connect/shared/campus-colors';
import type { ComponentProps } from 'react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

/**
 * The full-width call to action. With `campusColors` it wears the Campus's colors with a stripe of its second
 * color along the top; otherwise the app's accent blue. `busy` shows a spinner and ignores clicks.
 */
export function PrimaryButton({
  campusColors,
  busy,
  disabled,
  children,
  className,
  style,
  ...rest
}: ComponentProps<'button'> & { campusColors?: CampusColors; busy?: boolean }) {
  return (
    <Button
      size="xl"
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={cn('relative w-full overflow-hidden', busy && 'disabled:opacity-100', className)}
      style={
        campusColors
          ? { backgroundColor: campusColors.primary, color: readableTextColor(campusColors.primary), ...style }
          : style
      }
      {...rest}>
      {campusColors ? (
        <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: campusColors.secondary }} />
      ) : null}
      {busy ? <Spinner className="size-5" /> : children}
    </Button>
  );
}

/** A quiet text button in the accent color, for the second choices under a call to action. */
export function SecondaryButton({
  busy,
  disabled,
  children,
  className,
  ...rest
}: ComponentProps<'button'> & { busy?: boolean }) {
  return (
    <Button
      size="xl"
      variant="ghost"
      type="button"
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={cn('text-primary hover:text-primary', className)}
      {...rest}>
      {busy ? <Spinner className="size-5" /> : children}
    </Button>
  );
}

/** Black or white, whichever reads better on `background` (a #rrggbb color). */
function readableTextColor(background: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const srgb = Number.parseInt(background.slice(start, start + 2), 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.179 ? '#000000' : '#FFFFFF';
}
