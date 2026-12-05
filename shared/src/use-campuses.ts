import { useCallback, useEffect, useState } from 'react';

import { listCampuses, type Campus } from './campuses';
import type { CunyClient } from './client';
import { errorMessage } from './error-message';

type CampusesState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; campuses: Campus[] };

/** Loads every Campus, with a `reload` to retry after a failure. */
export function useCampuses(db: CunyClient) {
  const [state, setState] = useState<CampusesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listCampuses(db).then(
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
  }, [db, attempt]);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, reload };
}
