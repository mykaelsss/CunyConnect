import { Spinner } from '@/components/ui/spinner';

/** Fills the page with a spinner while it waits for something it cannot show anything without. */
export function PageSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner className="size-6 text-muted-foreground" />
    </div>
  );
}
