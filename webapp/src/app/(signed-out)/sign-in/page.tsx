'use client';

import { sendCode, signInWithPassword } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';

import { AuthScreen } from '@/components/auth/auth-screen';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { PasswordField } from '@/components/password-field';
import { EmailField } from '@/components/text-field';
import { useAuthHref } from '@/lib/auth-links';
import { supabase } from '@/lib/supabase/browser';
import { useCampus } from '@/lib/use-campus';

/**
 * A returning Student signs in with their CUNY email and password,
 * or has a 6-digit code emailed to them instead, or starts resetting a forgotten password.
 */
export default function SignIn() {
  const router = useRouter();
  const authHref = useAuthHref();
  const searchParams = useSearchParams();
  const initialEmail = searchParams.get('email') ?? '';
  const fromSignUp = searchParams.get('fromSignUp');
  const campus = useCampus(searchParams.get('campus'));
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'code' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  async function signIn() {
    if (!email.trim() || !password || submitting.current) {
      return;
    }
    submitting.current = true;
    setError(null);
    setBusy('password');
    try {
      // On success the session takes the Student into the app, so there is nowhere to navigate.
      await signInWithPassword(supabase, email, password);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not sign you in.'));
      submitting.current = false;
      setBusy(null);
    }
  }

  async function signInWithCode() {
    if (!email.trim() || submitting.current) {
      return;
    }
    submitting.current = true;
    setError(null);
    setBusy('code');
    try {
      await sendCode(supabase, { purpose: 'signIn', email });
      router.push(authHref('/verify', { purpose: 'signIn', email: email.trim() }));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send your code.'));
    } finally {
      submitting.current = false;
      setBusy(null);
    }
  }

  const hasEmail = email.trim() !== '';

  return (
    <AuthScreen
      title="Welcome back"
      subtitle={
        fromSignUp === 'existing-account' && email === initialEmail
          ? 'You already have a CUNY Connect account with this email. Sign in to continue.'
          : 'Sign in with your CUNY email and password.'
      }
      error={error}
      onSubmit={signIn}
      fields={
        <>
          <EmailField
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy !== null}
            autoFocus={!initialEmail}
          />
          <PasswordField
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy !== null}
            autoFocus={!!initialEmail}
          />
        </>
      }
      actions={
        <>
          <PrimaryButton
            type="submit"
            campusColors={campus?.colors}
            busy={busy === 'password'}
            disabled={!hasEmail || password === '' || busy !== null}>
            Sign in
          </PrimaryButton>
          <div className="flex flex-wrap justify-between">
            <SecondaryButton onClick={signInWithCode} busy={busy === 'code'} disabled={!hasEmail || busy !== null}>
              Email me a code
            </SecondaryButton>
            <SecondaryButton
              disabled={busy !== null}
              onClick={() => router.push(authHref('/forgot-password', { email: email.trim() || undefined }))}>
              Forgot password?
            </SecondaryButton>
          </div>
        </>
      }
      footer={
        <SecondaryButton className="w-full" disabled={busy !== null} onClick={() => router.push(authHref('/welcome'))}>
          New to CUNY Connect? Sign up
        </SecondaryButton>
      }
    />
  );
}
