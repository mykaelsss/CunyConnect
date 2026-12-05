import { errorMessage } from '@cuny-connect/shared/error-message';
import { useCallback, useEffect, useState, type DependencyList } from 'react';

export type AsyncData<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'loaded'; data: T };

/**
 * Loads data when the screen opens and again whenever `deps` change, ignoring answers that arrive late.
 * `reload` loads it again, such as after a failure or once the screen comes back into view.
 * A reload keeps showing the data already loaded until the new data arrives.
 */
export function useAsyncData<T>(load: () => Promise<T>, deps: DependencyList, fallbackError: string) {
  const [state, setState] = useState<AsyncData<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => !cancelled && setState({ status: 'loaded', data }),
      (error: unknown) =>
        !cancelled && setState({ status: 'error', message: errorMessage(error, fallbackError) }),
    );
    return () => {
      cancelled = true;
    };
    // `load` is a new function on every render; `deps` says when it actually loads something different.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return { state, reload };
}
