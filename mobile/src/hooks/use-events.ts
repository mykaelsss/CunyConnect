import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { errorMessage } from '@/lib/error-message';
import { loadEvents, setInterested, type EventSummary } from '@/lib/events';
import { useSignedInStudent } from '@/lib/session';

/**
 * Every upcoming event, reloaded whenever the Events tab comes into view (so going, invites and Recently viewed
 * from the event screen show up on return), with a star toggle that updates the card straight away.
 */
export function useEvents() {
  const student = useSignedInStudent();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);

  const reload = useCallback(async () => {
    const current = ++request.current;
    setBusy(true);
    setError(null);
    try {
      const loaded = await loadEvents();
      if (current === request.current) setEvents(loaded);
    } catch (cause) {
      if (current === request.current) setError(errorMessage(cause, 'Could not load events.'));
    } finally {
      if (current === request.current) setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
      return () => {
        request.current++;
      };
    }, [reload]),
  );

  const update = useCallback((id: string, change: (event: EventSummary) => EventSummary) => {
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
        await setInterested(event.id, student.id, interested);
      } catch (cause) {
        update(event.id, star(!interested));
        setError(errorMessage(cause, 'Could not save your star.'));
      }
    },
    [student, update],
  );

  return { student, events, busy, error, reload, toggleInterested };
}
