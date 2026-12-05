'use client';

import { startSignUp } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';

import { AuthScreen } from '@/components/auth/auth-screen';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { EmailField } from '@/components/text-field';
import { useAuthHref } from '@/lib/auth-links';
import { supabase } from '@/lib/supabase/browser';
import { useCampus } from '@/lib/use-campus';

/**
 * A new Student arrives here from the Campus picker with their Home Campus and enters their CUNY email.
 * The code we email them proves the inbox is theirs; they create a password once it checks out.
 */
export default function SignUp() {
  const router = useRouter();
  const authHref = useAuthHref();
  const campusId = useSearchParams().get('campus');
  const campus = useCampus(campusId);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  function signIn(fromExistingAccount = false) {
    router.replace(
      authHref('/sign-in', {
        email: email.trim() || undefined,
        campus: campusId ?? undefined,
        fromSignUp: fromExistingAccount ? 'existing-account' : undefined,
      }),
    );
  }

  async function send() {
    const address = email.trim();
    if (!address || !campusId || submitting.current) {
      return;
    }
    submitting.current = true;
    setError(null);
    setSending(true);
    try {
      const result = await startSignUp(supabase, address, campusId, crypto.randomUUID());
      if (result === 'existingAccount') {
        signIn(true);
        return;
      }
      router.push(authHref('/verify', { purpose: 'signUp', email: address }));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send your code.'));
    } finally {
      submitting.current = false;
      setSending(false);
    }
  }

  return (
    <AuthScreen
      title="Create your account"
      campusName={campus?.name}
      subtitle="Enter your CUNY email to get a 6-digit verification code. You’ll choose a password after you verify."
      error={campusId ? error : 'Pick your Campus first.'}
      onSubmit={send}
      fields={<EmailField value={email} onChange={(event) => setEmail(event.target.value)} disabled={sending} autoFocus />}
      actions={
        <PrimaryButton type="submit" campusColors={campus?.colors} busy={sending} disabled={!email.trim() || !campusId}>
          Continue
        </PrimaryButton>
      }
      footer={
        <SecondaryButton className="w-full" disabled={sending} onClick={() => signIn()}>
          Already have an account? Sign in
        </SecondaryButton>
      }
    />
  );
}
