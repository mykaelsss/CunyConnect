'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

/**
 * Builds links between the signing-in pages that keep `next`, the page a signed-out visitor was sent away from,
 * so they land back on it once they are in.
 */
export function useAuthHref() {
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  return useCallback(
    (pathname: string, params: Record<string, string | undefined> = {}) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params)) {
        if (value) {
          query.set(key, value);
        }
      }
      if (next) {
        query.set('next', next);
      }
      const search = query.toString();
      return search ? `${pathname}?${search}` : pathname;
    },
    [next],
  );
}
