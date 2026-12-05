'use client';

import { ArrowLeftIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * A pushed page's header: a back button, the title (also the browser tab's), and optional actions on the right.
 * Back returns to where the Student came from, or to `fallbackHref` when the page was opened straight from its address.
 */
export function PageHeader({
  title,
  fallbackHref = '/',
  actions,
}: {
  title: string;
  fallbackHref?: string;
  actions?: ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="flex items-center gap-2 py-2">
      <title>{`${title} · CUNY Connect`}</title>
      <button
        type="button"
        aria-label="Back"
        onClick={() => (window.history.length > 1 ? router.back() : router.push(fallbackHref))}
        className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-muted">
        <ArrowLeftIcon className="size-5" />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{title}</h1>
      {actions}
    </header>
  );
}

/** The centered column every pushed page sits in. */
export function PageColumn({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex w-full max-w-170 flex-col gap-4 px-4 pb-10 md:pt-4">{children}</main>;
}
