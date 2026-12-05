import { sendCode, signInWithPassword } from '@cuny-connect/shared/auth';
import { campusButtonColors } from '@cuny-connect/shared/campus-colors';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { AuthScreen } from '@/components/auth-screen';
import { Button } from '@/components/button';
import { EmailField } from '@/components/email-field';
import { PasswordField } from '@/components/password-field';
import { supabase } from '@/lib/supabase';

/**
 * A returning Student signs in with their CUNY email and password,
 * or has a 6-digit code emailed to them instead, or starts resetting a forgotten password.
 */
export default function SignIn() {
  const { email: initialEmail, campusPrimary, campusSecondary, fromSignUp } = useLocalSearchParams<{
    email?: string;
    campusPrimary?: string;
    campusSecondary?: string;
    fromSignUp?: string;
  }>();
  const [email, setEmail] = useState(initialEmail ?? '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'code' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const submitting = useRef(false);

  async function signIn() {
    if (!email.trim() || !password || submitting.current) {
      return;
    }
    submitting.current = true;
    setError(null);
    setBusy('password');
    try {
      // On success the session takes the Student into the app, so there is nowhere to navigate.
      await signInWithPassword(supabase, email, password);
    } catch (cause) {
      setError(errorMessage(cause, 'Could not sign you in.'));
      submitting.current = false;
      setBusy(null);
    }
  }

  async function signInWithCode() {
    if (!email.trim() || submitting.current) {
      return;
    }
    submitting.current = true;
    setError(null);
    setBusy('code');
    try {
      await sendCode(supabase, { purpose: 'signIn', email });
      router.push({ pathname: '/verify', params: { purpose: 'signIn', email: email.trim() } });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send your code.'));
    } finally {
      submitting.current = false;
      setBusy(null);
    }
  }

  const hasEmail = email.trim() !== '';

  return (
    <AuthScreen
      title="Welcome back"
      subtitle={fromSignUp === 'existing-account' && email === initialEmail
        ? 'You already have a CUNY Connect account with this email. Sign in to continue.'
        : 'Sign in with your CUNY email and password.'}
      error={error}
      fields={
        <>
          <EmailField
            value={email}
            onChangeText={setEmail}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordInput.current?.focus()}
            editable={busy === null}
          />
          <PasswordField
            ref={passwordInput}
            value={password}
            onChangeText={setPassword}
            returnKeyType="go"
            onSubmitEditing={signIn}
            editable={busy === null}
          />
        </>
      }
      actions={
        <>
          <Button
            label="Sign in"
            campusColors={campusButtonColors(campusPrimary, campusSecondary)}
            onPress={signIn}
            busy={busy === 'password'}
            disabled={!hasEmail || password === '' || busy !== null}
          />
          <View style={styles.alternatives}>
            <Button
              label="Email me a code"
              variant="secondary"
              onPress={signInWithCode}
              busy={busy === 'code'}
              disabled={!hasEmail || busy !== null}
            />
            <Button
              label="Forgot password?"
              variant="secondary"
              disabled={busy !== null}
              onPress={() => router.push({ pathname: '/forgot-password', params: { email: email.trim() } })}
            />
          </View>
        </>
      }
      footer={
        <Button
          label="New to CUNY Connect? Sign up"
          variant="secondary"
          disabled={busy !== null}
          onPress={() => router.dismissTo('/')}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  alternatives: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});
