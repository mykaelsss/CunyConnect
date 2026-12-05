'use client';

import { sendCode } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth/auth-screen';
import { PrimaryButton } from '@/components/buttons';
import { EmailField } from '@/components/text-field';
import { useAuthHref } from '@/lib/auth-links';
import { supabase } from '@/lib/supabase/browser';

/** A Student who forgot their password gets a 6-digit code by email, then chooses a new password. */
export default function ForgotPassword() {
  const router = useRouter();
  const authHref = useAuthHref();
  const [email, setEmail] = useState(useSearchParams().get('email') ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!email.trim() || sending) {
      return;
    }
    setError(null);
    setSending(true);
    try {
      await sendCode(supabase, { purpose: 'resetPassword', email });
      router.push(authHref('/verify', { purpose: 'resetPassword', email: email.trim() }));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send your code.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthScreen
      title="Reset your password"
      subtitle="We will email you a 6-digit code. Once you type it in, you can choose a new password."
      error={error}
      onSubmit={send}
      fields={<EmailField value={email} onChange={(event) => setEmail(event.target.value)} autoFocus />}
      actions={
        <PrimaryButton type="submit" busy={sending} disabled={!email.trim()}>
          Send code
        </PrimaryButton>
      }
    />
  );
}
