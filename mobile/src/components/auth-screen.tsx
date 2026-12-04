import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';

/**
 * The layout every signing-in screen shares: a title and explanation, then the fields and buttons,
 * kept clear of the keyboard, with an error the Student needs to see shown above the buttons.
 */
export function AuthScreen({
  title,
  subtitle,
  error,
  notice,
  fields,
  actions,
}: {
  title: string;
  subtitle: string;
  error?: string | null;
  /** Good news worth pointing out, such as a new code being on its way. */
  notice?: string | null;
  fields: ReactNode;
  actions: ReactNode;
}) {
  return (
    <ThemedView style={styles.screen}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* On iOS 26 the header is see-through glass laid over the screen, so start the content below it. */}
        <ScrollView
          contentContainerStyle={styles.content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <ThemedText type="subtitle">{title}</ThemedText>
            <ThemedText themeColor="textSecondary">{subtitle}</ThemedText>
          </View>

          {fields}

          {error && (
            <ThemedText themeColor="danger" accessibilityRole="alert">
              {error}
            </ThemedText>
          )}
          {notice && <ThemedText themeColor="textSecondary">{notice}</ThemedText>}

          <View style={styles.actions}>{actions}</View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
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
  actions: {
    gap: Spacing.one,
  },
});
