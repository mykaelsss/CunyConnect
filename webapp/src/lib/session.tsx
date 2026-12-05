'use client';

import { hasPassword } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import {
  clearPasswordResetPending,
  isPasswordResetPending,
  markPasswordResetPending,
} from '@cuny-connect/shared/password-reset';
import { getStudent, type Student } from '@cuny-connect/shared/students';
import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase/browser';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  /** Signed in, but the Student could not be loaded (for example, the backend is unreachable). */
  | { status: 'error'; message: string }
  | { status: 'signedIn'; student: Student; passwordStep: PasswordStep | null };

/**
 * Why a signed-in Student has to choose a password before going on:
 * they signed up with a code and have not created one yet, or they verified a code to reset a forgotten one.
 */
export type PasswordStep = 'create' | 'reset';

type SessionContextValue = {
  state: SessionState;
  /** Loads the signed-in Student again, after their profile changes or a failed load. */
  reloadStudent: () => Promise<void>;
  /** Call once the Student has saved the password their password step asked for. */
  passwordChosen: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Tracks whether a Student is signed in and loads their Student record, like the mobile app's SessionProvider.
 * The session cookie survives reloads, so a returning Student goes straight in.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  /** The id of the signed-in Student, or null when signed out; undefined until Supabase reports. */
  const studentId = useRef<string | null | undefined>(undefined);

  const load = useCallback(async (id: string | null) => {
    if (id === null) {
      clearPasswordResetPending();
      setState({ status: 'signedOut' });
      return;
    }
    try {
      const [student, hasChosenPassword] = await Promise.all([getStudent(supabase, id), hasPassword(supabase)]);
      // Ignore a load that finished after the Student signed out or someone else signed in.
      if (studentId.current === id) {
        setState({ status: 'signedIn', student, passwordStep: passwordStepFor(id, hasChosenPassword) });
      }
    } catch (error) {
      if (studentId.current === id) {
        setState({ status: 'error', message: errorMessage(error, 'Could not load your profile.') });
      }
    }
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? null;
      // Verifying a password reset code signs the Student in with this event instead of SIGNED_IN.
      if (event === 'PASSWORD_RECOVERY' && id !== null) {
        markPasswordResetPending(id);
      }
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

  const passwordChosen = useCallback(async () => {
    clearPasswordResetPending();
    await reloadStudent();
  }, [reloadStudent]);

  return <SessionContext value={{ state, reloadStudent, passwordChosen }}>{children}</SessionContext>;
}

function passwordStepFor(studentId: string, hasChosenPassword: boolean): PasswordStep | null {
  if (isPasswordResetPending(studentId)) {
    return 'reset';
  }
  return hasChosenPassword ? null : 'create';
}

export function useSession(): SessionContextValue {
  const value = use(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside a SessionProvider.');
  }
  return value;
}

/**
 * The signed-in Student, for pages that are only reachable while signed in.
 * It is briefly null while such a page unmounts after sign-out, so those pages render nothing then.
 */
export function useSignedInStudent(): Student | null {
  const { state } = useSession();
  return state.status === 'signedIn' ? state.student : null;
}

/**
 * How far along the Student is, which decides the pages they may see:
 * signed out, choosing a password, setting up their profile, or in the app.
 */
export type Stage = 'signedOut' | 'choosingPassword' | 'settingUpProfile' | 'inApp';

export function stageOf(state: SessionState): Stage | null {
  if (state.status === 'loading' || state.status === 'error') {
    return null;
  }
  if (state.status === 'signedOut') {
    return 'signedOut';
  }
  if (state.passwordStep !== null) {
    return 'choosingPassword';
  }
  return state.student.profile === null ? 'settingUpProfile' : 'inApp';
}

/** Where each stage starts. */
export const stageHome: Record<Stage, string> = {
  signedOut: '/welcome',
  choosingPassword: '/choose-password',
  settingUpProfile: '/profile-setup',
  inApp: '/',
};
