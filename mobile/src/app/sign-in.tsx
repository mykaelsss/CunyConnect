import { router } from 'expo-router';
import { useState } from 'react';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { EmailField } from '@/components/email-field';
import { PasswordField } from '@/components/password-field';
import { sendCode, signInWithPassword } from '@/lib/auth';
import { errorMessage } from '@/lib/error-message';

/**
 * A returning Student signs in with their CUNY email and password,
 * or has a 6-digit code emailed to them instead, or starts resetting a forgotten password.
 */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'code' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setError(null);
    setBusy('password');
    try {
      // On success the session takes the Student into the app, so there is nowhere to navigate.
      await signInWithPassword(email, password);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not sign you in.'));
      setBusy(null);
    }
  }

  async function signInWithCode() {
    setError(null);
    setBusy('code');
    try {
      await sendCode({ purpose: 'signIn', email });
      router.push({ pathname: '/verify', params: { purpose: 'signIn', email: email.trim() } });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send your code.'));
    } finally {
      setBusy(null);
    }
  }

  const hasEmail = email.trim() !== '';

  return (
    <AuthScreen
      title="Welcome back"
      subtitle="Sign in with your CUNY email and password."
      error={error}
      fields={
        <>
          <EmailField
            value={email}
            onChangeText={setEmail}
            returnKeyType="next"
            autoFocus
          />
          <PasswordField value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={signIn} />
        </>
      }
      actions={
        <>
          <Button
            label="Sign in"
            onPress={signIn}
            busy={busy === 'password'}
            disabled={!hasEmail || password === '' || busy !== null}
          />
          <Button
            label="Email me a code instead"
            variant="secondary"
            onPress={signInWithCode}
            busy={busy === 'code'}
            disabled={!hasEmail || busy !== null}
          />
          <Button
            label="Forgot password?"
            variant="secondary"
            onPress={() => router.push({ pathname: '/forgot-password', params: { email: email.trim() } })}
          />
        </>
      }
    />
  );
}
