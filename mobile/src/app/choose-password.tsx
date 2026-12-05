import { PASSWORD_MIN_LENGTH, setPassword, signOut } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { PasswordField } from '@/components/password-field';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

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

  async function save() {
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

  const longEnough = password.length >= PASSWORD_MIN_LENGTH;

  return (
    <AuthScreen
      title={copy.title}
      subtitle={copy.subtitle}
      error={error}
      fields={
        <PasswordField
          label="New password"
          isNew
          value={password}
          onChangeText={setPasswordText}
          hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          returnKeyType="done"
          onSubmitEditing={() => longEnough && save()}
          autoFocus
        />
      }
      actions={
        <>
          <Button label={copy.submit} onPress={save} busy={saving} disabled={!longEnough} />
          <Button label="Sign out" variant="secondary" onPress={() => void signOut(supabase)} />
        </>
      }
    />
  );
}
