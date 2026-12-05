'use client';

import { useEffect, useRef } from 'react';

/**
 * Calls `reload` again when the browser tab comes back into view, the web's stand-in for the mobile app's
 * useFocusEffect, so a page shows what changed while the Student was away. Page changes already remount pages.
 */
export function useRefetchOnFocus(reload: () => void) {
  const latest = useRef(reload);
  useEffect(() => {
    latest.current = reload;
  });
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && latest.current();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
