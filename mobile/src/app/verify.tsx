import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { sendSignInCode, verifySignInCode } from '@/lib/auth';
import { errorMessage } from '@/lib/error-message';

const CODE_LENGTH = 6;

/**
 * A Student types in the 6-digit code from their email.
 * Once it checks out they are signed in, and the root layout moves them on to profile setup or the app.
 */
export default function Verify() {
  const { email, campusId } = useLocalSearchParams<{ email: string; campusId?: string }>();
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
      await verifySignInCode(email, candidate);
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
      await sendSignInCode(email, campusId);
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
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Check your email</ThemedText>
          <ThemedText themeColor="textSecondary">
            We sent a {CODE_LENGTH}-digit code to {email}.
          </ThemedText>
        </View>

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

        {error && (
          <ThemedText themeColor="danger" accessibilityRole="alert">
            {error}
          </ThemedText>
        )}
        {notice && <ThemedText themeColor="textSecondary">{notice}</ThemedText>}

        <View style={styles.actions}>
          <Button
            label="Sign in"
            onPress={() => verify(code)}
            busy={verifying}
            disabled={code.length !== CODE_LENGTH}
          />
          <Button label="Send a new code" variant="secondary" onPress={resend} busy={resending} />
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.four,
    padding: Spacing.three,
  },
  header: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
  },
  code: {
    fontSize: 28,
    letterSpacing: 8,
    textAlign: 'center',
  },
  actions: {
    gap: Spacing.one,
  },
});
