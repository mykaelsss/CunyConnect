import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { errorMessage } from './error-message';
import { getStudent, type Student } from './students';
import { supabase } from './supabase';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  /** Signed in, but the Student could not be loaded (for example, the backend is unreachable). */
  | { status: 'error'; message: string }
  | { status: 'signedIn'; student: Student };

type SessionContextValue = {
  state: SessionState;
  /** Loads the signed-in Student again, after their profile changes or a failed load. */
  reloadStudent: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Tracks whether a Student is signed in and loads their Student record.
 * Supabase restores a saved session on launch, so a returning Student goes straight in.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  /** The id of the signed-in Student, or null when signed out; undefined until Supabase reports. */
  const studentId = useRef<string | null | undefined>(undefined);

  const load = useCallback(async (id: string | null) => {
    if (id === null) {
      setState({ status: 'signedOut' });
      return;
    }
    try {
      const student = await getStudent(id);
      // Ignore a load that finished after the Student signed out or someone else signed in.
      if (studentId.current === id) {
        setState({ status: 'signedIn', student });
      }
    } catch (error) {
      if (studentId.current === id) {
        setState({
          status: 'error',
          message: errorMessage(error, 'Could not load your profile.'),
        });
      }
    }
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id ?? null;
      // Token refreshes keep the same Student, so only react when who is signed in changes.
      if (id === studentId.current) {
        return;
      }
      studentId.current = id;
      void load(id);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const reloadStudent = useCallback(async () => {
    if (studentId.current !== undefined) {
      await load(studentId.current);
    }
  }, [load]);

  return <SessionContext value={{ state, reloadStudent }}>{children}</SessionContext>;
}

export function useSession(): SessionContextValue {
  const value = use(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside a SessionProvider.');
  }
  return value;
}

/**
 * The signed-in Student, for screens that are only reachable while signed in.
 * It is briefly null while such a screen unmounts after sign-out, so those screens render nothing then.
 */
export function useSignedInStudent(): Student | null {
  const { state } = useSession();
  return state.status === 'signedIn' ? state.student : null;
}
