import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { sendSignInCode } from '@/lib/auth';
import { errorMessage } from '@/lib/error-message';

/**
 * A Student enters their CUNY email to get a 6-digit code.
 * A new Student arrives here from the Campus picker with their Home Campus;
 * a returning Student can come straight here, since they already have one.
 */
export default function SignIn() {
  const { campusId, campusName } = useLocalSearchParams<{ campusId?: string; campusName?: string }>();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setError(null);
    setSending(true);
    try {
      await sendSignInCode(email, campusId);
      router.push({ pathname: '/verify', params: { email: email.trim(), campusId } });
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send your code.'));
    } finally {
      setSending(false);
    }
  }

  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <ThemedText type="subtitle">Your CUNY email</ThemedText>
          <ThemedText themeColor="textSecondary">
            {campusName
              ? `Signing up for ${campusName}. We will email you a 6-digit code.`
              : 'We will email you a 6-digit code.'}
          </ThemedText>
        </View>

        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="first.last00@login.cuny.edu"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={send}
          autoFocus
        />

        {error && (
          <ThemedText themeColor="danger" accessibilityRole="alert">
            {error}
          </ThemedText>
        )}

        <Button label="Send code" onPress={send} busy={sending} disabled={!email.trim()} />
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
});
