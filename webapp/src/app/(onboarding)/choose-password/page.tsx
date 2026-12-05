'use client';

import { PASSWORD_MIN_LENGTH, setPassword, signOut } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth/auth-screen';
import { PrimaryButton, SecondaryButton } from '@/components/buttons';
import { PasswordField } from '@/components/password-field';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

const COPY = {
  create: {
    title: 'Create a password',
    subtitle:
      'Next time, sign in with your CUNY email and this password. You can always have a code emailed to you instead.',
    submit: 'Continue',
  },
  reset: {
    title: 'Choose a new password',
    subtitle: 'Your old password stops working once you save this one.',
    submit: 'Save password',
  },
};

/**
 * A signed-in Student chooses a password before going any further:
 * a new Student who signed up with a code creates their first one,
 * and a Student who verified a reset code replaces the one they forgot.
 */
export default function ChoosePassword() {
  const { state, passwordChosen } = useSession();
  const [password, setPasswordText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.status !== 'signedIn' || state.passwordStep === null) {
    return null;
  }
  const copy = COPY[state.passwordStep];
  const longEnough = password.length >= PASSWORD_MIN_LENGTH;

  async function save() {
    if (!longEnough || saving) {
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await setPassword(supabase, password);
      // The session then moves the Student on to profile setup or into the app.
      await passwordChosen();
    } catch (cause) {
      setError(errorMessage(cause, 'Could not save your password.'));
      setSaving(false);
    }
  }

  return (
    <AuthScreen
      title={copy.title}
      subtitle={copy.subtitle}
      error={error}
      onSubmit={save}
      fields={
        <PasswordField
          label="New password"
          isNew
          value={password}
          onChange={(event) => setPasswordText(event.target.value)}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          autoFocus
        />
      }
      actions={
        <>
          <PrimaryButton type="submit" busy={saving} disabled={!longEnough}>
            {copy.submit}
          </PrimaryButton>
          <SecondaryButton onClick={() => void signOut(supabase)}>Sign out</SecondaryButton>
        </>
      }
    />
  );
}
