import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { EmailField } from '@/components/email-field';
import { sendCode } from '@/lib/auth';
import { errorMessage } from '@/lib/error-message';

/**
 * A new Student arrives here from the Campus picker with their Home Campus and enters their CUNY email.
 * The code we email them proves the inbox is theirs; they create a password once it checks out.
 */
export default function SignUp() {
  const { campusId, campusName } = useLocalSearchParams<{ campusId: string; campusName: string }>();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    setSending(true);
    try {
      await sendCode({ purpose: 'signUp', email, homeCampusId: campusId });
      router.push({ pathname: '/verify', params: { purpose: 'signUp', email: email.trim(), homeCampusId: campusId } });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send your code.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthScreen
      title="Your CUNY email"
      subtitle={`Signing up for ${campusName}. We will email you a 6-digit code to check the address is yours.`}
      error={error}
      fields={
        <EmailField
          value={email}
          onChangeText={setEmail}
          returnKeyType="send"
          onSubmitEditing={send}
          autoFocus
        />
      }
      actions={<Button label="Send code" onPress={send} busy={sending} disabled={!email.trim()} />}
    />
  );
}
