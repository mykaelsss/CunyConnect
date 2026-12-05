'use client';

import { sendCode, verifyCode, type CodeRequest } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth/auth-screen';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { TextField } from '@/components/text-field';
import { supabase } from '@/lib/supabase/browser';

const CODE_LENGTH = 6;
const PURPOSES: CodeRequest['purpose'][] = ['signUp', 'signIn', 'resetPassword'];

/**
 * A Student types in the 6-digit code from their email.
 * Once it checks out they are signed in, and the page gate moves them on:
 * to create or reset their password, to profile setup, or into the app.
 */
export default function Verify() {
  const searchParams = useSearchParams();
  const purpose = searchParams.get('purpose') as CodeRequest['purpose'] | null;
  const request: CodeRequest = {
    purpose: purpose && PURPOSES.includes(purpose) ? purpose : 'signIn',
    email: searchParams.get('email') ?? '',
  };
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function verify(candidate: string) {
    if (candidate.length !== CODE_LENGTH || verifying) {
      return;
    }
    setError(null);
    setNotice(null);
    setVerifying(true);
    try {
      await verifyCode(supabase, request, candidate);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not check your code.'));
      setVerifying(false);
    }
  }

  async function resend() {
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      await sendCode(supabase, request);
      setCode('');
      setNotice('We sent you a new code. Codes from earlier emails no longer work.');
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send a new code.'));
    } finally {
      setResending(false);
    }
  }

  function onChangeCode(text: string) {
    const digits = text.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH) {
      void verify(digits);
    }
  }

  return (
    <AuthScreen
      title="Check your email"
      subtitle={`We sent a ${CODE_LENGTH}-digit code to ${request.email}.`}
      error={error}
      notice={notice}
      onSubmit={() => void verify(code)}
      fields={
        <TextField
          label="Code"
          value={code}
          onChange={(event) => onChangeCode(event.target.value)}
          placeholder="123456"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          className="text-center text-[28px] tracking-[8px] md:text-[28px]"
          autoFocus
        />
      }
      actions={
        <>
          <PrimaryButton type="submit" busy={verifying} disabled={code.length !== CODE_LENGTH}>
            {request.purpose === 'signIn' ? 'Sign in' : 'Continue'}
          </PrimaryButton>
          <SecondaryButton onClick={resend} busy={resending}>
            Send a new code
          </SecondaryButton>
        </>
      }
    />
  );
}
