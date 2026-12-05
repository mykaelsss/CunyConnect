import { sendEmailBlast, type BlastResult } from '@cuny-connect/shared/club-tools';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

/**
 * An Officer's Email blast: a subject and a message, sent from inside the app to every Member of the Club.
 * Route: /email-blast/<clubId>?clubName=…, like GET /clubs/:id/blasts/new in Rails.
 */
export default function EmailBlastScreen() {
  const { clubId, clubName } = useLocalSearchParams<{ clubId: string; clubName?: string }>();
  const theme = useTheme();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BlastResult | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      setResult(await sendEmailBlast(supabase, clubId, subject, body));
    } catch (cause) {
      setError(errorMessage(cause, 'Could not send the email blast.'));
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <ThemedView style={[styles.screen, styles.done]}>
        <View style={[styles.icon, { backgroundColor: theme.backgroundElement }]}>
          <SymbolView name={{ ios: 'checkmark.seal.fill', android: 'mark_email_read', web: 'mark_email_read' }} size={40} tintColor={theme.accent} />
        </View>
        <ThemedText type="subtitle" style={styles.centered}>
          Sent to {result.recipients === 1 ? '1 member' : `${result.recipients} members`}
        </ThemedText>
        {result.unsent > 0 && (
          <ThemedText themeColor="textSecondary" style={styles.centered}>
            {result.unsent} couldn’t be emailed right now.
          </ThemedText>
        )}
        <Button label="Done" onPress={() => router.back()} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
          <View style={styles.heading}>
            <View style={[styles.icon, { backgroundColor: theme.backgroundElement }]}>
              <SymbolView name={{ ios: 'envelope.badge.fill', android: 'forward_to_inbox', web: 'forward_to_inbox' }} size={34} tintColor={theme.accent} />
            </View>
            <ThemedText type="smallBold" style={styles.centered}>
              To every member of {clubName ?? 'this club'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
              Members get it at their CUNY email, so they hear about it even if they’re not on the app.
            </ThemedText>
          </View>
          <TextField label="Subject" value={subject} onChangeText={setSubject} placeholder="General meeting this Thursday" maxLength={200} />
          <TextField label="Message" value={body} onChangeText={setBody} multiline maxLength={10000} placeholder="Hi everyone…" />
          {error && (
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}
          <Button label="Send to all members" busy={busy} disabled={!subject.trim() || !body.trim()} onPress={send} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, gap: Spacing.three, paddingBottom: Spacing.six },
  done: { alignItems: 'center', justifyContent: 'center', gap: Spacing.three, padding: 24 },
  heading: { alignItems: 'center', gap: Spacing.one },
  icon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.one },
  centered: { textAlign: 'center' },
});
