'use client';

import { countUnreadNotifications, onNotificationsRead } from '@cuny-connect/shared/notifications';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from '@/lib/supabase/browser';

/**
 * The unread count for the Notifications badge, refreshed on every page change, when the browser tab comes back
 * into view, and after the inbox marks notifications read.
 */
export function useUnreadNotifications() {
  const [count, setCount] = useState(0);
  const pathname = usePathname();
  const latestRequest = useRef(0);
  const refresh = useCallback(() => {
    const request = ++latestRequest.current;
    countUnreadNotifications(supabase).then(
      (unread) => {
        if (request === latestRequest.current) setCount(unread);
      },
      () => {},
    );
  }, []);

  useEffect(refresh, [refresh, pathname]);
  useEffect(() => {
    const stopListening = onNotificationsRead(refresh);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopListening();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);
  return count;
}

/** A badge's text: nothing when there is nothing unread, and 99+ past 99, like the mobile tab bar. */
export function badgeText(count: number): string | null {
  return count === 0 ? null : count > 99 ? '99+' : String(count);
}
