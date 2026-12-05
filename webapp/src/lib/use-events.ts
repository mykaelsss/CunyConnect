'use client';

import { errorMessage } from '@cuny-connect/shared/error-message';
import { loadEvents, setInterested, type EventSummary } from '@cuny-connect/shared/events';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';

/**
 * Every upcoming event, loaded when the page opens and again when the browser tab comes back into view,
 * with a star toggle that updates the card straight away.
 */
export function useEvents() {
  const student = useSignedInStudent();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  // Only the newest read may change the list.
  const request = useRef(0);

  useEffect(() => {
    const current = ++request.current;
    let left = false;
    const isCurrent = () => !left && current === request.current;
    loadEvents(supabase).then(
      (loaded) => {
        if (!isCurrent()) return;
        setEvents(loaded);
        setError(null);
        setBusy(false);
      },
      (cause) => {
        if (!isCurrent()) return;
        setError(errorMessage(cause, 'Could not load events.'));
        setBusy(false);
      },
    );
    return () => {
      left = true;
    };
  }, [reloads]);

  const reload = useCallback(() => {
    setBusy(true);
    setReloads((n) => n + 1);
  }, []);
  useRefetchOnFocus(reload);

  const update = useCallback((id: string, change: (event: EventSummary) => EventSummary) => {
    // A read in flight may hold the star from before this tap.
    request.current++;
    setBusy(false);
    setEvents((previous) => previous.map((event) => (event.id === id ? change(event) : event)));
  }, []);

  const toggleInterested = useCallback(
    async (event: EventSummary) => {
      if (!student) return;
      const interested = !event.interested;
      const star = (value: boolean) => (current: EventSummary) => ({
        ...current,
        interested: value,
        interestedCount: current.interestedCount + (value === current.interested ? 0 : value ? 1 : -1),
      });
      update(event.id, star(interested));
      try {
        await setInterested(supabase, event.id, student.id, interested);
      } catch (cause) {
        update(event.id, star(!interested));
        setError(errorMessage(cause, 'Could not save your star.'));
      }
    },
    [student, update],
  );

  return { student, events, busy, error, reload, toggleInterested };
}
