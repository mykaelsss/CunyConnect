import { useCallback, useEffect, useState } from 'react';

import { errorMessage } from './error-message';
import { supabase } from './supabase';

export type Campus = {
  id: string;
  name: string;
  shortCode: string;
};

export async function listCampuses(): Promise<Campus[]> {
  const { data, error } = await supabase
    .from('campuses')
    .select('id, name, short_code')
    .order('name');
  if (error) {
    throw error;
  }
  return data.map((row) => ({ id: row.id, name: row.name, shortCode: row.short_code }));
}

type CampusesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; campuses: Campus[] };

/** Loads every Campus, with a `reload` to retry after a failure. */
export function useCampuses() {
  const [state, setState] = useState<CampusesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listCampuses().then(
      (campuses) => !cancelled && setState({ status: 'loaded', campuses }),
      (error: unknown) =>
        !cancelled &&
        setState({
          status: 'error',
          message: errorMessage(error, 'Something went wrong.'),
        }),
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, reload };
}
