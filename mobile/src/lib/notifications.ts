import { countUnreadNotifications, onNotificationsRead } from '@cuny-connect/shared/notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';

/**
 * The unread count for the tab bar, refreshed on tab focus, when the app
 * returns to the foreground, and after the inbox marks notifications read.
 */
export function useUnreadNotifications() {
  const [count, setCount] = useState(0);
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
  useEffect(() => {
    const stopListening = onNotificationsRead(refresh);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      stopListening();
      subscription.remove();
    };
  }, [refresh]);
  return { count, refresh };
}
