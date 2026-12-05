import { startSignUp } from '@cuny-connect/shared/auth';
import { campusButtonColors } from '@cuny-connect/shared/campus-colors';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { uuid } from 'expo';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { EmailField } from '@/components/email-field';
import { supabase } from '@/lib/supabase';

/**
 * A new Student arrives here from the Campus picker with their Home Campus and enters their CUNY email.
 * The code we email them proves the inbox is theirs; they create a password once it checks out.
 */
export default function SignUp() {
  const { campusId, campusName, campusPrimary, campusSecondary } = useLocalSearchParams<{
    campusId: string;
    campusName?: string;
    campusPrimary?: string;
    campusSecondary?: string;
  }>();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  function signIn(fromExistingAccount = false) {
    router.replace({
      pathname: '/sign-in',
      params: {
        email: email.trim(),
        ...(campusPrimary ? { campusPrimary } : {}),
        ...(campusSecondary ? { campusSecondary } : {}),
        ...(fromExistingAccount ? { fromSignUp: 'existing-account' } : {}),
      },
    });
  }

  async function send() {
    const address = email.trim();
    if (!address || submitting.current) {
      return;
    }
    submitting.current = true;
    setError(null);
    setSending(true);
    try {
      const result = await startSignUp(supabase, address, campusId, uuid.v4());
      if (result === 'existingAccount') {
        signIn(true);
        return;
      }
      router.push({ pathname: '/verify', params: { purpose: 'signUp', email: address } });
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
      campusName={campusName}
      subtitle="Enter your CUNY email to get a 6-digit verification code. You’ll choose a password after you verify."
      error={error}
      fields={
        <EmailField
          value={email}
          onChangeText={setEmail}
          returnKeyType="go"
          onSubmitEditing={send}
          editable={!sending}
        />
      }
      actions={
        <Button
          label="Continue"
          campusColors={campusButtonColors(campusPrimary, campusSecondary)}
          onPress={send}
          busy={sending}
          disabled={!email.trim()}
        />
      }
      footer={
        <Button
          label="Already have an account? Sign in"
          variant="secondary"
          disabled={sending}
          onPress={() => signIn()}
        />
      }
    />
  );
}
