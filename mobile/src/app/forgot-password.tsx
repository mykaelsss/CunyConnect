import { sendCode } from '@cuny-connect/shared/auth';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { EmailField } from '@/components/email-field';
import { supabase } from '@/lib/supabase';

/** A Student who forgot their password gets a 6-digit code by email, then chooses a new password. */
export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    setSending(true);
    try {
      await sendCode(supabase, { purpose: 'resetPassword', email });
      router.push({ pathname: '/verify', params: { purpose: 'resetPassword', email: email.trim() } });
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
