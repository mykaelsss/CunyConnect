import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { sendCode, verifyCode, type CodeRequest } from '@/lib/auth';
import { errorMessage } from '@/lib/error-message';

const CODE_LENGTH = 6;

/** The fields of the CodeRequest the code was sent for, as route params (which are all optional strings). */
type VerifyParams = { purpose: CodeRequest['purpose']; email: string; homeCampusId?: string };

/** Rebuilds the request the code was sent for, so a new code can be sent the same way. */
function codeRequest({ purpose, email, homeCampusId }: VerifyParams): CodeRequest {
  switch (purpose) {
    case 'signUp':
      // Sign-up always passes a Home Campus. If it were somehow missing,
      // the server would refuse the new code with a message saying to pick one.
      return { purpose, email, homeCampusId: homeCampusId ?? '' };
    case 'signIn':
    case 'resetPassword':
      return { purpose, email };
  }
}

/**
 * A Student types in the 6-digit code from their email.
 * Once it checks out they are signed in, and the root layout moves them on:
 * to create or reset their password, to profile setup, or into the app.
 */
export default function Verify() {
  const params = useLocalSearchParams<VerifyParams>();
  const request = codeRequest(params);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function verify(candidate: string) {
    setError(null);
    setNotice(null);
    setVerifying(true);
    try {
      await verifyCode(request, candidate);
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
      await sendCode(request);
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
    if (digits.length === CODE_LENGTH && !verifying) {
      void verify(digits);
    }
  }

  return (
    <AuthScreen
      title="Check your email"
      subtitle={`We sent a ${CODE_LENGTH}-digit code to ${request.email}.`}
      error={error}
      notice={notice}
      fields={
        <TextField
          label="Code"
          value={code}
          onChangeText={onChangeCode}
          placeholder="123456"
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          style={styles.code}
          autoFocus
        />
      }
      actions={
        <>
          <Button
            label={request.purpose === 'signIn' ? 'Sign in' : 'Continue'}
            onPress={() => verify(code)}
            busy={verifying}
            disabled={code.length !== CODE_LENGTH}
          />
          <Button label="Send a new code" variant="secondary" onPress={resend} busy={resending} />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  code: {
    fontSize: 28,
    letterSpacing: 8,
    textAlign: 'center',
  },
});
